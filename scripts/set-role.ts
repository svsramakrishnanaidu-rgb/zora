/**
 * Sets one user's role. Run once after a fresh database install:
 *   bun scripts/set-role.ts you@example.com admin
 */
import { eq } from "drizzle-orm";
import { getDb } from "@/backend/db/index";
import { auditLogs, users } from "@/database/schema";

const email = (process.argv[2] ?? "").toLowerCase().trim();
const role = process.argv[3];
const allowed = ["learner", "mentor", "admin"];

if (!email || !role || !allowed.includes(role)) {
  console.error("Usage: bun scripts/set-role.ts <email> <learner|mentor|admin>");
  process.exit(1);
}

const db = getDb();
if (!db) {
  console.error("DATABASE_URL is not set.");
  process.exit(1);
}

const rows = await db.update(users).set({ role: role as "learner" | "mentor" | "admin", updatedAt: new Date() }).where(eq(users.email, email)).returning({ id: users.id, email: users.email, role: users.role });

if (rows.length === 0) {
  console.error(`No user with email ${email}.`);
  process.exit(1);
}

await db.insert(auditLogs).values({ actorId: null, action: "admin.bootstrap_role", target: rows[0].id, meta: { role } });
console.log(`Role for ${rows[0].email} is now ${rows[0].role}.`);
