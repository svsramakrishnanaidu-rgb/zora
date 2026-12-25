# Fix log

## Pass all test cases -> next task; fail -> stay on the task

- **Rule:** `applyCheckOutcome` in `lib/curriculum/v2/engine.ts` is now the single Check Answer gate.
  - `passed`: award the task once (10 XP), mark it complete and open the next task or lab. If a track ends, the next eligible step opens. If LAB-500 passes at 1,000 required wins, the Final Dungeon opens.
  - `failed`: count the failed check (every 5th costs 5 XP, 10 XP cap) and change nothing else. The task stays current and the next task stays locked.
  - `unavailable`: no grader ran. No state change, no completion and no failure count.
- **UI:** `components/learn/TaskWorkspace.tsx` uses the gate for every Check Answer. A failed result says the learner stays on the task until every test case passes. The Next panel states the same rule. `components/ProgressProvider.tsx` adds `v2ApplyCheckOutcome`.
- **Test:** `tests/unit/verify-v2.ts` adds 23 progression checks (pass advances and unlocks, repeat pass pays once, fail stays and keeps the next locked, unavailable changes nothing, pass after fail opens the next task, lab pass/fail, last track task, last lab -> Final Dungeon). `bun tests/unit/verify-v2.ts` -> 4,579 passed, 0 failed. `npx tsc --noEmit` exit 0.
- **Not changed:** XP amounts, timer, hints, unlocks for other tasks, accounts or saves. No deploy.
- **Known gap:** the curriculum data has 0 executable task validators (`lib/curriculum/v2/grading.ts`), so Check Answer still returns `unavailable` for all 2,200 tasks. A learner cannot reach a pass until real per-task graders exist. The public checks are examples, not runnable tests.

## Roadmap disclosure flicker, auto expand/collapse and scrolling

- **Root cause:** `app/roadmap/page.tsx` rendered each band as `<details open={isOpen} onToggle={...}>` with one `openBand` state value. React re-applied the `open` attribute on every render, which fired `toggle` again. The handler then set `openBand` to `null` or a band id, so closing one band reopened every incomplete band and changed the page height under the scroll position.
- **Fix:** new `components/RoadmapGroup.tsx` uses one native `<details>` per band with no `open` prop, no React state, no animation and no scroll action. The saved choice (`zora:roadmap:open:v2:` + learner, path, language, band) is read once on mount. The `toggle` listener saves the actual current `node.open` value only. Keys use a stable local learner id (`zora.learner.id.v1`), the mode and the band id.
- **Files:** `components/RoadmapGroup.tsx` (new), `app/roadmap/page.tsx`, `tests/integration/test-roadmap.ts` (new), `docs/roadmap-test-report.json` (new).
- **Test:** `bun tests/integration/test-roadmap.ts --base=http://127.0.0.1:3100` — 36 passed, 0 failed, at 1366x900 and 375x812. Includes 50 rapid toggles, 30 s idle (60 samples), overlap and duplicate row check, reload persistence, per-path scope, Enter/Space, blocked storage, zero console errors.
- **Not changed:** curriculum, task ids, locks, links, progress, XP, drafts, themes, account data, global CSS. No new dependency. No deploy.

## Verified grading and automatic next task (server-side)

- Added `lib/curriculum/v2/exec-graders.ts` and `POST /api/curriculum/check`: learner code runs on the server for each authored test case (stdin -> stdout compare). Python, JavaScript and TypeScript run locally; compiled tracks use `EXECUTION_API_URL`; HTML/CSS/SQL/labs stay unavailable.
- `lib/curriculum/v2/grading.ts` now calls the server route. `hasGrader` is a contract hint only.
- Starters for PY, JS and TS read the test input from standard input.
- `TaskWorkspace`: "Task Completed Successfully" panel, +10 XP float, auto-open next task after 2.2 s, focus moves to the new heading; wrong answer stays on the task and shows expected vs actual.
- Verified: `bun tests/integration/verify-grading.ts` 56/0; Playwright PY-001 -> PY-002 -> PY-003 -> PY-004 passed (10/20/30 XP, failure stays, next locks); `verify-v2` still green.
- Not done: hidden extra cases (the source has only 3 public checks per task), HTML/CSS/SQL/PLS/TSQL and lab runners, compiled runners without `EXECUTION_API_URL`, server-side persistence.

## Execution, grading, Hunter rules and Learn workspace (2026-12-17)

