import type { Quest } from "@/packages/shared/types";

export const FULLSTACK_QUESTS_2: Quest[] = [
  {
    id: "fs-13",
    code: "W13",
    path: "fullstack",
    world: 3,
    index: 1,
    title: { en: "Welcome message" },
    goal: { en: "Return Welcome, followed by a space and the learner name. Keep the comma." },
    concept: {
      en: "The plus operator joins a string and another value into one new string. The exact text matters, because a sentence on a page is read by people and tested by software. A comma and one space sit before the name, and nothing follows it. Empty names still produce the greeting, which the checker tests.",
    },
    hint: { en: "Return a quoted string plus the name, with a comma and one space before it." },
    xp: 5,
    lang: "javascript",
    kind: "code",
    entry: "solve",
    signature: "solve(name)",
    starter: `function solve(name) {
  // Return the greeting.
}
`,
    tests: [
      { args: ["Zeo"], expected: "Welcome, Zeo" },
      { args: [""], expected: "Welcome, " },
      { args: ["Asha"], expected: "Welcome, Asha" },
      { args: ["Ravi Kumar"], expected: "Welcome, Ravi Kumar", hidden: true },
    ],
  },
  {
    id: "fs-14",
    code: "W14",
    path: "fullstack",
    world: 3,
    index: 2,
    title: { en: "Clean input" },
    goal: { en: "Remove surrounding spaces and return a lowercase query." },
    concept: {
      en: "People type stray spaces and capital letters, so a search box normalises the query before it is used. trim removes whitespace at both ends and toLowerCase changes case. Neither changes the middle of the string. Chain them in the order you read them. This is the first step of almost every search feature.",
    },
    hint: { en: "Chain trim() and toLowerCase() on the string." },
    xp: 5,
    lang: "javascript",
    kind: "code",
    entry: "solve",
    signature: "solve(query)",
    starter: `function solve(query) {
  // Normalise the search text.
}
`,
    tests: [
      { args: [" MAP "], expected: "map" },
      { args: ["Ok"], expected: "ok" },
      { args: [""], expected: "" },
      { args: ["  Two Words  "], expected: "two words", hidden: true },
    ],
  },
  {
    id: "fs-15",
    code: "W15",
    path: "fullstack",
    world: 3,
    index: 3,
    title: { en: "Click counter" },
    goal: { en: "Return the new count after one click. Stop at 10. The input is between 0 and 10." },
    concept: {
      en: "A counter stores state and changes it on an event. The cap tells users the limit instead of letting the number run away. Math.min picks the smaller of two values, so the result can never pass 10. The same idea protects pagination and retry counters.",
    },
    hint: { en: "Use Math.min to clamp the incremented value." },
    xp: 5,
    lang: "javascript",
    kind: "code",
    entry: "solve",
    signature: "solve(count)",
    starter: `function solve(count) {
  // Return the next count, capped at 10.
}
`,
    tests: [
      { args: [4], expected: 5 },
      { args: [10], expected: 10 },
      { args: [0], expected: 1 },
      { args: [9], expected: 10, hidden: true },
    ],
  },
  {
    id: "fs-16",
    code: "W16",
    path: "fullstack",
    world: 3,
    index: 4,
    title: { en: "Toggle switch" },
    goal: { en: "Return the opposite boolean state for a checkbox." },
    concept: {
      en: "A toggle has two states and no third. The logical NOT operator returns the opposite boolean, so one character flips the value. Writing an if statement for this is longer and easier to get wrong. Real interfaces also announce the new state to assistive technology, which is why the value stays a real boolean.",
    },
    hint: { en: "The logical NOT operator is an exclamation mark." },
    xp: 5,
    lang: "javascript",
    kind: "code",
    entry: "solve",
    signature: "solve(checked)",
    starter: `function solve(checked) {
  // Flip the state.
}
`,
    tests: [
      { args: [true], expected: false },
      { args: [false], expected: true },
    ],
  },
  {
    id: "fs-17",
    code: "W17",
    path: "fullstack",
    world: 3,
    index: 5,
    title: { en: "Read a record" },
    goal: { en: "Return the title of a task object, falling back to Untitled when it is missing or empty." },
    concept: {
      en: "Records arrive incomplete, so a view needs a fallback. Reading task.title gives undefined when the key is absent. The || operator returns the right side when the left is falsy, and an empty string is falsy too. Newer code often uses ?? instead, which only falls back on null or undefined, so an empty title would pass through.",
    },
    hint: { en: "Read task.title. The || operator falls back on a falsy value." },
    xp: 5,
    lang: "javascript",
    kind: "code",
    entry: "solve",
    signature: "solve(task)",
    starter: `function solve(task) {
  // Return a safe title.
}
`,
    tests: [
      { args: [{ title: "Ship" }], expected: "Ship" },
      { args: [{}], expected: "Untitled" },
      { args: [{ title: "" }], expected: "Untitled" },
      { args: [{ title: "A", done: true }], expected: "A", hidden: true },
    ],
  },
  {
    id: "fs-18",
    code: "W18",
    path: "fullstack",
    world: 3,
    index: 6,
    title: { en: "State update" },
    goal: { en: "Return a copy of the task with done set to true. Keep every other property." },
    concept: {
      en: "Interfaces that update state must not edit the old object. Spread copies the properties into a new object, then the later done key wins. This keeps the previous value intact for undo, comparison and rendering. React state works this way: a new object tells the framework that something changed.",
    },
    hint: { en: "Spread the old object into a new one, then override done." },
    xp: 5,
    boss: true,
    lang: "javascript",
    kind: "code",
    entry: "solve",
    signature: "solve(task)",
    starter: `function solve(task) {
  // Return a new task with done true.
}
`,
    tests: [
      { args: [{ title: "A", done: false }], expected: { title: "A", done: true } },
      { args: [{ done: false, title: "B", priority: 2 }], expected: { done: true, title: "B", priority: 2 } },
      { args: [{ title: "C", done: true }], expected: { title: "C", done: true } },
      { args: [{ title: "D", done: false, tag: "x" }], expected: { title: "D", done: true, tag: "x" }, hidden: true },
    ],
  },
  {
    id: "fs-19",
    code: "W19",
    path: "fullstack",
    world: 4,
    index: 1,
    title: { en: "List view" },
    goal: { en: "Return a list of titles in their original order from an array of task objects." },
    concept: {
      en: "Views usually need one small field from each record. map transforms every element into one output value and returns a new array of the same length. It does not change the source. This is how a list of objects becomes a list of rows, names or links without touching stored data.",
    },
    hint: { en: "map transforms each element into one output value." },
    xp: 5,
    lang: "javascript",
    kind: "code",
    entry: "solve",
    signature: "solve(tasks)",
    starter: `function solve(tasks) {
  // Return the titles.
}
`,
    tests: [
      { args: [[{ title: "A" }, { title: "B" }]], expected: ["A", "B"] },
      { args: [[]], expected: [] },
      { args: [[{ title: "Only" }]], expected: ["Only"] },
      { args: [[{ title: "X" }, { title: "Y" }, { title: "Z" }]], expected: ["X", "Y", "Z"], hidden: true },
    ],
  },
  {
    id: "fs-20",
    code: "W20",
    path: "fullstack",
    world: 4,
    index: 2,
    title: { en: "Open tasks" },
    goal: { en: "Return only the tasks whose done field is false." },
    concept: {
      en: "filter keeps the entries that pass a test and drops the rest, in the original order. The test must use strict equality with false, not a falsy check, because a missing done field is undefined and would behave differently. Filtering creates a new array, so the board data stays intact for later views.",
    },
    hint: { en: "filter keeps entries that pass the predicate. Compare done === false." },
    xp: 5,
    lang: "javascript",
    kind: "code",
    entry: "solve",
    signature: "solve(tasks)",
    starter: `function solve(tasks) {
  // Return the tasks that are still open.
}
`,
    tests: [
      { args: [[{ done: true }, { done: false }]], expected: [{ done: false }] },
      { args: [[]], expected: [] },
      { args: [[{ done: true }]], expected: [] },
      { args: [[{ done: false, title: "A" }, { done: false, title: "B" }]], expected: [{ done: false, title: "A" }, { done: false, title: "B" }], hidden: true },
    ],
  },
  {
    id: "fs-21",
    code: "W21",
    path: "fullstack",
    world: 4,
    index: 3,
    title: { en: "Encode JSON" },
    goal: { en: "Return the compact JSON string for the given record." },
    concept: {
      en: "JSON is text that carries objects between the browser, the server and storage. JSON.stringify turns a value into that text with no extra spaces. Keys are quoted and the order follows insertion. Remember that functions and undefined do not survive the trip, which is why stored records stay simple.",
    },
    hint: { en: "JSON.stringify turns an object into text for storage or transport." },
    xp: 5,
    lang: "javascript",
    kind: "code",
    entry: "solve",
    signature: "solve(record)",
    starter: `function solve(record) {
  // Encode the record as JSON text.
}
`,
    tests: [
      { args: [{ id: 3 }], expected: '{"id":3}' },
      { args: [{ a: 1, b: [2] }], expected: '{"a":1,"b":[2]}' },
      { args: [{}], expected: "{}" },
      { args: [{ title: "Ship", done: false }], expected: '{"title":"Ship","done":false}', hidden: true },
    ],
  },
  {
    id: "fs-22",
    code: "W22",
    path: "fullstack",
    world: 4,
    index: 4,
    title: { en: "Read the response" },
    goal: { en: "Parse the JSON string and return its tasks array. The JSON is valid and the key exists." },
    concept: {
      en: "An API sends text, not objects, so the client parses it before use. JSON.parse reverses stringify. A failed parse throws, which is why real code wraps it in a try block, but this quest promises valid input. Read the property after parsing, and never eval the text.",
    },
    hint: { en: "JSON.parse turns text back into values. Read the tasks property." },
    xp: 5,
    lang: "javascript",
    kind: "code",
    entry: "solve",
    signature: "solve(json)",
    starter: `function solve(json) {
  // Return the tasks from the response text.
}
`,
    tests: [
      { args: ['{"tasks":["Build"]}'], expected: ["Build"] },
      { args: ['{"tasks":[]}'], expected: [] },
      { args: ['{"tasks":["A","B"],"page":1}'], expected: ["A", "B"] },
      { args: ['{"tasks":[1,2,3]}'], expected: [1, 2, 3], hidden: true },
    ],
  },
  {
    id: "fs-23",
    code: "W23",
    path: "fullstack",
    world: 4,
    index: 5,
    title: { en: "Pagination" },
    goal: { en: "Return one page of items. Pages start at 1 and hold size items or fewer." },
    concept: {
      en: "Paging keeps a long list readable and a response small. Page numbers start at 1 for people, but slice starts at 0, so subtract one before multiplying by the page size. The end index is exclusive. A page past the end returns an empty array, which is a valid answer, not an error.",
    },
    hint: { en: "Multiply the zero based page number by size. Use slice with an exclusive end." },
    xp: 5,
    lang: "javascript",
    kind: "code",
    entry: "solve",
    signature: "solve(items, page, size)",
    starter: `function solve(items, page, size) {
  // Return the requested page.
}
`,
    tests: [
      { args: [[1, 2, 3], 2, 2], expected: [3] },
      { args: [[1, 2, 3], 1, 2], expected: [1, 2] },
      { args: [[1, 2, 3], 4, 2], expected: [] },
      { args: [[], 1, 5], expected: [], hidden: true },
    ],
  },
  {
    id: "fs-24",
    code: "W24",
    path: "fullstack",
    world: 4,
    index: 6,
    title: { en: "Indexed lookup" },
    goal: { en: "Index task records by their unique id in a plain object. Each value is the task title." },
    concept: {
      en: "A lookup by id should not scan the list every time. Object.fromEntries builds an object from pairs, so mapping records to [id, title] pairs is enough. Object keys are strings, so the number 1 becomes \"1\". Lookups then take constant expected time instead of a full scan.",
    },
    hint: { en: "Use Object.fromEntries on an array of [id, title] pairs." },
    xp: 5,
    boss: true,
    lang: "javascript",
    kind: "code",
    entry: "solve",
    signature: "solve(tasks)",
    starter: `function solve(tasks) {
  // Build the id to title index.
}
`,
    tests: [
      { args: [[{ id: 1, title: "Map" }, { id: 4, title: "Key" }]], expected: { "1": "Map", "4": "Key" } },
      { args: [[]], expected: {} },
      { args: [[{ id: 7, title: "Solo" }]], expected: { "7": "Solo" } },
      { args: [[{ id: 2, title: "B" }, { id: 1, title: "A" }]], expected: { "1": "A", "2": "B" }, hidden: true },
    ],
  },
  {
    id: "fs-25",
    code: "W25",
    path: "fullstack",
    world: 5,
    index: 1,
    title: { en: "Route matcher" },
    goal: { en: "Return list for GET, create for POST and reject for every other method." },
    concept: {
      en: "A route reads the method and chooses an action. The switch statement compares one value against several cases and falls through only when you forget break. Always provide a default, because unknown methods must fail safely rather than run the wrong action. Real servers answer 405 for methods a route does not allow.",
    },
    hint: { en: "Compare method to uppercase strings. Give unknown methods a default return." },
    xp: 5,
    lang: "javascript",
    kind: "code",
    entry: "solve",
    signature: "solve(method)",
    starter: `function solve(method) {
  // Choose the action for this method.
}
`,
    tests: [
      { args: ["GET"], expected: "list" },
      { args: ["POST"], expected: "create" },
      { args: ["DELETE"], expected: "reject" },
      { args: ["PATCH"], expected: "reject", hidden: true },
    ],
  },
  {
    id: "fs-26",
    code: "W26",
    path: "fullstack",
    world: 5,
    index: 2,
    title: { en: "Validate a title" },
    goal: { en: "Return true only for strings that have 1 to 80 characters after trimming." },
    concept: {
      en: "Validation happens before data is stored. Check the type first: calling trim on null throws. Then trim, because spaces alone should not pass. The limits are inclusive, so one and eighty both pass. Return a boolean and let the caller decide which message to show.",
    },
    hint: { en: "Use typeof first. Check both bounds on the trimmed length." },
    xp: 5,
    lang: "javascript",
    kind: "code",
    entry: "solve",
    signature: "solve(title)",
    starter: `function solve(title) {
  // Decide whether the title is valid.
}
`,
    tests: [
      { args: ["Build"], expected: true },
      { args: [""], expected: false },
      { args: ["   "], expected: false },
      { args: [null], expected: false },
      { args: ["a".repeat(80)], expected: true, hidden: true },
      { args: ["a".repeat(81)], expected: false, hidden: true },
    ],
  },
  {
    id: "fs-27",
    code: "W27",
    path: "fullstack",
    world: 5,
    index: 3,
    title: { en: "Status codes" },
    goal: { en: "Return 401 when signed out, 400 for signed in invalid input, or 201 on successful creation." },
    concept: {
      en: "The order of checks is part of the answer. An unauthenticated request learns nothing about the input, so identity comes first. Then validation decides between 400 and success. A 201 means a new record exists. Status codes are a contract that lets clients react without reading the body.",
    },
    hint: { en: "Handle the missing identity first, then check validity." },
    xp: 5,
    lang: "javascript",
    kind: "code",
    entry: "solve",
    signature: "solve(signedIn, valid)",
    starter: `function solve(signedIn, valid) {
  // Return the status code.
}
`,
    tests: [
      { args: [false, false], expected: 401 },
      { args: [true, false], expected: 400 },
      { args: [true, true], expected: 201 },
      { args: [false, true], expected: 401, hidden: true },
    ],
  },
  {
    id: "fs-28",
    code: "W28",
    path: "fullstack",
    world: 5,
    index: 4,
    title: { en: "Owner filter" },
    goal: { en: "Keep only the records whose owner matches the signed in user id." },
    concept: {
      en: "Privacy needs a filter on every private read. Compare owner with strict equality and drop everything else. Real applications enforce this on the server, because a client filter can be removed. The idea is the same: no record without a matching owner reaches the response.",
    },
    hint: { en: "Match the owner field using strict equality." },
    xp: 5,
    lang: "javascript",
    kind: "code",
    entry: "solve",
    signature: "solve(records, userId)",
    starter: `function solve(records, userId) {
  // Return only the caller's records.
}
`,
    tests: [
      { args: [[{ owner: 1 }, { owner: 2 }], 2], expected: [{ owner: 2 }] },
      { args: [[], 1], expected: [] },
      { args: [[{ owner: 1 }], 2], expected: [] },
      { args: [[{ owner: "a", id: 1 }, { owner: "b", id: 2 }], "a"], expected: [{ owner: "a", id: 1 }], hidden: true },
    ],
  },
  {
    id: "fs-29",
    code: "W29",
    path: "fullstack",
    world: 5,
    index: 5,
    title: { en: "Safe retry" },
    goal: { en: "Append the id only when it is absent, then return the list of ids." },
    concept: {
      en: "A retry can send the same request twice. If the operation is not idempotent, the second copy creates a duplicate record. Check whether the id already exists before appending, so the result is the same after any number of retries. Real servers enforce this with a unique key, which makes the rule impossible to break.",
    },
    hint: { en: "Check includes before appending. Repeated requests must leave the same result." },
    xp: 5,
    lang: "javascript",
    kind: "code",
    entry: "solve",
    signature: "solve(ids, id)",
    starter: `function solve(ids, id) {
  // Return the ids after a safe retry.
}
`,
    tests: [
      { args: [[1], 1], expected: [1] },
      { args: [[1, 2], 3], expected: [1, 2, 3] },
      { args: [[], 5], expected: [5] },
      { args: [[4, 4], 4], expected: [4, 4], hidden: true },
    ],
  },
  {
    id: "fs-30",
    code: "W30",
    path: "fullstack",
    world: 5,
    index: 6,
    title: { en: "Remove a record" },
    goal: { en: "Remove only the row matching both id and owner. Return every other row." },
    concept: {
      en: "A delete needs both keys. Matching only the id lets one user remove another user's record, which is a common and serious bug. filter keeps a row when either field differs. The same rule applies in SQL: the owner condition belongs in the WHERE clause, not in a second query.",
    },
    hint: { en: "Keep a row when its id differs or its owner differs." },
    xp: 5,
    boss: true,
    lang: "javascript",
    kind: "code",
    entry: "solve",
    signature: "solve(rows, id, owner)",
    starter: `function solve(rows, id, owner) {
  // Return the rows after the safe delete.
}
`,
    tests: [
      { args: [[{ id: 1, owner: "a" }, { id: 1, owner: "b" }], 1, "a"], expected: [{ id: 1, owner: "b" }] },
      { args: [[], 1, "a"], expected: [] },
      { args: [[{ id: 2, owner: "a" }], 1, "a"], expected: [{ id: 2, owner: "a" }] },
      { args: [[{ id: 1, owner: "a" }, { id: 2, owner: "a" }], 1, "a"], expected: [{ id: 2, owner: "a" }], hidden: true },
    ],
  },
  {
    id: "fs-31",
    code: "W31",
    path: "fullstack",
    world: 6,
    index: 1,
    title: { en: "Prepare the board" },
    goal: { en: "Return a task with the trimmed title and a numeric priority from the supplied form values." },
    concept: {
      en: "Form values always arrive as strings, even when the field looks like a number. Convert with Number before comparing or sorting, or the text order will surprise you. Trim the title at the same boundary so the stored value is clean. One function turns raw input into the shape the rest of the app uses.",
    },
    hint: { en: "Values from a form are strings. Use Number on the priority." },
    xp: 5,
    lang: "javascript",
    kind: "code",
    entry: "solve",
    signature: "solve(title, priority)",
    starter: `function solve(title, priority) {
  // Build the task from form values.
}
`,
    tests: [
      { args: [" Ship ", "2"], expected: { title: "Ship", priority: 2 } },
      { args: ["  ", "1"], expected: { title: "", priority: 1 } },
      { args: ["Task", "3"], expected: { title: "Task", priority: 3 } },
      { args: ["  Review arrays ", "1"], expected: { title: "Review arrays", priority: 1 }, hidden: true },
    ],
  },
  {
    id: "fs-32",
    code: "W32",
    path: "fullstack",
    world: 6,
    index: 2,
    title: { en: "Live search" },
    goal: { en: "Find task titles that contain the query, ignoring case. Keep the original order." },
    concept: {
      en: "A live search compares a normalised query with normalised titles. Lowercase both sides, then test includes. The original title is returned, not the lowercase copy, because people need to read it. An empty query matches everything, which is why it is often handled before the search runs.",
    },
    hint: { en: "Normalise both the title and query to lowercase before using includes." },
    xp: 5,
    lang: "javascript",
    kind: "code",
    entry: "solve",
    signature: "solve(titles, query)",
    starter: `function solve(titles, query) {
  // Return the matching titles.
}
`,
    tests: [
      { args: [["Ship", "Shop", "Plan"], "SH"], expected: ["Ship", "Shop"] },
      { args: [["A"], "z"], expected: [] },
      { args: [[], ""], expected: [] },
      { args: [["Read", "Ready", "Red"], "re"], expected: ["Read", "Ready", "Red"], hidden: true },
    ],
  },
  {
    id: "fs-33",
    code: "W33",
    path: "fullstack",
    world: 6,
    index: 3,
    title: { en: "Rank by priority" },
    goal: { en: "Return tasks in increasing numeric priority. Keep the input order when priorities are equal." },
    concept: {
      en: "Ranking is sorting with a rule. A comparator that returns zero for equal priorities preserves their order in modern JavaScript, which is stable sorting. Subtracting the priorities gives the ascending order. Copy before sorting so the caller's array is untouched.",
    },
    hint: { en: "Copy the array and sort by subtracting the priority values." },
    xp: 5,
    lang: "javascript",
    kind: "code",
    entry: "solve",
    signature: "solve(tasks)",
    starter: `function solve(tasks) {
  // Return a ranked copy.
}
`,
    tests: [
      { args: [[{ priority: 3 }, { priority: 1 }]], expected: [{ priority: 1 }, { priority: 3 }] },
      { args: [[{ t: "a", priority: 1 }, { t: "b", priority: 1 }]], expected: [{ t: "a", priority: 1 }, { t: "b", priority: 1 }] },
      { args: [[]], expected: [] },
      { args: [[{ priority: 2 }, { priority: 2 }, { priority: 1 }]], expected: [{ priority: 1 }, { priority: 2 }, { priority: 2 }], hidden: true },
    ],
  },
  {
    id: "fs-34",
    code: "W34",
    path: "fullstack",
    world: 6,
    index: 4,
    title: { en: "Join the records" },
    goal: { en: "Return a list of names for the supplied ids using the names object. Missing names become Guest." },
    concept: {
      en: "Joining two sources by key is what a database join does. Here the names object is an index, so each lookup is direct. Use the nullish coalescing operator to fall back only on null or undefined, so an empty stored name is still respected. An empty name is data; a missing key is not.",
    },
    hint: { en: "Use the id as a lookup key and ?? for the fallback." },
    xp: 5,
    lang: "javascript",
    kind: "code",
    entry: "solve",
    signature: "solve(ids, names)",
    starter: `function solve(ids, names) {
  // Return the joined names.
}
`,
    tests: [
      { args: [[2, 1], { "1": "Ada" }], expected: ["Guest", "Ada"] },
      { args: [[], {}], expected: [] },
      { args: [[1, 1], { "1": "A" }], expected: ["A", "A"] },
      { args: [[3], { "3": "" }], expected: [""], hidden: true },
    ],
  },
  {
    id: "fs-35",
    code: "W35",
    path: "fullstack",
    world: 6,
    index: 5,
    title: { en: "Progress meter" },
    goal: { en: "Return the percentage of tasks completed, rounded to the nearest integer. Return 0 for an empty board." },
    concept: {
      en: "A percentage is a fraction times one hundred. Division by zero gives Infinity or NaN, so check the total first. Math.round moves to the nearest whole number, which keeps the meter stable at small counts. Real meters also keep the number between 0 and 100 as a safety net.",
    },
    hint: { en: "Check the total before dividing. Multiply the fraction by 100, then round." },
    xp: 5,
    lang: "javascript",
    kind: "code",
    entry: "solve",
    signature: "solve(done, total)",
    starter: `function solve(done, total) {
  // Return the completed percentage.
}
`,
    tests: [
      { args: [1, 3], expected: 33 },
      { args: [0, 0], expected: 0 },
      { args: [3, 3], expected: 100 },
      { args: [2, 3], expected: 67, hidden: true },
    ],
  },
  {
    id: "fs-36",
    code: "W36",
    path: "fullstack",
    world: 6,
    index: 6,
    title: { en: "Ship the board" },
    goal: { en: "Keep the open tasks, sort them by ascending priority, and return their titles." },
    concept: {
      en: "This boss joins the whole path: filter, sort and map in one pipeline. Filter first so the sort does less work. Sort a copy by numeric priority, then map to titles for the view. An empty board passes through every step without a special case, which is the mark of a clean pipeline.",
    },
    hint: { en: "Filter first, sort the copy, then map each task to its title." },
    xp: 5,
    boss: true,
    lang: "javascript",
    kind: "code",
    entry: "solve",
    signature: "solve(tasks)",
    starter: `function solve(tasks) {
  // Return open titles in priority order.
}
`,
    tests: [
      {
        args: [[{ title: "A", priority: 3, done: false }, { title: "B", priority: 1, done: true }, { title: "C", priority: 2, done: false }]],
        expected: ["C", "A"],
      },
      { args: [[]], expected: [] },
      { args: [[{ title: "Done", priority: 1, done: true }]], expected: [] },
      {
        args: [[{ title: "x", priority: 2, done: false }, { title: "y", priority: 1, done: false }, { title: "z", priority: 1, done: false }]],
        expected: ["y", "z", "x"],
        hidden: true,
      },
    ],
  },
];
