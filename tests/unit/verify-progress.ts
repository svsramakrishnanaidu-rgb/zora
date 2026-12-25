/**
 * Verifies account progress persistence, merge and XP mirroring against a
 * throw-away PGlite folder. Run: bun tests/unit/verify-progress.ts
 */
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { eq } from "drizzle-orm";

let passed = 0;
const failures: string[] = [];
function check(name: string, condition: boolean, detail?: unknown) {
  if (condition) passed += 1;
  else failures.push(`${name}${detail === undefined ? "" : " -> " + JSON.stringify(detail)}`);
}

const dir = mkdtempSync(join(tmpdir(), "zora-progress-"));
const AT = "2026-12-17T00:00:00.000Z";

async function main() {
  const setup = new PGlite(dir);
  await setup.waitReady;
  await setup.exec(`
    CREATE TABLE users (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      email text NOT NULL,
      name text NOT NULL,
      avatar_url text,
      role text NOT NULL DEFAULT 'learner',
      email_verified_at timestamptz,
      password_hash text,
      deleted_at timestamptz,
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now()
    );
    CREATE TABLE profiles (
      user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      display_name text NOT NULL,
      path text NOT NULL DEFAULT 'dual',
      xp integer NOT NULL DEFAULT 0,
      level integer NOT NULL DEFAULT 0,
      rank text NOT NULL DEFAULT 'E',
      streak_count integer NOT NULL DEFAULT 0,
      settings jsonb NOT NULL DEFAULT '{}'::jsonb,
      ai_consent boolean NOT NULL DEFAULT false,
      last_active_at timestamptz,
      updated_at timestamptz NOT NULL DEFAULT now()
    );
    CREATE TABLE learner_progress (
      user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      state jsonb NOT NULL DEFAULT '{}'::jsonb,
      updated_at timestamptz NOT NULL DEFAULT now()
    );
  `);
  await setup.close();

  process.env.DATABASE_URL = `pglite:${dir}`;
  const { getDb, closeDb } = await import("@/backend/db/index");
  const { profiles, users } = await import("@/database/schema");
  const { applyCheckOutcome, defaultV2, xpAvailable } = await import("@/packages/curriculum/v2/engine");
  const { loadAccountV2, recordAccountPass, saveAccountV2 } = await import("@/backend/progress/server");

  const db = getDb();
  if (!db) throw new Error("Temp database did not open.");
  const inserted = await db.insert(users).values({ email: "sync@example.org", name: "Sync Tester" }).returning({ id: users.id });
  const userId = inserted[0].id;
  await db.insert(profiles).values({ userId, displayName: "Sync Tester" });

  check("new account has no stored v2 state", (await loadAccountV2(userId)) === null);

  const first = await recordAccountPass(userId, "PY-001", AT);
  check("verified pass saves progress on the account", xpAvailable(first!) === 10 && Boolean(first!.completions["PY-001"]), first);
  check("stored copy survives a fresh load", xpAvailable((await loadAccountV2(userId))!) === 10);

  const profileAfterFirst = await db.select({ xp: profiles.xp, level: profiles.level, rank: profiles.rank }).from(profiles).where(eq(profiles.userId, userId));
  check("profile XP mirrors the v2 ledger", profileAfterFirst[0]?.xp === 10, profileAfterFirst);

  // Device B completed PY-002 while device A only has PY-001.
  const secondDevice = applyCheckOutcome(defaultV2(), "PY-002", "passed", AT).state;
  const merged = await saveAccountV2(userId, secondDevice);
  check("server merge keeps both devices' progress", Boolean(merged.completions["PY-001"]) && Boolean(merged.completions["PY-002"]), Object.keys(merged.completions));
  check("server merge keeps XP once per task", xpAvailable(merged) === 20, xpAvailable(merged));

  const stale = await saveAccountV2(userId, first!);
  check("a stale snapshot never erases newer progress", Boolean(stale.completions["PY-002"]) && xpAvailable(stale) === 20, Object.keys(stale.completions));

  const repeat = await recordAccountPass(userId, "PY-001", "2026-12-17T01:00:00.000Z");
  check("duplicate pass pays no extra XP", xpAvailable(repeat!) === 20 && Object.keys(repeat!.ledger).filter((id) => id === "win:PY-001").length === 1, repeat);

  const failed = applyCheckOutcome(defaultV2(), "PY-002", "failed", AT).state;
  const afterFailure = await saveAccountV2(userId, failed);
  check("failed checks do not erase completed tasks", Boolean(afterFailure.completions["PY-002"]) && xpAvailable(afterFailure) === 20, afterFailure.failedChecks);

  await closeDb();
  console.log(`verify-progress: ${passed} checks passed, ${failures.length} failed`);
  for (const item of failures) console.error("FAIL " + item);
  if (failures.length > 0) process.exitCode = 1;
  else console.log("OK verify-progress");
}

main()
  .catch((error) => {
    console.error("verify-progress crashed:", error);
    process.exitCode = 1;
  })
  .finally(() => {
    try {
      rmSync(dir, { recursive: true, force: true });
    } catch {
      /* temp folder may still be held on Windows; harmless */
    }
  });
