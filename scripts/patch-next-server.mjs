// Makes the Next.js server bundle safe for the Cloudflare Workers build.
//
// Next.js 16.5 reads .next/server/functions-config-manifest.json with a dynamic
// require inside NextNodeServer#getMiddlewareConfig(). The OpenNext bundle turns
// that require into a call esbuild cannot resolve, so every server-rendered route
// returns 500 on the Workers preview. The app has no middleware config manifest
// to load there, so an empty result is correct.
//
// Safe to run many times. Does nothing if the pattern is not found.

import { readFileSync, writeFileSync, renameSync, rmSync } from "node:fs";
import { join } from "node:path";

const target = join(
  process.cwd(),
  "node_modules",
  "next",
  "dist",
  "server",
  "next-server.js",
);

let source;
try {
  source = readFileSync(target, "utf8");
} catch (error) {
  if (error.code !== "ENOENT") throw error;
  console.log("[patch-next-server] next-server.js not found, skip");
  process.exit(0);
}


const pattern =
  /[ \t]*getMiddlewareConfig\(\) \{[\s\S]*?\n    \}(?=\n    async loadNodeMiddleware)/;

const match = source.match(pattern);
if (!match) {
  console.log("[patch-next-server] signature not found, skip");
  process.exit(0);
}

if (match[0].includes("getMiddlewareConfig() {\n        return;")) {
  console.log("[patch-next-server] already patched");
  process.exit(0);
}

const patched = source.replace(
  pattern,
  "    getMiddlewareConfig() {\n        return;\n    }",
);
const temporary = target + "." + process.pid + ".tmp";
writeFileSync(temporary, patched, { flag: "wx" });
try {
  renameSync(temporary, target);
} finally {
  rmSync(temporary, { force: true });
}
console.log("[patch-next-server] patched getMiddlewareConfig()");
