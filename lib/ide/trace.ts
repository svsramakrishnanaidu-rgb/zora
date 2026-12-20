export type Frame = {
  line: number;
  note: string;
  vars: Record<string, string | number | boolean | null>;
  array?: number[];
  highlight?: number[];
  stack: string[];
  depth: number;
  returned?: string;
};

export type Algorithm = {
  id: string;
  name: string;
  topic: string;
  input: string;
  code: string[];
  run: () => Frame[];
  compareWith?: string;
};

const MAX_FRAMES = 500;

function clamp(frames: Frame[]): Frame[] {
  return frames.length > MAX_FRAMES ? frames.slice(0, MAX_FRAMES) : frames;
}

const bubbleCode = [
  "function bubbleSort(items) {",
  "  const a = [...items];",
  "  for (let end = a.length - 1; end > 0; end -= 1) {",
  "    let swapped = false;",
  "    for (let i = 0; i < end; i += 1) {",
  "      if (a[i] > a[i + 1]) {",
  "        [a[i], a[i + 1]] = [a[i + 1], a[i]];",
  "        swapped = true;",
  "      }",
  "    }",
  "    if (!swapped) break;",
  "  }",
  "  return a;",
  "}",
];

const insertionCode = [
  "function insertionSort(items) {",
  "  const a = [...items];",
  "  for (let i = 1; i < a.length; i += 1) {",
  "    const key = a[i];",
  "    let j = i - 1;",
  "    while (j >= 0 && a[j] > key) {",
  "      a[j + 1] = a[j];",
  "      j -= 1;",
  "    }",
  "    a[j + 1] = key;",
  "  }",
  "  return a;",
  "}",
];

const bubbleTrace = (): Frame[] => {
  const a = [5, 1, 4, 2, 8];
  const frames: Frame[] = [];
  const stack = ["bubbleSort"];
  frames.push({ line: 1, note: "Copy the input so the caller keeps its array.", vars: { end: "-" }, array: [...a], stack, depth: 1 });
  for (let end = a.length - 1; end > 0; end -= 1) {
    let swapped = false;
    frames.push({ line: 3, note: `Pass with end = ${end}. Only the first ${end + 1} items can move.`, vars: { end, swapped }, array: [...a], stack, depth: 1 });
    for (let i = 0; i < end; i += 1) {
      frames.push({ line: 5, note: `Compare a[${i}] = ${a[i]} with a[${i + 1}] = ${a[i + 1]}.`, vars: { i, end, swapped }, array: [...a], highlight: [i, i + 1], stack, depth: 1 });
      if (a[i] > a[i + 1]) {
        [a[i], a[i + 1]] = [a[i + 1], a[i]];
        swapped = true;
        frames.push({ line: 6, note: `Out of order, so swap. Now a[${i}] = ${a[i]}.`, vars: { i, swapped }, array: [...a], highlight: [i, i + 1], stack, depth: 1 });
      }
    }
    frames.push({ line: 11, note: swapped ? "One more pass: a swap happened." : "No swap in this pass, so the array is sorted.", vars: { end, swapped }, array: [...a], stack, depth: 1 });
    if (!swapped) break;
  }
  frames.push({ line: 13, note: `Return the sorted array [${a.join(", ")}].`, vars: {}, array: [...a], stack, depth: 1, returned: `[${a.join(", ")}]` });
  return clamp(frames);
};

const insertionTrace = (): Frame[] => {
  const a = [5, 1, 4, 2, 8];
  const frames: Frame[] = [];
  const stack = ["insertionSort"];
  frames.push({ line: 1, note: "The left part of the array stays sorted as the loop grows.", vars: {}, array: [...a], stack, depth: 1 });
  for (let i = 1; i < a.length; i += 1) {
    const key = a[i];
    frames.push({ line: 3, note: `Take a[${i}] = ${key} as the key to place.`, vars: { i, key }, array: [...a], highlight: [i], stack, depth: 1 });
    let j = i - 1;
    while (j >= 0 && a[j] > key) {
      a[j + 1] = a[j];
      frames.push({ line: 6, note: `a[${j}] = ${a[j]} is larger than ${key}, so shift it right.`, vars: { i, j, key }, array: [...a], highlight: [j, j + 1], stack, depth: 1 });
      j -= 1;
    }
    a[j + 1] = key;
    frames.push({ line: 9, note: `Place ${key} at index ${j + 1}.`, vars: { i, j: j + 1, key }, array: [...a], highlight: [j + 1], stack, depth: 1 });
  }
  frames.push({ line: 11, note: `Return [${a.join(", ")}].`, vars: {}, array: [...a], stack, depth: 1, returned: `[${a.join(", ")}]` });
  return clamp(frames);
};

