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
  "world_hunters_presence",
  "moderation_audit_logs",
  "suspension_appeals",
  "account_suspensions",
  "user_warnings",
  "anti_cheat_events",
  "user_moderation_status",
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
  await client.unsafe(`DROP FUNCTION IF EXISTS public.zora_issue_warning(uuid, text, text, text, jsonb, uuid, boolean), public.zora_revoke_warning(uuid, uuid, text), public.zora_reset_warnings(uuid, uuid, text), public.zora_suspend_user(uuid, text, text, uuid, text, jsonb), public.zora_restore_user(uuid, uuid, text), public.zora_review_appeal(uuid, uuid, text, text), public.zora_ensure_moderation(uuid), public.zora_require_admin(uuid), public.zora_is_admin(uuid), public.zora_auth_uid(), public.zora_notify(uuid, text, text, text), public.zora_audit(uuid, text, uuid, text, jsonb, jsonb), public.zora_block_suspended_progress(), public.zora_guard_profile_progress(), public.zora_guard_user_role() CASCADE`);
  console.log(`Rolled back ${TABLES.length} tables.`);
} catch (error) {
  console.error("Rollback failed:", error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  await client.end({ timeout: 5 });
}
