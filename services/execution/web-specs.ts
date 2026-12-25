/**
 * Authored browser checks for HTML and CSS tasks. Each task has a fixed
 * fixture and explicit DOM or computed-style assertions derived from the
 * published requirement. Tasks without a spec stay unavailable instead of
 * guessing from answer text.
 *
 * This module is server-side only. It is loaded lazily by the grading service.
 */
import type { Page } from "playwright";

export type WebCheck = {
  label: string;
  expected: string;
  hidden?: boolean;
  run: (page: Page) => Promise<{ pass: boolean; actual: string }>;
};

export type WebSpec = {
  kind: "html" | "css";
  markup?: string;
  checks: WebCheck[];
};

const clean = (value: string) => value.replace(/\s+/g, " ").trim();

async function texts(page: Page, selector: string): Promise<string[]> {
  const values = await page.locator(selector).allTextContents();
  return values.map(clean);
}

async function text(page: Page, selector: string): Promise<string> {
  return clean((await texts(page, selector))[0] ?? "");
}

async function attr(page: Page, selector: string, name: string, index = 0): Promise<string | null> {
  const locator = page.locator(selector).nth(index);
  if ((await locator.count()) === 0) return null;
  return locator.getAttribute(name);
}

async function count(page: Page, selector: string): Promise<number> {
  return page.locator(selector).count();
}

async function prop(page: Page, selector: string, name: string, index = 0): Promise<string> {
  const locator = page.locator(selector).nth(index);
  if ((await locator.count()) === 0) return "(element missing)";
  return locator.evaluate((element, property) => getComputedStyle(element).getPropertyValue(property).trim(), name);
}

const eq = (actual: string, expected: string) => ({ pass: actual === expected, actual });
const is = (actual: string, expected: string, pass: boolean) => ({ pass, actual: `${actual} (expected ${expected})` });

