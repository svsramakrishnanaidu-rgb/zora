import { sTask } from "../types";
import type { SqlUnitAuth } from "../types";

const unit: SqlUnitAuth = {
  unit: 6,
  title: "Subqueries and common table expressions",
  focus: "Scalar, correlated, EXISTS and WITH queries",
  schema: [
    "CREATE TABLE departments(dept TEXT PRIMARY KEY, location TEXT NOT NULL)",
    "CREATE TABLE employees(id INT PRIMARY KEY, name TEXT NOT NULL, dept TEXT NOT NULL REFERENCES departments(dept), salary INT NOT NULL, hire_year INT NOT NULL)",
  ],
  seed: (v) => [
    `INSERT INTO departments VALUES
      ('Web', 'Lisbon'),
      ('Data', 'Porto'),
      ('Ops', 'Faro'),
      ('Empty', 'Braga');`,
    `INSERT INTO employees VALUES
      (1, 'Ada', 'Web', ${50 + v * 5}, 2020),
      (2, 'Grace', 'Web', ${50 + v * 5}, 2021),
      (3, 'Linus', 'Data', ${70 + v * 3}, 2019),
      (4, 'Mina', 'Data', ${40 + v}, 2022),
      (5, 'Omar', 'Ops', ${35 + v * 2}, 2023);`,
  ],
  tasks: [
    sTask(
      "Earn above average",
      "A scalar subquery returns one value for a comparison.",
      "List employees paid above the average salary.",
      "Return names of employees with salary greater than the average salary of all employees, ordered by name.",
      "Use WHERE salary > (SELECT AVG(salary) FROM employees).",
      "SELECT name FROM employees WHERE salary > (SELECT AVG(salary) FROM employees) ORDER BY name;",
    ),
    sTask(
      "Employees in Lisbon departments",
      "IN checks membership in a subquery result.",
      "List employees from departments located in Lisbon.",
      "Return names of employees whose dept is in the result of departments located in Lisbon, ordered by name.",
      "Use WHERE dept IN (SELECT dept FROM departments WHERE location = 'Lisbon').",
      "SELECT name FROM employees WHERE dept IN (SELECT dept FROM departments WHERE location = 'Lisbon') ORDER BY name;",
    ),
    sTask(
      "Departments with no staff",
      "NOT IN excludes all values returned by a subquery.",
      "Find departments not used by any employee.",
      "Return dept from departments that are not in the employee dept list, ordered by dept.",
      "Use WHERE dept NOT IN (SELECT DISTINCT dept FROM employees).",
      "SELECT dept FROM departments WHERE dept NOT IN (SELECT DISTINCT dept FROM employees) ORDER BY dept;",
    ),
    sTask(
      "Departments with a high earner",
      "EXISTS is true when the subquery returns at least one row.",
      "Find departments that have an employee earning 50 or more.",
      "Return dept from departments where an employee in that dept earns 50 or more, ordered by dept.",
      "Use WHERE EXISTS (SELECT 1 FROM employees e WHERE ...).",
      "SELECT d.dept FROM departments d WHERE EXISTS (SELECT 1 FROM employees e WHERE e.dept = d.dept AND e.salary >= 50) ORDER BY d.dept;",
    ),
    sTask(
      "Empty departments with NOT EXISTS",
      "NOT EXISTS finds rows with no matching subquery row.",
      "Find departments with no employees using NOT EXISTS.",
      "Return dept from departments where no employee has that dept, ordered by dept.",
      "Use WHERE NOT EXISTS (SELECT 1 FROM employees e WHERE e.dept = d.dept).",
      "SELECT d.dept FROM departments d WHERE NOT EXISTS (SELECT 1 FROM employees e WHERE e.dept = d.dept) ORDER BY d.dept;",
    ),
    sTask(
      "Top earner in each department",
      "A correlated subquery reads the outer department.",
      "List every employee who shares the top salary in their department.",
      "Return names of employees whose salary equals the maximum salary in their own department, ordered by name.",
      "Compare e.salary to a subquery with WHERE e2.dept = e.dept.",
      "SELECT e.name FROM employees e WHERE e.salary = (SELECT MAX(e2.salary) FROM employees e2 WHERE e2.dept = e.dept) ORDER BY e.name;",
    ),
    sTask(
      "Department totals from a derived table",
      "A subquery in FROM acts as a temporary table.",
      "Return department salary totals above 60.",
      "Using SELECT dept, SUM(salary) AS total FROM employees GROUP BY dept as a derived table t, return dept and total where total > 60, ordered by dept.",
      "Wrap the grouped query in FROM (...) t and filter outside.",
      "SELECT t.dept, t.total FROM (SELECT dept, SUM(salary) AS total FROM employees GROUP BY dept) t WHERE t.total > 60 ORDER BY t.dept;",
    ),
    sTask(
      "Counts with a CTE",
      "WITH names a temporary result used by the main query.",
      "Count employees per department using a CTE.",
      "Define totals AS dept and COUNT(*) AS n from employees grouped by dept. Return dept and n ordered by n descending then dept ascending.",
      "Write WITH totals AS (...) SELECT dept, n FROM totals ...",
      "WITH totals AS (SELECT dept, COUNT(*) AS n FROM employees GROUP BY dept) SELECT dept, n FROM totals ORDER BY n DESC, dept;",
    ),
    sTask(
      "Two chained CTEs",
      "A later CTE can read an earlier CTE.",
      "Count employees earning 50 or more per department.",
      "Define high AS employees with salary >= 50, then by_dept AS dept and COUNT(*) AS n from high grouped by dept. Return dept and n ordered by dept.",
      "Separate the two CTE definitions with a comma.",
      "WITH high AS (SELECT * FROM employees WHERE salary >= 50), by_dept AS (SELECT dept, COUNT(*) AS n FROM high GROUP BY dept) SELECT dept, n FROM by_dept ORDER BY dept;",
    ),
    sTask(
      "CTE joined to departments",
      "A CTE can be joined like a normal table.",
      "Show every department with its salary total or zero.",
      "Define dept_totals AS dept and SUM(salary) AS total from employees grouped by dept. Return d.dept, d.location and COALESCE(dept_totals.total, 0) as total for all departments, ordered by d.dept.",
      "Use departments LEFT JOIN dept_totals ON dept_totals.dept = d.dept.",
      "WITH dept_totals AS (SELECT dept, SUM(salary) AS total FROM employees GROUP BY dept) SELECT d.dept, d.location, COALESCE(dt.total, 0) AS total FROM departments d LEFT JOIN dept_totals dt ON dt.dept = d.dept ORDER BY d.dept;",
    ),
  ],
};

export default unit;
