export type ProviderHealth = {
  ok: number;
  fail: number;
  streak: number;
  latencyMs: number;
  ttftMs: number;
  cooldownUntil: number;
  lastStatus?: number;
  lastError?: string;
  lastOkAt?: string;
};

const store = globalThis as typeof globalThis & { __zeoHealth?: Map<string, ProviderHealth> };

function map(): Map<string, ProviderHealth> {
  if (!store.__zeoHealth) store.__zeoHealth = new Map();
  return store.__zeoHealth;
}

export function healthOf(id: string): ProviderHealth {
  return map().get(id) ?? { ok: 0, fail: 0, streak: 0, latencyMs: 0, ttftMs: 0, cooldownUntil: 0 };
}

export function recordSuccess(id: string, latencyMs: number, ttftMs?: number): void {
  const current = healthOf(id);
  const blend = (old: number, next: number) => (old === 0 ? next : Math.round(old * 0.7 + next * 0.3));
  map().set(id, {
    ...current,
    ok: current.ok + 1,
    streak: 0,
    latencyMs: blend(current.latencyMs, latencyMs),
    ttftMs: ttftMs ? blend(current.ttftMs, ttftMs) : current.ttftMs,
    cooldownUntil: 0,
    lastStatus: 200,
    lastOkAt: new Date().toISOString(),
  });
}

/**
 * A failure opens the circuit for a short time. The wait grows with every
 * consecutive failure, so a dead key does not cost 15 seconds on each request.
 */
export function recordFailure(id: string, status?: number, reason?: string): void {
  const current = healthOf(id);
  const now = Date.now();
  const streak = current.streak + 1;
  let cooldown = status === 401 || status === 403 ? 300_000 : status === 429 ? 60_000 : 20_000;
  if (streak >= 3) cooldown = Math.min(300_000, cooldown * streak);
  map().set(id, {
    ...current,
    fail: current.fail + 1,
    streak,
    cooldownUntil: now + cooldown,
    lastStatus: status,
    lastError: reason ?? (status ? `HTTP ${status}` : "network"),
  });
}

export function inCooldown(id: string, now = Date.now()): boolean {
  return healthOf(id).cooldownUntil > now;
}

export function healthSnapshot(): Record<string, ProviderHealth> {
  return Object.fromEntries(map());
}

/** Which providers are closed right now. Used by the admin dashboard and tests. */
export function circuitState(): Record<string, "closed" | "open"> {
  const now = Date.now();
  return Object.fromEntries([...map().entries()].map(([id, health]) => [id, health.cooldownUntil > now ? "open" : "closed"]));
}

/**
 * Adaptive timeout: a provider that has answered quickly earns a tighter
 * limit, and a provider that has been slow gets more room once. The value
 * stays inside 6–25 seconds.
 */
export function timeoutFor(id: string): number {
  const health = healthOf(id);
  const base = Number(process.env.ZEO_PROVIDER_TIMEOUT_MS ?? 15000);
  if (health.ttftMs <= 0) return base;
  return Math.max(6000, Math.min(25000, Math.round(health.ttftMs * 6 + 4000)));
}

/** Used by tests and by the reset button in the status route. */
export function resetHealth(): void {
  map().clear();
}
