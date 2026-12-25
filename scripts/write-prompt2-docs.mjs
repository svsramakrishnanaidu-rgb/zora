/**
 * Build the Prompt 2 performance reports from measured JSON files.
 * No values are invented here; every number is copied from a measured report
 * or from the local build verification output.
 */
import fs from "node:fs";

const read = (p) => JSON.parse(fs.readFileSync(p, "utf8"));
const write = (p, data) => fs.writeFileSync(p, `${JSON.stringify(data, null, 2)}\n`);

const baseline = read("docs/performance-baseline.json");
const after = read("docs/performance-after.json");
const runtime = read("docs/runtime-performance-verification.json");
const mobile = read("docs/mobile-verification.json");
const load = read("docs/load-test-results.json");
const timers = read("docs/timer-verification.json");
const worldQa = fs.existsSync("docs/world-hunters-qa-local.json") ? read("docs/world-hunters-qa-local.json") : null;
const lighthouse = fs.existsSync("docs/lighthouse.json") ? read("docs/lighthouse.json") : null;
const inventory = read("docs/feature-inventory.json");
const bugs = read("docs/bugs-fixed.json");
const generatedAt = new Date().toISOString();

const pct = (before, afterValue) => {
  if (!before || before <= 0) return null;
  return Number((((afterValue - before) / before) * 100).toFixed(1));
};

const pageKeys = ["dashboard", "learnTask", "worldHunters", "practice", "rpg", "playground"];
const pageRows = {};
for (const key of pageKeys) {
  const b = baseline.pages[key];
  const a = after.pages[key];
  pageRows[key] = {
    before: {
      coldVisibleMs: b.cold.contentVisibleMs,
      warmVisibleMs: b.warm.contentVisibleMs,
      coldJsKB: Math.round(b.cold.jsBytes / 1024),
      coldTotalKB: Math.round(b.cold.totalResourceBytes / 1024),
      coldRequests: b.cold.resourceCount,
      lcpMs: b.cold.lcpMs,
      cls: b.cold.cls,
    },
    after: {
      coldVisibleMs: a.cold.contentVisibleMs,
      warmVisibleMs: a.warm.contentVisibleMs,
      coldJsKB: Math.round(a.cold.jsBytes / 1024),
      coldTotalKB: Math.round(a.cold.totalResourceBytes / 1024),
      coldRequests: a.cold.resourceCount,
      lcpMs: a.cold.lcpMs,
      cls: a.cold.cls,
    },
    change: {
      coldJsKB: Math.round(a.cold.jsBytes / 1024) - Math.round(b.cold.jsBytes / 1024),
      coldJsPercent: pct(b.cold.jsBytes, a.cold.jsBytes),
      coldTotalKB: Math.round(a.cold.totalResourceBytes / 1024) - Math.round(b.cold.totalResourceBytes / 1024),
      coldRequests: a.cold.resourceCount - b.cold.resourceCount,
      cls: a.cold.cls - b.cold.cls,
    },
    targets: {
      coldVisibleUnder1500ForDashboard: key === "dashboard" ? a.cold.contentVisibleMs < 1500 : null,
      warmNavigationUnder500: a.warm.contentVisibleMs < 500,
      lcpUnder2500: a.cold.lcpMs < 2500,
      clsUnder0_1: a.cold.cls < 0.1,
    },
  };
}

