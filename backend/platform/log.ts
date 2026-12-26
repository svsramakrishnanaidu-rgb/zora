type Level = "info" | "warn" | "error";

const SECRET_KEY = /(key|secret|token|password|authorization|cookie|email|recovery|otp|mfa|credential|session)/i;
const EMAIL_PATTERN = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
const BEARER_PATTERN = /\bBearer\s+[A-Za-z0-9._~+/=-]+/gi;

function clean(value: unknown, depth = 0): unknown {
  if (depth > 3) return "[deep]";
  if (value === null || value === undefined) return value;
  if (typeof value === "string") {
    const safe = value.replace(EMAIL_PATTERN, "[email]").replace(BEARER_PATTERN, "Bearer [redacted]");
    return safe.length > 300 ? `${safe.slice(0, 300)}…` : safe;
  }
  if (typeof value !== "object") return value;
  if (Array.isArray(value)) return value.slice(0, 10).map((item) => clean(item, depth + 1));
  const out: Record<string, unknown> = {};
  for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
    out[key] = SECRET_KEY.test(key) ? "[redacted]" : clean(item, depth + 1);
  }
  return out;
}

/** One JSON line per event. Secrets and cookies are removed. */
export function log(level: Level, message: string, fields: Record<string, unknown> = {}) {
  const line = JSON.stringify({
    ts: new Date().toISOString(),
    level,
    message,
    ...(clean(fields) as Record<string, unknown>),
  });
  if (level === "error") console.error(line);
  else if (level === "warn") console.warn(line);
  else console.log(line);
}

export function logError(error: unknown, fields: Record<string, unknown> = {}) {
  const message = error instanceof Error ? error.message : String(error);
  const stack = error instanceof Error && process.env.NODE_ENV !== "production" ? error.stack : undefined;
  const cause =
    error instanceof Error && error.cause instanceof Error
      ? error.cause.message
      : error instanceof Error && error.cause
        ? String(error.cause)
        : undefined;
  log("error", message, { ...fields, cause, stack });
}
