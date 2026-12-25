import type { NativeSpec } from "@/services/execution/native/specs-js";

export const PHP_NATIVE_SPECS: Record<string, NativeSpec> = {
  "PHP-041": {
    lang: "php",
    op: "PHP-041",
    cases: [
      { input: "3", args: [3], expected: "6" },
      { input: "0", args: [0], expected: "0" },
      { input: '"3"', args: ["3"], expected: "TypeError" },
    ],
    hidden: [
      { args: [5], expected: "10" },
      { args: [-4], expected: "-8" },
      { args: ["4"], expected: "TypeError" },
    ],
  },
  "PHP-042": {
    lang: "php",
    op: "PHP-042",
    cases: [
      { input: "price=4", args: [{ price: 4 }], expected: "4" },
      { input: "price=0", args: [{ price: 0 }], expected: "0" },
      { input: "absent", args: [{}], expected: "9" },
    ],
    hidden: [
      { args: [{ price: 7 }], expected: "7" },
      { args: [{}], expected: "9" },
    ],
  },
  "PHP-043": {
    lang: "php",
    op: "PHP-043",
    cases: [
      { input: "note=null", args: [{ note: null }], expected: "true" },
      { input: "note=A", args: [{ note: "A" }], expected: "true" },
      { input: "missing", args: [{}], expected: "false" },
    ],
    hidden: [
      { args: [{ note: "" }], expected: "true" },
      { args: [{ other: 1 }], expected: "false" },
    ],
  },
  "PHP-044": {
    lang: "php",
    op: "PHP-044",
    cases: [
      { input: "Pencil Notebook", args: [["Pencil", "Notebook"]], expected: "Pencil,Notebook" },
      { input: "Pencil", args: [["Pencil"]], expected: "Pencil" },
      { input: "empty", args: [[]], expected: "empty text" },
    ],
    hidden: [
      { args: [["A", "B", "C"]], expected: "A,B,C" },
      { args: [[]], expected: "empty text" },
    ],
  },
  "PHP-045": {
    lang: "php",
    op: "PHP-045",
    cases: [
      { input: "A blank B", args: [["A", " ", "B"]], expected: "[A,B]" },
      { input: "blank", args: [[" "]], expected: "[]" },
      { input: '"0"', args: [["0"]], expected: '["0"]' },
    ],
    hidden: [
      { args: [["X", "", "Y", "  "]], expected: "[X,Y]" },
      { args: [[]], expected: "[]" },
    ],
  },
  "PHP-046": {
    lang: "php",
    op: "PHP-046",
    cases: [
      { input: "[4]", args: [[4]], expected: "true" },
      { input: '["4"]', args: [["4"]], expected: "false" },
      { input: "[]", args: [[]], expected: "false" },
    ],
    hidden: [
      { args: [[1, 4, 5]], expected: "true" },
      { args: [[3, 5]], expected: "false" },
    ],
  },
  "PHP-047": {
    lang: "php",
    op: "PHP-047",
    cases: [
      { input: "small", args: ["small"], expected: "3" },
      { input: "large", args: ["large"], expected: "5" },
      { input: "other", args: ["other"], expected: "0" },
    ],
    hidden: [
      { args: ["medium"], expected: "0" },
      { args: ["large"], expected: "5" },
    ],
  },
  "PHP-048": {
    lang: "php",
    op: "PHP-048",
    cases: [
      { input: "345", args: [345], expected: "3.45" },
      { input: "5", args: [5], expected: "0.05" },
      { input: "0", args: [0], expected: "0.00" },
    ],
    hidden: [
      { args: [100], expected: "1.00" },
      { args: [99], expected: "0.99" },
    ],
  },
  "PHP-049": {
    lang: "php",
    op: "PHP-049",
    cases: [
      { input: "[1] to 2", args: [[1], 2], expected: "[1] [2]" },
      { input: "[0] to 1", args: [[0], 1], expected: "[0] [1]" },
      { input: "[2] to 2", args: [[2], 2], expected: "[2] [2]" },
    ],
    hidden: [
      { args: [[2], 5], expected: "[2] [5]" },
      { args: [[3, 4], 9], expected: "[3,4] [9,4]" },
    ],
  },
  "PHP-050": {
    lang: "php",
    op: "PHP-050",
    cases: [
      { input: "10 / 3", args: [10, 3], expected: "7" },
      { input: "2 / 3", args: [2, 3], expected: "0" },
      { input: "5 / 0", args: [5, 0], expected: "5" },
    ],
    hidden: [
      { args: [8, 2], expected: "6" },
      { args: [1, 5], expected: "0" },
    ],
  },
  "PHP-051": {
    lang: "php",
    op: "PHP-051",
    cases: [
      { input: "4 / 2", args: [4, 2], expected: "2" },
      { input: "4 / 5", args: [4, 5], expected: "4" },
      { input: "4 / 0", args: [4, 0], expected: "4" },
    ],
    hidden: [
      { args: [5, 3], expected: "2" },
      { args: [1, 2], expected: "1" },
    ],
  },
  "PHP-052": {
    lang: "php",
    op: "PHP-052",
    cases: [
      { input: "cost 3", args: [3, null], expected: "3" },
      { input: "quantity 2 cost 3", args: [3, 2], expected: "6" },
      { input: "cost 0", args: [0, null], expected: "0" },
    ],
    hidden: [
      { args: [4, null], expected: "4" },
      { args: [5, 3], expected: "15" },
    ],
  },
  "PHP-053": {
    lang: "php",
    op: "PHP-053",
    cases: [
      { input: "1", args: [1], expected: "Pencil" },
      { input: "2", args: [2], expected: "null" },
      { input: "0", args: [0], expected: "null" },
    ],
    hidden: [
      { args: [1], expected: "Pencil" },
      { args: [3], expected: "null" },
    ],
  },
  "PHP-054": {
    lang: "php",
    op: "PHP-054",
    cases: [
      { input: "5", args: [5], expected: "ok" },
      { input: "0", args: [0], expected: "ok" },
      { input: "-1", args: [-1], expected: "invalid" },
    ],
    hidden: [
      { args: [100], expected: "ok" },
      { args: [-5], expected: "invalid" },
    ],
  },
  "PHP-055": {
    lang: "php",
    op: "PHP-055",
    cases: [
      { input: "[2,0,1]", args: [[2, 0, 1]], expected: "[2,1]" },
      { input: "[0]", args: [[0]], expected: "[]" },
      { input: "[]", args: [[]], expected: "[]" },
    ],
    hidden: [
      { args: [[3, 4, 0]], expected: "[3,4]" },
      { args: [[]], expected: "[]" },
    ],
  },
  "PHP-056": {
    lang: "php",
    op: "PHP-056",
    cases: [
      { input: "[1,2]", args: ["[1,2]"], expected: "2 items" },
      { input: "{}", args: ["{}"], expected: "invalid" },
      { input: "broken", args: ["broken"], expected: "invalid" },
    ],
    hidden: [
      { args: ["[]"], expected: "0 items" },
      { args: ["[1,2,3]"], expected: "3 items" },
      { args: ['"x"'], expected: "invalid" },
    ],
  },
  "PHP-057": {
    lang: "php",
    op: "PHP-057",
    cases: [
      { input: "A&B", args: ["A&B"], expected: "A&amp;B" },
      { input: "<x>", args: ["<x>"], expected: "&lt;x&gt;" },
      { input: "Pencil", args: ["Pencil"], expected: "Pencil" },
    ],
    hidden: [
      { args: ['"quoted"'], expected: "&quot;quoted&quot;" },
      { args: ["a<b"], expected: "a&lt;b" },
    ],
  },
  "PHP-058": {
    lang: "php",
    op: "PHP-058",
    cases: [
      { input: '"2"', args: ["2"], expected: "2" },
      { input: '"0"', args: ["0"], expected: "invalid" },
      { input: '"2x"', args: ["2x"], expected: "invalid" },
    ],
    hidden: [
      { args: ["9"], expected: "9" },
      { args: ["10"], expected: "invalid" },
      { args: [""], expected: "invalid" },
    ],
  },
  "PHP-059": {
    lang: "php",
    op: "PHP-059",
    cases: [
      { input: "1", args: [1], expected: "Pencil" },
      { input: "2", args: [2], expected: "Notebook" },
      { input: "4", args: [4], expected: "missing" },
    ],
    hidden: [
      { args: [3], expected: "missing" },
      { args: [1], expected: "Pencil" },
    ],
  },
  "PHP-060": {
    lang: "php",
    op: "PHP-060",
    cases: [
      { input: "add 2 then 3", args: [[["add", 2], ["add", 3]]], expected: "5" },
      { input: "add 1 then clear", args: [[["add", 1], ["clear", 0]]], expected: "0" },
      { input: "fresh session", args: [[]], expected: "0" },
    ],
    hidden: [
      { args: [[["add", 4]]], expected: "4" },
      { args: [[["add", 2], ["clear", 0], ["add", 1]]], expected: "1" },
    ],
  },
};
