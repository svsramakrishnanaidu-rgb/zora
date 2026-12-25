/**
 * Creates a disposable local PGlite database for local load tests.
 * Usage: bun scripts/seed-local-db.ts <folder> [users]
 */
import { readdir, readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";

const folder = process.argv[2] ?? "./.localdb-load";
const users = Math.max(0, Number(process.argv[3] ?? 500));
const files = (await readdir("database/migrations")).filter((file) => file.endsWith(".sql")).sort();
const db = new PGlite(folder);
await db.waitReady;
await db.exec("CREATE SCHEMA IF NOT EXISTS drizzle");
for (const file of files) {
  await db.exec(await readFile(`database/migrations/${file}`, "utf8"));
}
if (users > 0) {
  await db.exec(`
    INSERT INTO users (email, name, password_hash)
    SELECT 'load' || g || '@example.test', 'Load Learner ' || g, 'x' FROM generate_series(1, ${users}) g;
    INSERT INTO profiles (user_id, display_name, xp, level, rank)
    SELECT id, name, (random() * 4000)::int, 1, 'E' FROM users;
    INSERT INTO xp_events (user_id, event_type, event_source, xp, created_at)
    SELECT id, 'quest', 'q1', 25, now() - interval '1 day' FROM users;
  `);
  await db.exec("ANALYZE");
}
console.log(`seeded ${folder}: ${files.length} migrations, ${users} synthetic users`);
await db.close();
