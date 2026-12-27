import { after, NextResponse } from "next/server";
import { currentSession, currentSessionWithProgress } from "@/backend/auth/session";
import { dbConfigured } from "@/backend/db/index";
import { clientKey, rateLimit } from "@/backend/platform/rate-limit";
import { saveAccountV2WithDiff } from "@/backend/progress/server";
import { normalizeV2 } from "@/packages/curriculum/v2/engine";
import { normalizeProfileConfig } from "@/packages/shared/profile-config";
import { syncHunterToDirectory } from "@/backend/world-hunters/server";
import { scheduleHunterSync } from "@/services/worker/jobs/schedule";
import { flagPayloadManipulation, observeProgressSync } from "@/backend/moderation/guard";
import { accountAgeMsFor, verifiedPassCount } from "@/backend/moderation/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_STATE_BYTES = 600_000;

function reply(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: { "cache-control": "no-store" } });
}

/** Returns the signed-in learner's stored v2 state, or signedIn:false. */
export async function GET() {
  // One request and one joined query bootstrap progress and appearance for the client shell.
  const session = await currentSessionWithProgress();
  if (!session) {
    return reply({ configured: dbConfigured(), signedIn: false, userId: null, v2: null, appearance: null });
  }
  const state = session.progress ? normalizeV2(session.progress) : null;
  const appearance = normalizeProfileConfig(session.appearance);
  return reply({ configured: true, signedIn: true, userId: session.user.id, v2: state, appearance });
}

/** Merges the client snapshot into the account state and returns the merged copy. */
export async function POST(request: Request) {
  const limit = await rateLimit(clientKey(request, "progress-sync"), 120, 60_000);
  if (!limit.ok) return reply({ ok: false, error: "rate_limited" }, 429);

  const user = await currentSession();
  if (!user) return reply({ ok: false, signedIn: false, skipped: true });
  if (user.moderationStatus === "suspended") {
    return reply({ ok: false, error: "account_suspended", signedIn: true, message: "Your account is suspended. Progress is frozen while the suspension is active." }, 403);
  }

  const length = Number(request.headers.get("content-length") ?? 0);
  if (length > MAX_STATE_BYTES) return reply({ ok: false, error: "too_large" }, 413);

  let body: { v2?: unknown } & Record<string, unknown>;
  try {
    body = (await request.json()) as { v2?: unknown } & Record<string, unknown>;
  } catch {
    return reply({ ok: false, error: "bad_request" }, 400);
  }
  if (!body.v2 || typeof body.v2 !== "object" || (body.v2 as { version?: unknown }).version !== 2) {
    return reply({ ok: false, error: "bad_state" }, 400);
  }
  if (JSON.stringify(body.v2).length > MAX_STATE_BYTES) return reply({ ok: false, error: "too_large" }, 413);

  try {
    const { v2: _state, ...rest } = body;
    const manipulation = await flagPayloadManipulation({ userId: user.id, request, path: "/api/progress", body: rest }).catch(() => null);
    if (manipulation?.recorded) {
      return reply({ ok: false, error: "unexpected_fields", message: "Only the progress snapshot is accepted." }, 400);
    }

    const outcome = await saveAccountV2WithDiff(user.id, normalizeV2(body.v2));
    const merged = outcome.state;
    // Review the sync for impossible completion jumps. Never blocks a legitimate sync.
    try {
      const [serverVerifiedPasses, accountAgeMs] = await Promise.all([
        verifiedPassCount(user.id),
        accountAgeMsFor(user.id),
      ]);
      await observeProgressSync({
        userId: user.id,
        request,
        previousCompletions: outcome.previousCompletions,
        mergedCompletions: Object.keys(merged.completions ?? {}),
        accountAgeMs,
        serverVerifiedPasses,
      });
    } catch {
      /* monitoring is best effort */
    }
    const queued = await scheduleHunterSync(user.id).catch(() => false);
    if (!queued) {
      after(async () => {
        try {
          await syncHunterToDirectory(user.id);
        } catch {
          // The directory mirror is best effort.
        }
      });
    }
    return reply({ ok: true, signedIn: true, v2: merged });
  } catch (error) {
    if (error instanceof Error && /account_suspended/.test(error.message)) {
      return reply({ ok: false, error: "account_suspended", signedIn: true, message: "Your account is suspended. Progress is frozen while the suspension is active." }, 403);
    }
    return reply({ ok: false, error: "save_failed", message: "Progress could not be saved on the account. Local progress is kept." }, 503);
  }
}
