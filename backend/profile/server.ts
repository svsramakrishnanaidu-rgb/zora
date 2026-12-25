import { and, eq, sql } from "drizzle-orm";
import { getDb } from "@/backend/db/index";
import { profileCustomizations, profileMedia } from "@/database/schema";
import { DEFAULT_PROFILE_CONFIG, normalizeProfileConfig, type ProfileConfig } from "@/packages/shared/profile-config";

export async function getProfileConfigForUser(userId: string): Promise<ProfileConfig> {
  const db = getDb();
  if (!db) return DEFAULT_PROFILE_CONFIG;
  const rows = await db
    .select({ config: profileCustomizations.config })
    .from(profileCustomizations)
    .where(eq(profileCustomizations.userId, userId))
    .limit(1);
  return normalizeProfileConfig(rows[0]?.config);
}

export async function saveProfileConfigForUser(userId: string, config: ProfileConfig): Promise<ProfileConfig> {
  const db = getDb();
  if (!db) throw new Error("db_not_configured");
  const normalized = normalizeProfileConfig(config);
  await db
    .insert(profileCustomizations)
    .values({ userId, config: normalized })
    .onConflictDoUpdate({
      target: profileCustomizations.userId,
      set: { config: normalized, updatedAt: new Date() },
      // Compare JSONB inside the upsert so unchanged settings need no preflight read.
      setWhere: sql`${profileCustomizations.config} IS DISTINCT FROM excluded.config`,
    });
  return normalized;
}

export async function saveProfileMediaForUser(
  userId: string,
  kind: "avatar" | "banner",
  mimeType: string,
  base64: string,
): Promise<void> {
  const db = getDb();
  if (!db) throw new Error("db_not_configured");
  await db
    .insert(profileMedia)
    .values({ userId, kind, mimeType, data: base64 })
    .onConflictDoUpdate({
      target: [profileMedia.userId, profileMedia.kind],
      set: { mimeType, data: base64, updatedAt: new Date() },
    });
}

export async function getProfileMediaForUser(
  userId: string,
  kind: "avatar" | "banner",
): Promise<{ mimeType: string; data: string } | null> {
  const db = getDb();
  if (!db) return null;
  const rows = await db
    .select({ mimeType: profileMedia.mimeType, data: profileMedia.data })
    .from(profileMedia)
    .where(and(eq(profileMedia.userId, userId), eq(profileMedia.kind, kind)))
    .limit(1);
  return rows[0] ?? null;
}
