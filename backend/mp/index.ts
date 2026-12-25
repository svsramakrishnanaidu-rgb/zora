import { QUESTS } from "@/packages/curriculum/quests/index";

export const MP_MODES = [
  { id: "duel", label: "1 v 1 duel", size: 2, teams: 2, seconds: 600, detail: "Second correct finish wins." },
  { id: "duo", label: "2 v 2", size: 4, teams: 2, seconds: 900, detail: "Two teams of two. Team score is the sum." },
  { id: "team", label: "Team battle", size: 6, teams: 2, seconds: 1200, detail: "Up to six players, split by team." },
  { id: "race", label: "Algorithm race", size: 8, teams: 1, seconds: 600, detail: "Everyone for themselves, fastest finish wins." },
  { id: "debug", label: "Debug battle", size: 2, teams: 2, seconds: 480, detail: "Fix the failing case fastest." },
  { id: "optimize", label: "Optimization contest", size: 2, teams: 2, seconds: 900, detail: "Same challenge, judged on checks and time." },
  { id: "ranked", label: "Ranked match", size: 2, teams: 2, seconds: 600, detail: "Win moves your rating. Loss takes some back." },
  { id: "friendly", label: "Friendly match", size: 2, teams: 2, seconds: 900, detail: "No rating change." },
  { id: "private", label: "Private room", size: 2, teams: 2, seconds: 900, detail: "Only the room code lets people in." },
] as const;

export type MpMode = (typeof MP_MODES)[number]["id"];

export function modeInfo(mode: string) {
  return MP_MODES.find((item) => item.id === mode) ?? MP_MODES[0];
}

export const DIFFICULTIES = ["easy", "normal", "hard"] as const;
export type Difficulty = (typeof DIFFICULTIES)[number];

export const ROLE_OPTIONS = [
  { id: "frontend", label: "Frontend" },
  { id: "backend", label: "Backend" },
  { id: "database", label: "Database" },
  { id: "testing", label: "Testing" },
  { id: "design", label: "System design" },
] as const;

/** Room code: clear letters only, so nobody confuses O with 0. */
export function roomCode(random = Math.random): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  for (let index = 0; index < 6; index += 1) code += alphabet[Math.floor(random() * alphabet.length)];
  return code;
}

/** Server picks the challenge. The client cannot choose the tests. */
export function challengeFor(difficulty: Difficulty, random = Math.random) {
  const pool = QUESTS.filter((quest) => {
    if (quest.kind !== "code") return false;
    const tests = quest.tests.length;
    if (difficulty === "easy") return tests <= 3;
    if (difficulty === "hard") return tests >= 4;
    return true;
  });
  const fallback = QUESTS.filter((quest) => quest.kind === "code");
  const list = pool.length > 0 ? pool : fallback;
  return list[Math.floor(random() * list.length)] ?? fallback[0];
}

/**
 * Server scoring. Time is measured from the server start time, never from a
 * client clock. A submission that arrives after the deadline scores zero.
 */
export function scoreMatch(input: {
  startsAt: Date;
  endsAt: Date;
  now: Date;
  passed: number;
  total: number;
  finished: boolean;
}): { score: number; elapsedSeconds: number; overtime: boolean; accuracy: number } {
  const elapsedSeconds = Math.max(0, Math.floor((input.now.getTime() - input.startsAt.getTime()) / 1000));
  const overtime = input.now.getTime() > input.endsAt.getTime();
  const total = Math.max(1, Math.min(50, Math.floor(input.total)));
  const passed = Math.max(0, Math.min(total, Math.floor(input.passed)));
  const accuracy = passed / total;
  if (overtime) return { score: 0, elapsedSeconds, overtime, accuracy };
  if (!input.finished) {
    return { score: Math.round(accuracy * 150), elapsedSeconds, overtime, accuracy };
  }
  const timeBudget = Math.max(1, Math.floor((input.endsAt.getTime() - input.startsAt.getTime()) / 1000));
  const speed = Math.max(0, 1 - elapsedSeconds / timeBudget);
  const score = Math.round(200 + accuracy * 700 + speed * 100);
  return { score: Math.max(0, Math.min(1000, score)), elapsedSeconds, overtime, accuracy };
}

/** Ranked rating change. Both players start from the same base. */
export function ratingDelta(input: { won: boolean; opponentRating: number; ownRating: number }): number {
  const expected = 1 / (1 + 10 ** ((input.opponentRating - input.ownRating) / 400));
  const raw = 32 * ((input.won ? 1 : 0) - expected);
  return Math.round(raw);
}

export type NotificationPrefs = {
  inApp: boolean;
  matchInvites: boolean;
  guildActivity: boolean;
  forumReplies: boolean;
  quietHours: { enabled: boolean; start: string; end: string };
  timeZoneOffsetMinutes: number;
};

export const DEFAULT_NOTIFICATION_PREFS: NotificationPrefs = {
  inApp: true,
  matchInvites: true,
  guildActivity: true,
  forumReplies: true,
  quietHours: { enabled: false, start: "22:00", end: "07:00" },
  timeZoneOffsetMinutes: -new Date().getTimezoneOffset(),
};

function minutesOf(value: string): number {
  const [hours, minutes] = value.split(":").map(Number);
  if (!Number.isFinite(hours) || !Number.isFinite(minutes)) return 0;
  return Math.min(1439, Math.max(0, hours * 60 + minutes));
}

/** Quiet hours use the player's own offset. A window can cross midnight. */
export function inQuietHours(prefs: NotificationPrefs, now = new Date()): boolean {
  if (!prefs.quietHours.enabled) return false;
  const localMinutes = (now.getUTCHours() * 60 + now.getUTCMinutes() + prefs.timeZoneOffsetMinutes + 1440) % 1440;
  const start = minutesOf(prefs.quietHours.start);
  const end = minutesOf(prefs.quietHours.end);
  if (start === end) return false;
  if (start < end) return localMinutes >= start && localMinutes < end;
  return localMinutes >= start || localMinutes < end;
}

export function shouldNotify(prefs: NotificationPrefs, kind: "invite" | "guild" | "forum" | "other", now = new Date()): boolean {
  if (!prefs.inApp) return false;
  if (inQuietHours(prefs, now)) return false;
  if (kind === "invite" && !prefs.matchInvites) return false;
  if (kind === "guild" && !prefs.guildActivity) return false;
  if (kind === "forum" && !prefs.forumReplies) return false;
  return true;
}

/** Server-authoritative clock. The client only renders what the server sends. */
export function clockState(room: { status: string; startsAt: Date | null; endsAt: Date | null }, now = new Date()) {
  if (!room.startsAt || !room.endsAt) return { phase: room.status, remainingSeconds: null as number | null, over: false };
  const remaining = Math.floor((room.endsAt.getTime() - now.getTime()) / 1000);
  return { phase: room.status, remainingSeconds: Math.max(0, remaining), over: remaining <= 0 };
}

export const DIFFICULTY_LABEL: Record<string, string> = { easy: "Easy", normal: "Normal", hard: "Hard" };

export function validTags(tags: unknown): string[] {
  if (!Array.isArray(tags)) return [];
  return tags.filter((tag): tag is string => typeof tag === "string" && tag.length > 0).slice(0, 5).map((tag) => tag.slice(0, 20));
}