const binaryCode = [
  "function binarySearch(items, target) {",
  "  let low = 0;",
  "  let high = items.length - 1;",
  "  while (low <= high) {",
  "    const mid = low + Math.floor((high - low) / 2);",
  "    if (items[mid] === target) return mid;",
  "    if (items[mid] < target) low = mid + 1;",
  "    else high = mid - 1;",
  "  }",
  "  return -1;",
  "}",
];

const binaryTrace = (): Frame[] => {
  const items = [1, 3, 5, 7, 9, 11];
  const target = 9;
  let low = 0;
  let high = items.length - 1;
  const frames: Frame[] = [];
  const stack = ["binarySearch"];
  frames.push({ line: 1, note: `Search ${target} in a sorted array.`, vars: { target }, array: [...items], stack, depth: 1 });
  while (low <= high) {
    const mid = low + Math.floor((high - low) / 2);
    frames.push({ line: 4, note: `Window [${low}, ${high}], so mid = ${mid} and items[mid] = ${items[mid]}.`, vars: { low, high, mid, target }, array: [...items], highlight: [low, mid, high], stack, depth: 1 });
    if (items[mid] === target) {
      frames.push({ line: 5, note: `Found ${target} at index ${mid}.`, vars: { mid }, array: [...items], highlight: [mid], stack, depth: 1, returned: String(mid) });
      return frames;
    }
    if (items[mid] < target) {
      low = mid + 1;
      frames.push({ line: 6, note: `${items[mid]} is smaller than ${target}, so drop the left half.`, vars: { low, high }, array: [...items], highlight: [low, high], stack, depth: 1 });
    } else {
      high = mid - 1;
      frames.push({ line: 7, note: `${items[mid]} is larger than ${target}, so drop the right half.`, vars: { low, high }, array: [...items], highlight: [low, high], stack, depth: 1 });
    }
  }
  frames.push({ line: 9, note: "The window is empty: the value is not in the array.", vars: {}, array: [...items], stack, depth: 1, returned: "-1" });
  return clamp(frames);
};

const twoPointerCode = [
  "function pairSum(items, target) {",
  "  let left = 0;",
  "  let right = items.length - 1;",
  "  while (left < right) {",
  "    const sum = items[left] + items[right];",
  "    if (sum === target) return [left, right];",
  "    if (sum < target) left += 1;",
  "    else right -= 1;",
  "  }",
  "  return null;",
  "}",
];

const twoPointerTrace = (): Frame[] => {
  const items = [1, 2, 4, 7, 11];
  const target = 9;
  let left = 0;
  let right = items.length - 1;
  const frames: Frame[] = [];
  const stack = ["pairSum"];
  frames.push({ line: 1, note: `Sorted input, so the sum tells us which pointer to move.`, vars: { target }, array: [...items], stack, depth: 1 });
  while (left < right) {
    const sum = items[left] + items[right];
    frames.push({ line: 4, note: `${items[left]} + ${items[right]} = ${sum}.`, vars: { left, right, sum, target }, array: [...items], highlight: [left, right], stack, depth: 1 });
    if (sum === target) {
      frames.push({ line: 5, note: `Match: indices ${left} and ${right}.`, vars: { left, right, sum }, array: [...items], highlight: [left, right], stack, depth: 1, returned: `[${left}, ${right}]` });
      return frames;
    }
    if (sum < target) {
      left += 1;
      frames.push({ line: 6, note: `Sum is too small, so move the left pointer right.`, vars: { left, right, sum }, array: [...items], highlight: [left, right], stack, depth: 1 });
    } else {
      right -= 1;
      frames.push({ line: 7, note: `Sum is too large, so move the right pointer left.`, vars: { left, right, sum }, array: [...items], highlight: [left, right], stack, depth: 1 });
    }
  }
  frames.push({ line: 9, note: "No pair adds up to the target.", vars: {}, array: [...items], stack, depth: 1, returned: "null" });
  return clamp(frames);
};

const recursionCode = [
  "function factorial(n) {",
  "  if (n <= 1) return 1;",
  "  return n * factorial(n - 1);",
  "}",
  "factorial(4);",
];

