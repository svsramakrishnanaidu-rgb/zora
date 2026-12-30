/**
 * Verifies ZORA Studio (Playground) on desktop and mobile.
 *
 * 1. Seed a fresh database:
 *      STUDIO_TEST_DB=<dir> bun tests/integration/studio-seed.ts
 * 2. Start the app with DATABASE_URL=pglite:<dir>, APP_URL and
 *    ZORA_ALLOWED_ORIGINS set to http://127.0.0.1:3106, and empty Supabase keys.
 * 3. BASE_URL=http://127.0.0.1:3106 bun tests/integration/verify-studio.ts
 */
import { chromium, type Browser, type Page } from "playwright";

const BASE = (process.env.BASE_URL ?? "http://127.0.0.1:3106").replace(/\/$/, "");
const PASSWORD = "StudioPass12345";
const CLEAN = "studio-clean@zora.test";
const WARNED = "studio-warned@zora.test";

let passed = 0;
const failures: string[] = [];
function check(name: string, condition: boolean, detail: unknown = "") {
  if (condition) {
    passed += 1;
    console.log(`PASS ${name}${detail === "" ? "" : ` — ${typeof detail === "string" ? detail : JSON.stringify(detail).slice(0, 240)}`}`);
  } else {
    failures.push(`${name}${detail === "" ? "" : ` — ${JSON.stringify(detail).slice(0, 500)}`}`);
    console.log(`FAIL ${name}${detail === "" ? "" : ` — ${JSON.stringify(detail).slice(0, 500)}`}`);
  }
}

