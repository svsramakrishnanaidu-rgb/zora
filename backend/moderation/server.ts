import { randomUUID } from "node:crypto";
import { and, desc, eq, gte, gt, sql } from "drizzle-orm";
import { getDb } from "@/backend/db/index";
import {
  accountSuspensions,
  antiCheatEvents,
  hunterProfiles,
  moderationAuditLogs,
  profiles,
  publicProfiles,
  suspensionAppeals,
  userModerationStatus,
  userReports,
  users,
  userWarnings,
} from "@/database/schema";
import {
  APPEAL_STATUSES,
  REPORT_CATEGORIES,
  SIGNAL_RULES,
  escalationFor,
  reportAbuseDecision,
  validateAppealInput,
  validateReportInput,
  type AppealStatus,
  type ReportCategory,
  type SignalKind,
  type WarningSeverity,
} from "@/backend/moderation/rules";

export class ModerationError extends Error {
  code: string;
  status: number;

  constructor(code: string, message: string, status = 400) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

type Handle = NonNullable<ReturnType<typeof getDb>>;

function db(): Handle {
  const handle = getDb();
  if (!handle) throw new ModerationError("db_not_configured", "Moderation needs a database.", 503);
  return handle;
}

function rowsOf<T>(result: unknown): T[] {
  if (!result) return [];
  if (Array.isArray(result)) return result as T[];
  const rows = (result as { rows?: unknown[] }).rows;
  return Array.isArray(rows) ? (rows as T[]) : [];
}

function firstJson<T>(result: unknown): T {
  const row = rowsOf<Record<string, unknown>>(result)[0];
  if (!row) throw new ModerationError("moderation_failed", "The moderation action did not return a result.", 500);
  const value = row.result ?? row["zora_result"] ?? Object.values(row)[0];
  return (typeof value === "string" ? JSON.parse(value) : value) as T;
}

function errorCode(error: unknown): string {
  const text = error instanceof Error ? error.message : String(error);
  const known = [
    "admin_required",
    "reason_required",
    "user_not_found",
    "warning_not_found",
    "appeal_not_found",
    "appeal_closed",
    "bad_decision",
    "account_suspended",
    "progress_change_not_allowed",
    "role_change_not_allowed",
    "bad_warning_request",
  ];
  for (const code of known) if (text.includes(code)) return code;
  if (/duplicate key|23505/i.test(text)) return "duplicate";
  return "";
}

async function callFunction<T>(handle: Handle, query: ReturnType<typeof sql>): Promise<T> {
  try {
    const result = await handle.execute(query);
    return firstJson<T>(result);
  } catch (error) {
    const code = errorCode(error);
    if (code === "admin_required") throw new ModerationError("admin_required", "This action needs an administrator.", 403);
    if (code === "reason_required") throw new ModerationError("reason_required", "Enter a reason of at least 3 characters.", 400);
    if (code === "user_not_found") throw new ModerationError("user_not_found", "No account has that id.", 404);
    if (code === "warning_not_found") throw new ModerationError("warning_not_found", "No warning has that id.", 404);
    if (code === "appeal_not_found") throw new ModerationError("appeal_not_found", "No appeal has that id.", 404);
    if (code === "appeal_closed") throw new ModerationError("appeal_closed", "This appeal already has a final decision.", 409);
    if (code === "bad_decision") throw new ModerationError("bad_decision", "Choose under_review, approved or rejected.", 400);
    if (code === "account_suspended") throw new ModerationError("account_suspended", "This account is suspended.", 403);
    throw error;
  }
}

/* ------------------------------------------------------------------ */
/* Standing (user-facing, no internal risk score)                      */
/* ------------------------------------------------------------------ */

export type UserWarningView = {
  id: string;
  strikeNumber: number;
  severity: string;
  reason: string;
  evidenceSummary: string[];
  status: string;
  createdAt: string;
  revokedAt: string | null;
  acknowledgedAt: string | null;
};

function evidenceSummary(evidence: unknown): string[] {
  if (!evidence || typeof evidence !== "object") return [];
  const record = evidence as { kinds?: unknown; kind?: unknown; signals?: unknown; note?: unknown };
  const kinds = Array.isArray(record.kinds) ? record.kinds : typeof record.kind === "string" ? [record.kind] : [];
  const summary = kinds
    .filter((kind): kind is string => typeof kind === "string")
    .map((kind) => SIGNAL_RULES[kind as SignalKind]?.label ?? kind)
    .slice(0, 6);
  const note = typeof record.note === "string" ? record.note.trim() : "";
  if (note) summary.unshift(`Admin note: ${note.slice(0, 200)}`);
  return summary.slice(0, 7);
}

export async function getUserStanding(userId: string) {
  const handle = getDb();
  if (!handle) return null;
  const [modRows, warningRows, suspensionRows, appealRows] = await Promise.all([
    handle.select().from(userModerationStatus).where(eq(userModerationStatus.userId, userId)).limit(1),
    handle.select().from(userWarnings).where(eq(userWarnings.userId, userId)).orderBy(desc(userWarnings.createdAt)).limit(30),
    handle.select().from(accountSuspensions).where(eq(accountSuspensions.userId, userId)).orderBy(desc(accountSuspensions.startsAt)).limit(5),
    handle.select().from(suspensionAppeals).where(eq(suspensionAppeals.userId, userId)).orderBy(desc(suspensionAppeals.createdAt)).limit(10),
  ]);
  const mod = modRows[0];
  const activeSuspension = suspensionRows.find((row) => row.status === "active") ?? null;
  const latestAppeal = appealRows[0] ?? null;
  return {
    status: mod?.status ?? (activeSuspension ? "suspended" : "active"),
    warningCount: mod?.warningCount ?? warningRows.filter((row) => row.status === "active").length,
    warnings: warningRows.map<UserWarningView>((row) => ({
      id: row.id,
      strikeNumber: row.strikeNumber,
      severity: row.severity,
      reason: row.reason,
      evidenceSummary: evidenceSummary(row.evidence),
      status: row.status,
      createdAt: row.createdAt.toISOString(),
      revokedAt: row.revokedAt ? row.revokedAt.toISOString() : null,
      acknowledgedAt: row.acknowledgedAt ? row.acknowledgedAt.toISOString() : null,
    })),
    suspension: activeSuspension
      ? {
          id: activeSuspension.id,
          reason: activeSuspension.reason,
          category: activeSuspension.category,
          startsAt: activeSuspension.startsAt.toISOString(),
          status: activeSuspension.status,
        }
      : null,
    appeal: latestAppeal
      ? {
          id: latestAppeal.id,
          status: latestAppeal.status,
          explanation: latestAppeal.explanation,
          createdAt: latestAppeal.createdAt.toISOString(),
          reviewedAt: latestAppeal.reviewedAt ? latestAppeal.reviewedAt.toISOString() : null,
          decisionNote: latestAppeal.decisionNote,
        }
      : null,
    appealHistory: appealRows.map((row) => ({
      id: row.id,
      status: row.status,
      createdAt: row.createdAt.toISOString(),
      reviewedAt: row.reviewedAt ? row.reviewedAt.toISOString() : null,
      decisionNote: row.decisionNote,
    })),
    reportCategories: REPORT_CATEGORIES,
  };
}

/**
 * Marks one active warning as seen by its owner. This only sets the user-facing
 * banner flag: it does not revoke the warning, change the strike count, change
 * account status, or lift a suspension.
 */
export async function acknowledgeWarning(userId: string, warningId: string) {
  const handle = db();
  const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (!uuidPattern.test(warningId)) {
    throw new ModerationError("bad_warning", "Choose a warning to acknowledge.", 400);
  }
  const updated = await handle
    .update(userWarnings)
    .set({ acknowledgedAt: sql`coalesce(${userWarnings.acknowledgedAt}, now())` })
    .where(and(eq(userWarnings.id, warningId), eq(userWarnings.userId, userId), eq(userWarnings.status, "active")))
    .returning({ id: userWarnings.id, acknowledgedAt: userWarnings.acknowledgedAt });
  const row = updated[0];
  if (!row) throw new ModerationError("warning_not_found", "No active warning has that id.", 404);
  return { id: row.id, acknowledgedAt: row.acknowledgedAt ? row.acknowledgedAt.toISOString() : null };
}

/* ------------------------------------------------------------------ */
/* Anti-cheat signal recording and automatic escalation                */
/* ------------------------------------------------------------------ */

export type SignalOutcome = {
  recorded: boolean;
  duplicate?: boolean;
  riskScore?: number;
  warned?: boolean;
  duplicateWarning?: boolean;
  strike?: number;
  suspended?: boolean;
  warningId?: string;
};

export async function issueWarning(input: {
  userId: string;
  incidentKey: string;
  reason: string;
  severity?: WarningSeverity;
  evidence?: Record<string, unknown>;
  actorId?: string | null;
  suspend?: boolean;
}) {
  const handle = db();
  const result = await callFunction<{
    duplicate: boolean;
    warningId: string;
    strike: number;
    severity: string;
    status: string;
    warningCount: number;
    suspended: boolean;
    suspensionId?: string | null;
  }>(
    handle,
    sql`select public.zora_issue_warning(
      ${input.userId}::uuid,
      ${input.incidentKey}::text,
      ${input.reason}::text,
      ${input.severity ?? "warning"}::text,
      ${JSON.stringify(input.evidence ?? {})}::jsonb,
      ${input.actorId ?? null}::uuid,
      ${Boolean(input.suspend)}::boolean
    ) as result`,
  );
  return result;
}

export async function recordSignal(input: {
  userId: string;
  kind: SignalKind;
  signals?: Record<string, unknown>;
  path?: string | null;
  ipHash?: string | null;
  dedupeKey?: string | null;
}): Promise<SignalOutcome> {
  const handle = getDb();
  if (!handle || !input.userId) return { recorded: false };
  try {
    const rule = SIGNAL_RULES[input.kind];
    const base = {
      userId: input.userId,
      kind: input.kind,
      severity: rule.severity,
      weight: rule.weight,
      signals: { ...(input.signals ?? {}), source: "server" },
      path: input.path ? input.path.slice(0, 160) : null,
      ipHash: input.ipHash ? input.ipHash.slice(0, 64) : null,
      dedupeKey: input.dedupeKey ? input.dedupeKey.slice(0, 160) : null,
    };
    let eventId: string | undefined;
    if (base.dedupeKey) {
      const inserted = await handle.insert(antiCheatEvents).values(base).onConflictDoNothing().returning({ id: antiCheatEvents.id });
      if (inserted.length === 0) return { recorded: false, duplicate: true };
      eventId = inserted[0].id;
    } else {
      const inserted = await handle.insert(antiCheatEvents).values(base).returning({ id: antiCheatEvents.id });
      eventId = inserted[0]?.id;
    }

    const [mod] = await handle
      .insert(userModerationStatus)
      .values({ userId: input.userId, riskScore: rule.weight, lastSignal: input.kind })
      .onConflictDoUpdate({
        target: userModerationStatus.userId,
        set: {
          riskScore: sql`${userModerationStatus.riskScore} + ${rule.weight}`,
          lastSignal: input.kind,
          updatedAt: new Date(),
        },
      })
      .returning({ riskScore: userModerationStatus.riskScore, status: userModerationStatus.status });

    const outcome: SignalOutcome = { recorded: true, riskScore: mod?.riskScore ?? rule.weight };
    if (mod?.status === "suspended") return outcome;

    const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const recent = await handle
      .selectDistinct({ kind: antiCheatEvents.kind })
      .from(antiCheatEvents)
      .where(and(eq(antiCheatEvents.userId, input.userId), gt(antiCheatEvents.weight, 0), gte(antiCheatEvents.createdAt, since)));
    const decision = escalationFor({
      kind: input.kind,
      riskScore: outcome.riskScore ?? 0,
      recentKinds: recent.map((row) => row.kind),
    });
    if (!decision.warn) return outcome;

    const signalKinds = [...new Set([...recent.map((row) => row.kind), input.kind])].sort();
    // One automatic warning per 100-point risk band. This blocks repeat
    // warnings when later signals arrive in the same band, even if the set of
    // recent signal kinds grows. Strong attacks use their own event id.
    const incidentKey = decision.strong
      ? `auto:${input.kind}:${eventId ?? randomUUID()}`
      : `auto:risk:${Math.floor((outcome.riskScore ?? 0) / 100)}`;
    const warning = await issueWarning({
      userId: input.userId,
      incidentKey,
      reason: decision.reason,
      severity: rule.immediateSuspend ? "critical" : "warning",
      evidence: {
        kind: input.kind,
        kinds: signalKinds,
        riskScore: outcome.riskScore,
        path: base.path,
        dedupeKey: base.dedupeKey,
        detectedAt: new Date().toISOString(),
      },
      suspend: decision.suspend,
    });
    return {
      ...outcome,
      warned: !warning.duplicate,
      duplicateWarning: warning.duplicate,
      strike: warning.strike,
      suspended: warning.suspended,
      warningId: warning.warningId,
    };
  } catch {
    // Monitoring must never break legitimate learning traffic.
    return { recorded: false };
  }
}

/** Server-recorded completion timeline used for timing and progression checks. */
export async function noteVerifiedPass(input: { userId: string; taskId: string; ms: number; path?: string }) {
  const handle = getDb();
  if (!handle) return null;
  try {
    await handle.insert(antiCheatEvents).values({
      userId: input.userId,
      kind: "pass",
      severity: "low",
      weight: 0,
      signals: { taskId: input.taskId.slice(0, 40), ms: Math.max(0, Math.round(input.ms)) },
      path: input.path ?? null,
    });
    const since = new Date(Date.now() - 2 * 60 * 60 * 1000);
    const rows = await handle
      .select({ createdAt: antiCheatEvents.createdAt })
      .from(antiCheatEvents)
      .where(and(eq(antiCheatEvents.userId, input.userId), eq(antiCheatEvents.kind, "pass"), gte(antiCheatEvents.createdAt, since)))
      .orderBy(desc(antiCheatEvents.createdAt))
      .limit(300);
    const oneHour = await handle
      .select({ n: sql<number>`count(*)` })
      .from(antiCheatEvents)
      .where(and(eq(antiCheatEvents.userId, input.userId), eq(antiCheatEvents.kind, "pass")));
    return {
      timestamps: rows.map((row) => row.createdAt.getTime()),
      totalVerifiedPasses: Number(oneHour[0]?.n ?? 0) + 1,
    };
  } catch {
    return null;
  }
}

export async function recentSignals(userId: string, kind: SignalKind, windowMs: number): Promise<number> {
  const handle = getDb();
  if (!handle) return 0;
  try {
    const since = new Date(Date.now() - windowMs);
    const rows = await handle
      .select({ n: sql<number>`count(*)` })
      .from(antiCheatEvents)
      .where(and(eq(antiCheatEvents.userId, userId), eq(antiCheatEvents.kind, kind), gte(antiCheatEvents.createdAt, since)));
    return Number(rows[0]?.n ?? 0);
  } catch {
    return 0;
  }
}

/* ------------------------------------------------------------------ */
/* User reports                                                        */
/* ------------------------------------------------------------------ */

export async function resolveReportTarget(handle: Handle, input: { targetUserId?: string; targetPublicId?: string; targetSlug?: string }): Promise<string> {
  const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  let userId: string | null = null;
  if (input.targetUserId && uuidPattern.test(input.targetUserId)) {
    const rows = await handle.select({ id: users.id }).from(users).where(and(eq(users.id, input.targetUserId), sql`${users.deletedAt} is null`)).limit(1);
    userId = rows[0]?.id ?? null;
  } else if (input.targetPublicId) {
    const rows = await handle
      .select({ userId: hunterProfiles.userId })
      .from(hunterProfiles)
      .innerJoin(users, eq(users.id, hunterProfiles.userId))
      .where(and(eq(hunterProfiles.publicId, input.targetPublicId.slice(0, 80)), sql`${users.deletedAt} is null`))
      .limit(1);
    userId = rows[0]?.userId ?? null;
  } else if (input.targetSlug) {
    const rows = await handle
      .select({ userId: publicProfiles.userId })
      .from(publicProfiles)
      .innerJoin(users, eq(users.id, publicProfiles.userId))
      .where(and(eq(publicProfiles.slug, input.targetSlug.slice(0, 80)), eq(publicProfiles.published, true), sql`${users.deletedAt} is null`))
      .limit(1);
    userId = rows[0]?.userId ?? null;
  }
  if (!userId) throw new ModerationError("target_not_found", "That user profile could not be found.", 404);
  return userId;
}

export async function submitUserReport(input: {
  reporterId: string;
  targetUserId?: string;
  targetPublicId?: string;
  targetSlug?: string;
  category: unknown;
  description: unknown;
  evidence: unknown;
}) {
  const handle = db();
  const valid = validateReportInput(input);
  if (!valid.ok) throw new ModerationError(valid.error, valid.message, 400);
  const targetUserId = await resolveReportTarget(handle, input);
  if (targetUserId === input.reporterId) throw new ModerationError("self_report", "You cannot report your own account.", 400);

  const since24h = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const since30d = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
  const [same, open24h, dismissed] = await Promise.all([
    handle
      .select({ id: userReports.id })
      .from(userReports)
      .where(and(eq(userReports.reporterId, input.reporterId), eq(userReports.targetUserId, targetUserId), eq(userReports.category, valid.category), eq(userReports.status, "open")))
      .limit(1),
    handle
      .select({ n: sql<number>`count(*)` })
      .from(userReports)
      .where(and(eq(userReports.reporterId, input.reporterId), gte(userReports.createdAt, since24h))),
    handle
      .select({ n: sql<number>`count(*)` })
      .from(userReports)
      .where(and(eq(userReports.reporterId, input.reporterId), eq(userReports.status, "dismissed"), gte(userReports.createdAt, since30d))),
  ]);
  const decision = reportAbuseDecision(
    {
      openSameTargetCategory: same.length > 0,
      openIn24h: Number(open24h[0]?.n ?? 0),
      dismissedIn30d: Number(dismissed[0]?.n ?? 0),
    },
    valid.category,
  );
  if (!decision.allowed) throw new ModerationError(decision.error, decision.message, decision.error === "already_reported" ? 409 : 429);

  try {
    const inserted = await handle
      .insert(userReports)
      .values({
        reporterId: input.reporterId,
        targetType: "user",
        targetId: targetUserId,
        reason: valid.description.slice(0, 500),
        status: "open",
        targetUserId,
        category: valid.category,
        description: valid.description,
        evidence: valid.evidence ? { note: valid.evidence, submittedAt: new Date().toISOString() } : {},
        severity: decision.severity,
        verified: false,
      })
      .returning({ id: userReports.id, createdAt: userReports.createdAt });
    return {
      ok: true,
      id: inserted[0].id,
      status: "open",
      category: valid.category,
      createdAt: inserted[0].createdAt.toISOString(),
      message: "Your report was sent to the moderation team. Reports alone do not suspend anyone.",
    };
  } catch (error) {
    if (/duplicate key|23505/i.test(error instanceof Error ? error.message : String(error))) {
      throw new ModerationError("already_reported", "You already have an open report for this user and category.", 409);
    }
    throw error;
  }
}

/* ------------------------------------------------------------------ */
/* Appeals                                                             */
/* ------------------------------------------------------------------ */

export async function submitAppeal(input: { userId: string; explanation: unknown; evidence: unknown }) {
  const handle = db();
  const valid = validateAppealInput(input);
  if (!valid.ok) throw new ModerationError(valid.error, valid.message, 400);
  const suspension = await handle
    .select()
    .from(accountSuspensions)
    .where(and(eq(accountSuspensions.userId, input.userId), eq(accountSuspensions.status, "active")))
    .limit(1);
  if (!suspension[0]) throw new ModerationError("not_suspended", "Only a suspended account can submit an appeal.", 400);
  const open = await handle
    .select({ id: suspensionAppeals.id })
    .from(suspensionAppeals)
    .where(and(eq(suspensionAppeals.suspensionId, suspension[0].id), sql`${suspensionAppeals.status} in ('pending','under_review')`))
    .limit(1);
  if (open[0]) throw new ModerationError("appeal_pending", "Your appeal is already open. Wait for the moderation team to review it.", 409);

  try {
    const inserted = await handle
      .insert(suspensionAppeals)
      .values({
        userId: input.userId,
        suspensionId: suspension[0].id,
        explanation: valid.explanation,
        evidence: valid.evidence ? { note: valid.evidence, submittedAt: new Date().toISOString() } : {},
        status: "pending",
      })
      .returning({ id: suspensionAppeals.id, status: suspensionAppeals.status, createdAt: suspensionAppeals.createdAt });
    return {
      ok: true,
      id: inserted[0].id,
      status: inserted[0].status,
      createdAt: inserted[0].createdAt.toISOString(),
      message: "Your appeal was received. We will notify you when its status changes.",
    };
  } catch (error) {
    if (/duplicate key|23505/i.test(error instanceof Error ? error.message : String(error))) {
      throw new ModerationError("appeal_pending", "Your appeal is already open. Wait for the moderation team to review it.", 409);
    }
    throw error;
  }
}

export async function listMyAppeals(userId: string) {
  const handle = getDb();
  if (!handle) return [];
  const rows = await handle
    .select({
      id: suspensionAppeals.id,
      status: suspensionAppeals.status,
      explanation: suspensionAppeals.explanation,
      createdAt: suspensionAppeals.createdAt,
      reviewedAt: suspensionAppeals.reviewedAt,
      decisionNote: suspensionAppeals.decisionNote,
    })
    .from(suspensionAppeals)
    .where(eq(suspensionAppeals.userId, userId))
    .orderBy(desc(suspensionAppeals.createdAt))
    .limit(10);
  return rows.map((row) => ({
    ...row,
    createdAt: row.createdAt.toISOString(),
    reviewedAt: row.reviewedAt ? row.reviewedAt.toISOString() : null,
  }));
}

/* ------------------------------------------------------------------ */
/* Administrative actions (each is atomic and writes an audit row)     */
/* ------------------------------------------------------------------ */

export async function adminIssueWarning(actorId: string, input: { userId: string; reason: string; severity?: string; note?: string }) {
  const reason = (input.reason ?? "").trim();
  if (reason.length < 3) throw new ModerationError("reason_required", "Enter a reason of at least 3 characters.", 400);
  const severity: WarningSeverity = input.severity === "critical" || input.severity === "serious" || input.severity === "final" ? input.severity : "warning";
  const result = await issueWarning({
    userId: input.userId,
    incidentKey: `admin:${randomUUID()}`,
    reason,
    severity,
    evidence: { source: "admin", note: ((input.note ?? "").trim() || reason).slice(0, 1000) },
    actorId,
    suspend: severity === "critical",
  });
  return { ok: true, ...result };
}

export async function adminRevokeWarning(actorId: string, warningId: string, reason: string) {
  const result = await callFunction<{ revoked: boolean; already?: boolean; warningCount?: number; status?: string }>(
    db(),
    sql`select public.zora_revoke_warning(${warningId}::uuid, ${actorId}::uuid, ${(reason ?? "").trim()}::text) as result`,
  );
  return { ok: true, ...result };
}

export async function adminResetWarnings(actorId: string, userId: string, reason: string) {
  const result = await callFunction<{ reset: boolean; status: string; warningCount: number }>(
    db(),
    sql`select public.zora_reset_warnings(${userId}::uuid, ${actorId}::uuid, ${(reason ?? "").trim()}::text) as result`,
  );
  return { ok: true, ...result };
}

export async function adminSuspendUser(actorId: string, input: { userId: string; reason: string; category?: string; note?: string }) {
  const reason = (input.reason ?? "").trim();
  if (reason.length < 3) throw new ModerationError("reason_required", "Enter a reason of at least 3 characters.", 400);
  const result = await callFunction<{ suspended: boolean; already?: boolean; suspensionId?: string; status: string }>(
    db(),
    sql`select public.zora_suspend_user(
      ${input.userId}::uuid,
      ${reason}::text,
      ${(input.category ?? "manual").slice(0, 60)}::text,
      ${actorId}::uuid,
      ${"admin"}::text,
      ${JSON.stringify({ note: (input.note ?? "").slice(0, 1000) })}::jsonb
    ) as result`,
  );
  return { ok: true, ...result };
}

export async function adminRestoreUser(actorId: string, userId: string, reason: string) {
  const text = (reason ?? "").trim();
  if (text.length < 3) throw new ModerationError("reason_required", "Enter a reason of at least 3 characters.", 400);
  const result = await callFunction<{ restored: boolean; already?: boolean; status: string; warningCount: number }>(
    db(),
    sql`select public.zora_restore_user(${userId}::uuid, ${actorId}::uuid, ${text}::text) as result`,
  );
  return { ok: true, ...result };
}

export async function adminReviewAppeal(actorId: string, appealId: string, decision: string, note: string) {
  if (!["under_review", "approved", "rejected"].includes(decision)) throw new ModerationError("bad_decision", "Choose under_review, approved or rejected.", 400);
  if (decision !== "under_review" && (note ?? "").trim().length < 3) throw new ModerationError("reason_required", "Enter a decision note of at least 3 characters.", 400);
  const result = await callFunction<{ appealStatus: AppealStatus; restored?: boolean }>(
    db(),
    sql`select public.zora_review_appeal(${appealId}::uuid, ${actorId}::uuid, ${decision}::text, ${(note ?? "").trim().slice(0, 500)}::text) as result`,
  );
  return { ok: true, ...result };
}

export async function adminResolveUserReport(actorId: string, reportId: string, status: string, note: string) {
  if (!["resolved", "dismissed", "under_review"].includes(status)) throw new ModerationError("bad_status", "Choose resolved, dismissed or under_review.", 400);
  const handle = db();
  const rows = await handle.select().from(userReports).where(eq(userReports.id, reportId)).limit(1);
  const report = rows[0];
  if (!report) throw new ModerationError("report_not_found", "No report has that id.", 404);
  const previous = { status: report.status, verified: report.verified, severity: report.severity };
  const next = { status, verified: status === "resolved", severity: status === "dismissed" ? "invalid" : report.severity };
  await handle
    .update(userReports)
    .set({
      status,
      verified: status === "resolved",
      severity: next.severity,
      reviewedBy: actorId,
      reviewedAt: new Date(),
      resolutionNote: (note ?? "").trim().slice(0, 500) || null,
    })
    .where(eq(userReports.id, reportId));
  await handle.insert(moderationAuditLogs).values({
    adminId: actorId,
    action: `moderation.report_${status}`,
    targetUserId: report.targetUserId,
    reason: (note ?? "").trim().slice(0, 500),
    previousState: previous,
    newState: next,
  });
  return { ok: true, reportId, status };
}

/* ------------------------------------------------------------------ */
/* Admin inspection                                                    */
/* ------------------------------------------------------------------ */

export async function adminModerationCenter(search?: string) {
  const handle = db();
  const term = (search ?? "").trim().slice(0, 80);
  const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const like = `%${term.replace(/[%_]/g, "")}%`;

  const userQuery = sql`
    select u.id, u.email, u.name, u.role, u.created_at as "createdAt",
      coalesce(p.xp, 0) as xp,
      coalesce(m.status, 'active') as "moderationStatus",
      coalesce(m.warning_count, 0) as "warningCount",
      coalesce(m.risk_score, 0) as "riskScore",
      m.suspended_at as "suspendedAt",
      m.suspension_reason as "suspensionReason",
      (select count(*) from public.user_reports r where r.target_user_id = u.id and r.status in ('open','under_review')) as "openReports"
    from public.users u
    left join public.profiles p on p.user_id = u.id
    left join public.user_moderation_status m on m.user_id = u.id
    where u.deleted_at is null
      ${term ? (uuidPattern.test(term) ? sql`and u.id = ${term}::uuid` : sql`and (u.email ilike ${like} or u.name ilike ${like})`) : sql``}
    order by coalesce(m.risk_score, 0) desc, u.created_at desc
    limit 40
  `;
  const [
    userRows,
    eventRows,
    reportRows,
    warningRows,
    suspensionRows,
    appealRows,
    auditRows,
    countRows,
  ] = await Promise.all([
    handle.execute(userQuery),
    handle.execute(sql`
      select e.id, e.user_id as "userId", u.email, u.name, e.kind, e.severity, e.weight, e.signals, e.path, e.created_at as "createdAt"
      from public.anti_cheat_events e
      left join public.users u on u.id = e.user_id
      where e.weight > 0
      order by e.created_at desc
      limit 80
    `),
    handle.execute(sql`
      select r.id, r.status, r.category, r.severity, r.verified, r.description, r.evidence, r.reason,
        r.created_at as "createdAt", r.reviewed_at as "reviewedAt", r.resolution_note as "resolutionNote",
        r.target_user_id as "targetUserId", tgt.email as "targetEmail", tgt.name as "targetName",
        r.reporter_id as "reporterId", rep.email as "reporterEmail", rep.name as "reporterName"
      from public.user_reports r
      left join public.users tgt on tgt.id = r.target_user_id
      left join public.users rep on rep.id = r.reporter_id
      order by r.created_at desc
      limit 80
    `),
    handle.execute(sql`
      select w.id, w.user_id as "userId", u.email, u.name, w.incident_key as "incidentKey", w.strike_number as "strikeNumber",
        w.severity, w.reason, w.evidence, w.status, w.created_at as "createdAt", w.revoked_at as "revokedAt", w.revoke_reason as "revokeReason",
        w.issued_by as "issuedBy", a.email as "issuedByEmail"
      from public.user_warnings w
      left join public.users u on u.id = w.user_id
      left join public.users a on a.id = w.issued_by
      order by w.created_at desc
      limit 80
    `),
    handle.execute(sql`
      select s.id, s.user_id as "userId", u.email, u.name, s.category, s.reason, s.source, s.status,
        s.starts_at as "startsAt", s.lifted_at as "liftedAt", s.lift_reason as "liftReason",
        s.suspended_by as "suspendedBy", a.email as "suspendedByEmail"
      from public.account_suspensions s
      left join public.users u on u.id = s.user_id
      left join public.users a on a.id = s.suspended_by
      order by s.starts_at desc
      limit 60
    `),
    handle.execute(sql`
      select ap.id, ap.user_id as "userId", u.email, u.name, ap.suspension_id as "suspensionId", ap.explanation, ap.evidence,
        ap.status, ap.decision_note as "decisionNote", ap.created_at as "createdAt", ap.reviewed_at as "reviewedAt",
        ap.reviewed_by as "reviewedBy", rv.email as "reviewedByEmail", s.reason as "suspensionReason"
      from public.suspension_appeals ap
      left join public.users u on u.id = ap.user_id
      left join public.users rv on rv.id = ap.reviewed_by
      left join public.account_suspensions s on s.id = ap.suspension_id
      order by ap.created_at desc
      limit 60
    `),
    handle.execute(sql`
      select l.id, l.action, l.reason, l.created_at as "createdAt", l.admin_id as "adminId", adm.email as "adminEmail",
        l.target_user_id as "targetUserId", tgt.email as "targetEmail", l.previous_state as "previousState", l.new_state as "newState"
      from public.moderation_audit_logs l
      left join public.users adm on adm.id = l.admin_id
      left join public.users tgt on tgt.id = l.target_user_id
      order by l.created_at desc
      limit 100
    `),
    handle.execute(sql`
      select
        (select count(*) from public.user_reports where status = 'open') as "openReports",
        (select count(*) from public.suspension_appeals where status in ('pending','under_review')) as "openAppeals",
        (select count(*) from public.account_suspensions where status = 'active') as "activeSuspensions",
        (select count(*) from public.user_warnings where status = 'active') as "activeWarnings",
        (select count(*) from public.anti_cheat_events where weight > 0 and created_at > now() - interval '24 hours') as "signals24h"
    `),
  ]);

  return {
    counts: rowsOf<Record<string, number>>(countRows)[0] ?? {},
    users: rowsOf<unknown>(userRows),
    events: rowsOf<unknown>(eventRows),
    reports: rowsOf<unknown>(reportRows),
    warnings: rowsOf<unknown>(warningRows),
    suspensions: rowsOf<unknown>(suspensionRows),
    appeals: rowsOf<unknown>(appealRows),
    audit: rowsOf<unknown>(auditRows),
  };
}

/** Total passes the server graded for this user. Used by the progression review. */
export async function verifiedPassCount(userId: string): Promise<number> {
  const handle = getDb();
  if (!handle) return 0;
  const rows = await handle
    .select({ n: sql<number>`count(*)` })
    .from(antiCheatEvents)
    .where(and(eq(antiCheatEvents.userId, userId), eq(antiCheatEvents.kind, "pass")));
  return Number(rows[0]?.n ?? 0);
}

/** Age of the account in milliseconds, or zero when unknown. */
export async function accountAgeMsFor(userId: string): Promise<number> {
  const handle = getDb();
  if (!handle) return 0;
  const rows = await handle.select({ createdAt: users.createdAt }).from(users).where(eq(users.id, userId)).limit(1);
  if (!rows[0]) return 0;
  return Math.max(0, Date.now() - rows[0].createdAt.getTime());
}
