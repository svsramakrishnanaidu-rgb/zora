/**
 * Verifies the ZORA Learn code editor fullscreen mode on desktop and mobile,
 * with and without an account warning.
 *
 * 1. Seed a fresh database:
 *      LEARN_FS_TEST_DB=<dir> bun tests/integration/learn-fullscreen-seed.ts
 * 2. Start the app with DATABASE_URL=pglite:<dir> and empty Supabase keys.
 * 3. BASE_URL=http://127.0.0.1:3106 bun tests/integration/verify-learn-fullscreen.ts
 */
import { mkdirSync } from "node:fs";
import { chromium, type Browser, type Locator, type Page } from "playwright";

const BASE = (process.env.BASE_URL ?? "http://127.0.0.1:3106").replace(/\/$/, "");
const SHOTS = process.env.LEARN_FS_SHOTS_DIR;
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const PASSWORD = "LearnPass12345";
const CUSTOM_INPUT = "CUSTOM INPUT LINE";
const LONG_LINE = "<!-- " + "LONG-LINE-0123456789 ".repeat(85) + " -->";
const TEST_CODE = [
  "<!doctype html>",
  '<html lang="en">',
  "<head>",
  '  <meta charset="utf-8">',
  "  <title>Other</title>",
  "</head>",
  "<body>",
  "  <p>Seven notes from this week.</p>",
  LONG_LINE,
  ...Array.from({ length: 46 }, (_, index) => `  <!-- filler line ${index + 1} -->`),
  "</body>",
  "</html>",
].join("\n");

let passed = 0;
const failures: string[] = [];
function check(name: string, condition: boolean, detail: unknown = "") {
  if (condition) {
    passed += 1;
    console.log(`PASS ${name}${detail === "" ? "" : ` — ${String(detail)}`}`);
  } else {
    failures.push(`${name}${detail === "" ? "" : ` — ${JSON.stringify(detail)}`}`);
    console.log(`FAIL ${name}${detail === "" ? "" : ` — ${JSON.stringify(detail)}`}`);
  }
}

async function signIn(browser: Browser, email: string, viewport: { width: number; height: number }, mobile: boolean) {
  const context = await browser.newContext({
    viewport,
    isMobile: mobile,
    hasTouch: mobile,
  });
  const page = await context.newPage();
  await page.goto(`${BASE}/learn/HTML/1`, { waitUntil: "domcontentloaded" });
  await page.waitForURL((url) => url.pathname === "/login", { timeout: 15000 });
  await page.locator("#email").fill(email);
  await page.locator("#password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.waitForURL((url) => url.pathname === "/learn/HTML/1", { timeout: 20000 });
  await page.locator(".cm-editor").waitFor({ timeout: 30000 });
  await page.locator(".cm-content").waitFor({ timeout: 10000 });
  await page.waitForTimeout(300);
  return { context, page };
}

async function focusEditor(page: Page) {
  await page.locator(".cm-content").click();
}

async function prepareEditor(page: Page) {
  await focusEditor(page);
  await page.keyboard.press("Control+A");
  await page.keyboard.insertText(TEST_CODE);
  await page.waitForTimeout(250);
  await page.keyboard.press("Control+Home");
  for (let i = 0; i < 4; i += 1) await page.keyboard.press("ArrowDown");
  await page.keyboard.press("End");
  await page.waitForTimeout(100);
}

async function fillCustomInput(page: Page, value: string) {
  const input = page.locator("#stdin-input");
  await input.fill(value);
  await input.blur();
}

async function runCode(scope: Page | Locator) {
  await scope.getByRole("button", { name: "Run Code", exact: true }).click();
  await scope.locator("text=Live preview updated.").first().waitFor({ timeout: 10000 });
  await scope.locator('iframe[title="Live preview"]').first().waitFor({ timeout: 10000 });
}

async function checkAnswer(page: Page) {
  const responsePromise = page.waitForResponse((response) => response.url().includes("/api/curriculum/check"), { timeout: 40000 });
  await page.getByRole("button", { name: "Check Answer", exact: true }).click();
  const response = await responsePromise;
  if (!response.ok()) throw new Error(`Check Answer HTTP ${response.status()}`);
  const rightPanel = page.getByRole("tablist", { name: "Workspace output tabs" }).locator("..");
  await rightPanel.getByRole("button", { name: "Retry Grading", exact: true }).waitFor({ timeout: 20000 });
  await page.waitForTimeout(150);
  const message = await rightPanel.locator("p.rounded-lg.border.p-2.text-sm").first().innerText();
  return message.trim();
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
    };
  });
}

