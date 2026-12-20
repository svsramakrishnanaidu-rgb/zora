-- World Hunters directory, row level security and Realtime setup.
-- Only the public directory fields are readable by authenticated Supabase roles.
-- The ZORA server uses its server-only service credential for directory writes
-- and for hosting the authenticated Realtime Presence channels.

create extension if not exists pg_trgm;

create table if not exists public.hunter_directory (
  public_id text primary key check (public_id ~ '^h_[a-z0-9]{16}$'),
  app_user_id uuid not null unique,
  display_name text not null check (char_length(display_name) between 1 and 40),
  name_key text generated always as (lower(display_name)) stored,
  level integer not null default 1 check (level between 1 and 100),
  rank text not null default 'E' check (rank in ('E', 'D', 'C', 'B', 'A', 'S', 'SS', 'SSS', 'MAX')),
  visible boolean not null default true,
  show_presence boolean not null default true,
  disabled boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint hunter_directory_rank_matches_level check (
    (rank = 'E' and level between 1 and 9)
    or (rank = 'D' and level between 10 and 19)
    or (rank = 'C' and level between 20 and 34)
    or (rank = 'B' and level between 35 and 49)
    or (rank = 'A' and level between 50 and 64)
    or (rank = 'S' and level between 65 and 79)
    or (rank = 'SS' and level between 80 and 89)
    or (rank = 'SSS' and level between 90 and 99)
    or (rank = 'MAX' and level = 100)
  )
);

create index if not exists hunter_directory_visible_level_idx
  on public.hunter_directory (level desc, public_id)
  where visible and not disabled;

create index if not exists hunter_directory_visible_rank_idx
  on public.hunter_directory (rank, level desc, public_id)
  where visible and not disabled;

create index if not exists hunter_directory_name_trgm_idx
  on public.hunter_directory using gin (name_key gin_trgm_ops)
  where visible and not disabled;

alter table public.hunter_directory enable row level security;

-- Direct table access: authenticated users can read public columns only.
-- Anonymous users get no grant and no policy. No client write policy exists.
revoke all on table public.hunter_directory from public, anon, authenticated;
grant select (public_id, display_name, level, rank, show_presence)
  on table public.hunter_directory to authenticated;

drop policy if exists "world_hunters_read_visible_directory" on public.hunter_directory;
create policy "world_hunters_read_visible_directory"
  on public.hunter_directory
  for select
  to authenticated
  using (visible and not disabled);

-- Server-only cursor page function. It returns only public fields and stats.
create or replace function public.world_hunters_page(
  p_search text default '',
  p_status text default 'all',
  p_rank text default null,
  p_level_min integer default null,
  p_level_max integer default null,
  p_sort text default 'online',
  p_online text[] default '{}'::text[],
  p_cursor text default null,
  p_limit integer default 30
)
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  with all_visible as (
    select public_id, display_name, name_key, level, rank, show_presence
    from public.hunter_directory
    where visible and not disabled
  ),
  online_ids as (
    select distinct unnest(coalesce(p_online, '{}'::text[])) as public_id
  ),
  online_visible as (
    select v.public_id
    from all_visible v
    join online_ids o on o.public_id = v.public_id
    where v.show_presence
  ),
  filtered as (
    select v.*
    from all_visible v
    where
      (coalesce(p_search, '') = '' or v.name_key like '%' || lower(p_search) || '%')
      and (p_rank is null or p_rank = '' or p_rank = 'all' or v.rank = p_rank)
      and (p_level_min is null or v.level >= p_level_min)
      and (p_level_max is null or v.level <= p_level_max)
      and (
        coalesce(p_status, 'all') = 'all'
        or (p_status = 'online' and exists (select 1 from online_visible o where o.public_id = v.public_id))
        or (p_status = 'offline' and not exists (select 1 from online_visible o where o.public_id = v.public_id))
      )
  ),
  keyed as (
    select
      f.*,
      case lower(coalesce(p_sort, 'online'))
        when 'level_desc' then lpad((1000 - f.level)::text, 4, '0') || '|' || f.public_id
        when 'level_asc' then lpad(f.level::text, 4, '0') || '|' || f.public_id
        when 'name' then f.name_key || '|' || f.public_id
        else
          (case when exists (select 1 from online_visible o where o.public_id = f.public_id) then '0' else '1' end)
          || '|' || lpad((1000 - f.level)::text, 4, '0') || '|' || f.name_key || '|' || f.public_id
      end as sort_key
    from filtered f
  ),
  page_rows as (
    select *
    from keyed
    where p_cursor is null or p_cursor = '' or sort_key > p_cursor
    order by sort_key
    limit greatest(1, least(100, coalesce(p_limit, 30))) + 1
  ),
  page_limited as (
    select * from page_rows order by sort_key limit greatest(1, least(100, coalesce(p_limit, 30)))
  )
  select jsonb_build_object(
    'rows', coalesce(
      (
        select jsonb_agg(
          jsonb_build_object(
            'hunterKey', public_id,
            'displayName', display_name,
            'level', level,
            'rank', rank,
            'showPresence', show_presence,
            'sortKey', sort_key
          )
          order by sort_key
        )
        from page_limited
      ),
      '[]'::jsonb
    ),
    'hasMore', (select count(*) > greatest(1, least(100, coalesce(p_limit, 30))) from page_rows),
    'filteredTotal', (select count(*) from filtered),
    'stats', jsonb_build_object(
      'total', (select count(*) from all_visible),
      'online', (select count(*) from online_visible),
      'offline', (select count(*) from all_visible) - (select count(*) from online_visible)
    )
  );
$$;

revoke all on function public.world_hunters_page(text, text, text, integer, integer, text, text[], text, integer) from public, anon, authenticated;
grant execute on function public.world_hunters_page(text, text, text, integer, integer, text, text[], text, integer) to service_role;

-- Publish directory changes so the World Hunters hub receives inserts, updates and deletes.
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'hunter_directory'
  ) then
    alter publication supabase_realtime add table public.hunter_directory;
  end if;
end
$$;

-- Private Realtime channel authorization for the World Hunters presence topic.
drop policy if exists "world_hunters_presence_read" on realtime.messages;
create policy "world_hunters_presence_read"
  on realtime.messages
  for select
  to authenticated
  using (
    realtime.messages.extension = 'presence'
    and realtime.messages.topic = 'world-hunters:presence'
    and (select auth.uid()) is not null
  );

drop policy if exists "world_hunters_presence_write" on realtime.messages;
create policy "world_hunters_presence_write"
  on realtime.messages
  for insert
  to authenticated
  with check (
    realtime.messages.extension = 'presence'
    and realtime.messages.topic = 'world-hunters:presence'
    and (select auth.uid()) is not null
  );