- Added Paiza.IO isolated runner for C, C++, Java, PHP, C#, Ruby, Go, Rust, Kotlin; local Python/JS/TS remain the fast path. C++17 and Java compilation verified. `EXECUTION_API_URL` still selects a self-hosted Piston service when set.
- Added `POST /api/curriculum/run` and shared `runTaskCode` / `runSqlTask`: custom stdin, first-sample default, stdout, compile errors, runtime errors, SQL rows, limits. Fixed the browser Pyodide stdin OSError 29 path by moving curriculum Run to the server.
- Fixed PGlite in the production Next server with `serverExternalPackages` so SQL/PL/SQL/T-SQL query grading and Run work over HTTP.
- Updated Hunter rules in `lib/curriculum/v2/engine.ts`: 17 languages x 100 = 1,700 Learn tasks, 10 XP per task, 15 XP per lab, 17 tasks / 170 XP per level, levels 1-99 bonus rule, level 100 requires all 1,700 Learn tasks, ranks E..Monarch, mastery tiers 10/25/50/75/100, Final Dungeon at Level 100 + 500 labs. Side quests now award 5 XP.
- Added hidden cases for the first 3 tasks of all 9 compiled tracks; added hardcoded sample-only detection.
- Account progress: `learner_progress` migration applied to `.localdb`, transactional merge in `progress-server.ts`, verified by `verify-progress.ts` (9/0).
- Redesigned `components/learn/TaskWorkspace.tsx` as a three-panel workspace with task log, tabs, custom input, fullscreen, keyboard shortcuts, live HTML/CSS preview and ZEO context.
- Verified: `verify-v2` 4,617/0, `verify-grading` 159/0, `verify-progress` 9/0, `verify-languages` 55/0, `verify-labs` 1,500/0, Playwright PY-001 Run/Check/auto-next PY-002 0 console errors, `tsc` and build exit 0.
- Remaining: 299 tasks without a runner/spec (184 HTML/CSS, 115 procedural SQL, 17 TypeScript compiler-error tasks), 17 manual project reviews, Final Dungeon evaluation and preview deploy not done.
- Updated preview deployment: https://zora-ed67zk-preview.freebuff.site (published 2026-12-17 01:48 UTC). Smoke checks: pages 200; PY-001 Run via Paiza returns `Hi Zora`; C++17 Run via Paiza returns `Hi Zora`; PY-001 Check Answer passes 5/5. Known preview limitation: SQL Run fails in Cloudflare Workers because PGlite cannot read `/pglite.data`; SQL works on the local server.

## Full 1,700-task audit (2026-12-18)

