/** Admin rules and defaults. Pure and testable. */

export const ROLES = ["learner", "mentor", "admin"] as const;
export type Role = (typeof ROLES)[number];

export const ADMIN_FLAGS = [
  { key: "multiplayer", description: "Lobby, rooms and matches", enabled: true },
  { key: "community", description: "Forum threads and answers", enabled: true },
  { key: "voice", description: "Browser speech input for Professor Zora and interviews", enabled: true },
  { key: "public_profiles", description: "Public developer profiles with consent", enabled: true },
  { key: "arena", description: "Survival and time attack practice", enabled: true },
  { key: "certs", description: "Issue practice certificates from server evidence", enabled: true },
] as const;

/** Only an admin may change a role. No one may remove their own last admin rights. */
export function canChangeRole(input: { actorRole: Role; actorId: string; targetId: string; targetRole: Role; nextRole: Role }): { ok: boolean; reason?: string } {
  if (input.actorRole !== "admin") return { ok: false, reason: "Only an admin can change a role." };
  if (!ROLES.includes(input.nextRole)) return { ok: false, reason: "Unknown role." };
  if (input.actorId === input.targetId && input.nextRole !== "admin") return { ok: false, reason: "You cannot remove your own admin role." };
  if (input.targetRole === "admin" && input.nextRole !== "admin" && input.actorId === input.targetId) return { ok: false, reason: "Keep at least one admin." };
  return { ok: true };
}

/** Admin pages must never cache personal rows in a shared cache. */
export function adminCacheHeaders(): Record<string, string> {
  return { "cache-control": "no-store", "x-robots-tag": "noindex, nofollow" };
}

export type HealthLevel = "ok" | "warn" | "fail";
export function healthLevel(input: { reachable: boolean; latencyMs: number; backlog: number }): HealthLevel {
  if (!input.reachable) return "fail";
  if (input.latencyMs > 400 || input.backlog > 50) return "warn";
  return "ok";
}
