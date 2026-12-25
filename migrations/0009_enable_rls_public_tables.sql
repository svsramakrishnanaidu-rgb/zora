-- Enables row level security on every public table, matching the production
-- migration recorded as enable_rls_public_tables (version 20261220132059).
-- This changes no data rows and is safe to run again: enabling RLS on a table
-- that already has it is a no-op.
do $$
declare
  tbl record;
begin
  for tbl in
    select c.relname
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'r'
  loop
    execute format('alter table public.%I enable row level security', tbl.relname);
  end loop;
end
$$;
