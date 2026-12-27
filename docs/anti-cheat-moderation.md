# ZORA Anti-Cheat and User Moderation System

Final delivery report for branch `feature/anti-cheat-moderation`.

## Features implemented

### 1. Existing application preserved
- No redesign and no removal of learning tasks, labs, RPG, XP, levels, badges, auth, World Hunters, themes or responsive layout.
- The only UI additions are the account-standing banner, the Report User modal on World Hunters cards and developer profiles, the `/suspended` standing/appeal page, and the new moderation section inside the existing admin panel.

### 2. Intelligent server-side anti-cheat
- `backend/moderation/rules.ts` holds the pure risk model. Every signal is observed on the server; the client supplies no XP, level, timestamp or moderation status that is trusted.
- Detected signals (`SIGNAL_RULES`): `fast_completion` (20), `automated_submission` (35), `unexpected_progression` (25), `duplicate_xp_reward` (40), `xp_manipulation` (50), `unauthorized_api` (35), `bot_activity` (25), `impossible_progression` (45), `grading_exploitation` (50), `database_manipulation` (60), `privilege_escalation` (60, critical).
- Escalation needs at least two distinct verified signal kinds and a risk score of 100 or more. Fast completion alone never warns at any risk score. `database_manipulation` and `privilege_escalation` warn and suspend immediately.
- Hooks: task check (SQL-injection-shaped task ids, payload manipulation, pass timeline analysis), progress sync (completion jumps vs. server-verified passes and account age), RPG claim (duplicate rewards, payload manipulation), admin endpoints (non-admin API use and write attempts), and all protected routes (unexpected body fields).
- Database triggers and unique indexes make server-side enforcement final: suspended accounts cannot insert `xp_events` or write `learner_progress`; `anon`/`authenticated` cannot rewrite `profiles.xp/level/rank` or `users.role`; duplicate rewards remain blocked by `xp_events_once_unique`.

### 3. Three-strike warning system
- Lifecycle in `zora_issue_warning`: strike 1 warning, strike 2 serious, strike 3 final with suspension notice, strike 4 automatic suspension. Critical/severe attacks suspend on the first confirmed event.
- Duplicate incidents are blocked by `user_warnings_incident_unique` on `(user_id, incident_key)`. Automatic warnings use one risk band key per 100 risk points, so later signals in the same band never create a second warning.
- Warning history is kept (soft revoke, no deletes). The UI shows current count, severity, reason and evidence summary on `/suspended`, in the `ModerationNotice` banner and in in-app notifications.
- User reports never warn or suspend by themselves.

### 4. World Hunters Report User
- `ReportUserButton` is mounted on other hunters' cards and on published developer profiles.
- Categories: cheating, XP farming, bot activity, fake account or impersonation, abusive behaviour, security exploitation, other.
- Description required, evidence optional. Validation, per-user hourly/daily rate limits, duplicate-open-report unique index, dismissed-report abuse restriction and reporter confidentiality (admins see the reporter; reported users cannot see any report).
- Reports enter `user_reports` as `open` and require an admin decision; they never trigger enforcement.

### 5. Account suspension system
- Suspension blocks protected APIs (`rpg/claim`, `curriculum/check`, `progress` POST, `me` PATCH, profile customization, community, guilds, multiplayer rooms/matchmaking/stream, world-hunters writes, career, evidence, reports), revokes all sessions, and removes the user from the World Hunters directory and presence hub. Leaderboards and directory queries exclude suspended accounts.
- Suspended users can still sign in only to read `/suspended`, `/api/moderation/status` and `/api/moderation/appeals`; all other protected endpoints return `403 account_suspended`. The DB triggers are the final backstop.
- Progress and achievements are preserved. Accounts are never deleted automatically.

### 6. Account appeal system
- Suspended users submit an explanation and optional evidence. Statuses: `pending`, `under_review`, `approved`, `rejected`.
- Spam prevention: one open appeal per suspension (partial unique index), 3 appeals per day per user, minimum explanation length.
- Each status change writes an in-app notification. Approval restores the account (warning history is kept).

### 7. Administrative moderation controls
- Admin panel moderation section: search accounts, inspect risk score/XP/warnings/suspensions, review reports with evidence, issue warnings, revoke a warning, reset warnings, suspend manually, restore, approve/reject appeals, dismiss/resolve reports, inspect signals and the audit log. Every action requires a reason.
- All admin APIs require admin role and MFA. Non-admin GET/POST attempts are refused and recorded as signals.
- Every enforcement action writes `moderation_audit_logs` with admin id (null only for system automatic actions), reason, timestamp and previous/new state (atomic, inside the same DB function).

