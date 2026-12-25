"use client";

import { useCallback, useEffect, useState } from "react";
import { ArrowClockwise, ChartLine, Warning } from "@phosphor-icons/react";
import { Badge, Button, Panel } from "@/frontend/components/ui";

type Payload = {
  sampledAt: string;
  metrics: {
    startedAt: string;
    uptimeSeconds: number;
    process: { rssMb: number; heapUsedMb: number; heapTotalMb: number; cpuUserMs: number; cpuSystemMs: number };
    routes: { overall: Stats; slow: { path: string; p95: number; count: number }[]; byPath: { path: string; stats: Stats }[] };
    ai: {
      overall: Stats;
      ttft: Stats;
      throughputCharsPerSecond: number;
      truncations: number;
      byProvider: { provider: string; count: number; ok: number; ttftP50: number; totalP50: number }[];
      byTask: { task: string; count: number; p95: number }[];
    };
    db: { overall: Stats; byLabel: { label: string; stats: Stats }[] };
    errors: { path: string; message: string; at: number; status?: number }[];
    cache: { entries: number; live: number; limit: number; hitRate: number };
    connections: { activeAiStreams: number };
  };
  ai: {
    budget: { tokens: number; requests: number; costUsd: number; limitTokens: number; limitCostUsd: number; blocked: number };
    providers: { id: string; label: string; configured: boolean; model: string; ok: number; fail: number; latencyMs: number; cooldown: boolean; lastError: string | null }[];
  };
  audit: {
    generatedAt?: string;
    baseUrl?: string;
    routes?: { path: string; status: number; ttfbMs: number; htmlKb: number; firstLoadKb: number | null; consoleErrors: number; failedRequests: number }[];
    vitals?: Record<string, { lcp: number; cls: number; ttfb: number; fcp: number; tbt: number; samples: number }>;
  } | null;
};

type Stats = { count: number; p50: number; p95: number; max: number; avg: number; errors: number };

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-lg border border-line-soft bg-abyss p-2.5">
      <p className="caption-5 text-dim">{label}</p>
      <p className="title-4 mt-0.5 text-ink">{value}</p>
      {hint ? <p className="caption-5 mt-0.5 text-dim">{hint}</p> : null}
    </div>
  );
}

function ms(value: number): string {
  return value >= 1000 ? `${(value / 1000).toFixed(2)} s` : `${value} ms`;
}

