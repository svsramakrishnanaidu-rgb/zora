import type { Quest } from "@/packages/shared/types";

export const DSA_QUESTS_2: Quest[] = [
  {
    id: "dsa-13",
    code: "D13",
    path: "dsa",
    world: 3,
    index: 1,
    title: { en: "Scout the trail" },
    goal: { en: "Return the first index of x in the array, or -1 when it is absent." },
    concept: {
      en: "Linear search checks one item at a time from the left and stops at the first strict match. Strict means the value and the type both match, so the string \"3\" is not the number 3. Returning the index, not the value, is what callers need. When several copies exist, the first is the answer. This scan costs O(n) time and needs no extra memory.",
    },
    hint: { en: "Scan with a for loop. Compare with === and return the index at once. Return -1 after the loop." },
    xp: 5,
    lang: "javascript",
    kind: "code",
    entry: "solve",
    signature: "solve(values, x)",
    starter: `function solve(values, x) {
  // Return the first index of x, or -1.
}
`,
    tests: [
      { args: [[1, 3, 3], 3], expected: 1 },
      { args: [[1, 2], 5], expected: -1 },
      { args: [[], 1], expected: -1 },
      { args: [[4, 4], 4], expected: 0, hidden: true },
    ],
  },
  {
    id: "dsa-14",
    code: "D14",
    path: "dsa",
    world: 3,
    index: 2,
    title: { en: "Order the gems" },
    goal: { en: "Return a new array of numbers in ascending order. Keep the input unchanged." },
    concept: {
      en: "The default sort compares values as strings, so 10 comes before 2. A numeric comparator subtracts one value from the other, and a negative result means the first goes earlier. Copy the array first, because sort changes the array in place. Sorting costs O(n log n) comparisons in the usual case and gives no guarantee of stability without more care.",
    },
    hint: { en: "Copy with spread, then pass (a, b) => a - b to sort." },
    xp: 5,
    lang: "javascript",
    kind: "code",
    entry: "solve",
    signature: "solve(values)",
    starter: `function solve(values) {
  // Return a sorted copy.
}
`,
    tests: [
      { args: [[10, 2, 1]], expected: [1, 2, 10] },
      { args: [[3, 3, 1]], expected: [1, 3, 3] },
      { args: [[]], expected: [] },
      { args: [[-1, -5]], expected: [-5, -1], hidden: true },
    ],
  },
  {
    id: "dsa-15",
    code: "D15",
    path: "dsa",
    world: 3,
    index: 3,
    title: { en: "Binary search" },
    goal: { en: "Find x in a sorted array of distinct numbers. Return its index or -1. Aim for logarithmic time." },
    concept: {
      en: "Binary search compares the middle item with x and removes half of the remaining range. Each step must move the boundary past the middle, or the loop never shrinks. Use a half open range with low and high, and a while condition that keeps them apart. At most log2(n) steps are needed, but only when the data is sorted.",
    },
    hint: { en: "Compare the middle item to x. Move low or high past the middle, never leaving it unchanged." },
    xp: 5,
    lang: "javascript",
    kind: "code",
    entry: "solve",
    signature: "solve(values, x)",
    starter: `function solve(values, x) {
  // Search the sorted array.
}
`,
    tests: [
      { args: [[1, 3, 8, 9], 8], expected: 2 },
      { args: [[1, 3, 8, 9], 1], expected: 0 },
      { args: [[1, 3, 8, 9], 5], expected: -1 },
      { args: [[2, 4], 4], expected: 1, hidden: true },
    ],
  },
  {
    id: "dsa-16",
    code: "D16",
    path: "dsa",
    world: 3,
    index: 4,
    title: { en: "First opening" },
    goal: { en: "Return the first index where x could be inserted in a sorted array, before any copies of x." },
    concept: {
      en: "Sometimes the question is not whether a value exists, but where a value belongs. This is the lower bound: the first position whose value is at least x. When the middle item is at least x, keep that middle as a possible answer and search the left half. This pattern powers autocomplete, paging and deduplication.",
    },
    hint: { en: "Keep a half open interval. When the middle value is at least x, keep mid as a possible answer." },
    xp: 5,
    lang: "javascript",
    kind: "code",
    entry: "solve",
    signature: "solve(values, x)",
    starter: `function solve(values, x) {
  // Return the first insertion position for x.
}
`,
    tests: [
      { args: [[1, 2, 2, 5], 2], expected: 1 },
      { args: [[1, 2, 2, 5], 0], expected: 0 },
      { args: [[1, 2, 2, 5], 6], expected: 4 },
      { args: [[1, 3], 3], expected: 1, hidden: true },
    ],
  },
  {
    id: "dsa-17",
    code: "D17",
    path: "dsa",
    world: 3,
    index: 5,
    title: { en: "Merge trails" },
    goal: { en: "Combine two sorted lists into one ascending array in linear time." },
    concept: {
      en: "Merging uses two pointers, one in each list. Compare the two current heads, append the smaller, and advance only that pointer. When one list runs out, append the remaining tail of the other. Each item is copied once, so the work grows with the total size. This is the core of merge sort.",
    },
    hint: { en: "Compare the two current heads. Append the smaller, advance its index, then append any tail." },
    xp: 5,
    lang: "javascript",
    kind: "code",
    entry: "solve",
    signature: "solve(left, right)",
    starter: `function solve(left, right) {
  // Merge both sorted lists.
}
`,
    tests: [
      { args: [[1, 8], [1, 2]], expected: [1, 1, 2, 8] },
      { args: [[], [1]], expected: [1] },
      { args: [[2, 3], []], expected: [2, 3] },
      { args: [[1, 2], [3, 4]], expected: [1, 2, 3, 4], hidden: true },
    ],
  },
  {
    id: "dsa-18",
    code: "D18",
    path: "dsa",
    world: 3,
    index: 6,
    title: { en: "Merge intervals" },
    goal: {
      en: "Merge overlapping or touching closed intervals and return them in start order. Touching is when one end equals the next start.",
    },
    concept: {
      en: "Sort the intervals by start first, then walk once. Keep the last merged interval and compare each new start with its end. If the new start is within reach, extend the end to the larger value. Touching counts, so a start equal to the end merges too. The sort costs O(n log n); the walk is linear.",
    },
    hint: { en: "Sort by the start. Extend the last end when the next start is within reach." },
    xp: 5,
    boss: true,
    lang: "javascript",
    kind: "code",
    entry: "solve",
    signature: "solve(intervals)",
    starter: `function solve(intervals) {
  // Merge the intervals.
}
`,
    tests: [
      { args: [[[4, 6], [1, 4], [8, 9]]], expected: [[1, 6], [8, 9]] },
      { args: [[[1, 2], [3, 4]]], expected: [[1, 2], [3, 4]] },
      { args: [[[1, 4], [2, 3]]], expected: [[1, 4]] },
      { args: [[]], expected: [] },
      { args: [[[5, 7], [1, 5]]], expected: [[1, 7]], hidden: true },
    ],
  },
  {
    id: "dsa-19",
    code: "D19",
    path: "dsa",
    world: 4,
    index: 1,
    title: { en: "Unique loot" },
    goal: { en: "Remove duplicates while keeping the first occurrence order." },
    concept: {
      en: "A Set stores one copy of each primitive value and remembers insertion order. Building a set from the list is O(n) on average. Turning it back into an array keeps the first time each value appeared. This is faster than scanning the output for every item, which costs O(n squared).",
    },
    hint: { en: "Build a Set from the array, then convert it back with Array.from." },
    xp: 5,
    lang: "javascript",
    kind: "code",
    entry: "solve",
    signature: "solve(values)",
    starter: `function solve(values) {
  // Return unique values in first seen order.
}
`,
    tests: [
      { args: [[2, 1, 2]], expected: [2, 1] },
      { args: [[]], expected: [] },
      { args: [[1, 1, 1]], expected: [1] },
      { args: [["a", "b", "a"]], expected: ["a", "b"], hidden: true },
    ],
  },
  {
    id: "dsa-20",
    code: "D20",
    path: "dsa",
    world: 4,
    index: 2,
    title: { en: "Frequency spell" },
    goal: { en: "Return the highest occurrence count of any character in a lowercase word. Return 0 for empty input." },
    concept: {
      en: "A Map counts each character once. Walk the word, raise the count for that character, then compare it with the best so far. Two passes over the map also work. The empty word is the edge case: the maximum of no counts is 0, not an error.",
    },
    hint: { en: "Use a Map to count each character and track the highest count." },
    xp: 5,
    lang: "javascript",
    kind: "code",
    entry: "solve",
    signature: "solve(word)",
    starter: `function solve(word) {
  // Return the most frequent character count.
}
`,
    tests: [
      { args: ["apple"], expected: 2 },
      { args: [""], expected: 0 },
      { args: ["a"], expected: 1 },
      { args: ["aaaab"], expected: 4, hidden: true },
    ],
  },
  {
    id: "dsa-21",
    code: "D21",
    path: "dsa",
    world: 4,
    index: 3,
    title: { en: "Undo stack" },
    goal: { en: "Process commands in order. Push each word, except undo, which removes the latest word when one exists. Return the stack." },
    concept: {
      en: "A stack is last in, first out. Array push and pop work at the same end, so they model undo exactly. The undo command is not stored; it removes the previous action. Undo on an empty stack must do nothing instead of failing. This pattern appears in editors, drawing tools and history panels.",
    },
    hint: { en: "For undo, check the stack is not empty, then pop. Otherwise push the word." },
    xp: 5,
    lang: "javascript",
    kind: "code",
    entry: "solve",
    signature: "solve(commands)",
    starter: `function solve(commands) {
  // Build the final stack.
}
`,
    tests: [
      { args: [["a", "b", "undo"]], expected: ["a"] },
      { args: [["undo"]], expected: [] },
      { args: [["a", "undo", "undo"]], expected: [] },
      { args: [["x", "y"]], expected: ["x", "y"], hidden: true },
    ],
  },
  {
    id: "dsa-22",
    code: "D22",
    path: "dsa",
    world: 4,
    index: 4,
    title: { en: "Ticket queue" },
    goal: { en: "Return the next k names from the front of a waiting list, or all of them when fewer remain." },
    concept: {
      en: "A queue is first in, first out, so the oldest entry leaves first. Slice with a start of 0 and an end of k gives that prefix. When k is larger than the list, slice returns everything without an error. Real queue services also keep the items in place until they are processed; this function only reports the next batch.",
    },
    hint: { en: "Use slice from 0 to k. The end is exclusive, so it returns at most k names." },
    xp: 5,
    lang: "javascript",
    kind: "code",
    entry: "solve",
    signature: "solve(names, k)",
    starter: `function solve(names, k) {
  // Return the next names in line.
}
`,
    tests: [
      { args: [["a", "b", "c"], 2], expected: ["a", "b"] },
      { args: [["a"], 5], expected: ["a"] },
      { args: [[], 2], expected: [] },
      { args: [["a", "b", "c"], 0], expected: [], hidden: true },
    ],
  },
  {
    id: "dsa-23",
    code: "D23",
    path: "dsa",
    world: 4,
    index: 5,
    title: { en: "Linked lanterns" },
    goal: { en: "Count the nodes in a linked list. Each node has a next pointer, and null ends the list." },
    concept: {
      en: "A linked list has no indexes, so you follow pointers one node at a time. Start at the head, add one for each node, then move the cursor to next. When the cursor becomes null, stop. Never move before counting, and never assume two or more nodes exist. The empty list is null, which must return 0.",
    },
    hint: { en: "Follow next one node at a time until the pointer is null. Count each node as you arrive." },
    xp: 5,
    lang: "javascript",
    kind: "code",
    entry: "solve",
    signature: "solve(head)",
    starter: `function solve(head) {
  // Count the nodes in the chain.
}
`,
    tests: [
      { args: [{ next: { next: null } }], expected: 2 },
      { args: [null], expected: 0 },
      { args: [{ next: null }], expected: 1 },
      { args: [{ next: { next: { next: null } } }], expected: 3, hidden: true },
    ],
  },
  {
    id: "dsa-24",
    code: "D24",
    path: "dsa",
    world: 4,
    index: 6,
    title: { en: "Bracket barrier" },
    goal: { en: "Check that a string of parentheses and square brackets is correctly nested." },
    concept: {
      en: "A stack handles nesting. Push each opening symbol. For a closer, the top of the stack must be its matching opener; if the stack is empty or the pair is wrong, the string fails at once. At the end the stack must be empty, or some opener was never closed. This is the same idea a parser uses for blocks and expressions.",
    },
    hint: { en: "Push openers. Each closer must match the last open one. Check for leftovers at the end." },
    xp: 5,
    boss: true,
    lang: "javascript",
    kind: "code",
    entry: "solve",
    signature: "solve(text)",
    starter: `function solve(text) {
  // Return true when every bracket is closed in order.
}
`,
    tests: [
      { args: ["([])"], expected: true },
      { args: ["("], expected: false },
      { args: ["([)]"], expected: false },
      { args: ["()[]"], expected: true },
      { args: [""], expected: true, hidden: true },
    ],
  },
  {
    id: "dsa-25",
    code: "D25",
    path: "dsa",
    world: 5,
    index: 1,
    title: { en: "Recursive stairs" },
    goal: { en: "Return n factorial. Zero factorial is 1. Inputs are integers from 0 to 10." },
    concept: {
      en: "Recursion needs a base case and a smaller subproblem. For factorial, the base case is 0 and the smaller problem is n minus 1. Each call waits for the next one, so a call of n builds a stack of n frames. Without the base case the calls never stop. Keep the base case first in your function.",
    },
    hint: { en: "Write the base case for 0 first. Each call multiplies n by the answer for n - 1." },
    xp: 5,
    lang: "javascript",
    kind: "code",
    entry: "solve",
    signature: "solve(n)",
    starter: `function solve(n) {
  // Compute n factorial.
}
`,
    tests: [
      { args: [5], expected: 120 },
      { args: [0], expected: 1 },
      { args: [3], expected: 6 },
      { args: [10], expected: 3628800, hidden: true },
    ],
  },
  {
    id: "dsa-26",
    code: "D26",
    path: "dsa",
    world: 5,
    index: 2,
    title: { en: "Tree height" },
    goal: { en: "Return the number of nodes on the longest root to leaf path. An absent child has height 0." },
    concept: {
      en: "Tree problems are solved by asking the same question about each child. The height of a node is one plus the larger height of its left and right subtrees. A missing child contributes nothing, so the base case returns 0. Each node is visited once, which makes the cost proportional to the node count.",
    },
    hint: { en: "For a present node, add 1 to the greater height of its left and right subtrees." },
    xp: 5,
    lang: "javascript",
    kind: "code",
    entry: "solve",
    signature: "solve(node)",
    starter: `function solve(node) {
  // Return the tree height in nodes.
}
`,
    tests: [
      { args: [{ left: { right: {} }, right: {} }], expected: 3 },
      { args: [null], expected: 0 },
      { args: [{}], expected: 1 },
      { args: [{ left: { left: {} } }], expected: 3, hidden: true },
    ],
  },
  {
    id: "dsa-27",
    code: "D27",
    path: "dsa",
    world: 5,
    index: 3,
    title: { en: "In order trail" },
    goal: { en: "List the values of a binary tree in left, root, right order. Absent children contribute nothing." },
    concept: {
      en: "In order traversal visits the left subtree, then the node value, then the right subtree. On a search tree it produces sorted values, which is why the order matters. Build a list by concatenating the results of the three steps. Nodes without a value still pass through, so read value only when it is present.",
    },
    hint: { en: "Collect left values, then node.value, then right values. Skip missing value fields." },
    xp: 5,
    lang: "javascript",
    kind: "code",
    entry: "solve",
    signature: "solve(node)",
    starter: `function solve(node) {
  // Return the in order values.
}
`,
    tests: [
      { args: [null], expected: [] },
      { args: [{ value: 1 }], expected: [1] },
      { args: [{ left: { value: 1 }, value: 2, right: { value: 4 } }], expected: [1, 2, 4] },
      { args: [{ right: { value: 2 } }], expected: [2], hidden: true },
    ],
  },
  {
    id: "dsa-28",
    code: "D28",
    path: "dsa",
    world: 5,
    index: 4,
    title: { en: "Neighbour count" },
    goal: { en: "Return the number of outgoing edges for vertex v in an adjacency list. Missing vertices have zero." },
    concept: {
      en: "An adjacency list stores, for each vertex, the array of its neighbours. The number of outgoing edges is the length of that array. Vertices with no entry are possible, so default to an empty list. Directed graphs count only the listed direction; undirected graphs list both sides.",
    },
    hint: { en: "Read graph[v], default to an empty array, and return its length." },
    xp: 5,
    lang: "javascript",
    kind: "code",
    entry: "solve",
    signature: "solve(graph, v)",
    starter: `function solve(graph, v) {
  // Count the neighbours of v.
}
`,
    tests: [
      { args: [[[1, 2], [], [1]], 0], expected: 2 },
      { args: [[[1]], 5], expected: 0 },
      { args: [[], 0], expected: 0 },
      { args: [[[1, 2, 3]], 0], expected: 3, hidden: true },
    ],
  },
  {
    id: "dsa-29",
    code: "D29",
    path: "dsa",
    world: 5,
    index: 5,
    title: { en: "Explore by depth" },
    goal: { en: "Count the distinct vertices reachable from vertex 0, including itself. An empty graph gives 0." },
    concept: {
      en: "Depth first search goes as far as it can before returning. A Set of visited vertices stops a cycle from looping forever. Start with 0 in the set, push its neighbours on a stack, and skip anything already seen. Every visited vertex is counted once, so the cost grows with vertices plus edges.",
    },
    hint: { en: "Track visited vertices in a Set. Push new neighbours onto a stack." },
    xp: 5,
    lang: "javascript",
    kind: "code",
    entry: "solve",
    signature: "solve(graph)",
    starter: `function solve(graph) {
  // Count reachable vertices from 0.
}
`,
    tests: [
      { args: [[[1], [0], []]], expected: 2 },
      { args: [[[]]], expected: 1 },
      { args: [[]], expected: 0 },
      { args: [[[1], [2], []]], expected: 3, hidden: true },
    ],
  },
  {
    id: "dsa-30",
    code: "D30",
    path: "dsa",
    world: 5,
    index: 6,
    title: { en: "Shortest escape" },
    goal: { en: "Return the fewest edges from vertex 0 to the target in an unweighted graph, or -1 when it is unreachable." },
    concept: {
      en: "Breadth first search explores by distance, so the first time it reaches a vertex, that distance is the shortest. Keep a queue and record distance when a vertex enters the queue, not when it leaves. The start has distance 0. If the queue empties without the target, no path exists.",
    },
    hint: { en: "Use a queue. Mark distance when a vertex first enters the queue." },
    xp: 5,
    boss: true,
    lang: "javascript",
    kind: "code",
    entry: "solve",
    signature: "solve(graph, target)",
    starter: `function solve(graph, target) {
  // Return the shortest edge count, or -1.
}
`,
    tests: [
      { args: [[[1, 2], [3], [3], []], 3], expected: 2 },
      { args: [[[1, 2], [3], [3], []], 0], expected: 0 },
      { args: [[[1], [2], []], 2], expected: 2 },
      { args: [[[1], [], [1]], 2], expected: -1, hidden: true },
    ],
  },
  {
    id: "dsa-31",
    code: "D31",
    path: "dsa",
    world: 6,
    index: 1,
    title: { en: "Bit crystals" },
    goal: { en: "Count the set bits in a nonnegative integer below 65536." },
    concept: {
      en: "Numbers are stored as bits. The lowest bit is n & 1, and shifting right by one removes it. Repeat until the number is zero and count each 1. A faster trick clears the lowest set bit with n & (n - 1), which skips zero bits. Both methods visit at most the bit width.",
    },
    hint: { en: "Add n & 1 to a counter, then shift n right by one bit, until n is 0." },
    xp: 5,
    lang: "javascript",
    kind: "code",
    entry: "solve",
    signature: "solve(n)",
    starter: `function solve(n) {
  // Count the 1 bits.
}
`,
    tests: [
      { args: [13], expected: 3 },
      { args: [0], expected: 0 },
      { args: [255], expected: 8 },
      { args: [65535], expected: 16, hidden: true },
    ],
  },
  {
    id: "dsa-32",
    code: "D32",
    path: "dsa",
    world: 6,
    index: 2,
    title: { en: "Heap inspector" },
    goal: { en: "Return true when every parent in a zero based array is at most its children, so the array is a min heap. An empty array passes." },
    concept: {
      en: "A binary heap is stored in a flat array. A child at index i has parent floor((i - 1) / 2). The min heap property says each parent is at most both children. Check every index from 1 upward against its parent, which covers each edge exactly once. One failing pair is enough to fail.",
    },
    hint: { en: "For each i above 0, compare values[i] with values[parent]. Return false on the first breach." },
    xp: 5,
    lang: "javascript",
    kind: "code",
    entry: "solve",
    signature: "solve(values)",
    starter: `function solve(values) {
  // Check the min heap property.
}
`,
    tests: [
      { args: [[1, 2, 3, 4]], expected: true },
      { args: [[1, 3, 2]], expected: true },
      { args: [[2, 1]], expected: false },
      { args: [[]], expected: true, hidden: true },
    ],
  },
  {
    id: "dsa-33",
    code: "D33",
    path: "dsa",
    world: 6,
    index: 3,
    title: { en: "Greedy meetings" },
    goal: { en: "Find the largest count of non overlapping meetings. A meeting is [start, end]. End times may equal the next start." },
    concept: {
      en: "Choosing the meeting that ends earliest leaves the most room for others, which is why the greedy choice is correct here. Sort by end time, keep the last finish, and take each meeting that starts at or after it. Treating an equal start and end as compatible is what the boundary allows. The sort dominates the cost.",
    },
    hint: { en: "Sort by finishing time. Pick each meeting that starts at or after the previous finish." },
    xp: 5,
    lang: "javascript",
    kind: "code",
    entry: "solve",
    signature: "solve(meetings)",
    starter: `function solve(meetings) {
  // Return the most meetings you can attend.
}
`,
    tests: [
      { args: [[[1, 5], [2, 3], [3, 4]]], expected: 2 },
      { args: [[[1, 2], [3, 4]]], expected: 2 },
      { args: [[[1, 3], [2, 4]]], expected: 1 },
      { args: [[]], expected: 0, hidden: true },
    ],
  },
  {
    id: "dsa-34",
    code: "D34",
    path: "dsa",
    world: 6,
    index: 4,
    title: { en: "Branching paths" },
    goal: { en: "Return every binary string of length n in ascending order. For n equal to 0, return the empty string." },
    concept: {
      en: "Each position doubles the number of strings, so length n has 2 to the n results. Build them from shorter strings: take the list for n minus 1 and prefix each entry with 0, then with 1. That order is already ascending. The base case is a list that holds one empty string.",
    },
    hint: { en: "Build from n - 1. Prefix one copy with 0 and another with 1, then join the lists." },
    xp: 5,
    lang: "javascript",
    kind: "code",
    entry: "solve",
    signature: "solve(n)",
    starter: `function solve(n) {
  // Return all binary strings of length n.
}
`,
    tests: [
      { args: [2], expected: ["00", "01", "10", "11"] },
      { args: [0], expected: [""] },
      { args: [1], expected: ["0", "1"] },
      { args: [3], expected: ["000", "001", "010", "011", "100", "101", "110", "111"], hidden: true },
    ],
  },
  {
    id: "dsa-35",
    code: "D35",
    path: "dsa",
    world: 6,
    index: 5,
    title: { en: "Steps to the summit" },
    goal: { en: "Count the ways to climb n stairs with moves of 1 or 2 steps. There is one way to climb 0 steps." },
    concept: {
      en: "The last move was either one step or two, so the answer for n is the sum of the answers for n minus 1 and n minus 2. Keep only the previous two results and advance, which uses constant memory. This is the simplest dynamic programming state, and the same recurrence describes many counting problems.",
    },
    hint: { en: "Keep the previous two answers. Advance one step at a time." },
    xp: 5,
    lang: "javascript",
    kind: "code",
    entry: "solve",
    signature: "solve(n)",
    starter: `function solve(n) {
  // Count the ways up the stairs.
}
`,
    tests: [
      { args: [5], expected: 8 },
      { args: [0], expected: 1 },
      { args: [2], expected: 2 },
      { args: [10], expected: 89, hidden: true },
    ],
  },
  {
    id: "dsa-36",
    code: "D36",
    path: "dsa",
    world: 6,
    index: 6,
    title: { en: "The coin vault" },
    goal: { en: "Find the minimum number of coins needed for the amount, or -1 when it cannot be made. You have unlimited coins." },
    concept: {
      en: "Set dp[0] to 0 and every other sum to infinity. For each sum, try adding one coin to a smaller sum that is already reachable, and keep the smallest count. Fill sums in increasing order so every smaller answer exists. Greedy is not safe here: coins of 4, 1, 1 take three coins for 6 while 3 and 3 take two.",
    },
    hint: { en: "Let dp[0] = 0. For each sum, try adding one coin to an already reachable smaller sum." },
    xp: 5,
    boss: true,
    lang: "javascript",
    kind: "code",
    entry: "solve",
    signature: "solve(coins, amount)",
    starter: `function solve(coins, amount) {
  // Return the fewest coins, or -1.
}
`,
    tests: [
      { args: [[1, 3, 4], 6], expected: 2 },
      { args: [[2], 3], expected: -1 },
      { args: [[1], 0], expected: 0 },
      { args: [[5, 2], 11], expected: 4 },
      { args: [[4, 1, 1], 6], expected: 3, hidden: true },
    ],
  },
];