### 8. Supabase database integration
- Migration `database/migrations/0010_moderation.sql` is additive: creates `user_moderation_status`, `anti_cheat_events`, `user_warnings`, `account_suspensions`, `suspension_appeals`, `moderation_audit_logs`; extends the existing `user_reports` table; adds FKs, checks and indexes.
- Functions (all `security definer`, `set search_path = public, pg_temp`): `zora_auth_uid`, `zora_is_admin`, `zora_ensure_moderation`, `zora_require_admin`, `zora_notify`, `zora_audit`, `zora_issue_warning`, `zora_revoke_warning`, `zora_reset_warnings`, `zora_suspend_user`, `zora_restore_user`, `zora_review_appeal`. The Supabase SQL editor can run them directly as the database owner, e.g. `select public.zora_suspend_user('<user-uuid>', 'reason text', 'manual');`.
- RLS is enabled on all six new tables and on `user_reports`. Policies allow admins (checked through `zora_is_admin`) or the owning user (select-only); `anti_cheat_events` and `moderation_audit_logs` have no user policies.
- Privileges: anon has no table access and no execute on admin RPCs; `authenticated`/`service_role` execute the RPCs, which enforce the admin check internally. Service-role keys remain server-only.
- No mock or placeholder security code. Fail-closed behaviour: missing session/moderation data blocks the sensitive route.

### 9. Security and performance
- Server validates every sensitive operation. Duplicate-event prevention uses unique indexes; suspensions and warnings are row-locked inside DB functions; concurrent submissions cannot double-award XP.
- Sessions read moderation status through a left join on the primary key (indexed, no per-page expensive scans); if the moderation table is unavailable the session falls back safely and protected routes stay guarded.
- Confidential moderation data is never returned by user-facing APIs: `/api/moderation/status` returns only the caller's own standing without risk scores or internal evidence.

## Files created
- `database/migrations/0010_moderation.sql`
- `backend/moderation/rules.ts`, `backend/moderation/server.ts`, `backend/moderation/guard.ts`
- `app/api/moderation/status/route.ts`, `app/api/moderation/reports/route.ts`, `app/api/moderation/appeals/route.ts`
- `app/suspended/page.tsx`
- `frontend/components/moderation/ModerationNotice.tsx`, `frontend/components/moderation/ReportUserButton.tsx`
- `tests/unit/verify-moderation.ts`, `tests/integration/verify-moderation-db.ts`, `tests/integration/verify-moderation-flow.ts`, `tests/integration/moderation-seed.ts`
- `docs/anti-cheat-moderation.md` (this report)

## Files modified
- Database: `database/schema.ts`, `database/migrations/meta/_journal.json`, `database/supabase/migrations.manifest.json`, `scripts/db-rollback.ts`
- Auth/progress/mp/world-hunters: `backend/auth/session.ts`, `backend/progress/server.ts`, `backend/mp/server.ts`, `backend/world-hunters/server.ts`
- API routes: `app/api/admin/route.ts`, `app/api/admin/performance/route.ts`, `app/api/curriculum/check/route.ts`, `app/api/curriculum/evidence/route.ts`, `app/api/curriculum/evidence/review/route.ts`, `app/api/progress/route.ts`, `app/api/rpg/claim/route.ts`, `app/api/me/route.ts`, `app/api/profile/customization/route.ts`, `app/api/community/route.ts`, `app/api/guilds/route.ts`, `app/api/guilds/[id]/route.ts`, `app/api/mp/rooms/route.ts`, `app/api/mp/matchmake/route.ts`, `app/api/mp/rooms/[code]/route.ts`, `app/api/mp/rooms/[code]/stream/route.ts`, `app/api/world-hunters/presence/route.ts`, `app/api/world-hunters/preferences/route.ts`, `app/api/world-hunters/events/route.ts`, `app/api/career/route.ts`
- UI: `app/admin/AdminPanel.tsx`, `app/developer/[slug]/page.tsx`, `frontend/components/AppShell.tsx`, `frontend/components/TopNavigation.tsx`, `frontend/components/world-hunters/WorldHuntersClient.tsx`
- Tests/CI: `tests/integration/check-foundation.ts`, `tests/integration/verify-world-hunters-paging.ts`, `.github/workflows/ci-cd.yml`

## Supabase migration status