const htmlChecks: Record<string, WebSpec> = {
  "HTML-001": {
    kind: "html",
    checks: [
      {
        label: "Browser tab title",
        expected: "My desk",
        run: async (page) => eq(clean(await page.title()), "My desk"),
      },
      {
        label: "Title text stays out of the page body",
        expected: "no visible My desk text",
        run: async (page) => {
          const body = clean(await page.locator("body").innerText());
          return { pass: !body.includes("My desk"), actual: body.slice(0, 80) || "(empty body)" };
        },
      },
      {
        label: "Hidden test · one non-empty title element",
        hidden: true,
        expected: "1 title",
        run: async (page) => {
          const n = await count(page, "title");
          const value = clean(await page.title());
          return { pass: n === 1 && value.length > 0, actual: `${n} title element(s)` };
        },
      },
    ],
  },
  "HTML-002": {
    kind: "html",
    checks: [
      { label: "Main heading text", expected: "Learn today", run: async (page) => eq(await text(page, "h1"), "Learn today") },
      {
        label: "Heading level",
        expected: "1 h1",
        run: async (page) => eq(String(await count(page, "h1")), "1"),
      },
      {
        label: "Hidden test · heading is first visible heading",
        hidden: true,
        expected: "h1 first",
        run: async (page) => {
          const first = await page.locator("h1, h2, h3, h4, h5, h6").first().evaluate((el) => el.tagName.toLowerCase()).catch(() => "(none)");
          return eq(first, "h1");
        },
      },
    ],
  },
  "HTML-003": {
    kind: "html",
    checks: [
      { label: "First paragraph", expected: "Start here", run: async (page) => eq(await text(page, "p"), "Start here") },
      { label: "Second paragraph", expected: "Try again", run: async (page) => eq((await texts(page, "p"))[1] ?? "", "Try again") },
      { label: "Paragraph count", expected: "2", run: async (page) => eq(String(await count(page, "p")), "2") },
      {
        label: "Hidden test · paragraph reading order",
        hidden: true,
        expected: "Start here then Try again",
        run: async (page) => eq((await texts(page, "p")).join(" | "), "Start here | Try again"),
      },
    ],
  },
  "HTML-004": {
    kind: "html",
    checks: [
      { label: "Root language", expected: "en", run: async (page) => eq(await attr(page, "html", "lang") ?? "", "en") },
      {
        label: "Translated paragraph language",
        expected: "te",
        run: async (page) => {
          const values = await page.locator("p[lang]").evaluateAll((els) => els.map((el) => el.getAttribute("lang") ?? ""));
          return { pass: values.includes("te"), actual: values.join(", ") || "(none)" };
        },
      },
      {
        label: "Next English paragraph inherits root language",
        expected: "en",
        run: async (page) => {
          const lang = await page.locator("p:not([lang])").first().evaluate((el) => el.closest("[lang]")?.getAttribute("lang") ?? "");
          return eq(lang, "en");
        },
      },
    ],
  },
  "HTML-005": {
    kind: "html",
    checks: [
      {
        label: "UTF-8 declaration",
        expected: "utf-8",
        run: async (page) => {
          const value = ((await attr(page, "meta[charset]", "charset")) ?? "").toLowerCase();
          return eq(value, "utf-8");
        },
      },
      {
        label: "Accented text is saved correctly",
        expected: "café",
        run: async (page) => {
          const body = await page.locator("body").innerText();
          return { pass: body.includes("café") && !body.includes("\uFFFD"), actual: body.includes("café") ? "café" : body.slice(0, 80) };
        },
      },
      {
        label: "Less-than sign is shown literally",
        expected: "5 < 8",
        run: async (page) => {
          const body = clean(await page.locator("body").innerText());
          return { pass: body.includes("5 < 8"), actual: body.slice(0, 80) || "(empty)" };
        },
      },
    ],
  },
  "HTML-006": {
    kind: "html",
    checks: [
      { label: "Strong importance", expected: "Danger", run: async (page) => eq(await text(page, "strong"), "Danger") },
      { label: "Stress on the word now", expected: "now", run: async (page) => eq(await text(page, "em"), "now") },
      { label: "Full sentence", expected: "Danger, act now", run: async (page) => eq(await text(page, "body"), "Danger, act now") },
      {
        label: "Hidden test · one strong and one em",
        hidden: true,
        expected: "1 strong, 1 em",
        run: async (page) => eq(`${await count(page, "strong")}/${await count(page, "em")}`, "1/1"),
      },
    ],
  },
  "HTML-007": {
    kind: "html",
    checks: [
      {
        label: "One code block",
        expected: "1 code element",
        run: async (page) => eq(String(await count(page, "code")), "1"),
      },
      {
        label: "Two code lines",
        expected: "2 lines",
        run: async (page) => {
          const value = await page.locator("code").first().textContent().catch(() => "");
          const lines = (value ?? "").replace(/\r\n/g, "\n").replace(/^\n/, "").replace(/\n$/, "").split("\n");
          return { pass: lines.length === 2, actual: `${lines.length} line(s)` };
        },
      },
      {
        label: "Second line starts with four spaces",
        expected: "4 spaces",
        run: async (page) => {
          const value = await page.locator("code").first().textContent().catch(() => "");
          const lines = (value ?? "").replace(/\r\n/g, "\n").replace(/^\n/, "").replace(/\n$/, "").split("\n");
          const match = /^ {4}\S/.test(lines[1] ?? "");
          return { pass: match, actual: JSON.stringify((lines[1] ?? "").slice(0, 12)) };
        },
      },
    ],
  },
  "HTML-008": {
    kind: "html",
    checks: [
      {
        label: "Expansion is visible",
        expected: "Data Structures and Algorithms",
        run: async (page) => {
          const body = clean(await page.locator("body").innerText());
          return { pass: body.includes("Data Structures and Algorithms"), actual: body.slice(0, 120) };
        },
      },
      {
        label: "Short form uses an abbreviation",
        expected: "DSA",
        run: async (page) => {
          const values = await texts(page, "abbr");
          return { pass: values.includes("DSA"), actual: values.join(", ") || "(none)" };
        },
      },
      {
        label: "Hidden test · abbreviation has the full expansion",
        hidden: true,
        expected: "title present",
        run: async (page) => {
          const title = (await attr(page, "abbr", "title")) ?? "";
          return { pass: title.toLowerCase().includes("data structures and algorithms"), actual: title || "(missing)" };
        },
      },
    ],
  },
  "HTML-009": {
    kind: "html",
    checks: [
      { label: "Old price is deleted", expected: "40", run: async (page) => eq(await text(page, "del"), "40") },
      { label: "New price is inserted", expected: "25", run: async (page) => eq(await text(page, "ins"), "25") },
      {
        label: "Hidden test · both prices stay readable without styles",
        hidden: true,
        expected: "40 and 25 in text",
        run: async (page) => {
          const body = await page.locator("body").innerText();
          return { pass: body.includes("40") && body.includes("25"), actual: clean(body) };
        },
      },
    ],
  },
  "HTML-010": {
    kind: "html",
    checks: [
      { label: "Page title", expected: "My profile", run: async (page) => eq(clean(await page.title()), "My profile") },
      { label: "One main heading", expected: "1 h1", run: async (page) => eq(String(await count(page, "h1")), "1") },
      { label: "Two paragraphs", expected: "2 p", run: async (page) => eq(String(await count(page, "p")), "2") },
      { label: "One emphasized skill", expected: "1 em", run: async (page) => eq(String(await count(page, "em")), "1") },
    ],
  },
  "HTML-011": {
    kind: "html",
    checks: [
      { label: "First list item", expected: "HTML", run: async (page) => eq((await texts(page, "ul li"))[0] ?? "", "HTML") },
      { label: "List item count", expected: "3", run: async (page) => eq(String(await count(page, "ul li")), "3") },
      { label: "List order", expected: "HTML CSS JS", run: async (page) => eq((await texts(page, "ul li")).join(" "), "HTML CSS JS") },
    ],
  },
  "HTML-012": {
    kind: "html",
    checks: [
      { label: "Ordered list start", expected: "4", run: async (page) => eq((await attr(page, "ol", "start")) ?? "", "4") },
      { label: "Ordered list steps", expected: "Read Try Test", run: async (page) => eq((await texts(page, "ol li")).join(" "), "Read Try Test") },
      { label: "List is numbered", expected: "1 ol", run: async (page) => eq(String(await count(page, "ol")), "1") },
    ],
  },
  "HTML-013": {
    kind: "html",
    checks: [
      {
        label: "Outer items",
        expected: "2",
        run: async (page) => {
          const data = await page.evaluate(() => {
            const top = document.querySelector("ul,ol");
            const items = top ? Array.from(top.children).filter((c) => c.tagName === "LI") : [];
            const nested = (label: string) => {
              const li = items.find((item) => (item.textContent ?? "").includes(label));
              const list = li?.querySelector("ul,ol");
              return list ? Array.from(list.children).filter((c) => c.tagName === "LI").length : 0;
            };
            return { outer: items.length, dsa: nested("DSA"), web: nested("Web") };
          });
          return { pass: data.outer === 2, actual: `${data.outer} outer items` };
        },
      },
      {
        label: "DSA children",
        expected: "2",
        run: async (page) => {
          const n = await page.evaluate(() => {
            const lis = Array.from(document.querySelectorAll("li"));
            const dsa = lis.find((li) => (li.textContent ?? "").includes("DSA"));
            const list = dsa?.querySelector("ul,ol");
            return list ? Array.from(list.children).filter((c) => c.tagName === "LI").length : 0;
          });
          return { pass: n === 2, actual: `${n} children` };
        },
      },
      {
        label: "Web has no children",
        expected: "0",
        run: async (page) => {
          const n = await page.evaluate(() => {
            const lis = Array.from(document.querySelectorAll("li"));
            const web = lis.find((li) => (li.textContent ?? "").trim() === "Web");
            return web?.querySelector("ul,ol") ? 1 : 0;
          });
          return { pass: n === 0, actual: n === 0 ? "0 children" : "nested list found" };
        },
      },
    ],
  },
  "HTML-014": {
    kind: "html",
    checks: [
      { label: "Term count", expected: "2 dt", run: async (page) => eq(String(await count(page, "dt")), "2") },
      {
        label: "API expansion",
        expected: "Application Programming Interface",
        run: async (page) => {
          const pair = await page.evaluate(() => {
            const dt = Array.from(document.querySelectorAll("dt")).find((el) => (el.textContent ?? "").trim() === "API");
            return dt?.nextElementSibling?.textContent?.trim() ?? "";
          });
          return eq(clean(pair), "Application Programming Interface");
        },
      },
      {
        label: "DOM expansion",
        expected: "Document Object Model",
        run: async (page) => {
          const pair = await page.evaluate(() => {
            const dt = Array.from(document.querySelectorAll("dt")).find((el) => (el.textContent ?? "").trim() === "DOM");
            return dt?.nextElementSibling?.textContent?.trim() ?? "";
          });
          return eq(clean(pair), "Document Object Model");
        },
      },
    ],
  },
  "HTML-015": {
    kind: "html",
    checks: [
      { label: "Relative link target", expected: "start.html", run: async (page) => eq((await attr(page, "a", "href")) ?? "", "start.html") },
      { label: "Link text", expected: "Start", run: async (page) => eq(await text(page, "a"), "Start") },
      {
        label: "Link receives keyboard focus",
        expected: "link focused",
        run: async (page) => {
          await page.locator("a").first().focus();
          const tag = await page.evaluate(() => document.activeElement?.tagName.toLowerCase() ?? "");
          return eq(tag, "a");
        },
      },
    ],
  },
  "HTML-016": {
    kind: "html",
    checks: [
      { label: "Parent-folder link", expected: "../home.html", run: async (page) => eq((await attr(page, "a", "href")) ?? "", "../home.html") },
      { label: "Link label", expected: "Docs home", run: async (page) => eq(await text(page, "a"), "Docs home") },
    ],
  },
  "HTML-017": {
    kind: "html",
    checks: [
      { label: "On-page link", expected: "#practice", run: async (page) => eq((await attr(page, "a", "href")) ?? "", "#practice") },
      { label: "Target exists once", expected: "1 section#practice", run: async (page) => eq(String(await count(page, "#practice")), "1") },
    ],
  },
  "HTML-018": {
    kind: "html",
    checks: [
      {
        label: "Mailto recipient",
        expected: "help@example.org",
        run: async (page) => {
          const href = (await attr(page, "a", "href")) ?? "";
          return { pass: href.toLowerCase().startsWith("mailto:help@example.org"), actual: href || "(missing)" };
        },
      },
      {
        label: "Subject parameter",
        expected: "Study plan",
        run: async (page) => {
          const href = (await attr(page, "a", "href")) ?? "";
          const subject = decodeURIComponent((href.split(/[?&]subject=/i)[1] ?? "").split("&")[0]);
          return { pass: subject.toLowerCase().includes("study plan"), actual: subject || "(missing)" };
        },
      },
    ],
  },
  "HTML-019": {
    kind: "html",
    checks: [
      {
        label: "Two descriptive links",
        expected: "CSS notes then SQL notes",
        run: async (page) => eq((await texts(page, "a")).join(" | "), "CSS notes | SQL notes"),
      },
      { label: "First link label", expected: "CSS notes", run: async (page) => eq((await texts(page, "a"))[0] ?? "", "CSS notes") },
      { label: "Second link label", expected: "SQL notes", run: async (page) => eq((await texts(page, "a"))[1] ?? "", "SQL notes") },
    ],
  },
  "HTML-020": {
    kind: "html",
    checks: [
      {
        label: "Three contents links",
        expected: "Setup, Code, Tests",
        run: async (page) => {
          const map = await page.evaluate(() => {
            const scope = document.querySelector("#contents") ?? document.querySelector("nav") ?? document;
            const items = Array.from(scope.querySelectorAll("ol li a, ul li a"));
            return items.map((a) => ({ text: (a.textContent ?? "").trim(), href: a.getAttribute("href") ?? "" }));
          });
          const ok =
            map.length === 3 &&
            map[0].text === "Setup" && map[0].href === "#a" &&
            map[1].text === "Code" && map[1].href === "#b" &&
            map[2].text === "Tests" && map[2].href === "#c";
          return { pass: ok, actual: JSON.stringify(map) };
        },
      },
      {
        label: "Return link",
        expected: "#contents",
        run: async (page) => {
          const href = await page.evaluate(() => {
            const a = Array.from(document.querySelectorAll("a")).find((el) => /back/i.test(el.textContent ?? ""));
            return a?.getAttribute("href") ?? "";
          });
          return { pass: href === "#contents" || href === "#top", actual: href || "(missing)" };
        },
      },
    ],
  },
};

