import fs from "node:fs";
import { PGlite } from "@electric-sql/pglite";

const journalPath = "database/migrations/meta/_journal.json";
const journal = JSON.parse(fs.readFileSync(journalPath, "utf8"));
if (!journal.entries.some((entry) => entry.tag === "0005_profile_customization")) {
  journal.entries.push({
    idx: 5,
    version: "7",
    when: Date.now(),
    tag: "0005_profile_customization",
    breakpoints: true,
  });
  fs.writeFileSync(journalPath, JSON.stringify(journal, null, 2));
  console.log("journal updated");
} else {
  console.log("journal already has 0005_profile_customization");
}

const sql = fs.readFileSync("database/migrations/0005_profile_customization.sql", "utf8");
const client = new PGlite("./.localdb");
try {
  for (const statement of sql.split("--> statement-breakpoint").map((s) => s.trim()).filter(Boolean)) {
    await client.exec(statement);
  }
  const check = await client.query(
    "select table_name from information_schema.tables where table_name in ('profile_customizations','profile_media') order by table_name",
  );
  console.log("tables", check.rows.map((row) => row.table_name).join(","));
} finally {
  await client.close();
}
