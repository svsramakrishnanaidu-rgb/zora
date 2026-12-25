# ZORA Phase 2 Report — Blockers, Performance, Resilience and Scale

Generated: 2026-12-25
Status: **PARTIAL — NOT FULLY VERIFIED AND PRODUCTION-READY**
Production application: `https://zora-snowy.vercel.app` at commit `cc7be6e` (unchanged in this pass)
Latest local code: Phase 2 changes committed on `main` (not pushed, not deployed)
Production database: unchanged in this pass (migration `0007` already applied; `0008` is local only)

This pass implemented every feasible local improvement and tested it. External accounts, credentials, budget, real devices and deployment authorization still block a full production-ready declaration. Nothing below claims 10M concurrent-user capacity.

## 1. Implemented and verified in this pass

### Resilience and load protection
- `lib/resilience.ts`: circuit breaker (closed/open/half-open, failure window, cooldown, success threshold), retries with exponential backoff and full jitter, timeouts, and `ConcurrencyGate` with a bounded waiting line that rejects new work when full (load shedding).
- `lib/redis.ts`: Redis REST calls now pass through a circuit breaker (`redis:rest`, 5 failures / 30 s opens for 10 s). While open, calls fail fast and rate limits/cache use memory fallback instead of waiting for a timeout on every request.
- `lib/curriculum/v2/exec-graders.ts`: local runner slots now use a `ConcurrencyGate` (max queue `ZORA_LOCAL_QUEUE_MAX`, default 64). Piston and Paiza calls use circuit breakers (`execution:piston`, `execution:paiza`); Piston requests and Paiza status/details polls retry with jittered backoff. Grading failures still return "unavailable" with no XP loss.
- `lib/cache.ts`: two-layer stampede protection: one in-flight promise per key per instance, plus a short Redis `SET NX PX` lock across instances. Waiting instances poll for the lock holder's value with a bounded wait (`ZORA_CACHE_LOCK_MS`, `ZORA_CACHE_LOCK_WAIT_MS`) and fall back to loading if no value appears or Redis fails. New counters: coalesced, lockWaits, lockTimeouts, redisErrors.

### Background jobs and dedicated worker
- Migration `0008_background_jobs.sql` and `backgroundJobs` table in `lib/db/schema.ts`: durable queue with kind, dedupe key, payload, status, attempts, max attempts, run time, lock owner, last error, and RLS enabled.
- `lib/jobs/queue.ts`: `enqueueJob` (with queued-job dedupe), atomic `claimJobs` using `FOR UPDATE SKIP LOCKED`, `completeJob`, `failJob` with exponential backoff/dead-letter, `recoverStaleJobs`, `runWorkerOnce`, and `queueSnapshot`.
- `lib/jobs/schedule.ts` and `lib/jobs/handlers.ts`: directory sync and last-seen writes can go through the queue when `ZORA_QUEUE_ENABLED=1`; without the flag the existing `after()` path stays active, and duplicate last-seen writes are throttled to one per user per 10 seconds.
- `services/worker/worker.ts` (package script `worker`): separate worker process with poll interval, batch size, timeout, optional kind filter, stale job recovery and graceful shutdown.
- Migration `0008` has **not** been applied to production. The code uses the queue only when explicitly enabled, so deploying before applying the migration is safe.

### Database protection and XP accuracy
- `lib/rpg/server.ts`: reward claims now run in a transaction. The learner's profile row is locked (`FOR UPDATE`) so concurrent claims serialize; the unique XP index still blocks duplicates. Duplicate claims read the total and **skip the profile update** (no extra write). Boss prerequisite check is inside the same transaction.
- `/api/community` public thread list and thread detail are cached 10 seconds through `cachedJson`; `/api/search-index` now sends `s-maxage=3600, stale-while-revalidate=600`.
- Synthetic database volume benchmark (`tests/performance/bench-db-volume.ts`, results in `docs/database-volume-benchmark.json`):
  - Dataset: 20,000 users, 20,000 profiles, 200,000 XP events, 20,000 sessions, 20,000 hunter profiles, 10,000 learner progress rows; 77,632 KB total; seeded in 6.5 s; `ANALYZE` run.
  - Global leaderboard: **0.915 ms** median with `profiles_xp_idx` vs **14.348 ms** without = **15.68x** faster (Index Scan Backward confirmed in plan).
  - Weekly leaderboard: **14.363 ms** with `xp_events_created_user_idx` vs **68.054 ms** without = **4.74x** faster (Bitmap Index Scan confirmed after `ANALYZE`).
  - Session lookup by token hash: 0.508 ms median; learner XP sum: 0.242 ms; session expiry sweep: 0.918 ms.
  - Cache workload: 1,000 public leaderboard reads caused **1 database query** (999 cache hits) = **99.9% database read reduction**. Cache is memory-only here; Redis not configured.

