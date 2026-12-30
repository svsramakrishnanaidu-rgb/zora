import { NextResponse } from "next/server";
import { MAX_SOURCE, runPlaygroundCode } from "@/services/execution/exec-graders";
import { currentSession } from "@/backend/auth/session";
import { clientKey, rateLimit } from "@/backend/platform/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const LANGUAGE_MAP: Record<string, string> = {
  c: "C",
  cpp: "CPP",
  java: "JAVA",
  python: "PY",
  python3: "PY",
  javascript: "JS",
  typescript: "TS",
  csharp: "CS",
  cs: "CS",
  go: "GO",
  rust: "RS",
  kotlin: "KT",
  php: "PHP",
  ruby: "RB",
};

const MAX_STDIN = 4000;

function json(status: number, body: unknown) {
  return NextResponse.json(body, { status, headers: { "cache-control": "no-store" } });
}

export async function GET() {
  return json(200, {
    configured: true,
    provider: process.env.EXECUTION_API_URL ? "piston" : process.env.EXECUTION_PROVIDER || "auto",
    languages: Object.keys(LANGUAGE_MAP),
    note: "Runs use local Python/JS/TS when installed and the isolated Paiza sandbox for compiled languages. Set EXECUTION_API_URL for a self-hosted Piston service.",
  });
}

export async function POST(request: Request) {
  const user = await currentSession().catch(() => null);
  if (!user) return json(401, { error: "unauthorized", message: "Sign in to run code." });
  const limit = await rateLimit(clientKey(request, "execute"), 60, 60_000);
  if (!limit.ok) return json(429, { error: "rate_limited", message: "Too many runs in one minute. Wait a moment." });
  if (Number(request.headers.get("content-length") ?? 0) > MAX_SOURCE * 2) {
    return json(413, { error: "too_large", message: "The code is too long to run." });
  }
  let body: { language?: string; code?: string; stdin?: string };
  try {
    body = (await request.json()) as { language?: string; code?: string; stdin?: string };
  } catch {
    return json(400, { error: "bad_request" });
  }

  const track = LANGUAGE_MAP[(body.language ?? "").toLowerCase()];
  const code = body.code ?? "";
  const stdin = (body.stdin ?? "").slice(0, MAX_STDIN);
  if (!track) return json(400, { error: "bad_language" });
  if (!code.trim() || code.length > MAX_SOURCE) return json(400, { error: "bad_code" });

  const result = await runPlaygroundCode(track, code, stdin);
  if (result.message && result.runner === "none") {
    return json(503, { error: "not_configured", message: result.message });
  }
  return json(200, {
    stdout: result.stdout,
    compileError: result.compileError,
    runError: result.runError || (result.exitCode && result.exitCode !== 0 && !result.compileError ? result.stderr : ""),
    exitCode: result.exitCode,
    timedOut: result.timedOut,
    elapsedMs: result.ms,
    runner: result.runner,
    message: result.message ?? null,
  });
}
