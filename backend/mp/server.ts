import { and, desc, eq, gte, inArray, isNull, sql } from "drizzle-orm";
import { getDb } from "@/backend/db/index";
import {
  forumReplies,
  forumThreads,
  forumVotes,
  guildMembers,
  guilds,
  mpEvents,
  mpPlayers,
  mpQueue,
  mpRooms,
  notifications,
  profiles,
  userBlocks,
  userModerationStatus,
  userReports,
  users,
  xpEvents,
} from "@/database/schema";
import { challengeFor, DEFAULT_NOTIFICATION_PREFS, modeInfo, ratingDelta, roomCode, scoreMatch, shouldNotify, type Difficulty, type NotificationPrefs } from "@/backend/mp/index";

function db() {
  const handle = getDb();
  if (!handle) throw new Error("db_not_configured");
  return handle;
}

export async function createRoom(input: {
  hostId: string;
  mode: string;
  difficulty: Difficulty;
  language: string;
  visibility: "public" | "private";
}) {
  const handle = db();
  const info = modeInfo(input.mode);
  const challenge = challengeFor(input.difficulty);
  let code = roomCode();
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const clash = await handle.select({ id: mpRooms.id }).from(mpRooms).where(eq(mpRooms.code, code)).limit(1);
    if (clash.length === 0) break;
    code = roomCode();
  }
  const rows = await handle
    .insert(mpRooms)
    .values({
      code,
      hostId: input.hostId,
      mode: input.mode,
      difficulty: input.difficulty,
      language: input.language,
      visibility: input.visibility,
      maxPlayers: info.size,
      challengeCode: challenge.code,
    })
    .returning();
  const room = rows[0];
  await handle.insert(mpPlayers).values({ roomId: room.id, userId: input.hostId, team: 0 });
  await handle.insert(mpEvents).values({ roomId: room.id, userId: input.hostId, kind: "join", body: { role: "host" } });
  return room;
}

export async function listRooms() {
  const handle = db();
  const rows = await handle
    .select({
      code: mpRooms.code,
      mode: mpRooms.mode,
      difficulty: mpRooms.difficulty,
      language: mpRooms.language,
      status: mpRooms.status,
      maxPlayers: mpRooms.maxPlayers,
      challengeCode: mpRooms.challengeCode,
      createdAt: mpRooms.createdAt,
      host: users.name,
      players: sql<number>`(select count(*) from mp_players p where p.room_id = ${mpRooms.id})`,
    })
    .from(mpRooms)
    .innerJoin(users, eq(users.id, mpRooms.hostId))
    .where(and(eq(mpRooms.visibility, "public"), inArray(mpRooms.status, ["open", "live"])))
    .orderBy(desc(mpRooms.createdAt))
    .limit(30);
  return rows;
}

async function roomByCode(code: string) {
  const handle = db();
  const rows = await handle.select().from(mpRooms).where(eq(mpRooms.code, code.toUpperCase())).limit(1);
  if (!rows[0]) throw new Error("room_not_found");
  return rows[0];
}

export async function joinRoom(code: string, userId: string, options: { spectating?: boolean; role?: string } = {}) {
  const handle = db();
  const room = await roomByCode(code);
  const existing = await handle.select().from(mpPlayers).where(and(eq(mpPlayers.roomId, room.id), eq(mpPlayers.userId, userId))).limit(1);
  if (existing.length > 0) return { room, player: existing[0] };
  if (room.status !== "open") throw new Error("room_started");
  const count = await handle.select({ n: sql<number>`count(*)` }).from(mpPlayers).where(eq(mpPlayers.roomId, room.id));
  const players = Number(count[0]?.n ?? 0);
  const spectating = options.spectating || players >= room.maxPlayers;
  const team = spectating ? 0 : players % 2;
  const rows = await handle
    .insert(mpPlayers)
    .values({ roomId: room.id, userId, team, spectating, role: options.role ?? "frontend" })
    .returning();
  await handle.insert(mpEvents).values({ roomId: room.id, userId, kind: "join", body: { spectating } });
  return { room, player: rows[0] };
}