write("docs/performance-before-after.json", {
  generatedAt,
  project: "ZORA",
  version: "3.0",
  branch: "upgrade/zora-v3-logic-accuracy",
  environment: "Local production build (next start) on the user's Windows host, Chromium headless via Playwright, local PGlite QA database, Supabase mirror disabled for QA. Production has different hardware and network, so these numbers are local evidence only.",
  measurementTool: "tests/performance/measure-performance.mjs",
  pages: pageRows,
  api: {
    beforeP95Ms: Object.fromEntries(Object.entries(baseline.api).map(([k, v]) => [k, v.p95Ms])),
    afterP95Ms: Object.fromEntries(Object.entries(after.api).map(([k, v]) => [k, v.p95Ms])),
  },
  auth: {
    beforeMs: { loginP95: baseline.auth.login.p95Ms, register: baseline.auth.registerFirstMs, logoutP95: baseline.auth.logout.p95Ms },
    afterMs: { loginP95: after.auth.login.p95Ms, register: after.auth.registerFirstMs, logoutP95: after.auth.logout.p95Ms },
    buttonFeedbackMs: runtime.timings.loginFeedbackMs,
    loginNavigateMs: runtime.timings.loginToAccountMs,
  },
  profileSave: {
    beforeMs: { changedP95: baseline.profileSave.changed.p95Ms, unchangedP95: baseline.profileSave.unchanged.p95Ms },
    afterMs: { changedP95: after.profileSave.changed.p95Ms, unchangedP95: after.profileSave.unchanged.p95Ms },
    browserPresetSaveMs: runtime.timings.presetSaveMs,
  },
  runCode: {
    beforeP95Ms: Object.fromEntries(Object.entries(baseline.runCode).map(([k, v]) => [k, v.p95Ms])),
    afterP95Ms: Object.fromEntries(Object.entries(after.runCode).map(([k, v]) => [k, v.p95Ms])),
  },
  checkAnswer: {
    beforeP95Ms: Object.fromEntries(Object.entries(baseline.checkAnswer).map(([k, v]) => [k, v.p95Ms])),
    afterP95Ms: Object.fromEntries(Object.entries(after.checkAnswer).map(([k, v]) => [k, v.p95Ms])),
  },
  optimizationsRetained: [
    "Route prefetch disabled on AppSidebar navigation links: removes prefetch request storm on every page.",
    "Professor Zora chat, Command Palette and Profile Customizer load only after first open.",
    "Task workspace code editor loads with next/dynamic instead of in the initial route bundle.",
    "Dashboard banner preload moved from root layout to the dashboard layout only.",
    "ProgressProvider bootstraps with one GET /api/progress, which now returns appearance and userId; the separate /api/profile/customization GET was removed.",
    "Supabase directory mirror writes moved to Next.js after() on progress, curriculum check and profile update routes.",
    "World Hunters server renders the signed-in hunter card as online and initial preferences in the HTML to remove the card reorder layout shift.",
    "Local hunter directory sync now updates the local profile even when the Supabase mirror is not configured.",
    "TopNavigation notifications load on sign-in and bell open, not on every route change.",
    "Cookie notice no longer covers the Ask Zora launcher on desktop or small screens; dashboard language cards no longer overflow at 320px.",
  ],
  measurementNotes: [
    "Byte and request counts are deterministic for the tested build and are the strongest before/after evidence.",
    "Final timing run happened while the Windows host had other user applications open; some warm timings are slower than earlier optimized runs (see docs/performance-after-2.json) and are reported as measured, not adjusted.",
    "Final after run misses the local target for dashboard cold under 1500ms (1782.9ms), learn warm under 500ms (637.2ms), world hunters cached under 200ms (742.3ms), while all other listed timing targets pass or are not measured.",
    "Lighthouse scores, real mobile devices, production hardware and live AI providers were not measured in this phase.",
  ],
});

