/** Isolated regression test. Run with bun scripts/verify-world-hunters-paging.ts.
 * Add --benchmark to measure warm directory reads using only in-memory fixtures.
 */
import assert from "node:assert/strict";
import { sql } from "drizzle-orm";
import { closeDb, databasePoolConfig, getDb } from "@/backend/db/index";
import { getWorldHunterCard, getWorldHunterCards, listWorldHunters, type WorldHuntersQuery } from "@/backend/world-hunters/server";
import { getWorldHuntersHub } from "@/backend/world-hunters/hub";

const key = (n: number) => "h_" + String(n).padStart(16, "0");
const query: WorldHuntersQuery = {
  search: "", status: "all", rank: "all", levelMin: null, levelMax: null, language: "all", stack: "all",
  sort: "online", page: 1, selfPublicId: key(1),
  statuses: { [key(24)]: { status: "online" }, [key(23)]: { status: "idle" }, [key(22)]: { status: "online" } },
};

async function run() {
  process.env.DATABASE_URL = "pglite:memory://";
  delete process.env.SUPABASE_URL;
  delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  const pool = databasePoolConfig("postgresql://example.pooler.supabase.com:6543/postgres?pgbouncer=true&connection_limit=1&sslmode=require");
  assert.equal(new URL(pool.connectionString).search, "?sslmode=require");
  assert.equal("max_pipeline" in pool.options && pool.options.max_pipeline, 1);
  assert.equal("query_timeout" in pool.options && pool.options.query_timeout, 5);
  assert.equal("max_pipeline" in databasePoolConfig("postgresql://example.test:5432/postgres").options, false);

  const db = getDb();
  assert.ok(db);
  const statements = [
    "create table users (id uuid primary key, email text, name text, deleted_at timestamptz)",
    "create table hunter_profiles (user_id uuid primary key, public_id text unique, visible boolean, show_presence boolean)",
    "create table profiles (user_id uuid primary key, display_name text, streak_count int, last_active_at timestamptz, settings jsonb, level int)",
    "create table learner_progress (user_id uuid primary key, state jsonb)",
    "create table profile_customizations (user_id uuid primary key, config jsonb, updated_at timestamptz)",
    "create table profile_media (user_id uuid, kind text, primary key (user_id, kind))",
    "create table user_moderation_status (user_id uuid primary key, status text not null default 'active')",
  ];
  for (const statement of statements) await db.execute(sql.raw(statement));
  assert.equal((await listWorldHunters(query)).stats.total, 0);
  const seed = async (to: number, from = 1) => {
    await db.execute(sql`insert into users
      select md5(n::text)::uuid, case when n=28 then 'guest@example.test' else n || '@example.test' end,
      case when n=27 then ' Fake User ' else 'Name ' || lpad(n::text, 6, '0') end,
      case when n=26 then now() end from generate_series(${from}::int, ${to}::int) n`);
    await db.execute(sql`insert into hunter_profiles select md5(n::text)::uuid, 'h_' || lpad(n::text,16,'0'),
      n <> 25, n <> 22 from generate_series(${from}::int, ${to}::int) n`);
    await db.execute(sql`insert into profiles select id, name, 2, null,
      case when email='22@example.test' then '{"worldHunters":{"showTechnology":false,"showProgress":false}}'::jsonb else '{}'::jsonb end,
      0 from users on conflict do nothing`);
    await db.execute(sql`insert into learner_progress select id,
      jsonb_build_object('version',2,'activeTrack','TS','completions','{"TS-001":{"xp":10}}'::jsonb,
        'drafts',jsonb_build_object('TS-001', repeat('x', 4000))) from users on conflict do nothing`);
  };
  await seed(28);
  await db.execute(sql`insert into profile_customizations select id, '{"avatarSource":"custom","avatarVersion":"2"}', now()
    from users where email='24@example.test'`);
  await db.execute(sql`insert into profile_media select user_id, 'avatar' from profile_customizations`);
  const first = await listWorldHunters(query);
  assert.deepEqual(first.stats, { total: 24, online: 1, idle: 1, offline: 22 });
  assert.equal(first.rows.length, 20);
  assert.deepEqual(first.rows.slice(0, 2).map(row => row.hunterKey), [key(24), key(23)]);
  assert.equal(first.rows[2].isSelf, true);
  assert.match(first.rows[0].avatarSrc, /world-hunters\/avatar/);
  assert.equal(first.rows[0].stack[0].completed, 1);
  assert.equal(first.rows[0].level, 1);
  assert.equal(JSON.stringify(first.rows).includes("@example.test"), false);
  const last = await listWorldHunters({ ...query, page: 999 });
  assert.equal(last.page, 2);
  assert.equal(last.rows.length, 4);
  assert.equal(new Set([...first.rows, ...last.rows].map(row => row.hunterKey)).size, 24);
  for (const status of ["online","idle","offline"] as const) {
    const result = await listWorldHunters({ ...query, status });
    assert.deepEqual(result.stats, first.stats);
    assert.equal(result.filteredTotal, first.stats[status]);
    assert.ok(result.rows.every(row => row.status === status));
  }
  const empty = await listWorldHunters({ ...query, status: "online", statuses: {} });
  assert.equal(empty.stats.total, 24);
  assert.equal(empty.rows.length, 0);
  const batch = await getWorldHunterCards([key(24), key(24), key(25), "bad-id", key(23)], query.statuses, null);
  assert.deepEqual(batch.map(row => row.hunterKey).sort(), [key(23), key(24)]);
  const hidden = await getWorldHunterCard(key(22), query.statuses, null);
  assert.ok(hidden?.presenceHidden);
  assert.equal(hidden.activeTrack, null);
  assert.deepEqual(hidden.stack, []);
  assert.equal(hidden.completedLearn, null);
  for (const n of [25, 26, 27, 28]) assert.equal(await getWorldHunterCard(key(n), query.statuses, null), null);
  assert.equal((await listWorldHunters({ ...query, language: "TS" })).filteredTotal, 23);
  assert.equal((await listWorldHunters({ ...query, search: "000024" })).filteredTotal, 1);

  const hub = getWorldHuntersHub();
  const tab = () => hub.registerConnection("test", key(24), true, "session", () => {});
  const a = await tab();
  const b = await tab();
  await a.cleanup();
  assert.equal(hub.getPresenceSnapshot()[key(24)]?.status, "online");
  await b.cleanup();
  assert.equal(hub.getPresenceSnapshot()[key(24)], undefined);
  assert.equal((await getWorldHunterCard(key(24), hub.getPresenceSnapshot(), null))?.status, "offline");
  console.log("World Hunters paging, visibility, stack, avatar and two-tab presence passed.");
  if (process.argv.includes("--benchmark")) {
    let lastId = 28;
    for (const size of [100, 1000, 10000]) {
      // Four fixtures are excluded by visibility and eligibility rules.
      await seed(size + 4, lastId + 1);
      lastId = size + 4;
      await db.execute(sql.raw("analyze"));
      const samples: number[] = [];
      for (let i = 0; i <= 100; i++) {
        const start = performance.now();
        const result = await listWorldHunters(query);
        const ms = performance.now() - start;
        assert.equal(result.stats.total, size);
        assert.equal(result.rows.length, 20);
        if (i > 0) samples.push(ms);
      }
      samples.sort((a, b) => a - b);
      console.log({ size, samples: samples.length, p50Ms: samples[49], p95Ms: samples[94], p99Ms: samples[98] });
    }
  }
}

run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
}).finally(closeDb);
