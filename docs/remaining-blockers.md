# Remaining Blockers and Untested Areas

Generated: 2026-12-24 completion pass; updated 2026-12-25 (database/shared-cache pass, Phase 2 pass and repository restructuring pass)
Production application: https://zora-snowy.vercel.app — repository restructuring commit `05774a4` passed CI/CD run `51806849812`, database workflow validation run `51806849779`, Vercel deployment status success and production smoke 7/7. Pre-restructure CI/CD pass was `79de3bf` (run `51802769314`).
Latest code: Phase 2 plus CI/CD workflow on `main`; see `docs/cicd-verification.json`. Production database unchanged (`0007` live; `0008` and `0009` local only).

## Repository restructuring pass (2026-12-25)

- Reorganized the repo into `frontend/`, `backend/`, `services/{ai,execution,worker}`, `packages/{shared,curriculum,analytics}`, `database/`, `infrastructure/ci`, and `tests/{unit,integration,e2e,performance}`, keeping Next.js App Router files in root `app/`, `public/`, `middleware.ts` and Vercel root build unchanged.
- Rewrote 941 import specifiers in 259 files, updated build/DB/CI path strings, and added per-directory READMEs plus Mermaid architecture diagrams in the root README and `docs/architecture/`.
- Split database CI into `.github/workflows/database.yml` with path filters; `ci-cd.yml` now handles verification and Vercel deployment only. Details: `docs/cicd.md`, `docs/architecture/dependency-map.md`, and `docs/restructure-report.md`.
- Local verification: typecheck, production build, migration manifest check, repository safety scan (668 tracked files), PGlite foundation 22/22, migration bundle order/RLS (42 tables), unit checks (resilience 13/13, cache 18/18, RPG 23/23), integration checks (jobs 19/19, XP 13/13), curriculum `verify-v2` 4216/4216, workspace `npm ci --dry-run` pass.
- External verification: commit `05774a4` pushed to `main`; CI/CD run `51806849812` verify success; Database sync run `51806849779` validation success (staging/production jobs skipped); Vercel deployment success; production smoke 7/7. Details: `docs/restructure-report.md`, `docs/cicd-verification.json`.
- Unchanged blockers: no GitHub repository variables/secrets, no staging database, `0008_background_jobs` not applied to production, worker queue off, Vercel CLI deploy/rollback and Supabase CLI sync unexercised, linting gap. No production schema or data changed in this pass.

## CI/CD synchronization pass (2026-12-25)

- Added `.github/workflows/ci-cd.yml`: verification, security scan, PGlite migration checks, Supabase CLI staging-to-production migration sync on DB changes, Vercel preview deployment, Vercel production deployment, production smoke check and automatic Vercel rollback on failed smoke.
- Added `.github/workflows/database-backup.yml`: daily public schema and data dump when enabled.
- Added `scripts/ci/*`: migration manifest preparation, repository safety/secret scan, migration bundle order/RLS check, remote schema/RLS verification, and production smoke check.
- Added `database/migrations/0009_enable_rls_public_tables.sql` and journal entry; local foundation checks now verify all public tables have RLS enabled. It maps to the existing production `enable_rls_public_tables` version `20261220132059`.
- Added `database/supabase/migrations.manifest.json` so Supabase CLI matches existing production migration versions and only applies pending migrations. Migration policy blocks destructive SQL (`DROP TABLE/COLUMN/SCHEMA/DATABASE/INDEX`, `TRUNCATE`, `DELETE FROM`).
- Details for one-time GitHub variables/secrets/environments: `docs/cicd.md`.
- Verified: GitHub Actions run `51802769314` completed success on push `79de3bf` (verify job 18 steps passed; database and Vercel CLI jobs skipped because flags/secrets are absent). Existing Vercel Git integration deployed `79de3bf`; live smoke passed 7/7 (home, learn, login, runner frame CSP split, session API, leaderboard API, grading health).
- Still blocked: no `VERCEL_TOKEN`/`VERCEL_ORG_ID`/`VERCEL_PROJECT_ID`, no `SUPABASE_STAGING_DB_URL` or `SUPABASE_PRODUCTION_DB_URL`, no staging Supabase project, and no repository variables set. Workflow Vercel and database jobs skip until those exist; the existing Vercel Git integration still deploys pushes to `main`. Vercel CLI deploy, preview, automatic rollback, staging migration sync and backup workflow have not been exercised against real services. Migration `0008` remains local only because staging-before-production verification is not available.
- Linting gap: Next.js 16 removed `next lint` and the project has no ESLint dependency or config. CI runs typecheck, tests, safety scan, dependency audit and production build instead.

