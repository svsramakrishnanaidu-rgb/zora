/**
 * End-to-end anti-cheat and moderation acceptance flow against a running local
 * server with a disposable PGlite database.
 *
 * 1. bun tests/integration/moderation-seed.ts
 * 2. Start the built server with this database (see docs/anti-cheat-moderation.md):
 *      DATABASE_URL=pglite:./.tmp-moderation-db SUPABASE_URL= SUPABASE_SERVICE_ROLE_KEY= \
 *      node scripts/run-with-node24.mjs node_modules/next/dist/bin/next start -H 127.0.0.1 -p 3100
 * 3. bun tests/integration/verify-moderation-flow.ts
 *
 * Covers all 15 required scenarios: legitimate work, fast talent without false
 * suspension, bot XP farming, duplicate XP rejection, strikes 1-3, fourth
 * violation suspension, blocked API access, restore, reports, false reports,
 * appeals, admin approve/reject, unauthorized admin attempts, concurrency and
 * existing site regression.
 */
import { hotp } from "@/backend/auth/mfa";

const BASE = process.env.ZORA_TEST_URL ?? "http://127.0.0.1:3100";
const BROWSER_UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const JS001 = `const data = require("node:fs").readFileSync(0, "utf8").trim();\nconsole.log("Study desk - " + data);\n`;

