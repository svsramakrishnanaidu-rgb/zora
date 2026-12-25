/** Pure checks for the company, review rules, certificates and internet lab. */
import { CAREER_LADDER, CERTIFICATE_RULES, careerFor, generateProject, reviewCode, resumeFrom, skillGaps, sprintFor } from "@/backend/company/index";
import { defaultLab, simulate, trafficSeries } from "@/backend/company/sim";
import type { Progress } from "@/packages/shared/types";
import { defaultV2 } from "@/packages/curriculum/v2/engine";

let pass = 0;
let fail = 0;
const check = (name: string, ok: boolean, extra = "") => {
  if (ok) pass += 1;
  else {
    fail += 1;
    console.error(`FAIL ${name}${extra ? ` — ${extra}` : ""}`);
  }
};

check("eight rungs", CAREER_LADDER.length === 8);
check("intern starts at zero", careerFor(0).current.id === "intern");
check("xp moves the rung", careerFor(600).current.id === "junior" && careerFor(600).next?.id === "developer");
check("top rung has no next", careerFor(20000).next === null);

const plan = generateProject("a small study planner for a class");
check("plan has requirements", plan.requirements.length >= 3);
check("plan has architecture", plan.architecture.length >= 2);
check("plan has schema tables", plan.schema.length >= 2);
check("plan has endpoints", plan.api.length >= 3);
check("plan has pages", plan.pages.length >= 2);
check("plan labels the generator", plan.generatedBy === "template");
const shop = generateProject("online shop with cart");
check("keyword changes the stack", shop.stack.some((item) => item.toLowerCase().includes("stripe")) || shop.requirements.some((item) => item.includes("paise")));

const clean = reviewCode({ code: "function add(a, b) {\n  return a + b;\n}\n// done", language: "javascript", title: "Add numbers" });
check("clean code has no blockers", clean.comments.every((item) => item.severity !== "blocker"));
const bad = reviewCode({ code: "var x = 1\nif (x == 1) { console.log(x) }\n", language: "javascript", title: "Check" });
check("var is a note", bad.comments.some((item) => item.text.includes("let or const")));
check("loose equality is a blocker", bad.comments.some((item) => item.severity === "blocker" && item.text.includes("===")));
check("blockers lower the score", bad.score < clean.score);
const empty = reviewCode({ code: "   ", language: "javascript", title: "Nothing" });
check("empty change is blocked", empty.score <= 50);

const progress = {
  version: 1, name: "T", path: "dsa",
  onboarding: { done: true, goal: "dsa", mode: "dsa", language: "javascript", developerClass: "explorer", assessment: { score: 0, total: 0, at: "" }, startedAt: "" },
  createdAt: "", wins: {}, drafts: {}, reflections: {}, attempts: {}, hints: {}, timeSpentSec: 0, streakCount: 0, streakDay: null,
  achievements: [], lessonsDone: {}, mistakes: [], reviews: {}, plans: {}, focus: [], notes: [], flashcards: [],
  prefs: { recommendations: true, persistHistory: true, voice: true, analytics: true },
  rpg: { avatar: { skin: 0, hair: 0, hairColor: 0, eyes: 0, outfit: 0, accessory: 0, aura: 0 }, title: null, playerClass: null, cosmetics: [], equipped: [], boss: {}, story: { seen: [], skipped: false }, arena: { survivalBest: 0, timeAttackBest: 0, reverseBest: 0 }, companion: null, serverXp: 0, claimed: [] },
  settings: { lang: "en", theme: "dark", reducedMotion: false, highContrast: false, editorFontSize: 14, gradeLanguage: "javascript" },   aiConsent: false,
  v2: defaultV2(),
} as Progress;
const tickets = sprintFor(progress);
check("sprint has tickets", tickets.length >= 5);
check("tickets use real quest codes", tickets.filter((item) => item.questCode).every((item) => /^[DW]\d{2}$/.test(item.questCode ?? "")));
check("board columns are known", tickets.every((item) => ["backlog", "doing", "review", "done"].includes(item.column)));

const foundation = CERTIFICATE_RULES.find((rule) => rule.id === "foundation")!;
check("foundation refuses empty evidence", foundation.requirement({ wins: 0, xp: 0, interviews: 0, reviewsPassed: 0, lessons: 0 }) === false);
check("foundation accepts real evidence", foundation.requirement({ wins: 5, xp: 250, interviews: 0, reviewsPassed: 0, lessons: 0 }) === true);
check("xp alone does not pass foundation", foundation.requirement({ wins: 0, xp: 5000, interviews: 0, reviewsPassed: 0, lessons: 0 }) === false);

const gaps = skillGaps({ accuracy: 0.5, independence: 0.8, retention: 0, efficiency: 0.4, consistency: 30 });
check("gaps cover five areas", gaps.length === 5);
check("gap advice exists", gaps.every((gap) => gap.advice.length > 10));
check("resume marks the profile as simulated", resumeFrom({ name: "A", wins: 1, xp: 50, level: 1, certificates: [], projects: 0, reviewsPassed: 2 }).includes("SIMULATED TRAINING PROFILE"));

const lab = defaultLab();
const base = simulate({ nodes: lab.nodes, links: lab.links, trafficRps: 500 });
check("basic lab is healthy", base.healthy, base.issues.join("; "));
check("database is the bottleneck", base.bottleneck?.label === "Database", String(base.bottleneck?.label));
check("capacity comes from the smallest node", base.capacity === 900, String(base.capacity));
const degraded = simulate({ nodes: lab.nodes, links: lab.links, trafficRps: 500, degradedId: "db1" });
check("degrade lowers capacity", degraded.capacity < base.capacity);
check("degrade raises latency", degraded.latencyMs > base.latencyMs);
const failed = simulate({ nodes: lab.nodes, links: lab.links, trafficRps: 500, failedId: "db1" });
check("failure removes the node", failed.issues.some((issue) => issue.includes("database")) || failed.capacity !== base.capacity);
const overload = simulate({ nodes: lab.nodes, links: lab.links, trafficRps: 5000 });
check("overload reports an issue", overload.issues.length > 0);
const scaled = simulate({ nodes: lab.nodes, links: lab.links, trafficRps: 500, replicas: { db1: 2 } });
check("replicas raise capacity", scaled.capacity > base.capacity);
const series = trafficSeries({ nodes: lab.nodes, links: lab.links, start: 100, growth: 1, steps: 6 });
check("traffic series grows", series[5].rps > series[0].rps);
check("series capacity is flat", series.every((row) => row.capacity === series[0].capacity));

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail === 0 ? 0 : 1);
