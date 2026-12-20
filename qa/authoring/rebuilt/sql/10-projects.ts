import { sTask } from "../types";
import type { SqlUnitAuth } from "../types";

const names = [
  ["Ada", "Grace", "Linus", "Mina"],
  ["Nia", "Leo", "Zoe", "Ava"],
  ["Kai", "Sam", "Ira", "Mia"],
  ["Priya", "Noah", "Ella", "Finn"],
  ["Lena", "Hugo", "Rosa", "Max"],
];

const unit: SqlUnitAuth = {
  unit: 10,
  title: "E-commerce and website database projects",
  focus: "Complete relational reports for a shop",
  schema: [
    "CREATE TABLE customers(id INT PRIMARY KEY, name TEXT NOT NULL, city TEXT NOT NULL, joined DATE NOT NULL)",
    "CREATE TABLE products(id INT PRIMARY KEY, name TEXT NOT NULL, category TEXT NOT NULL, price INT NOT NULL, stock INT NOT NULL)",
    "CREATE TABLE orders(id INT PRIMARY KEY, customer_id INT NOT NULL REFERENCES customers(id), ordered DATE NOT NULL, status TEXT NOT NULL)",
    "CREATE TABLE order_items(order_id INT NOT NULL REFERENCES orders(id), product_id INT NOT NULL REFERENCES products(id), qty INT NOT NULL)",
  ],
  seed: (v) => {
    const n = names[v];
    return [
      `INSERT INTO customers VALUES
        (1, '${n[0]}', 'Lisbon', '2027-01-02'),
        (2, '${n[1]}', 'Porto', '2027-01-15'),
        (3, '${n[2]}', 'Faro', '2027-02-01'),
        (4, '${n[3]}', 'Braga', '2027-02-20');`,
      `INSERT INTO products VALUES
        (1, 'Pen', 'Office', ${5 + v}, 20),
        (2, 'Book', 'Office', ${12 + v}, ${3 - (v % 2)}),
        (3, 'Bag', 'Travel', ${30 + v * 2}, ${4 + (v % 3)}),
        (4, 'Lamp', 'Home', ${18 + v}, ${1 + v}),
        (5, 'Mat', 'Home', 10, ${v % 2}),
        (6, 'Cup', 'Home', 8, 2);`,
      `INSERT INTO orders VALUES
        (1, 1, '2027-01-${10 + v}', 'paid'),
        (2, 1, '2027-02-${10 + v}', 'paid'),
        (3, 2, '2027-01-${20 - v}', 'pending'),
        (4, 3, '2027-03-${1 + v}', 'paid'),
        (5, 2, '2027-03-05', 'cancelled');`,
      `INSERT INTO order_items VALUES
        (1, 1, ${2 + v}),
        (1, 2, 1),
        (2, 1, 1),
        (2, 3, ${v % 2 === 0 ? 1 : 2}),
        (3, 2, ${1 + v}),
        (3, ${v % 2 === 0 ? 5 : 6}, 1),
        (4, 4, 1),
        (5, 5, 2);`,
    ];
  },
  tasks: [
    sTask(
      "Top customers by paid revenue",
      "A multi-table report groups paid order items by customer.",
      "Return paid revenue per customer from highest to lowest.",
      "Return customer name and SUM(oi.qty * p.price) AS revenue for paid orders, grouped by customer, ordered by revenue descending then name.",
      "Join customers, orders, order_items and products and filter o.status = 'paid'.",
      "SELECT c.name, SUM(oi.qty * p.price) AS revenue FROM customers c JOIN orders o ON o.customer_id = c.id JOIN order_items oi ON oi.order_id = o.id JOIN products p ON p.id = oi.product_id WHERE o.status = 'paid' GROUP BY c.id, c.name ORDER BY revenue DESC, c.name;",
    ),
    sTask(
      "Product revenue without cancellations",
      "Excluding cancelled orders gives a realistic product report.",
      "Return non-cancelled revenue per product.",
      "Return product name and SUM(oi.qty * p.price) AS revenue for orders with status other than cancelled, grouped by product, ordered by revenue descending then name.",
      "Use WHERE o.status <> 'cancelled'.",
      "SELECT p.name, SUM(oi.qty * p.price) AS revenue FROM order_items oi JOIN products p ON p.id = oi.product_id JOIN orders o ON o.id = oi.order_id WHERE o.status <> 'cancelled' GROUP BY p.id, p.name ORDER BY revenue DESC, p.name;",
    ),
    sTask(
      "Average paid order value",
      "A derived table turns each order into one total before averaging.",
      "Return the average total of paid orders.",
      "Sum items per paid order in a derived table t, then return ROUND(AVG(total)::numeric, 1)::float8 AS avg_order.",
      "Group paid order item totals inside FROM (...) t.",
      "SELECT ROUND(AVG(total)::numeric, 1)::float8 AS avg_order FROM (SELECT o.id, SUM(oi.qty * p.price) AS total FROM orders o JOIN order_items oi ON oi.order_id = o.id JOIN products p ON p.id = oi.product_id WHERE o.status = 'paid' GROUP BY o.id) t;",
    ),
    sTask(
      "Monthly paid revenue",
      "Date functions group sales into reporting periods.",
      "Return paid revenue for each month number.",
      "Return EXTRACT(MONTH FROM o.ordered)::int AS month and SUM(oi.qty * p.price) AS revenue for paid orders, grouped by month, ordered by month.",
      "Use EXTRACT(MONTH FROM o.ordered)::int and GROUP BY month.",
      "SELECT EXTRACT(MONTH FROM o.ordered)::int AS month, SUM(oi.qty * p.price) AS revenue FROM orders o JOIN order_items oi ON oi.order_id = o.id JOIN products p ON p.id = oi.product_id WHERE o.status = 'paid' GROUP BY month ORDER BY month;",
    ),
    sTask(
      "Repeat buyers",
      "HAVING finds customers with several paid orders.",
      "List customers with at least two paid orders.",
      "Return customer name and COUNT(*) AS paid_orders for customers with two or more paid orders, ordered by paid_orders descending then name.",
      "Group paid orders by customer and add HAVING COUNT(*) >= 2.",
      "SELECT c.name, COUNT(*) AS paid_orders FROM customers c JOIN orders o ON o.customer_id = c.id WHERE o.status = 'paid' GROUP BY c.id, c.name HAVING COUNT(*) >= 2 ORDER BY paid_orders DESC, c.name;",
    ),
    sTask(
      "Low stock products",
      "Inventory reports filter rows below a stock threshold.",
      "List products with stock at or below five.",
      "Return name and stock for products with stock <= 5, ordered by stock ascending then name.",
      "Use WHERE stock <= 5.",
      "SELECT name, stock FROM products WHERE stock <= 5 ORDER BY stock ASC, name;",
    ),
    sTask(
      "Paid revenue by category",
      "Category reports roll product sales into groups.",
      "Return paid revenue for each product category.",
      "Return product category and SUM(oi.qty * p.price) AS revenue for paid orders, grouped by category, ordered by revenue descending then category.",
      "Group by p.category after joining paid orders and products.",
      "SELECT p.category, SUM(oi.qty * p.price) AS revenue FROM orders o JOIN order_items oi ON oi.order_id = o.id JOIN products p ON p.id = oi.product_id WHERE o.status = 'paid' GROUP BY p.category ORDER BY revenue DESC, p.category;",
    ),
    sTask(
      "Customers with no paid orders",
      "A LEFT JOIN filter finds customers outside a status.",
      "List customers who never placed a paid order.",
      "Return customer names for customers with no paid order, ordered by name.",
      "Left join orders with status = 'paid' in the ON clause and keep rows where o.id IS NULL.",
      "SELECT c.name FROM customers c LEFT JOIN orders o ON o.customer_id = c.id AND o.status = 'paid' WHERE o.id IS NULL ORDER BY c.name;",
    ),
    sTask(
      "Unsold products",
      "A LEFT JOIN plus IS NULL lists products never ordered.",
      "List products that have no order items.",
      "Return product names for products missing from order_items, ordered by name.",
      "Use products LEFT JOIN order_items and WHERE order_items.product_id IS NULL.",
      "SELECT p.name FROM products p LEFT JOIN order_items oi ON oi.product_id = p.id WHERE oi.product_id IS NULL ORDER BY p.name;",
    ),
    sTask(
      "Final sales report view",
      "A reporting view combines the shop tables behind one stable name.",
      "Build the final reporting view and index.",
      "Create index idx_orders_status on orders(status). Create view sales_report with customer name AS customer, product name AS product, SUM(oi.qty) AS units and SUM(oi.qty * p.price) AS revenue for paid orders, grouped by customer and product name. Show customer, product, units and revenue from sales_report ordered by customer then product.",
      "Create the index first, then CREATE VIEW sales_report AS SELECT ... WHERE o.status = 'paid' GROUP BY c.name, p.name.",
      "CREATE INDEX idx_orders_status ON orders(status); CREATE VIEW sales_report AS SELECT c.name AS customer, p.name AS product, SUM(oi.qty) AS units, SUM(oi.qty * p.price) AS revenue FROM orders o JOIN customers c ON c.id = o.customer_id JOIN order_items oi ON oi.order_id = o.id JOIN products p ON p.id = oi.product_id WHERE o.status = 'paid' GROUP BY c.name, p.name;",
      { mode: "script", verify: "SELECT customer, product, units, revenue FROM sales_report ORDER BY customer, product;" },
    ),
  ],
};

export default unit;
