import { sTask } from "../types";
import type { SqlUnitAuth } from "../types";

const unit: SqlUnitAuth = {
  unit: 4,
  title: "Aggregate functions and GROUP BY",
  focus: "Counts, sums, averages and grouped reports",
  schema: [
    "CREATE TABLE sales(id INT PRIMARY KEY, region TEXT NOT NULL, product TEXT NOT NULL, qty INT NOT NULL, price INT NOT NULL, sale_date DATE NOT NULL)",
  ],
  seed: (v) => [
    `INSERT INTO sales VALUES
      (1, 'North', 'Pen', ${2 + v}, 10, '2027-01-05'),
      (2, 'North', 'Book', ${1 + (v % 2)}, 20, '2027-01-12'),
      (3, 'South', 'Pen', ${4 + v}, 10, '2027-02-03'),
      (4, 'South', 'Bag', 1, ${30 + v * 2}, '2027-02-14'),
      (5, 'East', 'Book', ${3 + v}, 20, '2027-03-01');`,
    ...(v >= 3 ? [`INSERT INTO sales VALUES (6, 'East', 'Bag', 2, ${32 + v}, '2027-03-15');`] : []),
  ],
  tasks: [
    sTask(
      "Count all sales rows",
      "COUNT(*) counts every row in the table.",
      "Return the total number of sales.",
      "Return the number of rows in sales renamed to total.",
      "Use SELECT COUNT(*) AS total FROM sales.",
      "SELECT COUNT(*) AS total FROM sales;",
      { alias: "total" },
    ),
    sTask(
      "Total quantity sold",
      "SUM adds all values in a column.",
      "Return the sum of qty.",
      "Return the total qty across all sales renamed to total_qty.",
      "Use SELECT SUM(qty) AS total_qty FROM sales.",
      "SELECT SUM(qty) AS total_qty FROM sales;",
      { alias: "total_qty" },
    ),
    sTask(
      "Average price rounded",
      "AVG returns a numeric average; ROUND limits decimals.",
      "Return the average price to one decimal place.",
      "Return the average price rounded to one decimal place as avg_price.",
      "Use ROUND(AVG(price)::numeric, 1)::float8 AS avg_price.",
      "SELECT ROUND(AVG(price)::numeric, 1)::float8 AS avg_price FROM sales;",
      { alias: "avg_price" },
    ),
    sTask(
      "Lowest and highest price",
      "MIN and MAX return the smallest and largest values.",
      "Return both price extremes.",
      "Return the minimum price as low and the maximum price as high.",
      "Use SELECT MIN(price) AS low, MAX(price) AS high FROM sales.",
      "SELECT MIN(price) AS low, MAX(price) AS high FROM sales;",
    ),
    sTask(
      "Quantity by region",
      "GROUP BY collapses rows into one row per group.",
      "Sum quantity for each region.",
      "Return region and the sum of qty as total_qty, grouped by region and ordered by region.",
      "Use GROUP BY region ORDER BY region.",
      "SELECT region, SUM(qty) AS total_qty FROM sales GROUP BY region ORDER BY region;",
    ),
    sTask(
      "Revenue by product",
      "An aggregate can use an expression.",
      "Sum qty * price for each product.",
      "Return product and the sum of qty * price as revenue, grouped by product and ordered by product.",
      "Use SUM(qty * price) AS revenue.",
      "SELECT product, SUM(qty * price) AS revenue FROM sales GROUP BY product ORDER BY product;",
    ),
    sTask(
      "Busy regions only",
      "HAVING filters groups after aggregation.",
      "Keep regions whose total quantity is at least 10.",
      "Return region and total qty for regions with SUM(qty) >= 10, ordered by region.",
      "Use GROUP BY region HAVING SUM(qty) >= 10.",
      "SELECT region, SUM(qty) AS total_qty FROM sales GROUP BY region HAVING SUM(qty) >= 10 ORDER BY region;",
    ),
    sTask(
      "Count distinct products",
      "COUNT DISTINCT ignores repeated values.",
      "Count how many different products were sold.",
      "Return the number of distinct products renamed to products.",
      "Use COUNT(DISTINCT product) AS products.",
      "SELECT COUNT(DISTINCT product) AS products FROM sales;",
      { alias: "products" },
    ),
    sTask(
      "Region and product groups",
      "GROUP BY accepts several columns.",
      "Group sales by region and product.",
      "Return region, product and the sum of qty as qty, grouped by region and product, ordered by region then product.",
      "Use GROUP BY region, product.",
      "SELECT region, product, SUM(qty) AS qty FROM sales GROUP BY region, product ORDER BY region, product;",
    ),
    sTask(
      "Latest sale date by region",
      "MAX also works on dates.",
      "Return the latest sale date for each region.",
      "Return region and MAX(sale_date) as latest for each region, ordered by region.",
      "Use GROUP BY region with MAX(sale_date).",
      "SELECT region, MAX(sale_date) AS latest FROM sales GROUP BY region ORDER BY region;",
    ),
  ],
};

export default unit;
