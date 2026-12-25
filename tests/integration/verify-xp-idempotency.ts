/**
 * Verifies XP reward idempotency and profile totals under concurrent claims:
 * one reward row per quest, duplicate claims do not write, and concurrent
 * different rewards keep the exact total.
 * Run: bun tests/integration/verify-xp-idempotency.ts
 */
import { readdir, readFile, rm } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";

let passed = 0;
const failures: string[] = [];
function check(name: string, ok: boolean, detail?: unknown) {
  if (ok) passed += 1;
  else failures.push(`${name}${detail === undefined ? "" : " -> " + JSON.stringify(detail)}`);
}

const dir = `./.tmp-xp-${Date.now()}`;

async function main() {
  const files = (await readdir("database/migrations")).filter((file) => file.endsWith(".sql")).sort();
  const sql = (await Promise.all(files.map((file) => readFile(`database/migrations/${file}`, "utf8")))).join("\n");
  const seed = new PGlite(dir);
  await seed.exec("CREATE SCHEMA IF NOT EXISTS drizzle");
  await seed.exec(sql);
  const user = await seed.query<{ id: string }>(
    "insert into users (email, name, password_hash) values ($1, $2, $3) returning id",
    ["xp-test@example.org", "XP Tester", "x"],
  );
  const userId = user.rows[0].id;
  await seed.query("insert into profiles (user_id, display_name) values ($1, $2)", [userId, "XP Tester"]);
  await seed.close();

  process.env.DATABASE_URL = `pglite:${dir}`;
  const { claimQuest, claimBoss } = await import("@/backend/rpg/server");
  const dbModule = await import("@/backend/db/index");
  const schema = await import("@/database/schema");
  const { eq, sql: raw } = await import("drizzle-orm");
  const db = dbModule.getDb();
  if (!db) throw new Error("db_not_configured");

  const { QUESTS } = await import("@/packages/curriculum/quests/index");
  const [questA, questB] = QUESTS;
  check("quest catalog has rewards", Boolean(questA && questB), QUESTS.length);

  // 8 concurrent claims of the same quest must pay once.
  const concurrent = await Promise.all(Array.from({ length: 8 }, () => claimQuest(userId, questA.code)));
  const recorded = concurrent.filter((result) => !result.duplicate);
  check("concurrent duplicate claims record one reward", recorded.length === 1, recorded.length);
  check("duplicate claims report duplicate true", concurrent.filter((result) => result.duplicate).length === 7);
  const eventsAfter = await db.select().from(schema.xpEvents).where(eq(schema.xpEvents.userId, userId));
  const profileAfter = await db.select().from(schema.profiles).where(eq(schema.profiles.userId, userId));
  check("one XP row exists after duplicate claims", eventsAfter.length === 1, eventsAfter.length);
  check("profile XP matches reward", profileAfter[0]?.xp === questA.xp, { profile: profileAfter[0]?.xp, expected: questA.xp });

  // Duplicate claim does not update the profile row.
  const stamp = profileAfter[0]?.updatedAt?.getTime?.() ?? 0;
  await new Promise((resolve) => setTimeout(resolve, 15));
  const duplicate = await claimQuest(userId, questA.code);
  const profileDup = await db.select().from(schema.profiles).where(eq(schema.profiles.userId, userId));
  check(
    "duplicate claim skips profile write",
    duplicate.duplicate && profileDup[0]?.xp === questA.xp && (profileDup[0]?.updatedAt?.getTime?.() ?? 0) === stamp,
    { before: stamp, after: profileDup[0]?.updatedAt?.getTime?.() },
  );

  // Two different concurrent rewards must both count and keep the exact total.
  const pair = await Promise.all([claimQuest(userId, questA.code), claimQuest(userId, questB.code)]);
  const total = await db
    .select({ total: raw<number>`coalesce(sum(${schema.xpEvents.xp}), 0)` })
    .from(schema.xpEvents)
    .where(eq(schema.xpEvents.userId, userId));
  const profileFinal = await db.select().from(schema.profiles).where(eq(schema.profiles.userId, userId));
  const expectedTotal = questA.xp + questB.xp;
  check("concurrent claims keep exact event total", Number(total[0]?.total) === expectedTotal, { total: total[0]?.total, expectedTotal });
  check("profile XP matches summed ledger", profileFinal[0]?.xp === expectedTotal, { profile: profileFinal[0]?.xp, expectedTotal });
  check("one duplicate and one new in mixed pair", pair.filter((item) => item.duplicate).length === 1 && pair.filter((item) => !item.duplicate).length === 1, pair.map((item) => item.duplicate));

  // Boss bonus requires the trial quest, then pays once.
  const { CHAPTERS, buildBoss } = await import("@/backend/rpg/index");
  const chapter = CHAPTERS.find((item) => buildBoss(item.id).trialQuest);
  check("chapter with trial quest exists", Boolean(chapter));
  if (chapter) {
    const trial = buildBoss(chapter.id).trialQuest;
    // Use a fresh user so the trial is definitely unclaimed.
    const user2 = await db.insert(schema.users).values({ email: "xp-boss@example.org", name: "Boss Tester", passwordHash: "x" }).returning({ id: schema.users.id });
    const userId2 = user2[0].id;
    await db.insert(schema.profiles).values({ userId: userId2, displayName: "Boss Tester" });
    let blocked = false;
    try {
      await claimBoss(userId2, chapter.id);
    } catch (error) {
      blocked = error instanceof Error && error.message === "trial_not_claimed";
    }
    check("boss bonus blocked before trial quest", blocked);
    if (trial) {
      await claimQuest(userId2, trial.code);
      const boss1 = await claimBoss(userId2, chapter.id);
      const boss2 = await claimBoss(userId2, chapter.id);
      check("boss bonus pays once", !boss1.duplicate && boss2.duplicate && boss2.xp === 0, { boss1, boss2 });
      const profile2 = await db.select().from(schema.profiles).where(eq(schema.profiles.userId, userId2));
      check("boss total equals trial plus bonus", profile2[0]?.xp === boss1.totalXp && boss1.totalXp === trial.xp + boss1.xp, { xp: profile2[0]?.xp, boss1 });
    }
  }

  await dbModule.closeDb();
  await rm(dir, { recursive: true, force: true });
  console.log(`verify-xp-idempotency: ${passed} checks passed, ${failures.length} failed`);
  for (const item of failures) console.error("FAIL " + item);
  if (failures.length > 0) process.exitCode = 1;
  else console.log("OK verify-xp-idempotency");
}

main().catch(async (error) => {
  console.error("verify-xp-idempotency crashed:", error);
  await rm(dir, { recursive: true, force: true }).catch(() => undefined);
  process.exitCode = 1;
});