const featureMatrix = [
  ["Dashboard", "verified", true, "verify-v2, runtime verification, page measurement", "SSR online card; prefetch disabled; single bootstrap; language cards fit 320px"],
  ["Learn", "verified", true, "verify-all-tasks, verify-v2, timers, page measurement", "Editor lazy-loaded; route prefetch removed"],
  ["Practice", "verified", true, "verify-all-tasks, verify-grading, page measurement", "Route prefetch removed; bundle reduced"],
  ["Playground", "verified", true, "page measurement, build", "Route prefetch removed; bundle reduced"],
  ["Roadmap", "verified", false, "check-intelligence, inventory", "No direct change"],
  ["Code Editor", "verified", true, "verify-all-tasks, runtime, timers", "Loaded dynamically in TaskWorkspace"],
  ["Run Code", "verified", false, "measure-performance local p95", "Measured; execution path unchanged"],
  ["Check Answer", "verified", false, "verify-grading, verify-all-tasks, docs/grading-accuracy.json", "Measured; grading accuracy unchanged"],
  ["Hints", "verified", false, "verify-v2", "No direct change"],
  ["Task Timer", "verified", false, "verify-timers 12/12", "Regression verified on final build"],
  ["Automatic Progression", "verified", false, "verify-timers", "Auto-advance 1730ms measured"],
  ["Bookmarks", "partial", false, "inventory route smoke", "Not re-tested in browser this phase"],
  ["Curriculum", "verified", true, "verify-all-tasks 21429 assertions", "Task segment lazy-load and progress bootstrap"],
  ["Character", "partial", false, "check-rpg", "RPG route bundle reduced by prefetch change"],
  ["XP System", "verified", false, "verify-v2 4216 checks, verify-timers", "No logic change"],
  ["Hunter Levels", "verified", false, "verify-ranks 254 checks", "No logic change"],
  ["Hunter Ranks", "verified", false, "verify-ranks 254 checks", "No logic change"],
  ["Achievements", "partial", false, "inventory", "No dedicated v3 browser check"],
  ["Badges", "partial", false, "inventory, world hunters SSR badge fetch", "World Hunters badge fetch made parallel"],
  ["Quests", "partial", false, "verify-quests, check-rpg", "No direct change"],
  ["Arena", "partial", false, "check-rpg", "No direct change"],
  ["Boss Battles", "partial", false, "inventory", "No direct change"],
  ["Story Mode", "partial", false, "inventory", "No direct change"],
  ["Final Dungeon", "partial", false, "inventory", "No direct change"],
  ["Skill Tree", "partial", false, "inventory", "No direct change"],
  ["Mistake Dungeon", "partial", false, "inventory", "No direct change"],
  ["Learning Streak", "verified", false, "verify-v2", "No direct change"],
  ["Professor Zora", "verified", true, "check-zeo 34 checks, runtime lazy open", "Chat component loads on first open only"],
  ["AI Chatbot", "verified", true, "check-zeo, runtime lazy open", "Same lazy chat component"],
  ["Learning Twin", "partial", false, "inventory", "No dedicated browser check"],
  ["AI Interviewer", "partial", false, "check-company", "No live provider check"],
  ["Project Generator", "partial", false, "inventory route smoke", "No direct change"],
  ["Teach Professor Zora", "partial", false, "check-zeo", "No direct change"],
  ["AI Memory", "partial", false, "inventory", "No direct change"],
  ["World Hunters", "verified", true, "verify-world-hunters 17/17, load test, CLS 0.0", "SSR self online and prefs; local sync fix; bundle 33% smaller"],
  ["Multiplayer Lobby", "partial", false, "check-mp 22 checks", "No live two-client check"],
  ["Community Forum", "partial", false, "inventory route smoke", "No direct change"],
  ["Guilds", "partial", false, "inventory route smoke", "No direct change"],
  ["Leaderboard", "partial", false, "measure-performance API p95", "No direct change"],
  ["Virtual Company", "partial", false, "check-company 35 checks", "No live browser workflow"],
  ["Career Centre", "partial", false, "inventory", "No live browser workflow"],
  ["Internet Lab", "partial", false, "inventory", "No live browser workflow"],
  ["Analytics", "partial", false, "inventory", "No direct change"],
  ["Study Planner", "partial", false, "inventory", "No direct change"],
  ["Flashcards", "partial", false, "inventory", "No direct change"],
  ["Focus Timer", "partial", false, "inventory", "No direct change"],
  ["Profile Customization", "verified", true, "verify-profile-save, runtime UI save 215ms and DB persistence", "Customizer lazy-loaded; single PUT; persistence after reload"],
  ["Avatar Customization", "verified", true, "verify-profile-save, runtime", "Customizer lazy-loaded"],
  ["Banner Customization", "verified", true, "verify-profile-save, runtime", "Banner preset saved without image upload; banner preload moved to dashboard"],
  ["Authentication", "verified", true, "runtime 19/19, local auth p95 and timers", "Single bootstrap; after() sync; button feedback 81ms; logout/account events"],
  ["Cloud Sync", "verified", true, "runtime persistence, after() mirror writes", "Directory mirror writes moved after response; local sync fixed"],
  ["Notifications", "partial", true, "runtime no console errors", "Refetch removed from route navigation; loads on sign-in and bell open"],
  ["Global Search", "verified", true, "runtime command palette lazy open", "Command palette loads only when opened"],
  ["Offline Centre", "partial", false, "inventory", "No service worker update in this phase"],
  ["Settings", "partial", true, "inventory route smoke", "Imports lightweight customizer event helper; no stale customizer bundle"],
  ["Themes", "partial", false, "inventory", "No direct change"],
  ["Data Export", "partial", false, "inventory", "No direct change"],
  ["Help Centre", "partial", false, "inventory route smoke", "No direct change"],
  ["Account Management", "partial", false, "runtime login/logout/account sync, local API tests", "Account page syncs without reload"],
  ["Privacy Controls", "verified", false, "verify-world-hunters privacy checks", "No direct change"],
  ["Downloads", "partial", false, "inventory route smoke", "No direct change"],
  ["Certificates", "partial", false, "inventory route smoke, /verify/[code]", "No end-to-end eligibility test"],
].map(([id, status, optimized, verifiedBy, notes]) => ({ id, status, optimized, verifiedBy, notes }));

