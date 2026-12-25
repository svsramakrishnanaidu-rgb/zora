/**
 * Applies the hand-written company and multiplayer migrations to a local
 * PGlite database. The drizzle migrator cannot open PGlite over postgres://,
 * so this script runs each statement directly. Safe to run twice.
 */
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";

const url = process.env.DATABASE_URL ?? "";
const target = url.startsWith("pglite:") ? url.slice("pglite:".length) || "./.localdb" : "";
if (!target) {
  console.log("Not a pglite database. Use: bun scripts/db-migrate.ts with postgres://");
  process.exit(0);
}

const files = ["database/migrations/0001_multiplayer.sql", "database/migrations/0002_company.sql", "database/migrations/0003_admin.sql"];
const client = new PGlite(target);
let applied = 0;
let skipped = 0;

for (const file of files) {
  let sql = "";
  try {
    sql = readFileSync(file, "utf8");
  } catch {
    console.log(`Missing ${file}, skipped.`);
    continue;
  }
  for (const statement of sql.split("--> statement-breakpoint").map((part) => part.trim()).filter(Boolean)) {
    try {
      await client.exec(statement);
      applied += 1;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (/already exists|duplicate key/i.test(message)) {
        skipped += 1;
        continue;
      }
      console.error("FAILED:", statement.slice(0, 120), message);
      process.exitCode = 1;
    }
  }
}
console.log(`statements applied: ${applied}, already present: ${skipped}`);
await client.close();
