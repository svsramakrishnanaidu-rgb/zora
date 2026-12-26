/**
 * Learner SQL guard for PostgreSQL grading.
 *
 * Every learner query runs in a fresh temporary schema inside a transaction,
 * but transaction-control statements or schema-qualified names could escape
 * that scope. This guard rejects those forms before they reach PostgreSQL.
 */

const FORBIDDEN_QUERY_KEYWORDS = [
  "insert",
  "update",
  "delete",
  "merge",
  "truncate",
  "create",
  "alter",
  "drop",
  "grant",
  "revoke",
  "set",
  "reset",
  "copy",
  "do",
  "call",
  "prepare",
  "execute",
  "deallocate",
  "listen",
  "notify",
  "unlisten",
  "load",
  "lock",
  "begin",
  "start",
  "commit",
  "rollback",
  "savepoint",
  "release",
  "discard",
  "checkpoint",
  "vacuum",
  "analyze",
  "cluster",
  "reindex",
  "refresh",
  "comment",
  "import",
  "security",
  "owner",
  "role",
  "session",
];

/** Tokens that may never appear inside a script statement. */
const FORBIDDEN_SCRIPT_TOKENS = [
  "copy",
  "call",
  "prepare",
  "execute",
  "deallocate",
  "listen",
  "notify",
  "unlisten",
  "load",
  "grant",
  "revoke",
  "discard",
  "checkpoint",
  "vacuum",
  "cluster",
  "reindex",
];

/** Leading keywords that may not start a script statement. */
const FORBIDDEN_SCRIPT_START = new Set([
  "copy",
  "do",
  "call",
  "prepare",
  "execute",
  "deallocate",
  "listen",
  "notify",
  "unlisten",
  "load",
  "begin",
  "start",
  "commit",
  "rollback",
  "end",
  "savepoint",
  "release",
  "discard",
  "checkpoint",
  "vacuum",
  "cluster",
  "reindex",
  "grant",
  "revoke",
  "set",
  "reset",
  "lock",
  "comment",
  "import",
]);

const FORBIDDEN_SCHEMAS = ["public", "pg_catalog", "information_schema", "pg_toast", "pg_temp"];

/** Removes comments and quoted literals so keyword checks see SQL tokens only. */
function stripCommentsAndLiterals(sql: string): string {
  let out = "";
  let i = 0;
  while (i < sql.length) {
    const ch = sql[i];
    const next = sql[i + 1];
    if (ch === "-" && next === "-") {
      while (i < sql.length && sql[i] !== "\n") i += 1;
      out += " ";
      continue;
    }
    if (ch === "/" && next === "*") {
      i += 2;
      while (i < sql.length && !(sql[i] === "*" && sql[i + 1] === "/")) i += 1;
      i += 2;
      out += " ";
      continue;
    }
    if (ch === "'") {
      i += 1;
      while (i < sql.length) {
        if (sql[i] === "'" && sql[i + 1] === "'") {
          i += 2;
          continue;
        }
        if (sql[i] === "'") {
          i += 1;
          break;
        }
        i += 1;
      }
      out += " '' ";
      continue;
    }
    if (ch === '"') {
      let ident = "";
      i += 1;
      while (i < sql.length) {
        if (sql[i] === '"' && sql[i + 1] === '"') {
          ident += '"';
          i += 2;
          continue;
        }
        if (sql[i] === '"') {
          i += 1;
          break;
        }
        ident += sql[i];
        i += 1;
      }
      out += ` "${ident.replace(/"/g, '""')}" `;
      continue;
    }
    if (ch === "$") {
      const tag = /^\$[A-Za-z_0-9]*\$/.exec(sql.slice(i));
      if (tag) {
        const end = sql.indexOf(tag[0], i + tag[0].length);
        if (end >= 0) {
          i = end + tag[0].length;
          out += " '' ";
          continue;
        }
      }
    }
    out += ch;
    i += 1;
  }
  return out;
}

