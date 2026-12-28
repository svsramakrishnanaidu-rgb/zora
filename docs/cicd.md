# CI/CD and automatic synchronization

Generated: 2026-12-25; updated for the modular repository layout.

This project uses GitHub Actions for verification, Vercel CLI for application deployment, and Supabase CLI for database migration synchronization. Workflow files:

- `.github/workflows/ci-cd.yml`: verify on pull requests and `main`, preview deployments on pull requests, and production deployment with smoke checks and automatic rollback.
- `.github/workflows/database.yml`: path-filtered migration validation, staging sync and production sync.
- `.github/workflows/database-backup.yml`: daily encrypted backup of the production `public` schema, data and row-count stats.
- `.github/workflows/database-restore-drill.yml`: manual restore of one chosen backup run into an allowlisted, disposable staging database, with checksum, table, row-count and RLS verification.

The workflows require one-time repository configuration. Until those variables and secrets exist, deployment and database jobs are skipped by design and are reported as blocked, not as passing.

## 1. GitHub configuration (one time)

Create these repository variables (Settings → Secrets and variables → Actions → Variables):

| Variable | Value | Effect |
| --- | --- | --- |
| `VERCEL_DEPLOY_ENABLED` | `true` | Enables Vercel preview and production deployment jobs after `verify` passes |
| `SUPABASE_STAGING_ENABLED` | `true` | Enables staging migration job in the database workflow |
| `SUPABASE_PRODUCTION_ENABLED` | `true` | Enables production migration job only after staging succeeds |
| `SUPABASE_BACKUP_ENABLED` | `true` | Enables the daily backup workflow |
| `SUPABASE_RESTORE_DRILL_ENABLED` | `true` | Enables the manual restore drill workflow |
| `SUPABASE_STAGING_DB_ALLOWLIST` | staging project ref (20 characters) | Explicit allowlist of staging database identities the restore drill may overwrite |
| `PRODUCTION_URL` | `https://zora-snowy.vercel.app` | URL used for smoke checks and rollback decisions (optional; this is the default) |

Create these repository secrets:

| Secret | Value |
| --- | --- |
| `VERCEL_TOKEN` | Vercel account token with access to the ZORA project |
| `VERCEL_ORG_ID` | `orgId` from `.vercel/project.json` (or Vercel project settings) |
| `VERCEL_PROJECT_ID` | `projectId` from `.vercel/project.json` (or Vercel project settings) |
| `SUPABASE_STAGING_DB_URL` | Direct PostgreSQL connection URL for the staging Supabase database (not the transaction pooler for migration pushes) |
| `SUPABASE_PRODUCTION_DB_URL` | Direct PostgreSQL connection URL for the production Supabase project `txymidpbzngxmdibgots` |
| `BACKUP_ENCRYPTION_KEY` | Random key of at least 32 characters for AES-256-GCM backup encryption. Store it in a password manager. It must not be in the repository. |

Create GitHub environments `staging` and `production` (Settings → Environments). Add required reviewers to `production` if production changes must wait for a manual approval. Routine changes then run through the same workflow without more manual steps.

No secrets belong in git, workflow files, or logs.

Linting note: Next.js 16 removed the `next lint` command, and this project has no ESLint dependency or config. The workflow runs TypeScript type checking, the repository safety scan, tests, a production dependency audit and a production build instead. Add ESLint in a separate change if style linting is required; until then, linting is a documented gap.

## 2. Path-based triggers and what runs automatically

The workflows are split so unrelated changes do not trigger sibling work:

| Change area | `ci-cd.yml` | `database.yml` | `database-backup.yml` |
| --- | --- | --- | --- |
| `frontend/**`, `app/**` pages, components, styles | Verify, build, Vercel deploy | Not triggered | Not triggered |
| `backend/**` (except `backend/db/**`), `services/**`, `packages/**` | Verify, build, Vercel deploy | Not triggered | Not triggered |
| `database/**`, `backend/db/**`, migration CI helpers, foundation check | Verify and build | Validate, then staging → production sync when enabled | Not triggered |
| `tests/**` | Verify and build (not DB workflow unless foundation check changed) | Only for `tests/integration/check-foundation.ts` | Not triggered |
| Scheduled cron / manual backup dispatch | No | No | Backup when enabled |

