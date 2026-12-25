# Repository restructuring report

Date: 2026-12-25
Status: restructuring verified locally, in GitHub Actions, on Vercel, and with production smoke checks. A docs-only follow-up commit records the final evidence.

## 1. Summary

ZORA was reorganized into a modular monorepo layout with a thin Next.js App Router shell:

- `frontend/`: React components, CSS, browser helpers and client libraries (70 tracked files).
- `backend/`: auth, DB access, RPG/XP, profile, progress, curriculum server, platform cache/rate limits and domain modules (31 tracked files).
- `services/`: `ai/`, `execution/`, and `worker/` with independent workspace manifests (42 tracked files).
- `packages/`: `shared/`, `curriculum/`, and `analytics/` with workspace manifests (34 tracked files).
- `database/`: Drizzle schema, SQL migrations, Supabase manifest and RLS migration (18 tracked files).
- `infrastructure/`: CI helper scripts and deployment documentation (5 tracked files).
- `tests/`: `unit/`, `integration/`, `e2e/` and `performance/` (60 tracked files).
- `app/`: unchanged URL structure (123 tracked files); pages and API routes remain here because Next.js requires the App Router at the build root.
- `public/`, `middleware.ts`, `next.config.ts`, `tsconfig.json`, `package.json` remain at the root for Vercel and existing URLs.

Moves: 260 files moved with `git mv`; 941 import specifiers rewritten across 259 files; 89 files updated for moved path strings; additional test/script data paths corrected to `packages/curriculum/v2/data`, `services/execution/rebuilt` and `packages/curriculum/supplement-*.ts`.

## 2. Repository tree

```text
.
├── .github/workflows/
│   ├── ci-cd.yml              verify, Vercel preview, Vercel production, smoke, rollback
│   ├── database.yml           path-filtered DB validation and staging → production sync
│   └── database-backup.yml    scheduled public schema/data backup
├── app/                       Next.js pages, layouts and thin API route handlers
├── backend/                   auth, db, platform, rpg, profile, progress, curriculum, domains
├── database/                  schema.ts, migrations/, supabase/ manifest + RLS migration
├── docs/                      architecture/, cicd.md, deployment.md, reports and evidence
├── frontend/                  components/, styles/, lib/
├── infrastructure/            ci/ helper scripts
├── packages/                  shared/, curriculum/, analytics/ (npm workspaces)
├── public/                    static assets, runner sandbox frame, PWA files
├── scripts/                   operational, build and curriculum tooling
├── services/                  ai/, execution/, worker/ (npm workspaces)
├── tests/                     unit/, integration/, e2e/, performance/
├── middleware.ts              CSP and private-page cookie gate
├── next.config.ts             Next.js headers, tracing and build config
├── drizzle.config.ts          points at database/schema.ts and database/migrations
└── package.json               root Next.js app + workspaces
```

## 3. Architecture and diagrams

- Main README: architecture overview and Mermaid diagrams for authentication, grading, XP progression, database operations and deployment.
- `docs/architecture/README.md`: module boundaries and design rules.
- `docs/architecture/dependency-map.md`: pre-restructure inventory, full old → new mapping and dependency direction.
- Per-directory READMEs: `app/`, `frontend/`, `backend/`, `database/`, `services/` (+ `ai`, `execution`, `worker`), `packages/` (+ `shared`, `curriculum`, `analytics`), `infrastructure/`, `tests/` (+ 4 subdirs), `scripts/`.

## 4. CI/CD path triggers

- `.github/workflows/ci-cd.yml`: pull request and `main` verification, production build, preview deployment on PRs, production deployment with smoke check and automatic rollback. It no longer contains database sync jobs.
- `.github/workflows/database.yml`: triggers only on pushes touching `database/**`, `backend/db/**`, migration CI helpers, `tests/integration/check-foundation.ts` or the workflow itself, plus manual dispatch. Runs validation, then staging sync, then production sync when flags and secrets exist.
- `.github/workflows/database-backup.yml`: unchanged scheduled backup workflow.
- Frontend-only changes do not trigger the database workflow.

## 5. Local verification

