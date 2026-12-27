/**
 * Proves the migration and the data rules without a Postgres server.
 * PGlite is the real Postgres engine compiled to WebAssembly.
 * Run: bun tests/integration/check-foundation.ts
 */
import { readdir, readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { hashPassword, verifyPassword } from "@/backend/auth/password";

const results: { name: string; ok: boolean; note?: string }[] = [];
function check(name: string, ok: boolean, note?: string) {
  results.push({ name, ok, note });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${note ? ` — ${note}` : ""}`);
}

const db = new PGlite();

// 1. Apply the generated migration exactly as production would.
const files = (await readdir("database/migrations")).filter((file) => file.endsWith(".sql")).sort();
const sql = (await Promise.all(files.map((file) => readFile(`database/migrations/${file}`, "utf8")))).join("\n");
await db.exec("CREATE SCHEMA IF NOT EXISTS drizzle");
await db.exec(sql);

const tables = await db.query<{ table_name: string }>(
  "select table_name from information_schema.tables where table_schema = 'public' order by table_name",
);
const names = tables.rows.map((row) => row.table_name);
check("migration creates all 48 tables", names.length === 48, names.join(", "));

const indexes = await db.query<{ indexname: string }>("select indexname from pg_indexes where schemaname = 'public'");
const indexNames = indexes.rows.map((row) => row.indexname);
check(
  "unique reward guard exists",
  indexNames.includes("xp_events_once_unique"),
);
check("session token lookup is indexed", indexNames.includes("sessions_token_hash_unique"));
check("background job queue table exists", names.includes("background_jobs"));
check("background job claim index exists", indexNames.includes("background_jobs_status_run_idx"));
check("background job dedupe index exists", indexNames.includes("background_jobs_dedupe_unique"));
for (const name of [
  "user_warnings_incident_unique",
  "account_suspensions_active_unique",
  "suspension_appeals_open_unique",
  "anti_cheat_events_dedupe_unique",
  "user_reports_open_unique",
  "moderation_audit_logs_created_idx",
]) {
  check(`moderation index exists: ${name}`, indexNames.includes(name));
}
for (const name of [
  "user_moderation_status",
  "anti_cheat_events",
  "user_warnings",
  "account_suspensions",
  "suspension_appeals",
  "moderation_audit_logs",
]) {
  check(`moderation table exists: ${name}`, names.includes(name));
}
for (const name of [
  "profiles_xp_idx",
  "profiles_level_idx",
  "sessions_expires_idx",
  "oauth_accounts_user_idx",
  "auth_tokens_expires_idx",
  "xp_events_created_user_idx",
]) {
  check(`hot path index exists: ${name}`, indexNames.includes(name));
}

const rls = await db.query<{ relname: string; relrowsecurity: boolean }>(
  `select c.relname, c.relrowsecurity
   from pg_class c
   join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public' and c.relkind = 'r'
   order by c.relname`,
);
const missingRls = rls.rows.filter((row) => !row.relrowsecurity).map((row) => row.relname);
check("all public tables have RLS enabled", missingRls.length === 0, missingRls.join(", "));

// 2. Insert a learner and a profile.
const user = await db.query<{ id: string }>(
  `insert into users (email, name, password_hash) values ($1, $2, $3) returning id`,
  ["learner@example.com", "Learner", "x"],
);
const userId = user.rows[0].id;
await db.query(`insert into profiles (user_id, display_name) values ($1, $2)`, [userId, "Learner"]);
check("user and profile insert", true);

// 3. Duplicate email is refused.
let duplicateBlocked = false;
try {
  await db.query(`insert into users (email, name) values ($1, $2)`, ["learner@example.com", "Copy"]);
} catch {
  duplicateBlocked = true;
}
check("duplicate email is refused", duplicateBlocked);

// 4. The same reward cannot be granted twice.
await db.query(
  `insert into xp_events (user_id, event_type, event_source, xp) values ($1, 'quest', 'dsa-01', 50)`,
  [userId],
);
let rewardBlocked = false;
try {
  await db.query(
    `insert into xp_events (user_id, event_type, event_source, xp) values ($1, 'quest', 'dsa-01', 50)`,
    [userId],
  );
} catch {
  rewardBlocked = true;
}
check("duplicate XP event is refused", rewardBlocked);

// 5. A session round-trips by token hash.
await db.query(
  `insert into sessions (user_id, token_hash, expires_at) values ($1, $2, now() + interval '30 days')`,
  [userId, "hash-a"],
);
const session = await db.query<{ user_id: string }>(
  `select user_id from sessions where token_hash = $1 and revoked_at is null and expires_at > now()`,
  ["hash-a"],
);
check("session lookup by hash", session.rows[0]?.user_id === userId);

// 6. Deleting a user removes the profile, session and XP rows.
await db.query(`delete from users where id = $1`, [userId]);
const leftovers = await db.query<{ count: string }>(
  `select
     (select count(*) from profiles) + (select count(*) from sessions) + (select count(*) from xp_events) as count`,
);
check("delete cascades to child rows", Number(leftovers.rows[0].count) === 0, `left ${leftovers.rows[0].count}`);

// 7. Password hashing works with the running runtime.
const hash = await hashPassword("correct horse 42");
check("password hash verifies", await verifyPassword("correct horse 42", hash));
check("wrong password is refused", (await verifyPassword("wrong horse 42", hash)) === false);

// 8. Rollback path: drop everything, then confirm it is gone.
const drop = (await readFile("scripts/db-rollback.ts", "utf8"))
  .match(/const TABLES = \[([\s\S]*?)\];/)?.[1]
  ?.match(/"([a-z_]+)"/g)
  ?.map((item) => item.replaceAll('"', "")) ?? [];
check("rollback covers every table", drop.length === names.length && names.every((name) => drop.includes(name)));

await db.exec(`DROP TABLE IF EXISTS ${drop.map((name) => `"${name}"`).join(", ")} CASCADE`);
await db.exec(`DROP TYPE IF EXISTS "user_role" CASCADE`);
await db.exec(`DROP FUNCTION IF EXISTS public.zora_issue_warning(uuid, text, text, text, jsonb, uuid, boolean), public.zora_revoke_warning(uuid, uuid, text), public.zora_reset_warnings(uuid, uuid, text), public.zora_suspend_user(uuid, text, text, uuid, text, jsonb), public.zora_restore_user(uuid, uuid, text), public.zora_review_appeal(uuid, uuid, text, text), public.zora_ensure_moderation(uuid), public.zora_require_admin(uuid), public.zora_is_admin(uuid), public.zora_auth_uid(), public.zora_notify(uuid, text, text, text), public.zora_audit(uuid, text, uuid, text, jsonb, jsonb), public.zora_block_suspended_progress(), public.zora_guard_profile_progress(), public.zora_guard_user_role() CASCADE`);
const after = await db.query<{ count: string }>(
  "select count(*)::text as count from information_schema.tables where table_schema = 'public'",
);
check("rollback removes all tables", Number(after.rows[0].count) === 0, `left ${after.rows[0].count}`);

await db.close();

const failed = results.filter((item) => !item.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks passed.`);
if (failed.length > 0) process.exit(1);
