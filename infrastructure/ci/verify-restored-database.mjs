#!/usr/bin/env node
/** Verifies a database restored from a production backup: core tables, RLS and row counts. */
import process from "node:process";
import postgres from "postgres";

const url = process.env.TARGET_DATABASE_URL;
if (!url) {
  console.error("FAIL: TARGET_DATABASE_URL is not set");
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
  const rlsDisabled = tables.filter((row) => !row.relrowsecurity).map((row) => row.relname);
  if (rlsDisabled.length > 0) failures.push(`RLS disabled on restored tables: ${rlsDisabled.join(", ")}`);

  const counts = {};
  for (const table of ["users", "profiles", "xp_events", "sessions", "hunter_profiles"]) {
    if (!names.includes(table)) continue;
    const rows = await sql.unsafe(`select count(*)::bigint as n from public."${table}"`);
    counts[table] = Number(rows[0]?.n ?? 0);
  }
  if (counts.users === 0) failures.push("restored users table is empty");

  if (failures.length > 0) {
    for (const failure of failures) console.error(`FAIL: ${failure}`);
    process.exitCode = 1;
  } else {
    console.log(
      `PASS restored database: ${names.length} public tables, all RLS enabled, core row counts ${JSON.stringify(counts)}.`,
    );
  }
} catch (error) {
  console.error(`FAIL restored database check: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
} finally {
  await sql.end({ timeout: 5 }).catch(() => {});
}
