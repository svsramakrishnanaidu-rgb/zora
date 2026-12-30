/**
 * Seed a disposable local PGlite database for
 * tests/integration/verify-warning-ack.ts.
 * Run: WARNING_ACK_TEST_DB=<absolute folder> bun tests/integration/warning-ack-seed.ts
 */
import { randomBytes, scryptSync } from "node:crypto";
import { rmSync } from "node:fs";
import { readdir, readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";

const dir = process.env.WARNING_ACK_TEST_DB;
if (!dir) throw new Error("Set WARNING_ACK_TEST_DB to a disposable folder path.");

function hashPassword(password: string): string {
  const salt = randomBytes(16).toString("hex");
  return `scrypt$${salt}$${scryptSync(password, salt, 64).toString("hex")}`;
}

rmSync(dir, { recursive: true, force: true });
const db = new PGlite(dir);
await db.waitReady;
const files = (await readdir("database/migrations")).filter((file) => file.endsWith(".sql")).sort();
for (const file of files) await db.exec(await readFile(`database/migrations/${file}`, "utf8"));

const passwordHash = hashPassword("AckPass12345");
async function addUser(email: string, name: string, role: "learner" | "admin") {
  const rows = await db.query<{ id: string }>(
    `insert into users (email, email_verified_at, name, password_hash, role)
     values ($1, now(), $2, $3, $4) returning id`,
    [email, name, passwordHash, role],
  );
  const id = rows.rows[0].id;
  await db.query(`insert into profiles (user_id, display_name) values ($1, $2)`, [id, name]);
  return id;
}

await addUser("ack-admin@zora.test", "Ack Admin", "admin");
const warnedId = await addUser("ack-warned@zora.test", "Ack Warned", "learner");
await db.query(
  `insert into user_moderation_status (user_id, status, warning_count, risk_score, last_signal)
   values ($1, 'warned', 1, 0, 'seed')`,
  [warnedId],
);
await db.query(
  `insert into user_warnings (user_id, incident_key, strike_number, severity, reason, evidence, status)
   values ($1, 'ack-seed-1', 1, 'warning', $2, '{}'::jsonb, 'active')`,
  [warnedId, "First warning from the seed. Review the warning history."],
);

const suspendedId = await addUser("ack-suspended@zora.test", "Ack Suspended", "learner");
await db.query(
  `insert into user_moderation_status (user_id, status, warning_count, risk_score, last_signal, suspended_at, suspension_reason)
   values ($1, 'suspended', 3, 0, 'seed', now(), $2)`,
  [suspendedId, "Suspended by seed for a rules check."],
);
for (const strike of [1, 2, 3]) {
  const createdAt = new Date(Date.now() - (4 - strike) * 60_000);
  await db.query(
    `insert into user_warnings (user_id, incident_key, strike_number, severity, reason, evidence, status, acknowledged_at, created_at)
     values ($1, $2, $3, $4, $5, '{}'::jsonb, 'active', $6, $7)`,
    [
      suspendedId,
      `ack-suspended-seed-${strike}`,
      strike,
      strike === 3 ? "final" : strike === 2 ? "serious" : "warning",
      `Historic warning ${strike} kept in the history.`,
      strike === 3 ? new Date() : null,
      createdAt,
    ],
  );
}
await db.query(
  `insert into account_suspensions (user_id, category, reason, source, status)
   values ($1, 'other', $2, 'system', 'active')`,
  [suspendedId, "Suspended by seed for a rules check."],
);

await db.close();
console.log(`Prepared ${dir} with ${files.length} migrations, warned, suspended and admin accounts.`);
