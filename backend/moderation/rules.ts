/**
 * Pure anti-cheat and moderation rules. No database, no I/O, fully testable.
 * Fast completion is a weak signal and is never enough for a warning on its own.
 */

export const REPORT_CATEGORIES = [
  { id: "cheating", label: "Cheating" },
  { id: "xp_farming", label: "XP farming" },
  { id: "bot_activity", label: "Bot activity" },
  { id: "fake_account", label: "Fake account or impersonation" },
  { id: "abuse", label: "Abusive behaviour" },
  { id: "security_exploitation", label: "Security exploitation" },
  { id: "other", label: "Other violation" },
] as const;

export type ReportCategory = (typeof REPORT_CATEGORIES)[number]["id"];
const REPORT_CATEGORY_IDS = new Set<string>(REPORT_CATEGORIES.map((item) => item.id));

export function isReportCategory(value: unknown): value is ReportCategory {
  return typeof value === "string" && REPORT_CATEGORY_IDS.has(value);
}

export type ModerationStatus = "active" | "warned" | "suspended";
export const MODERATION_STATUSES: ModerationStatus[] = ["active", "warned", "suspended"];

export type WarningSeverity = "warning" | "serious" | "final" | "critical";
export const APPEAL_STATUSES = ["pending", "under_review", "approved", "rejected"] as const;
export type AppealStatus = (typeof APPEAL_STATUSES)[number];

export const STRIKES_BEFORE_SUSPENSION = 4;

/** Strike 1 warning, 2 serious warning, 3 final warning; the fourth confirmed violation suspends. */
export function strikeSeverity(strike: number): WarningSeverity {
  if (strike >= STRIKES_BEFORE_SUSPENSION) return "final";
  if (strike === 3) return "final";
  if (strike === 2) return "serious";
  return "warning";
}

export function warningLabel(strike: number): string {
  if (strike >= STRIKES_BEFORE_SUSPENSION) return "Suspension notice";
  if (strike === 3) return "Final warning 3 of 3";
  if (strike === 2) return "Serious warning 2 of 3";
  return "Warning 1 of 3";
}

export type SignalKind =
  | "fast_completion"
  | "suspicious_progression"
  | "automated_submission"
  | "duplicate_xp_reward"
  | "xp_manipulation"
  | "unauthorized_api"
  | "bot_activity"
  | "impossible_progression"
  | "grading_exploit"
  | "database_manipulation"
  | "privilege_escalation";

export type SignalRule = {
  kind: SignalKind;
  label: string;
  weight: number;
  severity: "low" | "medium" | "high" | "critical";
  /** Strong signals are confirmed attacks and may warn or suspend immediately. */
  strong: boolean;
  /** Critical signals suspend immediately. */
  immediateSuspend: boolean;
};

/**
 * Signal catalogue. Only server-observed evidence enters here. Weak signals
 * need a second distinct signal kind and a risk score of 100 or more.
 */
export const SIGNAL_RULES: Record<SignalKind, SignalRule> = {
  fast_completion: { kind: "fast_completion", label: "Abnormally fast task completion", weight: 20, severity: "medium", strong: false, immediateSuspend: false },
  suspicious_progression: { kind: "suspicious_progression", label: "Suspicious level progression", weight: 25, severity: "medium", strong: false, immediateSuspend: false },
  automated_submission: { kind: "automated_submission", label: "Automated task submission pattern", weight: 35, severity: "high", strong: false, immediateSuspend: false },
  duplicate_xp_reward: { kind: "duplicate_xp_reward", label: "Duplicate XP reward attempts", weight: 40, severity: "high", strong: false, immediateSuspend: false },
  xp_manipulation: { kind: "xp_manipulation", label: "XP or level manipulation attempt", weight: 45, severity: "high", strong: false, immediateSuspend: false },
  unauthorized_api: { kind: "unauthorized_api", label: "Unauthorized API requests", weight: 35, severity: "high", strong: false, immediateSuspend: false },
  bot_activity: { kind: "bot_activity", label: "Automated bot activity", weight: 25, severity: "medium", strong: false, immediateSuspend: false },
  impossible_progression: { kind: "impossible_progression", label: "Impossible progression pattern", weight: 45, severity: "high", strong: false, immediateSuspend: false },
  grading_exploit: { kind: "grading_exploit", label: "Grading system exploitation attempt", weight: 45, severity: "high", strong: false, immediateSuspend: false },
  database_manipulation: { kind: "database_manipulation", label: "Direct database manipulation attempt", weight: 60, severity: "critical", strong: true, immediateSuspend: true },
  privilege_escalation: { kind: "privilege_escalation", label: "Unauthorized administrative action attempt", weight: 60, severity: "critical", strong: true, immediateSuspend: true },
};

