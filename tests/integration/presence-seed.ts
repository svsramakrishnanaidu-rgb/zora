/**
 * Prepare a fresh local PGlite folder with every migration for
 * tests/integration/verify-auth-presence.ts.
 * Run: PRESENCE_TEST_DB=<absolute folder> bun tests/integration/presence-seed.ts
 */
import { rmSync } from "node:fs";
import { readdir, readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";

const dir = process.env.PRESENCE_TEST_DB;
if (!dir) throw new Error("Set PRESENCE_TEST_DB to a disposable folder path.");

rmSync(dir, { recursive: true, force: true });
const db = new PGlite(dir);
await db.waitReady;
const files = (await readdir("database/migrations")).filter((file) => file.endsWith(".sql")).sort();
for (const file of files) {
  await db.exec(await readFile(`database/migrations/${file}`, "utf8"));
}
await db.close();
console.log(`Prepared ${dir} with ${files.length} migrations.`);
