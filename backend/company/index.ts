import { QUESTS } from "@/packages/curriculum/quests/index";
import { WORLDS, rankFor } from "@/packages/shared/worlds";
import type { Progress } from "@/packages/shared/types";

/**
 * The company is a training simulation. It never claims to be a real employer.
 * Every role, sprint, review and certificate here is earned by practice.
 */
export const SIMULATION_NOTICE =
  "This company is a training simulation inside CodeQuest. It is not a real job, and the experience is not work history.";

export const CAREER_LADDER = [
  { id: "intern", title: "Intern", xp: 0, focus: "Read the ticket, ask clear questions, ship a small fix." },
  { id: "junior", title: "Junior Developer", xp: 500, focus: "Own one task at a time and write your own tests." },
  { id: "developer", title: "Software Developer", xp: 1500, focus: "Deliver a feature end to end with reviews." },
  { id: "senior", title: "Senior Developer", xp: 3000, focus: "Design small systems and unblock others." },
  { id: "lead", title: "Technical Lead", xp: 5000, focus: "Plan a sprint and keep quality high." },
  { id: "architect", title: "Software Architect", xp: 8000, focus: "Choose tradeoffs and write them down." },
  { id: "manager", title: "Engineering Manager", xp: 12000, focus: "Grow people and protect their focus." },
  { id: "principal", title: "Principal Engineer", xp: 18000, focus: "Set technical direction across teams." },
] as const;

export type RoleId = (typeof CAREER_LADDER)[number]["id"];

export function careerFor(xp: number): { current: (typeof CAREER_LADDER)[number]; next: (typeof CAREER_LADDER)[number] | null; remaining: number } {
  let current: (typeof CAREER_LADDER)[number] = CAREER_LADDER[0];
  for (const row of CAREER_LADDER) if (xp >= row.xp) current = row;
  const next = CAREER_LADDER.find((row) => row.xp > xp) ?? null;
  return { current, next, remaining: next ? next.xp - xp : 0 };
}

/* ------------------------------- Projects ------------------------------- */

export type ProjectPlan = {
  title: string;
  summary: string;
  requirements: string[];
  architecture: string[];
  stack: string[];
  schema: { table: string; columns: string[] }[];
  api: { method: string; path: string; purpose: string }[];
  pages: string[];
  learning: string[];
  dailyMission: string;
  weeklyMilestone: string;
  testing: string[];
  deploy: string[];
  /** Honest label: template output, optionally refined by Professor Zora. */
  generatedBy: "template";
};

const KEYWORDS: { match: RegExp; stack: string[]; extra: string[] }[] = [
  { match: /(shop|store|ecommerce|cart|order)/i, stack: ["Next.js", "PostgreSQL", "Stripe test mode"], extra: ["A cart must handle an empty cart and a removed item.", "Money is stored in integer paise, never in floating point."] },
  { match: /(chat|message|social|feed|comment)/i, stack: ["Next.js", "PostgreSQL", "Server-Sent Events"], extra: ["Messages need an author, a time and an owner check.", "A blocked user must not see or reach the blocker."] },
  { match: /(learn|course|quiz|school|study)/i, stack: ["Next.js", "PostgreSQL", "Drizzle"], extra: ["Progress is stored per learner and per lesson.", "A retry must not create a duplicate reward."] },
  { match: /(task|todo|kanban|project|board)/i, stack: ["Next.js", "PostgreSQL", "Drizzle"], extra: ["Every card belongs to exactly one column.", "Ordering must survive a reload."] },
  { match: /(finance|expense|budget|invoice|bank)/i, stack: ["Next.js", "PostgreSQL", "Zod"], extra: ["Amounts are integers in the smallest currency unit.", "Deleting a record must not delete its audit trail."] },
];

