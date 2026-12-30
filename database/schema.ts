import {
  boolean,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

/** Roles used by the server for authorization. */
export const userRole = pgEnum("user_role", ["learner", "mentor", "admin"]);

export const users = pgTable(
  "users",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    email: text("email").notNull(),
    emailVerifiedAt: timestamp("email_verified_at", { withTimezone: true }),
    passwordHash: text("password_hash"),
    name: text("name").notNull(),
    avatarUrl: text("avatar_url"),
    role: userRole("role").notNull().default("learner"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (table) => [uniqueIndex("users_email_unique").on(table.email)],
);

export const profiles = pgTable("profiles", {
  userId: uuid("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  displayName: text("display_name").notNull(),
  path: text("path").notNull().default("dual"),
  xp: integer("xp").notNull().default(0),
  level: integer("level").notNull().default(0),
  rank: text("rank").notNull().default("E"),
  streakCount: integer("streak_count").notNull().default(0),
  settings: jsonb("settings").notNull().default({}),
  aiConsent: boolean("ai_consent").notNull().default(false),
  lastActiveAt: timestamp("last_active_at", { withTimezone: true }),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  index("profiles_xp_idx").on(table.xp),
  index("profiles_level_idx").on(table.level),
]);

export const sessions = pgTable(
  "sessions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    tokenHash: text("token_hash").notNull(),
    userAgent: text("user_agent"),
    ipHash: text("ip_hash"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
  },
  (table) => [
    uniqueIndex("sessions_token_hash_unique").on(table.tokenHash),
    index("sessions_user_idx").on(table.userId, table.createdAt),
    index("sessions_expires_idx").on(table.expiresAt),
  ],
);

export const oauthAccounts = pgTable(
  "oauth_accounts",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    provider: text("provider").notNull(),
    providerAccountId: text("provider_account_id").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("oauth_provider_account_unique").on(table.provider, table.providerAccountId),
    index("oauth_accounts_user_idx").on(table.userId),
  ],
);

export const authTokens = pgTable(
  "auth_tokens",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    kind: text("kind").notNull(),
    tokenHash: text("token_hash").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    usedAt: timestamp("used_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("auth_tokens_hash_unique").on(table.tokenHash),
    index("auth_tokens_user_kind_idx").on(table.userId, table.kind),
    index("auth_tokens_expires_idx").on(table.expiresAt),
  ],
);

export const courses = pgTable(
  "courses",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    slug: text("slug").notNull(),
    title: text("title").notNull(),
    summary: text("summary"),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex("courses_slug_unique").on(table.slug)],
);

export const levels = pgTable(
  "levels",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    courseId: uuid("course_id")
      .notNull()
      .references(() => courses.id, { onDelete: "cascade" }),
    position: integer("position").notNull(),
    code: text("code").notNull(),
    title: text("title").notNull(),
    summary: text("summary"),
  },
  (table) => [uniqueIndex("levels_course_position_unique").on(table.courseId, table.position)],
);

export const lessons = pgTable(
  "lessons",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    levelId: uuid("level_id")
      .notNull()
      .references(() => levels.id, { onDelete: "cascade" }),
    slug: text("slug").notNull(),
    title: text("title").notNull(),
    body: jsonb("body").notNull().default({}),
    questCode: text("quest_code"),
    minutes: integer("minutes").notNull().default(10),
  },
  (table) => [uniqueIndex("lessons_level_slug_unique").on(table.levelId, table.slug)],
);

export const challenges = pgTable(
  "challenges",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    lessonId: uuid("lesson_id").references(() => lessons.id, { onDelete: "set null" }),
    questCode: text("quest_code").notNull(),
    title: text("title").notNull(),
    kind: text("kind").notNull(),
    difficulty: text("difficulty").notNull().default("easy"),
    xp: integer("xp").notNull().default(25),
    /** Evaluation data. Never sent to a learner. */
    tests: jsonb("tests").notNull().default([]),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex("challenges_quest_code_unique").on(table.questCode)],
);

export const submissions = pgTable(
  "submissions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    challengeId: uuid("challenge_id").references(() => challenges.id, { onDelete: "set null" }),
    questCode: text("quest_code").notNull(),
    language: text("language").notNull(),
    source: text("source").notNull(),
    status: text("status").notNull(),
    passed: integer("passed").notNull().default(0),
    total: integer("total").notNull().default(0),
    durationMs: integer("duration_ms").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("submissions_user_created_idx").on(table.userId, table.createdAt)],
);

