/**
 * Authoring check. Runs a reference solution for every code quest and
 * confirms the stored expected values match. Not imported by the app.
 * Usage: bun tests/unit/verify-quests.ts
 */
import { QUESTS } from "@/packages/curriculum/quests/index";
import { QUEST_META } from "@/packages/curriculum/quests/meta";

type Fn = (...args: unknown[]) => unknown;

const references: Record<string, Fn> = {
  "dsa-02": (c, b) => Number(c) + Number(b),
  "dsa-03": (level) => Number(level) >= 5,
  "dsa-04": (n) => {
    let total = 0;
    for (let i = 1; i <= Number(n); i += 1) total += i;
    return total;
  },
  "dsa-05": (items) => {
    const list = items as unknown[];
    return list.length === 0 ? null : list[list.length - 1];
  },
  "dsa-06": (scores) => (scores as number[]).filter((value) => value % 2 === 0).length,
  "dsa-07": (values) => Math.max(...(values as number[])),
  "dsa-08": (text) => [...String(text)].reverse().join(""),
  "dsa-09": (text) => {
    const value = String(text);
    return value === [...value].reverse().join("");
  },
  "dsa-10": (values) => {
    let sum = 0;
    return (values as number[]).map((value) => {
      sum += value;
      return sum;
    });
  },
  "dsa-11": (values, k) => {
    const list = values as number[];
    const size = Number(k);
    let window = list.slice(0, size).reduce((a, b) => a + b, 0);
    let best = window;
    for (let i = size; i < list.length; i += 1) {
      window += list[i] - list[i - size];
      best = Math.max(best, window);
    }
    return best;
  },
  "dsa-12": (values, target) => {
    const list = values as number[];
    const wanted = Number(target);
    const seen = new Map<number, number>();
    for (let i = 0; i < list.length; i += 1) {
      const need = wanted - list[i];
      if (seen.has(need)) return [seen.get(need), i];
      seen.set(list[i], i);
    }
    return [];
  },
  "dsa-13": (values, x) => {
    const list = values as unknown[];
    for (let i = 0; i < list.length; i += 1) if (list[i] === x) return i;
    return -1;
  },
  "dsa-14": (values) => [...(values as number[])].sort((a, b) => a - b),
  "dsa-15": (values, x) => {
    const list = values as number[];
    let low = 0;
    let high = list.length - 1;
    while (low <= high) {
      const mid = (low + high) >> 1;
      if (list[mid] === x) return mid;
      if (list[mid] < (x as number)) low = mid + 1;
      else high = mid - 1;
    }
    return -1;
  },
  "dsa-16": (values, x) => {
    const list = values as number[];
    let low = 0;
    let high = list.length;
    while (low < high) {
      const mid = (low + high) >> 1;
      if (list[mid] < (x as number)) low = mid + 1;
      else high = mid;
    }
    return low;
  },
  "dsa-17": (left, right) => {
    const a = left as number[];
    const b = right as number[];
    const out: number[] = [];
    let i = 0;
    let j = 0;
    while (i < a.length && j < b.length) out.push(a[i] <= b[j] ? a[i++] : b[j++]);
    while (i < a.length) out.push(a[i++]);
    while (j < b.length) out.push(b[j++]);
    return out;
  },
  "dsa-18": (intervals) => {
    const list = [...(intervals as number[][])].sort((a, b) => a[0] - b[0]);
    const out: number[][] = [];
    for (const [start, end] of list) {
      const last = out[out.length - 1];
      if (last && start <= last[1]) last[1] = Math.max(last[1], end);
      else out.push([start, end]);
    }
    return out;
  },
  "dsa-19": (values) => Array.from(new Set(values as unknown[])),
  "dsa-20": (word) => {
    const counts = new Map<string, number>();
    let best = 0;
    for (const char of String(word)) {
      const next = (counts.get(char) ?? 0) + 1;
      counts.set(char, next);
      best = Math.max(best, next);
    }
    return best;
  },
  "dsa-21": (commands) => {
    const stack: unknown[] = [];
    for (const command of commands as string[]) {
      if (command === "undo") stack.pop();
      else stack.push(command);
    }
    return stack;
  },
  "dsa-22": (names, k) => (names as unknown[]).slice(0, Number(k)),
  "dsa-23": (head) => {
    let count = 0;
    let node = head as { next?: unknown } | null;
    while (node) {
      count += 1;
      node = node.next as { next?: unknown } | null;
    }
    return count;
  },
  "dsa-24": (text) => {
    const pairs: Record<string, string> = { ")": "(", "]": "[" };
    const stack: string[] = [];
    for (const char of String(text)) {
      if (char === "(" || char === "[") stack.push(char);
      else if (char in pairs) {
        if (stack.pop() !== pairs[char]) return false;
      }
    }
    return stack.length === 0;
  },
  "dsa-25": (n) => {
    const value = Number(n);
    return value <= 1 ? 1 : value * (references["dsa-25"](value - 1) as number);
  },
  "dsa-26": (node) => {
    if (!node) return 0;
    const item = node as { left?: unknown; right?: unknown };
    return 1 + Math.max(references["dsa-26"](item.left) as number, references["dsa-26"](item.right) as number);
  },
  "dsa-27": (node) => {
    if (!node) return [];
    const item = node as { left?: unknown; right?: unknown; value?: number };
    const out: number[] = [];
    out.push(...(references["dsa-27"](item.left) as number[]));
    if (typeof item.value === "number") out.push(item.value);
    out.push(...(references["dsa-27"](item.right) as number[]));
    return out;
  },
  "dsa-28": (graph, v) => ((graph as number[][])[Number(v)] ?? []).length,
  "dsa-29": (graph) => {
    const g = graph as number[][];
    if (g.length === 0) return 0;
    const seen = new Set<number>([0]);
    const stack = [0];
    while (stack.length) {
      const node = stack.pop() as number;
      for (const next of g[node] ?? []) {
        if (!seen.has(next)) {
          seen.add(next);
          stack.push(next);
        }
      }
    }
    return seen.size;
  },
  "dsa-30": (graph, target) => {
    const g = graph as number[][];
    const goal = Number(target);
    if (g.length === 0) return -1;
    const distance = new Map<number, number>([[0, 0]]);
    const queue = [0];
    while (queue.length) {
      const node = queue.shift() as number;
      if (node === goal) return distance.get(node) as number;
      for (const next of g[node] ?? []) {
        if (!distance.has(next)) {
          distance.set(next, (distance.get(node) as number) + 1);
          queue.push(next);
        }
      }
    }
    return -1;
  },
  "dsa-31": (n) => {
    let value = Number(n);
    let count = 0;
    while (value > 0) {
      count += value & 1;
      value >>= 1;
    }
    return count;
  },
  "dsa-32": (values) => {
    const list = values as number[];
    for (let i = 1; i < list.length; i += 1) {
      if (list[i] < list[(i - 1) >> 1]) return false;
    }
    return true;
  },
  "dsa-33": (meetings) => {
    const list = [...(meetings as number[][])].sort((a, b) => a[1] - b[1]);
    let count = 0;
    let finish = -Infinity;
    for (const [start, end] of list) {
      if (start >= finish) {
        count += 1;
        finish = end;
      }
    }
    return count;
  },
  "dsa-34": (n) => {
    const size = Number(n);
    if (size === 0) return [""];
    const shorter = references["dsa-34"](size - 1) as string[];
    return [...shorter.map((s) => `0${s}`), ...shorter.map((s) => `1${s}`)];
  },
  "dsa-35": (n) => {
    let a = 1;
    let b = 1;
    for (let i = 2; i <= Number(n); i += 1) {
      const next = a + b;
      a = b;
      b = next;
    }
    return Number(n) === 0 ? 1 : b;
  },
  "dsa-36": (coins, amount) => {
    const list = coins as number[];
    const total = Number(amount);
    const dp = new Array<number>(total + 1).fill(Infinity);
    dp[0] = 0;
    for (let sum = 1; sum <= total; sum += 1) {
      for (const coin of list) {
        if (coin <= sum && dp[sum - coin] + 1 < dp[sum]) dp[sum] = dp[sum - coin] + 1;
      }
    }
    return dp[total] === Infinity ? -1 : dp[total];
  },
  "fs-13": (name) => `Welcome, ${String(name)}`,
  "fs-14": (query) => String(query).trim().toLowerCase(),
  "fs-15": (count) => Math.min(Number(count) + 1, 10),
  "fs-16": (checked) => !checked,
  "fs-17": (task) => (task as { title?: string }).title || "Untitled",
  "fs-18": (task) => ({ ...(task as object), done: true }),
  "fs-19": (tasks) => (tasks as { title: string }[]).map((task) => task.title),
  "fs-20": (tasks) => (tasks as { done: boolean }[]).filter((task) => task.done === false),
  "fs-21": (record) => JSON.stringify(record),
  "fs-22": (json) => (JSON.parse(String(json)) as { tasks: unknown[] }).tasks,
  "fs-23": (items, page, size) => (items as unknown[]).slice((Number(page) - 1) * Number(size), Number(page) * Number(size)),
  "fs-24": (tasks) => Object.fromEntries((tasks as { id: number; title: string }[]).map((task) => [task.id, task.title])),
  "fs-25": (method) => (method === "GET" ? "list" : method === "POST" ? "create" : "reject"),
  "fs-26": (title) => typeof title === "string" && title.trim().length >= 1 && title.trim().length <= 80,
  "fs-27": (signedIn, valid) => (!signedIn ? 401 : valid ? 201 : 400),
  "fs-28": (records, userId) => (records as { owner: unknown }[]).filter((record) => record.owner === userId),
  "fs-29": (ids, id) => ((ids as unknown[]).includes(id) ? [...(ids as unknown[])] : [...(ids as unknown[]), id]),
  "fs-30": (rows, id, owner) =>
    (rows as { id: unknown; owner: unknown }[]).filter((row) => row.id !== id || row.owner !== owner),
  "fs-31": (title, priority) => ({ title: String(title).trim(), priority: Number(priority) }),
  "fs-32": (titles, query) => {
    const key = String(query).toLowerCase();
    return (titles as string[]).filter((title) => title.toLowerCase().includes(key));
  },
  "fs-33": (tasks) => [...(tasks as { priority: number }[])].sort((a, b) => a.priority - b.priority),
  "fs-34": (ids, names) => (ids as (string | number)[]).map((id) => (names as Record<string, string>)[id] ?? "Guest"),
  "fs-35": (done, total) => (Number(total) === 0 ? 0 : Math.round((Number(done) / Number(total)) * 100)),
  "fs-36": (tasks) =>
    (tasks as { title: string; priority: number; done: boolean }[])
      .filter((task) => !task.done)
      .sort((a, b) => a.priority - b.priority)
      .map((task) => task.title),
};