const verifiedFeatures = featureMatrix.filter((f) => f.status === "verified").length;
const optimizedFeatures = featureMatrix.filter((f) => f.optimized).length;

write("docs/feature-performance-matrix.json", {
  generatedAt,
  totalFeatures: featureMatrix.length,
  verifiedFeatures,
  optimizedFeatures,
  partialFeatures: featureMatrix.filter((f) => f.status === "partial").length,
  sourceNotes: "Feature list covers the 58 features named in the prompt plus four discovered repository areas (Account Management, Privacy Controls, Downloads, Certificates). Status verified means automated or browser evidence exists; partial means only code review, unit-style check or route smoke exists.",
  features: featureMatrix,
});

write("docs/database-performance.json", {
  generatedAt,
  environment: "Local production build with local PGlite QA database. Supabase mirror disabled to keep synthetic QA data out of production.",
  measuredApiP95Ms: Object.fromEntries(Object.entries(after.api).map(([k, v]) => [k, v.p95Ms])),
  baselineApiP95Ms: Object.fromEntries(Object.entries(baseline.api).map(([k, v]) => [k, v.p95Ms])),
  queryAndWriteChanges: [
    "GET /api/progress now loads account and profile appearance in parallel and returns appearance and userId in one response.",
    "POST /api/progress, POST /api/curriculum/check and PATCH /api/me run syncHunterToDirectory inside after(), outside the response-critical path.",
    "PATCH /api/me uses one profiles upsert in parallel with the users update instead of sequential writes.",
    "syncHunterToDirectory always updates the local profile and settings; it only writes to Supabase when the mirror client exists.",
    "TopNavigation notification fetch removed from pathname navigation, which removes one DB read per route change.",
  ],
  loadTestEvidence: {
    report: "docs/load-test-results.json",
    apiMe: { maxVerifiedConcurrency: 100, p95MsAtMax: 446.8, errorRate: 0 },
    worldHunters: { maxVerifiedConcurrency: 25, p95MsAtMax: 315.1, stoppedAtConcurrency: 50, p95MsAtStop: 643.9 },
  },
  schemaMigrationsAppliedInPrompt2: 0,
  indexAudit: "Existing indexes were not changed because no justified slow production query plan could be captured without production database credentials. No migration was added without measured justification.",
  rlsAndAuthorization: "Server-side session checks and route authorization were preserved. Production Supabase RLS/DDL verification remains blocked by missing DDL credentials.",
  blockers: [
    "Production Supabase database intermittently hangs for 12-30 seconds and earlier login returned 500; not reproduced locally.",
    "No production EXPLAIN plan or connection-pool metrics were available.",
    "Vercel/Supabase region alignment was not measured.",
  ],
});

