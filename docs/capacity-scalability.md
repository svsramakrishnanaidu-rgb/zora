# ZORA Capacity and Scalability Report

Generated: 2026-12-25 (database/shared-cache pass; updated Phase 2 pass)
Status: **PARTIAL — 10,000,000 concurrent users is NOT verified**

This report separates three things: what was measured, what the code now does, and what is still only an estimate or a design requirement.

## 1. Maximum verified concurrent capacity (local single process)

Environment: production build (`next build --webpack`), Node 24, single Next.js process on `127.0.0.1:3003`, local PGlite copy of the QA database. Client and server share one Windows host, so loopback exhaustion affects high concurrency.

| Endpoint | Concurrency | Throughput | Errors | p95 | Limit reached |
| --- | ---: | ---: | ---: | ---: | --- |
| `/api/leaderboard` (cached 20 s) | 10 | 559–608 rps | 0 | 23–25 ms | No |
| `/api/leaderboard` (cached 20 s) | 100 | 454–787 rps | 0 | 270–334 ms | No |
| `/api/leaderboard` (cached 20 s) | 500 / 1000 | — | 168 client `ECONNREFUSED` | 666 ms / 341 ms | Yes (client loopback) |
| `/learn` | 10 | 335 rps | 0 | 41 ms | No |
| `/learn` | 100 | 395 rps | 0 | 517 ms | Yes (over 500 ms safety threshold, stopped before 500) |
| `/api/me` (earlier pass) | 10–1000 | 231–252 rps | 0 | 1.26–4.0 s at high load | No |
| `/api/world-hunters` (earlier pass) | 10–750 | — | 0 | — | Yes at 1000 (client loopback) |

- **Maximum verified clean concurrency: 100** on the cached leaderboard path; **10** on `/learn` at the 500 ms p95 safety threshold.
- The 168 `ECONNREFUSED` errors at 500/1000 concurrency were client-side socket failures. Server logs showed HTTP 200, but this is still a failed test in the results.
- Earlier local `/api/me` and `/learn` runs reached 1000 concurrency with 0 errors at higher p95. They are not directly comparable because the DB copy and caches differ.
- Evidence files: `docs/load-test-capacity-local.json`, `docs/load-test-leaderboard-capacity-local.json`, `docs/load-test-learn-capacity-local.json`, `docs/load-test-me-stages.json`, `docs/load-test-learn-stages.json`, `docs/load-test-world-hunters-stages.json`.

These figures are not production capacity. No production load test was run.

## 2. Changes made in this pass

- **Shared rate limiting** (`lib/rate-limit.ts`, `lib/redis.ts`): optional Upstash-compatible Redis REST (`UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`, fallbacks `REDIS_REST_URL`, `REDIS_REST_TOKEN`). One atomic Lua script does `INCR` plus first-window `PEXPIRE`. All 22 rate-limited API routes now `await rateLimit`. On a Redis error the limiter falls back to the per-process window for that request.
- **Shared public read cache** (`lib/cache.ts`): Redis REST with TTL and bounded in-memory fallback (`ZORA_MEMORY_CACHE_ENTRIES`, default 500). `/api/leaderboard` is cached for 20 seconds per scope. Private learner data is never cached.
- **Observability**: `/api/admin/performance` reports shared cache and rate-limit mode, hit/miss/error counters.
- **Database indexes**: migration `0007_hot_path_indexes.sql` adds six indexes, applied to production Supabase and recorded as version `20261225000000`:
  - `profiles_xp_idx` (xp), `profiles_level_idx` (level) for leaderboard and rank reads.
  - `sessions_expires_idx` (expires_at), `auth_tokens_expires_idx` (expires_at) for expiry sweeps.
  - `oauth_accounts_user_idx` (user_id) for account lookup by user.
  - `xp_events_created_user_idx` (created_at, user_id) for XP history and daily XP reads.
- **Connection pooling** (existing, unchanged): `lib/db/index.ts` uses postgres-js with `DATABASE_POOL_MAX` (default 5), `idle_timeout` 20 s, `connect_timeout` 10 s, `prepare: false`; on the Supabase transaction pooler (port 6543) it sets `max_pipeline: 1`, `connect_timeout` 4 s, `queue_timeout` 3 s, `query_timeout` 5 s, `cancel_timeout` 1 s.
- **Verification**: `tests/unit/verify-shared-cache.ts` 11/11 checks against a mock Redis (shared count, over-limit block, hashed keys, single loader run, Redis hit stats, outage fallback and error counters). `tests/integration/check-foundation.ts` 18/18 checks including the six indexes.

