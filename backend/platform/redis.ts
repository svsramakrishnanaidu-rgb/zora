/**
 * Optional Redis REST client for shared rate limits and cached reads.
 * Works with Upstash Redis (REST API). Without URL and token every caller
 * falls back to one-process memory, so local development needs no service.
 *
 * A circuit breaker stops calls for a cooldown after repeated failures, so a
 * Redis outage adds one fast fallback instead of a timeout per request.
 */
import { getBreaker } from "@/backend/platform/resilience";

type RedisRestConfig = { url: string; token: string };

function config(): RedisRestConfig | null {
  const url = process.env.UPSTASH_REDIS_REST_URL ?? process.env.REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN ?? process.env.REDIS_REST_TOKEN;
  if (!url || !token) return null;
  return { url: url.replace(/\/+$/, ""), token };
}

export function redisConfigured(): boolean {
  return config() !== null;
}

const breaker = getBreaker("redis:rest", {
  failureThreshold: 5,
  cooldownMs: 10_000,
  successThreshold: 2,
  windowMs: 30_000,
});

/** Sends one Redis command through the REST API. Throws on HTTP or command errors. */
export async function redisCommand(command: (string | number)[]): Promise<unknown> {
  const current = config();
  if (!current) throw new Error("redis_not_configured");
  const timeoutMs = Math.max(100, Number(process.env.REDIS_TIMEOUT_MS ?? 500));
  return breaker.execute(async () => {
    const response = await fetch(current.url, {
      method: "POST",
      headers: {
        authorization: `Bearer ${current.token}`,
        "content-type": "application/json",
      },
      body: JSON.stringify(command),
      cache: "no-store",
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!response.ok) throw new Error(`redis_http_${response.status}`);
    const data = (await response.json()) as { result?: unknown; error?: string };
    if (data.error) throw new Error(`redis_${data.error}`);
    return data.result;
  });
}

export function redisCircuitSnapshot() {
  return breaker.snapshot();
}
