import { json, readJson, route } from "@/backend/platform/http";
import { currentSession } from "@/backend/auth/session";
import { rateLimit } from "@/backend/platform/rate-limit";
import { blockUser, createReply, createThread, listThreads, reportContent, threadDetail, voteThread } from "@/backend/mp/server";
import { cachedJson } from "@/backend/platform/cache";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = route(async (request) => {
  const url = new URL(request.url);
  const thread = url.searchParams.get("thread");
  if (thread) {
    try {
      // Public forum reads change slowly; a 10-second cache cuts repeated scans.
      const detail = await cachedJson(`community:thread:${thread.slice(0, 80)}`, 10, () => threadDetail(thread));
      return json(200, detail);
    } catch {
      return json(404, { error: "thread_not_found" });
    }
  }
  try {
    const threads = await cachedJson("community:threads", 10, () => listThreads());
    return json(200, { threads });
  } catch {
    return json(503, { error: "db_not_configured", threads: [] });
  }
});

type Body = {
  action?: string;
  title?: string;
  body?: string;
  kind?: string;
  tags?: unknown;
  threadId?: string;
  targetType?: string;
  targetId?: string;
  reason?: string;
};

export const POST = route(async (request) => {
  const user = await currentSession();
  if (!user) return json(401, { error: "sign_in_required", message: "Sign in to join the discussion." });
  if (user.moderationStatus === "suspended") {
    return json(403, { error: "account_suspended", message: "Your account is suspended. Community actions are paused while the suspension is active." });
  }
  const limit = await rateLimit(`community:${user.id}`, 20, 60_000);
  if (!limit.ok) return json(429, { error: "rate_limited", message: "Slow down for a minute." });
  const payload = await readJson<Body>(request);
  try {
    switch (payload.action) {
      case "thread":
        return json(201, { thread: await createThread(user.id, { title: payload.title ?? "", body: payload.body ?? "", kind: payload.kind ?? "question", tags: payload.tags }) });
      case "reply":
        if (!payload.threadId) return json(400, { error: "bad_thread" });
        return json(201, { reply: await createReply(payload.threadId, user.id, payload.body ?? "") });
      case "vote":
        if (!payload.threadId) return json(400, { error: "bad_thread" });
        return json(200, await voteThread(user.id, payload.threadId));
      case "report":
        return json(200, await reportContent(user.id, { targetType: payload.targetType ?? "thread", targetId: payload.targetId ?? "", reason: payload.reason ?? "" }));
      case "block":
        if (!payload.targetId) return json(400, { error: "bad_target" });
        return json(200, await blockUser(user.id, payload.targetId));
      default:
        return json(400, { error: "bad_action" });
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : "failed";
    const map: Record<string, string> = {
      title_short: "Title needs at least 8 characters.",
      body_short: "Body needs at least 20 characters.",
      reply_short: "Reply needs at least 10 characters.",
      reason_short: "Say what the problem is, in five characters or more.",
      thread_locked: "This thread is locked.",
      self_block: "You cannot block yourself.",
      already_in_guild: "Leave your guild first.",
    };
    if (map[message]) return json(400, { error: message, message: map[message] });
    if (message === "db_not_configured") return json(503, { error: message });
    return json(400, { error: message, message: "The action failed." });
  }
});
