#!/usr/bin/env node
/**
 * Verifies that a restore target is an explicitly allowlisted staging database
 * before any schema change. Aborts if the target is production or if its
 * identity cannot be verified from the URL, the allowlist and a live query.
 *
 * Environment:
 *   TARGET_DATABASE_URL             restore target (staging) connection URL
 *   SUPABASE_STAGING_DB_ALLOWLIST   comma-separated staging project refs, hosts
 *                                   or host[:port]/database entries
 *   PRODUCTION_DATABASE_URL         production URL, compared to reject production
 */
import process from "node:process";
import postgres from "postgres";

const KNOWN_PRODUCTION_PROJECT_REF = "txymidpbzngxmdibgots";
const rawTarget = process.env.TARGET_DATABASE_URL || "";
const rawAllowlist = process.env.SUPABASE_STAGING_DB_ALLOWLIST || "";
const rawProduction = process.env.PRODUCTION_DATABASE_URL || "";

function fail(message) {
  console.error(`FAIL restore target: ${message}`);
  process.exit(1);
}

function isSupabaseHost(host) {
  return host.endsWith(".supabase.co") || host.endsWith(".supabase.com");
}

function supabaseRef(host, username) {
  if (!isSupabaseHost(host)) return null;
  let match = /^db\.([a-z0-9]{20})\.supabase\.co$/.exec(host);
  if (match) return match[1];
  match = /^([a-z0-9]{20})\.supabase\.co$/.exec(host);
  if (match) return match[1];
  if (host.endsWith(".pooler.supabase.com")) {
    match = /^postgres\.([a-z0-9]{20})$/.exec(username);
    if (match) return match[1];
  }
  return undefined;
}

function parseDbUrl(raw, label) {
  if (!raw) fail(`${label} is not set`);
  let url;
  try {
    url = new URL(raw);
  } catch {
    fail(`${label} is not a valid URL`);
  }
  if (url.protocol !== "postgres:" && url.protocol !== "postgresql:") {
    fail(`${label} must be a PostgreSQL connection URL`);
  }
  const host = url.hostname.toLowerCase().replace(/\.$/, "");
  if (!host) fail(`${label} has no host name`);
  const port = url.port || "5432";
  let database;
  let username;
  try {
    database = decodeURIComponent(url.pathname.replace(/^\/+/, ""));
    username = decodeURIComponent(url.username || "");
  } catch {
    fail(`${label} contains an invalid encoded user name or database name`);
  }
  if (!database) fail(`${label} has no database name`);
  const ref = supabaseRef(host, username);
  if (ref === undefined) {
    fail(`${label} uses a Supabase host but its project ref cannot be verified from the host and user name`);
  }
  return { url, host, port, database, username, ref };
}

function identityCandidates(target) {
  const candidates = new Set();
  const hostPort = `${target.host}:${target.port}`;
  if (target.ref) {
    candidates.add(target.ref);
  }
  const directSupabaseHost = target.ref && target.host === `db.${target.ref}.supabase.co`;
  if (!target.ref || directSupabaseHost) {
    candidates.add(target.host);
    candidates.add(hostPort);
    candidates.add(`${target.host}/${target.database}`);
    candidates.add(`${hostPort}/${target.database}`);
  }
  if (target.username) {
    candidates.add(`${target.username}@${hostPort}/${target.database}`);
  }
  return candidates;
}

if (!rawTarget) fail("TARGET_DATABASE_URL is not set");
const target = parseDbUrl(rawTarget, "TARGET_DATABASE_URL");

if (!rawAllowlist.trim()) {
  fail("SUPABASE_STAGING_DB_ALLOWLIST is empty; set an explicit staging allowlist before restoring");
}
const allowlist = rawAllowlist
  .split(/[\s,]+/)
  .map((entry) => entry.trim().toLowerCase())
  .filter(Boolean);
if (allowlist.length === 0) fail("SUPABASE_STAGING_DB_ALLOWLIST has no usable entries");
for (const entry of allowlist) {
  if (entry.includes("://") || /^[^@]+:[^@]+@/.test(entry)) {
    fail("SUPABASE_STAGING_DB_ALLOWLIST must list project refs or hosts, not URLs or credentials");
  }
}

if (target.ref === KNOWN_PRODUCTION_PROJECT_REF || target.host.includes(KNOWN_PRODUCTION_PROJECT_REF)) {
  fail("target is the production ZORA database; restore drills must use staging");
}

let production = null;
if (rawProduction) {
  production = parseDbUrl(rawProduction, "PRODUCTION_DATABASE_URL");
  const sameRef = Boolean(target.ref && production.ref && target.ref === production.ref);
  const sameHostDatabase = target.host === production.host && target.database === production.database;
  if (sameRef || sameHostDatabase) {
    fail("target matches SUPABASE_PRODUCTION_DB_URL; restore drills must not touch production");
  }
}

const candidates = identityCandidates(target);
if (!allowlist.some((entry) => candidates.has(entry))) {
  const described = target.ref ? `Supabase project ${target.ref}` : `${target.host}/${target.database}`;
  fail(`target (${described}) is not in SUPABASE_STAGING_DB_ALLOWLIST`);
}

const needsSsl =
  /[?&]sslmode=(require|verify-ca|verify-full)/i.test(rawTarget) || isSupabaseHost(target.host);
const sql = postgres(rawTarget, {
  max: 1,
  connect_timeout: 20,
  ...(needsSsl ? { ssl: "require" } : {}),
});

try {
  const rows = await sql`
    select current_database()::text as database, current_user::text as username
  `;
  const row = rows[0];
  if (!row) throw new Error("database identity query returned no rows");
  if (row.database !== target.database) {
    throw new Error("connected database name does not match TARGET_DATABASE_URL");
  }
  const expectedUser =
    target.ref && target.username === `postgres.${target.ref}` ? "postgres" : target.username;
  if (expectedUser && row.username !== expectedUser) {
    throw new Error("connected role does not match TARGET_DATABASE_URL");
  }
  const described = target.ref ? `Supabase project ${target.ref}` : `${target.host}/${target.database}`;
  console.log(
    `PASS restore target verified: ${described} database ${target.database} is allowlisted staging and is not production.`,
  );
} catch (error) {
  console.error(
    `FAIL restore target: live identity verification failed: ${error instanceof Error ? error.message : String(error)}`,
  );
  process.exitCode = 1;
} finally {
  await sql.end({ timeout: 5 }).catch(() => {});
}
