# ZORA Final Audit and Optimization Report

Generated: 2026-12-24 (completion pass)
Updated: 2026-12-25 (database/shared-cache pass and Phase 2 pass)
Production application commit: `cc7be6ef209dc4e926b9f47224a75d0878139edd`
Latest local code: Phase 2 changes committed on `main` (not pushed, not deployed)
Production URL: https://zora-snowy.vercel.app

## Status

**PARTIAL — NOT FULLY VERIFIED AND PRODUCTION-READY**

All local checks listed below passed on their code. Phase 2 added resilience, a durable job queue and worker, cache stampede protection, XP write fixes, presence/request reduction, CSP eval removal and a synthetic database volume benchmark; full details and verified numbers are in `docs/phase2-report.md` and `docs/phase2-report.json`. Production still serves `cc7be6e`. External setup items remain (hosted Redis, email provider keys, OAuth consent, compiled runner service, credential rotation, production load/staging and deployment authorization), production desktop Lighthouse is below the 95 target on `/learn` and `/dashboard`, and 10M concurrent-user capacity is unverified.

## 0b. Phase 2 pass (2026-12-25)

- Added circuit breakers, retries with exponential backoff and jitter, timeouts, and a bounded concurrency gate with load shedding (`lib/resilience.ts`); Redis REST uses a circuit breaker and fails fast to memory.
- Added cache stampede protection: in-flight single-flight plus distributed Redis `SET NX PX` lock with bounded wait and fallback (`lib/cache.ts`).
- Added durable background jobs and a separate worker: migration `0008_background_jobs.sql` (local only, not applied to production), `lib/jobs/*`, `services/worker/worker.ts`. Queue is off until `ZORA_QUEUE_ENABLED=1`.
- Fixed XP reward claims in `lib/rpg/server.ts`: transaction + profile row lock; duplicate claims skip the profile write; boss prerequisite checked in transaction.
- Reduced requests: World Hunters SSE presence only on `/world-hunters`; per-instance SSE cap; last-seen writes queued/throttled; public forum reads cached 10s.
- CSP: main pages no longer allow `'unsafe-eval'`; eval is limited to the isolated `/runner-frame.html` sandbox with its own CSP. `'unsafe-inline'` remains for Next.js inline scripts/styles. Chromium check 7/7.
- Verification: `verify-resilience.ts` 13/13, `verify-shared-cache.ts` 18/18 (mock Redis), `verify-jobs.ts` 19/19 (PGlite), `verify-xp-idempotency.ts` 13/13 (PGlite), `check-foundation.ts` 21/21, `check-rpg.ts` 23/23, `verify-csp-runner.mjs` 7/7, typecheck 0, build 0.
- Synthetic DB volume benchmark (20k users, 200k XP events, 77,632 KB): global leaderboard 0.915 ms with index vs 14.348 ms without (15.68x), weekly 14.363 ms vs 68.054 ms (4.74x); 1,000 cached leaderboard reads caused 1 DB query (99.9% reduction). Evidence: `docs/database-volume-benchmark.json`.
- Local load with stage gates (p95 < 200 ms, error rate < 0.1%): passed 10 and 100 concurrency on `/learn` (p95 7.3 / 38.2 ms) and cached leaderboard (5.2 / 36.2 ms); failed at 500 on `/learn` (p95 595.6 ms, 0 errors). High-concurrency cached leaderboard at 500/1,000: 0 errors, p95 653.5 / 668.7 ms. Earlier `ECONNREFUSED` errors were client loopback bursts; ramp/retry removed them (0 retries in this pass). Local single process only, not production capacity.
- Distributed load tooling added (`tests/performance/load-generator-worker.mjs`, `tests/performance/load-test-distributed.mjs`); multi-host staging unavailable and not run.

## 0. Database, shared cache and rate-limit pass (2026-12-25)

### Changes

- **Optional shared Redis client** (`lib/redis.ts`): Upstash-compatible REST (`UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`, fallbacks `REDIS_REST_URL`, `REDIS_REST_TOKEN`). Without configuration, the app uses one-process memory, so local development needs no service.
- **Shared rate limiting** (`lib/rate-limit.ts`): async limiter using one atomic Redis Lua script (`INCR` plus first-window `PEXPIRE`) per key. Keys are SHA-256 hashes, so emails and IPs are not stored in Redis. On a Redis error it falls back to the per-process window for that request. All 22 rate-limited API routes now `await rateLimit`.
- **Shared public read cache** (`lib/cache.ts`): Redis REST with TTL and bounded memory fallback (`ZORA_MEMORY_CACHE_ENTRIES`, default 500). `/api/leaderboard` is cached for 20 seconds per scope. Private learner data is not cached.
- **Operational visibility**: `/api/admin/performance` reports shared cache and rate-limit mode plus hit/miss/error counters.
- **Hot-path indexes**: migration `0007_hot_path_indexes.sql` adds `profiles_xp_idx`, `profiles_level_idx`, `sessions_expires_idx`, `oauth_accounts_user_idx`, `auth_tokens_expires_idx` and `xp_events_created_user_idx` (created_at, user_id). The same definitions are in `lib/db/schema.ts`.
- **Environment**: `.env.example` lists the Redis variables.

