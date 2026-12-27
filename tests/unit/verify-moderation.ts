/**
 * Pure anti-cheat and moderation rule checks. No database needed.
 * Run: bun tests/unit/verify-moderation.ts
 */
import * as mod from "@/backend/moderation/rules";

let passed = 0;
const failures: string[] = [];
function check(name: string, ok: boolean, detail?: unknown) {
  if (ok) {
    passed += 1;
  } else {
    failures.push(name);
    console.error(`FAIL  ${name}${detail === undefined ? "" : ` — ${JSON.stringify(detail)}`}`);
  }
}

/* Report validation */
const validReport = mod.validateReportInput({ category: "cheating", description: "Used a script to finish ten tasks in one minute.", evidence: "link" });
check("valid report passes", validReport.ok);
check("unknown report category fails", !mod.validateReportInput({ category: "nonsense", description: "Long enough description here." }).ok);
check("short description fails", !mod.validateReportInput({ category: "cheating", description: "too short" }).ok);
check("long description fails", !mod.validateReportInput({ category: "cheating", description: "x".repeat(2001) }).ok);
check("long evidence fails", !mod.validateReportInput({ category: "cheating", description: "Long enough description here.", evidence: "x".repeat(4001) }).ok);
check("all categories accepted", mod.REPORT_CATEGORIES.every((item) => mod.isReportCategory(item.id)));
check("category count is seven", mod.REPORT_CATEGORIES.length === 7);

/* Warning lifecycle labels */
check("strike 1 is warning", mod.strikeSeverity(1) === "warning");
check("strike 2 is serious", mod.strikeSeverity(2) === "serious");
check("strike 3 is final", mod.strikeSeverity(3) === "final");
check("strike 4 is final suspension notice", mod.strikeSeverity(4) === "final");
check("warning label 1", mod.warningLabel(1) === "Warning 1 of 3");
check("warning label 2", mod.warningLabel(2) === "Serious warning 2 of 3");
check("warning label 3", mod.warningLabel(3) === "Final warning 3 of 3");
check("warning label 4", mod.warningLabel(4) === "Suspension notice");

/* Risk and escalation */
check("fast completion alone never warns even at high risk", !mod.escalationFor({ kind: "fast_completion", riskScore: 500, recentKinds: ["fast_completion"] }).warn);
check("single weak kind never warns", !mod.escalationFor({ kind: "bot_activity", riskScore: 500, recentKinds: ["bot_activity"] }).warn);
check("two kinds below threshold do not warn", !mod.escalationFor({ kind: "fast_completion", riskScore: 60, recentKinds: ["automated_submission"] }).warn);
const twoKinds = mod.escalationFor({ kind: "automated_submission", riskScore: 100, recentKinds: ["fast_completion"] });
check("two verified kinds at 100 warn without suspension", twoKinds.warn && !twoKinds.suspend);
check("four kinds at 100 evidence lists all kinds", twoKinds.evidence.kinds.length === 2);
const critical = mod.escalationFor({ kind: "privilege_escalation", riskScore: 60, recentKinds: [] });
check("critical attack warns and suspends at once", critical.warn && critical.suspend && critical.strong);
const dbAttack = mod.escalationFor({ kind: "database_manipulation", riskScore: 60, recentKinds: [] });
check("database manipulation suspends at once", dbAttack.warn && dbAttack.suspend);
check("fast completion signal weight stays weak", mod.SIGNAL_RULES.fast_completion.weight < mod.RISK_WARNING_THRESHOLD && !mod.SIGNAL_RULES.fast_completion.strong);
check("signal rules cover all ten plus privilege", Object.keys(mod.SIGNAL_RULES).length === 11);
const weights = Object.values(mod.SIGNAL_RULES).map((rule) => rule.weight);
check("weights are positive", weights.every((weight) => weight > 0));

/* Timing analysis */
const t0 = 2_000_000_000_000;
const normalPasses = [100_000, 220_000, 500_000, 980_000, 1_500_000].map((gap) => t0 + gap);
const normal = mod.analyzePassTiming(normalPasses, t0 + 1_600_000);
check("normal learning is not fast", !normal.fastCompletion);
check("normal learning is not automated", !normal.automatedTiming);
check("normal learning is not impossible", !normal.impossibleRate);

const fastPasses = Array.from({ length: 9 }, (_, index) => t0 + index * 5000);
const fast = mod.analyzePassTiming(fastPasses, t0 + 45_000);
check("nine passes in 45 s flags fast completion", fast.fastCompletion);
check("nine passes are below the impossible rate", !fast.impossibleRate);
check("regular 5 s spacing flags automated timing", fast.automatedTiming);

const irregularFast = Array.from({ length: 9 }, (_, index) => t0 + index * 8000 + (index % 2 === 0 ? 0 : 3700));
const irregular = mod.analyzePassTiming(irregularFast, t0 + 70_000);
check("irregular fast passes flag fast completion", irregular.fastCompletion);
check("irregular fast passes do not flag automated timing", !irregular.automatedTiming);

