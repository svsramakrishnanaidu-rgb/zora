#!/usr/bin/env node
/**
 * Preflight for the Supabase migration bundle. Generates the same workdir the
 * workflow sends to Supabase CLI, then applies the app migrations in manifest
 * version order to an in-memory PGlite database and checks tables, indexes and RLS.
 * The Supabase-only world_hunters file is validated syntactically by Supabase CLI
 * in staging, because it references Supabase roles, Realtime and auth.uid().
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import process from "node:process";
import { PGlite } from "@electric-sql/pglite";

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "zora-supabase-bundle-"));
let db;
try {
  execFileSync(process.execPath, ["infrastructure/ci/prepare-supabase-migrations.mjs", "--out", tempDir], {
    stdio: "inherit",
    cwd: process.cwd(),
  });
  const migrationsDir = path.join(tempDir, "supabase", "migrations");
  const files = fs.readdirSync(migrationsDir).filter((file) => file.endsWith(".sql")).sort();
  db = new PGlite();
  let applied = 0;
  let skipped = 0;
  for (const file of files) {
    const sql = fs.readFileSync(path.join(migrationsDir, file), "utf8");
    if (file.includes("_world_hunters") && sql.includes("realtime.messages")) {
      console.log(`SKIP Supabase-only migration (checked in staging): ${file}`);
      skipped += 1;
      continue;
    }
    await db.exec(sql);
    applied += 1;
  }

  const failures = [];
  const tables = await db.query(`
    select c.relname, c.relrowsecurity
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'r'
    order by c.relname
  `);
  const tableNames = tables.rows.map((row) => row.relname);
  for (const required of ["users", "profiles", "xp_events", "sessions", "background_jobs", "hunter_profiles", "learner_progress", "profile_customizations"]) {
    if (!tableNames.includes(required)) failures.push(`missing table ${required}`);
  }
  const rlsDisabled = tables.rows.filter((row) => !row.relrowsecurity).map((row) => row.relname);
  if (rlsDisabled.length > 0) failures.push(`RLS disabled on: ${rlsDisabled.join(", ")}`);

  const indexes = await db.query(`select indexname from pg_indexes where schemaname = 'public'`);
  const indexNames = indexes.rows.map((row) => row.indexname);
  for (const required of ["profiles_xp_idx", "background_jobs_status_run_idx", "background_jobs_dedupe_unique"]) {
    if (!indexNames.includes(required)) failures.push(`missing index ${required}`);
  }

  await db.close();
  db = undefined;
  if (failures.length > 0) {
    for (const failure of failures) console.error(`FAIL: ${failure}`);
    process.exit(1);
  }
  console.log(`PASS Supabase migration bundle: ${applied} applied, ${skipped} Supabase-only skipped, ${tables.rows.length} tables, all RLS enabled.`);
} catch (error) {
  console.error(`FAIL migration bundle: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
} finally {
  if (db) await db.close().catch(() => {});
  fs.rmSync(tempDir, { recursive: true, force: true });
}
