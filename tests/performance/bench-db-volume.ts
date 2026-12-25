/**
 * Measures database work on a realistic synthetic dataset instead of the tiny
 * production tables. Runs in a disposable in-memory PGlite database.
 * Writes docs/database-volume-benchmark.json.
 *
 * Run: bun tests/performance/bench-db-volume.ts
 */
import fs from "node:fs";
import crypto from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";

const USERS = Number(process.env.BENCH_USERS ?? 20000);
const EVENTS_PER_USER = Number(process.env.BENCH_EVENTS_PER_USER ?? 10);

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return Number((sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2).toFixed(3));
}

async function timeQuery(db: PGlite, label: string, sql: string, params: unknown[] = [], runs = 15) {
  const times: number[] = [];
  for (let i = 0; i < runs; i += 1) {
    const start = performance.now();
    await db.query(sql, params);
    times.push(performance.now() - start);
  }
  const sorted = [...times].sort((a, b) => a - b);
  return {
    label,
    runs,
    medianMs: median(times),
    p95Ms: Number(sorted[Math.min(sorted.length - 1, Math.ceil(sorted.length * 0.95) - 1)].toFixed(3)),
    maxMs: Number(sorted[sorted.length - 1].toFixed(3)),
  };
}

async function plan(db: PGlite, sql: string) {
  const result = await db.query<Record<string, string>>(`EXPLAIN ${sql}`);
  return result.rows.map((row) => Object.values(row)[0]).join("\n");
}

