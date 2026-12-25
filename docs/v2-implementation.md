# ZORA curriculum v2 — implementation notes

Updated 2026-12-17.

## Curriculum data

- 17 language tracks with 100 Learn tasks each: 1,700 tasks, 5,100 public checks.
- 10 projects, 50 features and 500 practical labs: 1,500 public feature checks.
- Total: 2,200 tasks and 6,600 public checks.
- Task text, concept, hint, checks and starter scaffolds are present for all 1,700 tasks (verified by `tests/unit/verify-v2.ts`).
- The source PDF reference solutions are not available for all tracks, so full reference-solution verification of every task is still incomplete. First tasks of all 17 languages are verified end to end.

## Hunter progression (`lib/curriculum/v2/engine.ts`)

- All 17 languages count equally, in any order.
- Learn task: +10 XP once per unique verified task.
- Practical lab: +15 XP once per unique verified lab.
- 17 Learn tasks = one standard level; 170 eligible lifetime XP = one level.
- Level 0 start; maximum level 100.
- Levels 1–99 need both `XP >= 170 × L` and `Learn tasks >= 17 × L − 2`. Bonus XP can open a level up to two Learn tasks early.
- Level 100 strictly needs all 1,700 Learn tasks. Labs cannot replace Learn tasks.
- Ranks: E 0–9, D 10–24, C 25–39, B 40–54, A 55–69, S 70–84, SS 85–94, SSS 95–99, Monarch 100.
- Language mastery badges at 10 (Beginner), 25 (Apprentice), 50 (Skilled), 75 (Expert) and 100 (Master).
- Side quests are optional and award +5 XP each; they do not replace Learn tasks.
- Hints: first 3 free, later hints cost 2 XP. Every 5th distinct failed check costs 5 XP (cap 10 XP per task with overtime). Timer budget is 10–60 minutes; overtime costs 1 XP per full minute and freezes at 60 active minutes.
- Practice unlocks after all 1,700 Learn tasks. Labs open in order.
- Final Dungeon unlocks at Level 100 and 500 verified labs. Project evidence stays pending review; the platform does not auto-pass it.

## Execution and grading

- Check Answer: `POST /api/curriculum/check` → `gradeCodeTask` in `lib/curriculum/v2/exec-graders.ts`. No pass or fail is decided in the browser.
- Run: `POST /api/curriculum/run` → `runTaskCode` / `runSqlTask`. It returns stdout, compilation errors, runtime errors, SQL rows and elapsed time. Run never awards XP.
- Standard input: the workspace has a custom input box prefilled with the first sample input. Python, JavaScript and TypeScript read it from a real process stdin. This fixes the browser Pyodide stdin OSError 29 path.
- Adapters:
  - Python, JavaScript (Node), TypeScript (Bun): local temporary process when installed.
  - C, C++, Java, PHP, C#, Ruby, Go, Rust, Kotlin: Paiza.IO isolated sandbox when no self-hosted service is configured. C++17 constructs and Java compilation were tested.
  - Optional self-hosted Piston-compatible service: set `EXECUTION_API_URL` and optional `EXECUTION_API_KEY`.
  - `EXECUTION_PROVIDER=local` keeps compiled languages unavailable; `auto` is the default.
- Compile errors, runtime errors, timeouts and output size limits are reported accurately. A task never passes with zero executed tests.
- HTML/CSS: live preview in the workspace; Check Answer uses headless Chromium with DOM/computed-style assertions for HTML-001..009 and CSS-001..007 (16 authored specs). Scripts are disabled and network requests are blocked during browser grading.
- SQL, PL/SQL and T-SQL query tasks run against fresh PGlite fixtures for Dataset A, B and C. PL/SQL and T-SQL use a PostgreSQL compatibility subset (`NVL`/`ISNULL`, `SYSDATE`).
- Practical labs: all 500 labs use the server JavaScript feature-rule grader with 3 public cases and 2 hidden cases each.
- Hidden cases: server-only inputs for 36 code tasks (Python, JavaScript, TypeScript plus the first 3 tasks of each compiled track). Hidden expected values are never sent to the browser.
- Hardcoded sample-only detection: when all public cases pass and all hidden cases fail, the grader says the answer may be hardcoded.
- Alternative correct outputs: trailing whitespace and line endings are normalized; booleans are case-insensitive; JSON arrays/objects compare by value.

## Coverage

