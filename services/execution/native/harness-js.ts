/** JavaScript (Bun) harness source for the JS native tasks. Runs all cases in one process. */
export const JS_HARNESS = `
import * as L from "./learner.mjs";
import fs from "node:fs";
const task = process.argv[2];
const cases = JSON.parse(fs.readFileSync(0, "utf8"));
const undef = (v) => (v === "__undefined__" ? undefined : v);
const fmtArr = (a) => "[" + Array.from(a).map((x) => (x !== null && typeof x === "object" ? JSON.stringify(x) : String(x))).join(",") + "]";
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
function fn(name) {
  if (typeof L[name] !== "function") throw new Error("export '" + name + "' is missing or not a function");
  return L[name];
}
async function run(op, args) {
  switch (op) {
    case "JS-041": return String(fn("solve")(...args));
    case "JS-042": return String(fn("solve")(...args.map(undef)));
    case "JS-043": return String(fn("solve")(...args));
    case "JS-044": return String(fn("solve")(...args));
    case "JS-045": return fmtArr(fn("solve")(...args));
    case "JS-046": return fmtArr(fn("solve")(...args));
    case "JS-047": return String(fn("solve")(...args));
    case "JS-048": return String(fn("solve")(...args));
    case "JS-049": return fmtArr(fn("solve")(...args));
    case "JS-050": return String(fn("doubleMinutes")(...args));
    case "JS-056": {
      const r = fn("solve")(...args);
      return typeof r === "number" ? r + " items" : String(r);
    }
    case "JS-057": return String(await fn("solve")(...args));
    case "JS-058": {
      const [mode, value] = args;
      const load = mode === "resolve" ? async () => value : async () => { throw new Error("failed"); };
      return String(await fn("solve")(load));
    }
    case "JS-059": {
      const [mode, a, b] = args;
      const fa = async () => {
        await wait(mode === "slowFirst" ? 25 : 0);
        if (mode === "rejectFirst") throw new Error("failed");
        return a;
      };
      const fb = async () => {
        await wait(mode === "slowSecond" ? 25 : 0);
        if (mode === "rejectSecond") throw new Error("failed");
        return b;
      };
      const r = await fn("solve")(fa, fb);
      return Array.isArray(r) ? fmtArr(r) : String(r);
    }
    case "JS-060": {
      const [terms, delays] = args;
      let shown = null;
      const load = async (t) => { await wait(delays[t] ?? 0); return t; };
      const run = fn("search")(load, (value) => { shown = value; });
      await Promise.all(terms.map((t) => run(t)));
      return String(shown);
    }
    default: throw new Error("This task has no JavaScript harness case.");
  }
}
const out = [];
for (const item of cases) {
  try {
    out.push({ ok: true, value: String(await run(task, item.args)) });
  } catch (error) {
    out.push({ ok: false, error: (error && error.message) ? error.message : String(error) });
  }
}
console.log("__ZORA_NATIVE__" + JSON.stringify(out));
`;
