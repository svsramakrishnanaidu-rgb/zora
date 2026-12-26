/**
 * Local Postgres for development and tests.
 * PGlite (Postgres in WebAssembly) listens on TCP port 5432, so the app can
 * use the normal postgres driver. Data lives in .localdb/ and is disposable.
 * Run: bun scripts/dev-db.ts
 */
import { readdir, readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";

const PORT = Number(process.env.LOCAL_DB_PORT ?? 5432);
const DIR = process.env.LOCAL_DB_DIR ?? "./.localdb";
const db = new PGlite(DIR);

await db.waitReady;
await db.exec("CREATE SCHEMA IF NOT EXISTS drizzle");

const applied = await db.query<{ exists: boolean }>(
  "select exists (select 1 from information_schema.tables where table_schema = 'public' and table_name = 'users') as exists",
);

if (!applied.rows[0].exists) {
  const files = (await readdir("database/migrations")).filter((file) => file.endsWith(".sql")).sort();
  for (const file of files) {
    await db.exec(await readFile(`database/migrations/${file}`, "utf8"));
    console.log("applied", file);
  }
}

const server = new PGLiteSocketServer({ db, port: PORT, host: "127.0.0.1" });
await server.start();
console.log(`PGlite listening on 127.0.0.1:${PORT} (data ${DIR})`);

const stop = async () => {
  await server.stop();
  await db.close();
  process.exit(0);
};
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
