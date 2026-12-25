#!/usr/bin/env node
/** Verifies a Supabase staging or production database after `supabase db push`. */
import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import postgres from "postgres";

const url = process.env.TARGET_DATABASE_URL;
if (!url) {
  console.error("FAIL: TARGET_DATABASE_URL is not set");
  process.exit(1);
}

const manifest = JSON.parse(fs.readFileSync(path.join(process.cwd(), "database", "supabase", "migrations.manifest.json"), "utf8"));
const expectedVersions = manifest.migrations.map((entry) => entry.version).sort();
const expectedTables = [
  "users",
  "profiles",
  "xp_events",
  "sessions",
  "background_jobs",
  "hunter_profiles",
  "learner_progress",
  "profile_customizations",
  "hunter_directory",
];
const expectedIndexes = [
  "profiles_xp_idx",
  "profiles_level_idx",
  "sessions_expires_idx",
  "oauth_accounts_user_idx",
  "auth_tokens_expires_idx",
  "xp_events_created_user_idx",
  "background_jobs_status_run_idx",
  "background_jobs_dedupe_unique",
  "hunter_directory_visible_level_idx",
  "hunter_directory_visible_rank_idx",
  "hunter_directory_name_trgm_idx",
];
const expectedJobColumns = [
  "id", "kind", "dedupe_key", "payload", "status", "attempts", "max_attempts",
  "run_at", "locked_at", "locked_by", "last_error", "created_at", "updated_at",
];

const needsSsl = /[?&]sslmode=(require|verify-ca|verify-full)/i.test(url) || /\.supabase\.(co|com)/i.test(url);
const sql = postgres(url, {
  max: 1,
  connect_timeout: 20,
  ...(needsSsl ? { ssl: "require" } : {}),
});

const failures = [];
try {
  const appliedRows = await sql`
    select version::text as version, name
    from supabase_migrations.schema_migrations
    order by version
  `;
  const appliedVersions = appliedRows.map((row) => String(row.version));
  const missingVersions = expectedVersions.filter((version) => !appliedVersions.includes(version));
  const extraVersions = appliedVersions.filter((version) => !expectedVersions.includes(version));
  if (missingVersions.length > 0) failures.push(`pending migrations still missing: ${missingVersions.join(", ")}`);
  if (extraVersions.length > 0) failures.push(`remote migration versions not in manifest: ${extraVersions.join(", ")}`);

  const tables = await sql`
    select c.relname, c.relrowsecurity
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'r'
    order by c.relname
  `;
  const tableNames = tables.map((row) => row.relname);
  for (const table of expectedTables) {
    if (!tableNames.includes(table)) failures.push(`missing table: ${table}`);
  }
  const rlsDisabled = tables.filter((row) => !row.relrowsecurity).map((row) => row.relname);
  if (rlsDisabled.length > 0) failures.push(`RLS disabled on: ${rlsDisabled.join(", ")}`);

  const indexes = await sql`
    select indexname from pg_indexes where schemaname = 'public'
  `;
  const indexNames = indexes.map((row) => row.indexname);
  for (const index of expectedIndexes) {
    if (!indexNames.includes(index)) failures.push(`missing index: ${index}`);
  }

  const jobColumns = await sql`
    select column_name from information_schema.columns
    where table_schema = 'public' and table_name = 'background_jobs'
  `;
  const jobColumnNames = jobColumns.map((row) => row.column_name);
  for (const column of expectedJobColumns) {
    if (!jobColumnNames.includes(column)) failures.push(`missing background_jobs column: ${column}`);
  }

  if (failures.length > 0) {
    for (const failure of failures) console.error(`FAIL: ${failure}`);
    process.exitCode = 1;
  } else {
    console.log(
      `PASS Supabase schema: ${appliedVersions.length} migrations applied, ${tableNames.length} public tables, all RLS enabled, ${indexNames.length} indexes, background_jobs columns valid.`,
    );
  }
} catch (error) {
  console.error(`FAIL Supabase schema check: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
} finally {
  await sql.end({ timeout: 5 }).catch(() => {});
}