const cssChecks: Record<string, WebSpec> = {
  "CSS-001": {
    kind: "css",
    markup: "<h1>Heading</h1><p id=\"target\">A paragraph</p>",
    checks: [
      {
        label: "Paragraph color",
        expected: "blue",
        run: async (page) => eq(await prop(page, "p", "color"), "rgb(0, 0, 255)"),
      },
      {
        label: "Heading stays at the default color",
        expected: "not blue",
        run: async (page) => is(await prop(page, "h1", "color"), "not blue", (await prop(page, "h1", "color")) !== "rgb(0, 0, 255)"),
      },
      {
        label: "Hidden test · color comes from the stylesheet, not inline CSS",
        hidden: true,
        expected: "no inline color",
        run: async (page) => {
          const inline = await page.locator("p").first().evaluate((el) => el.style.color);
          return { pass: inline === "", actual: inline || "none" };
        },
      },
      {
        label: "Without the stylesheet the color returns to default",
        expected: "not blue",
        run: async (page) => {
          const before = await prop(page, "p", "color");
          await page.evaluate(() => {
            document.querySelectorAll("style").forEach((style) => {
              style.disabled = true;
            });
          });
          const after = await prop(page, "p", "color");
          await page.evaluate(() => {
            document.querySelectorAll("style").forEach((style) => {
              style.disabled = false;
            });
          });
          return { pass: before === "rgb(0, 0, 255)" && after !== "rgb(0, 0, 255)", actual: after };
        },
      },
    ],
  },
  "CSS-002": {
    kind: "css",
    markup: "<p class=\"note\">First note</p><p class=\"note\">Second note</p><p id=\"plain\">Plain</p>",
    checks: [
      { label: "First note color", expected: "navy", run: async (page) => eq(await prop(page, ".note", "color", 0), "rgb(0, 0, 128)") },
      { label: "Second note color", expected: "navy", run: async (page) => eq(await prop(page, ".note", "color", 1), "rgb(0, 0, 128)") },
      {
        label: "Plain paragraph is unchanged",
        expected: "not navy",
        run: async (page) => {
          const color = await prop(page, "#plain", "color");
          return { pass: color !== "rgb(0, 0, 128)", actual: color };
        },
      },
      {
        label: "Hidden test · both notes share the same stylesheet color",
        hidden: true,
        expected: "same color",
        run: async (page) => eq(await prop(page, ".note", "color", 0), await prop(page, ".note", "color", 1)),
      },
    ],
  },
  "CSS-003": {
    kind: "css",
    markup: "<div id=\"hero\">Hero</div><div id=\"sibling\">Sibling</div>",
    checks: [
      {
        label: "Hero border",
        expected: "2px solid",
        run: async (page) => {
          const width = await prop(page, "#hero", "border-top-width");
          const style = await prop(page, "#hero", "border-top-style");
          return { pass: width === "2px" && style === "solid", actual: `${width} ${style}` };
        },
      },
      {
        label: "Sibling has no border",
        expected: "0px",
        run: async (page) => {
          const width = await prop(page, "#sibling", "border-top-width");
          return eq(width, "0px");
        },
      },
      {
        label: "Border depends on the id selector",
        expected: "border gone after removing id",
        run: async (page) => {
          await page.evaluate(() => document.querySelector("#hero")?.removeAttribute("id"));
          const width = await prop(page, "div", "border-top-width");
          return { pass: width === "0px", actual: width };
        },
      },
    ],
  },
  "CSS-004": {
    kind: "css",
    markup: "<h1>One</h1><h2>Two</h2><h3>Three</h3>",
    checks: [
      { label: "h1 color", expected: "purple", run: async (page) => eq(await prop(page, "h1", "color"), "rgb(128, 0, 128)") },
      { label: "h2 color", expected: "purple", run: async (page) => eq(await prop(page, "h2", "color"), "rgb(128, 0, 128)") },
      {
        label: "h3 stays unchanged",
        expected: "not purple",
        run: async (page) => {
          const color = await prop(page, "h3", "color");
          return { pass: color !== "rgb(128, 0, 128)", actual: color };
        },
      },
      {
        label: "Hidden test · both headings use the same rule color",
        hidden: true,
        expected: "same color",
        run: async (page) => eq(await prop(page, "h1", "color"), await prop(page, "h2", "color")),
      },
    ],
  },
  "CSS-005": {
    kind: "css",
    markup: "<nav><a id=\"direct\" href=\"#\">Direct</a><ul><li><a id=\"nested\" href=\"#\">Nested</a></li></ul></nav><a id=\"outside\" href=\"#\">Outside</a>",
    checks: [
      { label: "Direct link inside nav", expected: "green", run: async (page) => eq(await prop(page, "#direct", "color"), "rgb(0, 128, 0)") },
      { label: "Nested link inside nav", expected: "green", run: async (page) => eq(await prop(page, "#nested", "color"), "rgb(0, 128, 0)") },
      {
        label: "Link outside nav is unchanged",
        expected: "not green",
        run: async (page) => {
          const color = await prop(page, "#outside", "color");
          return { pass: color !== "rgb(0, 128, 0)", actual: color };
        },
      },
    ],
  },
  "CSS-006": {
    kind: "css",
    markup: "<ul class=\"menu\"><li id=\"top\">Top<ul><li id=\"nested\">Nested</li></ul></li></ul><ul id=\"other\"><li id=\"otherItem\">Other</li></ul>",
    checks: [
      {
        label: "Top-level menu item has no marker",
        expected: "none",
        run: async (page) => eq(await prop(page, "#top", "list-style-type"), "none"),
      },
      {
        label: "Nested item keeps a marker",
        expected: "not none",
        run: async (page) => {
          const value = await prop(page, "#nested", "list-style-type");
          return { pass: value !== "none", actual: value };
        },
      },
      {
        label: "Other list is unchanged",
        expected: "not none",
        run: async (page) => {
          const value = await prop(page, "#otherItem", "list-style-type");
          return { pass: value !== "none", actual: value };
        },
      },
    ],
  },
  "CSS-007": {
    kind: "css",
    markup: "<h2>Title</h2><p id=\"first\">First</p><p id=\"second\">Second</p><div>Gap</div><p id=\"afterDiv\">After div</p>",
    checks: [
      {
        label: "Paragraph immediately after h2",
        expected: "12px top padding",
        run: async (page) => eq(await prop(page, "#first", "padding-top"), "12px"),
      },
      {
        label: "Second paragraph has no top padding",
        expected: "0px",
        run: async (page) => eq(await prop(page, "#second", "padding-top"), "0px"),
      },
      {
        label: "Paragraph after an intervening div does not match",
        expected: "0px",
        run: async (page) => eq(await prop(page, "#afterDiv", "padding-top"), "0px"),
      },
    ],
  },
};