`database.yml` uses GitHub `on.push.paths`:

```yaml
paths:
  - "database/**"
  - "backend/db/**"
  - "infrastructure/ci/prepare-supabase-migrations.mjs"
  - "infrastructure/ci/verify-supabase-schema.mjs"
  - "infrastructure/ci/verify-supabase-bundle.mjs"
  - "tests/integration/check-foundation.ts"
  - ".github/workflows/database.yml"
```

Manual `workflow_dispatch` on `database.yml` runs validation and the gated staging/production jobs even without a DB push.

### Pull request

1. `ci-cd.yml` `verify`: install locked npm dependencies, type check, repository safety/secret scan, migration manifest and additive-policy check, PGlite foundation checks (22/22), Supabase migration bundle order/RLS check, unit and integration checks (`tests/unit/*`, `tests/integration/verify-jobs.ts`, `tests/integration/verify-xp-idempotency.ts`), production dependency audit, and production build.
2. `deploy-preview` (when `VERCEL_DEPLOY_ENABLED=true` and the PR is from this repository): `vercel pull`, `vercel build`, `vercel deploy --prebuilt` for a preview URL, written to the job summary.

### Push to `main`

1. `ci-cd.yml` `verify` must pass first.
2. If database paths changed, `database.yml` runs in parallel:
   - `validate-migrations`: manifest/policy check, PGlite foundation checks, migration bundle order/RLS check.
   - `database-staging` (when `SUPABASE_STAGING_ENABLED=true`): builds the Supabase CLI workdir from the manifest, prints migration history, dry-runs, runs `supabase db push --remote=... --yes`, and verifies migration history, required tables, indexes, `background_jobs` columns and all-table RLS with `infrastructure/ci/verify-supabase-schema.mjs`.
   - `database-production` (requires staging success and `SUPABASE_PRODUCTION_ENABLED=true`): backs up the production `public` schema and data to an artifact with 14-day retention, dry-runs, pushes migrations, and runs the same schema/RLS verification.
3. `deploy-production` (when `VERCEL_DEPLOY_ENABLED=true`): pulls production settings, builds with Vercel CLI, records the previous ready production deployment, deploys, and runs `infrastructure/ci/smoke-production.mjs` against the live URL. The smoke check covers `/`, `/learn`, `/login`, `/runner-frame.html`, `/api/auth/session`, `/api/leaderboard?scope=global`, `/api/health/grading`, security headers, and the CSP split. If the smoke check fails, the workflow runs `vercel rollback` to the previous ready deployment and fails the job.

Frontend-only changes therefore run application verification and deployment but do not run migration validation/sync or unrelated service jobs. Worker and AI services are part of the application build; a separate worker deployment should get its own workflow with worker-path filters when the worker is deployed.

## 3. Migration rules

- SQL migrations live in `database/migrations/*.sql` and are tracked by `database/migrations/meta/_journal.json`.
- `database/supabase/migrations.manifest.json` maps every SQL file to the version recorded in `supabase_migrations.schema_migrations` on production. Existing production versions are matched so Supabase CLI never reapplies them or creates duplicate history rows. `0009_enable_rls_public_tables.sql` maps to the existing production `enable_rls_public_tables` version (`20261220132059`) and gives a fresh staging database the same RLS policy. `0008_background_jobs.sql` maps to version `20261226000000`; it was applied to production on 2026-12-27 (table, indexes, RLS, no anon/authenticated grants) and recorded in `supabase_migrations.schema_migrations`. `0010_moderation.sql` is recorded as `20261227000000`.
- `infrastructure/ci/prepare-supabase-migrations.mjs` validates that every SQL file appears once, the Drizzle journal matches, versions are unique 14-digit values, and no migration contains blocked destructive operations (`DROP TABLE/COLUMN/SCHEMA/DATABASE/INDEX`, `TRUNCATE`, `DELETE FROM`). Breaking changes need a separate reviewed plan and verified backup.
- Supabase production already uses `supabase_migrations.schema_migrations`. The workflow uses direct database URLs; it does not run `supabase db reset` and never deletes data.
- Production backups are encrypted with AES-256-GCM before upload. The artifact contains only `backup.enc` and `backup.enc.sha256`; raw dumps stay on the runner and are deleted. The decryption key is a GitHub Actions secret. For long-term recovery, enable point-in-time recovery or scheduled backups in the Supabase project; GitHub artifact retention is limited (14 days for pre-migration backups, 30 days for scheduled backups).
- The restore drill requires a specific `backup_run_id`. It verifies the target against `SUPABASE_STAGING_DB_ALLOWLIST` and rejects production before any schema change, then checks the encrypted artifact checksum, decrypted manifest checksums, table list, row counts and RLS.

