/**
 * Seed a disposable local PGlite database for the Roadmap checks.
 * Run: ROADMAP_TEST_DB=<absolute folder> bun tests/integration/roadmap-seed.ts
 */
import { randomBytes, scryptSync } from "node:crypto";
import { rmSync } from "node:fs";
import { readdir, readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { TASKS_PER_TRACK, XP_PER_WIN } from "@/packages/curriculum/v2/engine";

const dir = process.env.ROADMAP_TEST_DB;
if (!dir) throw new Error("Set ROADMAP_TEST_DB to a disposable folder path.");

function hashPassword(password: string): string {
  const salt = randomBytes(16).toString("hex");
  return `scrypt$${salt}$${scryptSync(password, salt, 64).toString("hex")}`;
}

function completionState(taskIds: string[], activeTrack: string | null, lastTask: string | null) {
  const base = new Date("2026-12-29T10:00:00.000Z").getTime();
  const completions: Record<string, { at: string; xp: number; verified: boolean }> = {};
  const ledger: Record<string, { id: string; at: string; taskId: string; kind: "win"; amount: number; note: string }> = {};
  taskIds.forEach((taskId, index) => {
    const at = new Date(base + index * 60_000).toISOString();
    completions[taskId] = { at, xp: 10, verified: true };
    ledger[`win:${taskId}`] = { id: `win:${taskId}`, at, taskId, kind: "win", amount: 10, note: "Task completed" };
  });
  return {
    version: 2,
    goal: "website",
    activeTrack,
    lastTask,
    onboardingDone: true,
    completions,
    ledger,
    hints: {},
    failedChecks: {},
    attempts: {},
    activeTask: lastTask,
    drafts: {},
    finalDungeon: { attempts: [] },
    badges: [],
  };
}

rmSync(dir, { recursive: true, force: true });
const db = new PGlite(dir);
await db.waitReady;
const files = (await readdir("database/migrations")).filter((file) => file.endsWith(".sql")).sort();
for (const file of files) await db.exec(await readFile(`database/migrations/${file}`, "utf8"));

const passwordHash = hashPassword("RoadmapPass12345");
const accounts = [
  { email: "roadmap-new@zora.test", name: "Roadmap New", state: null, xp: 0 },
  {
    email: "roadmap-partial@zora.test",
    name: "Roadmap Partial",
    state: completionState(
      [
        ...Array.from({ length: TASKS_PER_TRACK }, (_, index) => `HTML-${String(index + 1).padStart(3, "0")}`),
        "CSS-001",
        "CSS-002",
        "PY-001",
      ],
      "CSS",
      "CSS-002",
    ),
    xp: (TASKS_PER_TRACK + 3) * XP_PER_WIN,
  },
];
for (const account of accounts) {
  const rows = await db.query<{ id: string }>(
    `insert into users (email, email_verified_at, name, password_hash, role)
     values ($1, now(), $2, $3, 'learner') returning id`,
    [account.email, account.name, passwordHash],
  );
  const userId = rows.rows[0].id;
  await db.query(`insert into profiles (user_id, display_name, xp, level, rank) values ($1, $2, $3, 0, 'E')`, [
    userId,
    account.name,
    account.xp,
  ]);
  if (account.state) {
    await db.query(`insert into learner_progress (user_id, state) values ($1, $2::jsonb)`, [
      userId,
      JSON.stringify(account.state),
    ]);
  }
}
await db.close();
console.log(`Prepared ${dir} with ${files.length} migrations and ${accounts.length} Roadmap test accounts.`);
