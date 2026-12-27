import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { currentSession } from "@/backend/auth/session";
import { dbConfigured, getDb } from "@/backend/db/index";
import { projects } from "@/database/schema";
import { loadAccountV2, recordAccountPass } from "@/backend/progress/server";
import { xpEarned } from "@/packages/curriculum/v2/engine";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function json(status: number, body: unknown) {
  return NextResponse.json(body, { status, headers: { "cache-control": "no-store" } });
}

const ALLOWED_STATUS = new Set(["approved", "rejected", "revision_required"]);

/**
 * Reviewer view of capstone evidence. Only mentor and admin accounts can list
 * or decide submissions. A reviewer can never decide their own submission.
 */
export async function GET() {
  if (!dbConfigured()) return json(503, { error: "db_not_configured", message: "Accounts need a database." });
  const user = await currentSession();
  if (!user) return json(401, { error: "unauthorized" });
  if (user.role !== "mentor" && user.role !== "admin") {
    return json(403, { error: "forbidden", message: "Reviewer role required." });
  }
  if (user.moderationStatus === "suspended") return json(403, { error: "account_suspended", message: "Suspended accounts cannot review evidence." });
  const db = getDb();
  if (!db) return json(503, { error: "db_not_configured" });
  const rows = await db.select().from(projects).where(eq(projects.status, "pending"));
  return json(200, { submissions: rows });
}

export async function POST(request: Request) {
  if (!dbConfigured()) return json(503, { error: "db_not_configured", message: "Accounts need a database." });
  const user = await currentSession();
  if (!user) return json(401, { error: "unauthorized" });
  if (user.role !== "mentor" && user.role !== "admin") {
    return json(403, { error: "forbidden", message: "Reviewer role required." });
  }
  if (user.moderationStatus === "suspended") return json(403, { error: "account_suspended", message: "Suspended accounts cannot review evidence." });
  let body: { id?: unknown; decision?: unknown; feedback?: unknown };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return json(400, { error: "bad_request" });
  }
  const id = typeof body.id === "string" ? body.id : "";
  const decision = typeof body.decision === "string" ? body.decision : "";
  if (!id || !ALLOWED_STATUS.has(decision)) {
    return json(400, { error: "bad_request", message: "Provide a submission id and decision (approved, rejected, revision_required)." });
  }
  const db = getDb();
  if (!db) return json(503, { error: "db_not_configured" });
  const existing = await db.select().from(projects).where(eq(projects.id, id)).limit(1);
  if (existing.length === 0) return json(404, { error: "not_found" });
  const row = existing[0];
  if (row.userId === user.id) {
    return json(403, { error: "self_review_forbidden", message: "You cannot review your own project." });
  }
  const currentStack = (row.stack && typeof row.stack === "object" ? row.stack : {}) as Record<string, unknown>;
  const feedback = typeof body.feedback === "string" ? body.feedback.slice(0, 4000) : "";
  const stack = {
    ...currentStack,
    review: { decision, feedback, reviewerId: user.id, reviewedAt: new Date().toISOString() },
  };
  await db
    .update(projects)
    .set({ status: decision, stack: stack as never, updatedAt: new Date() })
    .where(eq(projects.id, id));

  // An approved capstone completes the task on the account exactly once.
  // The engine stores one ledger row per task id, so repeated approval pays 0.
  let xpAwarded = 0;
  if (decision === "approved") {
    try {
      const before = await loadAccountV2(row.userId);
      const after = await recordAccountPass(row.userId, row.title, new Date().toISOString());
      if (after) xpAwarded = xpEarned(after) - (before ? xpEarned(before) : 0);
    } catch {
      /* account mirror is best effort; the review decision is stored */
    }
  }
  return json(200, { id, status: decision, xpAwarded, message: `Submission marked ${decision}.` });
}
