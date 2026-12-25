import type { NativeSpec } from "@/services/execution/native/specs-js";

export const GO_NATIVE_SPECS: Record<string, NativeSpec> = {
  "GO-041": {
    lang: "go",
    op: "GO-041",
    cases: [
      { input: "2 3", args: [[2, 3]], expected: "5" },
      { input: "0", args: [[0]], expected: "0" },
      { input: "empty", args: [[]], expected: "0" },
    ],
    hidden: [
      { args: [[4, 5, 6]], expected: "15" },
      { args: [[-2, 2]], expected: "0" },
    ],
  },
  "GO-042": {
    lang: "go",
    op: "GO-042",
    cases: [
      { input: "Box", args: ["Box"], expected: "3" },
      { input: "é", args: ["é"], expected: "2" },
      { input: "empty", args: [""], expected: "0" },
    ],
    hidden: [
      { args: ["Desk"], expected: "4" },
      { args: ["😀"], expected: "4" },
    ],
  },
  "GO-043": {
    lang: "go",
    op: "GO-043",
    cases: [
      { input: "é", args: ["é"], expected: "1" },
      { input: "Go", args: ["Go"], expected: "2" },
      { input: "empty", args: [""], expected: "0" },
    ],
    hidden: [
      { args: ["héllo"], expected: "5" },
      { args: ["🙂"], expected: "1" },
    ],
  },
  "GO-044": {
    lang: "go",
    op: "GO-044",
    cases: [
      { input: "[1,2] to 8", args: [[1, 2], 8], expected: "[1,8]" },
      { input: "[0,0] to 1", args: [[0, 0], 1], expected: "[0,1]" },
      { input: "[4,5] to 4", args: [[4, 5], 4], expected: "[4,4]" },
    ],
    hidden: [
      { args: [[3, 9], 7], expected: "[3,7]" },
      { args: [[2, 2], 0], expected: "[2,0]" },
    ],
  },
  "GO-045": {
    lang: "go",
    op: "GO-045",
    cases: [
      { input: "[2,3,4]", args: [[2, 3, 4]], expected: "[2,3]" },
      { input: "[8]", args: [[8]], expected: "[8]" },
      { input: "[]", args: [[]], expected: "[]" },
    ],
    hidden: [
      { args: [[1, 2]], expected: "[1,2]" },
      { args: [[5, 6, 7, 8]], expected: "[5,6]" },
    ],
  },
  "GO-046": {
    lang: "go",
    op: "GO-046",
    cases: [
      { input: "[A,B] add C", args: [["A", "B"], "C"], expected: "3" },
      { input: "[] add A", args: [[], "A"], expected: "1" },
      { input: "[A] add A", args: [["A"], "A"], expected: "2" },
    ],
    hidden: [
      { args: [["X"], "Y"], expected: "2" },
      { args: [[], "Z"], expected: "1" },
    ],
  },
  "GO-047": {
    lang: "go",
    op: "GO-047",
    cases: [
      { input: "stored 0", args: [[[2, 0]], 2], expected: "found 0" },
      { input: "stored 3", args: [[[2, 3]], 2], expected: "found 3" },
      { input: "absent", args: [[[2, 0]], 9], expected: "missing" },
    ],
    hidden: [
      { args: [[[1, 7]], 1], expected: "found 7" },
      { args: [[], 5], expected: "missing" },
    ],
  },
  "GO-048": {
    lang: "go",
    op: "GO-048",
    cases: [
      { input: "7", args: [7], expected: '{"id":7}' },
      { input: "0", args: [0], expected: '{"id":0}' },
      { input: "12", args: [12], expected: '{"id":12}' },
    ],
    hidden: [
      { args: [3], expected: '{"id":3}' },
      { args: [99], expected: '{"id":99}' },
    ],
  },
  "GO-049": {
    lang: "go",
    op: "GO-049",
    cases: [
      { input: "2", args: [2], expected: "3" },
      { input: "0", args: [0], expected: "1" },
      { input: "nil", args: [null], expected: "missing" },
    ],
    hidden: [
      { args: [9], expected: "10" },
      { args: [null], expected: "missing" },
    ],
  },
  "GO-050": {
    lang: "go",
    op: "GO-050",
    cases: [
      { input: "7 / 3", args: [7, 3], expected: "[2,1]" },
      { input: "8 / 4", args: [8, 4], expected: "[2,0]" },
      { input: "0 / 2", args: [0, 2], expected: "[0,0]" },
    ],
    hidden: [
      { args: [9, 4], expected: "[2,1]" },
      { args: [5, 5], expected: "[1,0]" },
    ],
  },
  "GO-051": {
    lang: "go",
    op: "GO-051",
    cases: [
      { input: "2", args: [2], expected: "ok" },
      { input: "0", args: [0], expected: "error" },
      { input: "-4", args: [-4], expected: "error" },
    ],
    hidden: [
      { args: [1], expected: "ok" },
      { args: [-1], expected: "error" },
    ],
  },
  "GO-052": {
    lang: "go",
    op: "GO-052",
    cases: [
      { input: "2 8", args: [2, 8], expected: "6" },
      { input: "4 1", args: [4, 1], expected: "3" },
      { input: "0 0", args: [0, 0], expected: "0" },
    ],
    hidden: [
      { args: [10, 3], expected: "7" },
      { args: [5, 5], expected: "0" },
    ],
  },
  "GO-053": {
    lang: "go",
    op: "GO-053",
    cases: [
      { input: "local", args: ["local"], expected: "ready" },
      { input: "remote", args: ["remote"], expected: "waiting" },
      { input: "local again", args: ["local again"], expected: "ready" },
    ],
    hidden: [
      { args: ["remote"], expected: "waiting" },
      { args: ["local"], expected: "ready" },
    ],
  },
  "GO-054": {
    lang: "go",
    op: "GO-054",
    cases: [
      { input: "A B C", args: ["ABC"], expected: "CBA" },
      { input: "A", args: ["A"], expected: "A" },
      { input: "none", args: [""], expected: "" },
    ],
    hidden: [
      { args: ["XY"], expected: "YX" },
      { args: [""], expected: "" },
    ],
  },
  "GO-055": {
    lang: "go",
    op: "GO-055",
    cases: [
      { input: "A blank B", args: ["A\n\nB"], expected: "2" },
      { input: "blank only", args: ["\n\n"], expected: "0" },
      { input: "empty file", args: [""], expected: "0" },
    ],
    hidden: [
      { args: ["A\nB\nC"], expected: "3" },
      { args: ["\n\n\n"], expected: "0" },
    ],
  },
  "GO-056": {
    lang: "go",
    op: "GO-056",
    cases: [
      { input: "[2,3]", args: [[2, 3]], expected: "13" },
      { input: "[4]", args: [[4]], expected: "16" },
      { input: "[]", args: [[]], expected: "0" },
    ],
    hidden: [
      { args: [[5]], expected: "25" },
      { args: [[1, 2]], expected: "5" },
    ],
  },
  "GO-057": {
    lang: "go",
    op: "GO-057",
    cases: [
      { input: "[1,2,3]", args: [[1, 2, 3]], expected: "6" },
      { input: "[0]", args: [[0]], expected: "0" },
      { input: "[]", args: [[]], expected: "0" },
    ],
    hidden: [
      { args: [[4, 5]], expected: "9" },
      { args: [[7]], expected: "7" },
    ],
  },
  "GO-058": {
    lang: "go",
    op: "GO-058",
    cases: [
      { input: "buffer 5", args: ["buffer", 5], expected: "5" },
      { input: "buffer 0", args: ["buffer", 0], expected: "0" },
      { input: "empty buffer", args: ["empty", 0], expected: "idle" },
    ],
    hidden: [
      { args: ["buffer", 9], expected: "9" },
      { args: ["empty", 0], expected: "idle" },
    ],
  },
  "GO-059": {
    lang: "go",
    op: "GO-059",
    cases: [
      { input: "cancel after 1 of 3", args: ["cancel", 3, 1], expected: "1" },
      { input: "pre-canceled", args: ["pre", 3, 0], expected: "0" },
      { input: "no cancel for 2", args: ["none", 2, 0], expected: "2" },
    ],
    hidden: [
      { args: ["cancel", 4, 2], expected: "2" },
      { args: ["none", 0, 0], expected: "0" },
      { args: ["pre", 5, 0], expected: "0" },
    ],
  },
  "GO-060": {
    lang: "go",
    op: "GO-060",
    cases: [
      { input: "GET /parcel", args: ["GET", "/parcel"], expected: "200" },
      { input: "POST /parcel", args: ["POST", "/parcel"], expected: "405" },
      { input: "GET /other", args: ["GET", "/other"], expected: "404" },
    ],
    hidden: [
      { args: ["DELETE", "/parcel"], expected: "405" },
      { args: ["POST", "/other"], expected: "404" },
    ],
  },
};
