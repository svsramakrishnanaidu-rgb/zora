-- Shared presence for World Hunters. Replaces per-instance Realtime presence as
-- the source of truth for online/idle status so separate serverless instances
-- agree on a hunter's status. Rows are written only by authenticated server
-- code; clients never touch this table directly.

create table if not exists "world_hunters_presence" (
  "connection_id" text primary key,
  "user_id" uuid not null references "users"("id") on delete cascade,
  "public_id" text not null,
  "status" text not null default 'online',
  "show_presence" boolean not null default true,
  "last_seen_at" timestamp with time zone not null default now(),
  "expires_at" timestamp with time zone not null,
  "instance_id" text not null default '',
  "created_at" timestamp with time zone not null default now(),
  constraint "world_hunters_presence_status_check" check ("status" in ('online', 'idle'))
);

create index if not exists "world_hunters_presence_public_id_idx" on "world_hunters_presence" ("public_id");
create index if not exists "world_hunters_presence_user_id_idx" on "world_hunters_presence" ("user_id");
create index if not exists "world_hunters_presence_expires_at_idx" on "world_hunters_presence" ("expires_at");

alter table "world_hunters_presence" enable row level security;

do $$
declare
  v_role text;
begin
  foreach v_role in array array['anon', 'authenticated'] loop
    if exists (select 1 from pg_roles where rolname = v_role) then
      execute format('revoke all on table public.world_hunters_presence from %I', v_role);
    end if;
  end loop;
end
$$;