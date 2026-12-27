import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  randomBytes,
  scryptSync,
  timingSafeEqual,
} from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { getDb } from "@/backend/db/index";
import { profiles, users } from "@/database/schema";

const BASE32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
const TOTP_PERIOD_SECONDS = 30;
const TOTP_DIGITS = 6;
const MFA_KEY_PATH = "mfa";
const RECOVERY_CODE_COUNT = 8;

export type MfaConfig = {
  enabled?: boolean;
  secret?: string;
  pendingSecret?: string;
  pendingExpiresAt?: string;
  recoveryHashes?: string[];
  lastCounter?: number;
  updatedAt?: string;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

export function readMfaConfig(settings: unknown): MfaConfig {
  if (!isRecord(settings)) return {};
  const raw = settings[MFA_KEY_PATH];
  if (!isRecord(raw)) return {};
  const config: MfaConfig = {};
  if (raw.enabled === true) config.enabled = true;
  if (typeof raw.secret === "string" && raw.secret.length > 0) config.secret = raw.secret;
  if (typeof raw.pendingSecret === "string" && raw.pendingSecret.length > 0) config.pendingSecret = raw.pendingSecret;
  if (typeof raw.pendingExpiresAt === "string") config.pendingExpiresAt = raw.pendingExpiresAt;
  if (Array.isArray(raw.recoveryHashes)) {
    config.recoveryHashes = raw.recoveryHashes.filter((item): item is string => typeof item === "string").slice(0, 32);
  }
  if (typeof raw.lastCounter === "number" && Number.isFinite(raw.lastCounter)) config.lastCounter = Math.floor(raw.lastCounter);
  if (typeof raw.updatedAt === "string") config.updatedAt = raw.updatedAt;
  return config;
}

/** Removes the MFA secret and recovery hashes before a profile leaves the server. */
export function stripMfaFromSettings(settings: unknown): unknown {
  if (!isRecord(settings)) return settings;
  const rest = { ...settings };
  delete rest[MFA_KEY_PATH];
  return rest;
}

export function withoutMfaFields<T extends { settings?: unknown }>(profile: T): T {
  if (!profile || !("settings" in profile)) return profile;
  return { ...profile, settings: stripMfaFromSettings(profile.settings) };
}

export function base32Encode(buffer: Buffer): string {
  let bits = 0;
  let value = 0;
  let output = "";
  for (const byte of buffer) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      output += BASE32[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) output += BASE32[(value << (5 - bits)) & 31];
  return output;
}

export function base32Decode(input: string): Buffer {
  const clean = input.toUpperCase().replace(/=+$/g, "").replace(/\s+/g, "");
  if (!clean || /[^A-Z2-7]/.test(clean)) throw new Error("invalid_base32");
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (const char of clean) {
    value = (value << 5) | BASE32.indexOf(char);
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

export function generateTotpSecret(): string {
  return base32Encode(randomBytes(20));
}

export function hotp(secret: string, counter: number): string {
  const key = base32Decode(secret);
  const message = Buffer.alloc(8);
  message.writeBigUInt64BE(BigInt(counter));
  const digest = createHmac("sha1", key).update(message).digest();
  const offset = digest[digest.length - 1] & 0x0f;
  const binary =
    ((digest[offset] & 0x7f) << 24) |
    ((digest[offset + 1] & 0xff) << 16) |
    ((digest[offset + 2] & 0xff) << 8) |
    (digest[offset + 3] & 0xff);
  return String(binary % 10 ** TOTP_DIGITS).padStart(TOTP_DIGITS, "0");
}

/** Returns the matched time counter, or null. Accepts one step of clock drift. */
export function verifyTotp(secret: string, code: string, now = Date.now(), window = 1): number | null {
  if (!/^\d{6}$/.test(code)) return null;
  let counter: number;
  try {
    counter = Math.floor(now / 1000 / TOTP_PERIOD_SECONDS);
  } catch {
    return null;
  }
  const expectedBytes = Buffer.from(code);
  for (let drift = -window; drift <= window; drift += 1) {
    const candidate = counter + drift;
    if (candidate < 0) continue;
    let expected: string;
    try {
      expected = hotp(secret, candidate);
    } catch {
      return null;
    }
    const candidateBytes = Buffer.from(expected);
    if (candidateBytes.length === expectedBytes.length && timingSafeEqual(candidateBytes, expectedBytes)) return candidate;
  }
  return null;
}

function encryptionKey(): Buffer {
  const material = process.env.MFA_ENCRYPTION_KEY || process.env.AUTH_SECRET;
  if (!material || material.length < 16) throw new Error("mfa_not_configured");
  return scryptSync(material, "zora:mfa:encryption:v1", 32);
}

export function encryptMfaSecret(secret: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(), iv);
  cipher.setAAD(Buffer.from("zora:mfa:v1"));
  const encrypted = Buffer.concat([cipher.update(secret, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v1.${iv.toString("base64url")}.${tag.toString("base64url")}.${encrypted.toString("base64url")}`;
}

export function decryptMfaSecret(payload: string): string {
  const parts = payload.split(".");
  if (parts.length !== 4 || parts[0] !== "v1") throw new Error("invalid_mfa_secret");
  const iv = Buffer.from(parts[1], "base64url");
  const tag = Buffer.from(parts[2], "base64url");
  const encrypted = Buffer.from(parts[3], "base64url");
  if (iv.length !== 12 || tag.length !== 16 || encrypted.length === 0 || encrypted.length > 256) {
    throw new Error("invalid_mfa_secret");
  }
  const decipher = createDecipheriv("aes-256-gcm", encryptionKey(), iv);
  decipher.setAAD(Buffer.from("zora:mfa:v1"));
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(encrypted), decipher.final()]).toString("utf8");
}

export function normalizeRecoveryCode(code: string): string {
  return code.toUpperCase().replace(/[^A-Z2-7]/g, "");
}

export function hashRecoveryCode(code: string): string {
  return createHash("sha256").update(`zora-recovery:${normalizeRecoveryCode(code)}`).digest("hex");
}

export function generateRecoveryCodes(count = RECOVERY_CODE_COUNT): string[] {
  const codes: string[] = [];
  while (codes.length < count) {
    const raw = base32Encode(randomBytes(7)).slice(0, 10);
    if (raw.length === 10) codes.push(`${raw.slice(0, 5)}-${raw.slice(5)}`);
  }
  return [...new Set(codes)];
}

export function totpUri(secret: string, email: string): string {
  const label = encodeURIComponent(`ZORA:${email}`);
  const params = new URLSearchParams({
    secret,
    issuer: "ZORA",
    algorithm: "SHA1",
    digits: String(TOTP_DIGITS),
    period: String(TOTP_PERIOD_SECONDS),
  });
  return `otpauth://totp/${label}?${params.toString()}`;
}

export async function getMfaConfig(userId: string): Promise<MfaConfig> {
  const db = getDb();
  if (!db) return {};
  const rows = await db.select({ settings: profiles.settings }).from(profiles).where(eq(profiles.userId, userId)).limit(1);
  return readMfaConfig(rows[0]?.settings);
}

export async function isMfaEnabled(userId: string): Promise<boolean> {
  const config = await getMfaConfig(userId);
  return Boolean(config.enabled && config.secret);
}

export async function saveMfaConfig(userId: string, config: MfaConfig): Promise<void> {
  const db = getDb();
  if (!db) throw new Error("db_not_configured");
  const rows = await db.select({ settings: profiles.settings }).from(profiles).where(eq(profiles.userId, userId)).limit(1);
  if (!rows[0]) {
    const userRows = await db.select({ name: users.name }).from(users).where(eq(users.id, userId)).limit(1);
    await db
      .insert(profiles)
      .values({
        userId,
        displayName: userRows[0]?.name ?? "Learner",
        settings: { [MFA_KEY_PATH]: config },
      });
    return;
  }
  // Merge only the mfa key atomically so a concurrent settings write cannot drop it.
  await db
    .update(profiles)
    .set({
      settings: sql`${profiles.settings} || jsonb_build_object(${MFA_KEY_PATH}::text, ${JSON.stringify(config)}::jsonb)`,
      updatedAt: new Date(),
    })
    .where(eq(profiles.userId, userId));
}

export async function clearMfaConfig(userId: string): Promise<void> {
  const db = getDb();
  if (!db) throw new Error("db_not_configured");
  const rows = await db.select({ userId: profiles.userId }).from(profiles).where(eq(profiles.userId, userId)).limit(1);
  if (!rows[0]) return;
  await db
    .update(profiles)
    .set({ settings: sql`${profiles.settings} - ${MFA_KEY_PATH}::text`, updatedAt: new Date() })
    .where(eq(profiles.userId, userId));
}

export type SecondFactorResult =
  | { ok: true; method: "totp" | "recovery"; remaining?: number }
  | { ok: false };

/** Verifies a TOTP code (single use per time step) or a one-time recovery code. */
export async function verifySecondFactor(userId: string, input: string): Promise<SecondFactorResult> {
  const code = String(input ?? "").trim();
  if (!code || code.length > 32) return { ok: false };
  const config = await getMfaConfig(userId);
  if (!config.enabled || !config.secret) return { ok: false };

  if (/^\d{6}$/.test(code)) {
    let secret: string;
    try {
      secret = decryptMfaSecret(config.secret);
    } catch {
      return { ok: false };
    }
    const counter = verifyTotp(secret, code);
    if (counter === null) return { ok: false };
    const latest = await getMfaConfig(userId);
    if (!latest.enabled || !latest.secret) return { ok: false };
    if (typeof latest.lastCounter === "number" && counter <= latest.lastCounter) return { ok: false };
    await saveMfaConfig(userId, { ...latest, lastCounter: counter, updatedAt: new Date().toISOString() });
    return { ok: true, method: "totp" };
  }

  const hashes = config.recoveryHashes ?? [];
  if (hashes.length === 0) return { ok: false };
  const got = Buffer.from(hashRecoveryCode(code), "hex");
  let matched = -1;
  for (let i = 0; i < hashes.length; i += 1) {
    const expected = Buffer.from(hashes[i], "hex");
    if (expected.length === got.length && timingSafeEqual(expected, got)) matched = i;
  }
  if (matched < 0) return { ok: false };
  const latest = await getMfaConfig(userId);
  const latestHashes = latest.recoveryHashes ?? [];
  const index = latestHashes.indexOf(hashes[matched]);
  if (index < 0) return { ok: false };
  const remaining = latestHashes.filter((_, i) => i !== index);
  await saveMfaConfig(userId, { ...latest, recoveryHashes: remaining, updatedAt: new Date().toISOString() });
  return { ok: true, method: "recovery", remaining: remaining.length };
}