export function PerformanceDashboard() {
  const [data, setData] = useState<Payload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [auto, setAuto] = useState(true);

  const load = useCallback(async () => {
    try {
      const response = await fetch("/api/admin/performance", { cache: "no-store" });
      if (!response.ok) {
        setError(response.status === 403 ? "This page needs an admin account." : "Performance data is not available.");
        return;
      }
      setData((await response.json()) as Payload);
      setError(null);
    } catch {
      setError("The server did not answer. Check the connection.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
    if (!auto) return;
    const timer = window.setInterval(() => void load(), 15_000);
    return () => window.clearInterval(timer);
  }, [auto, load]);

  if (loading && !data) {
    return <Panel className="p-4"><p className="caption-2 text-muted">Reading live server metrics…</p></Panel>;
  }
  if (error && !data) {
    return (
      <Panel className="p-4">
        <p className="heading-6">No data</p>
        <p className="caption-2 mt-1 text-muted">{error}</p>
        <Button size="sm" className="mt-2" onClick={() => void load()}>Try again</Button>
      </Panel>
    );
  }
  if (!data) return null;

  const { metrics, ai, audit } = data;
  const routes = audit?.routes ?? [];

  return (
    <div className="space-y-3">
      <Panel className="p-4">
        <div className="flex flex-wrap items-center gap-2">
          <ChartLine size={18} className="text-cyan" aria-hidden="true" />
          <h2 className="heading-6">Live server health</h2>
          <Badge tone="mint">sampled {new Date(data.sampledAt).toLocaleTimeString()}</Badge>
          <span className="ml-auto flex items-center gap-1.5">
            <label className="caption-2 flex items-center gap-1.5 text-dim">
              <input type="checkbox" checked={auto} onChange={(event) => setAuto(event.target.checked)} className="h-3.5 w-3.5 accent-[#2bd4e8]" />
              auto refresh
            </label>
            <Button size="sm" variant="secondary" onClick={() => void load()}>
              <ArrowClockwise size={13} aria-hidden="true" /> Refresh
            </Button>
          </span>
        </div>
        <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          <Stat label="Process memory" value={`${metrics.process.rssMb} MB`} hint={`heap ${metrics.process.heapUsedMb} of ${metrics.process.heapTotalMb} MB`} />
          <Stat label="CPU time" value={`${(metrics.process.cpuUserMs / 1000).toFixed(1)} s user`} hint={`${(metrics.process.cpuSystemMs / 1000).toFixed(1)} s system since start`} />
          <Stat label="Uptime" value={`${Math.round(metrics.uptimeSeconds / 60)} min`} hint={`metrics since ${new Date(metrics.startedAt).toLocaleTimeString()}`} />
          <Stat label="Active AI streams" value={String(metrics.connections.activeAiStreams)} hint={`cache ${metrics.cache.live}/${metrics.cache.limit} live`} />
        </div>
      </Panel>

      <div className="grid gap-3 lg:grid-cols-2">
        <Panel className="p-4">
          <h2 className="heading-6">AI latency</h2>
          <div className="mt-2 grid grid-cols-2 gap-2">
            <Stat label="First token (p50)" value={metrics.ai.ttft.count ? ms(metrics.ai.ttft.p50) : "no sample"} hint={`${metrics.ai.ttft.count} samples`} />
            <Stat label="First token (p95)" value={metrics.ai.ttft.count ? ms(metrics.ai.ttft.p95) : "no sample"} />
            <Stat label="Full answer (p50)" value={metrics.ai.overall.count ? ms(metrics.ai.overall.p50) : "no sample"} />
            <Stat label="Stream speed" value={`${metrics.ai.throughputCharsPerSecond} chars/s`} hint={`${metrics.ai.truncations} truncated answers`} />
          </div>
          {metrics.ai.byProvider.length === 0 ? (
            <p className="caption-2 mt-2 text-muted">No AI request has been measured in this server process yet.</p>
          ) : (
            <table className="mt-3 w-full text-left text-sm">
              <thead>
                <tr className="caption-5 text-dim">
                  <th className="py-1">Provider</th><th>Requests</th><th>First token</th><th>Total</th>
                </tr>
              </thead>
              <tbody>
                {metrics.ai.byProvider.map((row) => (
                  <tr key={row.provider} className="border-t border-line-soft">
                    <td className="py-1 text-ink">{row.provider}</td>
                    <td className="text-muted">{row.ok}/{row.count}</td>
                    <td className="text-muted">{ms(row.ttftP50)}</td>
                    <td className="text-muted">{ms(row.totalP50)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Panel>

        <Panel className="p-4">
          <h2 className="heading-6">Providers</h2>
          <ul className="mt-2 space-y-1.5">
            {ai.providers.map((provider) => (
              <li key={provider.id} className="flex flex-wrap items-center gap-2 rounded-lg border border-line-soft bg-abyss px-2 py-1.5">
                <span className="body-6 text-ink">{provider.label}</span>
                <Badge tone={!provider.configured ? "neutral" : provider.cooldown ? "gold" : "mint"}>
                  {!provider.configured ? "no key" : provider.cooldown ? "cooling down" : "ready"}
                </Badge>
                <span className="caption-5 text-dim">{provider.model}</span>
                <span className="caption-5 ml-auto text-muted">
                  {provider.ok} ok · {provider.fail} fail · {provider.latencyMs ? `${provider.latencyMs} ms` : "untimed"}
                </span>
              </li>
            ))}
          </ul>
          <p className="caption-5 mt-2 text-dim">
            Daily budget: {ai.budget.tokens.toLocaleString()} of {ai.budget.limitTokens.toLocaleString()} tokens · {ai.budget.requests} requests · ${ai.budget.costUsd.toFixed(4)} of ${ai.budget.limitCostUsd}.
          </p>
        </Panel>
      </div>

      <Panel className="p-4">
        <h2 className="heading-6">API and database timing</h2>
        <div className="mt-2 grid gap-2 sm:grid-cols-3">
          <Stat label="API p50" value={metrics.routes.overall.count ? ms(metrics.routes.overall.p50) : "no sample"} hint={`${metrics.routes.overall.count} requests, ${metrics.routes.overall.errors} server errors`} />
          <Stat label="API p95" value={metrics.routes.overall.count ? ms(metrics.routes.overall.p95) : "no sample"} />
          <Stat label="Database p50" value={metrics.db.overall.count ? ms(metrics.db.overall.p50) : "no sample"} hint={`${metrics.db.overall.count} queries sampled`} />
        </div>
        {metrics.routes.slow.length > 0 ? (
          <div className="mt-3">
            <p className="caption-2 flex items-center gap-1.5 text-[#e8c98a]"><Warning size={13} aria-hidden="true" /> Slow routes (p95 above 750 ms)</p>
            <ul className="mt-1 space-y-0.5">
              {metrics.routes.slow.map((row) => (
                <li key={row.path} className="caption-2 text-muted">{row.path} · p95 {ms(row.p95)} over {row.count} samples</li>
              ))}
            </ul>
          </div>
        ) : (
          <p className="caption-2 mt-2 text-muted">No route reached 750 ms at p95 in this process.</p>
        )}
        {metrics.routes.byPath.length > 0 ? (
          <table className="mt-3 w-full text-left text-sm">
            <thead><tr className="caption-5 text-dim"><th className="py-1">Path</th><th>Count</th><th>p50</th><th>p95</th><th>Max</th></tr></thead>
            <tbody>
              {metrics.routes.byPath.slice(0, 12).map((row) => (
                <tr key={row.path} className="border-t border-line-soft">
                  <td className="py-1 text-ink">{row.path}</td>
                  <td className="text-muted">{row.stats.count}</td>
                  <td className="text-muted">{ms(row.stats.p50)}</td>
                  <td className="text-muted">{ms(row.stats.p95)}</td>
                  <td className="text-muted">{ms(row.stats.max)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : null}
      </Panel>

      <Panel className="p-4">
        <h2 className="heading-6">Route audit</h2>
        {routes.length === 0 ? (
          <p className="caption-2 mt-2 text-muted">
            No audit file yet. Run <code className="rounded bg-panel px-1">bun run audit:routes</code> against the production server to write docs/route-audit.json.
          </p>
        ) : (
          <>
            <p className="caption-2 mt-1 text-dim">Generated {audit?.generatedAt ? new Date(audit.generatedAt).toLocaleString() : "unknown"} against {audit?.baseUrl ?? "the local server"}.</p>
            <div className="mt-2 max-h-[360px] overflow-auto">
              <table className="w-full text-left text-sm">
                <thead><tr className="caption-5 text-dim"><th className="py-1">Route</th><th>Status</th><th>TTFB</th><th>HTML</th><th>First load JS</th><th>Console</th><th>Network</th></tr></thead>
                <tbody>
                  {routes.map((row) => (
                    <tr key={row.path} className="border-t border-line-soft">
                      <td className="py-1 text-ink">{row.path}</td>
                      <td className={row.status >= 400 ? "text-[#f0a8a0]" : "text-muted"}>{row.status}</td>
                      <td className="text-muted">{ms(row.ttfbMs)}</td>
                      <td className="text-muted">{row.htmlKb} kB</td>
                      <td className="text-muted">{row.firstLoadKb === null ? "—" : `${row.firstLoadKb} kB`}</td>
                      <td className={row.consoleErrors > 0 ? "text-[#f0a8a0]" : "text-muted"}>{row.consoleErrors}</td>
                      <td className={row.failedRequests > 0 ? "text-[#f0a8a0]" : "text-muted"}>{row.failedRequests}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </Panel>

      {audit?.vitals ? (
        <Panel className="p-4">
          <h2 className="heading-6">Core Web Vitals (laboratory)</h2>
          <div className="mt-2 grid gap-2 sm:grid-cols-3">
            {Object.entries(audit.vitals).map(([route, value]) => (
              <div key={route} className="rounded-lg border border-line-soft bg-abyss p-2.5">
                <p className="body-6 text-ink">{route}</p>
                <p className="caption-2 text-muted">LCP {value.lcp} ms · CLS {value.cls}</p>
                <p className="caption-2 text-muted">FCP {value.fcp} ms · TTFB {value.ttfb} ms · TBT {value.tbt} ms</p>
                <p className="caption-5 text-dim">{value.samples} samples</p>
              </div>
            ))}
          </div>
          <p className="caption-5 mt-2 text-dim">Laboratory values from one machine and one Chromium build. They are not field data.</p>
        </Panel>
      ) : null}

      <Panel className="p-4">
        <h2 className="heading-6">Recent errors</h2>
        {metrics.errors.length === 0 ? (
          <p className="caption-2 mt-2 text-muted">No error was recorded in this process.</p>
        ) : (
          <ul className="mt-2 space-y-1">
            {metrics.errors.map((row, index) => (
              <li key={`${row.at}-${index}`} className="caption-2 text-muted">
                {new Date(row.at).toLocaleTimeString()} · {row.path} · {row.status ?? "—"} · {row.message}
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}