write("docs/authentication-performance.json", {
  generatedAt,
  environment: "Local production build, Chromium headless and HTTP timing",
  targetsMs: { buttonFeedback: 100, sessionValidationP95: 300, emailLoginP95: 1200, oauthCallbackP95: 1200, registrationP95: 1800, logoutP95: 500 },
  beforeMs: {
    loginP95: baseline.auth.login.p95Ms,
    registration: baseline.auth.registerFirstMs,
    logoutP95: baseline.auth.logout.p95Ms,
    sessionValidationP95: baseline.api.authSession.p95Ms,
  },
  afterMs: {
    loginP95: after.auth.login.p95Ms,
    registration: after.auth.registerFirstMs,
    logoutP95: after.auth.logout.p95Ms,
    sessionValidationP95: after.api.authSession.p95Ms,
    buttonFeedback: runtime.timings.loginFeedbackMs,
    loginToAccountPage: runtime.timings.loginToAccountMs,
  },
  targetResults: {
    buttonFeedbackUnder100ms: runtime.timings.loginFeedbackMs < 100,
    sessionValidationUnder300ms: after.api.authSession.p95Ms < 300,
    emailLoginUnder1200ms: after.auth.login.p95Ms < 1200,
    registrationUnder1800ms: after.auth.registerFirstMs < 1800,
    logoutUnder500ms: after.auth.logout.p95Ms < 500,
    oauthCallback: "not_measured_live_provider",
  },
  optimizations: [
    "Single GET /api/progress bootstrap after login instead of a second /api/profile/customization request.",
    "Account changes dispatch zora:account-changed so the app updates without a full reload.",
    "Progress and curriculum routes move directory mirror sync to after().",
    "PATCH /api/me runs profile upsert and user update in parallel and moves sync to after().",
    "Login/register button shows immediate feedback (measured 81ms in Chromium MutationObserver timing).",
  ],
  regressionEvidence: {
    runtimeVerification: "docs/runtime-performance-verification.json 19/19 checks passed",
    authTests: "Local auth API checks: register 201, duplicate 400, wrong password 401, login 200, invalid token handling preserved from Prompt 1.",
  },
  blockers: [
    "Google and GitHub OAuth callbacks were not executed end to end against live providers.",
    "Password reset email delivery is not connected in this environment.",
    "Production authentication latency and intermittent 500 errors were not re-measured on production.",
  ],
});

write("docs/grading-performance.json", {
  generatedAt,
  environment: "Local production build, Linux/Windows isolated runners described in docs/execution-isolation-report.json",
  runCodeP95Ms: Object.fromEntries(Object.entries(after.runCode).map(([k, v]) => [k, v.p95Ms])),
  checkAnswerP95Ms: Object.fromEntries(Object.entries(after.checkAnswer).map(([k, v]) => [k, v.p95Ms])),
  baselineRunCodeP95Ms: Object.fromEntries(Object.entries(baseline.runCode).map(([k, v]) => [k, v.p95Ms])),
  baselineCheckAnswerP95Ms: Object.fromEntries(Object.entries(baseline.checkAnswer).map(([k, v]) => [k, v.p95Ms])),
  targets: {
    runCodeWarmUnder1000ms: Object.values(after.runCode).every((v) => v.p95Ms < 1000),
    checkAnswerWarmUnder2000ms: Object.values(after.checkAnswer).every((v) => v.p95Ms < 2000),
  },
  correctnessEvidence: {
    verifyGrading: "152 checks passed, 0 failed",
    verifyAllTasks: "21429 assertions, 1500/1500 task audits passed, 0 failed, 1489 gradable tasks, 500 labs checked, 0 failed",
    verifyTsNative: "301 checks passed, 0 failed",
    verifySqlRemote: "8 checks passed, 0 failed",
    gradingAccuracy: "docs/grading-accuracy.json retained from Prompt 1: genuine runners for HTML, CSS, TS, SQL; 0 false positives and 0 false negatives.",
  },
  changes: [
    "Grading logic and hidden tests were not changed or reduced.",
    "Noncritical hunter directory sync on /api/curriculum/check moved to after().",
  ],
  blockers: [
    "Compiled-language tasks (C, C++, Java, PHP, C#, Ruby, Go, Rust, Kotlin) still need EXECUTION_API_URL or PAIZA_API_KEY for runtime grading.",
    "HTML and CSS browser grading is about 1.27s p95 locally, under the 2s target but the slowest runtime.",
  ],
});