async function main() {
  const db = new PGlite();
  await db.waitReady;
  const files = (await readdir("database/migrations")).filter((file) => file.endsWith(".sql")).sort();
  const schemaSql = (await Promise.all(files.map((file) => readFile(`database/migrations/${file}`, "utf8")))).join("\n");
  await db.exec("CREATE SCHEMA IF NOT EXISTS drizzle");
  await db.exec(schemaSql);

  const seedStart = performance.now();
  await db.exec(`
    INSERT INTO users (email, name, password_hash, created_at)
    SELECT 'synthetic' || g || '@example.test', 'Learner ' || g, 'x', now() - (g || ' minutes')::interval
    FROM generate_series(1, ${USERS}) g;

    INSERT INTO profiles (user_id, display_name, xp, level, rank)
    SELECT id, name, ((g * 37) % 5000)::int, ((g * 37) % 5000) / 250, 'E'
    FROM (SELECT id, name, row_number() OVER (ORDER BY created_at) g FROM users) u;

    INSERT INTO xp_events (user_id, event_type, event_source, xp, created_at)
    SELECT u.id, 'quest', 'q' || k, 10 + (k % 5) * 10,
           now() - ((u.g % 365) || ' days')::interval - (k || ' hours')::interval
    FROM (SELECT id, row_number() OVER (ORDER BY created_at) g FROM users) u
    CROSS JOIN generate_series(1, ${EVENTS_PER_USER}) k;

    INSERT INTO sessions (user_id, token_hash, expires_at)
    SELECT id, md5('session-' || id::text), CASE WHEN (row_number() OVER (ORDER BY created_at)) % 5 = 0
      THEN now() - interval '1 day' ELSE now() + interval '30 days' END
    FROM users;

    INSERT INTO hunter_profiles (user_id, public_id, visible, show_presence)
    SELECT id, 'h_' || substr(md5(id::text), 1, 16), true, true FROM users;

    INSERT INTO learner_progress (user_id, state)
    SELECT id, '{"version":2}'::jsonb FROM users
    WHERE (SELECT count(*) FROM learner_progress) < 10000
    LIMIT 10000;
  `);
  // Refresh planner statistics, as autovacuum/autoanalyze does in production.
  await db.exec("ANALYZE");
  const seedMs = Math.round(performance.now() - seedStart);

  const counts = {
    users: Number((await db.query<{ n: string }>("select count(*) n from users")).rows[0].n),
    profiles: Number((await db.query<{ n: string }>("select count(*) n from profiles")).rows[0].n),
    xpEvents: Number((await db.query<{ n: string }>("select count(*) n from xp_events")).rows[0].n),
    sessions: Number((await db.query<{ n: string }>("select count(*) n from sessions")).rows[0].n),
    hunterProfiles: Number((await db.query<{ n: string }>("select count(*) n from hunter_profiles")).rows[0].n),
    learnerProgress: Number((await db.query<{ n: string }>("select count(*) n from learner_progress")).rows[0].n),
  };
  const totalBytes = Number(
    (
      await db.query<{ total: string }>(
        "select coalesce(sum(pg_total_relation_size(c.oid)), 0)::text total from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind = 'r'",
      )
    ).rows[0].total,
  );

  const sampleUser = (await db.query<{ id: string }>("select id from users order by created_at limit 1")).rows[0].id;
  const sessionToken = crypto.createHash("md5").update(`session-${sampleUser}`).digest("hex");

  const globalSql = `select p.user_id, u.name, p.xp, p.level from profiles p inner join users u on u.id = p.user_id order by p.xp desc limit 20`;
  const weeklySql = `select e.user_id, u.name, sum(e.xp) xp, p.level from xp_events e inner join users u on u.id = e.user_id left join profiles p on p.user_id = e.user_id where e.created_at >= now() - interval '7 days' group by e.user_id, u.name, p.level order by sum(e.xp) desc limit 20`;
  const sessionSql = `select s.id, s.user_id from sessions s inner join users u on u.id = s.user_id where s.token_hash = $1 and s.revoked_at is null and s.expires_at > now() limit 1`;
  const xpSumSql = `select coalesce(sum(xp), 0) total from xp_events where user_id = $1`;
  const expirySweepSql = `select count(*) from sessions where expires_at < now()`;

  const withIndexes = {
    globalLeaderboard: await timeQuery(db, "global leaderboard (profiles_xp_idx)", globalSql),
    weeklyLeaderboard: await timeQuery(db, "weekly leaderboard (xp_events_created_user_idx)", weeklySql),
    sessionLookup: await timeQuery(db, "session lookup by token hash", sessionSql, [sessionToken], 50),
    userXpSum: await timeQuery(db, "learner XP sum", xpSumSql, [sampleUser], 50),
    sessionExpirySweep: await timeQuery(db, "session expiry sweep", expirySweepSql),
  };
  const globalPlanWith = await plan(db, globalSql);
  const weeklyPlanWith = await plan(db, weeklySql);
  const sessionPlanWith = await plan(db, sessionSql.replace("$1", `'${sessionToken}'`));

  // Remove the migration indexes to compare the same queries without them.
  await db.exec(`DROP INDEX IF EXISTS profiles_xp_idx; DROP INDEX IF EXISTS xp_events_created_user_idx;`);
  const withoutIndexes = {
    globalLeaderboard: await timeQuery(db, "global leaderboard (no profiles_xp_idx)", globalSql),
    weeklyLeaderboard: await timeQuery(db, "weekly leaderboard (no xp_events_created_user_idx)", weeklySql),
  };
  const globalPlanWithout = await plan(db, globalSql);
  await db.exec(readFileIndexDdl());
  const restoredPlan = await plan(db, globalSql);

  // Cache effect: 1000 public leaderboard reads with the shared cache.
  let loaderCalls = 0;
  delete process.env.UPSTASH_REDIS_REST_URL;
  delete process.env.UPSTASH_REDIS_REST_TOKEN;
  const { cachedJson, resetSharedCacheForTests, sharedCacheStats } = await import("@/backend/platform/cache");
  resetSharedCacheForTests();
  const cacheStart = performance.now();
  for (let i = 0; i < 1000; i += 1) {
    await cachedJson("leaderboard:global", 20, async () => {
      loaderCalls += 1;
      const rows = await db.query(globalSql);
      return { rows: rows.rows };
    });
  }
  const cacheMs = Number((performance.now() - cacheStart).toFixed(2));

  const workloadReduction = {
    requests: 1000,
    databaseQueries: loaderCalls,
    cachedResponses: 1000 - loaderCalls,
    reductionPercent: Number((((1000 - loaderCalls) / 1000) * 100).toFixed(2)),
    totalMs: cacheMs,
    cacheStats: sharedCacheStats(),
  };

  const severity = (before: number, after: number) => (after > 0 ? Number((before / after).toFixed(2)) : null);
  const report = {
    generatedAt: new Date().toISOString(),
    engine: "PGlite (PostgreSQL WASM) in-process",
    note: "Synthetic local dataset. Timings include in-process WASM overhead and are not production latency figures.",
    dataset: { users: counts.users, profiles: counts.profiles, xpEvents: counts.xpEvents, sessions: counts.sessions, hunterProfiles: counts.hunterProfiles, learnerProgress: counts.learnerProgress, totalTableBytes: totalBytes, totalTableKb: Math.round(totalBytes / 1024), seedMs },
    withIndexes,
    withoutIndexes,
    comparison: {
      globalLeaderboardSpeedup: severity(withoutIndexes.globalLeaderboard.medianMs, withIndexes.globalLeaderboard.medianMs),
      weeklyLeaderboardSpeedup: severity(withoutIndexes.weeklyLeaderboard.medianMs, withIndexes.weeklyLeaderboard.medianMs),
    },
    plans: {
      globalWithIndex: globalPlanWith,
      globalWithoutIndex: globalPlanWithout,
      globalAfterRestore: restoredPlan,
      weeklyWithIndex: weeklyPlanWith,
      sessionLookup: sessionPlanWith,
    },
    cacheWorkloadReduction: workloadReduction,
  };

  fs.mkdirSync("docs", { recursive: true });
  fs.writeFileSync("docs/database-volume-benchmark.json", JSON.stringify(report, null, 2));
  console.log(JSON.stringify({ dataset: report.dataset, withIndexes, withoutIndexes, comparison: report.comparison, cache: workloadReduction }, null, 2));
  await db.close();
}

function readFileIndexDdl(): string {
  return `CREATE INDEX IF NOT EXISTS "profiles_xp_idx" ON "profiles" USING btree ("xp");
CREATE INDEX IF NOT EXISTS "xp_events_created_user_idx" ON "xp_events" USING btree ("created_at","user_id");`;
}

main().catch((error) => {
  console.error("bench-db-volume crashed:", error);
  process.exitCode = 1;
});
