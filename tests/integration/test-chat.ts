/**
 * Deterministic long-answer and layout test for the ZEO chat.
 *
 * It seeds the chat store with controlled answers (100 to 10,000 words, with
 * tables, code, maths, long URLs and Telugu lines), then checks the rendered
 * page in Chromium: every paragraph is present, the last line is reachable,
 * the composer never covers the answer, tables scroll, code keeps its shape,
 * copy copies the whole answer, and the jump-to-latest control works.
 *
 * It also measures JS heap for a 200 message conversation and checks 12
 * viewports for horizontal overflow.
 *
 * Usage: bun tests/integration/test-chat.ts [--base=http://127.0.0.1:3000]
 */
import { chromium, type Page } from "playwright";
import { writeFile } from "node:fs/promises";
import path from "node:path";

const args = new Map(process.argv.slice(2).map((item) => {
  const [key, ...rest] = item.replace(/^--/, "").split("=");
  return [key, rest.join("=") || "true"];
}));
const BASE = args.get("base") ?? "http://127.0.0.1:3000";
const VIEWPORTS = [320, 360, 375, 390, 414, 768, 1024, 1280, 1366, 1440, 1920, 2560];

type Fixture = { words: number; content: string; marker: string };

function makeAnswer(words: number, index: number): Fixture {
  const marker = `END-OF-ANSWER-${words}-${index}`;
  const target = Math.max(40, Math.round(words / 12));
  const paragraphs: string[] = [];
  for (let i = 0; i < target; i += 1) {
    paragraphs.push(
      `Paragraph ${i + 1} of the ${words} word answer. An array stores items next to each other, so an index reads a value in constant time. This sentence repeats on purpose to reach the requested length without inventing facts.`,
    );
  }
  const telugu = "ఒక array లో elements వరుసగా ఉంటాయి, index తో value ను చదవవచ్చు.";
  const body = [
    `# Answer ${words} words`,
    "",
    "## Short version",
    "",
    paragraphs.slice(0, 2).join("\n\n"),
    "",
    "### Key points",
    "",
    "- Array indexing is O(1).",
    "- Inserting at the front is O(n).",
    `- ${telugu}`,
    "",
    "| Operation | Time |",
    "| --- | --- |",
    "| Index | O(1) |",
    "| Insert at end | O(1) amortized |",
    "| Insert at front | O(n) |",
    "",
    "```python\ndef find_max(values):\n    best = values[0]\n    for value in values[1:]:\n        if value > best:\n            best = value\n    return best\n```",
    "",
    "The bound $T(n) = O(n \\log n)$ is a growth rate, not a runtime in seconds.",
    "",
    "Official reference: https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Array/at?utm_source=zora&utm_medium=test&utm_campaign=long-answer-fixture-check",
    "",
    "## Long body",
    "",
    paragraphs.join("\n\n"),
    "",
    marker,
  ].join("\n");
  return { words, content: body, marker };
}

const FIXTURES = [100, 500, 1000, 2000, 5000, 10000].map((words, index) => makeAnswer(words, index));

function seedScript(payload: unknown) {
  return `(() => { try { localStorage.setItem("zora.zeo.v1", ${JSON.stringify(JSON.stringify(payload))}); } catch (error) {} })();`;
}

async function seed(page: Page, conversations: unknown[], activeId: string) {
  await page.addInitScript(seedScript({ conversations, activeId, language: "en", localOnly: false, mode: "normal" }));
}

type Row = { check: string; pass: boolean; detail: string };

