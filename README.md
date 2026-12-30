# ZORA

**Learning platform** · TypeScript · Next.js · PostgreSQL

<table>
<tr>
<td width="48%" valign="top"><img src="public/assets/zora/Banners/hunter-banner.webp" alt="ZORA mountain citadel" width="100%"></td>
<td width="52%" valign="top">
<h3>Project overview</h3>
<p>Deployed application; sign-in required</p>
<p>Try an authenticated coding task or inspect the regression tests.</p>
<p><a href="tests/integration/verify-xp-idempotency.ts">XP idempotency</a> · <a href="tests/integration/runner-isolation.mjs">Runner isolation</a></p>
<p><a href="docs/architecture/README.md">Engineering notes</a> · <a href="https://github.com/svsramakrishnanaidu-rgb/zora/actions">Build history</a></p>
</td></tr>
</table>

[Architecture](#architecture) · [Testing](#testing) · [Security](#security)

---

ZORA turns data structures, algorithms and full-stack development into a coding game. Write code in the browser, ask Professor Zora for a hint, and use real test results to refine your answer. First passes earn XP for your Hunter.

**[Start learning](https://zora-snowy.vercel.app/learn)** · **[Try a TypeScript task](https://zora-snowy.vercel.app/learn/TS/1)** · **[Roadmap](https://zora-snowy.vercel.app/roadmap)** · **[Architecture](docs/architecture/README.md)** · **[CI/CD](docs/cicd.md)**

Sign in to access the learning workspace. Authentication pages remain public.

## Features

| Area | What it includes |
| --- | --- |
| Learn | 15 active tracks, 100 tasks each, in-browser editing, sample runs and strict test grading |
| Practice labs | 500 labs across 10 projects with feature-level checks and evidence review |
| Hunter progression | XP, levels, ranks, badges, quests, chapters, boss challenges, story and skill tree |
| Accounts | Mandatory sign-in for app pages, server-verified sessions, email/password, reset and OAuth with Supabase |
| Professor Zora | Provider gateway, hints, local tutor fallback, streaming chat, memory, budgets and health checks |
| Community | Leaderboard, guilds, multiplayer rooms, forum threads, notifications, public profiles |
| World Hunters | Authenticated site-wide presence, per-tab heartbeats, shared database state, directory and visibility preferences |
| Moderation | Server-observed risk signals, warning history, report review, account suspension and appeals |
| Learning workspace | Fullscreen learning mode, code editor, sample execution and test feedback |
| Offline | PWA shell, IndexedDB progress cache and sync |
| Operations | Shared cache, Redis rate limits, circuit breakers, retries, job queue, worker, metrics |

## Current release and engineering evidence

The application revision [`1c6e928`](https://github.com/svsramakrishnanaidu-rgb/zora/commit/1c6e928bbbc8f29f7b57e57ce454b8b43ded4426) was checked on December 30, 2026. GitHub reported successful build/test, dependency audit and repository secret scan, and CodeQL analysis. Vercel reported a successful deployment.

[Auth and presence regression](tests/integration/verify-auth-presence.ts) · [Fullscreen regression](tests/integration/verify-learn-fullscreen.ts) · [Moderation documentation](docs/anti-cheat-moderation.md) · [Owner-action checklist](docs/owner-action-checklist.md)

The 1,500 learning tasks and 500 labs describe curriculum size. Runtime availability varies by language and environment. A successful build does not establish that every task, external provider or load target works in production. The GitHub Actions-managed Vercel deployment jobs were skipped at the reviewed revision; the Vercel Git integration reported success. For a dated record of earlier performance measurements, see [final verification](docs/final-verification.md).

## Architecture

ZORA is a single Next.js application with modular monorepo directories. Next.js App Router files stay in the root `app/` directory because the framework requires that location and Vercel builds from the repository root. Pages and API route handlers are thin adapters over backend, service and package modules.

```mermaid
flowchart LR
    Browser["Browser / PWA"] --> Next["Next.js App Router (app/)"]
    Next --> Frontend["frontend/ components, styles, client logic"]
    Next --> API["app/api route handlers"]
    API --> Backend["backend/ auth, db, rpg, profile, curriculum, world-hunters"]
    API --> AI["services/ai"]
    API --> Exec["services/execution"]
    Backend --> DB["database/ schema, migrations, RLS"]
    Backend --> Shared["packages/shared + packages/curriculum"]
    Frontend --> Shared
    Exec --> Shared
    AI --> Shared
    Workflow["GitHub Actions (ci-cd, database, backup)"] --> Vercel["Vercel deployment"]
    Workflow --> Supabase["Supabase migrations"]
    Vercel --> Next
    Supabase --> DB
```

### Repository layout

```text
app/                 Next.js App Router pages and API route handlers
frontend/            UI components, styles, client-side logic and browser helpers
backend/             Auth, DB access, RPG/XP, profile, curriculum server, rate limits, cache
services/
  ai/                Professor Zora gateway, providers, tutor, memory and evaluations
  execution/         Code grading adapters, sandboxes, hidden tests and language specs
  worker/            Durable job queue, handlers, scheduler and worker process
packages/
  shared/            Shared types, formatting, asset metadata and validation helpers
  curriculum/        Track data, quests, lessons, progression engine and ranks
  analytics/         Learner analytics and reports shared by client and server
database/            Drizzle schema, SQL migrations, Supabase manifest and RLS policies
infrastructure/      CI helper scripts and deployment verification
tests/               Unit, integration, end-to-end and performance tests
docs/                Reports, deployment guides and architecture diagrams
scripts/             Operational, build and curriculum tooling
public/              Static assets and runner sandbox frame (required at root by Next.js)
middleware.ts        CSP headers and private-page cookie gate (required at root by Next.js)
```

See [docs/architecture/dependency-map.md](docs/architecture/dependency-map.md) for the pre-restructure dependency map and file moves.

## Technology stack

- **Runtime:** Node.js 24, Bun 1.3+ for scripts/tests
- **Application:** Next.js 16 (App Router), React 19, TypeScript 5.7, Tailwind CSS 4
- **Editor and runner:** CodeMirror 6, Pyodide, sql.js, QuickJS, PGlite, Playwright Chromium
- **Database:** PostgreSQL / Supabase, Drizzle ORM, postgres-js
- **Resilience:** shared Redis REST cache/rate limits with memory fallback, circuit breakers, retries, cache stampede lock, Postgres job queue
- **AI:** OpenAI-compatible providers with local lesson fallback
- **Delivery:** GitHub Actions, Supabase CLI, Vercel

## Installation

Use Node.js 24 (pinned in `.nvmrc`), npm and Bun 1.3 or later.

```bash
git clone https://github.com/svsramakrishnanaidu-rgb/zora.git
cd zora
npm ci
cp .env.example .env.local
```

For a local database, start the PGlite development server in a second terminal:

```bash
bun run dev:db
```

Set these values in `.env.local` (`AUTH_SECRET` must be a random value of 32+ characters):

```dotenv
DATABASE_URL=postgres://postgres@127.0.0.1:5432/postgres
AUTH_SECRET=
APP_URL=http://127.0.0.1:3000
NEXT_PUBLIC_SITE_URL=http://127.0.0.1:3000
```

Install the browser used for HTML/CSS grading, then start the app:

```bash
npx playwright install chromium
node scripts/run-with-node24.mjs node_modules/next/dist/bin/next dev --webpack --port 3000
```

Open [http://127.0.0.1:3000](http://127.0.0.1:3000). Optional AI, Redis, email, Supabase, execution and queue variables are documented in `.env.example`.

## Testing

Run commands from the repository root.

| Command | Purpose |
| --- | --- |
| `npm run typecheck` | TypeScript check |
| `npm run build` | Production Next.js build |
| `npm run test:unit` | Resilience, cache and RPG unit checks |
| `npm run test:integration` | Migration foundation, job queue and XP idempotency checks |
| `npm run db:check` | PGlite schema, RLS and rollback coverage |
| `npm run verify:v2` | Curriculum, lab, XP and unlock engine checks |
| `npm run verify:grading` | Grading behavior check (needs installed runtimes) |
| `npm run verify:quests` | Quest reference outputs |
| `node infrastructure/ci/prepare-supabase-migrations.mjs --check` | Migration manifest, journal and policy |
| `node infrastructure/ci/verify-supabase-bundle.mjs` | Migration bundle order and RLS |

Browser, end-to-end and performance checks live in `tests/e2e` and `tests/performance`. Some need a running server, a disposable account or extra runtimes; see [tests/README.md](tests/README.md).

## Authentication flow

```mermaid
flowchart TD
    A[Browser login or OAuth start] --> B[POST /api/auth/login or OAuth route]
    B --> C[backend/auth validates credentials or provider token]
    C --> D{Valid?}
    D -- No --> E[401 or generic error]
    D -- Yes --> F[Create session row with hashed token]
    F --> G[Set HttpOnly Secure SameSite cookie]
    G --> H[Protected page or API request]
    H --> I[middleware checks public allowlist and session cookie]
    I --> J[Server layout or API validates session]
    J --> K[Authorize role and return data]
```

- Authentication pages and the isolated static runner remain public. App pages require a verified session; protected APIs reject unauthenticated requests. Public API exceptions are defined in [route-access.ts](backend/auth/route-access.ts).
- Passwords use salted hashing in `backend/auth/password.ts`.
- Session token hashes live in the `sessions` table; private data is never cached.
- OAuth callbacks and Supabase access-token login are handled in `app/api/auth/*` and `backend/auth/*`.
- Register and reset emails use `backend/auth/email.ts`; without provider keys production hides links.

## World Hunters presence

```mermaid
flowchart TD
    A["Authenticated app layout"] --> B["Register tab connection"]
    B --> C["Verify session and visibility"]
    C --> D["Store heartbeat and expiry"]
    D --> E["Aggregate active connections"]
    E --> F["Publish allowed status to directory"]
    G["Tab closes or heartbeat expires"] --> E
    H["Sign out clears session connections"] --> E
```

Presence starts from the authenticated layout, so navigating between learning and dashboard pages can keep a hunter online. Closing one tab does not end another active connection. The [presence API](app/api/world-hunters/presence/route.ts), [migration](database/migrations/0011_world_hunters_presence.sql) and [local browser test](tests/integration/verify-auth-presence.ts) describe and exercise the implementation. Production cross-instance behavior still needs a dedicated live regression after the latest migration.

## Grading flow

```mermaid
flowchart TD
    A[Learner clicks Run or Check Answer] --> B[TaskWorkspace sends code to API]
    B --> C[/api/curriculum/check route adapter/]
    C --> D[services/execution selects runner]
    D --> E{Runtime}
    E -- HTML/CSS --> F[Playwright browser and web specs]
    E -- SQL --> G[PGlite or isolated SQL grading database]
    E -- JS/PY/TS --> H[Local sandbox or external execution API]
    E -- Compiled tracks --> I[Piston/Paiza or configured execution service]
    F --> J[Hidden tests and assertions]
    G --> J
    H --> J
    I --> J
    J --> K{Passed?}
    K -- No --> L[Return failed checks, no XP]
    K -- Unavailable --> M[Keep draft and pause timer]
    K -- Yes --> N[Save progress and grant XP once]
```

The grading core lives in `services/execution/`. It uses bounded local concurrency, circuit breakers and retries. The browser never decides pass/fail.

## XP progression flow

```mermaid
flowchart TD
    A[Verified first pass] --> B[Open transaction in backend/rpg]
    B --> C[Lock learner profile row FOR UPDATE]
    C --> D{Unique XP event exists?}
    D -- Yes --> E[Return existing total, skip profile write]
    D -- No --> F[Insert xp_events row once]
    F --> G[Update profile XP and level]
    G --> H[Unlock next tasks, quests, ranks and badges]
    H --> I[Sync learner_progress and profile]
    E --> J[Idempotent response]
    I --> J
```

- Duplicate claims cannot pay twice: a unique index guards `xp_events`, and duplicate claims skip the profile update.
- Progress merges use the shared pure engine in `packages/curriculum/v2/engine.ts`.

## Database operations

```mermaid
flowchart TD
    A[Change Drizzle schema or add SQL migration] --> B[database/migrations + meta journal]
    B --> C[Update database/supabase/migrations.manifest.json]
    C --> D[CI: manifest, additive policy, PGlite foundation and bundle/RLS checks]
    D --> E[Database workflow runs only when DB paths change]
    E --> F[Backup production public schema and data to artifact]
    F --> G[Supabase CLI db push to staging]
    G --> H[Verify staging migration history, tables, indexes and RLS]
    H --> I{Staging passes?}
    I -- No --> J[Stop, do not touch production]
    I -- Yes --> K[Supabase CLI db push to production]
    K --> L[Verify production schema and RLS]
```

- Schema: `database/schema.ts`
- App SQL migrations: `database/migrations/*.sql` with `database/migrations/meta/_journal.json`
- Supabase-specific migration and manifest: `database/supabase/`
- Existing production migration versions are preserved in the manifest, so `db push` applies only pending migrations and never creates duplicate history.
- Destructive SQL is blocked by the migration policy; production migrations are additive and backward compatible.
- Do not run `supabase db reset` or delete production data.

## Deployment

```mermaid
flowchart TD
    A[Push or pull request] --> B[CI/CD verify: npm ci, typecheck, security scan, PGlite checks, unit/integration tests, audit, build]
    B --> C{Event}
    C -- Pull request --> D[Vercel preview build and deploy]
    C -- Push main --> E[Vercel production deploy job]
    A --> F{Database paths changed?}
    F -- Yes --> G[Database sync workflow: validate, staging, production]
    F -- No --> H[Skip database workflow]
    E --> I[Smoke check production URL]
    I -- Pass --> J[Release verified]
    I -- Fail --> K[vercel rollback to previous ready deployment and fail job]
```

- CI/CD workflow: `.github/workflows/ci-cd.yml`
- Path-filtered database workflow: `.github/workflows/database.yml`
- Daily backup workflow: `.github/workflows/database-backup.yml`
- Vercel project builds from the repository root, so `app/` and `public/` stay at root.
- One-time GitHub variables, secrets and environments are listed in [docs/cicd.md](docs/cicd.md). When they are missing, deployment and migration jobs skip and report as blocked.
- Vercel deploy from Git remains active until Actions Vercel secrets are configured; disable duplicate Git production deploys after enabling the workflow.

## Security

- Secrets stay in `.env.local` or host environment variables; only `.env.example` and `.env.production.example` are tracked.
- CI runs a tracked-file secret scan (`infrastructure/ci/check-repository-safety.mjs`).
- Main pages use a CSP without `'unsafe-eval'`; the isolated `/runner-frame.html` sandbox has its own policy.
- SQL migrations enable row-level security for application tables. Verify the deployed schema and policies when applying migrations.
- Private learner data is never stored in the public cache.

## License

All rights reserved. Source is visible in this public repository; no open-source license is granted.
