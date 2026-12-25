import { NextResponse } from "next/server";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { currentSession } from "@/lib/auth/session";
import { metricsSnapshot, activeStreamCount } from "@/lib/observability/metrics";
import { cacheStats, zeoStatus } from "@/lib/ai/zeo";
import { sharedCacheStats } from "@/lib/cache";
import { rateLimitStats } from "@/lib/rate-limit";
import { redisCircuitSnapshot } from "@/lib/redis";
import { resilienceSnapshot } from "@/lib/resilience";
import { queueSnapshot } from "@/lib/jobs/queue";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteAudit = {
  generatedAt?: string;
  baseUrl?: string;
  routes?: { path: string; status: number; ttfbMs: number; htmlKb: number; firstLoadKb: number | null; consoleErrors: number; failedRequests: number }[];
  vitals?: Record<string, { lcp: number; cls: number; ttfb: number; fcp: number; tbt: number; samples: number }>;
};

async function readAudit(): Promise<RouteAudit | null> {
  try {
    const file = path.join(process.cwd(), "docs", "route-audit.json");
    return JSON.parse(await readFile(file, "utf8")) as RouteAudit;
  } catch {
    return null;
  }
}

export async function GET() {
  const user = await currentSession();
  if (!user) return NextResponse.json({ error: "sign_in_required" }, { status: 401 });
  if (user.role !== "admin") return NextResponse.json({ error: "forbidden" }, { status: 403 });

  const zeo = zeoStatus();
  const [audit, queue] = await Promise.all([readAudit(), queueSnapshot()]);
  const metrics = metricsSnapshot({ cache: cacheStats(), activeStreams: activeStreamCount() });

  return NextResponse.json(
    {
      sampledAt: new Date().toISOString(),
      metrics,
      ai: {
        budget: zeo.budget,
        cache: zeo.cache,
        providers: zeo.providers.map((provider) => ({
          id: provider.id,
          label: provider.label,
          configured: provider.configured,
          model: provider.model,
          ok: provider.health.ok,
          fail: provider.health.fail,
          latencyMs: provider.health.latencyMs,
          cooldown: provider.health.cooldown,
          lastError: provider.health.lastError,
        })),
      },
      shared: {
        cache: sharedCacheStats(),
        rateLimit: rateLimitStats(),
        redisCircuit: redisCircuitSnapshot(),
        resilience: resilienceSnapshot(),
        queue,
      },
      audit,
      note: "Route and web vitals values come from docs/route-audit.json, written by scripts/audit-routes.ts on this machine. They are laboratory samples, not field data.",
    },
    { headers: { "cache-control": "no-store" } },
  );
}