## Phase 2 pass (2026-12-25)

Full report: `docs/phase2-report.md` and `docs/phase2-report.json`.

- Added `lib/resilience.ts`: circuit breakers, retries with exponential backoff and jitter, timeouts, and a bounded `ConcurrencyGate` with load shedding. Redis REST calls now fail fast to memory when the circuit opens. Execution adapters use breakers/retries and a bounded local job queue (`ZORA_LOCAL_QUEUE_MAX`).
- Added cache stampede protection in `lib/cache.ts`: in-flight single-flight plus distributed Redis `SET NX PX` lock with bounded wait and fallback.
- Added durable background jobs: migration `0008_background_jobs.sql` (table, dedupe unique index, claim index, RLS enabled), `lib/jobs/queue.ts`, `lib/jobs/handlers.ts`, `lib/jobs/schedule.ts`, `services/worker/worker.ts` and package script `worker`. Migration `0008` is local only and not applied to production; queue is enabled only with `ZORA_QUEUE_ENABLED=1`.
- Fixed XP reward writes in `lib/rpg/server.ts`: claims run in a transaction with a profile row lock; duplicate claims skip the profile write; boss prerequisite is checked in the same transaction.
- Reduced background requests: World Hunters SSE presence now runs only on `/world-hunters`, not on every signed-in page; SSE has a per-instance cap (`ZORA_PRESENCE_MAX_CONNECTIONS`, default 10,000) with 503 backpressure; last-seen writes are queued/throttled. Public forum reads cached 10s; search-index CDN cache extended.
- CSP hardened: main pages no longer allow `'unsafe-eval'`; `'unsafe-eval'` is limited to the isolated `/runner-frame.html` sandbox (own CSP header, `sandbox="allow-scripts"` opaque origin). `'unsafe-inline'` remains on main pages for Next.js inline scripts/styles. Verified in Chromium 7/7.
- Verification: typecheck 0, build 0, `verify-resilience.ts` 13/13, `verify-shared-cache.ts` 18/18 (mock Redis), `verify-jobs.ts` 19/19 (PGlite), `verify-xp-idempotency.ts` 13/13 (PGlite), `check-foundation.ts` 21/21, `check-rpg.ts` 23/23, `verify-csp-runner.mjs` 7/7.
- Synthetic DB volume (20k users, 200k XP events, 20k sessions, 77,632 KB): global leaderboard 0.915 ms with index vs 14.348 ms without (15.68x); weekly leaderboard 14.363 ms vs 68.054 ms (4.74x); 1,000 cached public leaderboard reads caused 1 DB query (99.9% read reduction). See `docs/database-volume-benchmark.json`.
- Local load (single process, PGlite, same Windows host): strict stage gates (p95 < 200 ms, errors < 0.1%) passed at 10 and 100 concurrency on `/learn` (p95 7.3 / 38.2 ms) and cached leaderboard (5.2 / 36.2 ms); `/learn` at 500 failed (p95 595.6 ms, 0 errors). Cached leaderboard at 500/1,000 had 0 errors (p95 653.5 / 668.7 ms). The earlier 168 `ECONNREFUSED` errors were confirmed as client loopback burst on the shared host and disappeared with connection ramp/retry (0 retries needed in this pass).
- New distributed load tooling: `tests/performance/load-generator-worker.mjs` and `tests/performance/load-test-distributed.mjs`. No multi-host staging was available, so stages above local single-process limits were not run. Live production refused unless `ALLOW_PRODUCTION_LOAD_TEST=true`; remote targets require `ALLOW_REMOTE_LOAD_TEST=true`.
- Security check: only `.env.example` and `.env.production.example` are tracked; no `.env.local` or key files in git.