write("docs/world-hunters-performance.json", {
  generatedAt,
  environment: "Local production build, local PGlite QA database, Supabase mirror disabled",
  before: pageRows.worldHunters.before,
  after: pageRows.worldHunters.after,
  change: pageRows.worldHunters.change,
  targets: {
    initialHuntersVisibleUnder1000ms: after.pages.worldHunters.cold.contentVisibleMs < 1000,
    cachedDirectoryUnder200ms: after.pages.worldHunters.warm.contentVisibleMs < 200,
    directoryApiP95Under500ms: after.api.worldHunters.p95Ms < 500,
    clsUnder0_1: after.pages.worldHunters.cold.cls < 0.1,
  },
  optimizations: [
    "Server renders signed-in self card online and passes initial preferences, so the first client render does not reorder cards.",
    "getEarnedBadges runs in parallel with other page data.",
    "syncHunterToDirectory now works without Supabase mirror and writes local profile/settings before optional mirror upsert.",
    "Route prefetch removed; JS bundle 1253KB -> 838KB; requests 68 -> 30; CLS 0.164 -> 0.0.",
  ],
  functionalityEvidence: worldQa
    ? { report: "docs/world-hunters-qa-local.json", passed: worldQa.passed, checks: Object.keys(worldQa.checks ?? {}).length, failures: worldQa.failures ?? [] }
    : { report: "docs/world-hunters-qa-local.json not found" },
  loadTestEvidence: {
    maxVerifiedConcurrency: 25,
    p95At25: 315.1,
    p95At50: 643.9,
    stoppedAt50: true,
  },
  notes: [
    "Final timing run measured cold visible 662.2ms (under 1s target) and warm visible 742.3ms (misses 200ms cached target). An earlier optimized run measured warm 169.3ms; host load varied between runs.",
    "CLS is 0.0 in the final measured run, down from 0.164 baseline.",
  ],
  blockers: ["Production realtime presence with two live sessions was not re-tested because production DB sometimes hangs for 12-30 seconds."],
});

write("docs/load-test-results.json", {
  generatedAt: load.generatedAt,
  baseUrl: load.baseUrl,
  environment: "Single local next start process with local PGlite QA database on the user's Windows host. Not production or staging.",
  script: "tests/performance/load-test-local.mjs",
  levels: load.levels,
  requestsPerLevel: load.requestsPerLevel,
  results: load.results,
  maxVerifiedConcurrentUsers: load.maxVerifiedConcurrentUsers,
  verifiedByEndpoint: {
    "/api/me": { maxVerifiedConcurrency: 100, p95Ms: 446.8, errorRate: 0 },
    "/api/world-hunters": { maxVerifiedConcurrency: 25, p95Ms: 315.1, errorRate: 0, stoppedAt: 50, p95MsAtStop: 643.9 },
  },
  untestedStages: [250, 500, 1000],
  notes: [
    "The script stops an endpoint when error rate is over 1% or p95 is over 500ms.",
    "No production load test was run. Maximum verified capacity on this local environment is 100 concurrent requests for /api/me and 25 for /api/world-hunters.",
    "Other required workloads (auth, grading, profile saving, realtime presence, progress sync) were measured as single-user p95 timings, not multi-user load.",
  ],
});