/** Splits on top-level semicolons for statement allow-list checks. */
export function splitSqlStatements(text: string): string[] {
  const out: string[] = [];
  let current = "";
  let inSingle = false;
  let inDouble = false;
  let inLineComment = false;
  let inBlockComment = false;
  let dollarTag = "";
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    const next = text[i + 1];
    if (inLineComment) {
      current += ch;
      if (ch === "\n") inLineComment = false;
      continue;
    }
    if (inBlockComment) {
      current += ch;
      if (ch === "*" && next === "/") {
        current += "/";
        i += 1;
        inBlockComment = false;
      }
      continue;
    }
    if (dollarTag) {
      if (text.startsWith(dollarTag, i)) {
        current += dollarTag;
        i += dollarTag.length - 1;
        dollarTag = "";
      } else {
        current += ch;
      }
      continue;
    }
    if (inSingle) {
      current += ch;
      if (ch === "'" && next === "'") {
        current += "'";
        i += 1;
      } else if (ch === "'") inSingle = false;
      continue;
    }
    if (inDouble) {
      current += ch;
      if (ch === '"' && next === '"') {
        current += '"';
        i += 1;
      } else if (ch === '"') inDouble = false;
      continue;
    }
    if (ch === "-" && next === "-") {
      inLineComment = true;
      current += "--";
      i += 1;
      continue;
    }
    if (ch === "/" && next === "*") {
      inBlockComment = true;
      current += "/*";
      i += 1;
      continue;
    }
    if (ch === "'") {
      inSingle = true;
      current += ch;
      continue;
    }
    if (ch === '"') {
      inDouble = true;
      current += ch;
      continue;
    }
    if (ch === "$") {
      const tag = /^\$[A-Za-z_0-9]*\$/.exec(text.slice(i));
      if (tag) {
        dollarTag = tag[0];
        current += tag[0];
        i += tag[0].length - 1;
        continue;
      }
    }
    if (ch === ";") {
      if (current.trim()) out.push(current.trim());
      current = "";
      continue;
    }
    current += ch;
  }
  if (current.trim()) out.push(current.trim());
  return out.filter((statement) => stripCommentsAndLiterals(statement).trim().length > 0);
}

function checkTokens(rawSql: string, mode: "query" | "script"): void {
  if (rawSql.length > 20_000) throw new Error("This SQL is too long.");
  const stripped = stripCommentsAndLiterals(rawSql);
  // Block schema-qualified access to anything outside the temporary schema.
  const qualified = /\b([A-Za-z_][A-Za-z0-9_$]*)\s*\./g;
  let match: RegExpExecArray | null;
  while ((match = qualified.exec(stripped))) {
    const schema = match[1].toLowerCase();
    if (FORBIDDEN_SCHEMAS.includes(schema)) throw new Error("Only the task tables are available in this query.");
  }
  if (/\bpg_[a-z_]+\s*\(/i.test(stripped)) throw new Error("System functions are not allowed in this query.");
  if (/\b(lo_import|lo_export|dblink|pg_read_file|pg_write_file|pg_ls_dir|pg_sleep)\b/i.test(stripped)) {
    throw new Error("System functions are not allowed in this query.");
  }
  const keywords = mode === "query" ? FORBIDDEN_QUERY_KEYWORDS : FORBIDDEN_SCRIPT_TOKENS;
  const pattern = new RegExp(`\\b(${[...new Set(keywords)].join("|")})\\b`, "i");
  const found = pattern.exec(stripped);
  if (found) throw new Error(`The SQL keyword "${found[1].toUpperCase()}" is not allowed here.`);
}

/**
 * Query mode allows exactly one read-only SELECT/WITH statement.
 */
export function assertSafeSqlQuery(sql: string): void {
  const statements = splitSqlStatements(sql);
  if (statements.length === 0) throw new Error("Write a query first.");
  if (statements.length > 1) throw new Error("Send one statement at a time.");
  const statement = statements[0];
  const stripped = stripCommentsAndLiterals(statement).trim();
  if (!/^(select|with)\b/i.test(stripped)) throw new Error("Only read-only SELECT queries are allowed for this task.");
  checkTokens(statement, "query");
}

/**
 * Script mode (SQL labs that change seed rows) allows writes only to the
 * temporary fixture schema. Transaction control and system access are blocked.
 */
export function assertSafeSqlScript(sql: string): void {
  const statements = splitSqlStatements(sql);
  if (statements.length === 0) throw new Error("Write a query first.");
  if (statements.length > 50) throw new Error("Too many SQL statements.");
  for (const statement of statements) {
    const first = /^[\s(]*([A-Za-z_][A-Za-z0-9_]*)/.exec(stripCommentsAndLiterals(statement))?.[1]?.toLowerCase() ?? "";
    if (FORBIDDEN_SCRIPT_START.has(first)) {
      throw new Error(`The SQL keyword "${first.toUpperCase()}" is not allowed here.`);
    }
    checkTokens(statement, "script");
  }
}
