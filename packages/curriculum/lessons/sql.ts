import type { Lesson } from "@/packages/curriculum/types";

export const SQL_LESSON: Lesson = {
  level: 65,
  slug: "relational-databases-sql",
  title: "Relational databases and SQL",
  path: "fullstack",
  language: "SQL",
  intro:
    "A database keeps facts after the browser closes. SQL asks questions about those facts and changes them safely. This lesson covers the four statements you will use every day: SELECT, INSERT, UPDATE and DELETE, plus joins and transactions.",
  prereqs: ["Records and JSON", "Node.js runtime basics"],
  objectives: [
    "Write SELECT queries with WHERE, ORDER BY and LIMIT.",
    "Join two tables on a key and read NULL results correctly.",
    "Group rows and filter groups with HAVING.",
    "Use a transaction for changes that must succeed together.",
  ],
  beginner:
    "A table is a grid. Each row is one record. Each column has a type. SQL is a sentence that names the table, the columns and the rule. `SELECT title FROM tasks WHERE done = false` reads as: give me the title column, from the tasks table, for rows where done is false. The database returns zero or more rows. It never returns 'nothing' for a matched row; it returns zero rows.",
  technical:
    "A relational database stores rows in pages and uses indexes to skip pages. The query planner chooses an access path: a sequential scan or an index scan. Joins match rows on a key; an inner join drops unmatched rows, a left join keeps left rows and fills NULL for the right side. GROUP BY collapses rows into groups; WHERE filters rows before grouping and HAVING filters after. A transaction groups statements so that either all or none are visible (ACID).",
  realWorld: [
    "A task board counts open tasks per owner. That is GROUP BY owner with COUNT(*) WHERE done = false.",
    "An order page shows the customer name and their orders. A left join keeps customers who never ordered.",
    "Deleting an account must remove its sessions in the same transaction, or the user keeps a live login.",
  ],
  visualization: {
    kind: "grid",
    caption: "Left join keeps the left row and fills NULL",
    frames: [
      "customers: {1 Ada}, {2 Grace}",
      "orders: {1, customer 1, 50}, {2, customer 1, 20}",
      "INNER JOIN → two rows, both Ada",
      "LEFT JOIN → three rows: Ada 50, Ada 20, Grace NULL",
    ],
  },
  syntax: `SELECT owner, COUNT(*) AS open_tasks
FROM tasks
WHERE done = false
GROUP BY owner
HAVING COUNT(*) > 2
ORDER BY open_tasks DESC
LIMIT 20;

SELECT c.name, o.total
FROM customers c
LEFT JOIN orders o ON o.customer_id = c.id;

BEGIN;
UPDATE accounts SET deleted_at = now() WHERE id = 7;
DELETE FROM sessions WHERE user_id = 7;
COMMIT;`,
  syntaxLanguage: "sql",
  principles: [
    "Always bind values. Never build a query by joining strings with user input.",
    "A WHERE clause filters rows; HAVING filters groups.",
    "NULL is unknown, not zero. Compare with IS NULL.",
    "An index helps a filter or a join key, and costs on writes.",
    "Wrap changes that belong together in one transaction.",
  ],
  dryRun: [
    { step: "Rows: (1,Ada,false), (2,Ada,true), (3,Grace,false)", state: "3 rows in tasks" },
    { step: "WHERE done = false", state: "rows 1 and 3 remain" },
    { step: "GROUP BY owner", state: "Ada: 1 row, Grace: 1 row" },
    { step: "COUNT(*)", state: "Ada 1, Grace 1" },
    { step: "HAVING COUNT(*) > 1", state: "no rows left" },
    { step: "Result", state: "empty set with the column name open_tasks" },
  ],
  timeComplexity: { value: "O(n) scan, O(log n) with an index", note: "A filter on an indexed column can skip most rows. Joins multiply work by matching rows." },
  spaceComplexity: { value: "O(k) result", note: "k is the rows returned. A sort may need O(k log k) work." },
  mistakes: [
    "Putting a group filter in WHERE instead of HAVING.",
    "Using = NULL, which is never true.",
    "Selecting * in production code by habit.",
    "Forgetting an owner filter and returning other users' rows.",
    "Interpolating user text into SQL, which allows injection.",
  ],
  edgeCases: [
    "An empty table returns zero rows, not an error.",
    "COUNT(column) skips NULL rows; COUNT(*) counts them.",
    "A left join with no match gives NULL columns, so test for null before using the value.",
    "A transaction that fails midway must roll back; a half-applied change is a bug.",
    "A delete with no WHERE removes every row.",
  ],
  debugging: [
    {
      prompt: "The report shows 0 for every owner.",
      broken: "SELECT owner, COUNT(*) FROM tasks WHERE COUNT(*) > 0 GROUP BY owner;",
      fix: "SELECT owner, COUNT(*) FROM tasks GROUP BY owner HAVING COUNT(*) > 0;",
      explain: "WHERE runs before grouping, so an aggregate cannot be used there.",
    },
    {
      prompt: "Customers without orders disappear from the list.",
      broken: "SELECT c.name, o.total FROM customers c JOIN orders o ON o.customer_id = c.id;",
      fix: "Replace JOIN with LEFT JOIN.",
      explain: "An inner join needs a match. The left join keeps unmatched customers.",
    },
    {
      prompt: "A search box returns everything for an empty query.",
      broken: "SELECT * FROM tasks WHERE title LIKE '%' || $1 || '%';",
      fix: "Skip the condition when the search text is empty, and bind the parameter.",
      explain: "The pattern with an empty string matches all rows. Decide the empty case on purpose.",
    },
  ],
  mcq: [
    {
      question: "Which clause filters rows before grouping?",
      options: ["HAVING", "WHERE", "ORDER BY", "LIMIT"],
      answer: 1,
      explain: "WHERE filters rows. HAVING filters groups after aggregation.",
    },
    {
      question: "What does a LEFT JOIN do with an unmatched right row?",
      options: ["Removes the left row", "Keeps the left row with NULL columns", "Raises an error", "Returns an empty string"],
      answer: 1,
      explain: "The left side is always kept.",
    },
    {
      question: "Which query is safe with user input?",
      options: ["`SELECT * FROM t WHERE id = ${id}`", "`SELECT * FROM t WHERE id = $1` with a bound value", "String concatenation with quotes", "`SELECT * FROM ${table}`"],
      answer: 1,
      explain: "Bind parameters. The driver sends values separately from the query text.",
    },
    {
      question: "Which statement is NOT part of a transaction?",
      options: ["BEGIN", "COMMIT", "ROLLBACK", "ORDER BY"],
      answer: 3,
      explain: "ORDER BY sorts a result. It does not control a transaction.",
    },
  ],
  predict: [
    {
      code: "SELECT COUNT(*) FROM tasks WHERE done = false;\n-- table has 5 rows, 2 done",
      options: ["3", "5", "2", "0"],
      answer: 0,
      explain: "Three rows have done = false.",
    },
    {
      code: "SELECT COUNT(note) FROM tasks;\n-- 5 rows, 3 notes are NULL",
      options: ["5", "3", "2", "NULL"],
      answer: 2,
      explain: "COUNT(column) skips NULL, so 2 notes are counted.",
    },
  ],
  challenges: [
    {
      difficulty: "easy",
      title: "Open tasks, newest first",
      prompt: "Write a query that returns id and title for tasks where done is false, newest created_at first.",
      starter: "SELECT\nFROM tasks\n",
      solution: "SELECT id, title FROM tasks WHERE done = false ORDER BY created_at DESC;\n",
      tests: [
        { input: "rows: (1,Ship,false), (2,Old,true), (3,Plan,false)", expected: "3 Plan, 1 Ship" },
        { input: "empty table", expected: "no rows" },
      ],
    },
    {
      difficulty: "medium",
      title: "Count per owner",
      prompt: "Return owner and open_count for owners that have more than two open tasks.",
      starter: "SELECT owner, COUNT(*) AS open_count\nFROM tasks\nGROUP BY\n",
      solution: "SELECT owner, COUNT(*) AS open_count FROM tasks WHERE done = false GROUP BY owner HAVING COUNT(*) > 2;\n",
      tests: [
        { input: "Ada 3 open", expected: "Ada 3" },
        { input: "Grace 2 open", expected: "not listed" },
      ],
    },
    {
      difficulty: "hard",
      title: "Customers and their orders",
      prompt: "List every customer name and their order totals, keeping customers with no orders.",
      starter: "SELECT c.name, o.total\nFROM customers c\n",
      solution: "SELECT c.name, o.total FROM customers c LEFT JOIN orders o ON o.customer_id = c.id ORDER BY c.name;\n",
      tests: [
        { input: "Ada has 2 orders, Grace has none", expected: "Grace NULL row is present" },
      ],
    },
    {
      difficulty: "expert",
      title: "Safe account delete",
      prompt: "Write the transaction that marks an account deleted, removes its sessions, and only commits when both succeed.",
      starter: "BEGIN;\n",
      solution: "BEGIN;\nUPDATE accounts SET deleted_at = now() WHERE id = $1 AND deleted_at IS NULL;\nDELETE FROM sessions WHERE user_id = $1;\nCOMMIT;\n",
      tests: [
        { input: "account exists with 2 sessions", expected: "1 updated row, 2 deleted rows, committed" },
        { input: "second update of the same id", expected: "0 rows, still committed" },
      ],
    },
  ],
  implementation: {
    title: "The same query, safely, from Node",
    language: "typescript",
    code: `const rows = await sql.query(
  \`SELECT owner, COUNT(*) AS open_tasks
   FROM tasks
   WHERE done = $1
   GROUP BY owner
   HAVING COUNT(*) > $2
   ORDER BY open_tasks DESC\`,
  [false, 2],
);

// A transaction with a rollback on failure
const client = await pool.connect();
try {
  await client.query("BEGIN");
  await client.query("UPDATE accounts SET deleted_at = now() WHERE id = $1", [id]);
  await client.query("DELETE FROM sessions WHERE user_id = $1", [id]);
  await client.query("COMMIT");
} catch (error) {
  await client.query("ROLLBACK");
  throw error;
} finally {
  client.release();
}`,
    explain:
      "Values travel as parameters, never as query text. The transaction releases the connection in a finally block, so a failure cannot strand it.",
  },
  miniProjects: [
    {
      title: "Board schema",
      brief: "Design users, boards, tasks and sessions with keys and constraints. Write four queries the board needs.",
      done: ["Foreign keys with on delete", "Owner index", "Open task count query", "One transaction for delete"],
    },
    {
      title: "Explain one query",
      brief: "Run EXPLAIN on a slow list query, add an index, and record the before and after plan.",
      done: ["Plan captured before", "Index added", "Plan captured after", "Improvement measured, not guessed"],
    },
  ],
  interview: [
    { question: "What is an index and when does it hurt?", answer: "A sorted structure that speeds reads. It costs space and slows writes, so index the columns you filter and join on." },
    { question: "Explain ACID in one line each.", answer: "Atomic: all or nothing. Consistent: rules hold. Isolated: concurrent work does not interfere. Durable: committed data survives a crash." },
    { question: "INNER against LEFT JOIN?", answer: "INNER keeps only matches. LEFT keeps every left row and fills NULL when the right side is missing." },
    { question: "How do you stop SQL injection?", answer: "Bind parameters, never concatenate user text, and give the app account the least privileges it needs." },
    { question: "When is a transaction needed?", answer: "When two or more writes must be visible together, such as moving money or deleting an account with its sessions." },
  ],
  revision: [
    "Write SELECT, INSERT, UPDATE, DELETE from memory.",
    "Explain WHERE against HAVING in one sentence.",
    "Name three cases where COUNT gives different numbers.",
    "Write a delete with a transaction and a rollback path.",
  ],
  timedAssessment: {
    minutes: 12,
    tasks: [
      "Write the open-task count query in 3 minutes.",
      "Write a left join for customers and orders in 4 minutes.",
      "Explain an index to a beginner in three sentences.",
    ],
  },
  bossChallenge: {
    title: "The Ledger Gate",
    prompt: "Design a schema for accounts, sessions and tasks. Write the delete-account transaction, the open-task report and one indexed list query. Prove each with a test.",
    pass: "Foreign keys correct, delete is atomic, the report matches hand-counted rows, and the list query uses the index.",
  },
  mastery: {
    passMark: 80,
    evidence: ["All four challenges pass", "Three of four MCQs correct", "Transaction test shows rollback on failure"],
  },
  xp: 200,
  next: 66,
};
