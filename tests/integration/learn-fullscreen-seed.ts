/**
 * Seed a disposable local PGlite database for
 * tests/integration/verify-learn-fullscreen.ts.
 * Run: LEARN_FS_TEST_DB=<absolute folder> bun tests/integration/learn-fullscreen-seed.ts
 */
import { randomBytes, scryptSync } from "node:crypto";
import { rmSync } from "node:fs";
import { readdir, readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";

const dir = process.env.LEARN_FS_TEST_DB;
if (!dir) throw new Error("Set LEARN_FS_TEST_DB to a disposable folder path.");

function hashPassword(password: string): string {
  const salt = randomBytes(16).toString("hex");
  return `scrypt$${salt}$${scryptSync(password, salt, 64).toString("hex")}`;
}

rmSync(dir, { recursive: true, force: true });
const db = new PGlite(dir);
await db.waitReady;
const files = (await readdir("database/migrations")).filter((file) => file.endsWith(".sql")).sort();
for (const file of files) await db.exec(await readFile(`database/migrations/${file}`, "utf8"));

const passwordHash = hashPassword("LearnPass12345");
for (const [email, name] of [
  ["fs-clean@zora.test", "Fullscreen Clean"],
  ["fs-warned@zora.test", "Fullscreen Warned"],
]) {
  const rows = await db.query<{ id: string }>(
    `insert into users (email, email_verified_at, name, password_hash, role)
     values ($1, now(), $2, $3, 'learner') returning id`,
    [email, name, passwordHash],
  );
  await db.query(`insert into profiles (user_id, display_name) values ($1, $2)`, [rows.rows[0].id, name]);
  if (email === "fs-warned@zora.test") {
    const userId = rows.rows[0].id;
    await db.query(
      `insert into user_moderation_status (user_id, status, warning_count, risk_score, last_signal)
       values ($1, 'warned', 1, 0, 'seed')`,
      [userId],
    );
    await db.query(
      `insert into user_warnings (user_id, incident_key, strike_number, severity, reason, evidence, status)
       values ($1, 'learn-fullscreen-seed', 1, 'warning', $2, '{}'::jsonb, 'active')`,
      [userId, "Test warning for the Learn fullscreen editor check."],
    );
  }
}
await db.close();
console.log(`Prepared ${dir} with ${files.length} migrations and two Learn fullscreen test accounts.`);
