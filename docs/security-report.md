# ZORA Security, Privacy and Cyber-Defence Report

Date: 2026-12-26. Scope: OWASP Top 10 (2021) and OWASP ASVS review plus fixes on the current `main` working tree, followed by local checks and CI on push. This report only states what was changed and what was verified. Items marked "blocked" need the account owner or external services.

## 1. Summary

- Hardened sign-in: MFA (TOTP), hashed single-use recovery codes, single-use short-lived MFA challenge, configurable login limits and a database-backed lockout fallback, timing-safe failure responses, audit logs for new-device sign-in.
- Hardened account routes: session listing and revocation (one, others, or all), profile update allow-list, account deletion with password or typed confirmation, data export rate-limited and stripped of secrets, MFA fields removed from profile API and export.
- Hardened platform layer: CSRF Origin check for unsafe methods, baseline per-IP API rate limit, streamed JSON body limit with HTTP 413, safer client IP selection, log redaction.
- Hardened SQL grading: new read-only query guard and script guard. Applied to legacy and rebuilt graders, both local PGlite and remote PostgreSQL paths.
- Hardened admin: admin APIs require MFA on the account in addition to the admin role.
- Hardened AI routes: search and voice routes use the shared wrapper, rate limits, streamed body cap, and return only http/https URLs from search.
- Upload guard: multipart upload pre-checks `Content-Length` before buffering.
- Supply chain: CodeQL workflow, dependency review audit workflow, Dependabot config, and all GitHub Actions pinned to commit SHAs.
- Privacy and operations docs added: privacy policy, retention schedule, incident response plan.
- Local checks: typecheck, lint (0 errors), SQL guard unit test 17/17, MFA unit test 6/6, legacy grading suite 152/152, production build. Full results are in the final reply and `docs/security-verification.json`.
- Deployed and verified on commit `4478277`: GitHub CI/CD run `51889921865` success, Security run `51889921864` success (CodeQL and secret scan passed), Vercel production deployment success, production smoke 7/7. Live probes: `/api/auth/mfa` returns 401 without a session, cross-origin login POST returns 403, same-origin wrong login returns 401.
- Vercel is current on `main` commit `b59f9a7` (includes the security commit `4478277`): Git integration deployment success, deployment `APoKZahb8SbRvkESMXFYfn4J9iZ9`. GitHub CI/CD run `51892427344` and Security run `51892427360` success. Production smoke 7/7. Live probes on `b59f9a7`: `/api/auth/mfa` 401, same-origin MFA POST without session 401, `/api/auth/mfa/verify` 405, cross-origin login POST 403, `/api/auth/session` 200 with `mfaEnabled` and `Cache-Control: no-store`, `/account` 307 redirect without a session, CSP present without `unsafe-eval` on main pages. No production writes.

Not done or not verified: live production sign-in with an authenticator app, staging/production DB migration sync, hosted Redis, live email/OAuth delivery, credential rotation, distributed load test, ZAP/staging penetration test, review of CodeQL findings.

## 2. Authentication, MFA and sessions

- MFA (TOTP, RFC 6238 SHA-1, 30 s step, one step drift, single-use counter) in `backend/auth/mfa.ts`.
- TOTP secret is encrypted with AES-256-GCM using `MFA_ENCRYPTION_KEY` (fallback `AUTH_SECRET`). Stored inside `profiles.settings.mfa`; no schema migration needed.
- Recovery codes: 8 codes, random, shown once, stored only as SHA-256 hashes, removed after one use.
- Sign-in with MFA returns `{ mfaRequired, mfaToken }`. The challenge token is random, stored hashed in `auth_tokens` with kind `mfa`, expires in 10 minutes, single use. `/api/auth/mfa/verify` rate-limits by IP and by token.
- Password or OAuth sign-in does not create a session until the second factor passes.
- `/api/auth/mfa`: status, setup, enable, disable. Setup and disable require the current password when the account has one. Disable revokes other sessions.
- Admin APIs (`/api/admin`, `/api/admin/performance`) return 403 `mfa_required` when the admin account has no MFA.
- Login limits: `ZORA_LOGIN_WINDOW_MINUTES` (15), `ZORA_LOGIN_IP_LIMIT` (20), `ZORA_LOGIN_EMAIL_LIMIT` (8). When the rate-limit store is memory, a shared lockout checks `audit_logs` with hashed email/IP targets.
- `backend/auth/mfa.ts` fields are stripped from `currentSessionWithProfile`, profile responses and `/api/me/export`.
- UI: login form second step, OAuth callback second step, account page MFA panel and "Sign out other devices".
- Not verified: live sign-in with an authenticator app in production. Unit test covers RFC 6238 vectors, drift, encryption round trip, tamper rejection, recovery code hashing and profile stripping.

