import { getDb } from "../lib/db";
import { users } from "../lib/db/schema";
const db = getDb();
if (!db) { console.error("no db"); process.exit(1); }
const rows = await db.select({ email: users.email, role: users.role }).from(users);
console.log(rows.map((row) => `${row.email}\t${row.role}`).join("\n"));
process.exit(0);