### Request reduction and presence
- `components/ProgressProvider.tsx`: the World Hunters SSE presence stream is now enabled only on `/world-hunters`. Before, every signed-in page opened one SSE stream and sent a 12-second heartbeat POST. This removes one long-lived connection and periodic API calls per tab on all other pages.
- `lib/world-hunters/hub.ts` and `/api/world-hunters/events`: per-instance SSE cap (`ZORA_PRESENCE_MAX_CONNECTIONS`, default 10,000) with 503 + `Retry-After: 5` when full (backpressure). Last-seen writes use the queue/throttled path.
- `/learn` is already a static prerendered route with `Cache-Control: s-maxage=31536000` (confirmed in local production server headers). Its local p95 behavior is now host-bound, not rendering- or database-bound.

### CSP hardening
- `middleware.ts` now sets CSP per response:
  - Main pages: **no `'unsafe-eval'`**; `script-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net https://static.cloudflareinsights.com`.
  - `/runner-frame.html`: isolated policy that allows `'unsafe-eval'` only in that document, embedded with `sandbox="allow-scripts"` (opaque origin, no app storage/cookies).
- `public/runner-frame.html` hosts the JavaScript, Python (Pyodide) and SQL (sql.js) sandbox bootstraps. `lib/runner.ts` loads it by `?mode=js|py|sql` instead of `srcdoc`.
- API responses get `Content-Security-Policy: default-src 'none'; frame-ancestors 'none'`.
- Remaining CSP limit: `'unsafe-inline'` stays for Next.js inline bootstrap scripts and styles. Removing it needs nonces or hashes, which makes pages dynamic and would reduce static/CDN caching; this tradeoff is documented, not hidden.

### Security checks
- `git ls-files` check: only `.env.example` and `.env.production.example` are tracked; no `.env.local`, keys or certificates are tracked.
- Credential rotation for pre-existing AI/Supabase keys remains an owner action (no new keys were created).

## 2. Verification evidence (all run in this pass)

| Check | Result |
| --- | --- |
| `tsc --noEmit` | exit 0 |
| `next build --webpack` (Node 24 wrapper) | exit 0 |
| `tests/unit/verify-resilience.ts` | **13/13**, exit 0 (breaker open/half-open/closed, retry stops/waits, gate bounds and sheds load, cache single-flight) |
| `tests/unit/verify-shared-cache.ts` | **18/18**, exit 0 against local mock Redis (atomic EVAL, hashed keys, single-flight, lock waiter uses other instance value, lock timeout fallback, outage fallback, circuit opens and fails fast) |
| `tests/integration/verify-jobs.ts` | **19/19**, exit 0 on PGlite (dedupe, concurrent SKIP LOCKED claims, retry backoff, dead-letter, handler success/failure, unknown kind dead-letter, stale recovery, RLS enabled) |
| `tests/integration/verify-xp-idempotency.ts` | **13/13**, exit 0 on PGlite (8 concurrent duplicate claims pay once, duplicate skips profile write, concurrent different rewards keep exact total, boss prerequisite and single payment) |
| `tests/integration/check-foundation.ts` | **21/21**, exit 0 (42 tables, new job indexes and RLS, rollback covers all tables) |
| `tests/unit/check-rpg.ts` | **23/23**, exit 0 |
| `tests/e2e/verify-csp-runner.mjs` | **7/7**, exit 0 in Chromium against local production build (header split, page blocks eval, zero CSP violations/page errors, sandbox frame still runs learner JS) |
| `tests/performance/bench-db-volume.ts` | exit 0, results above |
| `scripts/seed-local-db.ts` | exit 0, 9 migrations + 1,000 synthetic users |

Mock Redis and local PGlite are not substitutes for a hosted Redis service or production Postgres/network measurements.

## 3. Load test results (local single process, same Windows host)

Environment: production build, Node 24, single `next start` process on `127.0.0.1:3004`, local PGlite copy with 1,000 synthetic users. Client and server share one host.

Distributed stage harness (`tests/performance/load-test-distributed.mjs`, inline generator, gates p95 < 200 ms and error rate < 0.1%, saved to `docs/load-test-distributed.json`):

