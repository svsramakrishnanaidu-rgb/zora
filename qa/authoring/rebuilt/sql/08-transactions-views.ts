import { sTask } from "../types";
import type { SqlUnitAuth } from "../types";

const names = [
  ["Ada", "Grace", "Linus"],
  ["Mina", "Omar", "Priya"],
  ["Kai", "Sam", "Ira"],
  ["Nia", "Leo", "Zoe"],
  ["Ava", "Raj", "Mia"],
];

const unit: SqlUnitAuth = {
  unit: 8,
  title: "Transactions, views and indexes",
  focus: "Commit, rollback, views and index definitions",
  schema: [
    "CREATE TABLE accounts(id INT PRIMARY KEY, name TEXT NOT NULL, balance INT NOT NULL)",
    "CREATE TABLE ledger(id SERIAL PRIMARY KEY, account_id INT NOT NULL REFERENCES accounts(id), amount INT NOT NULL)",
  ],
  seed: (v) => {
    const n = names[v];
    return [
      `INSERT INTO accounts VALUES
        (1, '${n[0]}', ${120 + v * 10}),
        (2, '${n[1]}', ${80 - v * 5}),
        (3, '${n[2]}', ${150 + v * 2});`,
      `INSERT INTO ledger(account_id, amount) VALUES
        (1, ${10 + v}),
        (2, -5),
        (1, 20);`,
      ...(v >= 2 ? [`INSERT INTO ledger(account_id, amount) VALUES (3, ${v});`] : []),
    ];
  },
  tasks: [
    sTask(
      "Commit a transfer",
      "A transaction saves all changes together on COMMIT.",
      "Transfer 10 from account 1 to account 2.",
      "In one transaction, subtract 10 from account 1 and add 10 to account 2. Commit and show account id and balance ordered by id.",
      "Use BEGIN; two UPDATE statements; COMMIT;.",
      "BEGIN; UPDATE accounts SET balance = balance - 10 WHERE id = 1; UPDATE accounts SET balance = balance + 10 WHERE id = 2; COMMIT;",
      { mode: "script", verify: "SELECT id, balance FROM accounts ORDER BY id;" },
    ),
    sTask(
      "Rollback keeps the balance",
      "ROLLBACK undoes changes inside the transaction.",
      "Try a bad withdrawal, roll it back, then write a ledger marker.",
      "In a transaction subtract 50 from account 1 and roll it back. Then insert a ledger row for account 1 with amount 0. Show account id, balance and ledger entry count ordered by id.",
      "Put only the UPDATE inside BEGIN ... ROLLBACK, then INSERT after the rollback.",
      "BEGIN; UPDATE accounts SET balance = balance - 50 WHERE id = 1; ROLLBACK; INSERT INTO ledger(account_id, amount) VALUES (1, 0);",
      { mode: "script", verify: "SELECT a.id, a.balance, COUNT(l.id) AS entries FROM accounts a LEFT JOIN ledger l ON l.account_id = a.id GROUP BY a.id, a.balance ORDER BY a.id;" },
    ),
    sTask(
      "Savepoint rollback",
      "ROLLBACK TO a savepoint undoes only the work after it.",
      "Keep one change and undo a later change with a savepoint.",
      "Start a transaction, add 5 to account 1, create savepoint s1, subtract 100 from account 2, roll back to s1 and commit. Show account id and balance ordered by id.",
      "Use SAVEPOINT s1 and ROLLBACK TO s1.",
      "BEGIN; UPDATE accounts SET balance = balance + 5 WHERE id = 1; SAVEPOINT s1; UPDATE accounts SET balance = balance - 100 WHERE id = 2; ROLLBACK TO s1; COMMIT;",
      { mode: "script", verify: "SELECT id, balance FROM accounts ORDER BY id;" },
    ),
    sTask(
      "View for rich accounts",
      "CREATE VIEW stores a query under a name.",
      "Create a view of accounts with balance 100 or more.",
      "Create view rich selecting id, name and balance from accounts where balance is 100 or more. Show id, name and balance from rich ordered by id.",
      "Use CREATE VIEW rich AS SELECT ...",
      "CREATE VIEW rich AS SELECT id, name, balance FROM accounts WHERE balance >= 100;",
      { mode: "script", verify: "SELECT id, name, balance FROM rich ORDER BY id;" },
    ),
    sTask(
      "View of ledger totals",
      "A view can contain grouped aggregate results.",
      "Create a view with total ledger amount per account.",
      "Create view totals with account_id and SUM(amount) AS total from ledger grouped by account_id. Show account_id and total ordered by account_id.",
      "Group the ledger rows inside CREATE VIEW totals AS.",
      "CREATE VIEW totals AS SELECT account_id, SUM(amount) AS total FROM ledger GROUP BY account_id;",
      { mode: "script", verify: "SELECT account_id, total FROM totals ORDER BY account_id;" },
    ),
    sTask(
      "Joined account view",
      "A view can join tables and replace missing sums with zero.",
      "Create a view with account name and ledger total.",
      "Create view account_totals with account name and COALESCE(SUM(ledger.amount), 0) AS total, using accounts LEFT JOIN ledger grouped by account id and name. Show name and total ordered by name.",
      "Join accounts to ledger and group by a.id, a.name.",
      "CREATE VIEW account_totals AS SELECT a.name, COALESCE(SUM(l.amount), 0) AS total FROM accounts a LEFT JOIN ledger l ON l.account_id = a.id GROUP BY a.id, a.name;",
      { mode: "script", verify: "SELECT name, total FROM account_totals ORDER BY name;" },
    ),
    sTask(
      "Index ledger account",
      "CREATE INDEX adds a lookup structure for a column.",
      "Create an index on ledger account_id.",
      "Create index idx_ledger_account on ledger(account_id). Then list index names for table ledger in public ordered by index name.",
      "Use CREATE INDEX idx_ledger_account ON ledger(account_id).",
      "CREATE INDEX idx_ledger_account ON ledger(account_id);",
      { mode: "script", verify: "SELECT indexname FROM pg_indexes WHERE schemaname = 'public' AND tablename = 'ledger' ORDER BY indexname;" },
    ),
    sTask(
      "Unique account name index",
      "A unique index enforces uniqueness as well as speeding lookups.",
      "Create a unique index on account names.",
      "Create unique index idx_accounts_name on accounts(name). Then return indexname for that index.",
      "Use CREATE UNIQUE INDEX idx_accounts_name ON accounts(name).",
      "CREATE UNIQUE INDEX idx_accounts_name ON accounts(name);",
      { mode: "script", verify: "SELECT indexname FROM pg_indexes WHERE schemaname = 'public' AND tablename = 'accounts' AND indexname = 'idx_accounts_name';" },
    ),
    sTask(
      "Index account balance",
      "Indexes can target any column used in filters.",
      "Create an index on account balance.",
      "Create index idx_accounts_balance on accounts(balance). Then return indexname for that index.",
      "Use CREATE INDEX idx_accounts_balance ON accounts(balance).",
      "CREATE INDEX idx_accounts_balance ON accounts(balance);",
      { mode: "script", verify: "SELECT indexname FROM pg_indexes WHERE schemaname = 'public' AND tablename = 'accounts' AND indexname = 'idx_accounts_balance';" },
    ),
    sTask(
      "View and insert in one transaction",
      "Transactions also cover schema changes such as CREATE VIEW.",
      "Create a view and add a ledger row atomically.",
      "In one transaction create view open_accounts with id and name from accounts where balance > 0, insert a ledger row for account 1 with amount 5, and commit. Show id and name from open_accounts ordered by id.",
      "Put CREATE VIEW and INSERT between BEGIN and COMMIT.",
      "BEGIN; CREATE VIEW open_accounts AS SELECT id, name FROM accounts WHERE balance > 0; INSERT INTO ledger(account_id, amount) VALUES (1, 5); COMMIT;",
      { mode: "script", verify: "SELECT id, name FROM open_accounts ORDER BY id;" },
    ),
  ],
};

export default unit;
