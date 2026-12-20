import { sTask } from "../types";
import type { SqlUnitAuth } from "../types";

const unit: SqlUnitAuth = {
  unit: 1,
  title: "SELECT, columns and basic queries",
  focus: "Choosing columns, aliases, expressions and ordering",
  schema: [
    "CREATE TABLE products(id INT PRIMARY KEY, name TEXT NOT NULL, category TEXT NOT NULL, price INT NOT NULL, stock INT NOT NULL)",
  ],
  seed: (v) => [
    `INSERT INTO products VALUES
      (1, 'Laptop', 'Tech', ${800 + v * 20}, ${5 + v}),
      (2, 'Mouse', 'Tech', ${20 + v * 2}, ${20 - v}),
      (3, 'Keyboard', 'Tech', ${45 + v}, ${8 + v}),
      (4, 'Desk', 'Home', ${300 - v * 10}, ${3 + v}),
      (5, 'Cable', 'Tech', ${10 + v}, ${30 - v});`,
    ...(v >= 3 ? [`INSERT INTO products VALUES (6, 'Lamp', 'Home', ${40 + v}, ${v});`] : []),
  ],
  tasks: [
    sTask(
      "List every product id",
      "SELECT chooses columns from a table.",
      "Return the id column in ascending order.",
      "Read all id values from products in ascending order.",
      "Use SELECT id FROM products ORDER BY id.",
      "SELECT id FROM products ORDER BY id;",
    ),
    sTask(
      "Name and price columns",
      "A query can choose more than one column.",
      "Return two columns sorted by product name.",
      "Read name and price from products, ordered by name.",
      "Put both columns after SELECT separated by a comma.",
      "SELECT name, price FROM products ORDER BY name;",
    ),
    sTask(
      "Distinct categories",
      "DISTINCT removes duplicate rows from the result.",
      "Return each category once in order.",
      "Read each category from products once, in ascending order.",
      "Use SELECT DISTINCT category.",
      "SELECT DISTINCT category FROM products ORDER BY category;",
    ),
    sTask(
      "Column aliases",
      "AS renames an output column.",
      "Rename the name and price columns.",
      "Return name renamed to product and price renamed to cost for all rows in id order.",
      "Use name AS product and price AS cost.",
      "SELECT name AS product, price AS cost FROM products ORDER BY id;",
      { alias: "product" },
    ),
    sTask(
      "Stock value expression",
      "Arithmetic expressions can appear in the select list.",
      "Calculate price times stock for every product.",
      "Return name and price * stock renamed to value for all rows, ordered by id.",
      "Return price * stock AS value.",
      "SELECT name, price * stock AS value FROM products ORDER BY id;",
      { alias: "value" },
    ),
    sTask(
      "Build a product label",
      "The || operator joins text values.",
      "Combine name and category into one label.",
      "Return name, a space, an opening bracket, category and a closing bracket as label, ordered by id.",
      "Use name || ' (' || category || ')' AS label.",
      "SELECT name || ' (' || category || ')' AS label FROM products ORDER BY id;",
      { alias: "label" },
    ),
    sTask(
      "Add a constant column",
      "A literal value can be returned as a column.",
      "Add a fixed tag to every row.",
      "Return name and the text sale renamed to tag for every product, ordered by id.",
      "Use 'sale' AS tag as the second select item.",
      "SELECT name, 'sale' AS tag FROM products ORDER BY id;",
      { alias: "tag" },
    ),
    sTask(
      "Three most expensive products",
      "ORDER BY with DESC and LIMIT picks the top rows.",
      "Return the names of the three most expensive products.",
      "Return up to three names sorted by price from high to low. Break ties by id ascending.",
      "Use ORDER BY price DESC, id ASC LIMIT 3.",
      "SELECT name FROM products ORDER BY price DESC, id ASC LIMIT 3;",
    ),
    sTask(
      "Names in reverse order",
      "ORDER BY ... DESC reverses the sort direction.",
      "Return ids and names sorted by name from Z to A.",
      "Return id and name for every product ordered by name descending.",
      "Use ORDER BY name DESC.",
      "SELECT id, name FROM products ORDER BY name DESC;",
    ),
    sTask(
      "Double the stock column",
      "Expressions can use more than one operator.",
      "Return doubled stock as a new column.",
      "Return id and stock multiplied by 2 renamed to twice, ordered by id.",
      "Use stock * 2 AS twice.",
      "SELECT id, stock * 2 AS twice FROM products ORDER BY id;",
      { alias: "twice" },
    ),
  ],
};

export default unit;
