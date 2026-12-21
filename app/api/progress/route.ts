import { NextResponse } from "next/server";
import { currentSession } from "@/lib/auth/session";
import { dbConfigured } from "@/lib/db";
import { clientKey, rateLimit } from "@/lib/rate-limit";
import { loadAccountV2, saveAccountV2 } from "@/lib/curriculum/v2/progress-server";
import { normalizeV2 } from "@/lib/curriculum/v2/engine";
import { syncHunterToDirectory } from "@/lib/world-hunters/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_STATE_BYTES = 600_000;

function reply(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: { "cache-control": "no-store" } });
}

/** Returns the signed-in learner's stored v2 state, or signedIn:false. */
export async function GET() {
  const user = await currentSession();
  if (!user) {
    return reply({ configured: dbConfigured(), signedIn: false, v2: null });
  }
  const state = await loadAccountV2(user.id);
  return reply({ configured: true, signedIn: true, v2: state });
}

/** Merges the client snapshot into the account state and returns the merged copy. */
export async function POST(request: Request) {
  const limit = rateLimit(clientKey(request, "progress-sync"), 120, 60_000);
  if (!limit.ok) return reply({ ok: false, error: "rate_limited" }, 429);

  const user = await currentSession();
  if (!user) return reply({ ok: false, signedIn: false, skipped: true });

  const length = Number(request.headers.get("content-length") ?? 0);
  if (length > MAX_STATE_BYTES) return reply({ ok: false, error: "too_large" }, 413);

  let body: { v2?: unknown };
  try {
    body = (await request.json()) as { v2?: unknown };
  } catch {
    return reply({ ok: false, error: "bad_request" }, 400);
  }
  if (!body.v2 || typeof body.v2 !== "object" || (body.v2 as { version?: unknown }).version !== 2) {
    return reply({ ok: false, error: "bad_state" }, 400);
  }
  if (JSON.stringify(body.v2).length > MAX_STATE_BYTES) return reply({ ok: false, error: "too_large" }, 413);

  try {
    const merged = await saveAccountV2(user.id, normalizeV2(body.v2));
    await syncHunterToDirectory(user.id).catch(() => undefined);
    return reply({ ok: true, signedIn: true, v2: merged });
  } catch {
    return reply({ ok: false, error: "save_failed", message: "Progress could not be saved on the account. Local progress is kept." }, 503);
  }
}