- Gradable: **1,867 / 2,200** (all 12 code tracks except 17 TypeScript compiler-error tasks, 16 HTML/CSS specs, 180 database query tasks and 500 labs).
- Runnable on this server: **1,867** with local Python/JS/TS plus the Paiza.IO sandbox.
- Hidden cases: **1,081** across **545** tasks.
- Still unavailable (299): 184 HTML/CSS tasks without an authored browser spec, 115 procedural SQL/PL/SQL/T-SQL tasks without native database runners, and 17 TypeScript compiler-error tasks that need a compile-only type checker. 17 project tasks need manual review.

## Account progress

- `database/migrations/0004_progress.sql` adds `learner_progress` (JSONB state). Applied to the local `.localdb`.
- `GET /api/progress` loads the signed-in account state; `POST /api/progress` merges with `mergeV2` inside a database transaction and mirrors XP/level/rank to `profiles`.
- A verified pass in `/api/curriculum/check` is recorded immediately with `recordAccountPass`; duplicate passes do not add XP.
- The browser pulls account progress on load and pushes merged changes after local edits. `localStorage` remains the offline copy.
- Verified by `tests/unit/verify-progress.ts`: 9 checks passed against a temporary PGlite database.

## Learn workspace UI

- Desktop three-panel layout: left task brief (25%), center editor (48%), right output panel (27%). Drag separators resize the side panels.
- Top bar: Back to Languages, breadcrumb, language/task, difficulty, countdown timer, XP reward, bookmark and progress.
- Left: task id/title, goal, concept, examples, input/expected output, progressive hints with counter, task log (100 tasks grouped into 10 units, search/filters/bookmarks).
- Center: CodeMirror editor with line numbers, syntax highlighting, bracket completion, undo/redo, filename, Reset, Format, Fullscreen, Run Code, Check Answer, draft autosave, custom standard input, Ctrl+Enter Run and Ctrl+Shift+Enter Check.
- Right tabs: Output, Tests, Hints, Professor Zora. The ZEO tab opens the floating mentor with the active task, code and latest error in context.
- On success: “Task Completed Successfully”, +XP once, level-up/mastery notice, Open Now and Review buttons, automatic next-task navigation after 2.2 seconds. On failure: stay on task, preserve code, highlight failed tests with expected vs actual output, no XP.
- Reduced-motion follows the existing app setting; mobile stacks panels.

## Verification commands

- `npx tsc --noEmit` — exit 0.
- `bun run build` — exit 0.
- `bun tests/unit/verify-v2.ts` — 4,617 passed, 0 failed.
- `bun tests/integration/verify-grading.ts` — 159 passed, 0 failed.
- `bun tests/unit/verify-progress.ts` — 9 passed, 0 failed.
- `bun tests/unit/verify-languages.ts` — 55 passed, 0 failed (all 17 languages: correct, incorrect, incomplete, plus hardcoded detection, Run stdin, compile error, runtime error).
- `bun tests/integration/verify-labs.ts` — 1,500 passed, 0 failed (all 500 labs: correct, incorrect, incomplete).
- Browser E2E: PY-001 Run with custom stdin, Check Answer, auto-open PY-002; 0 console errors.
- `bun tests/integration/audit-grading.ts` updates `docs/grading-coverage.json` and `.md`.
- Preview smoke: pages /learn/PY/1, /learn/HTML/1, /dashboard and /final-dungeon return 200; PY-001 Run (`Hi Zora
`) and C++17 Run (`Hi Zora
`) succeed; PY-001 Check Answer returns all 5 tests passed. SQL Run on preview returns the PGlite `/pglite.data` error.

## Remaining blockers

- 184 HTML/CSS tasks still need authored Playwright specs; only 16 exist.
- 115 procedural SQL/PL/SQL/T-SQL tasks need native PostgreSQL/Oracle/SQL Server runners and connection settings.
- 17 TypeScript compiler-error tasks need a compile-only type checker.
- Full 1,700-task reference-solution verification is not done; only first tasks of all 17 languages plus all 500 labs are verified with correct/incorrect/incomplete submissions.
- Final Dungeon independent project evaluation is still pending review; lab multi-file projects, live project previews and checkpoints are not fully built.
- Preview deployed at https://zora-ed67zk-preview.freebuff.site on 2026-12-17. Python and C++ Run work there via the remote runner, and PY-001 Check Answer passes. SQL on the Cloudflare preview fails because PGlite cannot read its local data directory in Workers; SQL grading and Run are verified only on the local server.
- The Paiza.IO public sandbox is a third-party service. Production should set `EXECUTION_API_URL` to a self-hosted Piston-compatible service.