## Database and shared-cache pass (2026-12-25)

- Added optional shared Redis REST support (`lib/redis.ts`) for a shared rate limiter and public read cache.
- Rate limiting now uses one atomic Redis Lua script (`INCR` plus first-window `PEXPIRE`) with hashed keys and a per-process fallback on Redis errors. All 22 rate-limited API routes await it.
- `/api/leaderboard` is cached 20 seconds per scope in Redis/memory; private learner data is not cached.
- `/api/admin/performance` shows cache and rate-limit mode and counters.
- Added migration `0007_hot_path_indexes.sql` with six hot-path indexes. Applied to production Supabase and recorded as version `20261225000000`; all six indexes confirmed present, no data rows changed.
- Typecheck passed, production build passed, `verify-shared-cache.ts` 11/11 (mock Redis), `check-foundation.ts` 18/18.
- Local load (single process, PGlite): cached leaderboard 10 concurrency 559 rps p95 23 ms 0 errors; 100 concurrency 454 rps p95 334 ms 0 errors; 500 concurrency had 168 client `ECONNREFUSED` (server HTTP 200 logged). `/learn` 10 concurrency 335 rps p95 41 ms 0 errors; 100 concurrency p95 517 ms, stopped by the 500 ms safety threshold.
- Maximum verified clean concurrency: 100 on cached leaderboard, 10 on `/learn` under the p95 threshold. Local only.
- Shared Redis was tested against a mock endpoint, not a hosted service.

## Fixed and verified locally in this pass

- Email delivery is implemented with a Resend-compatible HTTP API (`RESEND_API_KEY`, `EMAIL_FROM`, optional `EMAIL_API_URL`).
  - Register sends a verification email; password reset sends a single-use reset email after the response.
  - Development links are hidden when email is configured. Production never shows dev links.
  - Local mock email server received requests with bearer auth, sender, recipient and correct local links.
  - Verification link redirected 307 and marked the email verified. Reset link changed the password, and reuse returned 400.
  - Unknown email addresses produce the same generic reply and send no mail.
  - Browser check showed status messages with 0 dev links and 0 console errors.
- Shared client JavaScript was reduced:
  - Progress chunk reduced from 136 KiB to 49 KiB.
  - Quest dataset (79 KiB) is now a route-only chunk for routes that need it.
  - `/learn` modern JS first load is 691 KiB raw / 213 KiB gzip.
- Local Lighthouse desktop (3-run medians):
  - `/learn`: 96 (LCP 1226 ms, TBT 52 ms).
  - `/dashboard`: 95 (LCP 1286 ms, TBT 70 ms).
- Local grading runner now caps concurrent local processes (`ZORA_LOCAL_JOB_LIMIT`, default 6 on Windows and 8 elsewhere).
  - The timeout failures from the earlier full run were caused by test-harness CPU saturation, not wrong rules.
  - Full `verify-labs.ts` rerun passed **1500/1500** checks.
- Other fixes in this pass:
  - Performance preference hook hydration.
  - Command palette Escape handling.
  - Service worker no longer caches private routes.
  - Metrics CPU/cache reporting.
  - Joined session/profile queries.
  - API rate limits and body guards.
  - Mentor streaming tail handling.
  - Parallel auth writes.
  - Curriculum memoization.
  - Lighthouse script reports one real median run instead of mixing medians.

## Local regression results (latest code)

