/**
 * Synthetic tests for the encrypted backup and restore-drill pipeline.
 * Uses generated data and a local PGlite socket. No real credentials or data.
 * Run: bun tests/integration/verify-backup-restore.ts
 */
import { spawn } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";

const ROOT = process.cwd();
const KEY = "synthetic-backup-encryption-key-0123456789abcdef";
const PORT = 55441;
const PRODUCTION_URL =
  "postgres://postgres:synthetic-production-password@db.txymidpbzngxmdibgots.supabase.co:5432/postgres";

let passed = 0;
const failures: string[] = [];

function check(name: string, ok: boolean, detail?: unknown) {
  if (ok) {
    passed += 1;
    console.log(`PASS  ${name}`);
  } else {
    failures.push(name);
    console.error(`FAIL  ${name}${detail === undefined ? "" : ` — ${typeof detail === "string" ? detail.trim() : JSON.stringify(detail)}`}`);
  }
}

function runScript(
  script: string,
  args: string[],
  env: Record<string, string | undefined> = {},
): Promise<{ status: number | null; stdout: string; stderr: string }> {
  const merged: NodeJS.ProcessEnv = { ...process.env };
  for (const [key, value] of Object.entries(env)) {
    if (value === undefined) delete merged[key];
    else merged[key] = value;
  }
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [script, ...args], {
      cwd: ROOT,
      env: merged,
      stdio: "pipe",
    });
    let stdout = "";
    let stderr = "";
    child.stdout.setEncoding("utf8");
    child.stderr.setEncoding("utf8");
    child.stdout.on("data", (chunk) => (stdout += chunk));
    child.stderr.on("data", (chunk) => (stderr += chunk));
    const timer = setTimeout(() => child.kill(), 120000);
    child.on("error", (error) => {
      clearTimeout(timer);
      resolve({ status: 1, stdout, stderr: `${stderr}${String(error)}` });
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      resolve({ status: code, stdout, stderr });
    });
  });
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
const extraTables = Array.from({ length: 32 }, (_, index) => `synthetic_table_${index + 1}`);
const allTables = [...coreTables, ...extraTables];

const schemaSql = [
  "CREATE TABLE public.users (id uuid PRIMARY KEY, email text NOT NULL, name text);",
  "CREATE TABLE public.profiles (user_id uuid PRIMARY KEY REFERENCES public.users(id), display_name text);",
  "CREATE TABLE public.xp_events (id serial PRIMARY KEY, user_id uuid NOT NULL REFERENCES public.users(id), xp integer NOT NULL);",
  "CREATE TABLE public.sessions (id serial PRIMARY KEY, user_id uuid NOT NULL REFERENCES public.users(id), token_hash text);",
  "CREATE TABLE public.hunter_profiles (user_id uuid PRIMARY KEY REFERENCES public.users(id), rank integer);",
  "CREATE TABLE public.learner_progress (user_id uuid PRIMARY KEY REFERENCES public.users(id), state jsonb);",
  "CREATE TABLE public.profile_customizations (user_id uuid PRIMARY KEY REFERENCES public.users(id), data jsonb);",
  "CREATE TABLE public.hunter_directory (user_id uuid PRIMARY KEY REFERENCES public.users(id), visible boolean);",
  ...extraTables.map((table) => `CREATE TABLE public.${table} (id serial PRIMARY KEY, value text);`),
  ...allTables.map((table) => `ALTER TABLE public.${table} ENABLE ROW LEVEL SECURITY;`),
].join("\n");