const recursionTrace = (): Frame[] => {
  const frames: Frame[] = [];
  const stack: string[] = [];
  const walk = (n: number): number => {
    stack.push(`factorial(${n})`);
    frames.push({ line: 1, note: `Call factorial(${n}). The stack now holds ${stack.length} frame(s).`, vars: { n }, stack: [...stack], depth: stack.length });
    if (n <= 1) {
      frames.push({ line: 2, note: "Base case: return 1. Each waiting frame will multiply its n by this value.", vars: { n }, stack: [...stack], depth: stack.length, returned: "1" });
      stack.pop();
      return 1;
    }
    const value = n * walk(n - 1);
    frames.push({ line: 3, note: `${n} × ${value / n} = ${value}. Return ${value} to the caller.`, vars: { n, value }, stack: [...stack], depth: stack.length, returned: String(value) });
    stack.pop();
    return value;
  };
  const result = walk(4);
  frames.push({ line: 5, note: `factorial(4) = ${result}. The stack is empty again.`, vars: { result }, stack: [], depth: 0, returned: String(result) });
  return clamp(frames);
};

const bfsCode = [
  "function bfs(grid, start) {",
  "  const queue = [start];",
  "  const seen = new Set([start.key]);",
  "  while (queue.length > 0) {",
  "    const cell = queue.shift();",
  "    if (grid[cell.r][cell.c] === 'E') return cell.steps;",
  "    for (const [dr, dc] of [[1,0],[-1,0],[0,1],[0,-1]]) {",
  "      const r = cell.r + dr, c = cell.c + dc;",
  "      if (grid[r]?.[c] && grid[r][c] !== '#' && !seen.has(`${r},${c}`)) {",
  "        seen.add(`${r},${c}`);",
  "        queue.push({ r, c, steps: cell.steps + 1, key: `${r},${c}` });",
  "      }",
  "    }",
  "  }",
  "  return -1;",
  "}",
];

const bfsTrace = (): Frame[] => {
  const grid = [
    ["S", ".", "."],
    [".", "#", "."],
    [".", ".", "E"],
  ];
  const frames: Frame[] = [];
  const stack = ["bfs"];
  const seen = new Set(["0,0"]);
  const queue: { r: number; c: number; steps: number }[] = [{ r: 0, c: 0, steps: 0 }];
  frames.push({ line: 1, note: "Start at S. BFS visits cells in rings, so the first time it reaches E is the shortest path.", vars: { queue: queue.length }, stack, depth: 1 });
  while (queue.length > 0) {
    const cell = queue.shift()!;
    frames.push({ line: 4, note: `Take (${cell.r},${cell.c}) with ${cell.steps} step(s). Queue length ${queue.length}.`, vars: { r: cell.r, c: cell.c, steps: cell.steps }, stack, depth: 1 });
    if (grid[cell.r][cell.c] === "E") {
      frames.push({ line: 5, note: `Reached E in ${cell.steps} steps.`, vars: { steps: cell.steps }, stack, depth: 1, returned: String(cell.steps) });
      return frames;
    }
    for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const r = cell.r + dr;
      const c = cell.c + dc;
      if (grid[r]?.[c] && grid[r][c] !== "#" && !seen.has(`${r},${c}`)) {
        seen.add(`${r},${c}`);
        queue.push({ r, c, steps: cell.steps + 1 });
        frames.push({ line: 9, note: `Add (${r},${c}) to the queue at depth ${cell.steps + 1}.`, vars: { r, c, queued: queue.length }, stack, depth: 1 });
      }
    }
  }
  frames.push({ line: 14, note: "The queue is empty and E was never reached.", vars: {}, stack, depth: 1, returned: "-1" });
  return clamp(frames);
};

export const ALGORITHMS: Algorithm[] = [
  {
    id: "bubble-sort",
    name: "Bubble sort",
    topic: "Sorting",
    input: "[5, 1, 4, 2, 8]",
    code: bubbleCode,
    run: bubbleTrace,
    compareWith: "insertion-sort",
  },
  {
    id: "insertion-sort",
    name: "Insertion sort",
    topic: "Sorting",
    input: "[5, 1, 4, 2, 8]",
    code: insertionCode,
    run: insertionTrace,
  },
  {
    id: "binary-search",
    name: "Binary search",
    topic: "Search",
    input: "[1, 3, 5, 7, 9, 11], target 9",
    code: binaryCode,
    run: binaryTrace,
  },
  {
    id: "two-pointers",
    name: "Two pointers",
    topic: "Arrays",
    input: "[1, 2, 4, 7, 11], target 9",
    code: twoPointerCode,
    run: twoPointerTrace,
  },
  {
    id: "recursion",
    name: "Recursion stack",
    topic: "Recursion",
    input: "factorial(4)",
    code: recursionCode,
    run: recursionTrace,
  },
  {
    id: "bfs-grid",
    name: "Breadth first search",
    topic: "Graphs",
    input: "3x3 grid with one wall",
    code: bfsCode,
    run: bfsTrace,
  },
];

export function algorithmById(id: string): Algorithm | undefined {
  return ALGORITHMS.find((item) => item.id === id);
}