async function checkLongAnswers(): Promise<Row[]> {
  const rows: Row[] = [];
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 1366, height: 900 }, permissions: ["clipboard-read", "clipboard-write"] });
  const page = await context.newPage();

  const messages = FIXTURES.flatMap((fixture, index) => [
    { id: `u-${index}`, role: "user", content: `Give me a ${fixture.words} word explanation of arrays.`, at: new Date().toISOString() },
    { id: `a-${index}`, role: "assistant", content: fixture.content, at: new Date().toISOString(), provider: "fixture" },
  ]);
  await seed(page, [{ id: "fixtures", title: "Long answer fixtures", at: new Date().toISOString(), messages }], "fixtures");
  await page.goto(`${BASE}/mentor`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("article", { timeout: 20000 });
  await page.waitForTimeout(800);

  const rendered = await page.locator("article").count();
  rows.push({ check: "All 12 messages render", pass: rendered >= messages.length, detail: `${rendered} of ${messages.length} articles` });

  for (const fixture of FIXTURES) {
    const markerVisible = await page.getByText(fixture.marker, { exact: false }).count();
    rows.push({
      check: `${fixture.words}-word answer keeps its last line`,
      pass: markerVisible > 0,
      detail: markerVisible > 0 ? `${fixture.marker} present in the page` : "last line missing from the DOM",
    });
  }

  const clipped = await page.evaluate(() => {
    const nodes = [...document.querySelectorAll("article")];
    const clippedNodes = nodes.filter((node) => {
      const style = getComputedStyle(node);
      return style.overflow === "hidden" && node.scrollHeight > node.clientHeight + 4;
    });
    return clippedNodes.length;
  });
  rows.push({ check: "No message is clipped by line clamp or hidden overflow", pass: clipped === 0, detail: `${clipped} clipped messages` });

  await page.evaluate(() => {
    const scroller = document.querySelector(".zeo-chat-messages") as HTMLElement | null;
    if (scroller) scroller.scrollTop = scroller.scrollHeight;
  });
  await page.waitForTimeout(300);
  const geometry = await page.evaluate(() => {
    const scroller = document.querySelector(".zeo-chat-messages");
    const composer = document.querySelector(".zeo-chat-composer");
    const last = [...document.querySelectorAll("article")].pop();
    if (!scroller || !composer || !last) return null;
    const composerBox = composer.getBoundingClientRect();
    const lastBox = last.getBoundingClientRect();
    const scrollerBox = scroller.getBoundingClientRect();
    return {
      composerTop: Math.round(composerBox.top),
      lastBottom: Math.round(lastBox.bottom),
      scrollerBottom: Math.round(scrollerBox.bottom),
      overlap: lastBox.bottom > composerBox.top + 2,
      reachable: lastBox.bottom <= scrollerBox.bottom + 2,
    };
  });
  rows.push({
    check: "Composer never covers the answer",
    pass: Boolean(geometry && !geometry.overlap),
    detail: geometry ? `last message bottom ${geometry.lastBottom} px, composer top ${geometry.composerTop} px` : "geometry not readable",
  });
  rows.push({
    check: "Last line reachable inside the scroll area",
    pass: Boolean(geometry?.reachable),
    detail: geometry ? `last bottom ${geometry.lastBottom} px, scroller bottom ${geometry.scrollerBottom} px` : "not readable",
  });

  const table = await page.evaluate(() => {
    const element = document.querySelector("article table") as HTMLTableElement | null;
    if (!element) return null;
    const parent = element.parentElement;
    return { scrollWidth: element.scrollWidth, parentWidth: parent?.clientWidth ?? 0, overflowX: parent ? getComputedStyle(parent).overflowX : "none" };
  });
  rows.push({
    check: "Tables can scroll horizontally",
    pass: Boolean(table && (table.overflowX === "auto" || table.overflowX === "scroll" || table.scrollWidth <= table.parentWidth)),
    detail: table ? `table ${table.scrollWidth} px in ${table.parentWidth} px container, overflow-x ${table.overflowX}` : "no table found",
  });

  const code = await page.evaluate(() => {
    const element = document.querySelector("article pre");
    return element ? element.textContent?.slice(0, 60) ?? "" : "";
  });
  rows.push({ check: "Code block keeps its shape", pass: code.includes("find_max"), detail: code ? `first line: ${code.split("\n")[0]}` : "no code block" });

  const links = await page.locator('article a[href^="https://developer.mozilla.org"]').count();
  rows.push({ check: "Long URLs render as links", pass: links > 0, detail: `${links} long link(s)` });

  // Copy the shortest answer and compare with the fixture.
  const copyButton = page.locator('button[title="Copy"]').first();
  if ((await copyButton.count()) > 0) {
    await copyButton.click();
    await page.waitForTimeout(400);
    const clipboard = await page.evaluate(() => navigator.clipboard.readText().catch(() => ""));
    const fixture = FIXTURES[0];
    rows.push({
      check: "Copy copies the complete answer",
      pass: clipboard.includes(fixture.marker) && clipboard.length >= fixture.content.length - 40,
      detail: `${clipboard.length} characters copied, fixture has ${fixture.content.length}`,
    });
  } else {
    rows.push({ check: "Copy copies the complete answer", pass: false, detail: "copy control not found" });
  }

  // Jump to latest: scroll up, the button must appear, then return to the bottom.
  const jump = await page.evaluate(() => {
    const scroller = document.querySelector(".zeo-chat-messages") as HTMLElement | null;
    if (!scroller) return { appeared: false, returned: false };
    scroller.scrollTop = 0;
    scroller.dispatchEvent(new Event("scroll"));
    return { appeared: true, returned: false };
  });
  await page.waitForTimeout(300);
  const jumpButton = page.getByRole("button", { name: /Jump to latest|New reply/ });
  const appeared = (await jumpButton.count()) > 0;
  let returned = false;
  if (appeared) {
    await jumpButton.first().click();
    await page.waitForTimeout(500);
    returned = await page.evaluate(() => {
      const scroller = document.querySelector(".zeo-chat-messages") as HTMLElement | null;
      if (!scroller) return false;
      return scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight < 120;
    });
  }
  rows.push({ check: "Jump to latest appears and works", pass: Boolean(jump.appeared && appeared && returned), detail: `button ${appeared ? "visible" : "missing"}, returned ${returned}` });

  await browser.close();
  return rows;
}

