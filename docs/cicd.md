# CI/CD and automatic synchronization

Generated: 2026-12-25

This project uses GitHub Actions for verification, Vercel CLI for application deployment, and Supabase CLI for database migration synchronization. Workflow files:

- `.github/workflows/ci-cd.yml`: verify on pull requests and `main`, preview deployments on pull requests, migration sync on database changes, and production deployment with smoke checks and automatic rollback.
- `.github/workflows/database-backup.yml`: daily schema and data backup of the production `public` schema.

The workflows require one-time repository configuration. Until those variables and secrets exist, deployment and database jobs are skipped by design and are reported as blocked, not as passing.

## 1. GitHub configuration (one time)

Create these repository variables (Settings → Secrets and variables → Actions → Variables):

| Variable | Value | Effect |
| --- | --- | --- |
| `VERCEL_DEPLOY_ENABLED` | `true` | Enables Vercel preview and production deployment jobs after `verify` passes |
| `SUPABASE_STAGING_ENABLED` | `true` | Enables staging migration job when database files change |
| `SUPABASE_PRODUCTION_ENABLED` | `true` | Enables production migration job only after staging succeeds |
| `SUPABASE_BACKUP_ENABLED` | `true` | Enables the daily backup workflow |
| `PRODUCTION_URL` | `https://zora-snowy.vercel.app` | URL used for smoke checks and rollback decisions (optional; this is the default) |

Create these repository secrets:

| Secret | Value |
| --- | --- |
| `VERCEL_TOKEN` | Vercel account token with access to the ZORA project |
| `VERCEL_ORG_ID` | `orgId` from `.vercel/project.json` (or Vercel project settings) |
| `VERCEL_PROJECT_ID` | `projectId` from `.vercel/project.json` (or Vercel project settings) |
| `SUPABASE_STAGING_DB_URL` | Direct PostgreSQL connection URL for the staging Supabase database (not the transaction pooler for migration pushes) |
| `SUPABASE_PRODUCTION_DB_URL` | Direct PostgreSQL connection URL for the production Supabase project `txymidpbzngxmdibgots` |

Create GitHub environments `staging` and `production` (Settings → Environments). Add required reviewers to `production` if production changes must wait for a manual approval. Routine changes then run through the same workflow without more manual steps.

No secrets belong in git, workflow files, or logs.

Linting note: Next.js 16 removed the `next lint` command, and this project has no ESLint dependency or config. The workflow runs TypeScript type checking, the repository safety scan, tests, a production dependency audit and a production build instead. Add ESLint in a separate change if style linting is required; until then, linting is a documented gap.

## 2. What runs automatically

### Pull request

1. `verify`: install locked npm dependencies, type check, repository safety/secret scan, migration manifest and additive-policy check, PGlite foundation checks, Supabase migration bundle order/RLS check, resilience/cache/jobs/RPG/XP checks, production dependency audit, and production build.
2. `deploy-preview` (when `VERCEL_DEPLOY_ENABLED=true` and the PR is from this repository): `vercel pull`, `vercel build`, `vercel deploy --prebuilt` for a preview URL, written to the job summary.

### Push to `main`

1. `verify` must pass first.
2. `detect-db-changes` checks whether `migrations/**`, `supabase/**`, `lib/db/schema.ts`, or CI migration scripts changed.
3. `database-staging` (when database files changed and `SUPABASE_STAGING_ENABLED=true`): builds the Supabase CLI workdir from the manifest, prints migration history, dry-runs, runs `supabase db push --remote=... --yes`, and verifies migration history, required tables, indexes, `background_jobs` columns and all-table RLS with `scripts/ci/verify-supabase-schema.mjs`.
4. `database-production` (same condition and `SUPABASE_PRODUCTION_ENABLED=true`, requires staging success): backs up the production `public` schema and data to an artifact with 14-day retention, dry-runs, pushes migrations, and runs the same schema/RLS verification. Unrelated changes trigger no database work.
5. `deploy-production` (when `VERCEL_DEPLOY_ENABLED=true`): pulls production settings, builds with Vercel CLI, records the previous ready production deployment, deploys, and runs `scripts/ci/smoke-production.mjs` against the live URL. The smoke check covers `/`, `/learn`, `/login`, `/runner-frame.html`, `/api/auth/session`, `/api/leaderboard?scope=global`, `/api/health/grading`, security headers, and the CSP split. If the smoke check fails, the workflow runs `vercel rollback` to the previous ready deployment and fails the job.

Manual `workflow_dispatch` forces the migration change check to true and runs the same gated jobs.

## 3. Migration rules

- SQL migrations live in `migrations/*.sql` and are tracked by `migrations/meta/_journal.json`.
- `supabase/migrations.manifest.json` maps every SQL file to the version recorded in `supabase_migrations.schema_migrations` on production. Existing production versions are matched so Supabase CLI never reapplies them or creates duplicate history rows. `0009_enable_rls_public_tables.sql` maps to the existing production `enable_rls_public_tables` version (`20261220132059`) and gives a fresh staging database the same RLS policy. `0008_background_jobs.sql` maps to the pending version `20261226000000`.
- `scripts/ci/prepare-supabase-migrations.mjs` validates that every SQL file appears once, the Drizzle journal matches, versions are unique 14-digit values, and no migration contains blocked destructive operations (`DROP TABLE/COLUMN/SCHEMA/DATABASE/INDEX`, `TRUNCATE`, `DELETE FROM`). Breaking changes need a separate reviewed plan and verified backup.
- Supabase production already uses `supabase_migrations.schema_migrations`. The workflow uses direct database URLs; it does not run `supabase db reset` and never deletes data.
- Production backup artifacts are exported before each migration. For long-term recovery, enable point-in-time recovery or scheduled backups in the Supabase project; GitHub artifact retention is limited (14 days for pre-migration backups, 30 days for scheduled backups).

## 4. Deployment and rollback

- Deploy through `deploy-production` only after `verify` passes. Do not push directly to `main` without a passing local check; the workflow is the final gate.
- The repository also has Vercel Git integration from earlier setup. To avoid two production deployments, disable automatic production deployments in Vercel Git settings once the Actions Vercel secrets are configured; keep preview deployments or let the workflow handle previews. Until the Vercel secrets exist, the existing Git integration remains the only deployment path and automatic rollback is not active.
- Application rollback: `vercel rollback <previous-ready-deployment> --yes` (the workflow does this automatically after a failed smoke check when the Vercel secrets exist), or revert the commit and push through the workflow.
- Database rollback: restore the pre-migration artifact, or use Supabase point-in-time recovery; migrations are additive and backward compatible with the previous application version.

## 5. Current setup status

Not configured yet in GitHub because no Vercel or Supabase management token was available here:

- No `VERCEL_TOKEN` / `VERCEL_ORG_ID` / `VERCEL_PROJECT_ID` secrets, so the workflow's Vercel jobs skip. The existing Vercel Git integration may still deploy pushes to `main`.
- No staging Supabase database credentials, so database sync jobs skip and migration `0008` remains unapplied to production.
- No `SUPABASE_PRODUCTION_DB_URL` secret, so the backup workflow skips.
- Configure the variables and secrets above to activate automatic synchronization. The workflow reports skipped jobs honestly in the Actions run; it does not claim deployment or migration success.
