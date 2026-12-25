/**
 * Reliability helpers for calls to external services and bounded work:
 * circuit breakers, retries with exponential backoff and jitter, timeouts,
 * and a concurrency gate that rejects work instead of building an unbounded queue.
 */

export type CircuitState = "closed" | "open" | "half_open";

export type CircuitOptions = {
  failureThreshold?: number;
  cooldownMs?: number;
  successThreshold?: number;
  windowMs?: number;
};

type CircuitEntry = {
  name: string;
  state: CircuitState;
  failures: number[];
  openedAt: number;
  halfOpenSuccesses: number;
  options: Required<CircuitOptions>;
  calls: number;
  successes: number;
  failed: number;
  rejections: number;
  opened: number;
};

const registry = globalThis as typeof globalThis & {
  __zoraBreakers?: Map<string, CircuitEntry>;
};

function breakers(): Map<string, CircuitEntry> {
  if (!registry.__zoraBreakers) registry.__zoraBreakers = new Map();
  return registry.__zoraBreakers;
}

function entryFor(name: string, options?: CircuitOptions): CircuitEntry {
  const existing = breakers().get(name);
  if (existing) return existing;
  const entry: CircuitEntry = {
    name,
    state: "closed",
    failures: [],
    openedAt: 0,
    halfOpenSuccesses: 0,
    options: {
      failureThreshold: Math.max(1, options?.failureThreshold ?? 5),
      cooldownMs: Math.max(10, options?.cooldownMs ?? 10_000),
      successThreshold: Math.max(1, options?.successThreshold ?? 2),
      windowMs: Math.max(100, options?.windowMs ?? 30_000),
    },
    calls: 0,
    successes: 0,
    failed: 0,
    rejections: 0,
    opened: 0,
  };
  breakers().set(name, entry);
  return entry;
}

export class CircuitBreaker {
  private readonly entry: CircuitEntry;

  constructor(name: string, options?: CircuitOptions) {
    this.entry = entryFor(name, options);
  }

  async execute<T>(fn: () => Promise<T>): Promise<T> {
    const now = Date.now();
    if (!this.canPass(now)) {
      this.entry.rejections += 1;
      throw new Error(`circuit_open:${this.entry.name}`);
    }
    this.entry.calls += 1;
    try {
      const value = await fn();
      this.onSuccess();
      return value;
    } catch (error) {
      this.onFailure();
      throw error;
    }
  }

  private canPass(now: number): boolean {
    const entry = this.entry;
    if (entry.state === "closed") return true;
    if (entry.state === "open") {
      if (now - entry.openedAt >= entry.options.cooldownMs) {
        entry.state = "half_open";
        entry.halfOpenSuccesses = 0;
        return true;
      }
      return false;
    }
    // half_open: one probe at a time is enough; failures re-open at once.
    return true;
  }

  private onSuccess(): void {
    const entry = this.entry;
    entry.successes += 1;
    if (entry.state === "half_open") {
      entry.halfOpenSuccesses += 1;
      if (entry.halfOpenSuccesses >= entry.options.successThreshold) {
        entry.state = "closed";
        entry.failures = [];
        entry.halfOpenSuccesses = 0;
      }
    }
  }

  private onFailure(): void {
    const entry = this.entry;
    entry.failed += 1;
    if (entry.state === "half_open") {
      this.trip(entry);
      return;
    }
    const now = Date.now();
    entry.failures = entry.failures.filter((at) => now - at <= entry.options.windowMs);
    entry.failures.push(now);
    if (entry.failures.length >= entry.options.failureThreshold) this.trip(entry);
  }

  private trip(entry: CircuitEntry): void {
    entry.state = "open";
    entry.openedAt = Date.now();
    entry.halfOpenSuccesses = 0;
    entry.opened += 1;
  }

  snapshot() {
    const entry = this.entry;
    return {
      name: entry.name,
      state: entry.state,
      calls: entry.calls,
      successes: entry.successes,
      failed: entry.failed,
      rejections: entry.rejections,
      opened: entry.opened,
      failuresInWindow: entry.failures.length,
    };
  }
}

export function getBreaker(name: string, options?: CircuitOptions): CircuitBreaker {
  return new CircuitBreaker(name, options);
}

export function resilienceSnapshot() {
  return [...breakers().values()].map((entry) => ({
    name: entry.name,
    state: entry.state,
    calls: entry.calls,
    successes: entry.successes,
    failed: entry.failed,
    rejections: entry.rejections,
    opened: entry.opened,
  }));
}