## 3. Gaps against the 10M concurrent target

| Requirement | State | Gap |
| --- | --- | --- |
| Shared rate limits and cache across instances | Implemented, verified with mock Redis | Not tested against a real hosted Redis in production |
| Connection pooling | Implemented | Per-instance pool of 5; database connection limit per plan is not sized for millions of instances |
| Hot-path indexes | Applied to production | No production `EXPLAIN ANALYZE` at scale; tables are tiny (42 tables, 144 KB total) |
| Read replicas | Not implemented | Needs managed Postgres read replicas plus routing for read-only queries |
| Partitioning | Not implemented | `xp_events`, `sessions`, logs need time-based partitioning at scale |
| Background job queues / batch processing | Not implemented | XP writes, expiry sweeps, media processing and emails run in request paths |
| Horizontal auto-scaling | Available through Vercel only | No tuned concurrency/region policy or multi-region setup verified |
| Global CDN caching | Vercel edge caching for static assets | Dynamic API and page responses are not edge-cached |
| Real-time presence at scale | World Hunters uses SSE and Supabase Realtime | Single-process presence hub and one Realtime project cannot hold 10M connections; no load test |
| Workload isolation | Code runner concurrency caps (`GRADING_CONCURRENCY`, `ZORA_LOCAL_JOB_LIMIT`), separate runner URL supported | AI, execution, auth and grading share the same app deployment; no dedicated worker fleet or queue |
| Circuit breakers / backpressure | Timeouts and Redis fallback exist | No full circuit breaker on AI, DB or runner calls; no queue-based load shedding |
| Failover / multi-region | Managed by Vercel and Supabase | No verified failover drill or recovery point objective test |
| Availability 99.99% | Not measured | No uptime history |
| API p95 < 200 ms at scale | Met locally on cached leaderboard at 10 concurrent; not met for other paths at high load | No production load evidence |
| LCP < 2.5 s p75 | Production mobile meets; production desktop `/learn` and `/dashboard` scored 89 | Desktop performance target open |

## 4. Architecture needed for 10M concurrent users (not built)

1. **Edge layer**: CDN plus WAF/DDoS protection in front of all routes; cache public pages and public read APIs at the edge with short TTLs and purge on change.
2. **Stateless app fleet**: many small Next.js/Node instances behind a global load balancer, autoscaled on requests and latency, with health checks and graceful drain.
3. **Redis cluster**: rate limits, caches, sessions/presence presence fallback, queues; shard by key, use replicas, set per-key memory limits. The current single REST endpoint does not scale to 10M users.
4. **Database tier**: primary plus read replicas; PgBouncer/serverless pooler in front; separate read routing; partition large append-only tables by time; archive old rows; tune autovacuum. Writes for XP and progress must stay transactional per user to keep zero duplicate XP.
5. **Async workers**: queue XP aggregation, leaderboards, email, media, expiry sweeps and analytics out of the request path; idempotency keys for retried writes; dead-letter queues and backpressure.
6. **Execution isolation**: dedicated pool of sandboxed runner pods with hard per-job CPU, memory and time limits, separate from the web fleet, with a queue and per-user concurrency caps.
7. **AI isolation**: separate provider gateway with timeouts, retries, circuit breakers, quotas and caching; never block page rendering on model calls.
8. **Real-time**: distributed pub/sub (Redis or a managed realtime service) for presence and rooms with horizontal fan-out; connection limits per instance and reconnect backoff.
9. **Reliability**: multi-region deployment, automated backups with point-in-time recovery, tested restore, SLO alerting, synthetic and real-user monitoring, chaos and failover drills.
10. **Security**: strict RLS (already enabled on all 42 public tables), secret manager, key rotation, CSP with nonces, audit logs.

## 5. Estimated infrastructure for 10M concurrent users (ESTIMATE ONLY)

These are planning ranges, not vendor quotes and not measured. A 10M-concurrent workload depends heavily on request rate per user and cache hit ratio. Assumption: 0.1–0.5 requests per user per second at peak (1M–5M requests per second to the edge), with 90%+ served from cache or edge.

