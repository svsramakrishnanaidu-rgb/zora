import { sTask } from "../types";
import type { SqlUnitAuth } from "../types";

const verify = "SELECT id, title, done, priority FROM tasks ORDER BY id;";

const unit: SqlUnitAuth = {
  unit: 3,
  title: "INSERT, UPDATE and DELETE",
  focus: "Changing rows safely and checking the result",
  schema: [
    "CREATE TABLE tasks(id INT PRIMARY KEY, title TEXT NOT NULL, done BOOLEAN NOT NULL DEFAULT false, priority INT NOT NULL)",
  ],
  seed: (v) => [
    `INSERT INTO tasks VALUES
      (1, 'Read', false, ${1 + v}),
      (2, 'Write', ${v === 2 || v === 4}, ${2 + v}),
      (3, 'Test', false, 3);`,
  ],
  tasks: [
    sTask(
      "Insert one task",
      "INSERT adds one new row with all columns.",
      "Add a new task with every column value.",
      "Insert task 4 with title Review, done false and priority 1. Then show all tasks in id order.",
      "Use INSERT INTO tasks VALUES (4, 'Review', false, 1).",
      "INSERT INTO tasks VALUES (4, 'Review', false, 1);",
      { mode: "script", verify },
    ),
    sTask(
      "Insert with named columns",
      "A column list lets the database fill the default for done.",
      "Add a task using a column list.",
      "Insert task 4 with id, title Review and priority 2. Leave done to its default false. Show all tasks in id order.",
      "Use INSERT INTO tasks (id, title, priority) VALUES (...).",
      "INSERT INTO tasks (id, title, priority) VALUES (4, 'Review', 2);",
      { mode: "script", verify },
    ),
    sTask(
      "Insert two rows at once",
      "One INSERT can add several value rows.",
      "Add two tasks with a multi-row INSERT.",
      "Insert tasks 4 Plan done true priority 2 and 5 Ship done false priority 1. Show all tasks in id order.",
      "Separate the two row tuples with a comma.",
      "INSERT INTO tasks VALUES (4, 'Plan', true, 2), (5, 'Ship', false, 1);",
      { mode: "script", verify },
    ),
    sTask(
      "Mark one task done",
      "UPDATE changes only rows matched by WHERE.",
      "Set done to true for task 2.",
      "Update task id 2 to done true. Keep its other columns unchanged. Show all tasks in id order.",
      "Use UPDATE tasks SET done = true WHERE id = 2.",
      "UPDATE tasks SET done = true WHERE id = 2;",
      { mode: "script", verify },
    ),
    sTask(
      "Raise one priority",
      "UPDATE can read the old column value in an expression.",
      "Add two to the priority of task 1.",
      "Update task id 1 so its priority increases by 2. Show all tasks in id order.",
      "Use SET priority = priority + 2 WHERE id = 1.",
      "UPDATE tasks SET priority = priority + 2 WHERE id = 1;",
      { mode: "script", verify },
    ),
    sTask(
      "Update several columns",
      "SET can change more than one column together.",
      "Finish all high priority tasks.",
      "For every task with priority 3 or more, set title to Done and done to true. Show all tasks in id order.",
      "Use SET title = 'Done', done = true WHERE priority >= 3.",
      "UPDATE tasks SET title = 'Done', done = true WHERE priority >= 3;",
      { mode: "script", verify },
    ),
    sTask(
      "Delete one task",
      "DELETE removes rows that match WHERE.",
      "Delete task 3.",
      "Delete the row with id 3. Show the remaining tasks in id order.",
      "Use DELETE FROM tasks WHERE id = 3.",
      "DELETE FROM tasks WHERE id = 3;",
      { mode: "script", verify },
    ),
    sTask(
      "Delete finished tasks",
      "A condition can remove several rows.",
      "Delete every task marked done.",
      "Delete all rows where done is true. Show the remaining tasks in id order.",
      "Use DELETE FROM tasks WHERE done = true.",
      "DELETE FROM tasks WHERE done = true;",
      { mode: "script", verify },
    ),
    sTask(
      "Upsert a task",
      "ON CONFLICT updates an existing primary key row.",
      "Insert or replace task 2.",
      "Insert task 2 as Write, done true, priority 9. When id 2 exists, update title, done and priority to the new values. Show all tasks in id order.",
      "Use ON CONFLICT (id) DO UPDATE SET ... = EXCLUDED....",
      "INSERT INTO tasks VALUES (2, 'Write', true, 9) ON CONFLICT (id) DO UPDATE SET title = EXCLUDED.title, done = EXCLUDED.done, priority = EXCLUDED.priority;",
      { mode: "script", verify },
    ),
    sTask(
      "Commit a transaction",
      "BEGIN starts a transaction and COMMIT saves every change.",
      "Add a task and finish task 1 in one transaction.",
      "Start a transaction, insert task 4 Ship done true priority 2, update task 1 to done true, and commit. Show all tasks in id order.",
      "Wrap both statements with BEGIN; and COMMIT;.",
      "BEGIN; INSERT INTO tasks VALUES (4, 'Ship', true, 2); UPDATE tasks SET done = true WHERE id = 1; COMMIT;",
      { mode: "script", verify },
    ),
  ],
};

export default unit;
