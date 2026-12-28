#!/usr/bin/env node
/** Verifies a database restored from a verified backup: tables, row counts and RLS. */
import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import postgres from "postgres";

const url = process.env.TARGET_DATABASE_URL;
if (!url) {
  console.error("FAIL: TARGET_DATABASE_URL is not set");
  process.exit(1);
}

const statsPath = path.resolve(
  process.argv[2] || process.env.BACKUP_STATS_FILE || path.join("backup", "stats.json"),
);
let expected;
try {
  expected = JSON.parse(fs.readFileSync(statsPath, "utf8"));
} catch {
  console.error("FAIL: backup stats.json is missing or unreadable");
  process.exit(1);
}
if (!Array.isArray(expected?.tables) || expected.tables.length === 0) {
  console.error("FAIL: backup stats.json has no table list");
  process.exit(1);
}
if (!expected.rowCounts || typeof expected.rowCounts !== "object") {
  console.error("FAIL: backup stats.json has no row counts");
  process.exit(1);
}

const coreTables = [
  "users",
  "profiles",
  "xp_events",
  "sessions",
  "hunter_profiles",
  "learner_progress",
  "profile_customizations",
  "hunter_directory",
];
const countedTables = ["users", "profiles", "xp_events", "sessions", "hunter_profiles"];
const expectedTables = expected.tables.map(String).sort();

const needsSsl = /[?&]sslmode=(require|verify-ca|verify-full)/i.test(url) || /\.supabase\.(co|com)/i.test(url);
const sql = postgres(url, {
  max: 1,
  connect_timeout: 20,
  ...(needsSsl ? { ssl: "require" } : {}),
});

const failures = [];
try {
  const tables = await sql`
    select c.relname, c.relrowsecurity
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'r'
    order by c.relname
  `;
  const names = tables.map((row) => row.relname);
  for (const table of coreTables) {
    if (!names.includes(table)) failures.push(`missing restored table: ${table}`);
  }
  if (names.length < 35) failures.push(`restored public schema has only ${names.length} tables`);
  for (const table of expectedTables) {
    if (!names.includes(table)) failures.push(`missing restored table from backup stats: ${table}`);
  }
  for (const table of names) {
    if (!expectedTables.includes(table)) failures.push(`unexpected table not in backup stats: ${table}`);
  }
  const rlsDisabled = tables.filter((row) => !row.relrowsecurity).map((row) => row.relname);
  if (rlsDisabled.length > 0) failures.push(`RLS disabled on restored tables: ${rlsDisabled.join(", ")}`);

  const counts = {};
  for (const table of countedTables) {
    if (!names.includes(table)) continue;
    const rows = await sql.unsafe(`select count(*)::bigint as n from public."${table}"`);
    counts[table] = Number(rows[0]?.n ?? 0);
    const expectedCount = expected.rowCounts[table];
    if (!Number.isInteger(expectedCount) || expectedCount < 0) {
      failures.push(`backup stats has no valid row count for ${table}`);
    } else if (counts[table] !== expectedCount) {
      failures.push(`row count mismatch for ${table}: backup ${expectedCount}, restored ${counts[table]}`);
    }
  }
  if (counts.users === 0) failures.push("restored users table is empty");

  if (failures.length > 0) {
    for (const failure of failures) console.error(`FAIL: ${failure}`);
    process.exitCode = 1;
  } else {
    console.log(
      `PASS restored database: ${names.length} public tables match backup stats, core row counts match ${JSON.stringify(counts)}, all RLS enabled.`,
    );
  }
} catch (error) {
  console.error(`FAIL restored database check: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
} finally {
  await sql.end({ timeout: 5 }).catch(() => {});
}
