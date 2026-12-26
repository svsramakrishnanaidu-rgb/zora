import { eq } from "drizzle-orm";
import { getDb } from "@/backend/db/index";
import { auditLogs, users } from "@/database/schema";
import { badRequest, json, readJson, route } from "@/backend/platform/http";
import { rateLimit } from "@/backend/platform/rate-limit";
import { requireSession, revokeOtherSessions } from "@/backend/auth/session";
import { verifyPassword } from "@/backend/auth/password";
import {
  clearMfaConfig,
  decryptMfaSecret,
  encryptMfaSecret,
  generateRecoveryCodes,
  generateTotpSecret,
  getMfaConfig,
  hashRecoveryCode,
  saveMfaConfig,
  totpUri,
  verifySecondFactor,
  verifyTotp,
} from "@/backend/auth/mfa";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const SETUP_MINUTES = 10;

async function passwordHashOf(userId: string): Promise<string | null> {
  const db = getDb();
  if (!db) return null;
  const rows = await db.select({ hash: users.passwordHash }).from(users).where(eq(users.id, userId)).limit(1);
  return rows[0]?.hash ?? null;
}

async function requirePasswordIfPresent(userId: string, password: string | undefined): Promise<void> {
  const hash = await passwordHashOf(userId);
  if (!hash) return;
  if (!password) throw badRequest("Enter your password to continue.", "password_required");
  if (!(await verifyPassword(password, hash))) throw badRequest("The password is not correct.", "bad_password");
}

async function audit(actorId: string, action: string, meta: Record<string, unknown> = {}) {
  const db = getDb();
  if (!db) return;
  try {
    await db.insert(auditLogs).values({ actorId, action, target: actorId, meta });
  } catch {
    // Audit logging must not crash the response path.
  }
}

/** MFA status for the signed-in account. Secrets are never returned. */
export const GET = route(async () => {
  const user = await requireSession();
  const config = await getMfaConfig(user.id);
  const pending =
    !config.enabled && Boolean(config.pendingSecret) && Boolean(config.pendingExpiresAt) && new Date(config.pendingExpiresAt!).getTime() > Date.now();
  return json(200, {
    enabled: Boolean(config.enabled && config.secret),
    setupPending: pending,
    recoveryCodesRemaining: config.recoveryHashes?.length ?? 0,
  });
});

export const POST = route(async (request) => {
  const user = await requireSession();
  const limit = await rateLimit(`mfa:${user.id}`, 20, 60 * 60 * 1000);
  if (!limit.ok) throw badRequest("Too many security changes. Try again later.", "rate_limited");

  const body = await readJson<{ action?: string; code?: string; password?: string }>(request, 4_000);
  const action = body.action ?? "";
  const code = String(body.code ?? "").trim();

  if (action === "setup") {
    const existing = await getMfaConfig(user.id);
    if (existing.enabled && existing.secret) throw badRequest("Two-step verification is already on.", "mfa_already_enabled");
    const secret = generateTotpSecret();
    const now = new Date();
    const expiresAt = new Date(now.getTime() + SETUP_MINUTES * 60 * 1000);
    await saveMfaConfig(user.id, {
      ...existing,
      enabled: false,
      secret: undefined,
      pendingSecret: encryptMfaSecret(secret),
      pendingExpiresAt: expiresAt.toISOString(),
      updatedAt: now.toISOString(),
    });
    await audit(user.id, "mfa.setup_started");
    return json(200, {
      ok: true,
      secret,
      otpauthUri: totpUri(secret, user.email),
      expiresAt: expiresAt.toISOString(),
    });
  }

  if (action === "enable") {
    await requirePasswordIfPresent(user.id, body.password);
    const config = await getMfaConfig(user.id);
    if (config.enabled && config.secret) throw badRequest("Two-step verification is already on.", "mfa_already_enabled");
    if (!config.pendingSecret || !config.pendingExpiresAt || new Date(config.pendingExpiresAt).getTime() <= Date.now()) {
      throw badRequest("The setup code expired. Start setup again.", "mfa_setup_expired");
    }
    let pendingPlain: string;
    try {
      pendingPlain = decryptMfaSecret(config.pendingSecret);
    } catch {
      throw badRequest("The setup code could not be read. Start setup again.", "mfa_setup_invalid");
    }
    const counter = verifyTotp(pendingPlain, code);
    if (counter === null) throw badRequest("That code is not correct. Check your device time and try again.", "bad_code");
    const recoveryCodes = generateRecoveryCodes();
    const recoveryHashes = recoveryCodes.map(hashRecoveryCode);
    await saveMfaConfig(user.id, {
      enabled: true,
      secret: config.pendingSecret,
      recoveryHashes,
      updatedAt: new Date().toISOString(),
    });
    await audit(user.id, "mfa.enabled");
    return json(200, { ok: true, enabled: true, recoveryCodes });
  }

  if (action === "disable") {
    await requirePasswordIfPresent(user.id, body.password);
    const verified = await verifySecondFactor(user.id, code);
    if (!verified.ok) throw badRequest("Enter a valid authenticator or recovery code.", "bad_code");
    await clearMfaConfig(user.id);
    const revoked = await revokeOtherSessions(user.id, user.sessionId);
    await audit(user.id, "mfa.disabled", { revokedSessions: revoked });
    return json(200, { ok: true, enabled: false });
  }

  throw badRequest("Unknown security action.", "bad_action");
});
