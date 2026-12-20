import { sTask } from "../types";
import type { SqlUnitAuth } from "../types";

const unit: SqlUnitAuth = {
  unit: 2,
  title: "WHERE, filtering and sorting",
  focus: "Comparisons, patterns, null checks and limits",
  schema: [
    "CREATE TABLE products(id INT PRIMARY KEY, name TEXT NOT NULL, category TEXT NOT NULL, price INT NOT NULL, stock INT NOT NULL, note TEXT)",
  ],
  seed: (v) => [
    `INSERT INTO products VALUES
      (1, 'Laptop', 'Tech', ${800 + v * 20}, ${5 + v}, NULL),
      (2, 'Mouse', 'Tech', ${20 + v * 2}, ${20 - v}, 'wireless'),
      (3, 'Keyboard', 'Tech', ${45 + v}, ${8 + v}, NULL),
      (4, 'Desk', 'Home', ${300 - v * 10}, ${3 + v}, 'wood'),
      (5, 'Cable', 'Office', ${10 + v}, ${30 - v}, 'thin'),
      (6, 'Lamp', 'Home', ${40 + v * 3}, ${v}, NULL);`,
  ],
  tasks: [
    sTask(
      "Products over one hundred",
      "WHERE keeps only rows that match a comparison.",
      "Filter products by price.",
      "Return names of products with price greater than 100, ordered by name.",
      "Use WHERE price > 100.",
      "SELECT name FROM products WHERE price > 100 ORDER BY name;",
    ),
    sTask(
      "In-stock tech products",
      "AND requires both conditions to be true.",
      "Filter by category and stock.",
      "Return ids of Tech products with stock above 0, ordered by id.",
      "Use WHERE category = 'Tech' AND stock > 0.",
      "SELECT id FROM products WHERE category = 'Tech' AND stock > 0 ORDER BY id;",
    ),
    sTask(
      "Home or expensive products",
      "OR keeps rows that match either condition.",
      "Combine two price or category rules.",
      "Return ids of products that are in category Home or cost 500 or more, ordered by id.",
      "Use WHERE category = 'Home' OR price >= 500.",
      "SELECT id FROM products WHERE category = 'Home' OR price >= 500 ORDER BY id;",
    ),
    sTask(
      "Category in a list",
      "IN matches any value in a list.",
      "Filter by two categories with IN.",
      "Return ids of Home and Office products, ordered by id.",
      "Use WHERE category IN ('Home', 'Office').",
      "SELECT id FROM products WHERE category IN ('Home', 'Office') ORDER BY id;",
    ),
    sTask(
      "Price between twenty and one hundred",
      "BETWEEN includes both boundary values.",
      "Filter products to a price range.",
      "Return ids of products with price between 20 and 100 inclusive, ordered by id.",
      "Use WHERE price BETWEEN 20 AND 100.",
      "SELECT id FROM products WHERE price BETWEEN 20 AND 100 ORDER BY id;",
    ),
    sTask(
      "Names starting with M",
      "LIKE matches patterns with %.",
      "Find products whose names start with M.",
      "Return names starting with a capital M, ordered by name.",
      "Use WHERE name LIKE 'M%'.",
      "SELECT name FROM products WHERE name LIKE 'M%' ORDER BY name;",
    ),
    sTask(
      "Products without a note",
      "IS NULL finds missing values; = NULL does not work.",
      "Find products whose note is missing.",
      "Return ids of products with a NULL note, ordered by id.",
      "Use WHERE note IS NULL.",
      "SELECT id FROM products WHERE note IS NULL ORDER BY id;",
    ),
    sTask(
      "Sort by stock then name",
      "Several ORDER BY columns break ties in order.",
      "Sort products by stock descending and name ascending.",
      "Return name and price ordered by stock from high to low, then by name from A to Z.",
      "Use ORDER BY stock DESC, name ASC.",
      "SELECT name, price FROM products ORDER BY stock DESC, name ASC;",
    ),
    sTask(
      "Second and third most expensive",
      "LIMIT and OFFSET skip rows after sorting.",
      "Return a page of two rows after skipping one.",
      "Return names sorted by price descending, skip the first row and return the next two. Break ties by id ascending.",
      "Use ORDER BY price DESC, id ASC LIMIT 2 OFFSET 1.",
      "SELECT name FROM products ORDER BY price DESC, id ASC LIMIT 2 OFFSET 1;",
    ),
    sTask(
      "Cheap products with notes",
      "NOT NULL and comparisons can be combined in one filter.",
      "Find cheap products that have a note.",
      "Return ids of products with a note and price below 100, ordered by price descending then id ascending.",
      "Use WHERE note IS NOT NULL AND price < 100.",
      "SELECT id FROM products WHERE note IS NOT NULL AND price < 100 ORDER BY price DESC, id ASC;",
    ),
  ],
};

export default unit;
