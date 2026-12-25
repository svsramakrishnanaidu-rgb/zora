# Dependency map and restructuring record

Generated: 2026-12-25

## 1. Pre-restructure inventory

The inspection covered all tracked files before the move:

- 638 tracked files in the repository.
- 393 TypeScript/JavaScript source files.
- 118 Next.js routes, pages and layouts under `app/`.
- 122 modules under `lib/`.
- 54 UI components under `components/`.
- 91 scripts under `scripts/`.
- 8 SQL files in `migrations/`, 1 SQL file in `supabase/migrations/`, plus Drizzle journal/meta files.
- 2 GitHub Actions workflows and 5 CI helper scripts.

Import counts before the move:

- 401 `@/lib/*` imports across 137 files.
- 262 `@/components/*` imports across 82 files.
- 99 relative `../lib/*` imports in scripts.
- 0 relative component imports.
- No routes were under a custom app root; Vercel builds the Next.js app from the repository root.

## 2. Constraints that shaped the new layout

1. **Next.js App Router requires `app/` at the project root** unless the Vercel project root is changed. The root stays the application root to preserve Vercel settings, build command, and every URL.
2. **`public/` and `middleware.ts` must stay at the root** for static assets and CSP/private-page gating.
3. **App API route handlers stay in `app/api/*`** as thin adapters. Reusable server logic moves to `backend/` and `services/`.
4. **Database migration history must not change.** Existing production versions in `supabase_migrations.schema_migrations` are mapped one-to-one in `database/supabase/migrations.manifest.json`.
5. **No schema or data changes** were made by the move. Production remains on the existing schema; worker queue migration is still pending until staging credentials exist.

## 3. Dependency direction after restructuring

```mermaid
flowchart TD
    APP["app/ (routes and pages)"] --> FRONT["frontend/ (components, styles, client libs)"]
    APP --> BACK["backend/ (auth, db, rpg, profile, curriculum, world-hunters)"]
    APP --> AI["services/ai"]
    APP --> EXEC["services/execution"]
    FRONT --> SHARED["packages/shared"]
    FRONT --> CURR["packages/curriculum"]
    FRONT --> ANA["packages/analytics"]
    BACK --> DB["database/ (schema, migrations, RLS)"]
    BACK --> SHARED
    BACK --> CURR
    BACK --> ANA
    EXEC --> CURR
    EXEC --> SHARED
    AI --> SHARED
    WORKER["services/worker"] --> BACK
    WORKER --> DB
    TESTS["tests/*"] --> APP
    TESTS --> BACK
    TESTS --> AI
    TESTS --> EXEC
    TESTS --> SHARED
    TESTS --> CURR
```

## 4. File mapping

### Frontend

| Old location | New location |
| --- | --- |
| `components/**` | `frontend/components/**` |
| `app/globals.css` | `frontend/styles/globals.css` |
| `lib/bookmarks.ts` | `frontend/lib/bookmarks.ts` |
| `lib/ide/**` | `frontend/lib/ide/**` |
| `lib/offline/**` | `frontend/lib/offline/**` |
| `lib/prefs/performance.ts` | `frontend/lib/prefs/performance.ts` |
| `lib/runner.ts` | `frontend/lib/runner.ts` |
| `lib/profile/save.ts` | `frontend/lib/profile-save.ts` |
| `lib/supabase/browser.ts` | `frontend/lib/supabase-browser.ts` |
| `lib/zeo/**` | `frontend/lib/zeo/**` |

### Backend

| Old location | New location |
| --- | --- |
| `lib/admin/**` | `backend/admin/**` |
| `lib/auth/**` | `backend/auth/**` |
| `lib/email.ts` | `backend/auth/email.ts` |
| `lib/supabase/auth.ts` | `backend/auth/supabase.ts` |
| `lib/db/index.ts` | `backend/db/index.ts` |
| `lib/cache.ts`, `lib/rate-limit.ts`, `lib/redis.ts`, `lib/resilience.ts`, `lib/http.ts`, `lib/log.ts` | `backend/platform/*` |
| `lib/observability/metrics.ts` | `backend/platform/observability/metrics.ts` |
| `lib/rpg/**` | `backend/rpg/**` |
| `lib/profile/server.ts` | `backend/profile/server.ts` |
| `lib/curriculum/v2/progress-server.ts` | `backend/progress/server.ts` |
| `lib/curriculum/v2/server.ts` | `backend/curriculum/server.ts` |
| `lib/company/**` | `backend/company/**` |
| `lib/mp/**` | `backend/mp/**` |
| `lib/world-hunters/**` | `backend/world-hunters/**` |