Project: `txymidpbzngxmdibgots` (ZORA production), migration `0010_moderation`, version `20261227000000`.

Baseline recorded before the change (read-only query):
- 42 public tables, all with RLS enabled.
- `user_reports`: 0 rows, columns `id, reporter_id, target_type, target_id, reason, status, created_at`.
- No moderation tables, no `zora_*` functions.

After applying:
- Migration history includes `0010_moderation` / `20261227000000`.
- 48 public tables, 0 tables without RLS.
- 6 moderation tables created; `user_reports` has 16 columns and 0 rows lost.
- 15 `zora_*` functions, 12 moderation policies, 4 triggers, 6 new indexes present (verified with catalog queries).
- Applied in chunks through the Supabase SQL endpoint because the migration text exceeds one tool call; every statement of the version-controlled file was executed in order, and the change is recorded in `supabase_migrations.schema_migrations`.
- One hardening pass was applied after the first verification: Supabase default privileges had granted EXECUTE on new functions to `anon`; explicit revokes were applied and are now also in the migration file. Verified: `anon` can no longer execute admin RPCs; `authenticated` still can, and every RPC enforces the admin check internally (`zora_require_admin`).

Security verification results on production:
- `rls_disabled`: `[]` (all 48 public tables).
- `anon`: no grants on moderation tables, no INSERT/UPDATE/DELETE on `xp_events`/`learner_progress`, no RPC execute on admin functions (`zora_issue_warning`, `zora_suspend_user`, `zora_restore_user` = false).
- `authenticated`: admin RPC execute = true, table access guarded by RLS policies; direct xp/role column writes are blocked by the `profiles_guard_progress` and `users_guard_role` triggers.
- `user_reports` has no policy for a reported user; `anti_cheat_events` and `moderation_audit_logs` have no user-select policy.

Rollback plan:
- Application rollback: revert/close the PR; the app code handles a missing moderation table with a safe fallback and does not require the migration to serve existing pages.
- Database rollback (only if required): drop the triggers, policies, functions, new tables and the added `user_reports` columns in reverse dependency order; the migration only adds objects, and no existing rows were modified. The drop script is generated by `scripts/db-rollback.ts` for local bundles and mirrored in the PR description.

## Test results (all run on the final tree)

Anti-cheat and moderation:
- `bun tests/unit/verify-moderation.ts`: 63/63 checks pass. Covers category list, validation, strike labels, weak-signal scoring, fast-completion immunity, critical immediate suspension, timing analysis, payload inspection, bot headers, progress-sync analysis, report abuse rules, appeal validation and transitions.
- `bun tests/integration/verify-moderation-db.ts`: 83/83 checks pass on PGlite (real PostgreSQL). Covers schema objects, RLS flags and policies, triggers, unique indexes, the full strike 1→4 lifecycle, duplicate warnings/events/reports/appeals, session revocation, notifications, audit rows, suspended XP/progress blocks, manual suspend/restore idempotency, revoke/reset warnings, appeal review and closed-appeal protection.
- `bun tests/integration/verify-moderation-flow.ts`: 109/109 checks pass against the built server (127.0.0.1:3100, disposable PGlite DB). Covers all 15 required scenarios end to end.

Required 15 scenarios in the flow test:
1. Normal user completes tasks and earns rewards legitimately — PASS.
2. Talented user completes 12 tasks quickly; a `fast_completion` signal is recorded but no warning or suspension is issued — PASS (false-positive prevention verified).
3. Automated bot (curl user agent, 40 rapid passes, duplicate reward attempt) is detected by combined signals and receives strike 1 — PASS.
4. Duplicate XP submission returns duplicate with 0 XP and unchanged total — PASS.
5. Strikes 1, 2 and 3 are delivered with the correct severity, evidence summary and notifications — PASS.
6. The fourth confirmed violation suspends the account automatically — PASS.
7. Suspended user old session is revoked; new session is blocked from XP claim, task check, progress sync, multiplayer, profile edit; standing/reason/date remain readable — PASS.
8. Admin restores an account manually and the user earns XP again with old progress intact; appeal approval also restores — PASS.
9. User reports another user from a profile; duplicate report, self report, bad category are refused; target is unchanged — PASS.
10. Four reports from different users, dismissed-report abuse and the hourly limit are handled; target stays active with 0 warnings — PASS.
11. Suspended user submits an appeal; a second open appeal is refused — PASS.
12. Admin marks under review, rejects (account stays suspended, notification sent), then approves a second appeal (account restored) — PASS.
13. Non-admin admin GET/POST is refused; the privilege escalation attempt suspends the attacker, revokes the session and is audited; admin without MFA is refused; signed-out admin access is 401 — PASS.
14. Concurrent duplicate XP claims award XP once; concurrent duplicate reports keep one open report; the duplicate XP signal is recorded — PASS.
15. Existing pages and APIs (login, learn, leaderboard, community, world hunters, admin users/overview, progress, reward claim, profile update) keep working before and after the moderation pass — PASS.

