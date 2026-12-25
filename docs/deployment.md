# Deployment

This guide covers a Node deployment of ZORA. For a local setup, start with the [README](../README.md#installation). For language runners and Chromium, see [grading requirements](deployment-requirements.md).

## 1. Requirements

- Node.js 24 and npm for the web app. Use Bun 1.3 or later for the database and verification scripts. The [project](../package.json) pins the Node major version to 24.
- A PostgreSQL 14+ database with a connection URL. The app uses `postgres-js` and Drizzle.
- Optional integrations include an AI provider key (Groq, Gemini, Z.AI, NVIDIA, OpenRouter, Cloudflare, xAI), ElevenLabs for voice, Tavily for research.
- For compiled language tracks, plan for a compatible code execution service or a supported runner.

## 2. Environment

For local work, copy `.env.example` to `.env.local`. Set production values on the host. Keep local secrets out of Git.

| Name | Needed | Meaning |
| --- | --- | --- |
| `DATABASE_URL` | yes | `postgres://user:pass@host/db`. Use `?sslmode=require` on managed hosts. |
| `AUTH_SECRET` | yes | A unique random secret for this environment. Keep it server-side. |
| `APP_URL` | yes | Application origin, including the scheme. |
| `NEXT_PUBLIC_SITE_URL` | yes | Public origin, used for canonical URLs, sitemap and Open Graph. |
| `GROQ_API_KEY`, `GEMINI_API_KEY`, `OPENROUTER_API_KEY`, `ZAI_API_KEY`, `NVIDIA_API_KEY`, `CLOUDFLARE_API_TOKEN`, `XAI_API_KEY` | optional | Server-side AI providers. |
| `ELEVENLABS_API_KEY`, `TAVILY_API_KEY` | optional | Voice and research. |
| `OLLAMA_BASE_URL` | optional | Local model server. |
| `ZEO_DAILY_TOKEN_BUDGET`, `ZEO_DAILY_COST_USD` | optional | ZEO spend limits. Check the configured token and cost budgets before launch. |
| `AI_PROVIDER_ORDER` | optional | Comma-separated route order. |
| `EXECUTION_API_URL` | optional | Code execution service for compiled languages. |

## 3. Database

Install the locked dependencies with `npm ci` in the repository root before running any scripts.

**PostgreSQL.** Point `DATABASE_URL` at the intended PostgreSQL database. Check the target and take a backup before migrating an existing environment. The [migration command](../scripts/db-migrate.ts) connects over PostgreSQL and uses the [Drizzle journal](../database/migrations/meta/_journal.json).

```bash
bun run db:migrate
```

**Local PGlite.** For a fresh local instance, `bun run dev:db` applies the SQL files if the users table is absent, then listens on `127.0.0.1:5432`. Configure the web app with the matching socket URL from the [local setup](../README.md#run-locally). Skip `db:migrate` on this path. The bootstrap does not upgrade an existing schema. A `pglite:` directory URL is a separate [in-process mode](../backend/db/index.ts) and cannot be passed to the PostgreSQL migration script.

If an administrator is needed on a fresh install, an operator can assign the role to an existing account.

```bash
bun scripts/set-role.ts you@example.com admin
```

## 4. Build and run

```bash
npm run typecheck
npm run build
npm run start:node24
```

`npm ci` runs `scripts/patch-next-server.mjs` from the `postinstall`
script. It patches `node_modules/next/dist/server/next-server.js` so
`getMiddlewareConfig()` returns `undefined`. This supports Cloudflare Workers builds where Next.js 16.5 would otherwise load `functions-config-manifest.json` with a
dynamic `require` that fails on the Worker and makes every server route return
500. The script is safe to run many times and prints "signature not found" if a
future Next.js release changes the method.

Use one Node process per instance. Rate limits and ZEO health live in memory, so several instances need a shared limiter (Redis) before you scale out.

## 5. HTTPS and headers

Run behind a TLS-terminating proxy. Review the headers configured in `next.config.ts` and the middleware.

- Content-Security-Policy (scripts, styles, images, frames, workers)
- X-Content-Type-Options, Referrer-Policy, X-Frame-Options
- Permissions-Policy, Cross-Origin-Opener-Policy
- Strict-Transport-Security (enable only after HTTPS works)
- API replies use `Cache-Control: no-store` and `X-Frame-Options: DENY`.
- Check admin responses for `no-store` and `X-Robots-Tag: noindex`.

## 6. PWA

`public/sw.js` caches the shell and visited pages. It does not cache `/api`, `/admin`, `/match`, `/account`, `/login`, `/register`, `/reset`. Bump `VERSION` when you change the caching rules.

## 7. Health checks

- `GET /api/health/grading` checks the grading dependencies. Add `?deep=1` for the extended check. A healthy response alone cannot establish coverage for each track.
- `GET /api/ai/status` — providers, ZEO health, budget.
- `GET /api/admin?section=health` — database and table list (admin only).
- `GET /api/admin` — counts and recent audit rows (admin only).
- `GET /api/mp/rooms` — lobby read.

## 8. Deployment scope and CI/CD

- GitHub Actions application workflow: `.github/workflows/ci-cd.yml` runs verification, build and Vercel preview/production deployment. See [CI/CD and automatic synchronization](cicd.md) for variables, secrets, environments, migration policy and rollback.
- Path-filtered database workflow: `.github/workflows/database.yml` validates migrations, syncs staging and then production only when database, backend/db or migration CI paths change.
- Database backup workflow: `.github/workflows/database-backup.yml` runs daily when `SUPABASE_BACKUP_ENABLED=true` and `SUPABASE_PRODUCTION_DB_URL` is set.
- Pre-restructure verification: push `79de3bf` passed CI and Vercel Git integration deployed it with smoke checks 7/7. Repository restructuring verification is recorded in `docs/restructure-report.md` and `docs/cicd-verification.json`. Vercel CLI deploy/rollback and database migration jobs remain skipped until repository variables and secrets are configured.
- No error tracking service is connected. Logs go to stdout.
- The [production grading report](production-verification.json) records one run against [ZORA on Vercel](https://zora-snowy.vercel.app). Match the recorded commit and tracks to the release you are evaluating.
