import { sTask } from "../types";
import type { SqlUnitAuth } from "../types";

const unit: SqlUnitAuth = {
  unit: 5,
  title: "JOINs and relationships",
  focus: "INNER JOIN, LEFT JOIN and multi-table reports",
  schema: [
    "CREATE TABLE customers(id INT PRIMARY KEY, name TEXT NOT NULL, city TEXT NOT NULL)",
    "CREATE TABLE orders(id INT PRIMARY KEY, customer_id INT NOT NULL REFERENCES customers(id), amount INT NOT NULL, status TEXT NOT NULL)",
    "CREATE TABLE products(id INT PRIMARY KEY, name TEXT NOT NULL, price INT NOT NULL)",
    "CREATE TABLE order_items(order_id INT NOT NULL REFERENCES orders(id), product_id INT NOT NULL REFERENCES products(id), qty INT NOT NULL)",
  ],
  seed: (v) => [
    `INSERT INTO customers VALUES
      (1, 'Ada', 'Lisbon'),
      (2, 'Grace', 'Porto'),
      (3, 'Linus', 'Faro'),
      (4, 'Mina', 'Braga');`,
    `INSERT INTO orders VALUES
      (1, 1, ${20 + v}, 'paid'),
      (2, 1, ${30 + v}, 'paid'),
      (3, 2, ${15 + v * 2}, 'pending'),
      (4, 3, ${50 + v}, 'paid'),
      (5, 2, ${25 + v}, 'cancelled');`,
    `INSERT INTO products VALUES
      (1, 'Pen', 5),
      (2, 'Book', 12),
      (3, 'Bag', 30),
      (4, 'Lamp', 18);`,
    `INSERT INTO order_items VALUES
      (1, 1, ${2 + v}),
      (1, 2, 1),
      (2, 1, 1),
      (2, 3, ${v % 2 === 0 ? 1 : 2}),
      (3, 2, ${1 + v}),
      (4, 3, 1);`,
  ],
  tasks: [
    sTask(
      "Orders with customer names",
      "INNER JOIN matches rows with the same key in both tables.",
      "Show each order with its customer name.",
      "Return customer name and order amount for every order, ordered by order id.",
      "Join orders to customers on customer_id = customers.id.",
      "SELECT c.name, o.amount FROM orders o JOIN customers c ON c.id = o.customer_id ORDER BY o.id;",
    ),
    sTask(
      "Order count per customer",
      "LEFT JOIN keeps customers with no orders.",
      "Count orders for every customer, including zero.",
      "Return customer name and COUNT(o.id) as orders_count for all customers, ordered by name.",
      "Use LEFT JOIN and GROUP BY customer id and name.",
      "SELECT c.name, COUNT(o.id) AS orders_count FROM customers c LEFT JOIN orders o ON o.customer_id = c.id GROUP BY c.id, c.name ORDER BY c.name;",
    ),
    sTask(
      "Customers with no orders",
      "A LEFT JOIN plus IS NULL finds missing matches.",
      "List customers who have no orders.",
      "Return names of customers that have no order, ordered by name.",
      "Use LEFT JOIN and WHERE o.id IS NULL.",
      "SELECT c.name FROM customers c LEFT JOIN orders o ON o.customer_id = c.id WHERE o.id IS NULL ORDER BY c.name;",
    ),
    sTask(
      "Paid orders with names",
      "A join can be combined with WHERE.",
      "List paid orders with customer names.",
      "Return customer name and order amount for orders with status paid, ordered by order id.",
      "Add WHERE o.status = 'paid' after the join.",
      "SELECT c.name, o.amount FROM orders o JOIN customers c ON c.id = o.customer_id WHERE o.status = 'paid' ORDER BY o.id;",
    ),
    sTask(
      "Customer spend totals",
      "COALESCE turns a missing SUM into zero.",
      "Return total order amount per customer.",
      "Return customer name and COALESCE(SUM(o.amount), 0) as total for all customers, ordered by total descending then name ascending.",
      "Use LEFT JOIN, GROUP BY and COALESCE(SUM(...), 0).",
      "SELECT c.name, COALESCE(SUM(o.amount), 0) AS total FROM customers c LEFT JOIN orders o ON o.customer_id = c.id GROUP BY c.id, c.name ORDER BY total DESC, c.name ASC;",
    ),
    sTask(
      "Orders from Lisbon",
      "A join gives access to columns from both tables.",
      "List orders placed by customers in Lisbon.",
      "Return order id and customer city for orders from customers in Lisbon, ordered by order id.",
      "Filter on c.city = 'Lisbon'.",
      "SELECT o.id, c.city FROM orders o JOIN customers c ON c.id = o.customer_id WHERE c.city = 'Lisbon' ORDER BY o.id;",
    ),
    sTask(
      "Units sold per product",
      "A join can connect order items to product details.",
      "Sum sold quantities per product name.",
      "Return product name and SUM(oi.qty) as qty from order_items joined to products, grouped by product name and ordered by product name.",
      "Join order_items to products on product_id.",
      "SELECT p.name, SUM(oi.qty) AS qty FROM order_items oi JOIN products p ON p.id = oi.product_id GROUP BY p.name ORDER BY p.name;",
    ),
    sTask(
      "Revenue by customer across three tables",
      "Several joins connect orders, items and products.",
      "Calculate paid and unpaid revenue per customer.",
      "Return customer name and SUM(oi.qty * p.price) as revenue from customers, orders, order_items and products, grouped by customer, ordered by revenue descending then name ascending.",
      "Join orders to customers, order_items to orders and products to order_items.",
      "SELECT c.name, SUM(oi.qty * p.price) AS revenue FROM orders o JOIN customers c ON c.id = o.customer_id JOIN order_items oi ON oi.order_id = o.id JOIN products p ON p.id = oi.product_id GROUP BY c.id, c.name ORDER BY revenue DESC, c.name;",
    ),
    sTask(
      "Item units per order",
      "LEFT JOIN keeps orders with no items.",
      "Return total item quantity for every order.",
      "Return order id and COALESCE(SUM(oi.qty), 0) as items for every order, ordered by order id.",
      "Use orders LEFT JOIN order_items and GROUP BY o.id.",
      "SELECT o.id, COALESCE(SUM(oi.qty), 0) AS items FROM orders o LEFT JOIN order_items oi ON oi.order_id = o.id GROUP BY o.id ORDER BY o.id;",
    ),
    sTask(
      "Large orders with customer names",
      "Filter after joining to get readable rows.",
      "List orders of at least 20 with customer names.",
      "Return customer name and order amount for orders with amount 20 or more, ordered by amount descending then order id ascending.",
      "Use WHERE o.amount >= 20 after the join.",
      "SELECT c.name, o.amount FROM orders o JOIN customers c ON c.id = o.customer_id WHERE o.amount >= 20 ORDER BY o.amount DESC, o.id ASC;",
    ),
  ],
};

export default unit;
