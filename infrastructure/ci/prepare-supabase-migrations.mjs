#!/usr/bin/env node
/**
 * Validates migrations and prepares a temporary Supabase CLI workdir.
 *
 * Source of truth: database/migrations/*.sql (applied locally by Drizzle) plus
 * database/supabase/migrations/20261220000000_world_hunters.sql. The manifest maps each
 * file to the version recorded in production supabase_migrations.schema_migrations
 * so Supabase CLI `db push` applies only pending migrations and never creates
 * duplicate history rows.
 *
 * Usage:
 *   node infrastructure/ci/prepare-supabase-migrations.mjs --check
 *   node infrastructure/ci/prepare-supabase-migrations.mjs --out <dir> [--project-ref <ref>]
 */
import fs from "node:fs";
import path from "node:path";
import process from "node:process";

const root = process.cwd();
const args = {};
for (let index = 2; index < process.argv.length; index += 1) {
  const arg = process.argv[index];
  if (!arg.startsWith("--")) continue;
  const key = arg.slice(2);
  const next = process.argv[index + 1];
  if (!next || next.startsWith("--")) {
    args[key] = true;
  } else {
    args[key] = next;
    index += 1;
  }
}

function fail(message) {
  console.error(`FAIL: ${message}`);
  process.exit(1);
}

function loadJson(relativePath) {
  const full = path.join(root, relativePath);
  if (!fs.existsSync(full)) fail(`missing ${relativePath}`);
  try {
    return JSON.parse(fs.readFileSync(full, "utf8"));
  } catch (error) {
    fail(`invalid JSON in ${relativePath}: ${error instanceof Error ? error.message : error}`);
  }
}

function readSql(relativePath) {
  const full = path.join(root, relativePath);
  if (!fs.existsSync(full)) fail(`missing migration source ${relativePath}`);
  return fs.readFileSync(full, "utf8");
}

function stripSqlComments(sql) {
  return sql.replace(/\/\*[\s\S]*?\*\//g, "").replace(/--[^\n]*/g, "");
}

const DESTRUCTIVE_SQL = /\b(drop\s+(table|column|schema|database|index)|truncate(\s+table)?|delete\s+from)\b/i;

const manifest = loadJson("database/supabase/migrations.manifest.json");
const journal = loadJson("database/migrations/meta/_journal.json");

if (!manifest || !Array.isArray(manifest.migrations)) fail("manifest must contain a migrations array");
if (!journal || !Array.isArray(journal.entries)) fail("drizzle journal must contain entries");

const seenVersions = new Set();
const seenNames = new Set();
const seenSources = new Set();
const entries = [];

for (const entry of manifest.migrations) {
  if (!entry || typeof entry !== "object") fail("invalid manifest entry");
  const { version, name, source } = entry;
  if (typeof version !== "string" || !/^\d{14}$/.test(version)) fail(`invalid migration version: ${String(version)}`);
  if (typeof name !== "string" || !/^[a-z0-9_]+$/i.test(name)) fail(`invalid migration name: ${String(name)}`);
  if (typeof source !== "string" || !source.endsWith(".sql")) fail(`invalid migration source: ${String(source)}`);
  if (seenVersions.has(version)) fail(`duplicate migration version: ${version}`);
  if (seenNames.has(name)) fail(`duplicate migration name: ${name}`);
  if (seenSources.has(source)) fail(`duplicate migration source: ${source}`);
  if (path.isAbsolute(source) || source.includes("..") || !/^(database\/migrations|database\/supabase\/migrations)\/[^/]+\.sql$/.test(source)) {
    fail(`migration source must be a direct child of database/migrations/ or database/supabase/migrations/: ${source}`);
  }
  seenVersions.add(version);
  seenNames.add(name);
  seenSources.add(source);
  entries.push({ version, name, source });
}

if (entries.length === 0) fail("manifest has no migrations");

entries.sort((a, b) => a.version.localeCompare(b.version));
for (let index = 1; index < entries.length; index += 1) {
  if (entries[index].version <= entries[index - 1].version) fail("migration versions are not strictly ordered");
}

// Every SQL file in both migration folders must appear once in the manifest.
const actualSql = [];
for (const folder of ["database/migrations", "database/supabase/migrations"]) {
  const dir = path.join(root, folder);
  if (!fs.existsSync(dir)) fail(`missing folder ${folder}`);
  for (const file of fs.readdirSync(dir).filter((item) => item.endsWith(".sql")).sort()) {
    actualSql.push(`${folder}/${file}`);
  }
}
const missingFromManifest = actualSql.filter((file) => !seenSources.has(file));
const missingOnDisk = [...seenSources].filter((file) => !actualSql.includes(file));
if (missingFromManifest.length > 0) fail(`SQL files not covered by manifest: ${missingFromManifest.join(", ")}`);
if (missingOnDisk.length > 0) fail(`manifest sources missing from disk: ${missingOnDisk.join(", ")}`);

// Drizzle journal and SQL files must match.
const journalTags = [];
for (let index = 0; index < journal.entries.length; index += 1) {
  const item = journal.entries[index];
  if (!item || typeof item.tag !== "string") fail(`invalid journal entry at index ${index}`);
  if (item.idx !== index) fail(`journal idx ${String(item.idx)} is not sequential at ${index}`);
  if (!Number.isFinite(item.when)) fail(`journal entry ${item.tag} has no numeric when`);
  const file = `database/migrations/${item.tag}.sql`;
  if (!fs.existsSync(path.join(root, file))) fail(`journal entry ${item.tag} has no database/migrations/${item.tag}.sql`);
  if (!seenSources.has(file)) fail(`journal SQL file not in manifest: ${file}`);
  journalTags.push(item.tag);
}
const journalFiles = actualSql.filter((file) => file.startsWith("database/migrations/")).map((file) => path.basename(file, ".sql"));
const missingInJournal = journalFiles.filter((tag) => !journalTags.includes(tag));
if (missingInJournal.length > 0) fail(`migration SQL files missing from Drizzle journal: ${missingInJournal.join(", ")}`);

// Backward compatibility: this workflow blocks destructive schema operations.
// Use a separate reviewed procedure with a verified backup for breaking changes.
for (const entry of entries) {
  const sql = stripSqlComments(readSql(entry.source));
  const match = sql.match(DESTRUCTIVE_SQL);
  if (match) {
    fail(`destructive SQL is blocked by migration policy in ${entry.source}: "${match[0]}"`);
  }
}

if (args.check) {
  console.log(
    `Manifest OK: ${entries.length} migrations, unique versions, Drizzle journal aligned, additive policy holds.`,
  );
  process.exit(0);
}

if (!args.out || args.out === true) fail("pass --out <dir> or --check");
const outDir = path.resolve(args.out);
const projectRef = typeof args["project-ref"] === "string" ? args["project-ref"] : "zoraci00000000000000";
if (!/^[a-z0-9]{20}$/.test(projectRef)) fail("--project-ref must be 20 lowercase letters or digits");

fs.rmSync(outDir, { recursive: true, force: true });
const supabaseDir = path.join(outDir, "supabase");
const migrationsDir = path.join(supabaseDir, "migrations");
fs.mkdirSync(migrationsDir, { recursive: true });
fs.writeFileSync(
  path.join(supabaseDir, "config.toml"),
  `project_id = "${projectRef}"\n\n[db.migrations]\nenabled = true\n`,
);

for (const entry of entries) {
  const target = path.join(migrationsDir, `${entry.version}_${entry.name}.sql`);
  fs.copyFileSync(path.join(root, entry.source), target);
}

console.log(`Prepared ${entries.length} Supabase migrations in ${outDir}`);