export async function setReady(code: string, userId: string, ready: boolean) {
  const handle = db();
  const room = await roomByCode(code);
  await handle.update(mpPlayers).set({ ready }).where(and(eq(mpPlayers.roomId, room.id), eq(mpPlayers.userId, userId)));
  await handle.insert(mpEvents).values({ roomId: room.id, userId, kind: "ready", body: { ready } });
  return roomState(code, userId);
}

/** Server sets both clocks. Every client reads the same start and end. */
export async function startMatch(code: string, userId: string) {
  const handle = db();
  const room = await roomByCode(code);
  if (room.hostId !== userId) throw new Error("not_host");
  if (room.status !== "open") throw new Error("already_started");
  const players = await handle.select().from(mpPlayers).where(and(eq(mpPlayers.roomId, room.id), eq(mpPlayers.spectating, false)));
  const info = modeInfo(room.mode);
  if (players.length < 2) throw new Error("need_two");
  if (!players.every((player) => player.ready)) throw new Error("not_ready");
  const startsAt = new Date();
  const endsAt = new Date(startsAt.getTime() + info.seconds * 1000);
  const rows = await handle.update(mpRooms).set({ status: "live", startsAt, endsAt }).where(eq(mpRooms.id, room.id)).returning();
  await handle.insert(mpEvents).values({ roomId: room.id, userId, kind: "start", body: { startsAt, endsAt } });
  for (const player of players) await notifyUser(player.userId, "match", `Your match ${code} started.`, `/match/${code}`);
  return rows[0];
}

export async function submitWork(input: {
  code: string;
  userId: string;
  passed: number;
  total: number;
  progress: number;
  finished: boolean;
  source: string;
}) {
  const handle = db();
  const room = await roomByCode(input.code);
  if (room.status !== "live") throw new Error("not_live");
  if (!room.startsAt || !room.endsAt) throw new Error("no_clock");
  const now = new Date();
  const result = scoreMatch({ startsAt: room.startsAt, endsAt: room.endsAt, now, passed: input.passed, total: input.total, finished: input.finished });
  const existing = await handle.select().from(mpPlayers).where(and(eq(mpPlayers.roomId, room.id), eq(mpPlayers.userId, input.userId))).limit(1);
  if (!existing[0]) throw new Error("not_in_room");
  if (existing[0].finishedAt) throw new Error("already_finished");
  await handle
    .update(mpPlayers)
    .set({
      progress: Math.min(100, Math.max(0, Math.round(input.progress))),
      passed: Math.min(input.total, Math.max(0, input.passed)),
      total: Math.max(1, input.total),
      score: result.score,
      finishedAt: input.finished ? now : null,
    })
    .where(and(eq(mpPlayers.roomId, room.id), eq(mpPlayers.userId, input.userId)));
  await handle.insert(mpEvents).values({
    roomId: room.id,
    userId: input.userId,
    kind: input.finished ? "finish" : "progress",
    body: { progress: input.progress, passed: input.passed, total: input.total, score: result.score, overtime: result.overtime },
  });
  if (input.finished) await settleIfDone(room.id);
  return { ...result, total: input.total, passed: input.passed };
}

