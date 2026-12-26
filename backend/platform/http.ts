import { NextResponse } from "next/server";
import { log, logError } from "@/backend/platform/log";
import { clientKey, rateLimit } from "@/backend/platform/rate-limit";

export class ApiError extends Error {
  status: number;
  code: string;
  details?: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function json(status: number, body: unknown, headers: Record<string, string> = {}) {
  return NextResponse.json(body, {
    status,
    headers: { "cache-control": "no-store", ...headers },
  });
}

export function badRequest(message: string, code = "bad_request") {
  return new ApiError(400, code, message);
}

export function unauthorized(message = "Sign in to continue.") {
  return new ApiError(401, "unauthorized", message);
}

export function forbidden(message = "You do not have access to this resource.") {
  return new ApiError(403, "forbidden", message);
}

export function notFound(message = "Not found.") {
  return new ApiError(404, "not_found", message);
}

export function tooMany(message = "Too many requests. Try again later.") {
  return new ApiError(429, "rate_limited", message);
}

export function payloadTooLarge(message = "The request is too large.") {
  return new ApiError(413, "too_large", message);
}

const DB_TIMEOUT_CODES = new Set(["QUERY_TIMEOUT", "QUEUE_TIMEOUT", "CONNECT_TIMEOUT"]);
const UNSAFE_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

// Drizzle wraps the driver error. Never include query parameters in timeout logs.
function databaseTimeout(error: unknown): string | undefined {
  let cause = error;
  for (let i = 0; i < 5 && cause instanceof Error; i++) {
    if ("code" in cause && typeof cause.code === "string" && DB_TIMEOUT_CODES.has(cause.code)) return cause.code;
    cause = cause.cause;
  }
}

function originOf(value: string): string | null {
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    return url.origin;
  } catch {
    return null;
  }
}

/**
 * Rejects cross-site state-changing browser requests. SameSite=Lax cookies
 * already block most CSRF; this adds an Origin check for every unsafe route.
 */
function assertSameOrigin(request: Request): void {
  if (!UNSAFE_METHODS.has(request.method.toUpperCase())) return;
  if (request.headers.get("sec-fetch-site") === "cross-site") {
    throw new ApiError(403, "bad_origin", "This request came from an untrusted origin.");
  }
  const originHeader = request.headers.get("origin");
  if (originHeader === null) return;
  const origin = originHeader === "null" ? null : originOf(originHeader);
  if (!origin) throw new ApiError(403, "bad_origin", "This request came from an untrusted origin.");
  const allowed = new Set<string>();
  const own = originOf(request.url);
  if (own) allowed.add(own);
  for (const envValue of (process.env.ZORA_ALLOWED_ORIGINS ?? "").split(",")) {
    const parsed = originOf(envValue.trim());
    if (parsed) allowed.add(parsed);
  }
  if (!allowed.has(origin)) throw new ApiError(403, "bad_origin", "This request came from an untrusted origin.");
}

function apiRateLimit(): { limit: number; windowMs: number } {
  const raw = Number(process.env.ZORA_API_RATE_LIMIT);
  const limit = Number.isFinite(raw) ? Math.min(10_000, Math.max(60, Math.floor(raw))) : 600;
  return { limit, windowMs: 60_000 };
}

/**
 * Wraps a route handler. Every thrown ApiError becomes a clean JSON reply.
 * Unknown errors are logged and returned as a generic 500, with no stack.
 * The wrapper also applies origin checks and a baseline per-IP rate limit.
 */
export function route<C = unknown>(handler: (request: Request, context: C) => Promise<Response>) {
  return async (request: Request, context: C) => {
    const started = Date.now();
    const path = new URL(request.url).pathname;
    try {
      if (request.method.toUpperCase() !== "OPTIONS") {
        assertSameOrigin(request);
        const { limit, windowMs } = apiRateLimit();
        const gate = await rateLimit(clientKey(request, "api"), limit, windowMs);
        if (!gate.ok) {
          log("warn", "api_rate_limited", { method: request.method, path });
          return json(
            429,
            { error: "rate_limited", message: "Too many requests. Try again later." },
            { "retry-after": String(Math.max(1, Math.ceil(gate.retryAfterMs / 1000))) },
          );
        }
      }
      const response = await handler(request, context);
      log(response.ok ? "info" : "warn", "api", {
        method: request.method,
        path,
        status: response.status,
        ms: Date.now() - started,
      });
      return response;
    } catch (error) {
      if (error instanceof ApiError) {
        log("warn", "api_error", {
          path,
          status: error.status,
          code: error.code,
        });
        return json(error.status, { error: error.code, message: error.message, details: error.details });
      }
      const timeout = databaseTimeout(error);
      if (timeout) {
        log("warn", "db_timeout", { path, code: timeout, ms: Date.now() - started });
        return json(503, { error: "database_timeout", message: "Database response delayed. Please try again." });
      }
      if (error instanceof Error && "query" in error && "params" in error) {
        log("error", "db_query_failed", { path, ms: Date.now() - started });
      } else {
        logError(error, { path, method: request.method });
      }
      return json(500, { error: "internal_error", message: "Something went wrong on our side." });
    }
  };
}

/** Reads a JSON body with a streamed byte limit. Oversized bodies get HTTP 413. */
export async function readJson<T>(request: Request, maxBytes = 32_000): Promise<T> {
  const declared = Number(request.headers.get("content-length") ?? "");
  if (Number.isFinite(declared) && declared > maxBytes) throw payloadTooLarge();
  if (!request.body) {
    try {
      return JSON.parse("{}") as T;
    } catch {
      throw badRequest("The request body must be valid JSON.", "bad_json");
    }
  }
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel().catch(() => undefined);
        throw payloadTooLarge();
      }
      chunks.push(value);
    }
  } finally {
    try {
      reader.releaseLock();
    } catch {
      // Already released or cancelled.
    }
  }
  const text = Buffer.concat(chunks.map((chunk) => Buffer.from(chunk))).toString("utf8");
  try {
    return JSON.parse(text || "{}") as T;
  } catch {
    throw badRequest("The request body must be valid JSON.", "bad_json");
  }
}
