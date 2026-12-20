import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

export type Database = ReturnType<typeof drizzle<typeof schema>>;

type Cached = { client?: ReturnType<typeof postgres>; pglite?: { close: () => Promise<void> }; db: Database };

const globalForDb = globalThis as unknown as { __zoraDb?: Cached };

/** True when the server has a database URL. Pages must handle false. */
export function dbConfigured() {
  return Boolean(process.env.DATABASE_URL);
}

/**
 * Returns the pooled database client, or null when DATABASE_URL is missing.
 * One pool per process. Nothing connects during the build.
 */
export function getDb(): Database | null {
  const url = process.env.DATABASE_URL;
  if (!url) return null;
  if (globalForDb.__zoraDb) return globalForDb.__zoraDb.db;

  // Local development: Postgres in WebAssembly, stored in a folder.
  // Production always uses a real server through DATABASE_URL=postgres://…
  if (url.startsWith("pglite:")) {
    try {
      const { createRequire } = require("node:module") as typeof import("node:module");
      const localRequire = createRequire(import.meta.url);
      // Build the package names at run time so server bundles for Cloudflare
      // Workers do not embed the large PGlite files. Local dev only.
      const pgliteName = ["@electric-sql", "pglite"].join("/");
      const drizzleName = ["drizzle-orm", "pglite"].join("/");
      const { PGlite } = localRequire(pgliteName) as typeof import("@electric-sql/pglite");
      const { drizzle: pgliteDrizzle } = localRequire(drizzleName) as typeof import("drizzle-orm/pglite");
      const client = new PGlite(url.slice("pglite:".length) || "./.localdb");
      const db = pgliteDrizzle(client, { schema }) as unknown as Database;
      globalForDb.__zoraDb = { db, pglite: client };
      return db;
    } catch {
      return null;
    }
  }

  const client = postgres(url, {
    max: Number(process.env.DATABASE_POOL_MAX ?? 5),
    idle_timeout: 20,
    connect_timeout: 10,
    prepare: false,
  });
  const db = drizzle(client, { schema });
  globalForDb.__zoraDb = { client, db };
  return db;
}

export async function closeDb() {
  if (globalForDb.__zoraDb?.client) {
    await globalForDb.__zoraDb.client.end({ timeout: 5 });
  }
  if (globalForDb.__zoraDb?.pglite) {
    await globalForDb.__zoraDb.pglite.close();
  }
  globalForDb.__zoraDb = undefined;
}

export { schema };