| Component | Rough scale | Estimated monthly cost (USD) |
| --- | --- | --- |
| CDN, WAF, DDoS, edge compute | Multi-TB egress, enterprise plan | 10,000–50,000+ |
| Application compute (stateless fleet) | 200–1,000 vCPU depending on cache hit rate | 5,000–40,000 |
| Redis cluster (rate limits, cache, queues) | Multi-shard, replicated, 1M+ ops/s | 5,000–30,000 |
| PostgreSQL primary, replicas, pooler, storage | Managed high-availability, multi-region replicas | 10,000–60,000 |
| Sandboxed code execution workers | 100–1,000 jobs/s peak | 10,000–60,000 |
| AI provider usage | Depends on active learners and limits | variable; usage-based |
| Observability, logging, alerting, backups | Enterprise tiers | 3,000–15,000 |
| **Indicative total** | | **roughly 45,000–250,000+ per month**, plus engineering |

Smaller verified stages cost much less: the current Vercel + Supabase setup is in the tens-of-dollars to low-hundreds range per month. Real figures need a production-like environment, traffic model and vendor quotes.

## 6. Deployment requirements before any scale claim

- Configure a real Redis service and measure cache hit rate and rate-limit latency in production.
- Run isolated load tests against a production-like environment, not the live app, at each level from 10 to 10M, then fix bottlenecks and repeat.
- Add read replicas, partitioning and queues before testing above the low thousands of concurrent users.
- Add monitoring dashboards and alerts for CPU, memory, DB connections, query latency, error rate, cache hit rate and cost.
- Set the remaining external items (email keys, OAuth consent, execution service) and close the desktop Lighthouse gap.

## 7. Phase 2 update (2026-12-25)

Full details: `docs/phase2-report.md`, `docs/phase2-report.json`, `docs/database-volume-benchmark.json`.

- Implemented: circuit breakers, retries with exponential backoff and jitter, timeouts, bounded `ConcurrencyGate` with load shedding; Redis REST circuit breaker fails fast to memory; cache stampede protection (single-flight + Redis `SET NX PX` lock); durable background job queue/worker (`0008_background_jobs.sql` local only, `services/worker/worker.ts`); XP claim transaction with row lock and duplicate write skip; presence SSE limited to `/world-hunters` with per-instance cap; CSP eval removal from main pages with isolated sandbox frame.
- Synthetic DB volume benchmark (PGlite, 20k users, 200k XP events, 20k sessions, 77,632 KB): global leaderboard 0.915 ms with index vs 14.348 ms without (15.68x); weekly leaderboard 14.363 ms vs 68.054 ms (4.74x); 1,000 cached leaderboard reads caused 1 DB query (99.9% read reduction).
- Local progressive stage test (`docs/load-test-distributed.json`, strict gates p95 < 200 ms and errors < 0.1%, single process on same host):
  - Passed: 10 and 100 concurrency on `/learn` (p95 7.3 / 38.2 ms) and `/api/leaderboard?scope=global` (p95 5.2 / 36.2 ms), 0 errors.
  - Failed: 500 concurrency `/learn` (p95 595.6 ms, 0 errors) — stopped by gate.
  - High-concurrency exploration (`docs/load-test-leaderboard-high-local.json`): cached leaderboard 500 / 1,000 concurrency, 0 errors, p95 653.5 / 668.7 ms.
  - Earlier 168 `ECONNREFUSED` errors were client loopback bursts on the shared host; stagger/retry in the load harness removed them (0 retries needed in this pass).
  - Strict-gate maximum passed concurrency: **100** locally. This is not production capacity.
- Changes to the gap list: background job queue/worker, circuit breakers/retries/backpressure, stampede protection and synthetic DB volume testing are now implemented (queue migration and hosted Redis still not in production). Still open: hosted Redis, read replicas, partitioning, dedicated AI/execution fleets, real-time presence at 10M, multi-region/failover, 99.99% availability, production load tests and staging infrastructure. CSP `'unsafe-eval'` is removed from main pages; `'unsafe-inline'` remains.
- Cost note: incremental staging/scale-up for verification is roughly low hundreds to low thousands USD/month plus engineering (planning estimate, not a quote); 10M-concurrent estimate remains roughly 45,000–250,000+ USD/month plus engineering.

Final status stays **PARTIAL**. The local evidence proves the shared limiter, cache, queue, resilience primitives and CSP split work and shows single-process limits; it does not prove 10M concurrent capacity, 99.99% availability, or production latency targets.