- TypeScript `tsc --noEmit`: passed.
- Production build `next build --webpack`: passed.
- `verify-all-tasks.ts`: 1500/1500 tasks, 21,429 assertions, 0 failures (1489 auto-gradable, 11 project/manual).
- `verify-labs.ts`: 1500/1500 checks passed.
- `verify-languages.ts`: 49 checks passed, 0 failed.
- `verify-grading.ts`: 152 checks passed, 0 failed.
- `verify-quests.ts`: passed (all code quest expectations match reference solutions).
- `verify-performance-runtime.mjs`: 19/19 + passed true.
- `verify-mobile-widths.mjs`: 66/66, max overflow 0 px.
- `verify-progress.ts`: 9/9.
- `check-rpg.ts`: 23/23.
- `check-intelligence.ts`: 49/49.
- `verify-ranks.ts`: 254.
- Local mock email flow and browser checks: passed as described above.

## Production results on cc7be6e

- Vercel deployment succeeded: `cc7be6e` is live at https://zora-snowy.vercel.app.
- Smoke checks: `/login`, `/learn`, `/dashboard`, `/reset`, `/api/auth/session` return 200; invalid login returns 401; forgot unknown email returns 200 with generic reply and `emailNotice`.
- New reset page copy "We send a reset link to the address on your account." is live.
- Supabase Google authorize probe returns 302 to `accounts.google.com` with the production callback URL.
- Production Lighthouse (3-run medians):
  - Desktop: `/login` 96, `/learn` 89 (LCP 1352 ms, TBT 155 ms), `/dashboard` 89 (LCP 1438 ms, TBT 139 ms).
  - Mobile: `/login` 99, `/learn` 98, `/dashboard` 98.
- Production email provider is not configured: forgot-password response has `emailNotice: "Email delivery is not connected yet."`.

## Remaining external blockers and owner actions

1. **Live email provider setup.** Production needs `RESEND_API_KEY` and `EMAIL_FROM` (sender on a verified domain) in Vercel. No live provider email was sent here. Without these values, production shows the email-not-configured message and hides links.
2. **Live OAuth completion.** Supabase read-only auth config shows Google and GitHub enabled, client IDs/secrets present, `site_url` set to `https://zora-snowy.vercel.app`, and redirect allowlist includes `https://zora-snowy.vercel.app/*` and `/auth/callback`. Start redirect is verified. Real sign-in still needs a user to grant consent at the provider.
3. **Compiled-language execution service.** Local compilers are absent. Paiza guest fallback passed 49/49 language checks. Public Piston API is whitelist-only (checked 2026-12-24), so no anonymous Piston fallback was added. Set `EXECUTION_API_URL` and optional `EXECUTION_API_KEY` to a self-hosted Piston-compatible service for production reliability.
4. **Production desktop Lighthouse target.** `/learn` and `/dashboard` are 89 each against the 95 target. Local desktop is 95-96 and production mobile is 98-99. More LCP/TBT/JS reduction or edge caching is needed to close the gap.
5. **Production load test and 10M-user scalability.** Not run to avoid disrupting live users. Phase 2 added queues, circuit breakers, retries, backpressure, cache stampede protection and a distributed load generator harness, and verified strict p95 < 200 ms gates at 100 concurrency locally (single process, same host). At 500 concurrency `/learn` failed the p95 gate (595.6 ms); leaderboard at 1,000 had 0 errors at p95 668.7 ms. Hosted Redis testing, read replicas, table partitioning, dedicated AI/execution fleets, multi-host staging load tests and multi-region failover remain not built or not verified. See `docs/capacity-scalability.md`, `docs/capacity-scalability.json` and `docs/phase2-report.md`. This is not production capacity evidence.
6. **Real mobile devices.** Android and iOS hardware was not available. Chromium responsive audit passed 66/66, and mobile Lighthouse passed locally and in production.
7. **CSP hardening.** Main pages no longer allow `'unsafe-eval'`; it is limited to the isolated `/runner-frame.html` sandbox. `'unsafe-inline'` remains for Next.js inline scripts and styles, which needs nonce/hash architecture and would trade static/CDN caching.
8. **Credential rotation.** Rotation of pre-existing AI and Supabase keys is an owner action.
9. **Capstone projects.** 11 project/manual tasks (C-100, CPP-100, JAVA-100, PY-100, JS-100, PHP-100, CS-100, RB-100, GO-100, RS-100, KT-100) require manual evidence review by design. 1489 tasks are auto-gradable.
10. **Stale old blocker counts.** The earlier 416 blocked-task list (HTML/CSS, PL/SQL, T-SQL, SQL procedures) is no longer valid for the current 15-track curriculum. Active tracks have no PL/SQL or T-SQL track, and all 100 SQL tasks are query tasks verified by the SQL suite.