| Check | Result |
| --- | --- |
| TypeScript `tsc --noEmit` | exit 0 |
| Production build (`next build --webpack`, Node 24 wrapper) | exit 0 |
| Repository safety/secret scan | pass (668 tracked files after staging; no forbidden files or secret patterns) |
| Migration manifest/journal/policy | pass: 11 migrations, unique versions, additive policy |
| Supabase bundle order and RLS | pass: 10 applied, 1 Supabase-only skipped, 42 tables, all RLS enabled |
| PGlite foundation | 22/22 |
| Resilience unit check | 13/13 |
| Shared cache unit check | 18/18 |
| RPG unit check | 23/23 |
| Job queue integration | 19/19 |
| XP idempotency integration | 13/13 |
| Curriculum/engine `verify-v2.ts` | 4216/4216 |
| Workspace lockfile (`npm install --package-lock-only` + `npm ci --dry-run`) | pass; 6 workspace packages linked |
| Workflow YAML parse | pass for `ci-cd.yml`, `database.yml`, `database-backup.yml` |
| Stale old-path search (active code/config) | no remaining old module paths |

## 6. Migration status

- Production database: unchanged in this pass; schema remains through `0007_hot_path_indexes`.
- `0008_background_jobs.sql`: local and manifest-mapped (`20261226000000`), pending because no staging database or Supabase credentials exist.
- `0009_enable_rls_public_tables.sql`: local only in Git; maps to existing production version `20261220132059` (`enable_rls_public_tables`) so fresh staging gets the same RLS policy without duplicate history.
- `0000`–`0007` and World Hunters migration: mapped unchanged to existing production versions.
- No data, accounts, progress, XP or levels were modified or deleted.

## 7. GitHub and deployment verification

- Restructuring commit: `05774a4701edbc34aa88d6808533176538edc87a` (`05774a4`), pushed to `origin/main`.
- GitHub Actions CI/CD run `51806849812`: success. Verify job passed all steps (locked `npm ci` with workspaces, typecheck, repository safety scan, migration manifest/policy, PGlite foundation 22/22, migration bundle/RLS, unit/integration checks, dependency audit, production build). `deploy-preview` and `deploy-production` skipped because repository variables/secrets are absent; see `docs/cicd.md`.
- GitHub Actions Database sync run `51806849779`: success for `validate-migrations` (manifest, foundation, bundle/RLS). `database-staging` and `database-production` skipped because `SUPABASE_STAGING_ENABLED`/`SUPABASE_PRODUCTION_ENABLED` and database secrets are absent. The workflow triggered because this push changed database paths. A docs-only follow-up push does not touch database paths and should not trigger this workflow.
- Vercel deployment: `Vercel` commit status success for `05774a4`; deployment URL `https://vercel.com/svsramakrishnanaidu-rgb/zora/AExwo33W4TTZsPWrcRqZMq7apvdL`. Deployed by the existing Vercel Git integration; the Actions Vercel CLI job was skipped as configured.
- Production smoke check (`BASE_URL=https://zora-snowy.vercel.app node infrastructure/ci/smoke-production.mjs`): 7/7 passed — home, learn, login, runner frame CSP split, session API, leaderboard API, grading health.
- CI runs: [CI/CD](https://github.com/svsramakrishnanaidu-rgb/zora/actions/runs/51806849812), [Database sync](https://github.com/svsramakrishnanaidu-rgb/zora/actions/runs/51806849779).

## 8. Remaining limitations

- GitHub repository variables/secrets are still not configured: `VERCEL_DEPLOY_ENABLED`, `SUPABASE_STAGING_ENABLED`, `SUPABASE_PRODUCTION_ENABLED`, `SUPABASE_BACKUP_ENABLED`, `VERCEL_TOKEN`, `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID`, `SUPABASE_STAGING_DB_URL`, `SUPABASE_PRODUCTION_DB_URL`.
- No staging Supabase database exists; database migration workflow staging/production jobs have not run against real Supabase.
- Vercel CLI deploy, preview deployment, automatic rollback and scheduled backup have not run against real services; Vercel Git integration currently deploys pushes to `main`.
- Migration `0008_background_jobs` is not applied to production; the worker is not deployed and `ZORA_QUEUE_ENABLED` is off.
- ESLint/style linting is not configured; CI uses typecheck, tests, safety scan, audit and build.
- Browser end-to-end checks that need a running local server and multi-host load tests were not part of this restructuring pass.