| Stage | Endpoint | Requests | RPS | Errors | p95 | Gate |
| ---: | --- | ---: | ---: | ---: | ---: | --- |
| 10 | `/learn` | 200 | 147.4 | 0 | 7.3 ms | pass |
| 10 | `/api/leaderboard?scope=global` | 200 | 146.4 | 0 | 5.2 ms | pass |
| 100 | `/learn` | 200 | 133.4 | 0 | 38.2 ms | pass |
| 100 | `/api/leaderboard?scope=global` | 200 | 133.4 | 0 | 36.2 ms | pass |
| 500 | `/learn` | 1,000 | 661.4 | 0 | 595.6 ms | **fail (p95)** |

- Strict-gate maximum passed concurrency: **100** (both `/learn` and cached leaderboard). The run stopped at stage 500 as designed.
- High-concurrency exploration (`docs/load-test-leaderboard-high-local.json`): cached leaderboard at 500 concurrency: 651.9 rps, **0 errors**, p95 653.5 ms; at 1,000: 664.0 rps, **0 errors**, p95 668.7 ms; 0 connection retries needed.
- Earlier 168 `ECONNREFUSED` errors were confirmed as client-side loopback connection bursts from one host. The load generator now staggers initial connections (`CONNECT_RAMP_MS`) and retries transient connection errors; the 500/1,000 runs above had **0 errors**. Server error counts were 0 in this pass.
- `/learn` at 500 concurrency fails the 200 ms p95 gate on one process (595.6 ms). The cause is single-process CPU/scheduling on a shared host, not database queries or rendering (route is static, sub-ms cache/handler time). Real capacity needs multiple instances and distributed generators on separate hosts.
- These are local results, **not production capacity**. No load test was run against the live site.

## 4. Root causes found

1. **`/learn` p95 > 500 ms at 100 concurrency (earlier run):** not a query or render issue. `/learn` is prerendered static and `Cache-Control: s-maxage=31536000`. The earlier run saturated one Windows host with 100 client workers and one server process; adding staggered connection start and connection-error retry gives p95 38.2 ms at 100 concurrency in this pass. At 500 concurrency the single process reaches p95 ~595 ms. Horizontal instances and CDN edge serving are the scale fix.
2. **168 `ECONNREFUSED` at 500/1,000 concurrency:** client-side connection burst on loopback from the same host (server logs showed HTTP 200). Fixed in the test harness with connection ramp and retry; confirmed 0 errors at 500 and 1,000 in this pass. This was not a server crash.
3. **Unnecessary recurring API/realtime load:** signed-in users opened the World Hunters SSE stream and sent heartbeats on every page. Now only `/world-hunters` does this. One SSE stream and one heartbeat per 12 s per tab moved off all other pages.
4. **Duplicate XP write on repeated claim:** the old path always summed and updated the profile even when the reward was a duplicate. Now duplicate claims skip the profile write under a per-user row lock.
5. **Cache stampede / Redis outage latency:** added single-flight + distributed lock and a Redis circuit breaker so outages fall back immediately instead of timing out per request.
6. **Queue row storms:** dedupe key on queued jobs collapses repeated directory-sync and last-seen requests into one row; last-seen direct writes are throttled.

## 5. Still not implemented or not verified (honest gaps)

