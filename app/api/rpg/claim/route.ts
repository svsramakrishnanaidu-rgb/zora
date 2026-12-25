import { badRequest, json, readJson, route } from "@/backend/platform/http";
import { currentSession } from "@/backend/auth/session";
import { rateLimit } from "@/backend/platform/rate-limit";
import { claimBoss, claimQuest } from "@/backend/rpg/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Body = { kind?: "quest" | "boss"; code?: string; chapter?: number };

/**
 * Server-side reward claim. The server reads XP from its own quest catalog,
 * writes one row per reward, and rejects a duplicate. A client cannot send
 * an XP value.
 */
export const POST = route(async (request) => {
  const user = await currentSession();
  if (!user) {
    return json(401, {
      error: "sign_in_required",
      message: "Sign in to store rewards on the server. Your local progress still works without an account.",
    });
  }

  const limit = await rateLimit(`rpg-claim:${user.id}`, 30, 60_000);
  if (!limit.ok) return json(429, { error: "rate_limited", message: "Too many claims in one minute." });

  const body = await readJson<Body>(request);
  try {
    if (body.kind === "boss") {
      const chapter = Number(body.chapter);
      if (!Number.isInteger(chapter) || chapter < 1 || chapter > 12) throw badRequest("Chapter must be 1 to 12.", "bad_chapter");
      return json(200, await claimBoss(user.id, chapter));
    }
    if (!body.code) throw badRequest("A quest code is required.", "bad_quest");
    return json(200, await claimQuest(user.id, body.code));
  } catch (error) {
    const message = error instanceof Error ? error.message : "claim_failed";
    if (message === "db_not_configured") {
      return json(503, { error: "db_not_configured", message: "Rewards need a database. Local progress still works." });
    }
    if (message === "trial_not_claimed") {
      return json(409, { error: "trial_not_claimed", message: "Win and claim the chapter trial quest before the boss bonus." });
    }
    if (message === "unknown_quest" || message === "unknown_chapter" || message === "bad_quest") {
      return json(400, { error: message, message: "That quest is not in the server record." });
    }
    throw error;
  }
});