## 3. Database and RLS

- No new migration. Production schema remains through 0007; migration 0008 (`background_jobs`) is local only; 0009 maps to the existing production RLS version.
- Earlier verified evidence remains: 42/42 public tables have RLS enabled, anonymous REST returns empty sets for private tables, migration bundle order and RLS check passed locally.
- MFA state lives in `profiles.settings` (jsonb). Settings writers must preserve unknown keys. `mergeSettings` in world-hunters and RPG/MP writers use spread merges. This was reviewed by code reading, not by a live multi-feature test.

## 4. API, rate limits, CSRF, SSRF, IDOR

- `route()` wrapper now enforces same-origin checks for POST/PUT/PATCH/DELETE using `Origin`, `Sec-Fetch-Site` and `ZORA_ALLOWED_ORIGINS`, and a baseline per-IP limit (`ZORA_API_RATE_LIMIT`, default 600/min) with `Retry-After`.
- JSON bodies are read as a stream with a byte cap; oversized bodies return 413. Existing default cap is 32 KB.
- `clientIp` prefers `x-real-ip`/`x-vercel-forwarded-for` before `x-forwarded-for`.
- Expensive or sensitive routes have explicit limits: export 5/hour/user, admin POST 40/min, admin performance 60/min, MFA management 20/hour, MFA verify 30/15 min per IP and 8/15 min per token, AI search 20/min, AI voice 10/min, profile upload 30/min.
- IDOR: data export, deletion, sessions, devices and profile update all filter by session user id.
- SSRF: AI search returns only http/https URLs; server-side calls go only to fixed provider hosts.
- Not done: a live ZAP/burp scan on staging (no staging environment).

## 5. Frontend and headers

- Existing CSP and security headers remain. Main pages do not allow `unsafe-eval`; it is limited to `/runner-frame.html`. `unsafe-inline` remains for Next.js inline scripts and styles (documented hardening gap).
- New MFA panel and forms do not use `innerHTML` or inline event handlers.
- No new client bundle secret: MFA secret and recovery codes are shown once from server responses, not stored in local storage.

## 6. Execution sandboxing and SQL safety

- Local and remote SQL grading now calls `services/execution/sql-safety.ts`.
  - Query mode: one read-only `SELECT`/`WITH` statement, no schema-qualified `public`/`pg_catalog`/`information_schema`/`pg_temp`, no `pg_*` functions, no file/dblink/sleep functions, no write or transaction keywords.
  - Script mode: up to 50 statements; transaction control, `SET`/`RESET`, `COPY`, `DO`, `PREPARE`/`EXECUTE`, `GRANT`/`REVOKE`, `VACUUM` and similar are blocked; `UPDATE ... SET` inside a normal statement is allowed.
- Applied in `services/execution/exec-graders.ts` (`gradeSqlTask`, `runSqlTask`, `runRemoteSqlQuery`) and `services/execution/rebuilt/grader.ts` (`runSqlCase`, `runSqlCaseRemote`).
- Verification: `tests/unit/verify-sql-safety.ts` 17/17; `tests/integration/verify-grading.ts` 152/152.
- Still open: TypeScript/HTML/CSS local runner uses QuickJS WASM and isolated Chromium as before. Remote code execution to Piston/Paiza depends on provider isolation.

## 7. AI security

- AI search and voice routes now use the shared wrapper, size caps and rate limits. Search output is plain data, capped, and filtered to http/https URLs.
- Prompt-injection controls unchanged: retrieved content is data, not instructions; snippets are truncated.

## 8. DDoS and backpressure

- Earlier work remains: Redis/memory rate limits, circuit breakers, retries, bounded concurrency gates, SSE connection cap, cache stampede lock, queue backpressure.
- New: baseline per-IP limit applies to every wrapped API route; explicit lower limits on costly routes.
- Not done: hosted Redis verification, edge WAF/rate-limit rule configuration (platform side), distributed load test.

