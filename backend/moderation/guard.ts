import { createHash } from "node:crypto";
import type { SessionUser } from "@/backend/auth/session";
import { ApiError } from "@/backend/platform/http";
import {
  analyzePassTiming,
  analyzeProgressSync,
  inspectRequestHeaders,
  manipulationKeys,
  type SignalKind,
} from "@/backend/moderation/rules";
import { noteVerifiedPass, recordSignal, type SignalOutcome } from "@/backend/moderation/server";

export function suspensionError() {
  return new ApiError(403, "account_suspended", "Your account is suspended. Open the account standing page to appeal.");
}

/** Throws a 403 for a suspended account. Use for every protected or competitive API. */
export function assertActiveSession(user: SessionUser | null): SessionUser {
  if (!user) throw new ApiError(401, "unauthorized", "Sign in to continue.");
  if (user.moderationStatus === "suspended") throw suspensionError();
  return user;
}

export function requestIpHash(request: Request): string {
  const realIp = request.headers.get("x-real-ip")?.trim();
  const vercel = request.headers.get("x-vercel-forwarded-for")?.split(",")[0]?.trim();
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  const ip = realIp || vercel || forwarded || "unknown";
  return createHash("sha256").update(ip).digest("hex").slice(0, 32);
}

function minuteBucket(now = Date.now()): number {
  return Math.floor(now / 60_000);
}

function tenMinuteBucket(now = Date.now()): number {
  return Math.floor(now / 600_000);
}

/** Flags requests that try to set server-owned XP, role or moderation fields. */
export async function flagPayloadManipulation(input: {
  userId: string;
  request: Request;
  path: string;
  body: unknown;
  kind?: SignalKind;
}): Promise<SignalOutcome | null> {
  const keys = manipulationKeys(input.body);
  if (keys.length === 0) return null;
  return recordSignal({
    userId: input.userId,
    kind: input.kind ?? "xp_manipulation",
    path: input.path,
    ipHash: requestIpHash(input.request),
    dedupeKey: `payload:${input.path}:${minuteBucket()}`,
    signals: { keys: keys.slice(0, 12), forensics: inspectRequestHeaders(input.request.headers) },
  });
}

/** Records a rejected SQL-injection-style identifier or direct database manipulation attempt. */
export async function flagDatabaseManipulation(input: { userId: string; request: Request; path: string; field: string; value: unknown }) {
  if (!input.userId) return null;
  return recordSignal({
    userId: input.userId,
    kind: "database_manipulation",
    path: input.path,
    ipHash: requestIpHash(input.request),
    dedupeKey: `db:${input.path}:${input.field}:${tenMinuteBucket()}`,
    signals: {
      field: input.field,
      preview: typeof input.value === "string" ? input.value.slice(0, 80) : typeof input.value,
      forensics: inspectRequestHeaders(input.request.headers),
    },
  });
}

/** Records an unauthorized API attempt. Escalates immediately for write actions. */
export async function flagUnauthorizedApi(input: { userId: string; request: Request; path: string; method: string; write: boolean }) {
  return recordSignal({
    userId: input.userId,
    kind: "unauthorized_api",
    path: input.path,
    ipHash: requestIpHash(input.request),
    dedupeKey: `api:${input.path}:${input.method}:${minuteBucket()}`,
    signals: {
      method: input.method,
      write: input.write,
      note: input.write ? "non-admin write request to an admin endpoint" : "non-admin read request to an admin endpoint",
      forensics: inspectRequestHeaders(input.request.headers),
    },
  });
}

const PASS_FORENSICS_KEY = "pass-check";

/**
 * Scores a verified server pass with timing, automation and bot heuristics.
 * Fast completion alone adds a weak signal and never warns; see escalationFor.
 */