- Fixed 160 check values across 120 tasks (one more TSQL input; 121 tasks total): literal quote wrappers around plain-text inputs/expected outputs were removed. Kept intentional quotes in native JS/TS type tasks and JSON arrays.
- Fixed misleading first-task instructions for 12 code tracks (C, C++, Java, Python, JavaScript, TypeScript, PHP, C#, Ruby, Go, Rust, Kotlin): now they say to read a name from standard input.
- Expanded two short hints: PY-003 and JS-048.
- Added hidden boundary cases for RB-063; verified RB-063 correct (all 3 public pass) and wrong (`puts 10`) fails.
- Blocked auto-grading of capstone project tasks in `gradeCodeTask`; they need manual evidence review.
- Added `engine.refundHint`, idempotent hint numbers (`useHint(..., requestedHint)`), refund ledger kind, net `xpSpent`, `xpRefunded`, and lifetime `xpEarned` that ignores spending.
- Hint UI: paid hint buttons disable below 2 XP, left and right hint panels share state, purchased hints resync after refresh/login, duplicate click cannot buy hint 5, delivery failure refunds, leaving a task pauses its timer.
- Profile shows complete XP history (scrollable, no 24-row cut).
- PGlite now starts with `dataDir: "memory://"` for SQL/PLSQL/TSQL query grading and Run.
- Added `tests/integration/verify-all-tasks.ts` and `docs/task-audit.json`: 23,811 assertions, 1,700/1,700 task structural/contract audits passed, 500/500 labs passed, 1,367 Learn tasks gradable.
- Re-verified: verify-v2 4,617/0, verify-grading 159/0, verify-progress 9/0, verify-languages 55/0, verify-labs 1,500/0, `npx tsc --noEmit` 0, `bun run build` 0.

## Phase 3 grading repair (2026-12-18)
- Extracted the attached reference file programmatically. The saved file is 1,000,199 bytes, has no ZORA_1700_END marker, and contains 1,208/1,700 references: full C, CPP, JAVA, PY, HTML, CSS, JS, TS, PHP, CS, RB, GO; RS-001..RS-008; no KT, SQL, PLS or TSQL. Stored as private QA data in `qa/references/references-workspace.json` and validated by `tests/integration/validate-references.mjs` (`docs/reference-validation.json`).
- Added real TypeScript compiler grading for all 20 TS native tasks (TS-041..TS-060) in `lib/curriculum/v2/ts-native.ts`: allowed probes must compile, rejected probes must fail compilation, and value probes run with the configured TS runner. `tests/integration/verify-ts-native.ts` covers all 20 references plus weak/non-exhaustive wrong answers (83 checks, 0 failed).
- Added an isolated remote PostgreSQL path for SQL query grading when `SQL_GRADING_DATABASE_URL` is set: every check runs in a temporary schema inside a transaction that always rolls back. `tests/e2e/verify-sql-remote.ts` verifies correct, wrong, alias heading, destructive query and rollback cleanup against a temporary in-memory Postgres socket server (8 checks, 0 failed). PGlite stays as the local fallback. Documented the variable in `.env.example`.
- Added `tests/integration/qa-execute-references.ts` to adapt and run archived references through the real grader, including wrong and incomplete answers. Real results: PY 99 executed / 99 passed / 0 failed / 1 blocked (PY-100 project); TS 99 executed / 59 passed / 40 failed under the generic stdin adapter (all 20 native tasks pass directly); JS 95 executed / 42 passed / 53 failed under the generic stdin adapter. Remaining JS/TS mismatches need per-task stdin adapters; they are not claimed as product passes.
- Added `scripts/phase3-report.mjs` and generated `docs/phase3-report.json` / `docs/phase3-report.md` with per-language counts, exact blocked/untested IDs and infrastructure requirements.
- Not fixed: 184 HTML/CSS specs, 117 database procedure graders, 17 capstone graders, missing 492 references, deployed preview SQL without `SQL_GRADING_DATABASE_URL`, PocketBase/Better Auth/ZEO/Analytics/Final Dungeon and full 500-lab project evaluation.

## Phase 4 — reference recovery, JS/TS QA adapter, auto-advance

- Recovered the complete 1,700-task reference archive with both end markers and verified SHA-256, 17 languages, 19 support files and 99 Python stdin adapters (`qa/unpack.cjs`, `qa/references/`).
- Updated `tests/integration/validate-references.mjs`; result: 1,700/1,700 present, 1,700 valid, 17/17 languages, 0 missing.
- Wired the archived `qa/qa-archive.mjs` adapter into `tests/integration/qa-execute-references.ts` for function-style JS/TS references including arrays, objects, async functions, missing parameters and DOM tasks. JS: 99 executed, 99 passed. TS: 99 executed, 99 passed (79 via QA adapter, 20 native via real TypeScript compiler).
- Fixed TS QA harness timeouts under concurrency by running TS reference tasks sequentially in QA.
- Verified all 16 authored browser specs correct/wrong/incomplete with Chromium (`tests/integration/qa-web-specs.ts`, `docs/web-spec-execution.json`).
- Changed Learn auto-advance delay from 2200 ms to 1500 ms in `components/learn/TaskWorkspace.tsx` to open the next task within 2 seconds.
- Generated `docs/phase4-report.json` and `docs/phase4-report.md` with exact remaining IDs and root causes.

### Phase 4 verification results

- `npx tsc --noEmit` exit 0; `bun run build` exit 0.
- `verify-all-tasks`: 23,811 assertions, 1,700/1,700 audits, 1,244 gradable, 500 lab contracts, 0 failed.
- `verify-grading`: 160/0; `verify-v2`: 4,617/0; `verify-progress`: 9/0; `verify-ts-native`: 83/0; `verify-sql-remote`: 8/0.
- `verify-languages` (run separately): 55 checks passed, 0 failed. `verify-labs`: 1,500 checks passed, 0 failed (all 500 labs correct/wrong/incomplete).
- Web specs: 16/16 passed correct/wrong/incomplete. Reference validation: 1,700/1,700 present, 17/17 languages. Reference execution: PY 99/99, JS 99/99, TS 99/99 non-project tasks.
