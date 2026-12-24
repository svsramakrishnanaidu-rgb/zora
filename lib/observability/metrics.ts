import { availableParallelism } from "node:os";

/**
 * In-process metrics for the admin performance dashboard.
 * Values are real samples taken in this server process. Nothing is invented.
 * A restart clears the rings, and the dashboard says so.
 */

export type RouteSample = { path: string; ms: number; status: number; at: number };
export type AiSample = {
  provider: string;
  task: string;
  ttftMs: number;
  totalMs: number;
  replyChars: number;
  ok: boolean;
  truncated: boolean;
  at: number;
};
export type DbSample = { label: string; ms: number; rows: number; at: number };
export type ErrorSample = { path: string; message: string; at: number; status?: number };

const LIMIT = 400;

type Store = {
  routes: RouteSample[];
  ai: AiSample[];
  db: DbSample[];
  errors: ErrorSample[];
  startedAt: number;
};

const globalStore = globalThis as typeof globalThis & { __zoraMetrics?: Store };

function store(): Store {
  if (!globalStore.__zoraMetrics) {
    globalStore.__zoraMetrics = { routes: [], ai: [], db: [], errors: [], startedAt: Date.now() };
  }
  return globalStore.__zoraMetrics;
}

function push<T>(list: T[], item: T) {
  list.push(item);
  if (list.length > LIMIT) list.splice(0, list.length - LIMIT);
}

export function recordRoute(path: string, ms: number, status: number): void {
  push(store().routes, { path, ms: Math.max(0, Math.round(ms)), status, at: Date.now() });
}

export function recordAi(sample: Omit<AiSample, "at">): void {
  push(store().ai, { ...sample, at: Date.now() });
}

export function recordDb(label: string, ms: number, rows = 0): void {
  push(store().db, { label, ms: Math.round(ms), rows, at: Date.now() });
}

export function recordError(path: string, message: string, status?: number): void {
  push(store().errors, { path, message: message.slice(0, 200), status, at: Date.now() });
}

export type Aggregate = { count: number; p50: number; p95: number; max: number; avg: number; errors: number };

function aggregate(values: number[], errors = 0): Aggregate {
  if (values.length === 0) return { count: 0, p50: 0, p95: 0, max: 0, avg: 0, errors };
  const sorted = [...values].sort((a, b) => a - b);
  const at = (p: number) => sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))];
  return {
    count: sorted.length,
    p50: at(0.5),
    p95: at(0.95),
    max: sorted[sorted.length - 1],
    avg: Math.round(sorted.reduce((sum, value) => sum + value, 0) / sorted.length),
    errors,
  };
}

export type MetricsSnapshot = {
  startedAt: string;
  uptimeSeconds: number;
  process: { rssMb: number; heapUsedMb: number; heapTotalMb: number; externalMb: number; cpuUserMs: number; cpuSystemMs: number; cores: number };
  routes: { overall: Aggregate; slow: { path: string; p95: number; count: number }[]; byPath: { path: string; stats: Aggregate }[] };
  ai: {
    overall: Aggregate;
    ttft: Aggregate;
    throughputCharsPerSecond: number;
    truncations: number;
    byProvider: { provider: string; count: number; ok: number; ttftP50: number; totalP50: number }[];
    byTask: { task: string; count: number; p95: number }[];
  };
  db: { overall: Aggregate; byLabel: { label: string; stats: Aggregate }[] };
  errors: ErrorSample[];
  cache: { entries: number; live: number; limit: number; lookups: number; hitRate: number };
  connections: { activeAiStreams: number };
};