export const RISK_WARNING_THRESHOLD = 100;

export type EscalationInput = {
  kind: SignalKind;
  riskScore: number;
  recentKinds: string[];
};

export type EscalationDecision = {
  warn: boolean;
  suspend: boolean;
  reason: string;
  evidence: { kind: string; riskScore: number; kinds: string[]; signalCount?: number };
  strong: boolean;
};

/**
 * Decides whether a signal escalates to a warning.
 * - Fast completion alone (one weak kind) never warns, whatever the score.
 * - A warning needs at least two distinct verified signal kinds and risk >= 100.
 * - A strong or critical confirmed attack warns and suspends immediately.
 */
export function escalationFor(input: EscalationInput): EscalationDecision {
  const rule = SIGNAL_RULES[input.kind];
  const kinds = [...new Set([...input.recentKinds, input.kind])].sort();
  const evidence = { kind: input.kind, riskScore: input.riskScore, kinds };
  if (rule.immediateSuspend || rule.strong) {
    return {
      warn: true,
      suspend: true,
      strong: true,
      reason: `${rule.label} confirmed by server checks.`,
      evidence,
    };
  }
  const multiSignal = kinds.length >= 2;
  const onlyFast = kinds.every((kind) => kind === "fast_completion");
  if (!onlyFast && multiSignal && input.riskScore >= RISK_WARNING_THRESHOLD) {
    return {
      warn: true,
      suspend: false,
      strong: false,
      reason: `${rule.label} with ${kinds.length - 1} other verified signal(s).`,
      evidence: { ...evidence, signalCount: kinds.length },
    };
  }
  return { warn: false, suspend: false, strong: false, reason: "", evidence };
}

/* ------------------------------------------------------------------ */
/* Timing analysis for server-recorded task passes                      */
/* ------------------------------------------------------------------ */

export type TimingAnalysis = {
  passes: number;
  passesIn90s: number;
  passesIn10m: number;
  passesIn1h: number;
  lastGapMs: number | null;
  averageGapMs: number | null;
  regularIntervals: boolean;
  fastCompletion: boolean;
  automatedTiming: boolean;
  impossibleRate: boolean;
};

/** Input is server timestamps in milliseconds; order does not matter. */
export function analyzePassTiming(timestamps: number[], now: number, ownEvent?: number): TimingAnalysis {
  const sorted = [...timestamps].sort((a, b) => a - b);
  const passes = sorted.length;
  const gaps: number[] = [];
  for (let i = 1; i < sorted.length; i += 1) gaps.push(sorted[i] - sorted[i - 1]);
  const lastGapMs = gaps.length > 0 ? gaps[gaps.length - 1] : null;
  const averageGapMs = gaps.length > 0 ? Math.round(gaps.reduce((sum, gap) => sum + gap, 0) / gaps.length) : null;
  const passesIn90s = sorted.filter((ts) => ts >= now - 90_000).length;
  const passesIn10m = sorted.filter((ts) => ts >= now - 600_000).length;
  const passesIn1h = sorted.filter((ts) => ts >= now - 3_600_000).length;

  let regularIntervals = false;
  if (gaps.length >= 6) {
    const mean = gaps.reduce((sum, gap) => sum + gap, 0) / gaps.length;
    const variance = gaps.reduce((sum, gap) => sum + (gap - mean) ** 2, 0) / gaps.length;
    const cv = mean > 0 ? Math.sqrt(variance) / mean : 1;
    regularIntervals = cv < 0.08 && mean > 150 && mean < 6000;
  }

  // A 1.2 s gap between two verified passes, or eight passes in 90 seconds.
  const fastCompletion = passes >= 2 && ((lastGapMs !== null && lastGapMs < 1200) || passesIn90s >= 8);
  const impossibleRate = passesIn10m >= 40 || passesIn1h >= 75 || (passesIn90s >= 20 && regularIntervals);
  const automatedTiming = regularIntervals && passes >= 8 && (ownEvent === undefined || ownEvent === 1);

  return { passes, passesIn90s, passesIn10m, passesIn1h, lastGapMs, averageGapMs, regularIntervals, fastCompletion, automatedTiming, impossibleRate };
}

