import { randomBytes, scrypt as scryptCb, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

const scrypt = promisify(scryptCb);

type BunLike = { password: { hash: (v: string, o: { algorithm: "argon2id"; memoryCost: number; timeCost: number }) => Promise<string>; verify: (v: string, hash: string) => Promise<boolean> } };

function bun(): BunLike | null {
  const value = (globalThis as unknown as { Bun?: BunLike }).Bun;
  return value?.password ? value : null;
}

/** Argon2id under Bun, scrypt as the portable fallback. */
export async function hashPassword(password: string): Promise<string> {
  const runtime = bun();
  if (runtime) {
    return runtime.password.hash(password, { algorithm: "argon2id", memoryCost: 19456, timeCost: 2 });
  }
  const salt = randomBytes(16).toString("hex");
  const derived = (await scrypt(password, salt, 64)) as Buffer;
  return `scrypt$${salt}$${derived.toString("hex")}`;
}

export async function verifyPassword(password: string, stored: string | null): Promise<boolean> {
  if (!stored) return false;
  if (stored.startsWith("scrypt$")) {
    const [, salt, hash] = stored.split("$");
    if (!salt || !hash) return false;
    const derived = (await scrypt(password, salt, 64)) as Buffer;
    const expected = Buffer.from(hash, "hex");
    return expected.length === derived.length && timingSafeEqual(expected, derived);
  }
  const runtime = bun();
  if (!runtime) return false;
  try {
    return await runtime.password.verify(password, stored);
  } catch {
    return false;
  }
}

export type PasswordProblem = "short" | "weak" | "long" | null;

/** 10+ characters, at least one letter and one digit. */
export function checkPassword(password: string): PasswordProblem {
  if (password.length < 10) return "short";
  if (password.length > 200) return "long";
  if (!/[a-zA-Z]/.test(password) || !/[0-9]/.test(password)) return "weak";
  return null;
}
