# Infrastructure

Deployment and CI helper scripts. GitHub workflows remain in `.github/workflows/` because GitHub requires that path.

## Workflows

- `.github/workflows/ci-cd.yml`: verify on pull requests and `main`, Vercel preview deployment, Vercel production deployment, production smoke test and automatic rollback.
- `.github/workflows/database.yml`: path-filtered database validation and Supabase CLI staging-to-production sync.
- `.github/workflows/database-backup.yml`: scheduled public schema and data backup.

## Helper scripts

- `ci/check-repository-safety.mjs`: tracked-file secret and forbidden-file scan.
- `ci/prepare-supabase-migrations.mjs`: validates the migration manifest/journal and builds a temporary Supabase CLI workdir.
- `ci/verify-supabase-bundle.mjs`: PGlite preflight for migration order, tables and RLS.
- `ci/verify-supabase-schema.mjs`: verifies remote migration history, tables, indexes, columns and RLS.
- `ci/smoke-production.mjs`: production URL, security header and CSP split smoke check.

One-time GitHub variables, secrets and environment setup are in [docs/cicd.md](../docs/cicd.md). No secrets belong in this directory.
