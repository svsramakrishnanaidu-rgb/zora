import { getDb } from "@/backend/db/index";
const db = getDb();
console.log("db", Boolean(db));
if (db) {
  const { users } = await import("@/database/schema");
  const rows = await db.select().from(users).limit(3);
  console.log("rows", rows.length);
}