export const drafts = pgTable(
  "drafts",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    questCode: text("quest_code").notNull(),
    source: text("source").notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.userId, table.questCode] })],
);

export const xpEvents = pgTable(
  "xp_events",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    eventType: text("event_type").notNull(),
    eventSource: text("event_source").notNull(),
    xp: integer("xp").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("xp_events_once_unique").on(table.userId, table.eventType, table.eventSource),
    index("xp_events_user_created_idx").on(table.userId, table.createdAt),
    index("xp_events_created_user_idx").on(table.createdAt, table.userId),
  ],
);

export const achievements = pgTable("achievements", {
  id: text("id").primaryKey(),
  title: text("title").notNull(),
  description: text("description").notNull(),
  xp: integer("xp").notNull().default(0),
});

export const userAchievements = pgTable(
  "user_achievements",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    achievementId: text("achievement_id")
      .notNull()
      .references(() => achievements.id, { onDelete: "cascade" }),
    earnedAt: timestamp("earned_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.userId, table.achievementId] })],
);

export const quests = pgTable("quests", {
  id: text("id").primaryKey(),
  title: text("title").notNull(),
  path: text("path").notNull(),
  world: integer("world").notNull(),
  position: integer("position").notNull(),
  kind: text("kind").notNull(),
  xp: integer("xp").notNull().default(50),
});

export const aiConversations = pgTable(
  "ai_conversations",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    title: text("title").notNull().default("Untitled"),
    provider: text("provider"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (table) => [index("ai_conversations_user_idx").on(table.userId, table.updatedAt)],
);

export const aiMessages = pgTable(
  "ai_messages",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    conversationId: uuid("conversation_id")
      .notNull()
      .references(() => aiConversations.id, { onDelete: "cascade" }),
    role: text("role").notNull(),
    content: text("content").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("ai_messages_conversation_idx").on(table.conversationId, table.createdAt)],
);

export const projects = pgTable(
  "projects",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    stack: jsonb("stack").notNull().default([]),
    status: text("status").notNull().default("draft"),
    repoUrl: text("repo_url"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("projects_user_idx").on(table.userId, table.updatedAt)],
);

export const multiplayerRooms = pgTable(
  "multiplayer_rooms",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    code: text("code").notNull(),
    hostId: uuid("host_id").references(() => users.id, { onDelete: "set null" }),
    status: text("status").notNull().default("open"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex("multiplayer_rooms_code_unique").on(table.code)],
);

export const analyticsEvents = pgTable(
  "analytics_events",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
    name: text("name").notNull(),
    props: jsonb("props").notNull().default({}),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("analytics_name_created_idx").on(table.name, table.createdAt)],
);

export const auditLogs = pgTable(
  "audit_logs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    actorId: uuid("actor_id").references(() => users.id, { onDelete: "set null" }),
    action: text("action").notNull(),
    target: text("target"),
    meta: jsonb("meta").notNull().default({}),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("audit_logs_created_idx").on(table.createdAt)],
);

/* ------------------------------------------------------------------ */
/* Multiplayer and community                                            */
/* ------------------------------------------------------------------ */

