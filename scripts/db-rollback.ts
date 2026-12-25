/**
 * DESTRUCTIVE. Removes every table this project created and the migration log.
 * Usage: bun scripts/db-rollback.ts --yes
 * Take a backup first. Refuses to run without --yes.
 */
import postgres from "postgres";

if (!process.argv.includes("--yes")) {
  console.error("Refusing to run. Add --yes after you take a backup.");
  process.exit(1);
}

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL is not set.");
  process.exit(1);
}

const TABLES = [
  "background_jobs",
  "hunter_profiles",
  "learner_progress",
  "profile_customizations",
  "profile_media",
  "notifications",
  "user_reports",
  "user_blocks",
  "forum_votes",
  "forum_replies",
  "forum_threads",
  "guild_members",
  "guilds",
  "mp_queue",
  "mp_events",
  "mp_players",
  "mp_rooms",
  "certificates",
  "work_interviews",
  "public_profiles",
  "feature_flags",
  "audit_logs",
  "analytics_events",
  "multiplayer_rooms",
  "projects",
  "ai_messages",
  "ai_conversations",
  "quests",
  "user_achievements",
  "achievements",
  "xp_events",
  "drafts",
  "submissions",
  "challenges",
  "lessons",
  "levels",
  "courses",
  "auth_tokens",
  "oauth_accounts",
  "sessions",
  "profiles",
  "users",
];

const client = postgres(url, { max: 1 });
try {
  await client.begin(async (tx) => {
    await tx.unsafe(`DROP TABLE IF EXISTS ${TABLES.map((name) => `"${name}"`).join(", ")} CASCADE`);
    await tx.unsafe(`DROP TABLE IF EXISTS "drizzle"."__drizzle_migrations" CASCADE`);
  });
  await client.unsafe(`DROP TYPE IF EXISTS "user_role" CASCADE`);
  console.log(`Rolled back ${TABLES.length} tables.`);
} catch (error) {
  console.error("Rollback failed:", error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  await client.end({ timeout: 5 });
}