let passed = 0;
const failures: string[] = [];
function check(name: string, ok: boolean, detail?: unknown) {
  if (ok) {
    passed += 1;
    console.log(`PASS  ${name}`);
  } else {
    failures.push(name);
    console.log(`FAIL  ${name}${detail === undefined ? "" : ` — ${JSON.stringify(detail).slice(0, 400)}`}`);
  }
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
let ipCounter = 10;

type Reply = { status: number; data: Record<string, unknown>; text: string };

class Client {
  cookie = "";
  ip: string;
  ua: string;
  email = "";

  constructor(public label: string, options: { ip?: string; ua?: string } = {}) {
    this.ip = options.ip ?? `10.77.0.${++ipCounter}`;
    this.ua = options.ua ?? BROWSER_UA;
  }

  async call(path: string, init: { method?: string; body?: unknown; headers?: Record<string, string>; raw?: boolean } = {}): Promise<Reply> {
    const headers: Record<string, string> = {
      "user-agent": this.ua,
      "accept-language": "en-US,en;q=0.9",
      "sec-fetch-mode": "cors",
      "sec-fetch-site": "same-origin",
      "x-forwarded-for": this.ip,
      ...(init.body !== undefined ? { "content-type": "application/json" } : {}),
      ...(this.cookie ? { cookie: this.cookie } : {}),
      ...(init.headers ?? {}),
    };
    const response = await fetch(`${BASE}${path}`, {
      method: init.method ?? (init.body !== undefined ? "POST" : "GET"),
      headers,
      body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
    });
    const setCookies = typeof response.headers.getSetCookie === "function" ? response.headers.getSetCookie() : [response.headers.get("set-cookie") ?? ""];
    for (const value of setCookies) {
      const match = /zora_session=([^;]+)/.exec(value);
      if (match) this.cookie = `zora_session=${match[1]}`;
    }
    const text = await response.text();
    let data: Record<string, unknown> = {};
    try {
      data = JSON.parse(text) as Record<string, unknown>;
    } catch {
      /* HTML or empty */
    }
    return { status: response.status, data, text };
  }

  async register(email: string, name: string, password = "LearnerPass123") {
    this.email = email;
    const reply = await this.call("/api/auth/register", { body: { email, password, name } });
    if (reply.status !== 201 && reply.status !== 200) throw new Error(`register ${email} failed ${reply.status}: ${reply.text.slice(0, 200)}`);
    return reply;
  }

  async login(email: string, password: string) {
    this.email = email;
    const reply = await this.call("/api/auth/login", { body: { email, password } });
    if (reply.status !== 200 || reply.data.mfaRequired) throw new Error(`login ${email} failed ${reply.status}: ${reply.text.slice(0, 200)}`);
    return reply;
  }
}

// The HTTP status and the moderation status share a name; keep the body accessible.
async function moderationOf(client: Client) {
  const reply = await client.call("/api/moderation/status");
  const body = reply.data as {
    signedIn?: boolean;
    status?: string;
    warningCount?: number;
    warnings?: { id: string; strikeNumber: number; severity: string; status: string; reason: string; evidenceSummary?: string[] }[];
    suspension?: { reason: string; startsAt: string } | null;
    appeal?: { id: string; status: string; decisionNote?: string | null } | null;
  };
  return { http: reply.status, ...body };
}

/* ------------------------------------------------------------------ */
/* Setup: admin with MFA, users through the public API                 */
/* ------------------------------------------------------------------ */
const admin = new Client("admin");
const admin2 = new Client("admin2");
await admin.login("admin@zora.test", "AdminPass12345");
const setup = await admin.call("/api/auth/mfa", { body: { action: "setup", password: "AdminPass12345" } });
const secret = String(setup.data.secret ?? "");
check("admin MFA setup returns a secret", setup.status === 200 && secret.length > 10, setup.data);
const mfaCode = hotp(secret, Math.floor(Date.now() / 30000));
const enable = await admin.call("/api/auth/mfa", { body: { action: "enable", password: "AdminPass12345", code: mfaCode } });
check("admin MFA enabled", enable.status === 200 && enable.data.enabled === true, enable.data);
await admin2.login("admin2@zora.test", "AdminPass12345");
const noMfa = await admin2.call("/api/admin?section=overview");
check("admin without MFA is refused admin APIs", noMfa.status === 403 && noMfa.data.error === "mfa_required", noMfa.data);

const normal = new Client("normal");
const fast = new Client("fast");
const bot = new Client("bot", { ua: "curl/8.5.0" });
const attacker = new Client("attacker");
const target = new Client("target");
const reporter1 = new Client("reporter1");
const reporter2 = new Client("reporter2");
const reporter3 = new Client("reporter3");
const reporter4 = new Client("reporter4");
const concurrent = new Client("concurrent");
for (const [client, email, name] of [
  [normal, "normal@zora.test", "Normal Learner"],
  [fast, "fast@zora.test", "Fast Learner"],
  [bot, "bot@zora.test", "Bot Farmer"],
  [attacker, "attacker@zora.test", "Admin Attacker"],
  [target, "target@zora.test", "Report Target"],
  [reporter1, "reporter1@zora.test", "Reporter One"],
  [reporter2, "reporter2@zora.test", "Reporter Two"],
  [reporter3, "reporter3@zora.test", "Reporter Three"],
  [reporter4, "reporter4@zora.test", "Reporter Four"],
  [concurrent, "concurrent@zora.test", "Concurrent Learner"],
] as [Client, string, string][]) {
  const reply = await client.register(email, name);
  if (reply.status !== 201 && reply.status !== 200) throw new Error(`register ${email} failed: ${reply.status} ${reply.text.slice(0, 200)}`);
}
check("ten test accounts registered through the public API", Boolean(normal.cookie && target.cookie));

const targetPrefs = await target.call("/api/world-hunters/preferences");
const targetPublicId = String(targetPrefs.data.publicId ?? "");
check("target has a public hunter id for reports", targetPrefs.status === 200 && targetPublicId.length >= 8, targetPrefs.data);
const targetMe = await target.call("/api/me");
const targetId = String((targetMe.data.user as { id?: string } | undefined)?.id ?? "");
check("target user id is readable", Boolean(targetId));

async function center() {
  const reply = await admin.call("/api/admin?section=moderation");
  if (reply.status !== 200) throw new Error(`admin moderation center failed ${reply.status}: ${reply.text.slice(0, 200)}`);
  return reply.data as {
    counts: Record<string, number>;
    users: { id: string; email: string; moderationStatus: string; warningCount: number; riskScore: number; xp: number; openReports: number }[];
    events: { kind: string; severity: string; email?: string | null; weight: number }[];
    reports: { id: string; status: string; category: string | null; targetEmail: string | null; reporterEmail: string | null; description: string | null }[];
    warnings: { id: string; userId: string; strikeNumber: number; severity: string; status: string; reason: string }[];
    suspensions: { userId: string; status: string; reason: string }[];
    appeals: { id: string; userId: string; status: string; explanation: string }[];
    audit: { action: string; adminEmail: string | null; targetEmail: string | null; reason: string }[];
  };
}

async function adminAction(payload: Record<string, unknown>) {
  return admin.call("/api/admin", { body: payload });
}

/* ------------------------------------------------------------------ */
/* Scenario 15 (first pass): existing site functionality                */
/* ------------------------------------------------------------------ */
for (const route of ["/login", "/learn", "/leaderboard", "/community"]) {
  const reply = await normal.call(route);
  check(`existing page ${route} returns 200`, reply.status === 200, reply.status);
}
const publicLeaderboard = await normal.call("/api/leaderboard");
check("public leaderboard works", publicLeaderboard.status === 200 && Array.isArray(publicLeaderboard.data.rows));
const guestStatus = await new Client("guest").call("/api/moderation/status");
check("guests get a clean moderation status reply", guestStatus.status === 200 && guestStatus.data.signedIn === false);
const adminOverview = await admin.call("/api/admin?section=overview");
check("admin overview still works", adminOverview.status === 200 && typeof adminOverview.data.counts === "object", adminOverview.status);

/* ------------------------------------------------------------------ */
/* Scenario 1 + 4: legitimate completion, duplicate XP rejected         */
/* ------------------------------------------------------------------ */
const normalCheck = await normal.call("/api/curriculum/check", { body: { taskId: "JS-001", code: JS001 } });
check("scenario 1: normal learner passes a real task", normalCheck.status === 200 && normalCheck.data.status === "passed", normalCheck.data);
const normalProgress = await normal.call("/api/progress");
check("normal pass is saved on the account", normalProgress.status === 200 && JSON.stringify(normalProgress.data).includes("JS-001"));
const firstClaim = await normal.call("/api/rpg/claim", { body: { kind: "quest", code: "D01" } });
check("normal server reward claim works", firstClaim.status === 200 && firstClaim.data.ok === true && firstClaim.data.duplicate === false && firstClaim.data.xp === 5, firstClaim.data);
const secondClaim = await normal.call("/api/rpg/claim", { body: { kind: "quest", code: "D01" } });
check("scenario 4: duplicate XP claim is rejected", secondClaim.status === 200 && secondClaim.data.duplicate === true && secondClaim.data.xp === 0 && secondClaim.data.totalXp === firstClaim.data.totalXp, secondClaim.data);
const xpInjection = await normal.call("/api/rpg/claim", { body: { kind: "quest", code: "D02", xp: 99999 } });
check("client-sent XP is refused as unexpected input", xpInjection.status === 400 && xpInjection.data.error === "unexpected_fields", xpInjection.data);
const normalAfter = await moderationOf(normal);
check("normal learner is not warned or suspended", normalAfter.status === "active" && normalAfter.warningCount === 0, normalAfter);

/* ------------------------------------------------------------------ */
/* Scenario 2: talented fast user is not falsely suspended              */
/* ------------------------------------------------------------------ */
const waits = [900, 2300, 700, 2600, 1100, 3100, 800, 2900, 1000, 2400, 900, 2800];
let fastPasses = 0;
for (const wait of waits) {
  await sleep(wait);
  const reply = await fast.call("/api/curriculum/check", { body: { taskId: "JS-001", code: JS001 } });
  if (reply.status === 200 && reply.data.status === "passed") fastPasses += 1;
}
check("talented user passes twelve fast tasks", fastPasses === 12, fastPasses);
const fastStanding = await moderationOf(fast);
check("scenario 2: fast completion alone does not warn or suspend", fastStanding.status !== "suspended" && fastStanding.warningCount === 0, fastStanding);
const afterFast = await center();
check("fast completion was still recorded as a weak signal", afterFast.events.some((event) => event.kind === "fast_completion" && event.email === "fast@zora.test"));
check("fast user is not in the suspended state", (afterFast.users.find((user) => user.email === "fast@zora.test")?.moderationStatus ?? "active") !== "suspended");

/* ------------------------------------------------------------------ */
/* Scenario 3: bot XP farming triggers combined-signal strike 1         */
/* ------------------------------------------------------------------ */
await bot.call("/api/rpg/claim", { body: { kind: "quest", code: "D01" } });
const botDuplicate = await bot.call("/api/rpg/claim", { body: { kind: "quest", code: "D01" } });
check("bot duplicate reward returns duplicate with 0 XP", botDuplicate.status === 200 && botDuplicate.data.duplicate === true && botDuplicate.data.xp === 0, botDuplicate.data);
for (let index = 0; index < 40; index += 1) {
  const reply = await bot.call("/api/curriculum/check", { body: { taskId: "JS-001", code: JS001 } });
  if (reply.status !== 200) break;
}
const botStanding = await moderationOf(bot);
check("scenario 3: bot farming is detected with combined signals", botStanding.warningCount === 1 && botStanding.status === "warned", botStanding);
check("scenario 5a: first warning delivered to the user", botStanding.warnings?.[0]?.strikeNumber === 1 && botStanding.warnings?.[0]?.severity === "warning", botStanding.warnings?.[0]);
const botNotifications = await bot.call("/api/notifications");
const botNotifItems = (botNotifications.data.items as { kind?: string; body?: string }[] | undefined) ?? [];
check("warning notification is shown inside the website", botNotifItems.some((item) => item.kind === "moderation" && /Warning 1 of 3/.test(item.body ?? "")), botNotifItems.filter((item) => item.kind === "moderation"));

/* ------------------------------------------------------------------ */
/* Scenarios 5 + 6: admin warning 2, 3, then 4th suspends               */
/* ------------------------------------------------------------------ */
const warn2 = await adminAction({ action: "warn", userId: (await center()).users.find((user) => user.email === "bot@zora.test")!.id, reason: "Bot timing pattern confirmed in server logs.", severity: "warning", note: "Forty passes in twenty seconds with a script user agent." });
check("scenario 5b: second warning is a serious warning", warn2.status === 200 && warn2.data.strike === 2 && warn2.data.severity === "serious" && warn2.data.suspended === false, warn2.data);
const warn3 = await adminAction({ action: "warn", userId: (await center()).users.find((user) => user.email === "bot@zora.test")!.id, reason: "Third confirmed violation after review.", severity: "warning" });
check("scenario 5c: third warning is final with suspension notice", warn3.status === 200 && warn3.data.strike === 3 && warn3.data.severity === "final" && warn3.data.suspended === false, warn3.data);
const botId = (await center()).users.find((user) => user.email === "bot@zora.test")!.id;
const warn4 = await adminAction({ action: "warn", userId: botId, reason: "Fourth confirmed violation: XP farming.", severity: "warning" });
check("scenario 6: fourth confirmed violation suspends automatically", warn4.status === 200 && warn4.data.strike === 4 && warn4.data.suspended === true, warn4.data);

/* ------------------------------------------------------------------ */
/* Scenario 7: suspended user direct API access is blocked              */
/* ------------------------------------------------------------------ */
const revoked = await bot.call("/api/rpg/claim", { body: { kind: "quest", code: "D02" } });
check("old session is revoked on suspension", revoked.status === 401, revoked.status);
bot.cookie = "";
await bot.login("bot@zora.test", "LearnerPass123");
const botSuspended = await moderationOf(bot);
check("suspended user reads reason and date", botSuspended.status === "suspended" && Boolean(botSuspended.suspension?.reason) && Boolean(botSuspended.suspension?.startsAt) && botSuspended.warnings?.length === 4, botSuspended);
for (const [label, path, body] of [
  ["server XP claim", "/api/rpg/claim", { kind: "quest", code: "D02" }],
  ["task submission", "/api/curriculum/check", { taskId: "JS-001", code: JS001 }],
  ["progress sync", "/api/progress", { v2: { version: 2 } }],
  ["multiplayer room", "/api/mp/rooms", { mode: "duel", difficulty: "easy", language: "javascript" }],
  ["profile change", "/api/me", { displayName: "Changed" }],
] as [string, string, Record<string, unknown>][]) {
  const reply = await bot.call(path, { method: path === "/api/me" ? "PATCH" : "POST", body });
  check(`scenario 7: suspended ${label} is blocked`, reply.status === 403 && reply.data.error === "account_suspended", { status: reply.status, data: reply.data });
}
const botProgressRead = await bot.call("/api/progress");
check("suspended account keeps legitimate progress readable", botProgressRead.status === 200 && botProgressRead.data.signedIn === true && JSON.stringify(botProgressRead.data).includes("JS-001"), botProgressRead.status);
const botRow = (await center()).users.find((user) => user.email === "bot@zora.test");
check("suspended account keeps its earned XP", (botRow?.xp ?? 0) >= 5 && botRow?.moderationStatus === "suspended", botRow);
const botNotifAfter = await bot.call("/api/notifications");
const botNotifAfterItems = (botNotifAfter.data.items as { kind?: string; body?: string }[] | undefined) ?? [];
check("strike 2 and 3 notifications are stored for the user", botNotifAfterItems.some((item) => /Serious warning 2 of 3/.test(item.body ?? "")) && botNotifAfterItems.some((item) => /Final warning 3 of 3/.test(item.body ?? "")));
check("serious warning carries an evidence summary for the user", (botSuspended.warnings ?? []).some((warning) => warning.strikeNumber === 2 && (warning.evidenceSummary ?? []).some((line) => /Admin note:/i.test(line))), botSuspended.warnings);
check("suspension notice notification is stored", botNotifAfterItems.some((item) => /suspended/i.test(item.body ?? "")));

/* ------------------------------------------------------------------ */
/* Scenarios 11 + 12: appeals, reject, approve, restore                  */
/* ------------------------------------------------------------------ */
const appeal1 = await bot.call("/api/moderation/appeals", { body: { explanation: "I did not use a bot. Please review the server logs for my account.", evidence: "Timestamps from my study session." } });
check("scenario 11: suspended user submits an appeal", appeal1.status === 201 && appeal1.data.status === "pending", appeal1.data);
const appealSpam = await bot.call("/api/moderation/appeals", { body: { explanation: "Second appeal while the first one is still open." } });
check("appeal spam is prevented while one appeal is open", appealSpam.status === 409 && appealSpam.data.error === "appeal_pending", appealSpam.data);
let centerData = await center();
const botAppeal1 = centerData.appeals.find((appeal) => appeal.userId === botId && appeal.status === "pending");
check("admin sees the pending appeal with evidence", Boolean(botAppeal1));
const reject = await adminAction({ action: "appeal", appealId: botAppeal1!.id, decision: "rejected", note: "Server logs confirm automation." });
check("scenario 12: admin rejects the appeal", reject.status === 200 && reject.data.appealStatus === "rejected" && reject.data.restored === false, reject.data);
const afterReject = await moderationOf(bot);
check("rejected appeal keeps the suspension and notifies the user", afterReject.status === "suspended" && afterReject.appeal?.status === "rejected" && afterReject.appeal?.decisionNote === "Server logs confirm automation.", afterReject);
const botNotifReject = await bot.call("/api/notifications");
check("appeal rejection notification is stored", ((botNotifReject.data.items as { body?: string }[] | undefined) ?? []).some((item) => /appeal was rejected/i.test(item.body ?? "")));
const appeal2 = await bot.call("/api/moderation/appeals", { body: { explanation: "A second review with corrected facts: the task was short and I typed fast." } });
check("second appeal is allowed after the first reached a decision", appeal2.status === 201 && appeal2.data.status === "pending", appeal2.data);
centerData = await center();
const botAppeal2 = centerData.appeals.find((appeal) => appeal.userId === botId && appeal.status === "pending");
const review = await adminAction({ action: "appeal", appealId: botAppeal2!.id, decision: "under_review", note: "Checking the pass timeline." });
check("admin can mark an appeal under review", review.status === 200 && review.data.appealStatus === "under_review", review.data);
const approve = await adminAction({ action: "appeal", appealId: botAppeal2!.id, decision: "approved", note: "Review accepted: progress restored." });
check("scenario 12: admin approves the appeal and restores the account", approve.status === 200 && approve.data.appealStatus === "approved" && approve.data.restored === true, approve.data);
const botRestored = await moderationOf(bot);
check("approved appeal lifts suspension and keeps warning history", botRestored.status !== "suspended" && botRestored.suspension === null && botRestored.warnings?.length === 4, botRestored);
const botClaimAfter = await bot.call("/api/rpg/claim", { body: { kind: "quest", code: "D02" } });
check("restored user can earn XP again", botClaimAfter.status === 200 && botClaimAfter.data.ok === true && botClaimAfter.data.xp === 5, botClaimAfter.data);

/* ------------------------------------------------------------------ */
/* Scenario 8: admin manual suspend and restore                         */
/* ------------------------------------------------------------------ */
const targetClaim = await target.call("/api/rpg/claim", { body: { kind: "quest", code: "D01" } });
check("target earns a legitimate reward before suspension", targetClaim.status === 200 && targetClaim.data.xp === 5);
const manualSuspend = await adminAction({ action: "suspend", userId: targetId, reason: "Manual suspension during an investigation.", category: "manual" });
check("admin can suspend an account manually", manualSuspend.status === 200 && manualSuspend.data.suspended === true && manualSuspend.data.already === false, manualSuspend.data);
const targetBlocked = await target.call("/api/rpg/claim", { body: { kind: "quest", code: "D02" } });
check("manually suspended account is blocked", targetBlocked.status === 401 || (targetBlocked.status === 403 && targetBlocked.data.error === "account_suspended"), { status: targetBlocked.status, data: targetBlocked.data });
target.cookie = "";
await target.login("target@zora.test", "LearnerPass123");
const targetBlockedAfterLogin = await target.call("/api/rpg/claim", { body: { kind: "quest", code: "D02" } });
check("suspended target is blocked after re-login", targetBlockedAfterLogin.status === 403 && targetBlockedAfterLogin.data.error === "account_suspended", { status: targetBlockedAfterLogin.status, data: targetBlockedAfterLogin.data });
const manualRestore = await adminAction({ action: "restore", userId: targetId, reason: "Investigation closed: no violation." });
check("scenario 8: admin restores the suspended account", manualRestore.status === 200 && manualRestore.data.restored === true && manualRestore.data.status === "active", manualRestore.data);
const targetAfterRestore = await target.call("/api/rpg/claim", { body: { kind: "quest", code: "D02" } });
check("restored account keeps old progress and earns again", targetAfterRestore.status === 200 && targetAfterRestore.data.totalXp === 10, targetAfterRestore.data);

/* ------------------------------------------------------------------ */
/* Scenario 9: report another user from a profile                       */
/* ------------------------------------------------------------------ */
const normalPrefs = await normal.call("/api/world-hunters/preferences");
const reportOne = await normal.call("/api/moderation/reports", { body: { targetPublicId: targetPublicId || String(normalPrefs.data.publicId), category: "cheating", description: "Used a script to finish ten tasks in one minute.", evidence: "Screenshot link" } });
check("scenario 9: user reports another user", reportOne.status === 201 && reportOne.data.ok === true && reportOne.data.status === "open", reportOne.data);
const reportDuplicate = await normal.call("/api/moderation/reports", { body: { targetPublicId, category: "cheating", description: "Same report sent again with the same category." } });
check("duplicate open report is refused", reportDuplicate.status === 409 && reportDuplicate.data.error === "already_reported", reportDuplicate.data);
const normalSelfReport = await normal.call("/api/moderation/reports", { body: { targetPublicId: String(normalPrefs.data.publicId), category: "cheating", description: "Trying to report my own account." } });
check("self report is refused", normalSelfReport.status === 400 && normalSelfReport.data.error === "self_report", normalSelfReport.data);
const badCategory = await normal.call("/api/moderation/reports", { body: { targetPublicId, category: "made_up", description: "A description long enough to pass." } });
check("unknown report category is refused", badCategory.status === 400 && badCategory.data.error === "bad_category", badCategory.data);
const targetAfterReport = await moderationOf(target);
check("a report never warns or suspends the target", targetAfterReport.status === "active" && targetAfterReport.warningCount === 0, targetAfterReport);
check("report evidence is visible to the admin only", (await center()).reports.some((report) => report.targetEmail === "target@zora.test" && /Screenshot link/.test(JSON.stringify(report))));

/* ------------------------------------------------------------------ */
/* Scenario 10: false reports, reporter limits and dismissal             */
/* ------------------------------------------------------------------ */
for (const [client, category] of [
  [reporter1, "cheating"],
  [reporter2, "xp_farming"],
  [reporter3, "bot_activity"],
  [reporter4, "fake_account"],
] as [Client, string][]) {
  const reply = await client.call("/api/moderation/reports", { body: { targetPublicId, category, description: `Report from ${client.label} about suspicious behaviour.`, evidence: "Link" } });
  if (reply.status !== 201) console.log("  report by", client.label, "returned", reply.status, reply.data);
}
const targetAfterFourReports = await moderationOf(target);
check("scenario 10: multiple reports do not suspend or warn the target", targetAfterFourReports.status === "active" && targetAfterFourReports.warningCount === 0, targetAfterFourReports);
centerData = await center();
const targetReports = centerData.reports.filter((report) => report.targetEmail === "target@zora.test" && report.status === "open");
check("admin sees all open reports with reporter identity", targetReports.length >= 4 && targetReports.some((report) => report.reporterEmail === "reporter2@zora.test"), targetReports.length);

const reporter1Reports = targetReports.filter((report) => report.reporterEmail === "reporter1@zora.test");
await adminAction({ action: "report", reportId: reporter1Reports[0].id, status: "dismissed", note: "Invalid report: no evidence." });
const reporter1Extra = await reporter1.call("/api/moderation/reports", { body: { targetPublicId, category: "xp_farming", description: "Second report from the same reporter on another category." } });
const reporter1Extra2 = await reporter1.call("/api/moderation/reports", { body: { targetPublicId, category: "bot_activity", description: "Third report from the same reporter on another category." } });
check("first and second reports from reporter1 are accepted", reporter1Extra.status === 201 && reporter1Extra2.status === 201, [reporter1Extra.status, reporter1Extra2.status]);
centerData = await center();
const reporter1Open = centerData.reports.filter((report) => report.reporterEmail === "reporter1@zora.test" && report.status === "open");
await adminAction({ action: "report", reportId: reporter1Open[0].id, status: "dismissed", note: "Invalid report: duplicate." });
centerData = await center();
const reporter1Open2 = centerData.reports.filter((report) => report.reporterEmail === "reporter1@zora.test" && report.status === "open");
await adminAction({ action: "report", reportId: reporter1Open2[0].id, status: "dismissed", note: "Invalid report: no basis." });
const restrictedReport = await reporter1.call("/api/moderation/reports", { body: { targetPublicId, category: "abuse", description: "Fourth report after three reports were dismissed as invalid." } });
check("three dismissed reports pause further reporting", restrictedReport.status === 429 && restrictedReport.data.error === "reporter_restricted", restrictedReport.data);

for (const category of ["cheating", "xp_farming", "bot_activity", "abuse"]) {
  const reply = await reporter4.call("/api/moderation/reports", { body: { targetPublicId, category, description: `Rate limit probe report for ${category} category.` } });
  if (reply.status !== 201) console.log("  reporter4 extra", category, reply.status, reply.data);
}
const rateLimited = await reporter4.call("/api/moderation/reports", { body: { targetPublicId, category: "other", description: "Sixth report in the same hour should hit the limit." } });
check("report rate limit blocks the sixth report in one hour", rateLimited.status === 429 && rateLimited.data.error === "rate_limited", rateLimited.data);
const targetFinal = await moderationOf(target);
check("false reports never changed target standing", targetFinal.status === "active" && targetFinal.warningCount === 0, targetFinal);

/* ------------------------------------------------------------------ */
/* Scenario 13: unauthorized administrative actions                     */
/* ------------------------------------------------------------------ */
const attackerGet = await attacker.call("/api/admin?section=overview");
check("non-admin admin GET is refused", attackerGet.status === 403 && attackerGet.data.error === "forbidden", attackerGet.data);
const attackerPost = await attacker.call("/api/admin", { body: { action: "warn", userId: targetId, reason: "Trying to issue a warning without rights." } });
check("non-admin admin POST is refused", attackerPost.status === 403 && attackerPost.data.error === "forbidden", attackerPost.data);
const attackerOldSession = await attacker.call("/api/rpg/claim", { body: { kind: "quest", code: "D01" } });
check("privilege escalation attack revokes the attacker session", attackerOldSession.status === 401, attackerOldSession.status);
attacker.cookie = "";
await attacker.login("attacker@zora.test", "LearnerPass123");
const attackerStanding = await moderationOf(attacker);
check("confirmed privilege escalation attempt suspends the attacker", attackerStanding.status === "suspended" && Boolean(attackerStanding.suspension?.reason), attackerStanding);
centerData = await center();
check("privilege escalation is recorded as a critical signal", centerData.events.some((event) => event.kind === "privilege_escalation" && event.email === "attacker@zora.test" && event.severity === "critical"));
check("privilege escalation is written to the moderation audit log", centerData.audit.some((row) => row.targetEmail === "attacker@zora.test" && row.adminEmail === null && row.reason.length >= 3), centerData.audit.filter((row) => row.targetEmail === "attacker@zora.test"));
const attackerAfterReLogin = await attacker.call("/api/rpg/claim", { body: { kind: "quest", code: "D01" } });
check("suspended attacker cannot use protected APIs", attackerAfterReLogin.status === 403 && attackerAfterReLogin.data.error === "account_suspended", { status: attackerAfterReLogin.status, data: attackerAfterReLogin.data });
const unauthAdmin = await new Client("anon").call("/api/admin?section=overview");
check("signed-out admin access returns 401", unauthAdmin.status === 401, unauthAdmin.status);

/* ------------------------------------------------------------------ */
/* Scenario 14: concurrent submissions do not duplicate rewards/reports */
/* ------------------------------------------------------------------ */
const [c1, c2] = await Promise.all([
  concurrent.call("/api/rpg/claim", { body: { kind: "quest", code: "D03" } }),
  concurrent.call("/api/rpg/claim", { body: { kind: "quest", code: "D03" } }),
]);
const awarded = [c1, c2].map((reply) => Number(reply.data.xp ?? 0));
check("concurrent duplicate claims both return 200 without errors", c1.status === 200 && c2.status === 200, [c1.status, c2.status]);
check("concurrent duplicate claims award XP only once", awarded.reduce((sum, value) => sum + value, 0) === 5 && c1.data.totalXp === 5 && c2.data.totalXp === 5, { awarded, t1: c1.data.totalXp, t2: c2.data.totalXp });
check("exactly one concurrent claim is non-duplicate", [c1.data.duplicate, c2.data.duplicate].filter((value) => value === false).length === 1, [c1.data.duplicate, c2.data.duplicate]);

const [r1, r2] = await Promise.all([
  concurrent.call("/api/moderation/reports", { body: { targetPublicId, category: "other", description: "Concurrent report one for the same target and category." } }),
  concurrent.call("/api/moderation/reports", { body: { targetPublicId, category: "other", description: "Concurrent report two for the same target and category." } }),
]);
const reportStatuses = [r1.status, r2.status].sort();
check("concurrent duplicate reports create no server error", reportStatuses.every((value) => value === 201 || value === 409 || value === 429), reportStatuses);
check("concurrent duplicate reports keep exactly one open report", concurrencyReportCount(await center()) === 1, reportStatuses);
function concurrencyReportCount(data: Awaited<ReturnType<typeof center>>) {
  return data.reports.filter((report) => report.reporterEmail === "concurrent@zora.test" && report.category === "other" && report.status === "open").length;
}
centerData = await center();
const concurrentUser = centerData.users.find((user) => user.email === "concurrent@zora.test");
check("concurrent user XP total is single reward", concurrentUser?.xp === 5, concurrentUser?.xp);
check("concurrent user is not suspended", concurrentUser?.moderationStatus === "active", concurrentUser?.moderationStatus);
const duplicateClaimEvents = centerData.events.filter((event) => event.kind === "duplicate_xp_reward" && event.email === "bot@zora.test");
check("duplicate XP farming signal was recorded", duplicateClaimEvents.length >= 1, duplicateClaimEvents.length);

/* ------------------------------------------------------------------ */
/* Audit completeness and admin controls                                */
/* ------------------------------------------------------------------ */
centerData = await center();
const actions = new Set(centerData.audit.map((row) => row.action));
for (const action of [
  "moderation.warning_issued",
  "moderation.auto_suspend",
  "moderation.appeal_rejected",
  "moderation.appeal_approved",
  "moderation.suspend",
  "moderation.restore",
  "moderation.report_dismissed",
]) {
  check(`audit log contains ${action}`, actions.has(action), [...actions]);
}
check("every moderation audit row records a reason", centerData.audit.filter((row) => row.action.startsWith("moderation.")).every((row) => row.reason.length >= 3));
check("every admin-origin moderation audit row records the admin id", centerData.audit.filter((row) => row.action.startsWith("moderation.") && row.adminEmail !== null).length >= 6 && centerData.audit.some((row) => row.action === "moderation.restore" && row.adminEmail === "admin@zora.test"), centerData.audit.length);
const adminSearch = await admin.call(`/api/admin?section=moderation&search=target@zora.test`);
check("admin user search filters accounts", adminSearch.status === 200 && (adminSearch.data.users as { email: string }[]).length === 1 && (adminSearch.data.users as { email: string }[])[0].email === "target@zora.test");
const searchXp = await admin.call("/api/admin?section=moderation&search=normal@zora.test");
const normalUserRow = (searchXp.data.users as { email: string; xp: number; riskScore: number }[])[0];
check("admin inspects a user with XP and risk data", normalUserRow?.email === "normal@zora.test" && typeof normalUserRow.xp === "number" && typeof normalUserRow.riskScore === "number", normalUserRow);

centerData = await center();
const botWarning = centerData.warnings.find((warning) => warning.userId === botId && warning.status === "active" && warning.strikeNumber === 1);
const revokeWarning = await adminAction({ action: "warn.revoke", warningId: botWarning!.id, reason: "First warning replaced by the reviewed incident." });
check("admin can revoke a single warning", revokeWarning.status === 200 && revokeWarning.data.revoked === true && revokeWarning.data.warningCount === 3, revokeWarning.data);
const resetWarnings = await adminAction({ action: "warn.reset", userId: botId, reason: "Warnings cleared after successful appeal review." });
check("admin can reset warning counts", resetWarnings.status === 200 && resetWarnings.data.warningCount === 0 && resetWarnings.data.status === "active", resetWarnings.data);
const botAfterReset = await moderationOf(bot);
check("reset warnings leaves the restored account active", botAfterReset.status === "active" && botAfterReset.warningCount === 0, botAfterReset);
const actionWithoutReason = await adminAction({ action: "warn", userId: targetId, reason: "" });
check("moderation actions require a reason", actionWithoutReason.status === 400, actionWithoutReason.data);

/* ------------------------------------------------------------------ */
/* Scenario 15 (final pass): existing features still work               */
/* ------------------------------------------------------------------ */
const finalRoutes = await Promise.all(["/login", "/learn", "/leaderboard", "/community", "/world-hunters"].map((route) => normal.call(route)));
check("existing pages still return 200 after the moderation pass", finalRoutes.every((reply) => reply.status === 200), finalRoutes.map((reply) => reply.status));
const normalProgressFinal = await normal.call("/api/progress");
check("normal progress still loads", normalProgressFinal.status === 200 && normalProgressFinal.data.signedIn === true);
const normalClaimFinal = await normal.call("/api/rpg/claim", { body: { kind: "quest", code: "D04" } });
check("normal reward claim still works", normalClaimFinal.status === 200 && normalClaimFinal.data.ok === true, normalClaimFinal.data);
const profileSave = await normal.call("/api/me", { method: "PATCH", body: { displayName: "Normal Learner" } });
check("profile update still works", profileSave.status === 200 && profileSave.data.ok === true, profileSave.data);
const leaderboardFinal = await normal.call("/api/leaderboard");
check("leaderboard still returns rows", leaderboardFinal.status === 200 && Array.isArray(leaderboardFinal.data.rows));
const adminUsers = await admin.call("/api/admin?section=users");
check("existing admin users list still works", adminUsers.status === 200 && Array.isArray(adminUsers.data.users));
const release = await adminAction({ action: "restore", userId: (await moderationOf(attacker)) && (await center()).users.find((user) => user.email === "attacker@zora.test")!.id, reason: "Security review completed." });
check("admin can restore an account suspended by anti-cheat", release.status === 200 && release.data.restored === true, release.data);

console.log(`\n${passed}/${passed + failures.length} moderation flow checks passed.`);
if (failures.length > 0) {
  console.error(`Failures: ${failures.join("; ")}`);
  process.exit(1);
}