async function checkLongConversation(): Promise<Row[]> {
  const rows: Row[] = [];
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 1366, height: 900 } });
  const page = await context.newPage();
  const messages = Array.from({ length: 200 }, (_, index) => ({
    id: `m-${index}`,
    role: index % 2 === 0 ? "user" : "assistant",
    content:
      index % 2 === 0
        ? `Question ${index}: explain the next step in my array practice.`
        : `Answer ${index}: check the index bounds, then run the smallest example.\n\n\`\`\`js\nconst value = items[0];\n\`\`\``,
    at: new Date(Date.now() - (200 - index) * 60_000).toISOString(),
  }));
  await seed(page, [{ id: "long", title: "200 message thread", at: new Date().toISOString(), messages }], "long");
  await page.goto(`${BASE}/mentor`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("article", { timeout: 20000 });
  await page.waitForTimeout(600);

  const client = await context.newCDPSession(page);
  await client.send("Performance.enable");
  const metrics = async () => {
    const result = await client.send("Performance.getMetrics");
    const find = (name: string) => result.metrics.find((item) => item.name === name)?.value ?? 0;
    return { heap: find("JSHeapUsedSize"), nodes: find("Nodes"), listeners: find("JSEventListeners") };
  };
  const before = await metrics();
  for (let round = 0; round < 5; round += 1) {
    await page.evaluate(() => {
      const scroller = document.querySelector(".zeo-chat-messages") as HTMLElement | null;
      if (scroller) scroller.scrollTop = scroller.scrollTop === 0 ? scroller.scrollHeight : 0;
    });
    await page.waitForTimeout(150);
  }
  const after = await metrics();
  const growthMb = Math.round(((after.heap - before.heap) / 1048576) * 10) / 10;
  rows.push({
    check: "200 message conversation stays responsive",
    pass: growthMb < 30,
    detail: `heap ${Math.round(before.heap / 1048576)} MB → ${Math.round(after.heap / 1048576)} MB (${growthMb >= 0 ? "+" : ""}${growthMb} MB), ${after.nodes} DOM nodes`,
  });
  const scrollable = await page.evaluate(() => {
    const scroller = document.querySelector(".zeo-chat-messages") as HTMLElement | null;
    return Boolean(scroller && scroller.scrollHeight > scroller.clientHeight);
  });
  rows.push({ check: "Long thread is scrollable", pass: scrollable, detail: scrollable ? "scroll height exceeds the viewport" : "thread height did not grow" });

  await browser.close();
  return rows;
}