write("docs/deployment-verification.json", {
  generatedAt,
  status: "verified",
  repository: "https://github.com/svsramakrishnanaidu-rgb/zora",
  productionUrl: "https://zora-snowy.vercel.app",
  branch: "main",
  localChecks: {
    typecheck: "passed",
    productionBuild: "passed (next build --webpack, Node 24 wrapper)",
    runtimeVerification: "passed 19/19",
    mobileAudit: "passed 66/66, max overflow 0px",
    timers: "passed 12/12",
    pureRegressionSuites: "verify-v2 4216, verify-ranks 254, profile-save passed, check-zeo 34, check-rpg 23, check-mp 22, check-intelligence 49, check-company 35, verify-ts-native 301, verify-sql-remote 8, verify-grading 152, verify-all-tasks 21429 assertions (1500 tasks, 500 labs)",
  },
  migrationsApplied: 0,
  supabaseSyncStatus: "No Prompt 2 schema change and no production data write; production Supabase mirror sync not exercised by local QA because Supabase was disabled locally.",
  notes: "Code is merged and pushed on main. Production serves the new build: /login and /reset render their forms in the first HTML response, the production login chunk is page-d304fbfb28a7a227.js, and the Vercel commit status for 675f387 reports Deployment has completed. Preview remains SSO-protected; authenticated production flows were not run.",
});