### Shared packages

| Old location | New location |
| --- | --- |
| `lib/types.ts`, `lib/format.ts`, `lib/i18n.ts`, `lib/assets.ts`, `lib/worlds.ts`, `lib/profile-config.ts` | `packages/shared/*` |
| `lib/intelligence/**` | `packages/analytics/**` |
| `lib/quests/**` | `packages/curriculum/quests/**` |
| `lib/curriculum/index.ts`, `lessons/**`, `levels.ts`, `supplement-data.ts`, `supplement-keys.ts`, `types.ts` | `packages/curriculum/*` |
| `lib/curriculum/v2/data/**`, `engine.ts`, `ranks.ts`, `starters.ts`, `grading.ts`, `native/starters.ts` | `packages/curriculum/v2/*` |

### Services

| Old location | New location |
| --- | --- |
| `lib/ai/**`, `lib/localTutor.ts`, `lib/mentorPrompt.ts` | `services/ai/**` |
| `lib/curriculum/v2/exec-graders.ts`, `hidden.ts`, `lab-rules.ts`, `ts-native.ts`, `web-specs.ts` | `services/execution/*` |
| `lib/curriculum/v2/native/**` (except `starters.ts`), `rebuilt/**` | `services/execution/native/**`, `services/execution/rebuilt/**` |
| `lib/jobs/**` | `services/worker/jobs/**` |
| `scripts/worker.ts` | `services/worker/worker.ts` |

### Database, infrastructure, tests

| Old location | New location |
| --- | --- |
| `migrations/**` | `database/migrations/**` |
| `lib/db/schema.ts` | `database/schema.ts` |
| `supabase/migrations.manifest.json` | `database/supabase/migrations.manifest.json` |
| `supabase/migrations/20261220000000_world_hunters.sql` | `database/supabase/migrations/20261220000000_world_hunters.sql` |
| `scripts/ci/**` | `infrastructure/ci/**` |
| `scripts/verify-*`, `scripts/check-*`, `scripts/eval-*` | `tests/unit`, `tests/integration`, `tests/e2e` |
| `scripts/bench-db-volume.ts`, `load-*`, `measure-performance.mjs`, `lighthouse.ts` | `tests/performance` |
| Operational build/DB/import scripts | remain in `scripts/` |

## 5. Import and path changes

- 941 import specifiers were rewritten to the new locations using the `@/*` TypeScript alias.
- Relative imports in `.mjs` files were rewritten relative to the new file locations because Node ESM does not use TypeScript path aliases.
- `drizzle.config.ts` now points to `database/schema.ts` and `database/migrations`.
- Database scripts, PGlite tests and Drizzle rollback checks read `database/migrations`.
- Supabase CLI helpers read `database/supabase/migrations.manifest.json` and `database/migrations`.
- `.github/workflows/ci-cd.yml` uses `infrastructure/ci/*` and `tests/*` paths.
- A new `.github/workflows/database.yml` uses GitHub `paths` filters so frontend-only changes do not trigger database validation or migrations.

## 6. Verification after the move

- TypeScript type check: passed.
- Repository safety scan: passed.
- Migration manifest check: 11 migrations, journal aligned, additive policy holds.
- PGlite migration bundle: 42 tables, all RLS enabled.
- Foundation checks: 22/22.
- Unit checks: resilience 13/13, shared cache 18/18, RPG 23/23.
- Integration checks: jobs 19/19, XP idempotency 13/13.
- Production build and CI run: recorded in the final restructuring verification report.
