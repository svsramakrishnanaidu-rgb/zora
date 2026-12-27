import { NextResponse } from "next/server";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { currentSession } from "@/backend/auth/session";
import { isMfaEnabled } from "@/backend/auth/mfa";
import { flagUnauthorizedApi } from "@/backend/moderation/guard";
import { clientKey, rateLimit } from "@/backend/platform/rate-limit";
import { metricsSnapshot, activeStreamCount } from "@/backend/platform/observability/metrics";
import { cacheStats, zeoStatus } from "@/services/ai/zeo";
import { sharedCacheStats } from "@/backend/platform/cache";
import { rateLimitStats } from "@/backend/platform/rate-limit";
import { redisCircuitSnapshot } from "@/backend/platform/redis";
import { resilienceSnapshot } from "@/backend/platform/resilience";
import { queueSnapshot } from "@/services/worker/jobs/queue";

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

export async function GET(request: Request) {
  const user = await currentSession();
  if (!user) return NextResponse.json({ error: "sign_in_required" }, { status: 401 });
  if (user.role !== "admin") {
    await flagUnauthorizedApi({ userId: user.id, request, path: "/api/admin/performance", method: "GET", write: false });
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }
  if (!(await isMfaEnabled(user.id))) {
    return NextResponse.json({ error: "mfa_required", message: "Turn on two-step verification before using admin tools." }, { status: 403 });
  }
  const limit = await rateLimit(clientKey(request, `admin-perf:${user.id}`), 60, 60_000);
  if (!limit.ok) return NextResponse.json({ error: "rate_limited" }, { status: 429, headers: { "retry-after": "60" } });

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
      note: "Route and web vitals values come from docs/route-audit.json, written by tests/integration/audit-routes.ts on this machine. They are laboratory samples, not field data.",
    },
    { headers: { "cache-control": "no-store" } },
  );
}