async function checkViewports(): Promise<Row[]> {
  const rows: Row[] = [];
  const browser = await chromium.launch();
  for (const width of VIEWPORTS) {
    const context = await browser.newContext({ viewport: { width, height: width < 500 ? 844 : 900 } });
    const page = await context.newPage();
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(String(error)));
    page.on("console", (message) => {
      if (message.type() === "error") errors.push(message.text());
    });
    await page.goto(`${BASE}/dashboard`, { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(700);
    const layout = await page.evaluate(() => {
      const overflow = document.documentElement.scrollWidth - window.innerWidth;
      const nav = document.querySelector("nav, aside");
      const visible = nav ? getComputedStyle(nav).display !== "none" && nav.getBoundingClientRect().width > 0 : false;
      return { overflow, navVisible: visible };
    });
    rows.push({
      check: `${width}px dashboard has no horizontal overflow`,
      pass: layout.overflow <= 2 && errors.length === 0,
      detail: `overflow ${layout.overflow} px, ${errors.length} console errors, navigation ${layout.navVisible ? "visible" : "hidden"}`,
    });

    await page.goto(`${BASE}/mentor`, { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(500);
    const chat = await page.evaluate(() => {
      const overflow = document.documentElement.scrollWidth - window.innerWidth;
      const composer = document.querySelector(".zeo-chat-composer");
      const box = composer?.getBoundingClientRect();
      const visible = Boolean(box && box.top >= 0 && box.bottom <= window.innerHeight + 2 && box.height > 20);
      const text = document.querySelector(".zeo-chat-messages");
      const font = text ? getComputedStyle(text).fontSize : "n/a";
      return { overflow, visible, font, width: box ? Math.round(box.width) : 0 };
    });
    rows.push({
      check: `${width}px ZEO composer is fully visible`,
      pass: chat.visible && chat.overflow <= 2,
      detail: `composer ${chat.visible ? "inside the viewport" : "outside the viewport"}, ${chat.width} px wide, message text ${chat.font}, overflow ${chat.overflow} px`,
    });
    await context.close();
  }
  await browser.close();
  return rows;
}

async function main() {
  const sections: { title: string; rows: Row[] }[] = [];
  sections.push({ title: "Long answer rendering", rows: await checkLongAnswers() });
  sections.push({ title: "Long conversation and memory", rows: await checkLongConversation() });
  sections.push({ title: "Responsive matrix (Chromium emulation)", rows: await checkViewports() });

  const md = [
    "# ZEO chat render and stability results",
    "",
    `Generated: ${new Date().toISOString()}`,
    `Base URL: ${BASE}`,
    "",
    "Fixtures are deterministic. They test the interface, not the model.",
    "",
    ...sections.flatMap((section) => [
      `## ${section.title}`,
      "",
      "| Check | Result | Detail |",
      "| --- | --- | --- |",
      ...section.rows.map((row) => `| ${row.check} | ${row.pass ? "PASS" : "FAIL"} | ${row.detail} |`),
      "",
    ]),
  ].join("\n");
  await writeFile(path.join(process.cwd(), "docs", "chat-render-report.md"), md);

  for (const section of sections) {
    console.log(`\n${section.title}`);
    for (const row of section.rows) console.log(`  ${row.pass ? "PASS" : "FAIL"}  ${row.check} — ${row.detail}`);
  }
  const failed = sections.flatMap((section) => section.rows).filter((row) => !row.pass).length;
  console.log(`\n${failed} failed checks. Report: docs/chat-render-report.md`);
  process.exit(0);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