async function signIn(
  browser: Browser,
  email: string,
  viewport: { width: number; height: number },
  mobile = false,
) {
  const context = await browser.newContext({
    viewport,
    isMobile: mobile,
    hasTouch: mobile,
    permissions: ["clipboard-read", "clipboard-write"],
  });
  const page = await context.newPage();
  await page.goto(`${BASE}/studio`, { waitUntil: "domcontentloaded" });
  await page.waitForURL((url) => url.pathname === "/login", { timeout: 20000 });
  await page.locator("#email").fill(email);
  await page.locator("#password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.waitForURL((url) => url.pathname === "/studio", { timeout: 30000 });
  await page.locator(".cm-editor").waitFor({ timeout: 30000 });
  await page.waitForTimeout(500);
  return { context, page };
}

async function editorSnapshot(page: Page) {
  return page.evaluate(() => {
    const content = document.querySelector(".cm-content") as (HTMLElement & { cmTile?: { root?: { view?: { state: { doc: { toString(): string }; selection: { main: { head: number; anchor: number } } } } } } }) | null;
    const scroller = document.querySelector(".cm-scroller") as HTMLElement | null;
    const view = content?.cmTile?.root?.view;
    return {
      doc: view?.state.doc.toString() ?? content?.textContent ?? "",
      head: view?.state.selection.main.head ?? null,
      anchor: view?.state.selection.main.anchor ?? null,
      scrollTop: scroller?.scrollTop ?? -1,
      scrollLeft: scroller?.scrollLeft ?? -1,
      scrollWidth: scroller?.scrollWidth ?? 0,
      clientWidth: scroller?.clientWidth ?? 0,
      scrollHeight: scroller?.scrollHeight ?? 0,
      clientHeight: scroller?.clientHeight ?? 0,
    };
  });
}

async function setCode(page: Page, code: string) {
  await page.locator(".cm-content").click();
  await page.keyboard.press("Control+A");
  await page.keyboard.insertText(code);
  await page.waitForTimeout(180);
  const snapshot = await editorSnapshot(page);
  if (snapshot.doc !== code) throw new Error(`Editor code did not update. Expected ${code.length} characters, got ${snapshot.doc.length}.`);
}

async function selectLanguage(page: Page, lang: string) {
  await page.locator("#studio-language").selectOption(lang);
  await page.waitForTimeout(300);
}

async function newFileWithLanguage(page: Page, lang: string) {
  await page.getByRole("button", { name: "New file", exact: true }).click();
  await page.waitForTimeout(150);
  if ((await page.locator("#studio-language").inputValue()) !== lang) await selectLanguage(page, lang);
  await page.waitForTimeout(150);
}

async function runAndWait(page: Page, timeout = 90000) {
  const run = page.getByRole("button", { name: "Run", exact: true });
  await run.click();
  await page.waitForTimeout(150);
  await page.waitForFunction(
    () => {
      const button = [...document.querySelectorAll("button")].find((item) => item.textContent?.trim() === "Run");
      return Boolean(button && !(button as HTMLButtonElement).disabled);
    },
    null,
    { timeout },
  );
  await page.waitForTimeout(300);
}

async function panelBodyText(page: Page) {
  return page.evaluate(() => {
    const tablist = document.querySelector('[aria-label="Output panels"]');
    return tablist?.nextElementSibling?.textContent ?? "";
  });
}

async function outputText(page: Page) {
  await page.locator('[aria-label="Output panels"]').getByRole("tab", { name: "Output", exact: true }).click();
  return panelBodyText(page);
}

async function problemsText(page: Page) {
  await page.locator('[aria-label="Output panels"]').getByRole("tab", { name: /^Problems/ }).click();
  return panelBodyText(page);
}

async function testsText(page: Page) {
  await page.locator('[aria-label="Output panels"]').getByRole("tab", { name: "Tests", exact: true }).click();
  return panelBodyText(page);
}

async function toastText(page: Page) {
  return (await page.locator('[role="status"]').allInnerTexts()).join(" ");
}

async function focusEditor(page: Page) {
  await page.locator(".cm-content").click();
}

async function setEditorScroll(page: Page, top: number, left: number) {
  await page.evaluate(
    ({ top, left }) => {
      const scroller = document.querySelector(".cm-scroller") as HTMLElement | null;
      if (scroller) {
        scroller.scrollTop = top;
        scroller.scrollLeft = left;
      }
    },
    { top, left },
  );
  await page.waitForTimeout(120);
}

async function layoutSnapshot(page: Page) {
  return page.evaluate(() => {
    const rect = (selector: string) => {
      const element = document.querySelector(selector) as HTMLElement | null;
      if (!element) return null;
      const box = element.getBoundingClientRect();
      return { x: box.x, y: box.y, width: box.width, height: box.height, top: box.top, bottom: box.bottom, left: box.left, right: box.right };
    };
    const style = (selector: string) => {
      const element = document.querySelector(selector) as HTMLElement | null;
      return element ? getComputedStyle(element) : null;
    };
    const shell = document.querySelector('[data-testid="studio-shell"]');
    const alert = shell?.querySelector('[role="alert"]') as HTMLElement | null;
    const alertBox = alert?.getBoundingClientRect();
    return {
      viewport: { width: window.innerWidth, height: window.innerHeight },
      scrollY: window.scrollY,
      docScrollWidth: document.documentElement.scrollWidth,
      bodyScrollWidth: document.body.scrollWidth,
      htmlOverflow: getComputedStyle(document.documentElement).overflow,
      bodyOverflow: getComputedStyle(document.body).overflow,
      bodyFullscreen: document.body.dataset.studioFullscreen === "true",
      htmlClass: document.documentElement.classList.contains("studio-fullscreen-active"),
      bodyClass: document.body.classList.contains("studio-fullscreen-active"),
      shell: rect('[data-testid="studio-shell"]'),
      toolbar: rect('[data-testid="studio-toolbar"]'),
      editor: rect(".cm-editor"),
      sidebarHidden: style(".zora-sidebar")?.visibility === "hidden",
      topbarHidden: style(".zora-topbar")?.visibility === "hidden",
      launcherHidden: style(".zeo-launcher")?.visibility === "hidden",
      noticeHidden: style(".moderation-notice")?.visibility === "hidden",
      footerHidden: style(".zora-app footer")?.visibility === "hidden",
      warning: alert ? { text: alert.innerText, top: alertBox!.top, bottom: alertBox!.bottom, height: alertBox!.height } : null,
      activeTestId: document.activeElement?.getAttribute("data-testid") ?? "",
      shellOverflow: shell ? getComputedStyle(shell).overflow : null,
    };
  });
}

async function runLanguageChecks(browser: Browser) {
  console.log("\n--- Supported languages and editors (desktop) ---");
  const { context, page } = await signIn(browser, CLEAN, { width: 1280, height: 900 });
  try {
    const options = await page.locator("#studio-language option").evaluateAll((items) =>
      items.map((item) => ({ value: (item as HTMLOptionElement).value, label: item.textContent ?? "" })),
    );
    const expected = [
      "javascript",
      "typescript",
      "python",
      "sql",
      "html",
      "css",
      "react",
      "c",
      "cpp",
      "java",
      "csharp",
      "go",
      "rust",
      "kotlin",
      "php",
      "ruby",
    ];
    check("language list has all 16 visible options", expected.every((id) => options.some((item) => item.value === id)), options.map((item) => item.value));
    check("language labels mark React unavailable and remote languages as needing a service", options.some((item) => item.value === "react" && item.label.includes("not available")) && options.some((item) => item.value === "cpp" && item.label.includes("needs service")));

    const executions: { id: string; expected: string; timeout?: number }[] = [
      { id: "javascript", expected: "Total XP: 225" },
      { id: "typescript", expected: "125" },
      { id: "python", expected: "Hunter Asha is ready", timeout: 120000 },
      { id: "sql", expected: "Asha | 320" },
      { id: "c", expected: "Total XP: 225" },
      { id: "cpp", expected: "Total XP: 225" },
      { id: "java", expected: "Total XP: 225" },
      { id: "csharp", expected: "Total XP: 225" },
      { id: "go", expected: "Total XP: 225" },
      { id: "rust", expected: "Total XP: 225" },
      { id: "kotlin", expected: "Total XP: 225" },
      { id: "php", expected: "Total XP: 225" },
      { id: "ruby", expected: "Total XP: 225" },
    ];
    for (const item of executions) {
      await newFileWithLanguage(page, item.id);
      await runAndWait(page, item.timeout ?? 90000);
      const output = await outputText(page);
      check(`${item.id}: starter runs successfully`, output.includes(item.expected), output.slice(0, 300));
    }

    await newFileWithLanguage(page, "html");
    const htmlEditor = await editorSnapshot(page);
    check("html: starter creates an HTML file", htmlEditor.doc.includes("<!doctype html>"));
    await runAndWait(page);
    const htmlOutput = await outputText(page);
    check("html: Run updates the preview message", htmlOutput.includes("Preview updated"), htmlOutput.slice(0, 200));
    const htmlFrame = page.frameLocator('iframe[title="Preview"]');
    await page.waitForTimeout(500);
    check("html: sandboxed preview renders the HTML", (await htmlFrame.locator("h1").innerText()) === "Quest board");

    await newFileWithLanguage(page, "css");
    await runAndWait(page);
    const cssOutput = await outputText(page);
    check("css: Run updates the preview message", cssOutput.includes("Preview updated"), cssOutput.slice(0, 200));
    await page.waitForTimeout(500);
    const cssFrame = page.frameLocator('iframe[title="Preview"]');
    const cssBackground = await cssFrame.locator("body").evaluate((element) => getComputedStyle(element).backgroundColor);
    check("css: preview applies the stylesheet", cssBackground === "rgb(246, 248, 252)", cssBackground);

    await newFileWithLanguage(page, "react");
    check("react: Run is disabled for the unavailable runner", await page.getByRole("button", { name: "Run", exact: true }).isDisabled());
    check(
      "react: note explains the runner is unavailable",
      await page.getByText("This language is listed for the roadmap, not for execution.", { exact: false }).first().isVisible(),
    );
  } finally {
    await context.close();
  }
}

async function runInteractionChecks(browser: Browser) {
  console.log("\n--- Editing, input, errors, controls, previews (desktop) ---");
  const { context, page } = await signIn(browser, CLEAN, { width: 1280, height: 900 });
  try {
    // Draft autosave and reload restoration.
    await setCode(page, 'console.log("DRAFT-PERSIST");');
    await page.waitForTimeout(750);
    check("draft: autosave reports Draft saved", await page.getByText("Draft saved", { exact: true }).first().isVisible());
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.locator(".cm-editor").waitFor({ timeout: 30000 });
    await page.waitForTimeout(300);
    const reloaded = await editorSnapshot(page);
    check("draft: code survives a reload", reloaded.doc.includes("DRAFT-PERSIST"), reloaded.doc);

    // Language switching resets an untouched starter and updates filename.
    await page.getByRole("button", { name: "New file", exact: true }).click();
    await page.waitForTimeout(150);
    await selectLanguage(page, "python");
    const pythonState = await editorSnapshot(page);
    check("language switch: starter changes to Python", pythonState.doc.includes("Pyodide"), pythonState.doc.slice(0, 80));
    check("language switch: active filename becomes main.py", await page.getByRole("tab", { name: "main.py", exact: true }).isVisible());
    await selectLanguage(page, "javascript");
    const jsState = await editorSnapshot(page);
    check("language switch: starter changes back to JavaScript", jsState.doc.includes("JavaScript runs in an isolated frame"), jsState.doc.slice(0, 80));

    // Files: new, switch, delete.
    const beforeFiles = await page.locator('[aria-label="Open files"] [role="tab"]').count();
    await page.getByRole("button", { name: "New file", exact: true }).click();
    await page.waitForTimeout(150);
    check("files: New file adds a tab", (await page.locator('[aria-label="Open files"] [role="tab"]').count()) === beforeFiles + 1);
    const activeName = await page.locator('[aria-label="Open files"] [role="tab"][aria-selected="true"]').innerText();
    await page.getByRole("button", { name: `Delete ${activeName}`, exact: true }).last().click();
    await page.waitForTimeout(150);
    check("files: Delete removes the active file and keeps one selected", (await page.locator('[aria-label="Open files"] [role="tab"]').count()) === beforeFiles);

    // JavaScript custom input and valid run.
    await selectLanguage(page, "javascript");
    await setCode(page, 'console.log("INPUT=" + INPUT);');
    await page.locator('textarea[aria-label="Custom input"]').fill("Zora");
    await runAndWait(page);
    check("javascript: custom INPUT reaches the run", (await outputText(page)).includes("INPUT=Zora"));

    // Syntax error, recovery.
    await setCode(page, "function (");
    await runAndWait(page);
    const syntaxOutput = await outputText(page);
    const syntaxProblems = await problemsText(page);
    check("javascript: syntax error appears in Output", /SyntaxError/i.test(syntaxOutput), syntaxOutput.slice(0, 240));
    check("javascript: syntax error appears in Problems", /SyntaxError/i.test(syntaxProblems), syntaxProblems.slice(0, 240));
    check("javascript: Run is enabled again after a syntax error", !(await page.getByRole("button", { name: "Run", exact: true }).isDisabled()));

    // Runtime error, recovery.
    await setCode(page, 'console.log("before"); missingName();');
    await runAndWait(page);
    const runtimeOutput = await outputText(page);
    check("javascript: runtime error keeps logs and shows the error", runtimeOutput.includes("before") && runtimeOutput.includes("is not defined"), runtimeOutput.slice(0, 240));
    await setCode(page, 'console.log("after-error-ok");');
    await runAndWait(page);
    check("javascript: retry succeeds after a runtime error", (await outputText(page)).includes("after-error-ok"));

    // Timeout, recovery.
    await setCode(page, "while (true) {}");
    await runAndWait(page);
    const timeoutOutput = await outputText(page);
    check("javascript: endless loop times out with a clear error", timeoutOutput.includes("did not finish in 2.5 seconds"), timeoutOutput.slice(0, 240));
    await setCode(page, 'console.log("after-timeout-ok");');
    await runAndWait(page);
    check("javascript: retry succeeds after a timeout", (await outputText(page)).includes("after-timeout-ok"));

    // Stop control, recovery.
    await setCode(page, "while (true) {}");
    await page.getByRole("button", { name: "Run", exact: true }).click();
    await page.waitForTimeout(250);
    const stopButton = page.getByRole("button", { name: "Stop", exact: true });
    const stopEnabled = !(await stopButton.isDisabled());
    if (stopEnabled) await stopButton.click();
    await page.waitForTimeout(250);
    const stopOutput = await outputText(page);
    check("javascript: Stop cancels a running program", stopEnabled && stopOutput.includes("Run cancelled"), stopOutput.slice(0, 200));
    check("javascript: Run is enabled after Stop", !(await page.getByRole("button", { name: "Run", exact: true }).isDisabled()));
    await setCode(page, 'console.log("after-stop-ok");');
    await runAndWait(page);
    check("javascript: retry succeeds after Stop", (await outputText(page)).includes("after-stop-ok"));

    // Python custom stdin and runtime errors.
    await newFileWithLanguage(page, "python");
    await page.locator('textarea[aria-label="Custom input"]').fill("Pyar\nSecond");
    await setCode(page, 'import sys\nprint("PYIN=" + sys.stdin.readline().strip())\nprint("IN2=" + input())');
    await runAndWait(page, 120000);
    const pyInputOutput = await outputText(page);
    check("python: custom stdin reaches the program", pyInputOutput.includes("PYIN=Pyar") && pyInputOutput.includes("IN2=Second"), pyInputOutput.slice(0, 240));
    await setCode(page, 'print("py-before")\nraise ValueError("py-boom")');
    await runAndWait(page, 120000);
    const pyErrorOutput = await outputText(page);
    const pyErrorProblems = await problemsText(page);
    check("python: runtime error appears in Output", pyErrorOutput.includes("py-before") && pyErrorOutput.includes("ValueError: py-boom"), pyErrorOutput.slice(0, 240));
    check("python: runtime error appears in Problems", pyErrorProblems.includes("ValueError: py-boom"), pyErrorProblems.slice(0, 240));
    await setCode(page, 'print("py-retry-ok")');
    await runAndWait(page, 120000);
    check("python: retry succeeds after a runtime error", (await outputText(page)).includes("py-retry-ok"));

    // SQL seeded tasks table and SQL error.
    await newFileWithLanguage(page, "sql");
    await setCode(page, "SELECT * FROM tasks;");
    await runAndWait(page);
    const sqlTasks = await outputText(page);
    check("sql: documented tasks table exists", sqlTasks.includes("Explore arrays") && sqlTasks.includes("3 row(s)"), sqlTasks.slice(0, 300));
    await setCode(page, "SELECT * FROM missing_table;");
    await runAndWait(page);
    const sqlErrorOutput = await outputText(page);
    const sqlErrorProblems = await problemsText(page);
    check("sql: query error appears in Output and Problems", sqlErrorOutput.includes("no such table") && sqlErrorProblems.includes("no such table"), sqlErrorOutput.slice(0, 200));

    // Compiled compile error is shown once and clears problems on retry.
    await newFileWithLanguage(page, "cpp");
    await setCode(page, "int main(){ this is not c++; }");
    await runAndWait(page);
    const compileOutput = await outputText(page);
    const compileProblems = await problemsText(page);
    const occurrences = compileOutput.split("error:").length - 1;
    check("compiled: syntax error is shown clearly once", /error:/i.test(compileOutput) && occurrences <= 2 && compileProblems.includes("error:"), compileOutput.slice(0, 260));
    await setCode(page, '#include <iostream>\nint main(){ std::cout << "C++ retry ok" << std::endl; }');
    await runAndWait(page);
    check("compiled: retry succeeds after a compile error", (await outputText(page)).includes("C++ retry ok"));

    // Tests panel.
    await newFileWithLanguage(page, "javascript");
    await setCode(page, "function solve(a, b) { return a + b; }");
    await page.getByRole("button", { name: "Test", exact: true }).click();
    await page.waitForTimeout(800);
    const testsPass = await testsText(page);
    check("tests: passing solve() case shows pass", testsPass.includes("pass"), testsPass.slice(0, 200));
    await page.getByRole("button", { name: /Add case/ }).click();
    check("tests: Add case adds a row", (await page.locator('input[aria-label*="arguments"]').count()) === 2);
    await page.getByRole("button", { name: "Remove test", exact: true }).last().click();
    check("tests: Remove removes a row", (await page.locator('input[aria-label*="arguments"]').count()) === 1);
    await page.locator('input[aria-label="Test 1 expected value"]').fill("8");
    await page.getByRole("button", { name: "Test", exact: true }).click();
    await page.waitForTimeout(800);
    const testsFail = await testsText(page);
    check("tests: failing case shows fail and actual value", testsFail.includes("fail") && testsFail.includes("7"), testsFail.slice(0, 240));
    await page.locator('input[aria-label="Test 1 arguments"]').fill("not json");
    await page.getByRole("button", { name: "Test", exact: true }).click();
    await page.waitForTimeout(800);
    const testsError = await testsText(page);
    check("tests: invalid arguments show an error state", testsError.includes("error:"), testsError.slice(0, 240));

    // Tidy, copy, download.
    await setCode(page, "  function tidyTest() {\n        return 42;   \n  }");
    await page.getByRole("button", { name: "Tidy", exact: true }).click();
    await page.waitForTimeout(200);
    const tidyState = await editorSnapshot(page);
    check("tidy: indentation and trailing spaces are normalized", tidyState.doc === "function tidyTest() {\n  return 42;\n}\n", tidyState.doc.slice(0, 120));
    check("tidy: toast explains the formatter limit", (await toastText(page)).includes("Spacing"));

    await page.getByRole("button", { name: "Copy code", exact: true }).click();
    await page.waitForTimeout(250);
    const copied = (await page.evaluate(() => navigator.clipboard.readText())).replace(/\r\n/g, "\n");
    check("copy: current code reaches the clipboard", copied === tidyState.doc, copied.slice(0, 80));

    const downloadPromise = page.waitForEvent("download", { timeout: 8000 });
    await page.getByRole("button", { name: "Download file", exact: true }).click();
    const download = await downloadPromise;
    check("download: current file downloads with its name", download.suggestedFilename() === "main.js", download.suggestedFilename());

    // Snapshot, history compare, restore, clear.
    await setCode(page, 'console.log("snapshot-one");');
    await page.getByRole("button", { name: "Snapshot", exact: true }).click();
    await page.waitForTimeout(150);
    check("snapshot: saving a snapshot shows a toast", (await toastText(page)).includes("Snapshot saved"));
    await setCode(page, 'console.log("snapshot-two");');
    await page.getByRole("button", { name: "History", exact: true }).click();
    await page.getByRole("dialog", { name: "Code history" }).waitFor();
    const historyText = await page.getByRole("dialog", { name: "Code history" }).innerText();
    check("history: snapshot is listed in history", historyText.includes("Manual save"), historyText.slice(0, 200));
    await page.getByRole("dialog", { name: "Code history" }).getByRole("button", { name: "Compare", exact: true }).click();
    const diffDialog = page.getByRole("dialog", { name: "Compare with snapshot" });
    await diffDialog.waitFor();
    const diffText = await diffDialog.innerText();
    check("history: Compare shows both changed lines", diffText.includes("snapshot-one") && diffText.includes("snapshot-two"), diffText.slice(0, 260));
    await diffDialog.getByRole("button", { name: "Close dialog", exact: true }).click();
    await diffDialog.waitFor({ state: "hidden" });
    await page.getByRole("button", { name: "History", exact: true }).click();
    await page.getByRole("dialog", { name: "Code history" }).getByRole("button", { name: "Restore", exact: true }).first().click();
    await page.waitForTimeout(200);
    check("history: Restore brings back the snapshot code", (await editorSnapshot(page)).doc.includes("snapshot-one"));
    await page.getByRole("button", { name: "History", exact: true }).click();
    await page.getByRole("button", { name: "Clear history", exact: true }).click();
    await page.waitForTimeout(200);
    check(
      "history: Clear history empties the list",
      (await page.getByRole("dialog", { name: "Code history" }).innerText()).includes("No snapshots yet"),
    );
    await page.getByRole("dialog", { name: "Code history" }).getByRole("button", { name: "Close dialog", exact: true }).click();

    // Keyboard save shortcut.
    await focusEditor(page);
    await page.keyboard.press("Control+s");
    await page.waitForTimeout(200);
    check("save: Ctrl+S creates a snapshot", (await toastText(page)).includes("Snapshot saved"));

    // Visualiser and mentor side panel.
    const traceCounter = () =>
      page.evaluate(() => {
        const element = [...document.querySelectorAll("span")].find((item) => /^\d+\/\d+$/.test(item.textContent?.trim() ?? "") && item.getBoundingClientRect().height > 0);
        return element?.textContent?.trim() ?? "";
      });
    const initialCounter = await traceCounter();
    await page.getByRole("button", { name: "Next step", exact: true }).click();
    await page.waitForTimeout(120);
    const nextCounter = await traceCounter();
    check("visualise: Next step advances the trace", Boolean(initialCounter) && nextCounter !== initialCounter, `${initialCounter} -> ${nextCounter}`);
    await page.getByRole("button", { name: "Previous step", exact: true }).click();
    await page.waitForTimeout(120);
    check("visualise: Previous step moves the trace back", (await traceCounter()) === initialCounter, await traceCounter());
    await page.getByRole("button", { name: "Restart", exact: true }).click();
    await page.waitForTimeout(120);
    check("visualise: Restart resets the trace", (await traceCounter()) === initialCounter, await traceCounter());
    await page.getByRole("button", { name: "Play", exact: true }).click();
    const pauseVisible = await page.getByRole("button", { name: "Pause", exact: true }).isVisible();
    await page.getByRole("button", { name: "Pause", exact: true }).click();
    check("visualise: Play and Pause toggle", pauseVisible && (await page.getByRole("button", { name: "Play", exact: true }).isVisible()));
    const speedSlider = page.locator('input[aria-label="Execution speed"]');
    await speedSlider.fill("300");
    check("visualise: Execution speed is adjustable", (await speedSlider.inputValue()) === "300", await speedSlider.inputValue());
    await page.getByText("Code with current line", { exact: true }).click();
    check("visualise: Code with current line opens the trace code", (await page.locator("details[open] ol li").count()) > 3);
    await page.getByRole("button", { name: "Compare", exact: true }).click();
    check("visualise: Compare shows the comparison panel", await page.getByText("Compare with Insertion sort").isVisible());
    await page.getByRole("button", { name: /Break at line/ }).click();
    check("visualise: Breakpoint toggle updates the label", await page.getByRole("button", { name: "Remove breakpoint", exact: true }).isVisible());
    await page.locator("#algo-select").selectOption("binary-search");
    await page.waitForTimeout(150);
    check("visualise: Algorithm switch updates the trace", (await traceCounter()).startsWith("1/"), await traceCounter());

    const mentorBefore = (await page.locator('[data-testid="studio-shell"]').innerText()).length;
    await page.getByRole("button", { name: /Explain this concept/i }).first().click();
    await page.waitForTimeout(350);
    const mentorText = await page.locator('[data-testid="studio-shell"]').innerText();
    check("mentor: local guidance responds to a prompt", mentorText.length > mentorBefore && mentorText.includes("Turn on the mentor permission in settings for live help."), { before: mentorBefore, after: mentorText.length });

    // Unavailable remote service: clear error, then successful retry once the service returns.
    await newFileWithLanguage(page, "cpp");
    let failOnce = true;
    await page.route("**/api/execute", async (route) => {
      if (route.request().method() === "POST" && failOnce) {
        failOnce = false;
        await route.fulfill({
          status: 503,
          contentType: "application/json",
          body: JSON.stringify({
            error: "not_configured",
            message: "The C++ runner needs an isolated code service. It is not configured. Your draft is kept.",
          }),
        });
      } else {
        await route.continue();
      }
    });
    await runAndWait(page);
    const unavailableOutput = await outputText(page);
    const unavailableProblems = await problemsText(page);
    check("unavailable runner: clear error appears in Output", unavailableOutput.includes("isolated code service") && unavailableOutput.includes("draft is kept"), unavailableOutput.slice(0, 240));
    check("unavailable runner: error appears in Problems", unavailableProblems.includes("isolated code service"), unavailableProblems.slice(0, 200));
    check("unavailable runner: Run is enabled for retry", !(await page.getByRole("button", { name: "Run", exact: true }).isDisabled()));
    await page.unroute("**/api/execute");
    await runAndWait(page);
    check("unavailable runner: retry succeeds when the service is available", (await outputText(page)).includes("Total XP: 225"));

    await page.locator('[aria-label="Output panels"]').getByRole("tab", { name: "Terminal", exact: true }).click();
    const terminalText = await panelBodyText(page);
    check("terminal: run log records runs, service failures, and successful retries", terminalText.includes("Run main.cpp") && terminalText.includes("Service unavailable") && terminalText.includes("Finished, exit code 0"), terminalText.slice(0, 300));
  } finally {
    await context.close();
  }
}

async function runFullscreenChecks(browser: Browser) {
  console.log("\n--- Fullscreen (desktop clean) ---");
  const { context, page } = await signIn(browser, CLEAN, { width: 1280, height: 900 });
  try {
    const longLine = "// " + "LONG-LINE-0123456789 ".repeat(70);
    const code = [
      "// studio fullscreen preservation",
      "console.log('FS-RESULT:' + INPUT);",
      ...Array.from({ length: 54 }, (_, index) => `// filler line ${index + 1}`),
      longLine,
    ].join("\n");
    await setCode(page, code);
    await page.locator('textarea[aria-label="Custom input"]').fill("FS-INPUT");
    await runAndWait(page);
    check("fullscreen setup: latest result is visible before fullscreen", (await outputText(page)).includes("FS-RESULT:FS-INPUT"));

    await focusEditor(page);
    await page.keyboard.press("Control+Home");
    for (let i = 0; i < 5; i += 1) await page.keyboard.press("ArrowDown");
    await page.keyboard.press("End");
    await setEditorScroll(page, 180, 140);
    await page.waitForTimeout(150);

    const toggle = page.locator('[data-testid="studio-fullscreen-toggle"]');
    const buttonBox = await toggle.boundingBox();
    const scrollTarget = await page.evaluate(
      (top) => Math.max(0, Math.min(180, Math.round(top))),
      (buttonBox?.y ?? 0) + (await page.evaluate(() => window.scrollY)) - 80,
    );
    await page.evaluate((top) => window.scrollTo(0, top), scrollTarget);
    await page.waitForTimeout(150);
    const pageScrollBefore = await page.evaluate(() => window.scrollY);
    const before = await editorSnapshot(page);
    const inputBefore = await page.locator('textarea[aria-label="Custom input"]').inputValue();
    check("fullscreen setup: editor has horizontal and vertical overflow", before.scrollWidth > before.clientWidth && before.scrollHeight > before.clientHeight, `${before.scrollWidth}>${before.clientWidth}, ${before.scrollHeight}>${before.clientHeight}`);
    check("fullscreen setup: page is scrolled before entering", pageScrollBefore > 0, pageScrollBefore);

    await toggle.click();
    await page.waitForTimeout(450);
    const fs = await layoutSnapshot(page);
    check("fullscreen: overlay covers the desktop viewport", Boolean(fs.shell && Math.abs(fs.shell.left) <= 1 && Math.abs(fs.shell.top) <= 1 && fs.shell.width >= fs.viewport.width - 1 && fs.shell.height >= fs.viewport.height - 1), fs.shell);
    check("fullscreen: page scroll is locked", fs.htmlOverflow === "hidden" && fs.bodyOverflow === "hidden" && fs.bodyFullscreen && fs.htmlClass && fs.bodyClass, `${fs.htmlOverflow}/${fs.bodyOverflow}`);
    check("fullscreen: app sidebar, header, launcher and footer are hidden", fs.sidebarHidden && fs.topbarHidden && fs.launcherHidden && fs.footerHidden, { sidebar: fs.sidebarHidden, topbar: fs.topbarHidden, launcher: fs.launcherHidden, footer: fs.footerHidden });
    check("fullscreen: toolbar and editor are inside the viewport", Boolean(fs.shell && fs.toolbar && fs.editor && fs.toolbar.top >= fs.shell.top - 1 && fs.toolbar.bottom <= fs.shell.bottom + 1 && fs.editor.top >= fs.toolbar.bottom - 1 && fs.editor.bottom <= fs.shell.bottom + 1 && fs.editor.height > 200 && fs.editor.width > 200), { toolbar: fs.toolbar, editor: fs.editor });
    check("fullscreen: no horizontal page overflow", fs.docScrollWidth <= fs.viewport.width + 1 && fs.bodyScrollWidth <= fs.viewport.width + 1, { doc: fs.docScrollWidth, body: fs.bodyScrollWidth, viewport: fs.viewport.width });
    const during = await editorSnapshot(page);
    check("fullscreen: draft is preserved", during.doc === before.doc);
    check("fullscreen: cursor is preserved", during.head === before.head && during.anchor === before.anchor, { before: before.head, during: during.head });
    check("fullscreen: editor scroll is preserved", Math.abs(during.scrollTop - before.scrollTop) <= 2 && Math.abs(during.scrollLeft - before.scrollLeft) <= 2, { before: [before.scrollTop, before.scrollLeft], during: [during.scrollTop, during.scrollLeft] });
    check("fullscreen: custom input is preserved", (await page.locator('textarea[aria-label="Custom input"]').inputValue()) === inputBefore);
    check("fullscreen: latest result is preserved", (await outputText(page)).includes("FS-RESULT:FS-INPUT"));
    const exitButton = page.getByRole("button", { name: "Exit Fullscreen", exact: true });
    const exitBox = await exitButton.boundingBox();
    check("fullscreen: Exit Fullscreen control is visible", Boolean(exitBox && exitBox.width > 0 && exitBox.x >= 0 && exitBox.x + exitBox.width <= fs.viewport.width + 1), exitBox);

    await exitButton.click();
    await page.waitForFunction(() => document.body.dataset.studioFullscreen !== "true", null, { timeout: 5000 });
    await page.waitForTimeout(350);
    const after = await layoutSnapshot(page);
    const afterEditor = await editorSnapshot(page);
    check("fullscreen: Exit Fullscreen restores the normal layout", !after.bodyFullscreen && !after.htmlClass && !after.bodyClass && Boolean(after.shell && after.shell.width < fs.viewport.width) && after.htmlOverflow !== "hidden" && after.bodyOverflow !== "hidden", { shell: after.shell, body: after.bodyFullscreen, overflow: [after.htmlOverflow, after.bodyOverflow] });
    check("fullscreen: app sidebar and header return after exit", !after.sidebarHidden && !after.topbarHidden);
    check("fullscreen: focus returns to the fullscreen button", after.activeTestId === "studio-fullscreen-toggle", after.activeTestId);
    check("fullscreen: page scroll position returns", Math.abs(after.scrollY - pageScrollBefore) <= 2, { before: pageScrollBefore, after: after.scrollY });
    check("fullscreen: draft survives exit", afterEditor.doc === before.doc);
    check("fullscreen: cursor survives exit", afterEditor.head === before.head && afterEditor.anchor === before.anchor, { before: before.head, after: afterEditor.head });
    check("fullscreen: editor scroll survives exit", Math.abs(afterEditor.scrollTop - before.scrollTop) <= 2 && Math.abs(afterEditor.scrollLeft - before.scrollLeft) <= 2, { before: [before.scrollTop, before.scrollLeft], after: [afterEditor.scrollTop, afterEditor.scrollLeft] });
    check("fullscreen: custom input survives exit", (await page.locator('textarea[aria-label="Custom input"]').inputValue()) === "FS-INPUT");
    check("fullscreen: latest result survives exit", (await outputText(page)).includes("FS-RESULT:FS-INPUT"));

    // Escape exit and repeated toggle.
    await toggle.click();
    await page.waitForFunction(() => document.body.dataset.studioFullscreen === "true", null, { timeout: 5000 });
    await page.waitForTimeout(300);
    await page.keyboard.press("Escape");
    await page.waitForFunction(() => document.body.dataset.studioFullscreen !== "true", null, { timeout: 5000 });
    await page.waitForTimeout(300);
    const escapeState = await layoutSnapshot(page);
    const escapeEditor = await editorSnapshot(page);
    check("fullscreen: Escape exits fullscreen", !escapeState.bodyFullscreen && escapeState.activeTestId === "studio-fullscreen-toggle", { body: escapeState.bodyFullscreen, active: escapeState.activeTestId });
    check("fullscreen: Escape keeps draft, cursor and output", escapeEditor.doc === before.doc && escapeEditor.head === before.head && ` ${await outputText(page)} `.includes("FS-RESULT:FS-INPUT"));

    // Fullscreen with HTML preview.
    await newFileWithLanguage(page, "html");
    await setCode(page, "<!doctype html><h1 id=\"fs-preview\">Fullscreen preview</h1>");
    await runAndWait(page);
    await page.waitForTimeout(500);
    await toggle.click();
    await page.waitForFunction(() => document.body.dataset.studioFullscreen === "true", null, { timeout: 5000 });
    await page.waitForTimeout(400);
    const previewBox = await page.locator('iframe[title="Preview"]').boundingBox();
    const fsPreview = await layoutSnapshot(page);
    check("fullscreen: HTML preview stays inside the viewport", Boolean(previewBox && fsPreview.shell && previewBox.y >= (fsPreview.toolbar?.bottom ?? 0) && previewBox.x >= fsPreview.shell.left - 1 && previewBox.x + previewBox.width <= fsPreview.viewport.width + 1 && previewBox.y + previewBox.height <= fsPreview.viewport.height + 1), { previewBox, viewport: fsPreview.viewport });
    const fsPreviewText = await page.frameLocator('iframe[title="Preview"]').locator("#fs-preview").innerText();
    check("fullscreen: HTML preview still renders in fullscreen", fsPreviewText === "Fullscreen preview");
    await page.getByRole("button", { name: "Exit Fullscreen", exact: true }).click();
    await page.waitForFunction(() => document.body.dataset.studioFullscreen !== "true", null, { timeout: 5000 });
  } finally {
    await context.close();
  }

  console.log("\n--- Fullscreen account warning row (desktop) ---");
  const warned = await signIn(browser, WARNED, { width: 1280, height: 900 });
  try {
    const page = warned.page;
    const normalNotice = page.locator(".moderation-notice");
    await normalNotice.waitFor({ state: "visible", timeout: 15000 });
    check("warning: normal account warning is visible before fullscreen", (await normalNotice.innerText()).includes("Account warning"));
    await page.locator('[data-testid="studio-fullscreen-toggle"]').click();
    await page.waitForFunction(() => document.body.dataset.studioFullscreen === "true", null, { timeout: 5000 });
    const alert = page.locator('[data-testid="studio-shell"] [role="alert"]');
    await alert.waitFor({ state: "visible", timeout: 10000 });
    await page.waitForTimeout(300);
    const warnFs = await layoutSnapshot(page);
    const alertText = await alert.innerText();
    check("warning: warning row appears inside fullscreen", alertText.includes("Account warning") && alertText.includes("Studio fullscreen editor check."), alertText.slice(0, 160));
    check("warning: warning row sits between toolbar and editor", Boolean(warnFs.warning && warnFs.toolbar && warnFs.editor && warnFs.warning.top >= warnFs.toolbar.bottom - 1 && warnFs.editor.top >= warnFs.warning.bottom - 1), { toolbar: warnFs.toolbar?.bottom, warning: warnFs.warning, editor: warnFs.editor?.top });
    check("warning: normal banner is hidden behind fullscreen", warnFs.noticeHidden);
    check("warning: fullscreen warning link is accessible", await alert.getByRole("link", { name: "View warning history", exact: true }).isVisible());
    await page.keyboard.press("Escape");
    await page.waitForFunction(() => document.body.dataset.studioFullscreen !== "true", null, { timeout: 5000 });
    await page.waitForTimeout(350);
    check("warning: normal warning banner returns after exit", await normalNotice.isVisible());
  } finally {
    await warned.context.close();
  }
}

async function runMobileChecks(browser: Browser) {
  console.log("\n--- Mobile (390x844) ---");
  const { context, page } = await signIn(browser, CLEAN, { width: 390, height: 844 }, true);
  try {
    const workspaceTabs = page.getByRole("tablist", { name: "Workspace panels" });
    check("mobile: workspace tabs are visible", await workspaceTabs.isVisible());
    const tabNames = await workspaceTabs.getByRole("tab").allInnerTexts();
    check("mobile: Files, Code, Output, AI and Visualize tabs exist", ["files", "code", "output", "ai", "visualize"].every((name) => tabNames.map((item) => item.trim().toLowerCase()).includes(name)), tabNames);

    await workspaceTabs.getByRole("tab", { name: "files", exact: true }).click();
    const mobileInput = page.locator('textarea[aria-label="Custom input"]');
    check("mobile: Files tab exposes custom input", await mobileInput.isVisible());
    await mobileInput.fill("MOBILE-INPUT");
    await workspaceTabs.getByRole("tab", { name: "code", exact: true }).click();
    await setCode(page, 'console.log("MOBILE=" + INPUT);');
    await runAndWait(page);
    const activeAfterRun = await workspaceTabs.locator('[role="tab"][aria-selected="true"]').innerText();
    check("mobile: Run switches to the Output tab", activeAfterRun.trim().toLowerCase() === "output", activeAfterRun);
    const mobileOutput = await outputText(page);
    const outputPanelBox = await page.evaluate(() => {
      const tablist = document.querySelector('[aria-label="Output panels"]');
      const body = tablist?.nextElementSibling as HTMLElement | null;
      return body ? { height: body.getBoundingClientRect().height, width: body.getBoundingClientRect().width } : null;
    });
    check("mobile: output is visible and contains the result", Boolean(outputPanelBox && outputPanelBox.height > 40 && mobileOutput.includes("MOBILE=MOBILE-INPUT")), { outputPanelBox, mobileOutput: mobileOutput.slice(0, 160) });
    check("mobile: page has no horizontal overflow", (await page.evaluate(() => document.body.scrollWidth)) <= 390 + 1);

    const toggle = page.locator('[data-testid="studio-fullscreen-toggle"]');
    await toggle.click();
    await page.waitForFunction(() => document.body.dataset.studioFullscreen === "true", null, { timeout: 5000 });
    await page.waitForTimeout(450);
    const fsMobile = await layoutSnapshot(page);
    const codeActive = (await workspaceTabs.locator('[role="tab"][aria-selected="true"]').innerText()).trim().toLowerCase();
    check("mobile fullscreen: shell covers the viewport", Boolean(fsMobile.shell && Math.abs(fsMobile.shell.left) <= 1 && Math.abs(fsMobile.shell.top) <= 1 && fsMobile.shell.width >= 389 && fsMobile.shell.height >= 843), fsMobile.shell);
    check("mobile fullscreen: editor tab is active and fills available height", codeActive === "code" && Boolean(fsMobile.editor && fsMobile.editor.width > 300 && fsMobile.editor.height > 250 && fsMobile.editor.bottom <= fsMobile.viewport.height + 1), { codeActive, editor: fsMobile.editor });
    check("mobile fullscreen: app chrome is hidden", fsMobile.sidebarHidden && fsMobile.topbarHidden && fsMobile.launcherHidden);
    check("mobile fullscreen: no horizontal page overflow", fsMobile.docScrollWidth <= 390 + 1 && fsMobile.bodyScrollWidth <= 390 + 1, { doc: fsMobile.docScrollWidth, body: fsMobile.bodyScrollWidth });
    const mobileDuring = await editorSnapshot(page);
    check("mobile fullscreen: draft is unchanged", mobileDuring.doc.includes("MOBILE="));

    await workspaceTabs.getByRole("tab", { name: "output", exact: true }).click();
    check("mobile fullscreen: latest result stays available in Output tab", (await outputText(page)).includes("MOBILE=MOBILE-INPUT"));
    await workspaceTabs.getByRole("tab", { name: "files", exact: true }).click();
    check("mobile fullscreen: custom input stays available in Files tab", (await mobileInput.inputValue()) === "MOBILE-INPUT");
    await workspaceTabs.getByRole("tab", { name: "code", exact: true }).click();
    check("mobile fullscreen: draft stays available in Code tab", (await editorSnapshot(page)).doc.includes("MOBILE="));

    await page.getByRole("button", { name: "Exit Fullscreen", exact: true }).click();
    await page.waitForFunction(() => document.body.dataset.studioFullscreen !== "true", null, { timeout: 5000 });
    await page.waitForTimeout(350);
    check("mobile fullscreen: Exit Fullscreen restores the normal layout", !(await page.evaluate(() => document.body.dataset.studioFullscreen === "true")));
    check("mobile fullscreen: draft and input survive exit", (await editorSnapshot(page)).doc.includes("MOBILE=") && (await mobileInput.inputValue()) === "MOBILE-INPUT");
    await workspaceTabs.getByRole("tab", { name: "output", exact: true }).click();
    check("mobile fullscreen: latest result survives exit", (await outputText(page)).includes("MOBILE=MOBILE-INPUT"));

    // Escape exit on mobile too.
    await toggle.click();
    await page.waitForFunction(() => document.body.dataset.studioFullscreen === "true", null, { timeout: 5000 });
    await page.waitForTimeout(250);
    await page.keyboard.press("Escape");
    await page.waitForFunction(() => document.body.dataset.studioFullscreen !== "true", null, { timeout: 5000 });
    check("mobile fullscreen: Escape exits fullscreen", !(await page.evaluate(() => document.body.dataset.studioFullscreen === "true")));

    await workspaceTabs.getByRole("tab", { name: "AI", exact: true }).click();
    check("mobile: AI tab shows the mentor panel", await page.locator('[data-testid="studio-shell"]').getByText("Professor Zora", { exact: true }).isVisible());
    await workspaceTabs.getByRole("tab", { name: "visualize", exact: true }).click();
    check("mobile: Visualize tab shows the visualiser", await page.locator("#algo-select").isVisible());

    // HTML preview on mobile.
    await workspaceTabs.getByRole("tab", { name: "code", exact: true }).click();
    await selectLanguage(page, "html");
    await setCode(page, "<!doctype html><h1>Mobile preview</h1>");
    await runAndWait(page);
    await page.waitForTimeout(500);
    const mobileFrame = page.frameLocator('iframe[title="Preview"]');
    const mobilePreviewVisible = await page.locator('iframe[title="Preview"]').isVisible();
    const mobilePreviewText = await mobileFrame.locator("h1").innerText();
    const mobilePreviewWidth = await page.locator('iframe[title="Preview"]').evaluate((element) => element.getBoundingClientRect().width);
    check("mobile: HTML preview renders without horizontal overflow", mobilePreviewVisible && mobilePreviewText === "Mobile preview" && mobilePreviewWidth <= 390, { mobilePreviewVisible, mobilePreviewText, mobilePreviewWidth });
    check("mobile: page still has no horizontal overflow after preview", (await page.evaluate(() => document.body.scrollWidth)) <= 390 + 1);
  } finally {
    await context.close();
  }
}

async function main() {
  const browser = await chromium.launch({ headless: true });
  try {
    if (!process.env.STUDIO_SKIP_LANGUAGES) await runLanguageChecks(browser);
    await runInteractionChecks(browser);
    await runFullscreenChecks(browser);
    await runMobileChecks(browser);
  } finally {
    await browser.close();
  }
  console.log(`\n${passed}/${passed + failures.length} Studio checks passed.`);
  for (const item of failures) console.error(`FAIL ${item}`);
  if (failures.length > 0) process.exit(1);
}

main().catch((error) => {
  console.error("verify-studio crashed:", error);
  process.exit(1);
});
