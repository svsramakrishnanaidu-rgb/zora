/** Pure multiplayer checks. Run: bun tests/unit/check-mp.ts */
import { DEFAULT_NOTIFICATION_PREFS, challengeFor, clockState, inQuietHours, ratingDelta, roomCode, scoreMatch, shouldNotify } from "@/backend/mp/index";

let pass = 0;
let fail = 0;
const check = (name: string, ok: boolean, extra = "") => {
  if (ok) pass += 1;
  else {
    fail += 1;
    console.error(`FAIL ${name}${extra ? ` — ${extra}` : ""}`);
  }
};

const start = new Date("2026-12-13T10:00:00Z");
const end = new Date("2026-12-13T10:10:00Z");

const fast = scoreMatch({ startsAt: start, endsAt: end, now: new Date("2026-12-13T10:02:00Z"), passed: 3, total: 3, finished: true });
const slow = scoreMatch({ startsAt: start, endsAt: end, now: new Date("2026-12-13T10:09:00Z"), passed: 3, total: 3, finished: true });
check("a correct fast finish scores high", fast.score >= 800, String(fast.score));
check("a correct slow finish scores lower", slow.score < fast.score, `${slow.score} vs ${fast.score}`);
check("overtime scores zero", scoreMatch({ startsAt: start, endsAt: end, now: new Date("2026-12-13T10:11:00Z"), passed: 3, total: 3, finished: true }).score === 0);
check(
  "wrong answers cannot beat a clean run",
  scoreMatch({ startsAt: start, endsAt: end, now: new Date("2026-12-13T10:02:00Z"), passed: 1, total: 3, finished: true }).score < fast.score,
);
check("score is capped at 1000", fast.score <= 1000);
check("reported total is clamped", scoreMatch({ startsAt: start, endsAt: end, now: new Date("2026-12-13T10:02:00Z"), passed: 999, total: 1, finished: true }).accuracy === 1);
check("server clock reports remaining", clockState({ status: "live", startsAt: start, endsAt: end }, new Date("2026-12-13T10:05:00Z")).remainingSeconds === 300);
check("clock never goes negative", clockState({ status: "live", startsAt: start, endsAt: end }, new Date("2026-12-13T11:00:00Z")).remainingSeconds === 0);

check("room code is 6 clear characters", roomCode().length === 6 && !/[O0I1]/.test(roomCode(() => 0.1)));
check("room codes use the alphabet only", /^[A-Z2-9]{6}$/.test(roomCode()));
check("rated win gains points", ratingDelta({ won: true, opponentRating: 1000, ownRating: 1000 }) > 0);
check("rated loss loses points", ratingDelta({ won: false, opponentRating: 1000, ownRating: 1000 }) < 0);
check("upset win gains more", ratingDelta({ won: true, opponentRating: 1400, ownRating: 1000 }) > ratingDelta({ won: true, opponentRating: 1000, ownRating: 1000 }));
check("challenge comes from real quests", Boolean(challengeFor("normal").code));
check("difficulty picks a real quest", Boolean(challengeFor("hard").code));

const quiet = { ...DEFAULT_NOTIFICATION_PREFS, quietHours: { enabled: true, start: "22:00", end: "07:00" }, timeZoneOffsetMinutes: 0 };
check("quiet hours stop notices at 23:00", inQuietHours(quiet, new Date("2026-12-13T23:00:00Z")) === true);
check("quiet hours allow 12:00", inQuietHours(quiet, new Date("2026-12-13T12:00:00Z")) === false);
check("quiet hours cross midnight", inQuietHours(quiet, new Date("2026-12-13T02:00:00Z")) === true);
check("quiet hours respect offset", inQuietHours({ ...quiet, timeZoneOffsetMinutes: 330 }, new Date("2026-12-13T17:00:00Z")) === true);
check("disabled quiet hours allow all", inQuietHours({ ...quiet, quietHours: { ...quiet.quietHours, enabled: false } }, new Date("2026-12-13T23:00:00Z")) === false);
check("invite switch is respected", shouldNotify({ ...DEFAULT_NOTIFICATION_PREFS, matchInvites: false }, "invite") === false);
check("in-app off stops everything", shouldNotify({ ...DEFAULT_NOTIFICATION_PREFS, inApp: false }, "guild") === false);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail === 0 ? 0 : 1);
