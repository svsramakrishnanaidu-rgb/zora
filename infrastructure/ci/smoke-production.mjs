#!/usr/bin/env node
/** Lightweight production smoke check for CI/CD deploy and rollback decisions. */
const base = (process.env.BASE_URL || process.env.PRODUCTION_URL || "https://zora-snowy.vercel.app").replace(/\/+$/, "");

function header(response, name) {
  return response.headers.get(name) || "";
}

async function request(pathname) {
  let lastError = "";
  for (let attempt = 1; attempt <= 6; attempt += 1) {
    try {
      const response = await fetch(`${base}${pathname}`, {
        redirect: "follow",
        signal: AbortSignal.timeout(20000),
        headers: { "user-agent": "zora-cicd-smoke/1.0" },
      });
      const text = await response.text();
      return { response, text, attempts: attempt };
    } catch (error) {
      lastError = error instanceof Error ? error.message : String(error);
      if (attempt < 6) await new Promise((resolve) => setTimeout(resolve, 5000));
    }
  }
  return { response: null, text: lastError, attempts: 6 };
}

function validatePage(pathname, { requireNoEval = false, requireEval = false, bodyIncludes = "" } = {}) {
  return async () => {
    const { response, text } = await request(pathname);
    if (!response) throw new Error(`network error: ${text}`);
    if (response.status !== 200) throw new Error(`HTTP ${response.status}`);
    const csp = header(response, "content-security-policy");
    if (!csp) throw new Error("missing Content-Security-Policy header");
    if (requireNoEval && csp.includes("'unsafe-eval'")) throw new Error("main page CSP still allows unsafe-eval");
    if (requireEval && !csp.includes("'unsafe-eval'")) throw new Error("sandbox frame CSP is missing unsafe-eval");
    if (bodyIncludes && !text.includes(bodyIncludes)) throw new Error(`response body does not include ${bodyIncludes}`);
    if (pathname === "/") {
      if (!header(response, "x-content-type-options").toLowerCase().includes("nosniff")) throw new Error("missing nosniff header");
      if (!header(response, "x-frame-options")) throw new Error("missing X-Frame-Options header");
      if (!header(response, "referrer-policy")) throw new Error("missing Referrer-Policy header");
      if (!header(response, "permissions-policy")) throw new Error("missing Permissions-Policy header");
    }
    return `${pathname}: HTTP 200, CSP ok`;
  };
}

function validateJson(pathname) {
  return async () => {
    const { response, text } = await request(pathname);
    if (!response) throw new Error(`network error: ${text}`);
    if (response.status !== 200) throw new Error(`HTTP ${response.status}`);
    try {
      JSON.parse(text);
    } catch {
      throw new Error("response is not JSON");
    }
    return `${pathname}: HTTP 200, JSON ok`;
  };
}

const checks = [
  ["home", validatePage("/", { requireNoEval: true })],
  ["learn", validatePage("/learn", { requireNoEval: true, bodyIncludes: "ZORA" })],
  ["login", validatePage("/login", { requireNoEval: true })],
  ["runner frame js", validatePage("/runner-frame.html", { requireNoEval: true })],
  ["runner frame wasm", validatePage("/runner-frame.html?mode=py", { requireEval: true })],
  ["session api", validateJson("/api/auth/session")],
  ["leaderboard api", validateJson("/api/leaderboard?scope=global")],
  ["grading health", validateJson("/api/health/grading")],
];

let failed = false;
console.log(`Smoke target: ${base}`);
for (const [name, check] of checks) {
  try {
    const summary = await check();
    console.log(`PASS ${name} — ${summary}`);
  } catch (error) {
    failed = true;
    console.error(`FAIL ${name} — ${error instanceof Error ? error.message : String(error)}`);
  }
}

if (failed) {
  console.error("Production smoke check failed.");
  process.exit(1);
}
console.log(`PASS production smoke: ${checks.length}/${checks.length} checks.`);