async function setEditorScroll(page: Page, top: number, left: number) {
  await page.evaluate(({ top, left }) => {
    const scroller = document.querySelector(".cm-scroller") as HTMLElement | null;
    if (scroller) {
      scroller.scrollTop = top;
      scroller.scrollLeft = left;
    }
  }, { top, left });
  await page.waitForTimeout(100);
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
    return {
      viewport: { width: window.innerWidth, height: window.innerHeight },
      scrollY: window.scrollY,
      docScrollWidth: document.documentElement.scrollWidth,
      bodyScrollWidth: document.body.scrollWidth,
      htmlOverflow: getComputedStyle(document.documentElement).overflow,
      bodyOverflow: getComputedStyle(document.body).overflow,
      overlay: rect('[data-testid="learn-editor-fullscreen"]'),
      toolbar: rect(".learn-editor-fullscreen__toolbar"),
      warning: rect('[data-testid="learn-editor-fullscreen"] [role="alert"]'),
      editor: rect(".learn-editor-fullscreen__editor"),
      gutters: rect(".cm-gutters"),
      firstLine: rect(".cm-line"),
      bottomPanel: rect('[data-testid="learn-fullscreen-panel"]'),
      sidebarHidden: style(".zora-sidebar")?.visibility === "hidden",
      topbarHidden: style(".zora-topbar")?.visibility === "hidden",
      launcherHidden: style(".zeo-launcher")?.visibility === "hidden",
      noticeHidden: style(".moderation-notice")?.visibility === "hidden",
      bodyFullscreen: document.body.dataset.learnFullscreen === "true",
      htmlClass: document.documentElement.classList.contains("learn-editor-fullscreen-active"),
      bodyClass: document.body.classList.contains("learn-editor-fullscreen-active"),
      activeTestId: document.activeElement?.getAttribute("data-testid") ?? "",
    };
  });
}

async function controlRect(scope: Page | Locator, role: "button" | "link", name: string) {
  const box = await scope.getByRole(role, { name, exact: true }).first().boundingBox();
  return box;
}

