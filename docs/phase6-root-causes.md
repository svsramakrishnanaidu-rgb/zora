# Phase 6 Root Causes

## Summary
- Total Learn tasks: 1700. Gradable after this repair: 1384. Blocked: 316. Labs: 500.
- All standard-input program tracks grade on the server through `/api/curriculum/check`.
- Infrastructure-dependent tracks remain blocked where the host cannot run the required engine or no spec is authored.

## Root causes identified
1. Production dependencies missing: `@electric-sql/pglite`, `playwright`, and `typescript` were devDependencies (fixed in prior session).
2. Over-broad compiler-error guard: removed so RS-045 and KT-041 grade as normal program tasks.
3. HTML/CSS tasks without authored browser specs: 9 (HTML) + 7 (CSS) specs exist; 182 remain unauthored.
4. SQL procedure tasks (40 per dialect, 120 total) need Oracle/SQL Server/PostgreSQL procedure runners; only query-kind tasks grade with PGlite/PostgreSQL.
5. Capstone projects (17) need human evidence review; no automated pass is allowed.
6. Native tasks in JS/PHP/CS/RB/GO were counted as blocked even though the grader runs them as standard programs. Reconciled `supported()` so they count as gradable (100 tasks moved).
7. TS/Kotlin Check Answer latency: multiple Paiza jobs; bounded retry added.
8. Task text placeholders: CS-049 and PHP-059 fixed; GO-054 empty-output ambiguity resolved.

## Root causes fixed in this session
- `tests/integration/verify-all-tasks.ts`: native tasks now counted as gradable for all code tracks.
- `tests/integration/audit-grading.ts`: removed the compiler-pattern block so RS-045 and KT-041 count as gradable programs.
- Generated `docs/phase6-blocker-inventory.json` with all 316 blocked task IDs and root causes.

## Remaining blockers
- 182 HTML/CSS tasks need authored browser specs (Playwright Chromium binary required in deployment image).
- 120 SQL/PLS/TSQL procedure tasks need native database runners.
- 17 capstones need reviewer approval; evidence route exists at `/api/curriculum/evidence`.
- Paiza.IO is a third-party dependency; set `EXECUTION_API_URL` for production reliability.
- No account database credentials available; account sync stays optional.
EOF