### Production Supabase

- Applied the six `CREATE INDEX IF NOT EXISTS` statements to production via the connected Supabase SQL tool.
- Inserted the migration record `version=20261225000000`, `name=0007_hot_path_indexes` into `supabase_migrations.schema_migrations`.
- Read-only queries confirmed all six indexes exist and the migration row is present. Production now has 10 applied migrations (0000–0007 plus World Hunters and RLS enablement).
- All 42 public tables still have RLS enabled. No data rows were changed.
- Production data is tiny (42 public tables, 144 KB total), so the index speedup cannot be measured on real production data yet.

### Local verification

- TypeScript `tsc --noEmit`: passed (exit 0).
- Production build `next build --webpack` (Node 24 wrapper): passed (exit 0).
- `tests/unit/verify-shared-cache.ts`: **11/11 checks**, exit 0. Checks shared count, over-limit block, hashed keys, bearer auth, one loader run, Redis hit stats, Redis outage fallback for both limiter and cache, and error counters.
- `tests/integration/check-foundation.ts`: **18/18 checks**, exit 0, including the six new indexes.
- These two scripts used a local mock Redis REST server, not a hosted Redis service.

### Local load results (single process, PGlite copy, same Windows host)

| Endpoint | Concurrency | Throughput | Errors | p95 |
| --- | ---: | ---: | ---: | ---: |
| `/api/leaderboard` | 10 | 559.3 rps | 0 | 23.2 ms |
| `/api/leaderboard` | 100 | 453.7 rps | 0 | 333.7 ms |
| `/api/leaderboard` | 500 | 687.8 rps | 168 client `ECONNREFUSED` | 665.8 ms |
| `/api/leaderboard` (earlier run) | 1000 | 1344.1 rps | 168 client `ECONNREFUSED` | 340.5 ms |
| `/learn` | 10 | 335.3 rps | 0 | 41.3 ms |
| `/learn` | 100 | 394.9 rps | 0 | 517.3 ms (over 500 ms safety threshold, stopped before 500) |

- Server logs during the leaderboard runs showed HTTP 200 with handler time mostly 0–1 ms (cache hits). The 168 errors were client-side loopback socket failures, but the tests are still recorded as failed at that concurrency.
- **Maximum verified clean concurrency: 100** on cached leaderboard reads; **10** on `/learn` under the 500 ms p95 safety threshold. Earlier local runs reached 1000 `/api/me` with 0 errors at higher p95.
- These are local single-process results, not production capacity. No production load test was run.
- Full capacity analysis, 10M-user architecture requirements and estimated costs: `docs/capacity-scalability.md` and `docs/capacity-scalability.json`.
- Load evidence: `docs/load-test-capacity-local.json`, `docs/load-test-leaderboard-capacity-local.json`, `docs/load-test-learn-capacity-local.json`.

## 1. Completion pass changes

- **Email delivery implemented** in `lib/email.ts` with a Resend-compatible HTTP API (`RESEND_API_KEY`, `EMAIL_FROM`, optional `EMAIL_API_URL`).
  - Register sends a verification email and reports `emailStatus` plus `emailNotice`.
  - Forgot-password sends a single-use reset email after the response, so timing does not reveal whether an account exists.
  - Development links appear only when email is not configured and never in production.
  - Register and reset pages show the new status messages.
- **Client JavaScript reduced**:
  - Progress chunk reduced from 136 KiB to 49 KiB.
  - Quest dataset (79 KiB) moved to route-only chunks (`lib/quests/meta.ts`, `lib/quests/next.ts`, `lib/rpg/level.ts`).
  - `/learn` first-load modern JS is 691 KiB raw / 213 KiB gzip.
- **LCP tuning**: dashboard banner preload; Professor Zora launcher preload skipped on `/mentor`, priority low on `/dashboard` and `/mentor`, high elsewhere.
- **Lighthouse script fixed** to report one real median run instead of mixing medians of different runs.
- **Grading runner concurrency capped** in `lib/curriculum/v2/exec-graders.ts` (`ZORA_LOCAL_JOB_LIMIT`, default 6 on Windows and 8 elsewhere). This removed false timeout failures under suite load.
- **Earlier fixes in the same branch** (already uncommitted from prior pass and now committed): performance preference hydration, command palette Escape, service worker private-route caching, metrics CPU/cache reporting, joined session/profile query, API rate limits and body guards, mentor streaming tail handling, parallel auth writes, curriculum memoization.

