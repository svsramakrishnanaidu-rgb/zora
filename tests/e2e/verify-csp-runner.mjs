/**
 * Verifies the CSP split in a real browser:
 *  - main pages forbid eval (new Function throws)
 *  - the isolated /runner-frame.html sandbox still runs learner code
 * Run against a local production server: BASE_URL=http://127.0.0.1:3004 node tests/e2e/verify-csp-runner.mjs
 */
import { chromium } from "playwright";

const BASE = (process.env.BASE_URL ?? "http://127.0.0.1:3003").replace(/\/$/, "");
let passed = 0;
const failures = [];
function check(name, ok, detail) {
  if (ok) passed += 1;
  else failures.push(`${name}${detail === undefined ? "" : " -> " + JSON.stringify(detail)}`);
}

async function launch() {
  try {
    return await chromium.launch({ headless: true, timeout: 30000 });
  } catch {
    return await chromium.launch({ channel: "chrome", headless: true, timeout: 30000 });
  }
}

async function main() {
  const response = await fetch(`${BASE}/learn`);
  const mainCsp = response.headers.get("content-security-policy") ?? "";
  check("main page has CSP header", mainCsp.length > 0, mainCsp);
  check("main page CSP forbids unsafe-eval", !mainCsp.includes("'unsafe-eval'"), mainCsp);
  const runnerResponse = await fetch(`${BASE}/runner-frame.html`);
  const runnerCsp = runnerResponse.headers.get("content-security-policy") ?? "";
  check("runner frame has isolated CSP with eval", runnerCsp.includes("'unsafe-eval'") && runnerCsp !== mainCsp, runnerCsp);

  const browser = await launch();
  try {
    const page = await browser.newPage();
    const violations = [];
    const pageErrors = [];
    page.on("console", (message) => {
      if (message.type() === "error" && /content security policy/i.test(message.text())) violations.push(message.text());
    });
    page.on("pageerror", (error) => pageErrors.push(String(error.message ?? error)));
    // Inject a parser-time inline probe into the real /learn HTML so the
    // document CSP applies (DevTools evaluation is exempt from page CSP).
    await page.route("**/learn", async (route) => {
      const original = await route.fetch();
      const html = await original.text();
      const probe =
        '<script>try{new Function("return 1")();window.__zoraEval="allowed"}catch(e){window.__zoraEval="blocked"}</script>';
      await route.fulfill({ response: original, body: html.replace("</body>", `${probe}</body>`) });
    });
    await page.goto(`${BASE}/learn`, { waitUntil: "networkidle", timeout: 45000 });
    const evalBlocked = await page.evaluate(() => window.__zoraEval === "blocked");
    check("main page blocks eval at runtime", evalBlocked);
    check("main page has no CSP violations on load", violations.length === 0, violations.slice(0, 3));
    check("main page has no runtime errors on load", pageErrors.length === 0, pageErrors.slice(0, 3));

    const runnerResult = await page.evaluate(
      () =>
        new Promise((resolve) => {
          const frame = document.createElement("iframe");
          frame.setAttribute("sandbox", "allow-scripts");
          frame.style.cssText = "position:fixed;left:-9999px;width:2px;height:2px";
          frame.src = "/runner-frame.html?mode=js";
          const timer = setTimeout(() => resolve({ error: "runner_timeout" }), 8000);
          const onMessage = (event) => {
            const data = event.data || {};
            if (event.source !== frame.contentWindow || !data.zoraSandbox) return;
            if (data.type === "ready") {
              frame.contentWindow.postMessage(
                { zoraRun: true, code: "function solve(a) { return a * 2; }", entry: "solve", tests: [[3]] },
                "*",
              );
              return;
            }
            if (data.type === "done") {
              clearTimeout(timer);
              window.removeEventListener("message", onMessage);
              frame.remove();
              resolve({ error: data.error, value: data.results && data.results[0] && data.results[0].value });
            }
          };
          window.addEventListener("message", onMessage);
          document.body.appendChild(frame);
        }),
    );
    check("sandbox frame runs learner JavaScript under CSP", runnerResult.error === null && runnerResult.value === "6", runnerResult);
  } finally {
    await browser.close();
  }

  console.log(`verify-csp-runner: ${passed} checks passed, ${failures.length} failed`);
  for (const item of failures) console.error("FAIL " + item);
  if (failures.length > 0) process.exitCode = 1;
  else console.log("OK verify-csp-runner");
}

main().catch((error) => {
  console.error("verify-csp-runner crashed:", error);
  process.exitCode = 1;
});