Object.assign(cssChecks, {
  "CSS-008": {
    kind: "css" as const,
    markup: '<input id="req-email" type="email" required><input id="req-text" type="text" required><input id="opt" type="text">',
    checks: [
      {
        label: "Required email outlined",
        expected: "solid 2px",
        run: async (page: Page) => {
          const style = await prop(page, "#req-email", "outline-style");
          const width = await prop(page, "#req-email", "outline-width");
          return { pass: style === "solid" && width === "2px", actual: `${width} ${style}` };
        },
      },
      {
        label: "Required text outlined",
        expected: "solid 2px",
        run: async (page: Page) => {
          const style = await prop(page, "#req-text", "outline-style");
          const width = await prop(page, "#req-text", "outline-width");
          return { pass: style === "solid" && width === "2px", actual: `${width} ${style}` };
        },
      },
      {
        label: "Optional field unchanged",
        expected: "no solid outline",
        run: async (page: Page) => {
          const style = await prop(page, "#opt", "outline-style");
          return { pass: style !== "solid", actual: style };
        },
      },
    ],
  },
  "CSS-009": {
    kind: "css" as const,
    markup: '<p class="tag" id="tag">Tag</p>',
    checks: [
      { label: "Later cascade rule wins", expected: "teal", run: async (page: Page) => eq(await prop(page, "#tag", "color"), "rgb(0, 128, 128)") },
    ],
  },
  "CSS-010": {
    kind: "css" as const,
    markup: '<main><p class="alert" id="pa">A</p></main><p id="plain">P</p><span class="alert" id="sa">S</span>',
    checks: [
      { label: "Alert paragraph in main", expected: "orange", run: async (page: Page) => eq(await prop(page, "#pa", "color"), "rgb(255, 165, 0)") },
      { label: "Plain paragraph", expected: "gray", run: async (page: Page) => eq(await prop(page, "#plain", "color"), "rgb(128, 128, 128)") },
      { label: "Alert span stays gray", expected: "gray", run: async (page: Page) => eq(await prop(page, "#sa", "color"), "rgb(128, 128, 128)") },
    ],
  },
  "CSS-011": {
    kind: "css" as const,
    markup: '<article id="art"><span id="plain">x</span><span class="note" id="note">y</span></article>',
    checks: [
      { label: "Article color", expected: "navy", run: async (page: Page) => eq(await prop(page, "#art", "color"), "rgb(0, 0, 128)") },
      { label: "Plain span inherits", expected: "navy", run: async (page: Page) => eq(await prop(page, "#plain", "color"), "rgb(0, 0, 128)") },
      { label: "Note overrides", expected: "teal", run: async (page: Page) => eq(await prop(page, "#note", "color"), "rgb(0, 128, 128)") },
    ],
  },
  "CSS-012": {
    kind: "css" as const,
    markup: '<h1 id="h">T</h1>',
    checks: [
      {
        label: "16px root scales heading",
        expected: "32px",
        run: async (page: Page) => {
          const size = await page.evaluate(() => {
            document.documentElement.style.fontSize = "16px";
            return getComputedStyle(document.querySelector("#h")!).fontSize;
          });
          return eq(size, "32px");
        },
      },
      {
        label: "18px root scales heading",
        expected: "36px",
        run: async (page: Page) => {
          const size = await page.evaluate(() => {
            document.documentElement.style.fontSize = "18px";
            return getComputedStyle(document.querySelector("#h")!).fontSize;
          });
          return eq(size, "36px");
        },
      },
      {
        label: "20px root scales heading",
        expected: "40px",
        run: async (page: Page) => {
          const size = await page.evaluate(() => {
            document.documentElement.style.fontSize = "20px";
            return getComputedStyle(document.querySelector("#h")!).fontSize;
          });
          return eq(size, "40px");
        },
      },
      {
        label: "Hidden test · heading uses root rem, not parent em",
        hidden: true,
        expected: "32px",
        run: async (page: Page) => {
          const size = await page.evaluate(() => {
            document.documentElement.style.fontSize = "16px";
            document.body.style.fontSize = "10px";
            return getComputedStyle(document.querySelector("#h")!).fontSize;
          });
          return eq(size, "32px");
        },
      },
    ],
  },
  "CSS-013": {
    kind: "css" as const,
    markup: '<button id="b">B</button>',
    checks: [
      {
        label: "12px text padding",
        expected: "12px",
        run: async (page: Page) => {
          const v = await page.evaluate(() => {
            const el = document.querySelector("#b") as HTMLElement;
            el.style.fontSize = "12px";
            return getComputedStyle(el).paddingLeft;
          });
          return eq(v, "12px");
        },
      },
      {
        label: "16px text padding",
        expected: "16px",
        run: async (page: Page) => {
          const v = await page.evaluate(() => {
            const el = document.querySelector("#b") as HTMLElement;
            el.style.fontSize = "16px";
            return getComputedStyle(el).paddingLeft;
          });
          return eq(v, "16px");
        },
      },
      {
        label: "24px text padding",
        expected: "24px",
        run: async (page: Page) => {
          const v = await page.evaluate(() => {
            const el = document.querySelector("#b") as HTMLElement;
            el.style.fontSize = "24px";
            return getComputedStyle(el).paddingLeft;
          });
          return eq(v, "24px");
        },
      },
    ],
  },
  "CSS-014": {
    kind: "css" as const,
    markup: '<p id="p">x</p>',
    checks: [
      {
        label: "12px line height",
        expected: "18px",
        run: async (page: Page) => {
          const v = await page.evaluate(() => {
            const el = document.querySelector("#p") as HTMLElement;
            el.style.fontSize = "12px";
            return getComputedStyle(el).lineHeight;
          });
          return eq(v, "18px");
        },
      },
      {
        label: "16px line height",
        expected: "24px",
        run: async (page: Page) => {
          const v = await page.evaluate(() => {
            const el = document.querySelector("#p") as HTMLElement;
            el.style.fontSize = "16px";
            return getComputedStyle(el).lineHeight;
          });
          return eq(v, "24px");
        },
      },
      {
        label: "20px line height",
        expected: "30px",
        run: async (page: Page) => {
          const v = await page.evaluate(() => {
            const el = document.querySelector("#p") as HTMLElement;
            el.style.fontSize = "20px";
            return getComputedStyle(el).lineHeight;
          });
          return eq(v, "30px");
        },
      },
    ],
  },
  "CSS-015": {
    kind: "css" as const,
    markup: '<div style="width:1200px"><p id="pw">A long sentence that should wrap inside a readable measure.</p></div><div style="width:200px"><p id="pn">A long sentence that should fit a narrow parent.</p></div>',
    checks: [
      {
        label: "Wide parent capped",
        expected: "less than 900px",
        run: async (page: Page) => {
          const width = await page.locator("#pw").evaluate((el) => el.getBoundingClientRect().width);
          return { pass: width > 200 && width < 900, actual: `${Math.round(width)}px` };
        },
      },
      {
        label: "Narrow parent fits",
        expected: "at most 200px",
        run: async (page: Page) => {
          const width = await page.locator("#pn").evaluate((el) => el.getBoundingClientRect().width);
          return { pass: width <= 200.5, actual: `${Math.round(width)}px` };
        },
      },
      {
        label: "Long tokens wrap",
        expected: "anywhere",
        run: async (page: Page) => eq(await prop(page, "#pw", "overflow-wrap"), "anywhere"),
      },
    ],
  },
  "CSS-016": {
    kind: "css" as const,
    markup: '<div dir="ltr"><div style="text-align:center"><h1 id="h">Title</h1></div></div><div dir="rtl"><h1 id="hr">Title</h1></div>',
    checks: [
      {
        label: "LTR start alignment",
        expected: "start/left",
        run: async (page: Page) => {
          const v = await prop(page, "#h", "text-align");
          return { pass: v === "start" || v === "left", actual: v };
        },
      },
      {
        label: "RTL start alignment",
        expected: "start/right",
        run: async (page: Page) => {
          const v = await prop(page, "#hr", "text-align");
          return { pass: v === "start" || v === "right", actual: v };
        },
      },
    ],
  },
  "CSS-017": {
    kind: "css" as const,
    markup: '<a id="a" href="#">Link</a>',
    checks: [
      {
        label: "Underline visible",
        expected: "underline",
        run: async (page: Page) => {
          const v = await prop(page, "#a", "text-decoration-line");
          return { pass: v.includes("underline"), actual: v };
        },
      },
      { label: "Underline offset", expected: "3px", run: async (page: Page) => eq(await prop(page, "#a", "text-underline-offset"), "3px") },
      {
        label: "Underline survives focus",
        expected: "underline on focus",
        run: async (page: Page) => {
          await page.locator("#a").focus();
          const v = await prop(page, "#a", "text-decoration-line");
          return { pass: v.includes("underline"), actual: v };
        },
      },
    ],
  },
  "CSS-018": {
    kind: "css" as const,
    markup: '<div class="card" id="c"><span id="short">hi</span><span id="long">' + "A".repeat(100) + '</span></div>',
    checks: [
      { label: "Card width", expected: "180px", run: async (page: Page) => eq(await prop(page, "#c", "width"), "180px") },
      { label: "Long token wraps", expected: "anywhere", run: async (page: Page) => eq(await prop(page, "#c", "overflow-wrap"), "anywhere") },
      {
        label: "No horizontal overflow",
        expected: "at most 180px",
        run: async (page: Page) => {
          const scrollWidth = await page.locator("#c").evaluate((el) => el.scrollWidth);
          return { pass: scrollWidth <= 181, actual: `${scrollWidth}px` };
        },
      },
    ],
  },
  "CSS-019": {
    kind: "css" as const,
    markup: '<div class="title" id="t">A very long title that should clip with an ellipsis in a narrow box</div><div class="title" id="s">Short</div>',
    checks: [
      { label: "Title width", expected: "150px", run: async (page: Page) => eq(await prop(page, "#t", "width"), "150px") },
      { label: "No wrapping", expected: "nowrap", run: async (page: Page) => eq(await prop(page, "#t", "white-space"), "nowrap") },
      { label: "Overflow hidden", expected: "hidden", run: async (page: Page) => eq(await prop(page, "#t", "overflow-x"), "hidden") },
      { label: "Ellipsis", expected: "ellipsis", run: async (page: Page) => eq(await prop(page, "#t", "text-overflow"), "ellipsis") },
    ],
  },
  "CSS-020": {
    kind: "css" as const,
    markup: '<article id="art"><h1 id="h">Title</h1><p id="p">Body text that is long enough to measure.</p></article>',
    checks: [
      {
        label: "16px root title",
        expected: "32px",
        run: async (page: Page) => {
          const v = await page.evaluate(() => {
            document.documentElement.style.fontSize = "16px";
            return getComputedStyle(document.querySelector("#h")!).fontSize;
          });
          return eq(v, "32px");
        },
      },
      {
        label: "20px root body line",
        expected: "32px",
        run: async (page: Page) => {
          const v = await page.evaluate(() => {
            document.documentElement.style.fontSize = "20px";
            return getComputedStyle(document.querySelector("#p")!).lineHeight;
          });
          return eq(v, "32px");
        },
      },
      {
        label: "Text measure",
        expected: "capped measure",
        run: async (page: Page) => {
          const capped = await page.evaluate(() => {
            document.documentElement.style.fontSize = "16px";
            const el = document.querySelector("#art")!;
            return getComputedStyle(el).maxWidth !== "none" && getComputedStyle(el).overflowWrap === "anywhere";
          });
          return { pass: capped, actual: capped ? "capped" : "not capped" };
        },
      },
    ],
  },
} as Record<string, WebSpec>);

export const WEB_SPECS: Record<string, WebSpec> = { ...htmlChecks, ...cssChecks };

export function hasWebSpec(taskId: string): boolean {
  return Boolean(WEB_SPECS[taskId]);
}

export function hiddenWebChecks(taskId: string): number {
  return WEB_SPECS[taskId]?.checks.filter((check) => check.hidden).length ?? 0;
}