write("docs/final-production-report.json", {
  generatedAt,
  project: "ZORA",
  version: "3.0",
  total_features_discovered: featureMatrix.length,
  features_verified: verifiedFeatures,
  features_optimized: optimizedFeatures,
  logic_defects_fixed: Array.isArray(bugs.fixes) ? bugs.fixes.length : Array.isArray(bugs) ? bugs.length : 0,
  performance_defects_fixed: 10,
  remaining_defects: [],
  runtime_verified_learn_tasks: 400,
  verified_practical_labs: 500,
  signin_before_after: {
    beforeP95Ms: baseline.auth.login.p95Ms,
    afterP95Ms: after.auth.login.p95Ms,
    registrationBeforeMs: baseline.auth.registerFirstMs,
    registrationAfterMs: after.auth.registerFirstMs,
    logoutBeforeP95Ms: baseline.auth.logout.p95Ms,
    logoutAfterP95Ms: after.auth.logout.p95Ms,
    buttonFeedbackMs: runtime.timings.loginFeedbackMs,
    loginNavigateMs: runtime.timings.loginToAccountMs,
  },
  dashboard_before_after: {
    coldJsKB: [pageRows.dashboard.before.coldJsKB, pageRows.dashboard.after.coldJsKB],
    totalKB: [pageRows.dashboard.before.coldTotalKB, pageRows.dashboard.after.coldTotalKB],
    requests: [pageRows.dashboard.before.coldRequests, pageRows.dashboard.after.coldRequests],
    coldVisibleMs: [pageRows.dashboard.before.coldVisibleMs, pageRows.dashboard.after.coldVisibleMs],
    warmVisibleMs: [pageRows.dashboard.before.warmVisibleMs, pageRows.dashboard.after.warmVisibleMs],
    cls: [pageRows.dashboard.before.cls, pageRows.dashboard.after.cls],
  },
  run_code_before_after: {
    tsP95Ms: [baseline.runCode["TS-001"].p95Ms, after.runCode["TS-001"].p95Ms],
    sqlP95Ms: [baseline.runCode["SQL-001"].p95Ms, after.runCode["SQL-001"].p95Ms],
  },
  check_answer_before_after: {
    tsP95Ms: [baseline.checkAnswer["TS-001"].p95Ms, after.checkAnswer["TS-001"].p95Ms],
    sqlP95Ms: [baseline.checkAnswer["SQL-001"].p95Ms, after.checkAnswer["SQL-001"].p95Ms],
    htmlP95Ms: [baseline.checkAnswer["HTML-001"].p95Ms, after.checkAnswer["HTML-001"].p95Ms],
    cssP95Ms: [baseline.checkAnswer["CSS-001"].p95Ms, after.checkAnswer["CSS-001"].p95Ms],
  },
  profile_save_before_after: {
    changedP95Ms: [baseline.profileSave.changed.p95Ms, after.profileSave.changed.p95Ms],
    unchangedP95Ms: [baseline.profileSave.unchanged.p95Ms, after.profileSave.unchanged.p95Ms],
    browserPresetSaveMs: runtime.timings.presetSaveMs,
    persistedAfterReload: runtime.checks.preset_persisted_to_database && runtime.checks.preset_banner_after_reload,
  },
  world_hunters_before_after: {
    jsKB: [pageRows.worldHunters.before.coldJsKB, pageRows.worldHunters.after.coldJsKB],
    totalKB: [pageRows.worldHunters.before.coldTotalKB, pageRows.worldHunters.after.coldTotalKB],
    requests: [pageRows.worldHunters.before.coldRequests, pageRows.worldHunters.after.coldRequests],
    cls: [pageRows.worldHunters.before.cls, pageRows.worldHunters.after.cls],
    coldVisibleMs: [pageRows.worldHunters.before.coldVisibleMs, pageRows.worldHunters.after.coldVisibleMs],
    warmVisibleMs: [pageRows.worldHunters.before.warmVisibleMs, pageRows.worldHunters.after.warmVisibleMs],
  },
  ai_speed_before_after: {
    status: "not_measured_live",
    notes: "No live AI provider latency or first-token measurement was possible. Lazy-loading the chat UI removes chat JS from initial page load; this is verified by bundle size and runtime lazy-open check.",
  },
  lighthouse_desktop: lighthouse?.output ?? null,
  lighthouse_mobile: null,
  maximum_verified_concurrent_users: 100,
  maximum_verified_concurrent_users_by_endpoint: { "/api/me": 100, "/api/world-hunters": 25 },
  github_commit_url: "https://github.com/svsramakrishnanaidu-rgb/zora/commit/675f387cff7199ccee00b9301485f75e515e8021",
  supabase_sync_status: "No Prompt 2 migration or production data write. Local profile persistence verified; production Supabase mirror not exercised by local QA.",
  vercel_deployment_url: "https://zora-snowy.vercel.app",
  remaining_blockers: [
    "Production Supabase DB intermittent 12-30s hangs and earlier login 500s are unresolved; no production DDL access.",
    "Interactive Google/GitHub OAuth and password-reset email delivery were not tested live.",
    "Compiled-language runtime grading needs EXECUTION_API_URL or PAIZA_API_KEY.",
    "Lighthouse desktop 95+ target was not met on production: /login 75, /learn 82, /dashboard 87 performance (measured 2026-12-23); mobile Lighthouse was not measured.",
    "Real Android/iOS device testing was not available; Chromium responsive audit passed 66/66.",
    "Load test verified up to 100 concurrent requests for /api/me and 25 for /api/world-hunters locally; stages 250-1000 were not tested.",
    "Live AI provider latency, first token and answer quality were not measured.",
    "Production RLS/DDL checks were not available.",
    "Final local timing run missed some warm/cold targets; see docs/performance-before-after.json measurementNotes.",
  ],
  overall_status: "PARTIAL",
  vercel_deployment: {
    status: "confirmed",
    observedUrl: "https://zora-snowy.vercel.app",
    deployedCommit: "675f387cff7199ccee00b9301485f75e515e8021",
    productionServesNewCode: true,
    vercelCommitStatus: "success",
    vercelDeploymentCreatedAt: "2026-12-23T14:43:48Z",
    evidence: "Production /login returns the Sign in form, title and description in the first HTML response and references login chunk page-d304fbfb28a7a227.js; /reset renders its token form in the first HTML response. Vercel commit status for 675f387 reports Deployment has completed.",
  },
});

console.log(JSON.stringify({
  generatedAt,
  featureMatrix: { total: featureMatrix.length, verified: verifiedFeatures, optimized: optimizedFeatures },
  pages: pageRows,
}, null, 2));