| Requirement | State | What is needed |
| --- | --- | --- |
| Real hosted Redis | **Blocked** | No hosted Redis provider was available through service lookup and no credentials/budget exist. Set `UPSTASH_REDIS_REST_URL`/`UPSTASH_REDIS_REST_TOKEN` (or Redis-compatible REST) in Vercel; then measure hit rate and rate-limit latency in production. Mock Redis only was verified here. |
| Shared cache/rate limit across instances | Implemented, mock-verified | Needs hosted Redis to verify across real instances. |
| Background queue in production | Implemented locally, verified on PGlite | Apply migration `0008` to production (additive, RLS enabled), set `ZORA_QUEUE_ENABLED=1`, and run `services/worker/worker.ts` as a separate service before removing the `after()` fallback. Worker process not yet run in production. |
| Read replicas | Not built | Needs a managed Postgres read replica and read/write query routing. Evaluate when primary read latency or connection count grows; benchmark here is local PGlite (global leaderboard 0.9 ms, weekly 14 ms at 200k events with cache). |
| Table partitioning | Not built | `xp_events`, `sessions`, logs need time-based partitions + retention/archiving at scale. Queue table itself should also be pruned by status/age. |
| Connection pooling sizing | Implemented per process (pool max 5) | Needs production-like load test to size pooler and per-instance pools; 10M users needs many instances plus pooler quotas/read replicas. |
| Dedicated AI/execution fleets | Code supports external services (`EXECUTION_API_URL`, AI provider APIs) with breakers/retries/backpressure | Needs deployed self-hosted Piston-compatible execution service (`EXECUTION_API_URL`, `EXECUTION_API_KEY`) and separate worker fleet; no local compilers exist here. Public Piston is whitelist-only (2026-12-24). |
| Real-time presence at 10M | Local SSE cap + Supabase Realtime cross-instance support | One Supabase Realtime project/channel cannot hold 10M connections; needs distributed pub/sub (Redis or managed realtime) and load test. Not verified at scale. |
| Multi-region / availability 99.99% | Not built/measured | Needs multi-region deploy, failover drill, SLO monitoring and history. |
| Distributed load testing to 10M | Tooling added (`load-generator-worker.mjs` + `load-test-distributed.mjs`) | Needs isolated staging infrastructure, multiple generator hosts, staging DB with production-like volume, and explicit authorization/budget. Live production refused unless `ALLOW_PRODUCTION_LOAD_TEST=true`; remote targets require `ALLOW_REMOTE_LOAD_TEST=true`. |
| LCP < 2.5 s p75 | Production mobile meets; production desktop `/learn` and `/dashboard` scored 89 (target 95) | More JS/LCP/TBT reduction or edge caching; not re-measured this pass because production was not deployed. |
| Email provider | Implemented + mock-verified only | Owner must set `RESEND_API_KEY` and verified `EMAIL_FROM` (sender domain) in Vercel. Live provider delivery untested. |
| OAuth consent completion | Start redirect verified | A real user must complete Google/GitHub consent in production; callback cannot be automated without the owner's provider account. |
| CSP `'unsafe-inline'` | Still present on main pages (required by Next.js inline scripts/styles) | Nonce/hash architecture; would trade static/CDN caching. `'unsafe-eval'` is now removed from app pages and limited to the isolated sandbox frame. |
| Credential rotation | Blocked (owner action) | Rotate pre-existing AI and Supabase keys in provider dashboards and Vercel env; not done (no values exposed). |
| 11 capstone tasks | Manual review by design | Existing mentor/admin evidence review route (`app/api/curriculum/evidence/review/route.ts`) rejects self-review and rewards once; a human reviewer must decide learner submissions. 1,489 tasks are auto-gradable. |
| Real mobile devices | Not available | Android/iOS hardware check; Chromium audit 66/66 only. |
| Production deployment | **Awaiting authorization** | Local commit is on `main`; push to GitHub and Vercel deploy need explicit owner authorization. `0008` migration also needs owner approval before applying to production. |

## 6. Infrastructure and cost notes

- Existing production (Vercel + Supabase) remains in the tens-to-low-hundreds USD/month range.
- Incremental staging/scale-up for verification (not a vendor quote, planning estimate): hosted Redis (paid serverless plan), a separate worker service, a self-hosted execution sandbox host, staging Postgres with synthetic volume, and multiple load-generator hosts — expect **low hundreds to low thousands USD/month** plus engineering time. Exact vendor quotes are required.
- Full 10M-concurrent architecture remains the estimate in `docs/capacity-scalability.md`: roughly **45,000–250,000+ USD/month** plus engineering, depending on request rate and cache hit ratio. This is a planning range, not measured or quoted.

## 7. Deployment and rollback plan (not executed)

1. Review and apply additive migration `0008_background_jobs.sql` (creates one table + indexes + RLS; no existing data changed). Back up first / use Supabase branch or maintenance window as policy requires.
2. Push local commit to GitHub and deploy to Vercel (requires owner authorization).
3. Configure hosted Redis env vars; keep queue disabled until worker service is deployed and `ZORA_QUEUE_ENABLED=1`.
4. Smoke-check `/learn`, `/dashboard`, `/api/leaderboard`, login, progress save, XP claim, code check with JS/TS/SQL and compiled language (if execution service set), `/runner-frame.html` CSP.
5. Rollback: redeploy previous Vercel commit (`cc7be6e`) and unset new env flags. The new table is additive and can stay; if removal is required, drop `background_jobs` after disabling queue.
6. Never enable `ALLOW_PRODUCTION_LOAD_TEST` without an approved isolated test plan and capacity ceiling.

Final status: **PARTIAL**. Local implementation and verification are complete for all feasible items. Remaining blockers are external credentials/infrastructure/budget, manual content review, and deployment authorization. No 10M concurrent-user claim is made.
