// Regression for the remote PostgreSQL SQL grading path used on Workers.
// Starts a temporary in-memory Postgres socket server, grades with
// SQL_GRADING_DATABASE_URL, and checks that every temporary schema is rolled back.
import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";

const PORT = 55439;
const URL = `postgres://postgres@127.0.0.1:${PORT}/postgres`;

async function main() {
  const db = new PGlite("memory://");
  await db.waitReady;
  const server = new PGLiteSocketServer({ db, port: PORT, host: "127.0.0.1" });
  await server.start();
  process.env.SQL_GRADING_DATABASE_URL = URL;

  let passed = 0;
  const failures: string[] = [];
  const check = (name: string, condition: boolean, detail?: unknown) => {
    if (condition) passed += 1;
    else failures.push(`${name}${detail === undefined ? "" : " -> " + JSON.stringify(detail)}`);
  };

  try {
    const { gradeCodeTask, runSqlTask } = await import("@/services/execution/exec-graders");

    const good = await gradeCodeTask("SQL-001", "SELECT id FROM products ORDER BY id;");
    check("remote SQL-001 correct passes", good.status === "passed", good);
    check("remote SQL-001 has 5 rows", good.results.length === 5, good.results.length);

    const bad = await gradeCodeTask("SQL-001", "SELECT 99 AS id;");
    check("remote SQL-001 wrong fails", bad.status === "failed", bad);

    const aliasGood = await gradeCodeTask("SQL-004", "SELECT name AS product, price AS cost FROM products ORDER BY id;");
    check("remote SQL-004 alias heading passes", aliasGood.status === "passed", aliasGood);
    const aliasBad = await gradeCodeTask("SQL-004", "SELECT name AS item, price AS cost FROM products ORDER BY id;");
    check("remote SQL-004 wrong heading fails", aliasBad.status === "failed", aliasBad);

    const dangerous = await gradeCodeTask("SQL-001", "DROP TABLE products; SELECT id FROM products ORDER BY id;");
    check("remote SQL-001 destructive query fails", dangerous.status === "failed", dangerous);

    const run = await runSqlTask("SQL-001", "SELECT id FROM products ORDER BY id;", "Dataset A");
    check("remote runSqlTask returns rows", run.ok && run.rows.length === 5, run);

    const leftovers = await db.query<{ count: number }>(
      "SELECT count(*)::int AS count FROM information_schema.schemata WHERE schema_name LIKE 'zora_grade_%'",
    );
    check("remote temporary schemas are rolled back", leftovers.rows[0]?.count === 0, leftovers.rows);
  } finally {
    await server.stop();
    await db.close();
  }

  console.log(`verify-sql-remote: ${passed} checks passed, ${failures.length} failed`);
  for (const item of failures) console.error(`FAIL ${item}`);
  if (failures.length) process.exit(1);
  console.log("OK verify-sql-remote");
}

main().catch((error) => {
  console.error("verify-sql-remote crashed:", error);
  process.exit(1);
});