export const mpRooms = pgTable(
  "mp_rooms",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    code: text("code").notNull(),
    hostId: uuid("host_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    mode: text("mode").notNull().default("duel"),
    challengeCode: text("challenge_code").notNull(),
    difficulty: text("difficulty").notNull().default("normal"),
    language: text("language").notNull().default("javascript"),
    visibility: text("visibility").notNull().default("public"),
    maxPlayers: integer("max_players").notNull().default(2),
    status: text("status").notNull().default("open"),
    startsAt: timestamp("starts_at", { withTimezone: true }),
    endsAt: timestamp("ends_at", { withTimezone: true }),
    settledAt: timestamp("settled_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex("mp_rooms_code_unique").on(table.code), index("mp_rooms_status_idx").on(table.status, table.createdAt)],
);

export const mpPlayers = pgTable(
  "mp_players",
  {
    roomId: uuid("room_id")
      .notNull()
      .references(() => mpRooms.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    team: integer("team").notNull().default(0),
    role: text("role").notNull().default("frontend"),
    ready: boolean("ready").notNull().default(false),
    spectating: boolean("spectating").notNull().default(false),
    progress: integer("progress").notNull().default(0),
    passed: integer("passed").notNull().default(0),
    total: integer("total").notNull().default(0),
    score: integer("score").notNull().default(0),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
    joinedAt: timestamp("joined_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.roomId, table.userId] })],
);

export const mpEvents = pgTable(
  "mp_events",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    roomId: uuid("room_id")
      .notNull()
      .references(() => mpRooms.id, { onDelete: "cascade" }),
    userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
    kind: text("kind").notNull(),
    body: jsonb("body").notNull().default({}),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("mp_events_room_idx").on(table.roomId, table.createdAt)],
);

export const mpQueue = pgTable(
  "mp_queue",
  {
    userId: uuid("user_id")
      .primaryKey()
      .references(() => users.id, { onDelete: "cascade" }),
    mode: text("mode").notNull(),
    difficulty: text("difficulty").notNull(),
    language: text("language").notNull(),
    joinedAt: timestamp("joined_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("mp_queue_search_idx").on(table.mode, table.difficulty, table.joinedAt)],
);

export const guilds = pgTable(
  "guilds",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    name: text("name").notNull(),
    tag: text("tag").notNull(),
    description: text("description").notNull().default(""),
    ownerId: uuid("owner_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex("guilds_tag_unique").on(table.tag)],
);

export const guildMembers = pgTable(
  "guild_members",
  {
    guildId: uuid("guild_id")
      .notNull()
      .references(() => guilds.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    role: text("role").notNull().default("member"),
    joinedAt: timestamp("joined_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.guildId, table.userId] })],
);

export const forumThreads = pgTable(
  "forum_threads",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    authorId: uuid("author_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    body: text("body").notNull(),
    kind: text("kind").notNull().default("question"),
    tags: jsonb("tags").notNull().default([]),
    locked: boolean("locked").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("forum_threads_created_idx").on(table.createdAt)],
);

export const forumReplies = pgTable(
  "forum_replies",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    threadId: uuid("thread_id")
      .notNull()
      .references(() => forumThreads.id, { onDelete: "cascade" }),
    authorId: uuid("author_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    body: text("body").notNull(),
    accepted: boolean("accepted").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("forum_replies_thread_idx").on(table.threadId, table.createdAt)],
);

export const forumVotes = pgTable(
  "forum_votes",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    targetType: text("target_type").notNull(),
    targetId: uuid("target_id").notNull(),
    value: integer("value").notNull().default(1),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.userId, table.targetType, table.targetId] })],
);

export const userBlocks = pgTable(
  "user_blocks",
  {
    blockerId: uuid("blocker_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    blockedId: uuid("blocked_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.blockerId, table.blockedId] })],
);

export const userReports = pgTable(
  "user_reports",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    reporterId: uuid("reporter_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    targetType: text("target_type").notNull(),
    targetId: text("target_id").notNull(),
    reason: text("reason").notNull(),
    status: text("status").notNull().default("open"),
    /** Target ZORA user for profile reports. Legacy forum reports leave this null. */
    targetUserId: uuid("target_user_id").references(() => users.id, { onDelete: "set null" }),
    category: text("category"),
    description: text("description"),
    evidence: jsonb("evidence").notNull().default({}),
    severity: text("severity").notNull().default("normal"),
    verified: boolean("verified").notNull().default(false),
    reviewedBy: uuid("reviewed_by").references(() => users.id, { onDelete: "set null" }),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    resolutionNote: text("resolution_note"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("user_reports_status_idx").on(table.status, table.createdAt),
    index("user_reports_target_user_idx").on(table.targetUserId, table.createdAt),
    index("user_reports_reporter_created_idx").on(table.reporterId, table.createdAt),
    uniqueIndex("user_reports_open_unique")
      .on(table.reporterId, table.targetUserId, table.category)
      .where(sql`${table.status} = 'open' AND ${table.targetUserId} IS NOT NULL AND ${table.category} IS NOT NULL`),
  ],
);

export const notifications = pgTable(
  "notifications",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    kind: text("kind").notNull(),
    body: text("body").notNull(),
    href: text("href"),
    readAt: timestamp("read_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("notifications_user_idx").on(table.userId, table.createdAt)],
);

/* ------------------------------------------------------------------ */
/* Software engineering simulator and career                            */
/* ------------------------------------------------------------------ */

export const workInterviews = pgTable(
  "work_interviews",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    track: text("track").notNull(),
    score: integer("score").notNull().default(0),
    total: integer("total").notNull().default(0),
    detail: jsonb("detail").notNull().default({}),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("work_interviews_user_idx").on(table.userId, table.createdAt)],
);

export const certificates = pgTable(
  "certificates",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    ruleId: text("rule_id").notNull(),
    title: text("title").notNull(),
    subject: text("subject").notNull(),
    code: text("code").notNull(),
    evidence: jsonb("evidence").notNull().default({}),
    issuedAt: timestamp("issued_at", { withTimezone: true }).notNull().defaultNow(),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
  },
  (table) => [uniqueIndex("certificates_code_unique").on(table.code), uniqueIndex("certificates_user_rule_unique").on(table.userId, table.ruleId)],
);

export const publicProfiles = pgTable("public_profiles", {
  userId: uuid("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  slug: text("slug").notNull(),
  published: boolean("published").notNull().default(false),
  content: jsonb("content").notNull().default({}),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const featureFlags = pgTable("feature_flags", {
  key: text("key").primaryKey(),
  enabled: boolean("enabled").notNull().default(false),
  description: text("description").notNull().default(""),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/** Curriculum v2 progress and XP ledger for one account. */
export const learnerProgress = pgTable("learner_progress", {
  userId: uuid("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  state: jsonb("state").notNull().default({}),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/** World Hunters directory visibility and presence preferences for one account. */
export const hunterProfiles = pgTable(
  "hunter_profiles",
  {
    userId: uuid("user_id")
      .primaryKey()
      .references(() => users.id, { onDelete: "cascade" }),
    publicId: text("public_id").notNull().unique(),
    visible: boolean("visible").notNull().default(true),
    showPresence: boolean("show_presence").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("hunter_profiles_visible_idx").on(table.visible)],
);

/** Account profile appearance (avatar and banner choices, crop and overlay settings). */
export const profileCustomizations = pgTable("profile_customizations", {
  userId: uuid("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  config: jsonb("config").notNull().default({}),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/** Re-encoded custom avatar/banner bytes stored as base64 in the account database. */
export const profileMedia = pgTable(
  "profile_media",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    kind: text("kind").notNull(),
    mimeType: text("mime_type").notNull(),
    data: text("data").notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.userId, table.kind] })],
);

/** Durable background jobs for a dedicated worker process. */
export const backgroundJobs = pgTable(
  "background_jobs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    kind: text("kind").notNull(),
    dedupeKey: text("dedupe_key"),
    payload: jsonb("payload").notNull().default({}),
    status: text("status").notNull().default("queued"),
    attempts: integer("attempts").notNull().default(0),
    maxAttempts: integer("max_attempts").notNull().default(5),
    runAt: timestamp("run_at", { withTimezone: true }).notNull().defaultNow(),
    lockedAt: timestamp("locked_at", { withTimezone: true }),
    lockedBy: text("locked_by"),
    lastError: text("last_error"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("background_jobs_status_run_idx").on(table.status, table.runAt),
    uniqueIndex("background_jobs_dedupe_unique")
      .on(table.kind, table.dedupeKey)
      .where(sql`${table.status} = 'queued' AND ${table.dedupeKey} IS NOT NULL`),
  ],
);

/* ------------------------------------------------------------------ */
/* Anti-cheat, warnings, suspensions, appeals and moderation audit      */
/* ------------------------------------------------------------------ */

/** Moderation standing for one account. Risk score is admin-only. */
export const userModerationStatus = pgTable(
  "user_moderation_status",
  {
    userId: uuid("user_id")
      .primaryKey()
      .references(() => users.id, { onDelete: "cascade" }),
    status: text("status").notNull().default("active"),
    warningCount: integer("warning_count").notNull().default(0),
    riskScore: integer("risk_score").notNull().default(0),
    lastSignal: text("last_signal"),
    suspendedAt: timestamp("suspended_at", { withTimezone: true }),
    suspensionReason: text("suspension_reason"),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("user_moderation_status_status_idx").on(table.status)],
);

/** Server-observed anti-cheat signals. Dedupe key stops repeat scoring of one event. */
export const antiCheatEvents = pgTable(
  "anti_cheat_events",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id").references(() => users.id, { onDelete: "cascade" }),
    kind: text("kind").notNull(),
    severity: text("severity").notNull().default("low"),
    weight: integer("weight").notNull().default(0),
    dedupeKey: text("dedupe_key"),
    signals: jsonb("signals").notNull().default({}),
    path: text("path"),
    ipHash: text("ip_hash"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("anti_cheat_events_dedupe_unique")
      .on(table.userId, table.dedupeKey)
      .where(sql`${table.dedupeKey} IS NOT NULL`),
    index("anti_cheat_events_user_created_idx").on(table.userId, table.createdAt),
    index("anti_cheat_events_kind_created_idx").on(table.kind, table.createdAt),
  ],
);

/** Permanent warning history. One row per user and incident key. */
export const userWarnings = pgTable(
  "user_warnings",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    incidentKey: text("incident_key").notNull(),
    strikeNumber: integer("strike_number").notNull(),
    severity: text("severity").notNull().default("warning"),
    reason: text("reason").notNull(),
    evidence: jsonb("evidence").notNull().default({}),
    status: text("status").notNull().default("active"),
    issuedBy: uuid("issued_by").references(() => users.id, { onDelete: "set null" }),
    revokedBy: uuid("revoked_by").references(() => users.id, { onDelete: "set null" }),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    revokeReason: text("revoke_reason"),
    acknowledgedAt: timestamp("acknowledged_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("user_warnings_incident_unique").on(table.userId, table.incidentKey),
    index("user_warnings_user_idx").on(table.userId, table.createdAt),
  ],
);

export const accountSuspensions = pgTable(
  "account_suspensions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    category: text("category").notNull().default("other"),
    reason: text("reason").notNull(),
    evidence: jsonb("evidence").notNull().default({}),
    source: text("source").notNull().default("system"),
    suspendedBy: uuid("suspended_by").references(() => users.id, { onDelete: "set null" }),
    startsAt: timestamp("starts_at", { withTimezone: true }).notNull().defaultNow(),
    endsAt: timestamp("ends_at", { withTimezone: true }),
    status: text("status").notNull().default("active"),
    liftedBy: uuid("lifted_by").references(() => users.id, { onDelete: "set null" }),
    liftedAt: timestamp("lifted_at", { withTimezone: true }),
    liftReason: text("lift_reason"),
  },
  (table) => [
    uniqueIndex("account_suspensions_active_unique")
      .on(table.userId)
      .where(sql`${table.status} = 'active'`),
    index("account_suspensions_user_idx").on(table.userId, table.startsAt),
  ],
);

export const suspensionAppeals = pgTable(
  "suspension_appeals",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    suspensionId: uuid("suspension_id")
      .notNull()
      .references(() => accountSuspensions.id, { onDelete: "cascade" }),
    explanation: text("explanation").notNull(),
    evidence: jsonb("evidence").notNull().default({}),
    status: text("status").notNull().default("pending"),
    reviewedBy: uuid("reviewed_by").references(() => users.id, { onDelete: "set null" }),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    decisionNote: text("decision_note"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("suspension_appeals_open_unique")
      .on(table.suspensionId)
      .where(sql`${table.status} in ('pending', 'under_review')`),
    index("suspension_appeals_user_idx").on(table.userId, table.createdAt),
    index("suspension_appeals_status_idx").on(table.status, table.createdAt),
  ],
);

export const moderationAuditLogs = pgTable(
  "moderation_audit_logs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    adminId: uuid("admin_id").references(() => users.id, { onDelete: "set null" }),
    action: text("action").notNull(),
    targetUserId: uuid("target_user_id").references(() => users.id, { onDelete: "set null" }),
    reason: text("reason").notNull().default(""),
    previousState: jsonb("previous_state").notNull().default({}),
    newState: jsonb("new_state").notNull().default({}),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("moderation_audit_logs_created_idx").on(table.createdAt),
    index("moderation_audit_logs_target_idx").on(table.targetUserId, table.createdAt),
  ],
);
