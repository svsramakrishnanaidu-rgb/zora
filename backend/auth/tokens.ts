import { createHash, randomBytes } from "node:crypto";

/** A URL safe token. Only the hash is stored in the database. */
export function newToken(bytes = 32) {
  return randomBytes(bytes).toString("base64url");
}

export function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export function emailIsValid(email: string) {
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[a-zA-Z]{2,}$/.test(email);
}

export function normalizeEmail(email: string) {
  return email.trim().toLowerCase();
}

export function daysFromNow(days: number) {
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000);
}

export function minutesFromNow(minutes: number) {
  return new Date(Date.now() + minutes * 60 * 1000);
}
