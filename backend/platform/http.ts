import { NextResponse } from "next/server";
import { log, logError } from "@/backend/platform/log";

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

const DB_TIMEOUT_CODES = new Set(["QUERY_TIMEOUT", "QUEUE_TIMEOUT", "CONNECT_TIMEOUT"]);

// Drizzle wraps the driver error. Never include query parameters in timeout logs.
function databaseTimeout(error: unknown): string | undefined {
  let cause = error;
  for (let i = 0; i < 5 && cause instanceof Error; i++) {
    if ("code" in cause && typeof cause.code === "string" && DB_TIMEOUT_CODES.has(cause.code)) return cause.code;
    cause = cause.cause;
  }
}

/**
 * Wraps a route handler. Every thrown ApiError becomes a clean JSON reply.
 * Unknown errors are logged and returned as a generic 500, with no stack.
 */
export function route<C = unknown>(handler: (request: Request, context: C) => Promise<Response>) {
  return async (request: Request, context: C) => {
    const started = Date.now();
    try {
      const response = await handler(request, context);
      log(response.ok ? "info" : "warn", "api", {
        method: request.method,
        path: new URL(request.url).pathname,
        status: response.status,
        ms: Date.now() - started,
      });
      return response;
    } catch (error) {
      if (error instanceof ApiError) {
        log("warn", "api_error", {
          path: new URL(request.url).pathname,
          status: error.status,
          code: error.code,
        });
        return json(error.status, { error: error.code, message: error.message, details: error.details });
      }
      const timeout = databaseTimeout(error);
      if (timeout) {
        log("warn", "db_timeout", { path: new URL(request.url).pathname, code: timeout, ms: Date.now() - started });
        return json(503, { error: "database_timeout", message: "Database response delayed. Please try again." });
      }
      if (error instanceof Error && "query" in error && "params" in error) {
        log("error", "db_query_failed", { path: new URL(request.url).pathname, ms: Date.now() - started });
      } else {
        logError(error, { path: new URL(request.url).pathname, method: request.method });
      }
      return json(500, { error: "internal_error", message: "Something went wrong on our side." });
    }
  };
}

/** Reads a JSON body with a size guard. */
export async function readJson<T>(request: Request, maxBytes = 32_000): Promise<T> {
  const text = await request.text();
  if (text.length > maxBytes) throw badRequest("The request is too large.", "too_large");
  try {
    return JSON.parse(text || "{}") as T;
  } catch {
    throw badRequest("The request body must be valid JSON.", "bad_json");
  }
}
