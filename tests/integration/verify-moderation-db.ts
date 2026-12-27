/**
 * Proves the moderation migration, database functions, triggers and RLS work
 * on real PostgreSQL (PGlite). Run: bun tests/integration/verify-moderation-db.ts
 */
import { readdir, readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";

let passed = 0;
const failures: string[] = [];
function check(name: string, ok: boolean, detail?: unknown) {
  if (ok) {
    passed += 1;
  } else {
    failures.push(name);
    console.error(`FAIL  ${name}${detail === undefined ? "" : ` — ${JSON.stringify(detail)}`}`);
  }
}

const db = new PGlite();
const files = (await readdir("database/migrations")).filter((file) => file.endsWith(".sql")).sort();
const sql = (await Promise.all(files.map((file) => readFile(`database/migrations/${file}`, "utf8")))).join("\n");
await db.exec("CREATE SCHEMA IF NOT EXISTS drizzle");
await db.exec(sql);

async function fn<T = Record<string, unknown>>(query: string, params: unknown[] = []): Promise<T> {
  const result = await db.query<{ result: T }>(query, params as never[]);
  return result.rows[0]?.result;
}
async function failOf(query: string, params: unknown[] = []): Promise<string> {
  try {
    await db.query(query, params as never[]);
    return "";
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
}

/* ---------- Schema, RLS, policies, triggers ---------- */
const tables = await db.query<{ table_name: string }>("select table_name from information_schema.tables where table_schema='public'");
check("49 public tables exist", tables.rows.length === 49, tables.rows.length);
const moderationTables = [
  "user_moderation_status",
  "anti_cheat_events",
  "user_warnings",
  "account_suspensions",
  "suspension_appeals",
  "moderation_audit_logs",
];
const rls = await db.query<{ relname: string; relrowsecurity: boolean }>(
  `select c.relname, c.relrowsecurity from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname='public'`,
);
const rlsMap = new Map(rls.rows.map((row) => [row.relname, row.relrowsecurity]));
for (const name of [...moderationTables, "user_reports"]) check(`RLS enabled on ${name}`, rlsMap.get(name) === true);

const policies = await db.query<{ policyname: string; tablename: string }>("select policyname, tablename from pg_policies where schemaname='public'");
const policyNames = new Set(policies.rows.map((row) => row.policyname));
for (const name of [
  "user_moderation_status_admin_all",
  "user_moderation_status_self_select",
  "anti_cheat_events_admin_all",
  "user_warnings_admin_all",
  "user_warnings_self_select",
  "account_suspensions_admin_all",
  "account_suspensions_self_select",
  "suspension_appeals_admin_all",
  "suspension_appeals_self_select",
  "moderation_audit_logs_admin_select",
  "user_reports_admin_all",
  "user_reports_reporter_select",
]) {
  check(`policy exists: ${name}`, policyNames.has(name));
}
check("anti_cheat_events has no user-facing select policy", !policyNames.has("anti_cheat_events_self_select"));
check("user_reports has no policy for the reported user", !policies.rows.some((row) => /target/.test(row.policyname)));

const triggers = await db.query<{ tgname: string }>("select tgname from pg_trigger where not tgisinternal");
const triggerNames = new Set(triggers.rows.map((row) => row.tgname));
for (const name of ["xp_events_block_suspended", "learner_progress_block_suspended", "profiles_guard_progress", "users_guard_role"]) {
  check(`trigger exists: ${name}`, triggerNames.has(name));
}
const functions = await db.query<{ proname: string }>("select proname from pg_proc where pronamespace='public'::regnamespace");
const functionNames = new Set(functions.rows.map((row) => row.proname));
for (const name of [
  "zora_issue_warning",
  "zora_revoke_warning",
  "zora_reset_warnings",
  "zora_suspend_user",
  "zora_restore_user",
  "zora_review_appeal",
  "zora_is_admin",
  "zora_auth_uid",
]) {
  check(`function exists: ${name}`, functionNames.has(name));
}
const indexes = await db.query<{ indexname: string }>("select indexname from pg_indexes where schemaname='public'");
const indexNames = new Set(indexes.rows.map((row) => row.indexname));
for (const name of ["user_warnings_incident_unique", "account_suspensions_active_unique", "suspension_appeals_open_unique", "anti_cheat_events_dedupe_unique", "user_reports_open_unique", "sessions_user_active_idx"]) {
  check(`index exists: ${name}`, indexNames.has(name));
}

/* ---------- Accounts ---------- */
const ADMIN = "11111111-1111-4111-8111-111111111111";
const USER = "22222222-2222-4222-8222-222222222222";
const USER2 = "33333333-3333-4333-8333-333333333333";
const REPORTER = "44444444-4444-4444-8444-444444444444";
for (const [id, email, name, role] of [
  [ADMIN, "admin@example.com", "Admin", "admin"],
  [USER, "user@example.com", "User", "learner"],
  [USER2, "user2@example.com", "User Two", "learner"],
  [REPORTER, "reporter@example.com", "Reporter", "learner"],
]) {
  await db.query(`insert into users (id, email, name, role) values ($1, $2, $3, $4)`, [id, email, name, role]);
  await db.query(`insert into profiles (user_id, display_name) values ($1, $2)`, [id, name]);
}

await db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [ADMIN]);
check("JWT subject helper reads the claim", (await db.query<{ uid: string }>("select public.zora_auth_uid() as uid")).rows[0].uid === ADMIN);
check("admin check accepts admin", (await db.query<{ ok: boolean }>("select public.zora_is_admin($1) as ok", [ADMIN])).rows[0].ok === true);
check("admin check rejects learner", (await db.query<{ ok: boolean }>("select public.zora_is_admin($1) as ok", [USER])).rows[0].ok === false);
await db.query(`select set_config('request.jwt.claim.sub', '', false)`);
check("JWT subject helper returns null without a claim", (await db.query<{ uid: string | null }>("select public.zora_auth_uid() as uid")).rows[0].uid === null);

/* ---------- Strike lifecycle: 1, 2, 3, 4 -> suspension ---------- */
const w1 = await fn<{ strike: number; severity: string; suspended: boolean; warningCount: number; status: string }>(
  "select public.zora_issue_warning($1,$2,$3,$4,$5,$6,$7) as result",
  [USER, "incident-1", "Automated submissions detected.", "warning", "{}", ADMIN, false],
);
check("strike 1 warning", w1.strike === 1 && w1.severity === "warning" && !w1.suspended && w1.warningCount === 1 && w1.status === "warned", w1);
const dup = await fn<{ duplicate: boolean; warningCount: number; strike: number }>(
  "select public.zora_issue_warning($1,$2,$3,$4,$5,$6,$7) as result",
  [USER, "incident-1", "Automated submissions detected.", "warning", "{}", ADMIN, false],
);
check("duplicate incident is not a second strike", dup.duplicate === true && dup.strike === 1 && dup.warningCount === 1, dup);
const warningRows = await db.query<{ n: string }>("select count(*)::text as n from user_warnings where user_id=$1", [USER]);
check("one warning row for repeated incident", Number(warningRows.rows[0].n) === 1);
const directDup = await failOf(
  `insert into user_warnings (user_id, incident_key, strike_number, reason) values ($1, 'incident-1', 2, 'copy')`,
  [USER],
);
check("unique index blocks a duplicate warning row directly", /duplicate key|unique/i.test(directDup), directDup);
const nonAdmin = await failOf("select public.zora_issue_warning($1,$2,$3,$4,$5,$6,$7)", [USER, "incident-x", "Not allowed actor.", "warning", "{}", USER2, false]);
check("non-admin actor cannot issue a warning", /admin_required/.test(nonAdmin), nonAdmin);
const weakReason = await failOf("select public.zora_issue_warning($1,$2,$3,$4,$5,$6,$7)", [USER, "incident-y", "no", "warning", "{}", ADMIN, false]);
check("short reason is refused", /reason_required/.test(weakReason), weakReason);

const w2 = await fn<{ strike: number; severity: string }>("select public.zora_issue_warning($1,$2,$3,$4,$5,$6,$7) as result", [USER, "incident-2", "Burst of seven passes in 40 seconds.", "warning", "{}", ADMIN, false]);
check("strike 2 is serious", w2.strike === 2 && w2.severity === "serious", w2);
const w3 = await fn<{ strike: number; severity: string; suspended: boolean }>("select public.zora_issue_warning($1,$2,$3,$4,$5,$6,$7) as result", [USER, "incident-3", "Third confirmed violation.", "warning", "{}", ADMIN, false]);
check("strike 3 is final warning and not suspended", w3.strike === 3 && w3.severity === "final" && !w3.suspended, w3);
await db.query(`insert into sessions (user_id, token_hash, expires_at) values ($1, 'session-user-1', now() + interval '30 days')`, [USER]);
const w4 = await fn<{ strike: number; suspended: boolean; suspensionId: string; status: string }>("select public.zora_issue_warning($1,$2,$3,$4,$5,$6,$7) as result", [USER, "incident-4", "Fourth confirmed violation.", "warning", "{}", ADMIN, false]);
check("strike 4 suspends the account", w4.strike === 4 && w4.suspended === true && w4.status === "suspended" && Boolean(w4.suspensionId), w4);

const modRow = await db.query<{ status: string; warning_count: number; suspended_at: string | null }>("select status, warning_count, suspended_at from user_moderation_status where user_id=$1", [USER]);
check("moderation status stored as suspended", modRow.rows[0].status === "suspended" && modRow.rows[0].warning_count === 4 && modRow.rows[0].suspended_at !== null);
const activeSessions = await db.query<{ n: string }>("select count(*)::text as n from sessions where user_id=$1 and revoked_at is null", [USER]);
check("suspension revokes existing sessions", Number(activeSessions.rows[0].n) === 0);
const suspRows = await db.query<{ n: string }>("select count(*)::text as n from account_suspensions where user_id=$1 and status='active'", [USER]);
check("one active suspension exists", Number(suspRows.rows[0].n) === 1);
const notif = await db.query<{ body: string }>("select body from notifications where user_id=$1 order by created_at desc limit 1", [USER]);
check("user receives a suspension notification", /suspended/i.test(notif.rows[0]?.body ?? ""), notif.rows[0]);
const auditRows = await db.query<{ action: string; admin_id: string; reason: string; previous_state: Record<string, unknown>; new_state: Record<string, unknown> }>(
  "select action, admin_id, reason, previous_state, new_state from moderation_audit_logs where target_user_id=$1 order by created_at desc",
  [USER],
);
check("each warning has a moderation audit row", auditRows.rows.length === 4, auditRows.rows.length);
check("auto suspension is audited with previous and new state", auditRows.rows[0].action === "moderation.auto_suspend" && auditRows.rows[0].admin_id === ADMIN && Boolean(auditRows.rows[0].previous_state?.status) && auditRows.rows[0].new_state?.status === "suspended", auditRows.rows[0]);

/* ---------- Database-level protection while suspended ---------- */
const blockedXp = await failOf(`insert into xp_events (user_id, event_type, event_source, xp) values ($1, 'rpg_quest', 'D99', 50)`, [USER]);
check("suspended account cannot insert XP events", /account_suspended/.test(blockedXp), blockedXp);
const blockedProgress = await failOf(`insert into learner_progress (user_id, state) values ($1, '{}'::jsonb)`, [USER]);
check("suspended account cannot create progress rows", /account_suspended/.test(blockedProgress), blockedProgress);
await db.query(`insert into xp_events (user_id, event_type, event_source, xp) values ($1, 'rpg_quest', 'D01', 5)`, [USER2]);
const okProgress = await db.query("insert into learner_progress (user_id, state) values ($1, '{\"ok\":true}'::jsonb)", [USER2]);
check("active account can write progress", Boolean(okProgress));

/* ---------- Report: duplicate open report prevented, no auto enforcement ---------- */
await db.query(
  `insert into user_reports (reporter_id, target_type, target_id, reason, status, target_user_id, category, description, severity)
   values ($1, 'user', $2::text, 'Report reason text', 'open', $3::uuid, 'cheating', 'Full description of the problem.', 'normal')`,
  [REPORTER, USER2, USER2],
);
const dupReport = await failOf(
  `insert into user_reports (reporter_id, target_type, target_id, reason, status, target_user_id, category, description)
   values ($1, 'user', $2::text, 'Again', 'open', $3::uuid, 'cheating', 'Second open report for the same target.')`,
  [REPORTER, USER2, USER2],
);
check("duplicate open report is blocked by index", /duplicate key|unique/i.test(dupReport), dupReport);
const user2Mod = await db.query<{ status: string }>("select coalesce((select status from user_moderation_status where user_id=$1), 'active') as status", [USER2]);
const user2Warnings = await db.query<{ n: string }>("select count(*)::text as n from user_warnings where user_id=$1", [USER2]);
check("a report does not warn or suspend the target", user2Mod.rows[0].status === "active" && Number(user2Warnings.rows[0].n) === 0);

/* ---------- Appeals: one open appeal, review, approve restores ---------- */
const appeal1 = await db.query<{ id: string }>(
  `insert into suspension_appeals (user_id, suspension_id, explanation) values ($1, $2, 'I did not use a bot. Please check the server logs.')
   returning id`,
  [USER, w4.suspensionId],
);
const appealId = appeal1.rows[0].id;
const dupAppeal = await failOf(`insert into suspension_appeals (user_id, suspension_id, explanation) values ($1, $2, 'Second open appeal')`, [USER, w4.suspensionId]);
check("second open appeal is blocked", /duplicate key|unique/i.test(dupAppeal), dupAppeal);
const underReview = await fn<{ appealStatus: string }>("select public.zora_review_appeal($1,$2,$3,$4) as result", [appealId, ADMIN, "under_review", "Checking logs"]);
check("appeal moves to under_review", underReview.appealStatus === "under_review");
const notAdminAppeal = await failOf("select public.zora_review_appeal($1,$2,$3,$4)", [appealId, USER2, "approved", "self approve"]);
check("non-admin cannot decide an appeal", /admin_required/.test(notAdminAppeal), notAdminAppeal);
const approved = await fn<{ appealStatus: string; restored: boolean }>("select public.zora_review_appeal($1,$2,$3,$4) as result", [appealId, ADMIN, "approved", "Logs confirm a false positive"]);
check("approved appeal restores the account", approved.appealStatus === "approved" && approved.restored === true, approved);
const afterApprove = await db.query<{ status: string; suspended_at: string | null }>("select status, suspended_at from user_moderation_status where user_id=$1", [USER]);
check("moderation status leaves suspended state after approval", afterApprove.rows[0].status !== "suspended" && afterApprove.rows[0].suspended_at === null, afterApprove.rows[0]);
const lifted = await db.query<{ status: string; lifted_by: string }>("select status, lifted_by from account_suspensions where id=$1", [w4.suspensionId]);
check("suspension is lifted with admin and reason", lifted.rows[0].status === "lifted" && lifted.rows[0].lifted_by === ADMIN);
const closed = await failOf("select public.zora_review_appeal($1,$2,$3,$4)", [appealId, ADMIN, "rejected", "Too late"]);
check("closed appeal cannot change again", /appeal_closed/.test(closed), closed);
const xpAfter = await db.query("insert into xp_events (user_id, event_type, event_source, xp) values ($1, 'rpg_quest', 'D02', 5)", [USER]);
check("restored account can earn XP again", Boolean(xpAfter));

/* ---------- Reject path, manual suspend/restore, revoke and reset ---------- */
const manualSusp = await fn<{ suspended: boolean; suspensionId: string; already?: boolean }>("select public.zora_suspend_user($1,$2,$3,$4,$5,$6) as result", [USER, "Manual suspension for review.", "manual", ADMIN, "admin", "{}"]);
check("manual suspension works", manualSusp.suspended === true && manualSusp.already === false, manualSusp);
const manualAgain = await fn<{ already: boolean; suspensionId: string }>("select public.zora_suspend_user($1,$2,$3,$4,$5,$6) as result", [USER, "Manual suspension for review.", "manual", ADMIN, "admin", "{}"]);
check("manual suspension is idempotent", manualAgain.already === true && manualAgain.suspensionId === manualSusp.suspensionId, manualAgain);
const appeal2 = await db.query<{ id: string }>(
  `insert into suspension_appeals (user_id, suspension_id, explanation) values ($1, $2, 'Please review this second suspension carefully.') returning id`,
  [USER, manualSusp.suspensionId],
);
const rejectedReason = await failOf("select public.zora_review_appeal($1,$2,$3,$4)", [appeal2.rows[0].id, ADMIN, "rejected", ""]);
check("rejection needs a note", /reason_required/.test(rejectedReason), rejectedReason);
const rejected = await fn<{ appealStatus: string; restored: boolean }>("select public.zora_review_appeal($1,$2,$3,$4) as result", [appeal2.rows[0].id, ADMIN, "rejected", "Server logs confirm automation."]);
check("rejected appeal keeps the suspension", rejected.appealStatus === "rejected" && rejected.restored === false, rejected);
const stillSuspended = await db.query<{ status: string }>("select status from user_moderation_status where user_id=$1", [USER]);
check("account stays suspended after rejected appeal", stillSuspended.rows[0].status === "suspended");

const warnings = await db.query<{ id: string; strike_number: number; status: string }>("select id, strike_number, status from user_warnings where user_id=$1 order by strike_number", [USER]);
const revoke = await fn<{ revoked: boolean; warningCount: number }>("select public.zora_revoke_warning($1,$2,$3) as result", [warnings.rows[1].id, ADMIN, "Warning was based on stale data"]);
check("admin can revoke one warning", revoke.revoked === true && revoke.warningCount === 3, revoke);
const reset = await fn<{ reset: boolean; warningCount: number; status: string }>("select public.zora_reset_warnings($1,$2,$3) as result", [USER, ADMIN, "Warnings cleared after review"]);
check("admin can reset warning count while suspended", reset.reset === true && reset.warningCount === 0 && reset.status === "suspended", reset);
const restore = await fn<{ restored: boolean; status: string; warningCount: number }>("select public.zora_restore_user($1,$2,$3) as result", [USER, ADMIN, "Manual restore after review"]);
check("admin can restore an account", restore.restored === true && restore.status === "active" && restore.warningCount === 0, restore);
const restoreAgain = await fn<{ restored: boolean; already: boolean }>("select public.zora_restore_user($1,$2,$3) as result", [USER, ADMIN, "Already restored"]);
check("restore is idempotent", restoreAgain.restored === false && restoreAgain.already === true, restoreAgain);

const resetAudit = await db.query<{ action: string }>("select action from moderation_audit_logs where target_user_id=$1 order by created_at desc", [USER]);
check("review actions are all audited", ["moderation.restore", "moderation.warnings_reset", "moderation.warning_revoked", "moderation.appeal_rejected", "moderation.appeal_approved"].every((action) => resetAudit.rows.some((row) => row.action === action)));

/* ---------- Anti-cheat event dedupe ---------- */
await db.query(`insert into anti_cheat_events (user_id, kind, severity, weight, dedupe_key) values ($1, 'fast_completion', 'medium', 20, 'fast:1')`, [USER2]);
const dupEvent = await failOf(`insert into anti_cheat_events (user_id, kind, severity, weight, dedupe_key) values ($1, 'fast_completion', 'medium', 20, 'fast:1')`, [USER2]);
check("duplicate anti-cheat event key is refused", /duplicate key|unique/i.test(dupEvent), dupEvent);

await db.close();
console.log(`\n${passed}/${passed + failures.length} moderation database checks passed.`);
if (failures.length > 0) {
  console.error(`Failures: ${failures.join("; ")}`);
  process.exit(1);
}