export async function observeVerifiedPass(input: {
  userId: string;
  request: Request;
  taskId: string;
  ms: number;
  path: string;
}): Promise<SignalOutcome[]> {
  const outcomes: SignalOutcome[] = [];
  const timeline = await noteVerifiedPass({ userId: input.userId, taskId: input.taskId, ms: input.ms, path: input.path });
  if (!timeline) return outcomes;
  const now = Date.now();
  const analysis = analyzePassTiming(timeline.timestamps, now);
  const forensics = inspectRequestHeaders(input.request.headers);
  const ipHash = requestIpHash(input.request);
  const base = {
    passesIn90s: analysis.passesIn90s,
    passesIn10m: analysis.passesIn10m,
    passesIn1h: analysis.passesIn1h,
    lastGapMs: analysis.lastGapMs,
    averageGapMs: analysis.averageGapMs,
    regularIntervals: analysis.regularIntervals,
    forensics,
  };

  if (analysis.fastCompletion) {
    outcomes.push(
      await recordSignal({
        userId: input.userId,
        kind: "fast_completion",
        path: input.path,
        ipHash,
        dedupeKey: `fast:${minuteBucket(now)}`,
        signals: { ...base, taskId: input.taskId, gradeMs: input.ms, note: PASS_FORENSICS_KEY },
      }),
    );
  }
  if (analysis.automatedTiming) {
    outcomes.push(
      await recordSignal({
        userId: input.userId,
        kind: "automated_submission",
        path: input.path,
        ipHash,
        dedupeKey: `automated:${tenMinuteBucket(now)}`,
        signals: { ...base, taskId: input.taskId },
      }),
    );
  }
  if (analysis.impossibleRate) {
    outcomes.push(
      await recordSignal({
        userId: input.userId,
        kind: "impossible_progression",
        path: input.path,
        ipHash,
        dedupeKey: `impossible:${tenMinuteBucket(now)}`,
        signals: { ...base, taskId: input.taskId, totalVerifiedPasses: timeline.totalVerifiedPasses },
      }),
    );
  }
  if (forensics.botUserAgent) {
    outcomes.push(
      await recordSignal({
        userId: input.userId,
        kind: "bot_activity",
        path: input.path,
        ipHash,
        dedupeKey: `bot:${tenMinuteBucket(now)}`,
        signals: { ...base, taskId: input.taskId },
      }),
    );
  }
  return outcomes.filter((outcome) => outcome.recorded);
}

/** Checks a progress sync for huge or impossible completion jumps. */
export async function observeProgressSync(input: {
  userId: string;
  request: Request;
  previousCompletions: string[];
  mergedCompletions: string[];
  accountAgeMs: number;
  serverVerifiedPasses: number;
}): Promise<SignalOutcome[]> {
  const known = new Set(input.previousCompletions);
  const newCompletions = input.mergedCompletions.filter((id) => !known.has(id)).length;
  const analysis = analyzeProgressSync({
    newCompletions,
    mergedCompletions: input.mergedCompletions.length,
    accountAgeMs: input.accountAgeMs,
    serverVerifiedPasses: input.serverVerifiedPasses,
  });
  if (!analysis.suspicious) return [];
  const outcomes: SignalOutcome[] = [];
  const path = "/api/progress";
  const ipHash = requestIpHash(input.request);
  const forensics = inspectRequestHeaders(input.request.headers);
  outcomes.push(
    await recordSignal({
      userId: input.userId,
      kind: "suspicious_progression",
      path,
      ipHash,
      dedupeKey: `sync:${minuteBucket()}`,
      signals: { newCompletions, merged: input.mergedCompletions.length, accountAgeMs: input.accountAgeMs, serverVerifiedPasses: input.serverVerifiedPasses, reason: analysis.reason, forensics },
    }),
  );
  if (analysis.impossible) {
    outcomes.push(
      await recordSignal({
        userId: input.userId,
        kind: "impossible_progression",
        path,
        ipHash,
        dedupeKey: `sync-impossible:${tenMinuteBucket()}`,
        signals: { newCompletions, accountAgeMs: input.accountAgeMs, serverVerifiedPasses: input.serverVerifiedPasses, reason: analysis.reason, forensics },
      }),
    );
  }
  return outcomes.filter((outcome) => outcome.recorded);
}
