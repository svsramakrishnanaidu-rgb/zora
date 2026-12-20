import { sTask } from "../types";
import type { SqlUnitAuth } from "../types";

const names = [
  ["Ada", "Grace", "Linus", "Mina", "Omar"],
  ["Nia", "Leo", "Zoe", "Ava", "Raj"],
  ["Kai", "Sam", "Ira", "Mia", "Dev"],
  ["Priya", "Noah", "Ella", "Finn", "Gail"],
  ["Lena", "Hugo", "Rosa", "Max", "Yara"],
];

const unit: SqlUnitAuth = {
  unit: 9,
  title: "Window functions and analytics",
  focus: "Ranking, running totals, LAG and partitions",
  schema: [
    "CREATE TABLE staff(id INT PRIMARY KEY, name TEXT NOT NULL, dept TEXT NOT NULL, salary INT NOT NULL, hired INT NOT NULL)",
  ],
  seed: (v) => {
    const n = names[v];
    return [
      `INSERT INTO staff VALUES
        (1, '${n[0]}', 'Web', ${70 + v}, 2020),
        (2, '${n[1]}', 'Data', ${60 + v}, 2021),
        (3, '${n[2]}', 'Data', ${60 + v}, 2022),
        (4, '${n[3]}', 'Ops', ${45 + v}, 2023),
        (5, '${n[4]}', 'Web', ${80 + v}, 2019);`,
    ];
  },
  tasks: [
    sTask(
      "Row number by salary",
      "ROW_NUMBER numbers every row inside a window.",
      "Number staff from highest salary to lowest.",
      "Return name and ROW_NUMBER() OVER (ORDER BY salary DESC, id ASC) AS rn, ordered by rn.",
      "Use ROW_NUMBER() OVER (ORDER BY salary DESC, id ASC) AS rn.",
      "SELECT name, ROW_NUMBER() OVER (ORDER BY salary DESC, id ASC) AS rn FROM staff ORDER BY rn;",
    ),
    sTask(
      "Rank with ties",
      "RANK leaves gaps after equal values.",
      "Rank staff by salary, giving equal salaries the same rank.",
      "Return name and RANK() OVER (ORDER BY salary DESC) AS rnk, ordered by rnk then name.",
      "Use RANK() OVER (ORDER BY salary DESC).",
      "SELECT name, RANK() OVER (ORDER BY salary DESC) AS rnk FROM staff ORDER BY rnk, name;",
    ),
    sTask(
      "Dense rank inside each department",
      "PARTITION BY restarts a window for each group.",
      "Rank staff by salary within each department.",
      "Return dept, DENSE_RANK() OVER (PARTITION BY dept ORDER BY salary DESC) AS rnk and name, ordered by dept, rnk, name.",
      "Add PARTITION BY dept inside OVER.",
      "SELECT dept, DENSE_RANK() OVER (PARTITION BY dept ORDER BY salary DESC) AS rnk, name FROM staff ORDER BY dept, rnk, name;",
    ),
    sTask(
      "Running salary total by department",
      "An aggregate window keeps one row per employee.",
      "Show a running salary total inside each department.",
      "Return dept, name and SUM(salary) OVER (PARTITION BY dept ORDER BY id) AS running, ordered by dept then id.",
      "Use SUM(salary) OVER (PARTITION BY dept ORDER BY id).",
      "SELECT dept, name, SUM(salary) OVER (PARTITION BY dept ORDER BY id) AS running FROM staff ORDER BY dept, id;",
    ),
    sTask(
      "Previous salary with LAG",
      "LAG reads a value from the previous row in the window order.",
      "Show each salary with the previous salary by hire year.",
      "Return name, salary and LAG(salary) OVER (ORDER BY hired, id) AS previous, ordered by hired then id.",
      "Use LAG(salary) OVER (ORDER BY hired, id).",
      "SELECT name, salary, LAG(salary) OVER (ORDER BY hired, id) AS previous FROM staff ORDER BY hired, id;",
    ),
    sTask(
      "Next colleague with LEAD",
      "LEAD reads a value from the next row in the window order.",
      "Show each name with the next name by hire year.",
      "Return name and LEAD(name) OVER (ORDER BY hired, id) AS next_name, ordered by hired then id.",
      "Use LEAD(name) OVER (ORDER BY hired, id).",
      "SELECT name, LEAD(name) OVER (ORDER BY hired, id) AS next_name FROM staff ORDER BY hired, id;",
    ),
    sTask(
      "Two salary buckets",
      "NTILE splits ordered rows into equal sized buckets.",
      "Split staff into two salary buckets.",
      "Return name and NTILE(2) OVER (ORDER BY salary DESC, id ASC) AS bucket, ordered by bucket then name.",
      "Use NTILE(2) OVER (ORDER BY salary DESC, id ASC).",
      "SELECT name, NTILE(2) OVER (ORDER BY salary DESC, id ASC) AS bucket FROM staff ORDER BY bucket, name;",
    ),
    sTask(
      "Top name per department",
      "FIRST_VALUE copies a value from the first row of the window.",
      "Show the highest paid name for each employee's department.",
      "Return dept, name and FIRST_VALUE(name) OVER (PARTITION BY dept ORDER BY salary DESC, name ASC) AS top_name, ordered by dept then name.",
      "Use FIRST_VALUE(name) OVER (PARTITION BY dept ORDER BY salary DESC, name ASC).",
      "SELECT dept, name, FIRST_VALUE(name) OVER (PARTITION BY dept ORDER BY salary DESC, name ASC) AS top_name FROM staff ORDER BY dept, name;",
    ),
    sTask(
      "Percent rank by salary",
      "PERCENT_RANK shows relative position from 0 to 1.",
      "Return each salary's percent rank rounded to two decimals.",
      "Return name and ROUND(PERCENT_RANK() OVER (ORDER BY salary DESC)::numeric, 2)::float8 AS pct, ordered by salary descending then name.",
      "Use PERCENT_RANK() OVER (ORDER BY salary DESC) and cast to float8 after rounding.",
      "SELECT name, ROUND(PERCENT_RANK() OVER (ORDER BY salary DESC)::numeric, 2)::float8 AS pct FROM staff ORDER BY salary DESC, name;",
    ),
    sTask(
      "Moving average window",
      "A ROWS frame limits which rows an aggregate window sees.",
      "Average each salary with the previous salary in id order.",
      "Return name, salary and ROUND(AVG(salary) OVER (ORDER BY id ROWS BETWEEN 1 PRECEDING AND CURRENT ROW)::numeric, 1)::float8 AS avg2, ordered by id.",
      "Add ROWS BETWEEN 1 PRECEDING AND CURRENT ROW inside OVER.",
      "SELECT name, salary, ROUND(AVG(salary) OVER (ORDER BY id ROWS BETWEEN 1 PRECEDING AND CURRENT ROW)::numeric, 1)::float8 AS avg2 FROM staff ORDER BY id;",
    ),
  ],
};

export default unit;