/** Settlement is once per room. The unique xp row stops double rewards. */
async function settleIfDone(roomId: string) {
  const handle = db();
  const rooms = await handle.select().from(mpRooms).where(eq(mpRooms.id, roomId)).limit(1);
  const room = rooms[0];
  if (!room || room.settledAt) return;
  const players = await handle.select().from(mpPlayers).where(and(eq(mpPlayers.roomId, roomId), eq(mpPlayers.spectating, false)));
  const contenders = players.filter((player) => !player.spectating);
  if (contenders.length < 2) return;
  const allDone = contenders.every((player) => player.finishedAt) || (room.endsAt ? new Date() > room.endsAt : false);
  if (!allDone) return;

  const updated = await handle.update(mpRooms).set({ status: "done", settledAt: new Date() }).where(and(eq(mpRooms.id, roomId), isNull(mpRooms.settledAt))).returning({ id: mpRooms.id });
  if (updated.length === 0) return;
  const ranked = [...contenders].sort((a, b) => b.score - a.score || (a.finishedAt?.getTime() ?? Infinity) - (b.finishedAt?.getTime() ?? Infinity));
  const winner = ranked[0];
  for (const player of contenders) {
    const won = player.userId === winner.userId;
    const bonus = won ? 40 : 15;
    await handle
      .insert(xpEvents)
      .values({ userId: player.userId, eventType: "mp_match", eventSource: `room-${roomId}`, xp: bonus })
      .onConflictDoNothing();
    await notifyUser(player.userId, "match", won ? `You won match ${room.code}.` : `Match ${room.code} finished. Review the opponent run.`, `/match/${room.code}`);
  }
  if (room.mode === "ranked" || room.mode === "duel") {
    const [a, b] = contenders;
    const profilesRows = await handle.select({ userId: profiles.userId, settings: profiles.settings }).from(profiles).where(inArray(profiles.userId, [a.userId, b.userId]));
    const ratingOf = (id: string) => Number((profilesRows.find((row) => row.userId === id)?.settings as { mpRating?: number } | undefined)?.mpRating ?? 1000);
    const deltaA = ratingDelta({ won: a.userId === winner.userId, opponentRating: ratingOf(b.userId), ownRating: ratingOf(a.userId) });
    const deltaB = ratingDelta({ won: b.userId === winner.userId, opponentRating: ratingOf(a.userId), ownRating: ratingOf(b.userId) });
    for (const [player, delta] of [[a, deltaA], [b, deltaB]] as const) {
      const row = profilesRows.find((item) => item.userId === player.userId);
      const settings = (row?.settings as Record<string, unknown> | undefined) ?? {};
      await handle.update(profiles).set({ settings: { ...settings, mpRating: ratingOf(player.userId) + delta } }).where(eq(profiles.userId, player.userId));
    }
  }
}

export async function roomState(code: string, userId: string) {
  const handle = db();
  const room = await roomByCode(code);
  const players = await handle
    .select({
      userId: mpPlayers.userId,
      name: users.name,
      team: mpPlayers.team,
      role: mpPlayers.role,
      ready: mpPlayers.ready,
      spectating: mpPlayers.spectating,
      progress: mpPlayers.progress,
      passed: mpPlayers.passed,
      total: mpPlayers.total,
      score: mpPlayers.score,
      finishedAt: mpPlayers.finishedAt,
      joinedAt: mpPlayers.joinedAt,
    })
    .from(mpPlayers)
    .innerJoin(users, eq(users.id, mpPlayers.userId))
    .where(eq(mpPlayers.roomId, room.id));
  const events = await handle
    .select()
    .from(mpEvents)
    .where(eq(mpEvents.roomId, room.id))
    .orderBy(desc(mpEvents.createdAt))
    .limit(60);
  const blocked = await handle.select({ blockedId: userBlocks.blockedId }).from(userBlocks).where(eq(userBlocks.blockerId, userId));
  const blockedIds = new Set(blocked.map((row) => row.blockedId));
  return {
    room: {
      code: room.code,
      mode: room.mode,
      difficulty: room.difficulty,
      language: room.language,
      status: room.status,
      visibility: room.visibility,
      challengeCode: room.challengeCode,
      maxPlayers: room.maxPlayers,
      startsAt: room.startsAt,
      endsAt: room.endsAt,
      settledAt: room.settledAt,
      hostId: room.hostId,
      serverNow: new Date().toISOString(),
    },
    players: players.filter((player) => !blockedIds.has(player.userId)),
    events: events.reverse().map((event) => ({ id: event.id, kind: event.kind, body: event.body, userId: event.userId, at: event.createdAt })),
    you: players.find((player) => player.userId === userId) ?? null,
  };
}

export async function leaveRoom(code: string, userId: string) {
  const handle = db();
  const room = await roomByCode(code);
  await handle.delete(mpPlayers).where(and(eq(mpPlayers.roomId, room.id), eq(mpPlayers.userId, userId)));
  await handle.insert(mpEvents).values({ roomId: room.id, userId, kind: "leave", body: {} });
}

