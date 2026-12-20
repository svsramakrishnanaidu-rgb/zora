import { tTask } from "../types";

export default [
  tTask(
    "Check whether a list has an id",
    "Array includes tests membership without a loop.",
    "Return true when the id exists in the list.",
    "Return true when the given id is present in the id list, otherwise false.",
    "Use ids.includes(id).",
    "export function hasTicket(ids: number[], id: number): boolean",
    "export function hasTicket(ids: number[], id: number): boolean {\n  return ids.includes(id);\n}",
    "hasTicket",
    [[[[1, 2, 3], 2], true], [[[4, 5], 1], false], [[[], 7], false]],
    [[[[0], 0], true], [[[9, 8], 10], false]],
    { mustFail: ['hasTicket("1", 1);'], mustPass: ["const __b: boolean = hasTicket([1], 1);"] },
  ),
];