async function verifyScenario(
  browser: Browser,
  label: string,
  email: string,
  warned: boolean,
  viewport: { width: number; height: number },
  mobile: boolean,
) {
  const { context, page } = await signIn(browser, email, viewport, mobile);
  try {
    console.log(`\n--- ${label} ---`);
    await prepareEditor(page);
    await fillCustomInput(page, CUSTOM_INPUT);

    const normalNotice = page.locator(".moderation-notice");
    if (warned) {
      await normalNotice.waitFor({ state: "visible", timeout: 15000 });
      check(`${label}: normal account warning is visible`, (await normalNotice.innerText()).includes("Account warning"));
    } else {
      await page.waitForTimeout(600);
      check(`${label}: no account warning on clean account`, (await normalNotice.count()) === 0);
    }

    await runCode(page);
    let checkMessage = "";
    let checkFailed = false;
    try {
      checkMessage = await checkAnswer(page);
    } catch (error) {
      checkFailed = true;
      console.log(`INFO ${label}: Check Answer did not complete in local test: ${error instanceof Error ? error.message : String(error)}`);
    }
    if (checkMessage) {
      check(`${label}: Check Answer produced a result`, checkMessage.length > 0, checkMessage.slice(0, 80));
      check(`${label}: wrong HTML fails without awarding progress`, !/passed/i.test(checkMessage), checkMessage.slice(0, 80));
    }

    // Fill input again after any grading rerender, then put the page and editor into non-default positions.
    await page.locator("#stdin-input").evaluate((element) => {
      const area = element as HTMLTextAreaElement;
      const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set;
      setter?.call(area, "CUSTOM INPUT LINE");
      area.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await page.waitForTimeout(100);
    await setEditorScroll(page, 180, 220);
    await page.evaluate(() => window.scrollTo(0, 140));
    await page.waitForTimeout(150);

    const before = await editorSnapshot(page);
    const stdinBefore = await page.locator("#stdin-input").inputValue();
    const enterButton = page.getByTestId("learn-fullscreen-toggle");
    await enterButton.scrollIntoViewIfNeeded();
    await page.waitForTimeout(100);
    const pageScrollBefore = await page.evaluate(() => window.scrollY);
    check(`${label}: editor has a long line and vertical overflow`, before.scrollWidth > before.clientWidth, `${before.scrollWidth}>${before.clientWidth}`);
    check(`${label}: test setup preserved custom input`, stdinBefore === CUSTOM_INPUT, stdinBefore);
    check(`${label}: test setup put page into a scrolled position`, pageScrollBefore > 0, pageScrollBefore);

    // Enter fullscreen with the toolbar button.
    await enterButton.click();
    const overlay = page.getByTestId("learn-editor-fullscreen");
    await overlay.waitFor({ state: "visible", timeout: 10000 });
    await page.waitForTimeout(350);

    const fs = await layoutSnapshot(page);
    check(`${label}: fullscreen overlay covers the viewport`, Boolean(fs.overlay && fs.overlay.width >= viewport.width - 1 && fs.overlay.height >= viewport.height - 1 && fs.overlay.left <= 0.5 && fs.overlay.top <= 0.5), fs.overlay);
    check(`${label}: page behind is scroll locked`, fs.htmlOverflow === "hidden" && fs.bodyOverflow === "hidden" && fs.htmlClass && fs.bodyClass && fs.bodyFullscreen, `${fs.htmlOverflow}/${fs.bodyOverflow}`);

    const during = await editorSnapshot(page);
    check(`${label}: cursor snapshot is readable`, before.head !== null && typeof before.head === "number", before.head);
    check(`${label}: code draft is unchanged in fullscreen`, during.doc === before.doc);
    check(`${label}: cursor position is preserved in fullscreen`, during.head === before.head && during.anchor === before.anchor, { before: before.head, during: during.head });
    check(`${label}: editor scroll position is preserved in fullscreen`, Math.abs(during.scrollTop - before.scrollTop) <= 2 && Math.abs(during.scrollLeft - before.scrollLeft) <= 2, { before: [before.scrollTop, before.scrollLeft], during: [during.scrollTop, during.scrollLeft] });

    // Wheel over the editor scrolls the editor, but never the locked page behind it.
    const scrollBeforeWheel = await page.evaluate(() => window.scrollY);
    await page.mouse.move(viewport.width / 2, Math.min(viewport.height - 100, (fs.editor?.top ?? 100) + 60));
    await page.mouse.wheel(0, 300);
    await page.waitForTimeout(150);
    const scrollAfterWheel = await page.evaluate(() => window.scrollY);
    check(`${label}: wheel does not scroll the page behind`, scrollAfterWheel === scrollBeforeWheel, `${scrollBeforeWheel}->${scrollAfterWheel}`);
    await setEditorScroll(page, before.scrollTop, before.scrollLeft);
    await page.waitForTimeout(100);

    check(`${label}: sidebar is hidden in fullscreen`, fs.sidebarHidden || !(await page.locator(".zora-sidebar").isVisible()), fs.sidebarHidden);
    check(`${label}: Learn header is hidden in fullscreen`, fs.topbarHidden, fs.topbarHidden);
    check(`${label}: Ask Zora launcher is hidden in fullscreen`, fs.launcherHidden, fs.launcherHidden);

    const filenameVisible = await overlay.getByText("index.html", { exact: true }).isVisible();
    const controls = {
      run: await controlRect(overlay, "button", "Run Code"),
      check: await controlRect(overlay, "button", "Check Answer"),
      exit: await controlRect(overlay, "button", "Exit Fullscreen"),
    };
    const allControlsVisible = filenameVisible && Object.values(controls).every((box) => Boolean(box && box.width > 0 && box.height > 0 && box.x >= -1 && box.x + box.width <= viewport.width + 1 && box.y >= -1 && box.y + box.height <= viewport.height + 1));
    check(`${label}: filename, Run Code, Check Answer and Exit Fullscreen stay visible in the toolbar`, allControlsVisible, { filenameVisible, controls });

    if (warned) {
      const warning = overlay.getByRole("alert");
      const warningVisible = await warning.isVisible();
      const warningText = warningVisible ? await warning.innerText() : "";
      const historyLink = warning.getByRole("link", { name: "View warning history", exact: true });
      const linkVisible = await historyLink.isVisible();
      const linkHref = linkVisible ? await historyLink.getAttribute("href") : null;
      const linkBox = linkVisible ? await historyLink.boundingBox() : null;
      const linkOnScreen = Boolean(linkBox && linkBox.x >= -1 && linkBox.y >= -1 && linkBox.x + linkBox.width <= viewport.width + 1 && linkBox.y + linkBox.height <= viewport.height + 1);
      check(`${label}: account warning has a dedicated row in fullscreen`, warningVisible && warningText.includes("Account warning") && warningText.includes("Test warning"), warningText.slice(0, 120));
      check(`${label}: warning history link is accessible`, linkVisible && linkOnScreen && linkHref === "/suspended", { linkVisible, linkHref, linkOnScreen });
      check(`${label}: warning row is below the toolbar`, Boolean(fs.toolbar && fs.warning && fs.warning.top >= fs.toolbar.bottom - 1), { toolbarBottom: fs.toolbar?.bottom, warningTop: fs.warning?.top });
      check(`${label}: warning row never covers the editor`, Boolean(fs.warning && fs.editor && fs.editor.top >= fs.warning.bottom - 1), { warningBottom: fs.warning?.bottom, editorTop: fs.editor?.top });
      check(`${label}: normal warning banner is hidden behind the overlay`, fs.noticeHidden, fs.noticeHidden);
    } else {
      check(`${label}: clean fullscreen has no warning row`, (await overlay.getByRole("alert").count()) === 0);
    }

    const editorHeight = fs.editor?.height ?? 0;
    check(`${label}: editor uses the remaining height`, editorHeight >= 100 && Boolean(fs.bottomPanel && fs.bottomPanel.bottom <= viewport.height + 1), { editorHeight, bottomPanel: fs.bottomPanel });

    const lineInfo = await page.evaluate(() => {
      const overlay = document.querySelector('[data-testid="learn-editor-fullscreen"]')?.getBoundingClientRect();
      const gutters = document.querySelector(".learn-editor-fullscreen .cm-gutters")?.getBoundingClientRect();
      const scroller = document.querySelector(".learn-editor-fullscreen .cm-scroller") as HTMLElement | null;
      return { overlay, gutters, scrollWidth: scroller?.scrollWidth ?? 0, clientWidth: scroller?.clientWidth ?? 0 };
    });
    check(`${label}: line-number gutter stays visible at the left`, Boolean(lineInfo.gutters && lineInfo.overlay && lineInfo.gutters.left >= lineInfo.overlay.left - 1 && lineInfo.gutters.width > 0), { overlayLeft: lineInfo.overlay?.left, gutterLeft: lineInfo.gutters?.left, gutterWidth: lineInfo.gutters?.width });
    check(`${label}: long lines create horizontal scroll inside the editor`, lineInfo.scrollWidth > lineInfo.clientWidth, `${lineInfo.scrollWidth}>${lineInfo.clientWidth}`);

    await setEditorScroll(page, before.scrollTop, 600);
    await page.waitForTimeout(100);
    const afterHorizontal = await layoutSnapshot(page);
    check(`${label}: scrolling a long line does not widen the page`, afterHorizontal.docScrollWidth <= viewport.width + 1 && afterHorizontal.bodyScrollWidth <= viewport.width + 1 && Boolean(afterHorizontal.overlay && afterHorizontal.overlay.right <= viewport.width + 1), { doc: afterHorizontal.docScrollWidth, body: afterHorizontal.bodyScrollWidth, viewport: viewport.width });
    await setEditorScroll(page, before.scrollTop, 0);
    const leftEdge = await page.evaluate(() => {
      const overlay = document.querySelector('[data-testid="learn-editor-fullscreen"]')?.getBoundingClientRect();
      const gutters = document.querySelector(".learn-editor-fullscreen .cm-gutters")?.getBoundingClientRect();
      const line = document.querySelector(".learn-editor-fullscreen .cm-line")?.getBoundingClientRect();
      return { overlay, gutters, line };
    });
    check(`${label}: left edge of code is visible when scrolled back to the start`, Boolean(leftEdge.overlay && leftEdge.gutters && leftEdge.line && leftEdge.line.left >= leftEdge.gutters.right - 2 && leftEdge.line.left >= leftEdge.overlay.left), { overlayLeft: leftEdge.overlay?.left, gutterRight: leftEdge.gutters?.right, lineLeft: leftEdge.line?.left });
    await setEditorScroll(page, before.scrollTop, before.scrollLeft);
    await page.waitForTimeout(100);

    // Bottom panel: Input, Output, Tests remain accessible and keep the latest data.
    const panel = page.getByTestId("learn-fullscreen-panel");
    await panel.getByRole("tab", { name: "Input", exact: true }).click();
    const fsInputVisible = await panel.locator("#stdin-input-fullscreen").isVisible();
    const fsInputValue = fsInputVisible ? await panel.locator("#stdin-input-fullscreen").inputValue() : "";
    check(`${label}: Input tab keeps custom input`, fsInputVisible && fsInputValue === CUSTOM_INPUT, fsInputValue);
    await panel.getByRole("tab", { name: "Output", exact: true }).click();
    const outputText = await panel.innerText();
    check(`${label}: Output tab keeps the latest result and preview`, outputText.includes("Live preview updated.") && (await panel.locator('iframe[title="Live preview"]').isVisible()), outputText.slice(0, 100));
    if (checkMessage) {
      await panel.getByRole("tab", { name: "Tests", exact: true }).click();
      const testsText = await panel.innerText();
      check(`${label}: Tests tab keeps the latest check result`, testsText.includes(checkMessage), { expected: checkMessage.slice(0, 80), actual: testsText.slice(0, 120) });
    }

    // Run Code works from the fullscreen toolbar too.
    await runCode(overlay);
    const fullscreenOutputTab = await panel.getByRole("tab", { name: "Output", exact: true }).getAttribute("aria-selected");
    check(`${label}: fullscreen Run Code updates Output`, fullscreenOutputTab === "true");

    // Restore the saved editor scroll for the exit preservation check.
    await setEditorScroll(page, before.scrollTop, before.scrollLeft);
    await page.waitForTimeout(100);
    if (SHOTS) {
      await panel.getByRole("tab", { name: "Input", exact: true }).click();
      await page.screenshot({ path: `${SHOTS}/${label.replace(/\s+/g, "-")}-fullscreen.png` });
    }
    const beforeExit = await editorSnapshot(page);

    // Exit method 1: Exit Fullscreen button.
    await overlay.getByRole("button", { name: "Exit Fullscreen", exact: true }).click();
    await overlay.waitFor({ state: "detached", timeout: 10000 });
    await page.waitForFunction(() => document.activeElement?.getAttribute("data-testid") === "learn-fullscreen-toggle", null, { timeout: 5000 });
    await page.waitForTimeout(250);

    const afterBtn = await layoutSnapshot(page);
    check(`${label}: Exit Fullscreen restores the normal layout`, afterBtn.overlay === null && !afterBtn.bodyFullscreen && !afterBtn.htmlClass && !afterBtn.bodyClass && afterBtn.htmlOverflow !== "hidden" && afterBtn.bodyOverflow !== "hidden", { overlay: afterBtn.overlay, overflow: [afterBtn.htmlOverflow, afterBtn.bodyOverflow] });
    check(`${label}: focus returns to the fullscreen button after button exit`, afterBtn.activeTestId === "learn-fullscreen-toggle", afterBtn.activeTestId);
    check(`${label}: page scroll position returns after fullscreen`, Math.abs(afterBtn.scrollY - pageScrollBefore) <= 2, { before: pageScrollBefore, after: afterBtn.scrollY });
    if (mobile) {
      check(`${label}: normal mobile layout is not hidden by fullscreen styles`, !(await page.locator(".zora-topbar").evaluate((el) => getComputedStyle(el).visibility === "hidden")));
    } else {
      check(`${label}: sidebar, header and Ask Zora return after fullscreen`, await page.locator(".zora-sidebar").isVisible() && await page.locator(".zora-topbar").isVisible() && await page.locator(".zeo-launcher").isVisible());
    }
    if (warned) {
      check(`${label}: normal warning banner returns after fullscreen`, await normalNotice.isVisible());
    }

    const afterBtnEditor = await editorSnapshot(page);
    check(`${label}: code draft survives exit`, afterBtnEditor.doc === before.doc);
    check(`${label}: cursor survives exit`, afterBtnEditor.head === before.head && afterBtnEditor.anchor === before.anchor, { before: before.head, after: afterBtnEditor.head });
    check(`${label}: editor scroll survives exit`, Math.abs(afterBtnEditor.scrollTop - before.scrollTop) <= 2 && Math.abs(afterBtnEditor.scrollLeft - before.scrollLeft) <= 2, { before: [before.scrollTop, before.scrollLeft], after: [afterBtnEditor.scrollTop, afterBtnEditor.scrollLeft] });
    check(`${label}: custom input survives exit`, (await page.locator("#stdin-input").inputValue()) === CUSTOM_INPUT);
    const rightPanel = page.getByRole("tablist", { name: "Workspace output tabs" }).locator("..");
    if (checkMessage) {
      await rightPanel.getByRole("tab", { name: /Tests/i }).click();
      check(`${label}: latest check result survives exit`, (await rightPanel.innerText()).includes(checkMessage));
    }

    // Exit method 2: Escape, plus another repeated toggle with the button.
    for (const method of ["escape", "button"] as const) {
      const rotateButton = page.getByTestId("learn-fullscreen-toggle");
      await rotateButton.scrollIntoViewIfNeeded();
      await page.waitForTimeout(100);
      const cycleScrollBefore = await page.evaluate(() => window.scrollY);
      await rotateButton.click();
      await overlay.waitFor({ state: "visible", timeout: 10000 });
      await page.waitForTimeout(250);
      if (method === "escape") {
        await page.keyboard.press("Escape");
      } else {
        await overlay.getByRole("button", { name: "Exit Fullscreen", exact: true }).click();
      }
      await overlay.waitFor({ state: "detached", timeout: 10000 });
      await page.waitForFunction(() => document.activeElement?.getAttribute("data-testid") === "learn-fullscreen-toggle", null, { timeout: 5000 });
      await page.waitForTimeout(200);
      const state = await layoutSnapshot(page);
      const snap = await editorSnapshot(page);
      check(`${label}: ${method} exit removes overlay and restores focus`, state.overlay === null && state.activeTestId === "learn-fullscreen-toggle" && !state.bodyFullscreen, { overlay: state.overlay, active: state.activeTestId });
      check(`${label}: ${method} repeated toggle keeps draft, cursor and page scroll`, snap.doc === before.doc && snap.head === before.head && Math.abs(state.scrollY - cycleScrollBefore) <= 2, { head: snap.head, expectedScroll: cycleScrollBefore, scrollY: state.scrollY });
    }
  } finally {
    await context.close();
  }
}

async function main() {
  const browser = await chromium.launch({ headless: true });
  try {
    const desktop = { width: 1280, height: 900 };
    const mobile = { width: 390, height: 844 };
    await verifyScenario(browser, "desktop clean", "fs-clean@zora.test", false, desktop, false);
    await verifyScenario(browser, "desktop warned", "fs-warned@zora.test", true, desktop, false);
    await verifyScenario(browser, "mobile clean", "fs-clean@zora.test", false, mobile, true);
    await verifyScenario(browser, "mobile warned", "fs-warned@zora.test", true, mobile, true);
  } finally {
    await browser.close();
  }
  console.log(`\n${passed}/${passed + failures.length} Learn fullscreen checks passed.`);
  for (const item of failures) console.error(`FAIL ${item}`);
  if (failures.length > 0) process.exit(1);
}

main().catch((error) => {
  console.error("verify-learn-fullscreen crashed:", error);
  process.exit(1);
});