## 4. Deployment and rollback

- Deploy through `deploy-production` only after `verify` passes. Do not push directly to `main` without a passing local check; the workflow is the final gate.
- The repository also has Vercel Git integration from earlier setup. To avoid two production deployments, disable automatic production deployments in Vercel Git settings once the Actions Vercel secrets are configured; keep preview deployments or let the workflow handle previews. Until the Vercel secrets exist, the existing Git integration remains the only deployment path and automatic rollback is not active.
- Application rollback: `vercel rollback <previous-ready-deployment> --yes` (the workflow does this automatically after a failed smoke check when the Vercel secrets exist), or revert the commit and push through the workflow.
- Database rollback: restore the pre-migration artifact, or use Supabase point-in-time recovery; migrations are additive and backward compatible with the previous application version.

## 5. Current setup status

Not configured yet in GitHub because no Vercel or Supabase management token was available here:

- No `VERCEL_TOKEN` / `VERCEL_ORG_ID` / `VERCEL_PROJECT_ID` secrets, so the workflow's Vercel jobs skip. The existing Vercel Git integration may still deploy pushes to `main`.
- No staging Supabase database credentials, so database sync jobs skip. Migrations `0008_background_jobs` and `0010_moderation` were applied to production manually on 2026-12-27 through Supabase SQL and recorded in the migration history (`prepare-supabase-migrations.mjs --check` and `verify-supabase-bundle.mjs` pass). The worker service is still not deployed and `ZORA_QUEUE_ENABLED` is off.
- No `SUPABASE_PRODUCTION_DB_URL` secret, so the backup workflow skips.
- Configure the variables and secrets above to activate automatic synchronization. The workflow reports skipped jobs honestly in the Actions run; it does not claim deployment or migration success.

## 6. Verification records

- Pre-restructure CI/CD pass: GitHub Actions run `51802769314` on `79de3bf` (verify passed; DB/Vercel jobs skipped due missing variables/secrets); Vercel Git integration deployed; production smoke 7/7 passed.
- Repository restructuring pass on `05774a4`: CI/CD run `51806849812` success (verify passed); Database sync run `51806849779` validation success and staging/production skipped (no variables/secrets); Vercel deployment success; production smoke 7/7 passed. Details: [restructure-report.md](restructure-report.md) and [cicd-verification.json](cicd-verification.json).
- Production moderation QA follow-up (2026-12-27): PRs #12, #13 and #14 passed `Verify, test, security scan and build`, dependency audit and CodeQL, then merged to `main`; the Vercel Git integration deployed `https://zora-snowy.vercel.app`. Signed-in production moderation QA passed 53/53 checks (`docs/production-moderation-qa.json`, screenshots in `docs/qa-evidence/`). `infrastructure/ci/smoke-production.mjs` was updated for the current sandbox CSP design (JS runner frame has no `unsafe-eval`; `?mode=py` wasm frame allows it) and passes 8/8 against production. World Hunters production QA passed 18/18 checks (`docs/world-hunters-qa-production.json`) after PR #17 fixed shared presence reads on postgres-js. Production smoke passes 8/8.