## 9. Admin RBAC, MFA and audit

- Admin role checks remain server-side. New MFA requirement for admin GET and POST routes.
- Role change, report resolution, flag changes, MFA setup/enable/disable, data export, session revocation and suspicious login write to `audit_logs` without raw email or IP.
- Owner action: the admin account must turn on MFA in `/account` before admin APIs work.

## 10. GitHub and CI supply chain

- Added `.github/workflows/security.yml`: repository secret scan, production and full dependency audit, security unit tests, and CodeQL (javascript-typescript, security-extended).
- Added `.github/dependabot.yml`: weekly npm, GitHub Actions and monthly Docker updates with grouped minor/patch PRs.
- All `uses:` actions in workflows are pinned to commit SHAs with version comments.
- Known gap: full `npm audit` still reports 16 dev-only findings (7 moderate, 9 high) in the `wrangler` -> `miniflare` -> `undici`/`ws` chain. `npm audit --omit=dev` is clean. Fix is a breaking `wrangler` major upgrade, left as a follow-up.
- Branch protection is not configured from this environment. Owner should protect `main` and require the Security and CI/CD checks.

## 11. Privacy, export and deletion

- Added `docs/privacy-policy.md`, `docs/data-retention.md`, `docs/incident-response.md`.
- Export includes account, profile (minus MFA), submissions, drafts, XP events, achievements and AI conversations. Export is rate-limited to 5/hour.
- Deletion requires the password when the account has one, or typed `DELETE` for OAuth-only accounts. Deletion removes the account row; cascading tables remove owned data as defined in the schema.
- Owner actions: publish the privacy policy link on the site, fill contact details and retention periods, confirm subprocessors and legal basis with a qualified adviser.

## 12. Monitoring and detection

- Existing metrics, structured logs and admin performance view remain.
- Log redaction now removes email/ip-sensitive keys, email addresses and Bearer tokens.
- New audit actions: `mfa.setup_started`, `mfa.enabled`, `mfa.disabled`, `data_export`, `login_new_device`, session revocations, login failures.
- Not done: external SIEM/alerting hookup, uptime and error alert thresholds.

## 13. Security testing status

- Local passed: `npm run typecheck`, `npm run lint` (0 errors, warnings only), `npm run build`, `verify-sql-safety` 17/17, `verify-mfa` 6/6, `verify-grading` 152/152.
- Not run: CodeQL (starts after push to `main`), staging DAST/ZAP, production MFA E2E, live OAuth + MFA E2E, production load test.

## 14. Remaining findings by severity

Critical: none known open in code.

High:
- Credential rotation of pre-existing AI/Supabase keys is still an owner action.
- Admin account has no MFA until the owner enables it in `/account`; admin APIs stay blocked (403 `mfa_required`) until then.
- Dev dependency audit 16 findings in `wrangler` chain (not shipped in production runtime; `--omit=dev` clean).

Medium:
- `'unsafe-inline'` remains in main-page CSP (Next.js inline scripts/styles).
- No branch protection or required checks configured in GitHub.
- No staging environment, so DAST, staging migration sync and backup restore drill remain unexercised.
- No hosted Redis, so distributed rate limits fall back to per-process memory with DB lockout fallback for login only.
- Privacy documents need legal review and contact/retention details filled.

Low:
- External monitoring/alerting is not connected.
- MFA settings stored inside `profiles.settings` depend on every settings writer preserving unknown keys.
- ZAP/CodeQL results not yet reviewed.

## Owner actions

1. Set `MFA_ENCRYPTION_KEY` (or confirm `AUTH_SECRET` is strong) in Vercel.
2. Sign in as admin, open `/account`, turn on MFA, save recovery codes.
3. Rotate pre-existing AI and Supabase keys.
4. Configure GitHub `main` protection with required CI/CD and Security checks.
5. Configure repository variables/secrets for staging DB, Vercel CLI, backups so workflows run.
6. Review and publish privacy policy, retention and incident response docs with real contact details.
7. Upgrade `wrangler` when convenient to clear dev audit findings.
8. Run a staging verification pass (MFA, OAuth, SQL grading, backup restore, DAST) once staging exists.