function stable(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stable).join(",")}]`;
  if (value && typeof value === "object") {
    const record = value as Record<string, unknown>;
    return `{${Object.keys(record)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${stable(record[key])}`)
      .join(",")}}`;
  }
  return JSON.stringify(value) ?? "undefined";
}

let failures = 0;

const metaMatches =
  QUEST_META.length === QUESTS.length &&
  QUESTS.every((quest, index) => {
    const meta = QUEST_META[index];
    return (
      meta.id === quest.id &&
      meta.path === quest.path &&
      meta.world === quest.world &&
      meta.index === quest.index &&
      meta.xp === quest.xp &&
      meta.boss === Boolean(quest.boss)
    );
  });
if (!metaMatches) {
  console.error("FAIL packages/curriculum/quests/meta.ts is out of sync with packages/curriculum/quests");
  failures += 1;
}

for (const quest of QUESTS) {
  if (quest.kind !== "code") continue;
  const reference = references[quest.id];
  if (!reference) {
    console.log(`SKIP ${quest.code}: no reference yet`);
    failures += 1;
    continue;
  }
  for (const [index, test] of quest.tests.entries()) {
    let actual: unknown;
    try {
      actual = reference(...test.args);
    } catch (error) {
      console.log(`FAIL ${quest.code} case ${index + 1}: reference threw ${String(error)}`);
      failures += 1;
      continue;
    }
    const expected = stable(test.expected);
    const got = stable(actual);
    if (expected !== got) {
      console.log(`FAIL ${quest.code} case ${index + 1}: expected ${expected}, reference gave ${got}`);
      failures += 1;
    }
  }
  console.log(`OK   ${quest.code} ${String(quest.title.en)} (${quest.tests.length} cases)`);
}

if (failures > 0) {
  console.error(`\n${failures} problem(s) found.`);
  process.exit(1);
}
console.log("\nEvery code quest expectation matches its reference solution.");
