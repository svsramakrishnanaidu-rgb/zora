import { desc, eq, sql } from "drizzle-orm";
import { getDb } from "@/backend/db/index";
import { auditLogs, certificates, featureFlags, forumReplies, forumThreads, mpRooms, profiles, userReports, users, xpEvents } from "@/database/schema";
import { requireRole } from "@/backend/auth/session";
import { ADMIN_FLAGS, ROLES, canChangeRole, type Role } from "@/backend/admin/index";
import { zeoStatus } from "@/services/ai/zeo";
import { providerSnapshot } from "@/services/ai/gateway";

function db() {
  const handle = getDb();
  if (!handle) throw new Error("db_not_configured");
  return handle;
}

export async function requireAdmin() {
  return requireRole("admin");
}

export async function adminOverview() {
  const handle = db();
  const started = Date.now();
  await handle.select({ one: sql<number>`1` }).from(users).limit(1);
  const latencyMs = Date.now() - started;

  const [userCount, xpSum, roomCount, threadCount, reportCount, certCount] = await Promise.all([
    handle.select({ n: sql<number>`count(*)` }).from(users),
    handle.select({ n: sql<number>`coalesce(sum(${xpEvents.xp}),0)` }).from(xpEvents),
    handle.select({ n: sql<number>`count(*)` }).from(mpRooms),
    handle.select({ n: sql<number>`count(*)` }).from(forumThreads),
    handle.select({ n: sql<number>`count(*)` }).from(userReports).where(eq(userReports.status, "open")),
    handle.select({ n: sql<number>`count(*)` }).from(certificates),
  ]);

  const flags = await handle.select().from(featureFlags);
  const audit = await handle.select().from(auditLogs).orderBy(desc(auditLogs.createdAt)).limit(20);
  const zeo = zeoStatus();
  const providers = providerSnapshot().map((provider) => ({
    id: provider.id,
    label: provider.label,
    configured: provider.configured,
    model: provider.model,
    health: (() => {
      const row = zeo.providers.find((item) => item.id === provider.id);
      if (!row) return "unknown";
      if (row.health.cooldown) return "cooling down";
      if (row.health.ok === 0 && row.health.fail === 0) return "untested";
      if (row.health.fail > 0 && row.health.ok === 0) return "failing";
      return `ok ${row.health.ok} / fail ${row.health.fail} · ${row.health.latencyMs} ms`;
    })(),
  }));

  return {
    counts: {
      users: Number(userCount[0]?.n ?? 0),
      xp: Number(xpSum[0]?.n ?? 0),
      rooms: Number(roomCount[0]?.n ?? 0),
      threads: Number(threadCount[0]?.n ?? 0),
      openReports: Number(reportCount[0]?.n ?? 0),
      certificates: Number(certCount[0]?.n ?? 0),
    },
    database: { reachable: true, latencyMs },
    flags: (flags.length > 0 ? flags : ADMIN_FLAGS.map((flag) => ({ key: flag.key, enabled: flag.enabled, description: flag.description, updatedAt: new Date() }))).map((flag) => ({
      key: flag.key,
      enabled: flag.enabled,
      description: flag.description,
    })),
    audit: audit.map((row) => ({ id: row.id, action: row.action, actorId: row.actorId, target: row.target, at: row.createdAt })),
    ai: {
      configured: zeo.anyConfigured,
      budget: zeo.budget,
      providers,
      languages: zeo.languages.length,
      localModels: zeo.localModels.length,
    },
  };
}

export async function listUsers() {
  const handle = db();
  return handle
    .select({
      id: users.id,
      email: users.email,
      name: users.name,
      role: users.role,
      createdAt: users.createdAt,
      xp: sql<number>`coalesce((select sum(e.xp) from xp_events e where e.user_id = ${users.id}), 0)`,
      certificates: sql<number>`(select count(*) from certificates c where c.user_id = ${users.id})`,
    })
    .from(users)
    .orderBy(desc(users.createdAt))
    .limit(100);
}

export async function changeRole(actor: { id: string; role: Role }, targetId: string, nextRole: Role) {
  const handle = db();
  const rows = await handle.select({ role: users.role }).from(users).where(eq(users.id, targetId)).limit(1);
  if (!rows[0]) throw new Error("user_not_found");
  const check = canChangeRole({ actorRole: actor.role, actorId: actor.id, targetId, targetRole: rows[0].role, nextRole });
  if (!check.ok) throw new Error(check.reason ?? "not_allowed");
  if (!ROLES.includes(nextRole)) throw new Error("bad_role");
  await handle.update(users).set({ role: nextRole }).where(eq(users.id, targetId));
  await handle.insert(auditLogs).values({ actorId: actor.id, action: "admin.role_change", target: targetId, meta: { from: rows[0].role, to: nextRole } });
  return { updated: true, role: nextRole };
}

export async function moderationQueue() {
  const handle = db();
  const reports = await handle.select().from(userReports).orderBy(desc(userReports.createdAt)).limit(50);
  const threads = await handle.select({ id: forumThreads.id, title: forumThreads.title, createdAt: forumThreads.createdAt }).from(forumThreads).orderBy(desc(forumThreads.createdAt)).limit(10);
  const replies = await handle.select({ id: forumReplies.id, threadId: forumReplies.threadId, body: forumReplies.body, createdAt: forumReplies.createdAt }).from(forumReplies).orderBy(desc(forumReplies.createdAt)).limit(10);
  return { reports, threads, replies };
}

export async function resolveReport(actorId: string, reportId: string, status: "resolved" | "dismissed") {
  const handle = db();
  await handle.update(userReports).set({ status }).where(eq(userReports.id, reportId));
  await handle.insert(auditLogs).values({ actorId, action: `admin.report_${status}`, target: reportId });
  return { updated: true };
}

export async function listFlags() {
  const handle = db();
  const rows = await handle.select().from(featureFlags);
  if (rows.length === 0) return ADMIN_FLAGS.map((flag) => ({ key: flag.key, enabled: flag.enabled, description: flag.description }));
  return rows.map((row) => ({ key: row.key, enabled: row.enabled, description: row.description }));
}

export async function setFlag(actorId: string, key: string, enabled: boolean) {
  const handle = db();
  const known = ADMIN_FLAGS.find((flag) => flag.key === key);
  if (!known) throw new Error("unknown_flag");
  await handle
    .insert(featureFlags)
    .values({ key, enabled, description: known.description, updatedAt: new Date() })
    .onConflictDoUpdate({ target: featureFlags.key, set: { enabled, updatedAt: new Date() } });
  await handle.insert(auditLogs).values({ actorId, action: "admin.flag_change", target: key, meta: { enabled } });
  return { key, enabled };
}

export async function databaseHealth() {
  const handle = db();
  const started = Date.now();
  const tables = await handle.execute(sql`select table_name from information_schema.tables where table_schema = 'public' order by table_name`);
  const tableRows = Array.isArray(tables) ? tables : (tables as unknown as { rows?: { table_name: string }[] })?.rows ?? [];
  const rows = tableRows as { table_name: string }[];
  const profileRows = await handle.select({ n: sql<number>`count(*)` }).from(profiles);
  return {
    reachable: true,
    latencyMs: Date.now() - started,
    tables: rows.map((row) => row.table_name),
    profiles: Number(profileRows[0]?.n ?? 0),
    backup: {
      supported: false,
      note: "Scheduled backup and restore-drill workflows live in .github/workflows/database-backup.yml and database-restore-drill.yml. They run only when the repository secrets and variables are configured.",
    },
  };
}
