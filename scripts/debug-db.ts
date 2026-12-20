import { getDb } from "@/lib/db";
const db = getDb();
console.log("db", Boolean(db));
if (db) {
  const { users } = await import("@/lib/db/schema");
  const rows = await db.select().from(users).limit(3);
  console.log("rows", rows.length);
}