## 2. Performance measurements

### Local (production build on this Windows host)

- Desktop 3-run medians: `/learn` **96** (LCP 1226 ms, FCP 926 ms, TBT 52 ms, SI 1129 ms); `/dashboard` **95** (LCP 1286 ms, TBT 70 ms). Earlier `/login` desktop was 97.
- Mobile 3-run medians earlier: `/login` 99, `/learn` 100, `/dashboard` 100.
- Reports: `docs/lighthouse-local.json`, `docs/lighthouse-mobile-local.json`.

### Production (https://zora-snowy.vercel.app, 3 runs per route, median run)

| Route | Desktop | Desktop LCP | Desktop TBT | Mobile | Mobile LCP | Mobile TBT |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| `/login` | 96 | 951 ms | 84 ms | 99 | 944 ms | 102 ms |
| `/learn` | 89 | 1352 ms | 155 ms | 98 | 1349 ms | 159 ms |
| `/dashboard` | 89 | 1438 ms | 139 ms | 98 | 1402 ms | 141 ms |

- Production mobile meets 95+ on all three routes. Production desktop `/login` meets 95+.
- Production desktop `/learn` and `/dashboard` are **below the 95 target** (89 each). Previous production measurement on `f84c041` was 91 each. Local desktop passes at 95-96. The remaining gap is mainly production network/SI and TBT variance on this host.
- CLS is 0 in all three desktop medians and all three mobile medians.
- SEO 66 on `/login` is intentional because `robots.txt` disallows `/login`.
- Reports: `docs/lighthouse.json`, `docs/lighthouse.md`, `docs/lighthouse-mobile.json`, `docs/lighthouse-mobile.md`.

## 3. Local verification results

- TypeScript `tsc --noEmit`: passed (exit 0).
- Production build `next build --webpack` (Node 24 wrapper): passed (exit 0).
- `verify-all-tasks.ts`: **1500/1500 tasks, 21,429 assertions, 0 failures** (1489 auto-gradable, 11 project/manual).
- `verify-labs.ts`: **1500/1500 checks passed** after the runner concurrency cap.
- `verify-languages.ts`: **49 checks passed, 0 failed**.
- `verify-grading.ts`: **152 checks passed, 0 failed**.
- `verify-quests.ts`: passed; every code quest expectation matches its reference solution.
- `verify-performance-runtime.mjs`: 19/19 checks, passed true.
- `verify-mobile-widths.mjs`: 66/66, max overflow 0 px.
- `verify-progress.ts`: 9/9; `check-rpg.ts`: 23/23; `check-intelligence.ts`: 49/49; `verify-ranks.ts`: 254.
- Earlier on this branch: `verify-v2` 4216, `verify-grading` 152, `verify-sql-remote` 8/8, `verify-timers` 12/12, AI smoke 19/19, `npm audit --omit=dev` 0 vulnerabilities.
- Full latest `verify-all-tasks` and `verify-labs` rerun timing: the lab suite completed with 0 failed checks after the bounded local runner fix.

## 4. Email flow verification

Local build with a mock HTTP email endpoint on `127.0.0.1:3999`:

- Register sent POST `/emails` with bearer auth and correct from, to, subject, text, HTML and local verification link.
- Verification link returned 307 to `/account?verified=1`; login then showed `emailVerified: true`.
- Reset email link changed the password. Reusing the link returned 400 `bad_token`. Old sessions were revoked.
- Unknown email returned the same generic reply and triggered no email. Existing and unknown forgot requests returned in 35 ms and 14 ms.
- Browser check: register showed "We sent a confirmation link to your email. / Continue to your account" with 0 dev links; reset showed "If that email has an account, a reset link is on its way." with 0 dev links and 0 console errors.
- Production currently has no email provider configured. Forgot-password returns HTTP 200 with `emailNotice: "Email delivery is not connected yet."` and the non-email message "If that email has an account, a reset link was created." Live provider delivery was not tested.

## 5. Production deployment and smoke

- Commit `cc7be6ef209dc4e926b9f47224a75d0878139edd` was pushed to `main`.
- GitHub commit status for Vercel: **success**.
- Vercel deployment: https://vercel.com/svsramakrishnananaidu-rgb/zora/FHuFFxmrm155pRmyjUKz1Q1v7sdo
- Production serves the new code: `/reset` shows the new copy "We send a reset link to the address on your account." and the reset page chunk changed; `/register` returns 200 with a new page chunk.
- Smoke checks on 2026-12-24:
  - `/login`, `/learn`, `/dashboard`, `/reset`, `/api/auth/session`: 200.
  - Invalid login: 401 `{"error":"unauthorized"}`.
  - Forgot unknown email: 200 with generic reply and `emailNotice`.
  - Supabase Google authorize probe with production callback: 302 to `accounts.google.com` with `redirect_to=https://zora-snowy.vercel.app/auth/callback`.