export function metricsSnapshot(extra: { cache?: { entries: number; live: number; limit: number; hits?: number; lookups?: number }; activeStreams?: number } = {}): MetricsSnapshot {
  const data = store();
  const memory = process.memoryUsage();
  const cpu = process.cpuUsage();
  const routeValues = data.routes.map((row) => row.ms);
  const routeErrors = data.routes.filter((row) => row.status >= 500).length;

  const byPath = new Map<string, number[]>();
  for (const row of data.routes) {
    const list = byPath.get(row.path) ?? [];
    list.push(row.ms);
    byPath.set(row.path, list);
  }
  const pathRows = [...byPath.entries()]
    .map(([path, values]) => ({ path, stats: aggregate(values) }))
    .sort((a, b) => b.stats.p95 - a.stats.p95);

  const aiValues = data.ai.map((row) => row.totalMs);
  const ttftValues = data.ai.filter((row) => row.ok).map((row) => row.ttftMs);
  const totalChars = data.ai.reduce((sum, row) => sum + row.replyChars, 0);
  const totalSeconds = data.ai.reduce((sum, row) => sum + row.totalMs, 0) / 1000;

  const providerRows = new Map<string, AiSample[]>();
  for (const row of data.ai) {
    const list = providerRows.get(row.provider) ?? [];
    list.push(row);
    providerRows.set(row.provider, list);
  }
  const byTask = new Map<string, number[]>();
  for (const row of data.ai) {
    const list = byTask.get(row.task) ?? [];
    list.push(row.totalMs);
    byTask.set(row.task, list);
  }

  const dbValues = data.db.map((row) => row.ms);
  const dbByLabel = new Map<string, number[]>();
  for (const row of data.db) {
    const list = dbByLabel.get(row.label) ?? [];
    list.push(row.ms);
    dbByLabel.set(row.label, list);
  }

  const hits = extra.cache?.hits ?? 0;
  const lookups = extra.cache?.lookups ?? 0;

  return {
    startedAt: new Date(data.startedAt).toISOString(),
    uptimeSeconds: Math.round((Date.now() - data.startedAt) / 1000),
    process: {
      rssMb: Math.round(memory.rss / 1048576),
      heapUsedMb: Math.round(memory.heapUsed / 1048576),
      heapTotalMb: Math.round(memory.heapTotal / 1048576),
      externalMb: Math.round(memory.external / 1048576),
      cpuUserMs: Math.round(cpu.user / 1000),
      cpuSystemMs: Math.round(cpu.system / 1000),
      cores: availableParallelism(),
    },
    routes: {
      overall: aggregate(routeValues, routeErrors),
      slow: pathRows.filter((row) => row.stats.p95 > 750).slice(0, 8).map((row) => ({ path: row.path, p95: row.stats.p95, count: row.stats.count })),
      byPath: pathRows.slice(0, 20),
    },
    ai: {
      overall: aggregate(aiValues),
      ttft: aggregate(ttftValues),
      throughputCharsPerSecond: totalSeconds > 0 ? Math.round(totalChars / totalSeconds) : 0,
      truncations: data.ai.filter((row) => row.truncated).length,
      byProvider: [...providerRows.entries()].map(([provider, rows]) => ({
        provider,
        count: rows.length,
        ok: rows.filter((row) => row.ok).length,
        ttftP50: aggregate(rows.map((row) => row.ttftMs)).p50,
        totalP50: aggregate(rows.map((row) => row.totalMs)).p50,
      })),
      byTask: [...byTask.entries()].map(([task, values]) => ({ task, count: values.length, p95: aggregate(values).p95 })),
    },
    db: {
      overall: aggregate(dbValues),
      byLabel: [...dbByLabel.entries()].map(([label, values]) => ({ label, stats: aggregate(values) })),
    },
    errors: [...data.errors].reverse().slice(0, 20),
    cache: {
      entries: extra.cache?.entries ?? 0,
      live: extra.cache?.live ?? 0,
      limit: extra.cache?.limit ?? 0,
      lookups,
      hitRate: lookups > 0 ? Math.round((hits / lookups) * 1000) / 10 : 0,
    },
    connections: { activeAiStreams: extra.activeStreams ?? 0 },
  };
}

let activeStreams = 0;
export function streamOpened(): void {
  activeStreams += 1;
}
export function streamClosed(): void {
  activeStreams = Math.max(0, activeStreams - 1);
}
export function activeStreamCount(): number {
  return activeStreams;
}