export function generateProject(description: string): ProjectPlan {
  const clean = description.trim().slice(0, 500) || "A small app that helps people finish one task a day.";
  const lower = clean.toLowerCase();
  const match = KEYWORDS.find((row) => row.match.test(lower));
  const stack = match?.stack ?? ["Next.js", "TypeScript", "PostgreSQL", "Drizzle", "Tailwind"];
  const extra = match?.extra ?? ["The first screen must work with one empty record.", "A failed request must show a clear message."];
  const name = clean.split(/[.!?]/)[0].slice(0, 60) || "Practice app";

  return {
    title: name,
    summary: `A practice build: ${clean}`,
    requirements: [
      "One user can create, read and update their own records.",
      "The app works with an empty database and one record.",
      "Every list has a clear empty state.",
      ...extra,
    ],
    architecture: [
      "Browser → Next.js route handlers → PostgreSQL",
      "One server module per feature; no business logic in components.",
      "A shared type file so the client and server agree on shapes.",
      "A single place for validation; never trust the request body.",
    ],
    stack,
    schema: [
      { table: "users", columns: ["id", "email", "name", "created_at"] },
      { table: "records", columns: ["id", "user_id", "title", "status", "created_at", "updated_at"] },
      { table: "events", columns: ["id", "record_id", "kind", "payload", "created_at"] },
    ],
    api: [
      { method: "GET", path: "/api/records", purpose: "List only the signed-in owner's records." },
      { method: "POST", path: "/api/records", purpose: "Create a record after validation." },
      { method: "PATCH", path: "/api/records/[id]", purpose: "Update one record; reject another owner." },
      { method: "DELETE", path: "/api/records/[id]", purpose: "Delete with a confirmation and an audit row." },
    ],
    pages: ["/", "/records", "/records/[id]", "/settings"],
    learning: ["Request validation", "Owner checks", "Database indexes", "Empty and error states", "Test cases before code"],
    dailyMission: "Build one endpoint and its happy path test. Keep the empty case in the same commit.",
    weeklyMilestone: "One page reads and writes real data with an owner check and two automated tests.",
    testing: [
      "One test for the empty case.",
      "One test for the largest allowed value.",
      "One test that another user cannot read the record.",
      "Run the tests before every pull request.",
    ],
    deploy: [
      "Set DATABASE_URL on the host, not in the repository.",
      "Run the migration before the first request.",
      "Check one real request in the sandbox environment.",
      "Keep a rollback note in the pull request.",
    ],
    generatedBy: "template",
  };
}

/* -------------------------------- Tickets -------------------------------- */

export type Ticket = {
  id: string;
  title: string;
  kind: "bug" | "feature" | "test" | "review" | "incident";
  detail: string;
  acceptance: string[];
  questCode: string | null;
  points: number;
  column: "backlog" | "doing" | "review" | "done";
};

/** The sprint board is filled from real quest data, not invented work. */
export function sprintFor(progress: Progress): Ticket[] {
  const unclaimed = QUESTS.filter((quest) => !progress.wins[quest.id]);
  const pool = unclaimed.length > 0 ? unclaimed : QUESTS;
  const mistakes = progress.mistakes.filter((item) => !item.resolved).slice(0, 2);
  const rows: Ticket[] = pool.slice(0, 4).map((quest, index) => ({
    id: `T-${quest.code}`,
    title: quest.title.en,
    kind: index === 0 ? "bug" : index === 1 ? "feature" : index === 2 ? "test" : "review",
    detail: quest.goal.en,
    acceptance: ["The visible tests pass.", "The empty case is handled.", "No hidden test is opened."],
    questCode: quest.code,
    points: quest.boss ? 8 : index === 3 ? 3 : 5,
    column: index === 0 ? "doing" : "backlog",
  }));
  for (const mistake of mistakes) {
    const quest = QUESTS.find((item) => item.id === mistake.questId);
    if (!quest) continue;
    rows.push({
      id: `T-FIX-${quest.code}`,
      title: `Fix the recorded ${mistake.kind} failure in ${quest.code}`,
      kind: "bug",
      detail: mistake.detail.slice(0, 180),
      acceptance: ["The exact failing case passes.", "A new case covers the same kind of error."],
      questCode: quest.code,
      points: 3,
      column: "review",
    });
  }
  rows.push({
    id: "T-DEPLOY-1",
    title: "Deploy the smallest working version",
    kind: "feature",
    detail: "One page, one endpoint, one database table. Ship it before you add a second feature.",
    acceptance: ["A sandbox request returns 200.", "Secrets live on the host only."],
    questCode: null,
    points: 5,
    column: "backlog",
  });
  return rows;
}

/* ------------------------------ Code review ------------------------------ */

export type ReviewComment = { severity: "blocker" | "note"; line: number | null; text: string };
export type ReviewResult = { score: number; comments: ReviewComment[]; summary: string };

/**
 * Deterministic review rules. It reads the submitted code text and reports
 * observable facts. It is a checklist, not a human opinion.
 */