/** Matchmaking: the oldest waiting player with the same settings gets paired. */
export async function findMatch(userId: string, input: { mode: string; difficulty: Difficulty; language: string }) {
  const handle = db();
  await handle
    .insert(mpQueue)
    .values({ userId, mode: input.mode, difficulty: input.difficulty, language: input.language })
    .onConflictDoUpdate({ target: mpQueue.userId, set: { mode: input.mode, difficulty: input.difficulty, language: input.language, joinedAt: new Date() } });
  const waiting = await handle
    .select()
    .from(mpQueue)
    .where(and(eq(mpQueue.mode, input.mode), eq(mpQueue.difficulty, input.difficulty), eq(mpQueue.language, input.language), sql`${mpQueue.userId} <> ${userId}`))
    .orderBy(mpQueue.joinedAt)
    .limit(1);
  if (waiting.length === 0) {
    await new Promise((resolve) => setTimeout(resolve, 1200));
    const second = await handle
      .select()
      .from(mpQueue)
      .where(and(eq(mpQueue.mode, input.mode), eq(mpQueue.difficulty, input.difficulty), eq(mpQueue.language, input.language), sql`${mpQueue.userId} <> ${userId}`))
      .orderBy(mpQueue.joinedAt)
      .limit(1);
    if (second.length === 0) return { matched: false, code: null };
    return pair(second[0].userId, userId, input);
  }
  return pair(waiting[0].userId, userId, input);
}

async function pair(opponentId: string, userId: string, input: { mode: string; difficulty: Difficulty; language: string }) {
  const handle = db();
  const room = await createRoom({ hostId: opponentId, mode: input.mode, difficulty: input.difficulty, language: input.language, visibility: "public" });
  await handle.insert(mpPlayers).values({ roomId: room.id, userId, team: 1, ready: true });
  await handle.update(mpPlayers).set({ ready: true }).where(and(eq(mpPlayers.roomId, room.id), eq(mpPlayers.userId, opponentId)));
  await handle.delete(mpQueue).where(inArray(mpQueue.userId, [userId, opponentId]));
  await handle.insert(mpEvents).values({ roomId: room.id, userId, kind: "match", body: { matched: true } });
  await notifyUser(opponentId, "match", "An opponent found your room.", `/match/${room.code}`);
  return { matched: true, code: room.code };
}

export async function notifyUser(userId: string, kind: string, body: string, href?: string) {
  const handle = db();
  const rows = await handle.select({ settings: profiles.settings }).from(profiles).where(eq(profiles.userId, userId)).limit(1);
  const prefs = { ...DEFAULT_NOTIFICATION_PREFS, ...((rows[0]?.settings as { notifications?: Partial<NotificationPrefs> } | undefined)?.notifications ?? {}) };
  const map = kind === "match" ? "invite" : kind === "guild" ? "guild" : kind === "forum" ? "forum" : "other";
  if (!shouldNotify(prefs, map as "invite" | "guild" | "forum" | "other")) return false;
  await handle.insert(notifications).values({ userId, kind, body: body.slice(0, 240), href });
  return true;
}

export async function listNotifications(userId: string) {
  const handle = db();
  return handle.select().from(notifications).where(eq(notifications.userId, userId)).orderBy(desc(notifications.createdAt)).limit(30);
}

export async function saveNotificationPrefs(userId: string, prefs: NotificationPrefs) {
  const handle = db();
  const rows = await handle.select({ settings: profiles.settings }).from(profiles).where(eq(profiles.userId, userId)).limit(1);
  const settings = (rows[0]?.settings as Record<string, unknown> | undefined) ?? {};
  await handle.update(profiles).set({ settings: { ...settings, notifications: prefs } }).where(eq(profiles.userId, userId));
}

export async function getNotificationPrefs(userId: string) {
  const handle = db();
  const rows = await handle.select({ settings: profiles.settings }).from(profiles).where(eq(profiles.userId, userId)).limit(1);
  const stored = (rows[0]?.settings as { notifications?: Partial<NotificationPrefs> } | undefined)?.notifications ?? {};
  return { ...DEFAULT_NOTIFICATION_PREFS, ...stored };
}

/* Guilds */

export async function createGuild(userId: string, input: { name: string; tag: string; description: string }) {
  const handle = db();
  const tag = input.tag.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6);
  if (tag.length < 2) throw new Error("bad_tag");
  const rows = await handle.insert(guilds).values({ name: input.name.slice(0, 40), tag, description: input.description.slice(0, 400), ownerId: userId }).returning();
  await handle.insert(guildMembers).values({ guildId: rows[0].id, userId, role: "owner" });
  return rows[0];
}

