/**
 * Server-side specs for the 20 JavaScript language-feature tasks (JS-041..060).
 * Cases are structured arguments for the task harness, not source-code text.
 * Hidden cases stay on the server.
 */
export type NativeCase = { input?: string; args: unknown[]; expected: string };

export type NativeSpec = {
  lang: "js" | "php" | "cs" | "rb" | "go";
  op: string;
  dom?: boolean;
  cases: NativeCase[];
  hidden: NativeCase[];
};

export const JS_NATIVE_SPECS: Record<string, NativeSpec> = {
  "JS-041": {
    lang: "js",
    op: "JS-041",
    cases: [
      { input: "0", args: [0], expected: "true" },
      { input: '"0"', args: ["0"], expected: "false" },
      { input: "false", args: [false], expected: "false" },
    ],
    hidden: [
      { args: [-0], expected: "true" },
      { args: [null], expected: "false" },
      { args: ["0.0"], expected: "false" },
    ],
  },
  "JS-042": {
    lang: "js",
    op: "JS-042",
    cases: [
      { input: "0", args: [0], expected: "0" },
      { input: "null", args: [null], expected: "15" },
      { input: "undefined", args: ["__undefined__"], expected: "15" },
    ],
    hidden: [
      { args: ["__undefined__"], expected: "15" },
      { args: [5], expected: "5" },
      { args: [null], expected: "15" },
    ],
  },
  "JS-043": {
    lang: "js",
    op: "JS-043",
    cases: [
      { input: "owner.name=Jo", args: [{ owner: { name: "Jo" } }], expected: "Jo" },
      { input: "owner=null", args: [{ owner: null }], expected: "guest" },
      { input: "no owner", args: [{}], expected: "guest" },
    ],
    hidden: [
      { args: [{ owner: { name: "Ada" } }], expected: "Ada" },
      { args: [null], expected: "guest" },
      { args: [{ owner: { name: "" } }], expected: "" },
    ],
  },
  "JS-044": {
    lang: "js",
    op: "JS-044",
    cases: [
      { input: "A 3", args: [{ title: "A", days: 3 }], expected: "A/3" },
      { input: "A missing", args: [{ title: "A" }], expected: "A/1" },
      { input: "B 0", args: [{ title: "B", days: 0 }], expected: "B/0" },
    ],
    hidden: [
      { args: [{ title: "Loop", days: 7 }], expected: "Loop/7" },
      { args: [{ title: "Desk" }], expected: "Desk/1" },
      { args: [{ title: "X", days: undefined }], expected: "X/1" },
    ],
  },
  "JS-045": {
    lang: "js",
    op: "JS-045",
    cases: [
      { input: "2 to 4", args: [{ score: 2 }, 4], expected: "[2,4]" },
      { input: "3 to 0", args: [{ score: 3 }, 0], expected: "[3,0]" },
      { input: "1 to 1", args: [{ score: 1 }, 1], expected: "[1,1]" },
    ],
    hidden: [
      { args: [{ score: 5, title: "A" }, 9], expected: "[5,9]" },
      { args: [{ score: 0 }, 10], expected: "[0,10]" },
    ],
  },
  "JS-046": {
    lang: "js",
    op: "JS-046",
    cases: [
      { input: "A B", args: [["A", "B"]], expected: "[1-A,2-B]" },
      { input: "C", args: [["C"]], expected: "[1-C]" },
      { input: "empty", args: [[]], expected: "[]" },
    ],
    hidden: [
      { args: [["X", "Y", "Z"]], expected: "[1-X,2-Y,3-Z]" },
      { args: [["One"]], expected: "[1-One]" },
    ],
  },
  "JS-047": {
    lang: "js",
    op: "JS-047",
    cases: [
      { input: "done:5 open:2", args: [[{ done: true, minutes: 5 }, { done: false, minutes: 2 }]], expected: "5" },
      { input: "open:4", args: [[{ done: false, minutes: 4 }]], expected: "0" },
      { input: "empty", args: [[]], expected: "0" },
    ],
    hidden: [
      { args: [[{ done: true, minutes: 3 }, { done: true, minutes: 4 }]], expected: "7" },
      { args: [[{ done: false, minutes: 9 }]], expected: "0" },
    ],
  },
  "JS-048": {
    lang: "js",
    op: "JS-048",
    cases: [
      { input: "1 1 2", args: [[1, 1, 2]], expected: "2" },
      { input: "0 0", args: [[0, 0]], expected: "1" },
      { input: "empty", args: [[]], expected: "0" },
    ],
    hidden: [
      { args: [[1, 2, 3, 1, 2]], expected: "3" },
      { args: [[7]], expected: "1" },
    ],
  },
  "JS-049": {
    lang: "js",
    op: "JS-049",
    cases: [
      { input: "A A B", args: [["A", "A", "B"]], expected: "[1,2,1]" },
      { input: "B A B", args: [["B", "A", "B"]], expected: "[1,1,2]" },
      { input: "A", args: [["A"]], expected: "[1]" },
    ],
    hidden: [
      { args: [["X", "Y", "X", "X"]], expected: "[1,1,2,3]" },
      { args: [[]], expected: "[]" },
    ],
  },
  "JS-050": {
    lang: "js",
    op: "JS-050",
    cases: [
      { input: "3", args: [3], expected: "6" },
      { input: "0", args: [0], expected: "0" },
      { input: "8", args: [8], expected: "16" },
    ],
    hidden: [
      { args: [12], expected: "24" },
      { args: [7], expected: "14" },
    ],
  },
  "JS-051": {
    lang: "js",
    op: "JS-051",
    dom: true,
    cases: [
      { input: "Loop", args: ["Loop"], expected: "Loop" },
      { input: "<b>Go</b>", args: ["<b>Go</b>"], expected: "literal tags visible" },
      { input: "empty", args: [""], expected: "blank heading" },
    ],
    hidden: [
      { args: ["Desk"], expected: "Desk" },
      { args: ["<i>x</i>"], expected: "literal tags visible" },
    ],
  },
  "JS-052": {
    lang: "js",
    op: "JS-052",
    dom: true,
    cases: [
      { input: "Loop Tree", args: [["Loop", "Tree"]], expected: "2 rows" },
      { input: "Loop Loop", args: [["Loop", "Loop"]], expected: "2 rows" },
      { input: "empty", args: [[]], expected: "0 rows" },
    ],
    hidden: [
      { args: [["A", "B", "C"]], expected: "3 rows" },
      { args: [["One"]], expected: "1 rows" },
    ],
  },
  "JS-053": {
    lang: "js",
    op: "JS-053",
    dom: true,
    cases: [
      { input: "3 clicks", args: [3], expected: "1" },
      { input: "1 click", args: [1], expected: "1" },
      { input: "0 clicks", args: [0], expected: "0" },
    ],
    hidden: [
      { args: [5], expected: "1" },
      { args: [2], expected: "1" },
    ],
  },
  "JS-054": {
    lang: "js",
    op: "JS-054",
    dom: true,
    cases: [
      { input: "button A", args: ["button A"], expected: "A" },
      { input: "icon in B", args: ["icon in B"], expected: "B" },
      { input: "list gap", args: ["list gap"], expected: "none" },
    ],
    hidden: [
      { args: ["button B"], expected: "B" },
      { args: ["icon in B"], expected: "B" },
      { args: ["list gap"], expected: "none" },
    ],
  },
  "JS-055": {
    lang: "js",
    op: "JS-055",
    dom: true,
    cases: [
      { input: "A and B", args: [["A", "B"]], expected: "[A,B]" },
      { input: "B", args: [["B"]], expected: "[B]" },
      { input: "neither", args: [[]], expected: "[]" },
    ],
    hidden: [
      { args: [["A"]], expected: "[A]" },
      { args: [["A", "B"]], expected: "[A,B]" },
    ],
  },
  "JS-056": {
    lang: "js",
    op: "JS-056",
    cases: [
      { input: "[1,2]", args: ["[1,2]"], expected: "2 items" },
      { input: "{}", args: ["{}"], expected: "invalid" },
      { input: "broken", args: ["broken"], expected: "invalid" },
    ],
    hidden: [
      { args: ["[]"], expected: "0 items" },
      { args: ["[1,2,3,4]"], expected: "4 items" },
      { args: ['"text"'], expected: "invalid" },
    ],
  },
  "JS-057": {
    lang: "js",
    op: "JS-057",
    cases: [
      { input: "B C enabled", args: [true, true], expected: "ACB" },
      { input: "only B", args: [true, false], expected: "AB" },
      { input: "only C", args: [false, true], expected: "AC" },
    ],
    hidden: [
      { args: [false, false], expected: "A" },
      { args: [true, true], expected: "ACB" },
    ],
  },
  "JS-058": {
    lang: "js",
    op: "JS-058",
    cases: [
      { input: "resolve Loop", args: ["resolve", "Loop"], expected: "Loop idle" },
      { input: "reject", args: ["reject", ""], expected: "error idle" },
      { input: "resolve Tree", args: ["resolve", "Tree"], expected: "Tree idle" },
    ],
    hidden: [
      { args: ["resolve", "Ada"], expected: "Ada idle" },
      { args: ["reject", ""], expected: "error idle" },
    ],
  },
  "JS-059": {
    lang: "js",
    op: "JS-059",
    cases: [
      { input: "A then B", args: ["ok", "A", "B"], expected: "[A,B]" },
      { input: "B finishes first", args: ["slowFirst", "A", "B"], expected: "[A,B]" },
      { input: "one rejects", args: ["rejectSecond", "A", "B"], expected: "failed" },
    ],
    hidden: [
      { args: ["ok", "X", "Y"], expected: "[X,Y]" },
      { args: ["rejectFirst", "Q", "R"], expected: "failed" },
      { args: ["slowSecond", "M", "N"], expected: "[M,N]" },
    ],
  },
  "JS-060": {
    lang: "js",
    op: "JS-060",
    cases: [
      { input: "A then B finishes first", args: [["A", "B"], { A: 30, B: 5 }], expected: "B" },
      { input: "A then B finishes last", args: [["A", "B"], { A: 5, B: 30 }], expected: "B" },
      { input: "A only", args: [["A"], { A: 5 }], expected: "A" },
    ],
    hidden: [
      { args: [["B", "A"], { B: 30, A: 5 }], expected: "A" },
      { args: [["B"], { B: 5 }], expected: "B" },
    ],
  },
};
