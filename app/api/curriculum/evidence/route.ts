import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { currentSession } from "@/backend/auth/session";
import { dbConfigured, getDb } from "@/backend/db/index";
import { projects } from "@/database/schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function json(status: number, body: unknown) {
  return NextResponse.json(body, { status, headers: { "cache-control": "no-store" } });
}

export async function GET(request: Request) {
  if (!dbConfigured()) return json(503, { error: "db_not_configured", message: "Accounts need a database. Set DATABASE_URL on the server." });
  const user = await currentSession();
  if (!user) return json(401, { error: "unauthorized" });
  const db = getDb();
  if (!db) return json(503, { error: "db_not_configured" });
  const url = new URL(request.url);
  const taskId = url.searchParams.get("taskId");
  const rows = await db
    .select()
    .from(projects)
    .where(taskId ? and(eq(projects.userId, user.id), eq(projects.title, taskId)) : eq(projects.userId, user.id));
  return json(200, { submissions: rows });
}

export async function POST(request: Request) {
  if (!dbConfigured()) return json(503, { error: "db_not_configured", message: "Accounts need a database. Set DATABASE_URL on the server." });
  const user = await currentSession();
  if (!user) return json(401, { error: "unauthorized" });
  if (user.moderationStatus === "suspended") {
    return json(403, { error: "account_suspended", message: "Your account is suspended. Evidence submission is paused while the suspension is active." });
  }
  let body: { taskId?: unknown; title?: unknown; repoUrl?: unknown; notes?: unknown; evidence?: unknown };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return json(400, { error: "bad_request" });
  }
  const taskId = typeof body.taskId === "string" ? body.taskId : "";
  if (!/^[A-Z]{1,4}-\d{3}$/.test(taskId)) return json(400, { error: "bad_task_id" });
  const db = getDb();
  if (!db) return json(503, { error: "db_not_configured" });
  const title = taskId;
  const repoUrl = typeof body.repoUrl === "string" ? body.repoUrl.slice(0, 500) : null;
  const notes = typeof body.notes === "string" ? body.notes.slice(0, 4000) : "";
  const evidence = body.evidence && typeof body.evidence === "object" ? body.evidence : { notes };
  const now = new Date();
  const existing = await db
    .select({ id: projects.id })
    .from(projects)
    .where(and(eq(projects.userId, user.id), eq(projects.title, title)))
    .limit(1);
  if (existing.length > 0) {
    await db
      .update(projects)
      .set({ repoUrl: repoUrl ?? undefined, stack: evidence as never, status: "pending", updatedAt: now })
      .where(eq(projects.id, existing[0].id));
    return json(200, { id: existing[0].id, taskId, status: "pending", message: "Evidence updated. Pending review." });
  }
  const inserted = await db
    .insert(projects)
    .values({ userId: user.id, title, stack: evidence as never, status: "pending", repoUrl: repoUrl ?? undefined })
    .returning({ id: projects.id });
  return json(201, { id: inserted[0].id, taskId, status: "pending", message: "Evidence submitted. Pending review." });
}