export async function joinGuild(guildId: string, userId: string) {
  const handle = db();
  const existing = await handle.select({ guildId: guildMembers.guildId }).from(guildMembers).where(eq(guildMembers.userId, userId)).limit(1);
  if (existing.length > 0) throw new Error("already_in_guild");
  await handle.insert(guildMembers).values({ guildId, userId, role: "member" });
  await handle.insert(xpEvents).values({ userId, eventType: "guild_join", eventSource: guildId, xp: 0 }).onConflictDoNothing();
  return { joined: true };
}

export async function leaveGuild(guildId: string, userId: string) {
  const handle = db();
  await handle.delete(guildMembers).where(and(eq(guildMembers.guildId, guildId), eq(guildMembers.userId, userId)));
}

export async function listGuilds() {
  const handle = db();
  const rows = await handle
    .select({
      id: guilds.id,
      name: guilds.name,
      tag: guilds.tag,
      description: guilds.description,
      createdAt: guilds.createdAt,
      members: sql<number>`(select count(*) from guild_members m where m.guild_id = ${guilds.id})`,
    })
    .from(guilds)
    .orderBy(desc(guilds.createdAt))
    .limit(50);
  return rows;
}

export async function guildDetail(guildId: string) {
  const handle = db();
  const rows = await handle.select().from(guilds).where(eq(guilds.id, guildId)).limit(1);
  if (!rows[0]) throw new Error("guild_not_found");
  const members = await handle
    .select({ userId: guildMembers.userId, role: guildMembers.role, name: users.name, joinedAt: guildMembers.joinedAt })
    .from(guildMembers)
    .innerJoin(users, eq(users.id, guildMembers.userId))
    .where(eq(guildMembers.guildId, guildId))
    .limit(100);
  const xp = await handle
    .select({ userId: xpEvents.userId, xp: sql<number>`sum(${xpEvents.xp})` })
    .from(xpEvents)
    .where(inArray(xpEvents.userId, members.map((member) => member.userId)))
    .groupBy(xpEvents.userId);
  return { guild: rows[0], members: members.map((member) => ({ ...member, xp: Number(xp.find((row) => row.userId === member.userId)?.xp ?? 0) })) };
}

/* Community */

export async function listThreads() {
  const handle = db();
  const rows = await handle
    .select({
      id: forumThreads.id,
      title: forumThreads.title,
      kind: forumThreads.kind,
      tags: forumThreads.tags,
      locked: forumThreads.locked,
      createdAt: forumThreads.createdAt,
      author: users.name,
      authorId: forumThreads.authorId,
      replies: sql<number>`(select count(*) from forum_replies r where r.thread_id = ${forumThreads.id})`,
      votes: sql<number>`(select coalesce(sum(v.value), 0) from forum_votes v where v.target_id = ${forumThreads.id})`,
    })
    .from(forumThreads)
    .innerJoin(users, eq(users.id, forumThreads.authorId))
    .orderBy(desc(forumThreads.createdAt))
    .limit(50);
  return rows;
}

export async function createThread(userId: string, input: { title: string; body: string; kind: string; tags: unknown }) {
  const handle = db();
  if (input.title.trim().length < 8) throw new Error("title_short");
  if (input.body.trim().length < 20) throw new Error("body_short");
  const tags = Array.isArray(input.tags) ? input.tags.filter((tag): tag is string => typeof tag === "string").slice(0, 5) : [];
  const rows = await handle
    .insert(forumThreads)
    .values({ authorId: userId, title: input.title.slice(0, 140), body: input.body.slice(0, 8000), kind: input.kind === "answer" ? "answer" : "question", tags })
    .returning();
  return rows[0];
}

export async function threadDetail(threadId: string) {
  const handle = db();
  const rows = await handle.select().from(forumThreads).where(eq(forumThreads.id, threadId)).limit(1);
  if (!rows[0]) throw new Error("thread_not_found");
  const replies = await handle
    .select({ id: forumReplies.id, body: forumReplies.body, accepted: forumReplies.accepted, createdAt: forumReplies.createdAt, author: users.name, authorId: forumReplies.authorId })
    .from(forumReplies)
    .innerJoin(users, eq(users.id, forumReplies.authorId))
    .where(eq(forumReplies.threadId, threadId))
    .orderBy(forumReplies.createdAt)
    .limit(100);
  const votes = await handle.select({ total: sql<number>`coalesce(sum(${forumVotes.value}), 0)` }).from(forumVotes).where(and(eq(forumVotes.targetType, "thread"), eq(forumVotes.targetId, threadId)));
  return { thread: rows[0], replies, votes: Number(votes[0]?.total ?? 0) };
}

