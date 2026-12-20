# Grading Root Causes

## Summary
- Total Learn tasks: 1700. Gradable after this repair: 1284. Blocked: 416.
- All standard-input program tracks grade on the server through `/api/curriculum/check`.
- Infrastructure-dependent tracks remain blocked where the host cannot run the required engine.

## Root causes identified
1. Production dependencies missing: `@electric-sql/pglite`, `playwright`, and `typescript` were listed as devDependencies, so production builds did not include the SQL browser and TypeScript compiler graders.
2. Over-broad compiler-error guard: `gradeCodeTask` returned `unavailable` for any task whose expected output contained "compile error". This disabled RS-045 and KT-041, which are prediction tasks graded by standard input/output.
3. HTML/CSS tasks without authored browser specs: only 16 of 200 tasks have `WEB_SPECS` entries; 184 stay unavailable by design.
4. SQL procedure tasks (39 per dialect) need Oracle/SQL Server runners that are not available; only query-kind tasks grade with PGlite/PostgreSQL.
5. Capstone projects (17) need human evidence review; no automated pass is allowed.
6. Service-style tasks (JS, PHP, CS, RB, GO, SQL, PLS, TSQL) are runnable programs but some depend on external runners.
7. TS/Kotlin Check Answer latency: grading runs multiple Paiza jobs; Workers request limits can be exceeded. Added bounded retry.
8. Task text placeholders: CS-049 and PHP-059 used `@`/`$` instead of the expected values.

## Root causes fixed
- Moved `@electric-sql/pglite`, `playwright`, and `typescript` to production dependencies.
- Removed the blanket compiler-error guard so RS-045 and KT-041 grade as normal program tasks.
- Updated `verify-all-tasks` supported-task logic to match the grader.
- Fixed CS-049 and PHP-059 question text; resolved GO-054 empty-output ambiguity.
- Added system Chrome fallback in the browser grader.
- Added one bounded retry for transient infrastructure errors in program grading.
- Added `/api/curriculum/evidence` for capstone evidence submission and review status.
- Kept all grading server-side; no XP is awarded without a verified pass.

## Remaining blockers
- Playwright Chromium binary must be installed in the deployment image (`npx playwright install chromium`) or a dedicated browser worker provided.
- Oracle and SQL Server runners are required for 117 procedure tasks across PLS and TSQL.
- 184 HTML/CSS tasks need authored browser specs.
- 17 capstones need reviewer approval; evidence route exists but review workflow is manual.
- Paiza.IO is a third-party dependency; self-hosted `EXECUTION_API_URL` is recommended for production.
- No account database credentials were available in this environment; account sync stays optional.
