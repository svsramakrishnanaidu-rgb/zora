import assert from "node:assert/strict";
import { assertSafeSqlQuery, assertSafeSqlScript, splitSqlStatements } from "@/services/execution/sql-safety";

let checks = 0;
function ok(name: string, sql: string, mode: "query" | "script" = "query") {
  checks += 1;
  try {
    if (mode === "query") assertSafeSqlQuery(sql);
    else assertSafeSqlScript(sql);
  } catch (error) {
    console.error(`FAIL expected allowed: ${name}`, error);
    process.exit(1);
  }
}
function blocked(name: string, sql: string, mode: "query" | "script" = "query") {
  checks += 1;
  try {
    if (mode === "query") assertSafeSqlQuery(sql);
    else assertSafeSqlScript(sql);
    console.error(`FAIL expected blocked: ${name}`);
    process.exit(1);
  } catch {
    // expected
  }
}

ok("simple select", "SELECT team, COUNT(*) FROM worklog GROUP BY team;");
ok("CTE select", "WITH x AS (SELECT * FROM teams) SELECT * FROM x");
ok("string literal keywords", "SELECT 'drop table; commit' AS label FROM teams");
ok("comments around query", "-- comment\nSELECT * FROM teams;");
ok("script update in temp schema", "UPDATE worklog SET pts = pts + 1;", "script");

blocked("multiple statements", "SELECT 1; DROP TABLE teams;");
blocked("transaction control escape", "COMMIT; DROP TABLE public.users;");
blocked("schema qualified public", "SELECT * FROM public.users");
blocked("schema qualified pg_catalog", "SELECT * FROM pg_catalog.pg_tables");
blocked("insert in query", "INSERT INTO teams VALUES ('x','y')");
blocked("CTE delete", "WITH x AS (DELETE FROM teams RETURNING *) SELECT * FROM x");
blocked("system file read", "SELECT pg_read_file('/etc/passwd')");
blocked("copy to program", "COPY teams TO PROGRAM 'id'", "script");
blocked("set search path", "SET search_path TO public", "script");
blocked("dollar quote", "SELECT $$abc$$; DROP TABLE teams;");
blocked("too long", `SELECT '${"a".repeat(20_001)}'`);

checks += 1;
assert.equal(splitSqlStatements("SELECT 1; SELECT ';'; -- ;").length, 2);
console.log(`verify-sql-safety: ${checks}/${checks} passed`);
