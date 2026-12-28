#!/usr/bin/env node
/**
 * Records the public table list, RLS state and core row counts from a database
 * into stats.json for later restore verification. Never prints the database URL.
 * Usage: node infrastructure/ci/snapshot-db-stats.mjs <outFile>
 */
import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import postgres from "postgres";

const url = process.env.TARGET_DATABASE_URL;
if (!url) {
  console.error("FAIL backup stats: TARGET_DATABASE_URL is not set");
  process.exit(1);
}

const outPath = path.resolve(process.argv[2] || "backup/stats.json");
const coreTables = ["users", "profiles", "xp_events", "sessions", "hunter_profiles"];
const needsSsl =
  /[?&]sslmode=(require|verify-ca|verify-full)/i.test(url) || /\.supabase\.(co|com)/i.test(url);
const sql = postgres(url, {
  max: 1,
  connect_timeout: 20,
  ...(needsSsl ? { ssl: "require" } : {}),
});

try {
  const rows = await sql`
    select c.relname, c.relrowsecurity
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'r'
    order by c.relname
  `;
  const tables = rows.map((row) => row.relname);
  if (tables.length === 0) throw new Error("no public tables found in the source database");
  const missingCore = coreTables.filter((table) => !tables.includes(table));
  if (missingCore.length > 0) {
    throw new Error(`source database is missing core tables: ${missingCore.join(", ")}`);
  }
  const rlsEnabled = {};
  for (const row of rows) rlsEnabled[row.relname] = Boolean(row.relrowsecurity);

  const rowCounts = {};
  for (const table of coreTables) {
    const counted = await sql.unsafe(`select count(*)::bigint as n from public."${table}"`);
    rowCounts[table] = Number(counted[0]?.n ?? 0);
  }

  const stats = {
    generatedAt: new Date().toISOString(),
    tables,
    rowCounts,
    rlsEnabled,
  };
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, `${JSON.stringify(stats, null, 2)}\n`, "utf8");
  console.log(
    `PASS backup stats: ${tables.length} public tables recorded; core row counts ${JSON.stringify(rowCounts)}.`,
  );
} catch (error) {
  console.error(`FAIL backup stats: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
} finally {
  await sql.end({ timeout: 5 }).catch(() => {});
}