const impossible = mod.analyzePassTiming(Array.from({ length: 41 }, (_, index) => t0 + index * 12_000), t0 + 500_000);
check("41 passes in 10 minutes flags impossible progression", impossible.impossibleRate);
check("fast completion needs at least two passes", !mod.analyzePassTiming([t0], t0).fastCompletion);

/* Payload inspection */
check("task payload has no manipulation keys", mod.manipulationKeys({ taskId: "JS-001", code: "console.log(1)" }).length === 0);
check("xp field is detected", mod.manipulationKeys({ taskId: "JS-001", xp: 9999 }).includes("xp"));
check("nested role field is detected", mod.manipulationKeys({ profile: { role: "admin" } }).includes("role"));
check("passed/status attempts are detected", mod.manipulationKeys({ passed: true, reward: 500 }).length === 2);
check("valid task id is not SQL injection", !mod.looksLikeSqlInjection("JS-001") && !mod.looksLikeSqlInjection("LAB-012"));
check("SQL injection in task id is detected", mod.looksLikeSqlInjection("JS-001' OR 1=1 --"));
check("UNION SELECT is detected", mod.looksLikeSqlInjection("JS-001; DROP TABLE USERS"));
check("empty value is not injection", !mod.looksLikeSqlInjection(""));
check("ordinary task text is not injection", !mod.looksLikeSqlInjection("intro-1"));

const browser = mod.inspectRequestHeaders(new Headers({ "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131", "sec-fetch-mode": "cors", "accept-language": "en" }));
check("browser request is not a bot", browser.browserLike && !browser.botUserAgent && !browser.missingBrowserHeaders);
const curl = mod.inspectRequestHeaders(new Headers({ "user-agent": "curl/8.5.0" }));
check("curl user agent is a bot signal", curl.botUserAgent);
const emptyAgent = mod.inspectRequestHeaders(new Headers({}));
check("missing user agent is a bot signal", emptyAgent.botUserAgent);
const nonBrowser = mod.inspectRequestHeaders(new Headers({ "user-agent": "Mozilla/5.0 Chrome/131" }));
check("missing fetch headers is recorded", nonBrowser.missingBrowserHeaders);

/* Progress sync analysis */
check("small sync is normal", !mod.analyzeProgressSync({ newCompletions: 5, mergedCompletions: 5, accountAgeMs: 86_400_000, serverVerifiedPasses: 0 }).suspicious);
check("121 completions in one sync is impossible", mod.analyzeProgressSync({ newCompletions: 121, mergedCompletions: 121, accountAgeMs: 86_400_000, serverVerifiedPasses: 0 }).impossible);
check("16 completions in a new account is impossible", mod.analyzeProgressSync({ newCompletions: 16, mergedCompletions: 16, accountAgeMs: 60_000, serverVerifiedPasses: 0 }).impossible);
const unverified = mod.analyzeProgressSync({ newCompletions: 22, mergedCompletions: 22, accountAgeMs: 3_600_000, serverVerifiedPasses: 2 });
check("22 unverified completions with 2 passes is suspicious", unverified.suspicious && !unverified.impossible);
check("zero new completions is clean", !mod.analyzeProgressSync({ newCompletions: 0, mergedCompletions: 30, accountAgeMs: 1_000, serverVerifiedPasses: 30 }).suspicious);

/* Report abuse */
check("duplicate open report is blocked", !mod.reportAbuseDecision({ openSameTargetCategory: true, openIn24h: 1, dismissedIn30d: 0 }, "cheating").allowed);
check("three dismissed reports block reporting", !mod.reportAbuseDecision({ openSameTargetCategory: false, openIn24h: 0, dismissedIn30d: 3 }, "cheating").allowed);
check("daily report limit blocks reporting", !mod.reportAbuseDecision({ openSameTargetCategory: false, openIn24h: 12, dismissedIn30d: 0 }, "cheating").allowed);
const priorDismissed = mod.reportAbuseDecision({ openSameTargetCategory: false, openIn24h: 1, dismissedIn30d: 1 }, "cheating");
check("prior dismissed report lowers priority", priorDismissed.allowed && priorDismissed.severity === "low");
const securityReport = mod.reportAbuseDecision({ openSameTargetCategory: false, openIn24h: 0, dismissedIn30d: 0 }, "security_exploitation");
check("security exploitation report gets high severity", securityReport.allowed && securityReport.severity === "high");

/* Appeal validation and lifecycle */
check("valid appeal passes", mod.validateAppealInput({ explanation: "I did not use a bot. Please review the server logs." }).ok);
check("short appeal fails", !mod.validateAppealInput({ explanation: "too short" }).ok);
check("appeal transitions allowed", mod.canDecideAppeal("pending", "under_review") && mod.canDecideAppeal("under_review", "approved") && mod.canDecideAppeal("pending", "rejected"));
check("closed appeal cannot change", !mod.canDecideAppeal("approved", "rejected") && !mod.canDecideAppeal("rejected", "approved"));
check("under review cannot repeat", !mod.canDecideAppeal("under_review", "under_review"));

console.log(`\n${passed}/${passed + failures.length} moderation rule checks passed.`);
if (failures.length > 0) {
  console.error(`Failures: ${failures.join("; ")}`);
  process.exit(1);
}
