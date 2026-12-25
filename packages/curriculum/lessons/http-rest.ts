import type { Lesson } from "@/packages/curriculum/types";

export const HTTP_LESSON: Lesson = {
  level: 63,
  slug: "http-rest-design",
  title: "HTTP and REST design",
  path: "fullstack",
  language: "HTTP",
  intro:
    "Every page you loaded today asked a server for data. That request followed a contract called HTTP. This lesson explains the contract, then shows how to design routes a client can trust.",
  prereqs: ["Node.js runtime basics", "A database you can query", "JSON and records"],
  objectives: [
    "Explain what a request and a response contain.",
    "Choose a method and a status code that match the action.",
    "Design resource routes that do not break when data grows.",
    "Make repeat and retry safe with idempotency and pagination.",
  ],
  beginner:
    "Think of a restaurant. You say what you want (the request). The kitchen sends a plate back (the response). The menu is fixed, so you know what to ask for. HTTP is that menu. A client sends a method (GET, POST, PATCH, DELETE), a path (/tasks/42), some headers and sometimes a body. The server answers with a status code (200, 404, 500), headers and usually JSON.",
  technical:
    "HTTP is a stateless text protocol. Each request carries everything the server needs: method, target, headers and body. REST is a convention: model nouns as resources, use methods for verbs, keep responses cacheable and let status codes carry meaning. GET reads and must not change state. POST creates. PUT replaces a whole resource. PATCH changes fields. DELETE removes. Idempotent methods (GET, PUT, DELETE) give the same end state when repeated, so a retry after a network drop is safe. POST is not idempotent unless you add a request key.",
  realWorld: [
    "A task board loads /api/tasks?limit=20 and shows the first page. Scrolling asks for the next cursor.",
    "A checkout button creates one order. A duplicate click must not charge twice, so the client sends an idempotency key.",
    "A mobile app retries a failed PATCH after a tunnel. The retry is safe because PATCH of the same body gives the same row.",
  ],
  visualization: {
    kind: "steps",
    caption: "One request, one response",
    frames: [
      "Client: GET /api/tasks/42",
      "Server: checks the session cookie",
      "Server: queries the row with a parameterised query",
      "Server: 200 with JSON, or 404 when the row is missing",
      "Client: reads body, checks status, then renders",
    ],
  },
  syntax: `GET    /api/tasks?limit=20&cursor=abc
POST   /api/tasks            { "title": "Ship" }
PATCH  /api/tasks/42         { "done": true }
DELETE /api/tasks/42

200 OK           201 Created       204 No Content
400 Bad Request  401 Unauthorised  403 Forbidden
404 Not Found    409 Conflict      422 Unprocessable
429 Too Many     500 Server Error`,
  syntaxLanguage: "http",
  principles: [
    "A path names a resource. The method names the action.",
    "A status code is part of the interface. Clients branch on it.",
    "Validate the body on the server. Never trust the client.",
    "Return a stable shape: data, error, and a cursor when a list continues.",
    "Reads are cacheable. Writes change state and need a clear owner check.",
  ],
  dryRun: [
    { step: "Client sends POST /api/tasks with a title", state: "method=POST, body={title:\"Ship\"}" },
    { step: "Server reads the session and finds user 7", state: "owner=7" },
    { step: "Server trims the title and checks length", state: "\"Ship\" → valid, 4 characters" },
    { step: "Server inserts the row", state: "row={id:42, owner:7, title:\"Ship\", done:false}" },
    { step: "Server replies 201 with the new row and its location", state: "201, Location: /api/tasks/42" },
    { step: "Client retries the same call after a timeout", state: "second row may be created unless a key is used" },
  ],
  timeComplexity: { value: "O(1) per request", note: "The protocol work is constant. Your query decides the real cost." },
  spaceComplexity: { value: "O(n) response", note: "Memory grows with the page size you return. Cap the limit." },
  mistakes: [
    "Using GET for a write, so a browser prefetch creates data.",
    "Returning 200 with { error: ... }. The client cannot branch on the status.",
    "Leaking another owner's row because the query filters by id only.",
    "Unbounded list responses, which get slower every month.",
    "Trusting a client-supplied owner id or role.",
  ],
  edgeCases: [
    "An empty list is 200 with [], not 404.",
    "A missing row is 404 only when the client may know it exists; otherwise 403 avoids leaking.",
    "A duplicate create with the same idempotency key returns the first result.",
    "A cursor that no longer exists returns the next valid page or a clear 400.",
    "Large bodies are rejected with 413 before parsing.",
  ],
  debugging: [
    {
      prompt: "The client says 'created' twice for one click.",
      broken: "button.addEventListener('click', () => fetch('/api/tasks', { method: 'POST', body }));",
      fix: "Disable the button while the request runs, and send an idempotency key from the server.",
      explain: "Two clicks mean two POSTs. The fix must be on both sides: no duplicate send, and a server that ignores repeats.",
    },
    {
      prompt: "Users see other users' tasks after a refresh.",
      broken: "const rows = await db.select().from(tasks).where(eq(tasks.id, id));",
      fix: "const rows = await db.select().from(tasks).where(and(eq(tasks.id, id), eq(tasks.owner, userId)));",
      explain: "Filter by owner in the query, not after it returns. A missing owner check is a data leak.",
    },
    {
      prompt: "The list endpoint got slow at 50k rows.",
      broken: "return rows.findAll();",
      fix: "Add limit and a cursor on (created_at, id), then an index over both columns.",
      explain: "Pagination reduces the work per request. Without an index the database still scans.",
    },
  ],
  mcq: [
    {
      question: "Which method should create a new task?",
      options: ["GET", "POST", "PATCH", "HEAD"],
      answer: 1,
      explain: "POST creates. GET reads, PATCH edits an existing resource.",
    },
    {
      question: "A client asks for a task that exists but belongs to another user. What is the safest answer?",
      options: ["403 with the row", "404 or 403 without the row", "200 with an empty object", "500"],
      answer: 1,
      explain: "Return no data. Either status is acceptable if it does not reveal the row.",
    },
    {
      question: "Which method is idempotent?",
      options: ["POST", "PATCH", "DELETE", "None"],
      answer: 2,
      explain: "Deleting twice gives the same end state: the row is gone.",
    },
    {
      question: "What does 201 mean?",
      options: ["The request was accepted for later", "A resource was created", "Nothing changed", "The client must log in"],
      answer: 1,
      explain: "201 Created usually comes with a Location header.",
    },
  ],
  predict: [
    {
      code: "const res = await fetch('/api/tasks/9');\nconsole.log(res.status, await res.text());",
      options: ["200 and the row", "404 and an error body", "500", "201"],
      answer: 1,
      explain: "Task 9 does not exist in the fixture, so the server answers 404 with an error body.",
    },
    {
      code: "await fetch('/api/tasks', { method: 'DELETE' });\nawait fetch('/api/tasks', { method: 'DELETE' });",
      options: ["Two rows deleted", "First delete removes, second returns 404", "Both return 201", "Server error"],
      answer: 1,
      explain: "DELETE is idempotent in effect: after the first call the resource is gone, so the second finds nothing.",
    },
  ],
  challenges: [
    {
      difficulty: "easy",
      title: "Pick the status code",
      prompt: "Write statusFor(signedIn, valid) that returns 401 when signed in is false, 400 when the body is invalid, and 201 otherwise.",
      starter: "function statusFor(signedIn, valid) {\n  // return the right number\n}\n",
      solution: "function statusFor(signedIn, valid) {\n  if (!signedIn) return 401;\n  return valid ? 201 : 400;\n}\n",
      tests: [
        { input: "(false, true)", expected: "401" },
        { input: "(true, false)", expected: "400" },
        { input: "(true, true)", expected: "201" },
      ],
    },
    {
      difficulty: "medium",
      title: "Validate a title",
      prompt: "Write validTitle(value) that is true only for a string that is not empty after trimming and is at most 80 characters.",
      starter: "function validTitle(value) {\n  // write the check\n}\n",
      solution:
        "function validTitle(value) {\n  return typeof value === 'string' && value.trim().length > 0 && value.trim().length <= 80;\n}\n",
      tests: [
        { input: "('Build')", expected: "true" },
        { input: "('   ')", expected: "false" },
        { input: "(null)", expected: "false" },
        { input: "('x'.repeat(81))", expected: "false" },
      ],
    },
    {
      difficulty: "hard",
      title: "Cursor page",
      prompt: "Write page(items, cursor, limit) that returns { data, next } where next is the id after the last item, or null when the list ends. Items are sorted by id.",
      starter: "function page(items, cursor, limit) {\n  // filter, slice, then report the next cursor\n}\n",
      solution:
        "function page(items, cursor, limit) {\n  const start = items.findIndex((item) => item.id > cursor);\n  const from = start === -1 ? items.length : start;\n  const data = items.slice(from, from + limit);\n  return { data, next: from + limit < items.length ? data[data.length - 1].id : null };\n}\n",
      tests: [
        { input: "([{id:1},{id:2},{id:3}], 0, 2)", expected: "{data:[{id:1},{id:2}], next:2}" },
        { input: "([{id:1}], 0, 2)", expected: "{data:[{id:1}], next:null}" },
      ],
    },
    {
      difficulty: "expert",
      title: "Owner guard with retry key",
      prompt: "Design handleWrite({ userId, row, key, seen }) that returns 'replay' when key was already used, 'forbidden' when row.owner differs, and 'created' otherwise, recording the key.",
      starter: "function handleWrite(request) {\n  // order matters: owner check first, then replay, then create\n}\n",
      solution:
        "function handleWrite({ userId, row, key, seen }) {\n  if (row.owner !== userId) return 'forbidden';\n  if (seen.has(key)) return 'replay';\n  seen.add(key);\n  return 'created';\n}\n",
      tests: [
        { input: "({userId:1,row:{owner:2},key:'a',seen:new Set()})", expected: "'forbidden'" },
        { input: "({userId:1,row:{owner:1},key:'a',seen:new Set(['a'])})", expected: "'replay'" },
        { input: "({userId:1,row:{owner:1},key:'b',seen:new Set()})", expected: "'created'" },
      ],
    },
  ],
  implementation: {
    title: "A route with validation, owner check and honest errors",
    language: "typescript",
    code: `import { NextRequest, NextResponse } from "next/server";

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await getSession(request);
  if (!session) return NextResponse.json({ error: "signed out" }, { status: 401 });

  const body = await request.json().catch(() => null);
  const title = typeof body?.title === "string" ? body.title.trim() : null;
  if (title !== null && (title.length === 0 || title.length > 80)) {
    return NextResponse.json({ error: "title must be 1 to 80 characters" }, { status: 400 });
  }

  const rows = await db
    .select()
    .from(tasks)
    .where(and(eq(tasks.id, Number(id)), eq(tasks.owner, session.userId)));

  if (rows.length === 0) return NextResponse.json({ error: "not found" }, { status: 404 });

  const [updated] = await db
    .update(tasks)
    .set({ ...(title !== null ? { title } : {}), ...(typeof body?.done === "boolean" ? { done: body.done } : {}) })
    .where(and(eq(tasks.id, Number(id)), eq(tasks.owner, session.userId)))
    .returning();

  return NextResponse.json(updated);
}`,
    explain:
      "The session decides the owner. The query filters by owner too, so a guessed id returns 404 instead of a leak. The body is validated before the database is touched.",
  },
  miniProjects: [
    {
      title: "Task API contract",
      brief: "Write five routes for a task board and a one-page contract: path, method, body, success code, failure codes.",
      done: ["List with limit and cursor", "Create with 201 and Location", "Patch with owner check", "Delete with 204", "Error shape documented"],
    },
    {
      title: "Retry-safe form",
      brief: "Build a form that creates one record even when the user clicks twice or the network drops.",
      done: ["Button disabled while sending", "Idempotency key sent", "Server ignores a repeated key", "Duplicate test passes"],
    },
  ],
  interview: [
    { question: "What makes an API RESTful?", answer: "Resources named by paths, verbs as methods, stateless requests, a stable response shape and correct status codes. Style matters less than predictability." },
    { question: "PUT against PATCH?", answer: "PUT replaces the whole resource, so missing fields reset. PATCH changes only the fields sent." },
    { question: "How do you page a large list?", answer: "Prefer a cursor on a stable sorted column such as (created_at, id). Offset paging drifts when rows are added." },
    { question: "Where do you check ownership?", answer: "In the query filter on the server, and again for any nested rows. Never trust an id from the client." },
    { question: "What status do you return for a failed login?", answer: "401. Use 403 only when the caller is known but not allowed." },
  ],
  revision: [
    "Name the five methods and one rule each.",
    "Write the status codes 200, 201, 204, 400, 401, 403, 404, 409, 422, 429, 500 from memory.",
    "Explain why a retry of POST needs a key.",
    "Draw one request and its response with headers.",
  ],
  timedAssessment: {
    minutes: 10,
    tasks: [
      "Write statusFor(signedIn, valid) in under 3 minutes.",
      "Add an owner filter to a select in under 4 minutes.",
      "Explain cursor paging in three sentences.",
    ],
  },
  bossChallenge: {
    title: "The Gatekeeper's Contract",
    prompt: "Design and implement GET /api/tasks plus POST /api/tasks with owner checks, validation, pagination and an idempotency key. Write the status code for each failure.",
    pass: "Every failure has a correct status, no owner leak in tests, repeated POST creates one row, and the list pages with a cursor.",
  },
  mastery: {
    passMark: 80,
    evidence: [
      "All four challenge levels pass",
      "Three of four MCQs correct",
      "Boss challenge passes the leak and replay tests",
    ],
  },
  xp: 200,
  next: 65,
};
