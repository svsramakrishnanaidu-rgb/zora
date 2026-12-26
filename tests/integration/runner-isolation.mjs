import { chromium } from "playwright";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
try {
  const page = await browser.newPage();
  const frame = readFileSync("public/runner-frame.html", "utf8");
  const csp = readFileSync("middleware.ts", "utf8").match(/"(sandbox allow-scripts; [^"]+)"/)[1];
  await page.route("https://runner.test/**", route => route.request().isNavigationRequest() && route.request().url().includes("runner-frame")
    ? route.fulfill({ contentType: "text/html", body: frame, headers: { "Content-Security-Policy": csp } })
    : route.fulfill({ contentType: "text/html", body: "<body></body>" }));
  await page.goto("https://runner.test/");
  const run = (code, entry = null, tests = []) => page.evaluate(input => new Promise((resolve, reject) => {
    const frame = document.createElement("iframe");
    frame.sandbox = "allow-scripts";
    frame.src = "/runner-frame.html?mode=js";
    const timer = setTimeout(() => reject(new Error("runner timeout")), 4000);
    function receive(event) {
      if (event.source !== frame.contentWindow || event.origin !== "null") return;
      if (event.data.type === "ready") frame.contentWindow.postMessage(input, "*");
      if (event.data.type === "done") {
        clearTimeout(timer);
        window.removeEventListener("message", receive);
        frame.remove();
        resolve(event.data);
      }
    }
    window.addEventListener("message", receive);
    document.body.append(frame);
  }), { zoraRun: true, code, entry, tests });
  assert.deepEqual((await run("console.log(typeof document, typeof window)")).logs, ["undefined undefined"]);
  assert.deepEqual((await run("const sum = (a,b) => a+b", "sum", [[2,3],[0,2]])).results.map(r => r.value), ["5","2"]);
  assert.ok((await run("const =")).error);
  assert.ok((await run("", "invalid name")).error);
  console.log("Runner isolation and execution checks passed");
} finally {
  await browser.close();
}
