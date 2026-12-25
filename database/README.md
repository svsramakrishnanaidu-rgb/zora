# Database

Version-controlled database schema, migrations and Supabase policy mapping.

- `schema.ts`: Drizzle schema for all application tables.
- `migrations/*.sql`: ordered SQL migrations applied by Drizzle and the Supabase CLI helper.
- `migrations/meta/_journal.json`: Drizzle migration journal.
- `supabase/migrations/20261220000000_world_hunters.sql`: Supabase-specific World Hunters directory, RPC, publication and Realtime policies.
- `supabase/migrations.manifest.json`: maps local SQL files to production `supabase_migrations.schema_migrations` versions.

## Commands

```bash
bun scripts/dev-db.ts                         # local PGlite database on port 5432
bun run db:generate                           # generate Drizzle migration
bun run db:migrate                            # apply database/migrations to PostgreSQL
bun run db:check                              # PGlite schema, RLS and rollback checks
node infrastructure/ci/prepare-supabase-migrations.mjs --check
node infrastructure/ci/verify-supabase-bundle.mjs
```

## Policy

- Never run `supabase db reset` or delete production data.
- Migrations must be additive and backward compatible with the previous app version. CI blocks `DROP TABLE/COLUMN/SCHEMA/DATABASE/INDEX`, `TRUNCATE`, and `DELETE FROM` in SQL migrations.
- Add every new SQL migration to `supabase/migrations.manifest.json` and the Drizzle journal; the helper fails if a file is missing or duplicated.
- Production migrations are handled by `.github/workflows/database.yml` only when database paths change. Staging must pass before production.
- Production pre-migration backups use Supabase CLI dumps as workflow artifacts. Enable Supabase point-in-time recovery or scheduled backups for long-term recovery.
- All public tables must have RLS enabled. Migration `0009_enable_rls_public_tables.sql` enforces this on fresh databases and maps to the existing production `enable_rls_public_tables` version.