## Additional Phase 2 owner/config requirements

- Hosted Redis: set `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` (or Redis-compatible REST) on Vercel. No hosted Redis account/credentials or service provider were available here; only mock Redis was verified.
- Background queue in production: apply additive migration `0008_background_jobs.sql`, deploy `services/worker/worker.ts` as a separate service, then set `ZORA_QUEUE_ENABLED=1`.
- Distributed load test: isolated staging, multiple generator hosts and budget/authorization. Production load is refused by default.
- Deployment: push and Vercel deploy need explicit owner authorization. Local commit only.

## Status rule

The project stays **PARTIAL** until the owner resolves the external items above and the production desktop performance target is met. Local fixes, builds, and verification suites are complete.

## Enterprise security pass (2026-12-26)

Full report: `docs/security-report.md`, evidence: `docs/security-verification.json`.

- Added MFA (TOTP), encrypted secret, hashed single-use recovery codes, 10-minute single-use sign-in challenge, MFA routes (`/api/auth/mfa`, `/api/auth/mfa/verify`), login lockout fallback, configurable limits, suspicious-login audit, session revoke-other/all, hardened profile update and deletion, rate-limited export with MFA fields removed.
- Added CSRF Origin check and baseline API rate limit in `route()`, streamed JSON body cap, client IP order, log redaction, upload Content-Length pre-check, AI search/voice wrappers and URL filtering.
- Added SQL safety guard used by legacy and rebuilt graders for PGlite and remote PostgreSQL paths. Unit test 17/17; legacy grading suite 152/152.
- Admin API routes now require MFA on the admin account (403 `mfa_required` until enabled in `/account`).
- Added MFA UI in login, OAuth callback and account page, plus "Sign out other devices" and typed confirmation for OAuth-only account deletion.
- Added `.github/workflows/security.yml` (secret scan, dependency audits, security tests, CodeQL), `.github/dependabot.yml`, and pinned all workflow actions to commit SHAs.
- Added draft privacy policy, data retention schedule and incident response plan. Owner must fill contact and retention values and get legal review.
- Local verification: typecheck, lint 0 errors, build, verify-sql-safety 17/17, verify-mfa 6/6, verify-grading 152/152. `verify-grading-400.ts` was started but timed out at 295 s in this pass and was not completed.
- Deployed verification on commit `4478277`: CI/CD run `51889921865` success (unit tests split into named steps; fixed a Linux-only timing assertion in `verify-resilience.ts` by pinning the random source), Security run `51889921864` success (CodeQL, secret scan, dependency audit), Vercel production success, smoke 7/7. Live probes: `/api/auth/mfa` 401, cross-origin login POST 403, same-origin wrong login 401.
- Vercel production is current on `main` commit `b59f9a7` (includes the security commit): Vercel Git integration status success, deployment `APoKZahb8SbRvkESMXFYfn4J9iZ9`; CI/CD run `51892427344` and Security run `51892427360` success; production smoke 7/7; `/api/auth/mfa` 401 and cross-origin login 403 on live. No production writes.
- Still blocked: live production check of MFA/new routes, CodeQL results, GitHub branch protection, repo vars/secrets for staging DB/Vercel/backups, hosted Redis, live email/OAuth, credential rotation, staging DAST/ZAP, `wrangler` dev dependency upgrade (16 dev-only audit findings).