export async function createReply(threadId: string, userId: string, body: string) {
  const handle = db();
  if (body.trim().length < 10) throw new Error("reply_short");
  const thread = await handle.select().from(forumThreads).where(eq(forumThreads.id, threadId)).limit(1);
  if (!thread[0]) throw new Error("thread_not_found");
  if (thread[0].locked) throw new Error("thread_locked");
  const rows = await handle.insert(forumReplies).values({ threadId, authorId: userId, body: body.slice(0, 8000) }).returning();
  await notifyUser(thread[0].authorId, "forum", "Someone answered your question.", `/community?thread=${threadId}`);
  return rows[0];
}

export async function voteThread(userId: string, threadId: string) {
  const handle = db();
  await handle
    .insert(forumVotes)
    .values({ userId, targetType: "thread", targetId: threadId, value: 1 })
    .onConflictDoUpdate({ target: [forumVotes.userId, forumVotes.targetType, forumVotes.targetId], set: { value: 1 } });
  const total = await handle.select({ total: sql<number>`coalesce(sum(${forumVotes.value}), 0)` }).from(forumVotes).where(and(eq(forumVotes.targetType, "thread"), eq(forumVotes.targetId, threadId)));
  return { votes: Number(total[0]?.total ?? 0) };
}

export async function reportContent(userId: string, input: { targetType: string; targetId: string; reason: string }) {
  const handle = db();
  const reason = input.reason.trim().slice(0, 500);
  if (reason.length < 5) throw new Error("reason_short");
  await handle.insert(userReports).values({ reporterId: userId, targetType: input.targetType.slice(0, 20), targetId: input.targetId.slice(0, 80), reason });
  return { reported: true };
}

export async function blockUser(userId: string, blockedId: string) {
  const handle = db();
  if (userId === blockedId) throw new Error("self_block");
  await handle.insert(userBlocks).values({ blockerId: userId, blockedId }).onConflictDoNothing();
  return { blocked: true };
}

/* Leaderboards, all built from server reward rows. */

export async function leaderboard(scope: "global" | "weekly" | "monthly") {
  const handle = db();
  if (scope === "global") {
    const rows = await handle
      .select({
        userId: profiles.userId,
        name: users.name,
        xp: profiles.xp,
        level: profiles.level,
      })
      .from(profiles)
      .innerJoin(users, eq(users.id, profiles.userId))
      .leftJoin(userModerationStatus, eq(userModerationStatus.userId, profiles.userId))
      .where(sql`coalesce(${userModerationStatus.status}, 'active') <> 'suspended'`)
      .orderBy(desc(profiles.xp))
      .limit(20);
    return rows.map((row) => ({ ...row, xp: Number(row.xp ?? 0), level: row.level ?? 1 }));
  }
  const since = scope === "weekly" ? new Date(Date.now() - 7 * 86_400_000) : new Date(Date.now() - 30 * 86_400_000);
  const rows = await handle
    .select({
      userId: xpEvents.userId,
      name: users.name,
      xp: sql<number>`sum(${xpEvents.xp})`,
      level: profiles.level,
    })
    .from(xpEvents)
    .innerJoin(users, eq(users.id, xpEvents.userId))
    .leftJoin(profiles, eq(profiles.userId, xpEvents.userId))
    .leftJoin(userModerationStatus, eq(userModerationStatus.userId, xpEvents.userId))
    .where(and(gte(xpEvents.createdAt, since), sql`coalesce(${userModerationStatus.status}, 'active') <> 'suspended'`))
    .groupBy(xpEvents.userId, users.name, profiles.level)
    .orderBy(desc(sql`sum(${xpEvents.xp})`))
    .limit(20);
  return rows.map((row) => ({ ...row, xp: Number(row.xp), level: row.level ?? 1 }));
}

export async function forumModerationNote() {
  const handle = db();
  const rows = await handle.select({ n: sql<number>`count(*)` }).from(userReports).where(eq(userReports.status, "open"));
  return Number(rows[0]?.n ?? 0);
}
