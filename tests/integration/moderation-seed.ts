/**
 * Seed a clean local database for tests/integration/verify-moderation-flow.ts.
 * Run: bun tests/integration/moderation-seed.ts
 * Creates ./.tmp-moderation-db with every migration and two admin accounts
 * (one with MFA enabled later through the API, one without MFA).
 */
import { rmSync } from "node:fs";
import { readdir, readFile } from "node:fs/promises";
import { randomBytes, scryptSync } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";

/** Portable scrypt hash that the Node.js server can verify (Bun argon2 hashes are Bun-only). */
function hashPassword(password: string): string {
  const salt = randomBytes(16).toString("hex");
  return `scrypt$${salt}$${scryptSync(password, salt, 64).toString("hex")}`;
}

const DIR = "./.tmp-moderation-db";
await rmSync(DIR, { recursive: true, force: true });
const db = new PGlite(DIR);
await db.waitReady;
const files = (await readdir("database/migrations")).filter((file) => file.endsWith(".sql")).sort();
for (const file of files) await db.exec(await readFile(`database/migrations/${file}`, "utf8"));

const adminHash = hashPassword("AdminPass12345");
for (const [email, name] of [
  ["admin@zora.test", "Zora Admin"],
  ["admin2@zora.test", "Second Admin"],
]) {
  const rows = await db.query<{ id: string }>(
    `insert into users (email, name, password_hash, role) values ($1, $2, $3, 'admin') returning id`,
    [email, name, adminHash],
  );
  await db.query(`insert into profiles (user_id, display_name) values ($1, $2)`, [rows.rows[0].id, name]);
}
await db.close();
console.log(`Seeded ${DIR} with ${files.length} migrations and two admin accounts.`);
