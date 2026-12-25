import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "@/database/schema";

export type Database = ReturnType<typeof drizzle<typeof schema>>;

type Cached = { client?: ReturnType<typeof postgres>; pglite?: { close: () => Promise<void> }; db: Database };

const globalForDb = globalThis as unknown as { __zoraDb?: Cached };

/** Keep the shared transaction pooler from pipelining requests on a single socket.
 * Deadlines are in seconds and are enforced by the driver, including queued work.
 */
export function databasePoolConfig(url: string) {
  const base = {
    max: Number(process.env.DATABASE_POOL_MAX ?? 5),
    idle_timeout: 20,
    connect_timeout: 10,
    prepare: false,
  };
  const endpoint = URL.parse(url);
  if (!endpoint?.hostname.endsWith(".pooler.supabase.com") || endpoint.port !== "6543") {
    return { connectionString: url, options: base };
  }
  // These Prisma flags otherwise become unsupported Postgres startup parameters.
  endpoint.searchParams.delete("pgbouncer");
  endpoint.searchParams.delete("connection_limit");
  return {
    connectionString: endpoint.href,
    options: {
      ...base,
      max_pipeline: 1,
      connect_timeout: 4,
      queue_timeout: 3,
      query_timeout: 5,
      cancel_timeout: 1,
    },
  };
}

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

  const { connectionString, options } = databasePoolConfig(url);
  const client = postgres(connectionString, options);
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
