import { and, eq, isNull, sql } from "drizzle-orm";
import { getDb } from "@/backend/db/index";
import { certificates, profiles, publicProfiles, users, workInterviews, xpEvents } from "@/database/schema";
import { CERTIFICATE_RULES, type Evidence } from "@/backend/company/index";

function db() {
  const handle = getDb();
  if (!handle) throw new Error("db_not_configured");
  return handle;
}

/** Server-verifiable evidence only. Reviews and local notes are not counted here. */
export async function serverEvidence(userId: string): Promise<Evidence> {
  const handle = db();
  const xpRows = await handle.select({ total: sql<number>`coalesce(sum(${xpEvents.xp}), 0)` }).from(xpEvents).where(eq(xpEvents.userId, userId));
  const winsRows = await handle
    .select({ count: sql<number>`count(*)` })
    .from(xpEvents)
    .where(and(eq(xpEvents.userId, userId), eq(xpEvents.eventType, "rpg_quest")));
  const interviewRows = await handle.select({ count: sql<number>`count(*)` }).from(workInterviews).where(eq(workInterviews.userId, userId));
  return {
    xp: Number(xpRows[0]?.total ?? 0),
    wins: Number(winsRows[0]?.count ?? 0),
    interviews: Number(interviewRows[0]?.count ?? 0),
    reviewsPassed: 0,
    lessons: 0,
  };
}

export async function careerSummary(userId: string) {
  const handle = db();
  const evidence = await serverEvidence(userId);
  const interviewRows = await handle
    .select({ id: workInterviews.id, track: workInterviews.track, score: workInterviews.score, total: workInterviews.total, createdAt: workInterviews.createdAt })
    .from(workInterviews)
    .where(eq(workInterviews.userId, userId))
    .orderBy(workInterviews.createdAt);
  const certRows = await handle
    .select({ id: certificates.id, ruleId: certificates.ruleId, title: certificates.title, subject: certificates.subject, code: certificates.code, issuedAt: certificates.issuedAt, revokedAt: certificates.revokedAt })
    .from(certificates)
    .where(eq(certificates.userId, userId));
  const profileRows = await handle.select({ slug: publicProfiles.slug, published: publicProfiles.published }).from(publicProfiles).where(eq(publicProfiles.userId, userId)).limit(1);
  return {
    evidence,
    interviews: interviewRows,
    certificates: certRows.filter((row) => !row.revokedAt),
    eligible: CERTIFICATE_RULES.filter((rule) => rule.requirement(evidence)).map((rule) => rule.id),
    published: Boolean(profileRows[0]?.published),
    slug: profileRows[0]?.slug ?? null,
  };
}

function makeCode(random = Math.random): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  return Array.from({ length: 10 }, () => alphabet[Math.floor(random() * alphabet.length)]).join("");
}

export async function issueCertificate(userId: string, ruleId: string) {
  const handle = db();
  const rule = CERTIFICATE_RULES.find((item) => item.id === ruleId);
  if (!rule) throw new Error("unknown_rule");
  const evidence = await serverEvidence(userId);
  if (!rule.requirement(evidence)) throw new Error("not_eligible");

  const existing = await handle.select().from(certificates).where(and(eq(certificates.userId, userId), eq(certificates.ruleId, ruleId))).limit(1);
  if (existing[0]) return { certificate: existing[0], duplicate: true };

  let code = makeCode();
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const clash = await handle.select({ id: certificates.id }).from(certificates).where(eq(certificates.code, code)).limit(1);
    if (clash.length === 0) break;
    code = makeCode();
  }
  const rows = await handle
    .insert(certificates)
    .values({
      userId,
      ruleId,
      title: rule.title,
      subject: rule.subject,
      code,
      evidence: { ...evidence, rule: rule.requirementText },
    })
    .returning();
  return { certificate: rows[0], duplicate: false };
}

export async function verifyCertificate(code: string) {
  const handle = db();
  const clean = code.toUpperCase().replace(/[^A-Z2-9]/g, "").slice(0, 10);
  const rows = await handle
    .select({
      code: certificates.code,
      title: certificates.title,
      subject: certificates.subject,
      issuedAt: certificates.issuedAt,
      revokedAt: certificates.revokedAt,
      evidence: certificates.evidence,
      name: users.name,
    })
    .from(certificates)
    .innerJoin(users, eq(users.id, certificates.userId))
    .where(and(eq(certificates.code, clean), isNull(certificates.revokedAt)))
    .limit(1);
  return rows[0] ?? null;
}

export async function saveInterview(userId: string, input: { track: string; score: number; total: number; detail: unknown }) {
  const handle = db();
  const track = String(input.track ?? "").slice(0, 30);
  if (!track) throw new Error("bad_track");
  const total = Math.max(1, Math.min(50, Number(input.total) || 1));
  const score = Math.max(0, Math.min(total, Number(input.score) || 0));
  const detail = typeof input.detail === "object" && input.detail !== null ? input.detail : {};
  const rows = await handle.insert(workInterviews).values({ userId, track, score, total, detail }).returning();
  return rows[0];
}

export async function setPublicProfile(userId: string, input: { published: boolean; content: unknown }) {
  const handle = db();
  const certs = await handle.select({ count: sql<number>`count(*)` }).from(certificates).where(and(eq(certificates.userId, userId), isNull(certificates.revokedAt)));
  if (input.published && Number(certs[0]?.count ?? 0) === 0) throw new Error("needs_certificate");
  const userRows = await handle.select({ name: users.name }).from(users).where(eq(users.id, userId)).limit(1);
  const base = (userRows[0]?.name ?? "developer").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 24) || "developer";
  const slug = `${base}-${userId.slice(0, 6)}`;
  const content = typeof input.content === "object" && input.content !== null ? input.content : {};
  const rows = await handle
    .insert(publicProfiles)
    .values({ userId, slug, published: input.published, content, updatedAt: new Date() })
    .onConflictDoUpdate({ target: publicProfiles.userId, set: { published: input.published, content, updatedAt: new Date(), slug } })
    .returning();
  await handle.update(profiles).set({ updatedAt: new Date() }).where(eq(profiles.userId, userId));
  return rows[0];
}

export async function publicProfileBySlug(slug: string) {
  const handle = db();
  const rows = await handle
    .select({ slug: publicProfiles.slug, name: users.name, content: publicProfiles.content, updatedAt: publicProfiles.updatedAt })
    .from(publicProfiles)
    .innerJoin(users, eq(users.id, publicProfiles.userId))
    .where(and(eq(publicProfiles.slug, slug), eq(publicProfiles.published, true)))
    .limit(1);
  return rows[0] ?? null;
}