Regression and build checks:
- `npm run typecheck`: pass.
- `npm run lint`: 0 errors (136 pre-existing warnings).
- `npm run build`: pass (Next.js production build, `/suspended` included).
- `tests/integration/check-foundation.ts`: 34/34.
- `tests/integration/verify-grading.ts`: 152/152.
- `tests/unit/check-rpg.ts`: 23/23; `check-admin.ts`: 12/12; `check-mp.ts`: 22/22.
- `tests/unit/verify-mfa.ts`: 6/6; `verify-sql-safety.ts`: 17/17; `verify-progress.ts`: 9/9; `verify-ranks.ts`: 254/254.
- `tests/unit/verify-resilience.ts`: 13/13; `verify-shared-cache.ts`: 18/18.
- `tests/integration/verify-xp-idempotency.ts`: 13/13; `verify-jobs.ts`: 19/19; `verify-world-hunters-paging.ts`: pass.
- `infrastructure/ci/prepare-supabase-migrations.mjs --check`: manifest OK (12 migrations, additive policy holds).
- `infrastructure/ci/verify-supabase-bundle.mjs`: pass (11 applied, 1 Supabase-only skipped, 48 tables, all RLS enabled).
- `infrastructure/ci/check-repository-safety.mjs`: pass (796 tracked files, no forbidden files or secret patterns).
- `tests/integration/verify-world-hunters.ts` needs external `QA1_EMAIL`/`QA2_EMAIL` test accounts and is not part of CI; it was not run (environment-bound QA script).
- `tests/integration/verify-moderation-flow.ts` requires a running local server and is run manually with the seed script; `verify-moderation.ts` and `verify-moderation-db.ts` are wired into `.github/workflows/ci-cd.yml`.

## False-positive prevention results
- Fast completion alone: 12 fast irregular passes → `fast_completion` event recorded, risk 20, status active, 0 warnings, not suspended.
- Regular single-kind bot-like timing without a second kind: unit tests confirm no warning below two kinds or below risk 100.
- Legitimate progress with server-verified passes: unit tests confirm normal rates are clean.
- One automatic warning per risk band prevents repeated warnings from later signals in the same band.
- Reports alone (1 and 4 reporters, concurrent duplicates) never change standing.
- Auto suspension is limited to the fourth confirmed strike or strong/critical server evidence; normal test accounts remained active through the full flow.

## GitHub and deployment
- Branch: `feature/anti-cheat-moderation` (base `main`), commit `85ac688`.
- Pull request: https://github.com/svsramakrishnanaidu-rgb/zora/pull/11
- Vercel preview deployment (Git integration): https://zora-git-feature-anti-cheat-moderation-svsramakrishnanaidu-rgb.vercel.app — deployment is `DEPLOYED`, but the preview is protected by Vercel Authentication (302 to SSO login for anonymous requests), so it cannot be smoke-tested without a Vercel account.
- Vercel production URL: https://zora-snowy.vercel.app
- CI on commit `85ac688`: Verify, test, security scan and build = success; Dependency audit and repository secret scan = success; CodeQL analysis = success; CodeQL = success; Vercel Preview Comments = success; combined commit status = success. The workflow Vercel CLI jobs (`Deploy preview (Vercel)`, `Deploy production (Vercel)`) are skipped because `VERCEL_DEPLOY_ENABLED` and Vercel secrets are not set; the Vercel Git integration performs the preview and production deployments.
- CI workflow `.github/workflows/ci-cd.yml` runs typecheck, lint, repository safety, manifest check, foundation check, bundle verification, unit/security checks, integration checks (now including `verify-moderation.ts` and `verify-moderation-db.ts`), worker check, audit and production build.

## Remaining blockers
- None in code, database or tests.
- Preview deployment is SSO-protected, so only the deployment status (not anonymous page content) can be checked on Vercel.
- `0008_background_jobs` was already recorded in the repository manifest but not applied in production before this work; this change does not touch it.