export function reviewCode(input: { code: string; language: string; title: string }): ReviewResult {
  const code = input.code;
  const lines = code.split("\n");
  const comments: ReviewComment[] = [];
  if (code.trim().length < 40) comments.push({ severity: "blocker", line: null, text: "The change is very small. Say what it solves in the pull request." });
  if (input.language === "javascript" || input.language === "typescript") {
    if (/\bvar\s+/.test(code)) comments.push({ severity: "note", line: lines.findIndex((line) => /\bvar\s+/.test(line)) + 1, text: "Use let or const, so the scope is clear." });
    if (/==[^=]/.test(code)) comments.push({ severity: "blocker", line: lines.findIndex((line) => /==[^=]/.test(line)) + 1, text: "Use === unless you truly need type coercion." });
    if (/console\.log\(/.test(code)) comments.push({ severity: "note", line: null, text: "Remove debug logs, or gate them." });
    if (!/if\s*\(/.test(code) && /\/|\%/.test(code)) comments.push({ severity: "note", line: null, text: "A division or modulo without a guard can fail on zero." });
  }
  if (lines.length > 60) comments.push({ severity: "note", line: null, text: "This file is long. Split one concern out." });
  if (!/expect|assert|test\(|it\(/i.test(code) && input.title.toLowerCase().includes("test")) comments.push({ severity: "blocker", line: null, text: "A test ticket needs an actual assertion." });
  if (!/=|function|const|let|def|class/i.test(code)) comments.push({ severity: "blocker", line: null, text: "No code change is visible." });

  const blockers = comments.filter((item) => item.severity === "blocker").length;
  const score = Math.max(0, 100 - blockers * 25 - (comments.length - blockers) * 8);
  return {
    score,
    comments,
    summary:
      comments.length === 0
        ? "No rule was broken. A reviewer would still read the intent and the tests."
        : `${comments.length} comment(s): ${blockers} blocker(s). Fix blockers before you merge.`,
  };
}

/* ------------------------------- Incidents ------------------------------- */

export const INCIDENTS = [
  {
    id: "db-pool",
    title: "The database stopped answering",
    symptom: "Requests hang for 30 seconds, then return 504. Connections are at the maximum.",
    options: ["Add more app servers", "Check for leaked connections and add a timeout", "Restart production without a note"],
    correct: 1,
    why: "A leak looks like load. Find the unclosed connection before you add capacity.",
  },
  {
    id: "bad-migration",
    title: "The new column broke writes",
    symptom: "Every insert fails with a NOT NULL violation after a deploy.",
    options: ["Roll back the migration and add a backfill", "Patch the client to send a value", "Delete the table"],
    correct: 0,
    why: "A migration that cannot run on existing rows needs a safe order: add, backfill, enforce.",
  },
  {
    id: "cache-stale",
    title: "Users see yesterday's prices",
    symptom: "The cache serves values older than the write. Some keys never expire.",
    options: ["Clear the cache by hand each time", "Set a TTL and invalidate on write", "Remove the cache"],
    correct: 1,
    why: "A cache without a lifetime or invalidation rule is a data bug with extra steps.",
  },
  {
    id: "slow-query",
    title: "The list page takes nine seconds",
    symptom: "The query scans a full table and the response has no limit.",
    options: ["Add an index on the filter column and a limit", "Make the page load in two steps", "Use a faster framework"],
    correct: 0,
    why: "Read the plan first. An index on the filter column usually removes the scan.",
  },
];

export type Incident = (typeof INCIDENTS)[number];

/* ------------------------------- Interviews ------------------------------ */

export const INTERVIEW_TRACKS = [
  { id: "dsa", label: "DSA interview", kind: "quiz", detail: "Real quest tests, timed." },
  { id: "frontend", label: "Frontend interview", kind: "quiz", detail: "HTML, CSS and browser behaviour." },
  { id: "backend", label: "Backend interview", kind: "quiz", detail: "Status codes, validation and ownership." },
  { id: "fullstack", label: "Full stack interview", kind: "quiz", detail: "Join the two sides without leaks." },
  { id: "sql", label: "SQL interview", kind: "quiz", detail: "Joins, filters and NULL." },
  { id: "system", label: "System design interview", kind: "scenario", detail: "Written scenario. Reviewed by a checklist, not auto-graded." },
  { id: "behavioral", label: "Behavioral interview", kind: "scenario", detail: "STAR answers. Stored for your own review." },
  { id: "machine", label: "Machine coding", kind: "quest", detail: "Build a small feature against real tests." },
] as const;

export type TrackId = (typeof INTERVIEW_TRACKS)[number]["id"];

export const SCENARIOS: Record<string, { prompt: string; checklist: string[] }> = {
  system: {
    prompt: "Design a reading list that 10,000 people use each day. One person can save a link; the list is private. Describe the data, the endpoints and what happens when the database is slow.",
    checklist: ["I named the entities and the owner column.", "I listed the endpoints and their status codes.", "I said what happens on a slow or failed database.", "I named one cache rule with a lifetime."],
  },
  behavioral: {
    prompt: "Describe a time a plan of yours failed. Use the STAR shape: situation, task, action, result.",
    checklist: ["I named the real situation.", "I described my own action, not the team's.", "I said what I would do differently.", "I gave a result I can verify."],
  },
};

/* ------------------------------ Career centre ---------------------------- */

export type SkillGap = { area: string; value: number; target: number; advice: string };

export function skillGaps(input: { accuracy: number; independence: number; retention: number; efficiency: number; consistency: number }): SkillGap[] {
  return [
    { area: "Accuracy", value: Math.round(input.accuracy * 100), target: 70, advice: "Take fewer checks per win. Read the failing case first." },
    { area: "Independent solving", value: Math.round(input.independence * 100), target: 70, advice: "Try one hint step later than usual. Write your attempt down." },
    { area: "Retention", value: Math.round(input.retention * 100), target: 70, advice: "Clear the revision queue before new quests." },
    { area: "Efficiency", value: Math.round(input.efficiency * 100), target: 60, advice: "Plan the cases before you write. One clean run beats five guesses." },
    { area: "Consistency", value: Math.min(100, input.consistency), target: 60, advice: "One quest or one review a day. Small and steady." },
  ];
}

export type CertificateRule = {
  id: string;
  title: string;
  subject: string;
  requirement: (evidence: { xp: number; wins: number; interviews: number; reviewsPassed: number; lessons: number }) => boolean;
  requirementText: string;
};

export const CERTIFICATE_RULES: CertificateRule[] = [
  {
    id: "foundation",
    title: "Programming Foundations",
    subject: "Syntax, values, loops and functions",
    requirement: (e) => e.wins >= 5 && e.xp >= 250,
    requirementText: "Win 5 quests and earn 250 server-recorded XP",
  },
  {
    id: "problem-solving",
    title: "Problem Solving",
    subject: "Algorithms and data structures",
    requirement: (e) => e.wins >= 12 && e.xp >= 1000,
    requirementText: "Win 12 quests and earn 1000 server-recorded XP",
  },
  {
    id: "fullstack",
    title: "Full Stack Delivery",
    subject: "Frontend, API and database",
    requirement: (e) => e.wins >= 20 && e.interviews >= 1,
    requirementText: "Win 20 quests and finish one interview",
  },
  {
    id: "interview-ready",
    title: "Interview Ready",
    subject: "Interview practice",
    requirement: (e) => e.interviews >= 3 && e.xp >= 1500,
    requirementText: "Finish 3 interviews and earn 1500 server-recorded XP",
  },
];

export type Evidence = { xp: number; wins: number; interviews: number; reviewsPassed: number; lessons: number };

export function eligibleCertificates(evidence: Evidence) {
  return CERTIFICATE_RULES.filter((rule) => rule.requirement(evidence));
}

export function resumeFrom(input: { name: string; wins: number; xp: number; level: number; certificates: string[]; projects: number; reviewsPassed: number }): string {
  const rank = rankFor(input.level);
  return [
    `${input.name}`,
    `Learner developer · ${rank.name}`,
    "",
    "SIMULATED TRAINING PROFILE",
    "Built inside CodeQuest. The company and roles below are a training simulation, not paid work.",
    "",
    "EVIDENCE",
    `• ${input.wins} quest checks passed`,
    `• ${input.xp} XP recorded on the server`,
    `• ${input.reviewsPassed} spaced reviews passed`,
    `• ${input.projects} practice projects`,
    "",
    "CERTIFICATES",
    ...(input.certificates.length > 0 ? input.certificates.map((item) => `• ${item}`) : ["• None issued yet"]),
    "",
    "HONEST NOTE",
    "No certificate here claims a job. Each one links to the evidence that produced it.",
  ].join("\n");
}

/** The passport shows only evidence the server records. */
export function skillPassport(input: { wins: number; xp: number; reviewsPassed: number; interviews: number; certificates: string[] }) {
  return [
    { label: "Quests passed", value: input.wins },
    { label: "Server XP", value: input.xp },
    { label: "Reviews passed", value: input.reviewsPassed },
    { label: "Interviews finished", value: input.interviews },
    { label: "Certificates", value: input.certificates.length },
  ];
}

export function worldsFor(path: "dsa" | "fullstack") {
  return WORLDS.filter((world) => world.path === path);
}