export function resetResilience(): void {
  breakers().clear();
}

export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, Math.max(0, ms)));
}

export type RetryOptions = {
  attempts?: number;
  baseDelayMs?: number;
  maxDelayMs?: number;
  retryOn?: (error: unknown, attempt: number) => boolean;
  signal?: AbortSignal;
};

/** Retries transient failures with exponential backoff and full jitter. */
export async function withRetry<T>(fn: (attempt: number) => Promise<T>, options: RetryOptions = {}): Promise<T> {
  const attempts = Math.max(1, options.attempts ?? 3);
  const base = Math.max(1, options.baseDelayMs ?? 150);
  const max = Math.max(base, options.maxDelayMs ?? 2_000);
  let lastError: unknown;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      return await fn(attempt);
    } catch (error) {
      lastError = error;
      if (options.signal?.aborted) throw error;
      const retry = options.retryOn ? options.retryOn(error, attempt) : true;
      if (!retry || attempt >= attempts) throw error;
      const ceiling = Math.min(max, base * 2 ** (attempt - 1));
      // Full jitter: spread retries so many callers do not retry together.
      await sleep(Math.random() * ceiling);
    }
  }
  throw lastError instanceof Error ? lastError : new Error("retry_failed");
}

export type TimeoutError = Error & { code?: string };

export async function withTimeout<T>(promise: Promise<T>, ms: number, label = "operation"): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          const error = new Error(`${label}_timeout`) as TimeoutError;
          error.code = "TIMEOUT";
          reject(error);
        }, Math.max(1, ms));
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

type Waiter = {
  resolve: (release: () => void) => void;
  reject: (error: Error) => void;
  cleanup?: () => void;
};

/**
 * Bounds concurrent work per process. When the waiting line is full, acquire()
 * rejects immediately so callers can shed load instead of queueing forever.
 */
export class ConcurrencyGate {
  private active = 0;
  private waiters: Waiter[] = [];
  private readonly name: string;
  private readonly maxConcurrent: number;
  private readonly maxQueue: number;
  private total = 0;
  private rejections = 0;
  private peak = 0;

  constructor(name: string, maxConcurrent: number, maxQueue = 64) {
    this.name = name;
    this.maxConcurrent = Math.max(1, Math.trunc(maxConcurrent));
    this.maxQueue = Math.max(0, Math.trunc(maxQueue));
  }

  async acquire(signal?: AbortSignal): Promise<() => void> {
    if (signal?.aborted) throw new Error(`gate_aborted:${this.name}`);
    this.total += 1;
    if (this.active < this.maxConcurrent) {
      this.active += 1;
      this.peak = Math.max(this.peak, this.active);
      return this.releaseOnce();
    }
    if (this.waiters.length >= this.maxQueue) {
      this.rejections += 1;
      throw new Error(`gate_saturated:${this.name}`);
    }
    return new Promise<() => void>((resolve, reject) => {
      const waiter: Waiter = {
        resolve: (release) => {
          waiter.cleanup?.();
          resolve(release);
        },
        reject: (error) => {
          waiter.cleanup?.();
          reject(error);
        },
      };
      if (signal) {
        const onAbort = () => {
          const index = this.waiters.indexOf(waiter);
          if (index >= 0) this.waiters.splice(index, 1);
          reject(new Error(`gate_aborted:${this.name}`));
        };
        signal.addEventListener("abort", onAbort, { once: true });
        waiter.cleanup = () => signal.removeEventListener("abort", onAbort);
      }
      this.waiters.push(waiter);
    });
  }

  private releaseOnce(): () => void {
    let released = false;
    return () => {
      if (released) return;
      released = true;
      this.active = Math.max(0, this.active - 1);
      const next = this.waiters.shift();
      if (next) {
        this.active += 1;
        this.peak = Math.max(this.peak, this.active);
        next.resolve(this.releaseOnce());
      }
    };
  }

  run<T>(fn: () => Promise<T>, signal?: AbortSignal): Promise<T> {
    return this.acquire(signal).then(async (release) => {
      try {
        return await fn();
      } finally {
        release();
      }
    });
  }

  snapshot() {
    return {
      name: this.name,
      active: this.active,
      queued: this.waiters.length,
      maxConcurrent: this.maxConcurrent,
      maxQueue: this.maxQueue,
      total: this.total,
      rejections: this.rejections,
      peak: this.peak,
    };
  }
}