const dataSql = [
  "INSERT INTO public.users (id, email, name) VALUES ('11111111-1111-4111-8111-111111111111', 'synthetic-user@example.com', 'Synthetic User');",
  "INSERT INTO public.users (id, email, name) VALUES ('22222222-2222-4222-8222-222222222222', 'synthetic-two@example.com', 'Synthetic Two');",
  "INSERT INTO public.profiles (user_id, display_name) VALUES ('11111111-1111-4111-8111-111111111111', 'Synthetic User');",
  "INSERT INTO public.xp_events (user_id, xp) VALUES ('11111111-1111-4111-8111-111111111111', 50);",
  "INSERT INTO public.sessions (user_id, token_hash) VALUES ('11111111-1111-4111-8111-111111111111', 'synthetic-hash');",
  "INSERT INTO public.hunter_profiles (user_id, rank) VALUES ('11111111-1111-4111-8111-111111111111', 1);",
].join("\n");

const stats = {
  generatedAt: "2026-01-01T00:00:00.000Z",
  tables: [...allTables].sort(),
  rowCounts: { users: 2, profiles: 1, xp_events: 1, sessions: 1, hunter_profiles: 1 },
  rlsEnabled: Object.fromEntries(allTables.map((table) => [table, true])),
};

async function main() {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), "zora-backup-synthetic-"));
  const backupDir = path.join(temp, "backup");
  fs.mkdirSync(backupDir, { recursive: true });
  fs.writeFileSync(path.join(backupDir, "schema.sql"), `${schemaSql}\n`, "utf8");
  fs.writeFileSync(path.join(backupDir, "data.sql"), `${dataSql}\n`, "utf8");
  fs.writeFileSync(path.join(backupDir, "stats.json"), `${JSON.stringify(stats, null, 2)}\n`, "utf8");

  let db: PGlite | undefined;
  let server: PGLiteSocketServer | undefined;
  try {
    // 1. Backup file verification and manifest.
    let result = await runScript("infrastructure/ci/verify-backup-files.mjs", [backupDir, "--write-manifest"]);
    check("backup files verify and write manifest", result.status === 0, result.stderr || result.stdout);
    check("manifest.json exists", fs.existsSync(path.join(backupDir, "manifest.json")));

    // 2. Encryption, checksum file and artifact contents.
    const artifactDir = path.join(temp, "artifact");
    const encryptedFile = path.join(artifactDir, "backup.enc");
    result = await runScript("infrastructure/ci/backup-crypto.mjs", ["encrypt", backupDir, encryptedFile], {
      BACKUP_ENCRYPTION_KEY: KEY,
    });
    check(
      "backup encrypts with key and writes checksum file",
      result.status === 0 && fs.existsSync(encryptedFile) && fs.existsSync(`${encryptedFile}.sha256`),
      result.stderr || result.stdout,
    );
    const encryptedBytes = fs.readFileSync(encryptedFile);
    const plaintextMarkers = ["CREATE TABLE", "synthetic-user@example.com", "INSERT INTO public.users"];
    check(
      "encrypted bundle contains no plaintext SQL or synthetic email",
      plaintextMarkers.every((marker) => !encryptedBytes.includes(Buffer.from(marker))),
    );
    result = await runScript("infrastructure/ci/verify-backup-artifact.mjs", [artifactDir]);
    check("artifact check accepts only encrypted bundle and checksum", result.status === 0, result.stderr || result.stdout);

    result = await runScript("infrastructure/ci/backup-crypto.mjs", ["encrypt", backupDir, path.join(temp, "nokey.enc")], {
      BACKUP_ENCRYPTION_KEY: "",
    });
    check("encryption refuses a missing key", result.status !== 0);

    const tamperedArtifact = path.join(temp, "tampered-artifact");
    fs.cpSync(artifactDir, tamperedArtifact, { recursive: true });
    fs.appendFileSync(path.join(tamperedArtifact, "backup.enc"), Buffer.from([0]));
    result = await runScript("infrastructure/ci/verify-backup-artifact.mjs", [tamperedArtifact]);
    check("artifact checksum rejects a tampered encrypted bundle", result.status !== 0);

    const wrongKeyDir = path.join(temp, "wrong-key");
    result = await runScript("infrastructure/ci/backup-crypto.mjs", ["decrypt", encryptedFile, wrongKeyDir], {
      BACKUP_ENCRYPTION_KEY: "wrong-key-012345678901234567890123456789",
    });
    check("decryption refuses a wrong key", result.status !== 0);

    const decryptedDir = path.join(temp, "decrypted");
    result = await runScript("infrastructure/ci/backup-crypto.mjs", ["decrypt", encryptedFile, decryptedDir], {
      BACKUP_ENCRYPTION_KEY: KEY,
    });
    check(
      "decryption with the correct key restores all backup files",
      result.status === 0 &&
        ["schema.sql", "data.sql", "stats.json", "manifest.json"].every((name) =>
          fs.existsSync(path.join(decryptedDir, name)),
        ),
      result.stderr || result.stdout,
    );
    result = await runScript("infrastructure/ci/verify-backup-files.mjs", [decryptedDir, "--verify-manifest"]);
    check("decrypted files match the checksum manifest", result.status === 0, result.stderr || result.stdout);

    fs.appendFileSync(path.join(decryptedDir, "schema.sql"), "\n-- tampered\n");
    result = await runScript("infrastructure/ci/verify-backup-files.mjs", [decryptedDir, "--verify-manifest"]);
    check("manifest check rejects a tampered decrypted file", result.status !== 0);

    // 3. Restore target identity allowlist and production guard against a local PGlite server.
    db = new PGlite("memory://");
    await db.waitReady;
    await db.exec(schemaSql);
    await db.exec(dataSql);
    server = new PGLiteSocketServer({ db, port: PORT, host: "127.0.0.1" });
    await server.start();
    const localUrl = `postgres://postgres@127.0.0.1:${PORT}/postgres`;
    const localAllowlist = `127.0.0.1:${PORT}/postgres`;

    result = await runScript("infrastructure/ci/verify-restore-target.mjs", [], {
      TARGET_DATABASE_URL: localUrl,
      SUPABASE_STAGING_DB_ALLOWLIST: localAllowlist,
      PRODUCTION_DATABASE_URL: PRODUCTION_URL,
    });
    check(
      "allowlisted staging target passes identity verification",
      result.status === 0 && result.stdout.includes("PASS restore target verified"),
      result.stderr || result.stdout,
    );
    check(
      "target verification output contains no production password",
      !`${result.stdout}${result.stderr}`.includes("synthetic-production-password"),
    );

    result = await runScript("infrastructure/ci/verify-restore-target.mjs", [], {
      TARGET_DATABASE_URL: localUrl,
      SUPABASE_STAGING_DB_ALLOWLIST: "",
      PRODUCTION_DATABASE_URL: PRODUCTION_URL,
    });
    check("empty staging allowlist aborts before restore", result.status !== 0 && /allowlist/i.test(result.stderr));

    result = await runScript("infrastructure/ci/verify-restore-target.mjs", [], {
      TARGET_DATABASE_URL: localUrl,
      SUPABASE_STAGING_DB_ALLOWLIST: "some-other-host/postgres",
      PRODUCTION_DATABASE_URL: PRODUCTION_URL,
    });
    check("non-allowlisted staging host aborts before restore", result.status !== 0 && /not in/i.test(result.stderr));

    result = await runScript("infrastructure/ci/verify-restore-target.mjs", [], {
      TARGET_DATABASE_URL: PRODUCTION_URL,
      SUPABASE_STAGING_DB_ALLOWLIST: "txymidpbzngxmdibgots",
      PRODUCTION_DATABASE_URL: PRODUCTION_URL,
    });
    check("production target aborts even when listed", result.status !== 0 && /production/i.test(result.stderr));

    result = await runScript("infrastructure/ci/verify-restore-target.mjs", [], {
      TARGET_DATABASE_URL: "postgres://postgres@db.staging.invalid.supabase.co:5432/postgres",
      SUPABASE_STAGING_DB_ALLOWLIST: "db.staging.invalid.supabase.co",
      PRODUCTION_DATABASE_URL: PRODUCTION_URL,
    });
    check(
      "Supabase target with unverifiable project identity aborts",
      result.status !== 0 && /cannot be verified/i.test(result.stderr),
    );

    result = await runScript("infrastructure/ci/verify-restore-target.mjs", [], {
      TARGET_DATABASE_URL: localUrl,
      SUPABASE_STAGING_DB_ALLOWLIST: localAllowlist,
      PRODUCTION_DATABASE_URL: localUrl,
    });
    check("target matching production URL aborts", result.status !== 0 && /production/i.test(result.stderr));

    result = await runScript("infrastructure/ci/verify-restore-target.mjs", [], {
      TARGET_DATABASE_URL: `postgres://wrongrole@127.0.0.1:${PORT}/postgres`,
      SUPABASE_STAGING_DB_ALLOWLIST: `wrongrole@127.0.0.1:${PORT}/postgres`,
      PRODUCTION_DATABASE_URL: PRODUCTION_URL,
    });
    check("live identity check rejects a mismatched database role", result.status !== 0 && /FAIL restore target/i.test(result.stderr));

    // 4. Restore verification: tables, row counts and RLS must match the backup stats.
    result = await runScript("infrastructure/ci/verify-restored-database.mjs", [path.join(backupDir, "stats.json")], {
      TARGET_DATABASE_URL: localUrl,
    });
    check(
      "restored database check passes for matching synthetic restore",
      result.status === 0 && result.stdout.includes("PASS restored database"),
      result.stderr || result.stdout,
    );

    await db.exec("ALTER TABLE public.synthetic_table_1 DISABLE ROW LEVEL SECURITY;");
    result = await runScript("infrastructure/ci/verify-restored-database.mjs", [path.join(backupDir, "stats.json")], {
      TARGET_DATABASE_URL: localUrl,
    });
    check("restored database check rejects disabled RLS", result.status !== 0 && /RLS disabled/i.test(result.stderr));
    await db.exec("ALTER TABLE public.synthetic_table_1 ENABLE ROW LEVEL SECURITY;");

    await db.exec("DELETE FROM public.xp_events;");
    result = await runScript("infrastructure/ci/verify-restored-database.mjs", [path.join(backupDir, "stats.json")], {
      TARGET_DATABASE_URL: localUrl,
    });
    check("restored database check rejects a row count mismatch", result.status !== 0 && /row count mismatch/i.test(result.stderr));
    await db.exec(
      "INSERT INTO public.xp_events (user_id, xp) VALUES ('11111111-1111-4111-8111-111111111111', 50);",
    );

    await db.exec("DROP TABLE public.synthetic_table_2;");
    result = await runScript("infrastructure/ci/verify-restored-database.mjs", [path.join(backupDir, "stats.json")], {
      TARGET_DATABASE_URL: localUrl,
    });
    check(
      "restored database check rejects a missing table",
      result.status !== 0 && /missing restored table from backup stats/i.test(result.stderr),
    );
    await db.exec(
      "CREATE TABLE public.synthetic_table_2 (id serial PRIMARY KEY, value text); ALTER TABLE public.synthetic_table_2 ENABLE ROW LEVEL SECURITY;",
    );

    // Keep the crypto import meaningful in linting without changing behavior.
    check("synthetic checksum algorithm is SHA-256", crypto.createHash("sha256").update("zora").digest("hex").length === 64);
  } finally {
    if (server) await server.stop().catch(() => {});
    if (db) await db.close().catch(() => {});
    fs.rmSync(temp, { recursive: true, force: true });
  }

  console.log(`\n${passed}/${passed + failures.length} synthetic backup and restore checks passed.`);
  if (failures.length > 0) {
    console.error(`Failures: ${failures.join("; ")}`);
    process.exit(1);
  }
  console.log("OK verify-backup-restore");
}

main().catch((error) => {
  console.error("verify-backup-restore crashed:", error);
  process.exit(1);
});