/* ------------------------------------------------------------------ */
/* Request and payload inspection                                       */
/* ------------------------------------------------------------------ */

const MANIPULATION_KEYS = new Set([
  "xp",
  "xpamount",
  "xpreward",
  "level",
  "rank",
  "role",
  "passed",
  "strike",
  "strikecount",
  "warningcount",
  "riskscore",
  "moderationstatus",
  "moderation_status",
  "suspended",
  "isadmin",
  "is_admin",
  "reward",
  "totalxp",
]);

/** Finds attempts to send server-owned fields in a sensitive request body. */
export function manipulationKeys(body: unknown, depth = 0): string[] {
  if (!body || typeof body !== "object" || depth > 3) return [];
  const found: string[] = [];
  for (const [key, value] of Object.entries(body as Record<string, unknown>)) {
    const lower = key.toLowerCase();
    if (MANIPULATION_KEYS.has(lower)) found.push(key);
    if (value && typeof value === "object" && !Array.isArray(value)) found.push(...manipulationKeys(value, depth + 1));
  }
  return [...new Set(found)];
}

const INJECTION_PATTERN = /(--|;|\/\*|\*\/|'|"|\\x[0-9a-f]{2}|\bunion\s+select\b|\bor\s+1\s*=\s*1\b|\bselect\b.*\bfrom\b|\bupdate\b.*\bset\b|\binsert\s+into\b|\bdrop\s+table\b|\bpg_sleep\b|\bpg_catalog\b|\binformation_schema\b)/i;

/** A task id must be LAB-001 or TRACK-001. Anything with SQL syntax is an attack attempt. */
export function looksLikeSqlInjection(value: unknown): boolean {
  if (typeof value !== "string") return false;
  const trimmed = value.trim();
  if (trimmed.length === 0) return false;
  if (/^(?:LAB|[A-Z]{1,4})-\d{3}$/.test(trimmed)) return false;
  return INJECTION_PATTERN.test(trimmed);
}

const BOT_UA = /(bot\b|crawler|spider|curl\/|wget\/|python-requests|python-urllib|node-fetch|undici|axios\/|go-http-client|java\/|libwww|scrapy|headlesschrome|phantomjs|playwright|puppeteer|selenium)/i;

export type RequestForensics = {
  botUserAgent: boolean;
  missingBrowserHeaders: boolean;
  browserLike: boolean;
};

/** Heuristics only. These are weak signals and never warn alone. */
export function inspectRequestHeaders(headers: { get(name: string): string | null }): RequestForensics {
  const ua = headers.get("user-agent") ?? "";
  const botUserAgent = ua.trim().length === 0 || BOT_UA.test(ua);
  const hasFetch = headers.get("sec-fetch-mode") !== null || headers.get("sec-fetch-site") !== null;
  const hasAcceptLanguage = headers.get("accept-language") !== null;
  const missingBrowserHeaders = !hasFetch && !hasAcceptLanguage;
  return { botUserAgent, missingBrowserHeaders, browserLike: !botUserAgent && !missingBrowserHeaders };
}

/* ------------------------------------------------------------------ */
/* Progress sync analysis                                              */
/* ------------------------------------------------------------------ */

export type ProgressSyncInput = {
  newCompletions: number;
  mergedCompletions: number;
  accountAgeMs: number;
  serverVerifiedPasses: number;
};

export type ProgressSyncAnalysis = {
  suspicious: boolean;
  impossible: boolean;
  reason: string | null;
};

/**
 * The client may sync offline work. A single sync that adds more completions
 * than a person can produce, especially on a new account, is a strong signal.
 */
export function analyzeProgressSync(input: ProgressSyncInput): ProgressSyncAnalysis {
  const { newCompletions, accountAgeMs, serverVerifiedPasses } = input;
  if (newCompletions <= 0) return { suspicious: false, impossible: false, reason: null };
  if (newCompletions > 120) {
    return { suspicious: true, impossible: true, reason: `${newCompletions} completions in one sync` };
  }
  if (accountAgeMs < 5 * 60_000 && newCompletions > 15) {
    return { suspicious: true, impossible: true, reason: `${newCompletions} completions within ${Math.max(1, Math.round(accountAgeMs / 1000))} s of account creation` };
  }
  if (newCompletions >= 20 && serverVerifiedPasses < newCompletions / 2) {
    return { suspicious: true, impossible: false, reason: `${newCompletions} unverified completions with ${serverVerifiedPasses} server checked passes` };
  }
  if (newCompletions > 40) {
    return { suspicious: true, impossible: false, reason: `${newCompletions} completions added in one sync` };
  }
  return { suspicious: false, impossible: false, reason: null };
}

/* ------------------------------------------------------------------ */
/* Report and appeal validation plus abuse control                     */
/* ------------------------------------------------------------------ */

export const REPORT_MIN_DESCRIPTION = 10;
export const REPORT_MAX_DESCRIPTION = 2000;
export const REPORT_MAX_EVIDENCE = 4000;
export const APPEAL_MIN_EXPLANATION = 20;
export const APPEAL_MAX_EXPLANATION = 4000;

export function validateReportInput(input: { category?: unknown; description?: unknown; evidence?: unknown }): { ok: true; category: ReportCategory; description: string; evidence: string } | { ok: false; error: string; message: string } {
  if (!isReportCategory(input.category)) return { ok: false, error: "bad_category", message: "Choose a valid report category." };
  const description = typeof input.description === "string" ? input.description.trim() : "";
  if (description.length < REPORT_MIN_DESCRIPTION) return { ok: false, error: "description_short", message: `Describe the problem in ${REPORT_MIN_DESCRIPTION} characters or more.` };
  if (description.length > REPORT_MAX_DESCRIPTION) return { ok: false, error: "description_long", message: "Keep the description under 2,000 characters." };
  const evidence = typeof input.evidence === "string" ? input.evidence.trim() : "";
  if (evidence.length > REPORT_MAX_EVIDENCE) return { ok: false, error: "evidence_long", message: "Keep evidence under 4,000 characters." };
  return { ok: true, category: input.category, description, evidence };
}

export function validateAppealInput(input: { explanation?: unknown; evidence?: unknown }): { ok: true; explanation: string; evidence: string } | { ok: false; error: string; message: string } {
  const explanation = typeof input.explanation === "string" ? input.explanation.trim() : "";
  if (explanation.length < APPEAL_MIN_EXPLANATION) return { ok: false, error: "explanation_short", message: `Explain what happened in ${APPEAL_MIN_EXPLANATION} characters or more.` };
  if (explanation.length > APPEAL_MAX_EXPLANATION) return { ok: false, error: "explanation_long", message: "Keep the explanation under 4,000 characters." };
  const evidence = typeof input.evidence === "string" ? input.evidence.trim() : "";
  if (evidence.length > REPORT_MAX_EVIDENCE) return { ok: false, error: "evidence_long", message: "Keep evidence under 4,000 characters." };
  return { ok: true, explanation, evidence };
}

export const REPORT_DAILY_LIMIT = 12;
export const REPORT_HOURLY_LIMIT = 5;
export const APPEAL_DAILY_LIMIT = 3;
export const FALSE_REPORT_LIMIT = 3;

export type ReportAbuseInput = {
  openSameTargetCategory: boolean;
  openIn24h: number;
  dismissedIn30d: number;
};

export type ReportAbuseDecision =
  | { allowed: true; severity: "low" | "normal" | "high"; priority: "low" | "normal" | "high" }
  | { allowed: false; error: string; message: string };

/**
 * False-report protection. A reporter with three dismissed reports in 30 days
 * cannot file new reports. Reports never touch warnings or suspension status.
 */
export function reportAbuseDecision(input: ReportAbuseInput, category: ReportCategory): ReportAbuseDecision {
  if (input.openSameTargetCategory) {
    return { allowed: false, error: "already_reported", message: "You already have an open report for this user and category." };
  }
  if (input.dismissedIn30d >= FALSE_REPORT_LIMIT) {
    return { allowed: false, error: "reporter_restricted", message: "Recent reports from your account were dismissed as invalid. Reporting is paused for your account." };
  }
  if (input.openIn24h >= REPORT_DAILY_LIMIT) {
    return { allowed: false, error: "report_limit", message: "You reached the report limit for today." };
  }
  const severity = category === "security_exploitation" ? "high" : input.dismissedIn30d > 0 ? "low" : "normal";
  return { allowed: true, severity, priority: severity };
}

/** Admin decisions for an appeal that keep the lifecycle monotonic. */
export function canDecideAppeal(currentStatus: AppealStatus, decision: "under_review" | "approved" | "rejected"): boolean {
  if (currentStatus === "approved" || currentStatus === "rejected") return false;
  if (decision === "under_review") return currentStatus === "pending";
  return currentStatus === "pending" || currentStatus === "under_review";
}