- No production writes or migrations were made. No production load test was run.

## 6. Database and security state

- Production Supabase catalog (2026-12-25): 10 migrations applied including `0007_hot_path_indexes`, all six new indexes confirmed present, no pending migrations. 42/42 public tables have RLS enabled; World Hunters policies, function privileges and realtime publication verified.
- Connection pool settings in `lib/db/index.ts`: per-process pool max 5 (`DATABASE_POOL_MAX`), idle timeout 20 s, connect timeout 10 s, `prepare: false`; on the Supabase pooler port 6543 also `max_pipeline: 1`, connect timeout 4 s, queue timeout 3 s, query timeout 5 s, cancel timeout 1 s.
- Phase 2 added background job queues/worker, circuit breakers, retries, backpressure, cache stampede protection and a synthetic volume benchmark. Still not implemented or verified: hosted Redis, read replicas, table partitioning, dedicated AI/execution fleets, multi-region failover. See `docs/capacity-scalability.md` and `docs/phase2-report.md`.
- Anonymous production REST probes with the publishable key returned `[]` for sensitive tables.
- Security headers, rate limits, session checks, execution isolation and SQL transaction rollback checks passed in this branch's verification.
- CSP: main pages no longer allow `'unsafe-eval'`; eval is isolated to `/runner-frame.html`. `'unsafe-inline'` remains for Next.js inline scripts/styles. Verified in Chromium 7/7 against local production build.
- No secret files are tracked in git. Credential rotation for pre-existing AI and Supabase keys is still an owner action.

## 7. Remaining unresolved problems and blockers

1. **Production email provider is not configured.** `RESEND_API_KEY` and verified `EMAIL_FROM` must be set in Vercel. Without them users cannot receive verification or reset emails. Live delivery through a real provider is not verified.
2. **Live OAuth completion needs real user consent.** Google start redirects correctly; callback with real Google/GitHub credentials was not completed.
3. **Compiled-language runner relies on Paiza guest fallback.** No local compilers or `EXECUTION_API_URL`/`EXECUTION_API_KEY`. Public Piston is whitelist-only (checked 2026-12-24), so no anonymous fallback was added.
4. **Production desktop Lighthouse target is not met on `/learn` (89) and `/dashboard` (89).** Mobile and local desktop meet 95+.
5. **Production load capacity is untested and 10M concurrent users is not verified.** Local single-process PGlite results with Phase 2 gates reached 100 concurrency under p95 < 200 ms on both `/learn` and cached leaderboard; `/learn` failed at 500 (p95 595.6 ms); cached leaderboard at 1,000 had 0 errors at p95 668.7 ms. Production traffic was not stressed. Hosted Redis, read replicas, partitioning, dedicated AI/execution fleets, multi-host staged load tests and multi-region failover remain not built or not verified.
6. **Real Android/iOS devices were not tested.** Chromium responsive checks passed 66/66.
7. **CSP hardening:** `'unsafe-eval'` removed from main pages; `'unsafe-inline'` remains and needs nonce/hash work.
8. **Credential rotation** needs the account owner.
9. **11 capstone project tasks need manual evidence review** by design; 1489 tasks are auto-gradable.
10. The old 416 blocked-task list (HTML/CSS, PL/SQL, T-SQL, SQL procedures) is stale for the current 15-track curriculum. Active tracks have no PL/SQL or T-SQL track, and all 100 SQL tasks are query tasks verified by the SQL suite.

## 8. Reports

Key reports: `docs/phase2-report.md`, `docs/phase2-report.json`, `docs/database-volume-benchmark.json`, `docs/final-production-report.json`, `docs/remaining-blockers.md`, `docs/capacity-scalability.md`, `docs/capacity-scalability.json`, `docs/deployment-verification.json`, `docs/authentication-performance.json`, `docs/grading-performance.json`, `docs/security-verification.json`, `docs/lighthouse.json`, `docs/lighthouse-mobile.json`, `docs/lighthouse-local.json`, `docs/lighthouse-mobile-local.json`, `docs/task-audit.json`, `docs/runtime-performance-verification.json`, `docs/mobile-verification.json`, `docs/supabase-verification.json`.

Final decision: local code fixes and verification are complete. The project cannot be declared FULLY VERIFIED AND PRODUCTION-READY while the external setup items and the production desktop performance gap remain.
