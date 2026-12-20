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
  unit: 7,
  title: "Tables, constraints and relationships",
  focus: "CREATE TABLE, keys, checks and defaults",
  schema: ["CREATE TABLE owners(id INT PRIMARY KEY, name TEXT NOT NULL)"],
  seed: (v) => {
    const n = names[v];
    const rows = [`(1, '${n[0]}')`, `(2, '${n[1]}')`, `(3, '${n[2]}')`];
    if (v >= 2) rows.push(`(4, 'Owner ${v}')`);
    return [`INSERT INTO owners VALUES ${rows.join(", ")};`];
  },
  tasks: [
    sTask(
      "Create a notes table",
      "CREATE TABLE defines columns and their types.",
      "Create a two column table and fill it from owners.",
      "Create table notes with id INT PRIMARY KEY and body TEXT. Copy id and name from owners into notes. Show all notes in id order.",
      "Use CREATE TABLE notes(...) then INSERT INTO notes SELECT id, name FROM owners.",
      "CREATE TABLE notes(id INT PRIMARY KEY, body TEXT); INSERT INTO notes SELECT id, name FROM owners;",
      { mode: "script", verify: "SELECT id, body FROM notes ORDER BY id;" },
    ),
    sTask(
      "Serial primary key",
      "SERIAL creates an auto-incrementing integer column.",
      "Create tags with a serial id and insert tagged owner names.",
      "Create table tags with id SERIAL PRIMARY KEY and label TEXT NOT NULL. Insert name || ' tag' from owners as label. Show id and label ordered by id.",
      "Omit id in the INSERT column list so the sequence fills it. Build the label with name || ' tag'.",
      "CREATE TABLE tags(id SERIAL PRIMARY KEY, label TEXT NOT NULL); INSERT INTO tags(label) SELECT name || ' tag' FROM owners;",
      { mode: "script", verify: "SELECT id, label FROM tags ORDER BY id;" },
    ),
    sTask(
      "Not null and default values",
      "NOT NULL blocks missing values and DEFAULT supplies one.",
      "Create tasks with a default done value.",
      "Create table tasks with id INT PRIMARY KEY, title TEXT NOT NULL and done BOOLEAN NOT NULL DEFAULT false. Insert owner id and name as id and title. Show id, title and done ordered by id.",
      "Leave done out of the INSERT column list to use the default.",
      "CREATE TABLE tasks(id INT PRIMARY KEY, title TEXT NOT NULL, done BOOLEAN NOT NULL DEFAULT false); INSERT INTO tasks(id, title) SELECT id, name FROM owners;",
      { mode: "script", verify: "SELECT id, title, done FROM tasks ORDER BY id;" },
    ),
    sTask(
      "Unique email column",
      "UNIQUE stops duplicate values in a column.",
      "Create users with unique emails from owner names.",
      "Create table users with id INT PRIMARY KEY and email TEXT UNIQUE NOT NULL. Insert owner id and lower(name) || '@example.org' as email. Show id and email ordered by id.",
      "Use lower(name) || '@example.org' in the SELECT list.",
      "CREATE TABLE users(id INT PRIMARY KEY, email TEXT UNIQUE NOT NULL); INSERT INTO users(id, email) SELECT id, lower(name) || '@example.org' FROM owners;",
      { mode: "script", verify: "SELECT id, email FROM users ORDER BY id;" },
    ),
    sTask(
      "Check price is positive",
      "CHECK rejects rows that fail a condition.",
      "Create products with a positive price check.",
      "Create table products with id INT PRIMARY KEY, name TEXT NOT NULL and price INT CHECK(price > 0). Insert owner id, name and id * 10 as price. Show id, name and price ordered by id.",
      "Put the CHECK constraint after the price column type.",
      "CREATE TABLE products(id INT PRIMARY KEY, name TEXT NOT NULL, price INT CHECK(price > 0)); INSERT INTO products SELECT id, name, id * 10 FROM owners;",
      { mode: "script", verify: "SELECT id, name, price FROM products ORDER BY id;" },
    ),
    sTask(
      "Foreign key to owners",
      "REFERENCES links a child row to a parent key.",
      "Create pets that reference owner ids.",
      "Create table pets with id INT PRIMARY KEY, name TEXT NOT NULL and owner_id INT REFERENCES owners(id). Insert id, name || ' pet' and id as owner_id from owners. Show id, name and owner_id ordered by id.",
      "Use REFERENCES owners(id) on owner_id.",
      "CREATE TABLE pets(id INT PRIMARY KEY, name TEXT NOT NULL, owner_id INT REFERENCES owners(id)); INSERT INTO pets SELECT id, name || ' pet', id FROM owners;",
      { mode: "script", verify: "SELECT id, name, owner_id FROM pets ORDER BY id;" },
    ),
    sTask(
      "Composite primary key",
      "A primary key can use several columns together.",
      "Create memberships with team and member as the key.",
      "Create table memberships with team TEXT and member TEXT and PRIMARY KEY(team, member). Insert team red when id is odd and blue when id is even, and name as member from owners. Show team and member ordered by team then member.",
      "Use CASE WHEN id % 2 = 1 THEN 'red' ELSE 'blue' END for team.",
      "CREATE TABLE memberships(team TEXT, member TEXT, PRIMARY KEY(team, member)); INSERT INTO memberships SELECT CASE WHEN id % 2 = 1 THEN 'red' ELSE 'blue' END, name FROM owners;",
      { mode: "script", verify: "SELECT team, member FROM memberships ORDER BY team, member;" },
    ),
    sTask(
      "Create table from a query",
      "CREATE TABLE AS SELECT copies rows and types from a query.",
      "Create active_owners from the first two owners.",
      "Create table active_owners as the id and name of owners with id 2 or less. Show id and name ordered by id.",
      "Use CREATE TABLE active_owners AS SELECT id, name FROM owners WHERE id <= 2.",
      "CREATE TABLE active_owners AS SELECT id, name FROM owners WHERE id <= 2;",
      { mode: "script", verify: "SELECT id, name FROM active_owners ORDER BY id;" },
    ),
    sTask(
      "Add a column with ALTER TABLE",
      "ALTER TABLE changes an existing table structure.",
      "Create items, add qty, then insert rows.",
      "Create table items with id INT PRIMARY KEY and name TEXT NOT NULL. Add column qty INT NOT NULL DEFAULT 0. Insert owner id, name and id as qty. Show id, name and qty ordered by id.",
      "Use ALTER TABLE items ADD COLUMN qty INT NOT NULL DEFAULT 0.",
      "CREATE TABLE items(id INT PRIMARY KEY, name TEXT NOT NULL); ALTER TABLE items ADD COLUMN qty INT NOT NULL DEFAULT 0; INSERT INTO items SELECT id, name, id FROM owners;",
      { mode: "script", verify: "SELECT id, name, qty FROM items ORDER BY id;" },
    ),
    sTask(
      "Multiple booking constraints",
      "One table can combine primary, not null, check and unique rules.",
      "Create bookings with four constraints.",
      "Create table bookings with id INT PRIMARY KEY, room TEXT NOT NULL, seats INT CHECK(seats BETWEEN 1 AND 20) and code TEXT UNIQUE. Insert owner id, name as room, id + 2 as seats and 'code-' || id as code. Show id, room, seats and code ordered by id.",
      "Combine CHECK(seats BETWEEN 1 AND 20) with NOT NULL and UNIQUE columns.",
      "CREATE TABLE bookings(id INT PRIMARY KEY, room TEXT NOT NULL, seats INT CHECK(seats BETWEEN 1 AND 20), code TEXT UNIQUE); INSERT INTO bookings SELECT id, name, id + 2, 'code-' || id FROM owners;",
      { mode: "script", verify: "SELECT id, room, seats, code FROM bookings ORDER BY id;" },
    ),
  ],
};

export default unit;
