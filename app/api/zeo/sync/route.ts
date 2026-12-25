import { NextResponse } from "next/server";
import { and, desc, eq, inArray } from "drizzle-orm";
import { getDb } from "@/backend/db/index";
import { aiConversations, aiMessages } from "@/database/schema";
import { currentSession } from "@/backend/auth/session";
import { clientKey, rateLimit } from "@/backend/platform/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Message = { role: "user" | "assistant"; content: string; at?: string };

/**
 * Account copy of Professor Zora conversations. It is optional: without a session or a
 * database the local store keeps working and this route says "skipped".
 * A user can only read and write their own rows; the user id comes from the
 * signed session, never from the request body.
 */
export async function GET() {
  const user = await currentSession();
  const db = getDb();
  if (!user || !db) return NextResponse.json({ conversations: [], skipped: true }, { headers: { "cache-control": "no-store" } });

  try {
    const rows = await db
      .select()
      .from(aiConversations)
      .where(and(eq(aiConversations.userId, user.id)))
      .orderBy(desc(aiConversations.updatedAt))
      .limit(40);
    const ids = rows.map((row) => row.id);
    const messages = ids.length
      ? await db.select().from(aiMessages).where(inArray(aiMessages.conversationId, ids)).orderBy(aiMessages.createdAt)
      : [];
    return NextResponse.json(
      {
        conversations: rows.map((row) => ({
          remoteId: row.id,
          title: row.title,
          workspace: null,
          updatedAt: row.updatedAt.toISOString(),
          messages: messages
            .filter((message) => message.conversationId === row.id)
            .map((message) => ({ role: message.role === "assistant" ? "assistant" : "user", content: message.content, at: message.createdAt.toISOString() })),
        })),
        skipped: false,
      },
      { headers: { "cache-control": "no-store" } },
    );
  } catch {
    return NextResponse.json({ conversations: [], skipped: true }, { headers: { "cache-control": "no-store" } });
  }
}

export async function POST(request: Request) {
  const user = await currentSession();
  const db = getDb();
  if (!user || !db) return NextResponse.json({ skipped: true }, { headers: { "cache-control": "no-store" } });
  const limit = await rateLimit(clientKey(request, `zeo-sync:${user.id}`), 40, 60_000);
  if (!limit.ok) return NextResponse.json({ skipped: true, error: "rate_limited" }, { status: 429 });

  let body: { remoteId?: string | null; title?: string; messages?: Message[] };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "bad_request" }, { status: 400 });
  }

  const messages = (Array.isArray(body.messages) ? body.messages : [])
    .filter((message) => message && (message.role === "user" || message.role === "assistant") && typeof message.content === "string")
    .slice(-60)
    .map((message) => ({ role: message.role, content: message.content.slice(0, 6000) }));
  if (messages.length === 0) return NextResponse.json({ skipped: true });

  try {
    let conversationId = body.remoteId ?? null;
    if (conversationId) {
      const owned = await db
        .select({ id: aiConversations.id })
        .from(aiConversations)
        .where(and(eq(aiConversations.id, conversationId), eq(aiConversations.userId, user.id)))
        .limit(1);
      if (owned.length === 0) conversationId = null;
    }
    if (!conversationId) {
      const created = await db
        .insert(aiConversations)
        .values({ userId: user.id, title: (body.title ?? "Professor Zora conversation").slice(0, 120) })
        .returning({ id: aiConversations.id });
      conversationId = created[0]?.id ?? null;
    } else {
      await db.update(aiConversations).set({ title: (body.title ?? "Professor Zora conversation").slice(0, 120), updatedAt: new Date() }).where(eq(aiConversations.id, conversationId));
    }
    if (!conversationId) return NextResponse.json({ skipped: true });

    // Replace the stored messages with the newest local copy so the two
    // devices converge instead of growing duplicate rows.
    await db.delete(aiMessages).where(eq(aiMessages.conversationId, conversationId));
    await db.insert(aiMessages).values(
      messages.map((message) => ({ conversationId: conversationId as string, role: message.role, content: message.content })),
    );
    return NextResponse.json({ remoteId: conversationId, skipped: false }, { headers: { "cache-control": "no-store" } });
  } catch {
    return NextResponse.json({ skipped: true }, { headers: { "cache-control": "no-store" } });
  }
}
