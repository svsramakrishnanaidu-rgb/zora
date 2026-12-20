# Remaining Blockers

## External infrastructure required
1. Browser grading on the server needs a Chromium binary. Install it in the deployment image with `npx playwright install chromium`, or provide a dedicated isolated browser grading worker. 184 HTML/CSS tasks remain blocked until then.
2. Oracle runner required for 40 PL/SQL procedure tasks (PLS track). PGlite cannot run PL/SQL.
3. SQL Server runner required for 40 T-SQL procedure tasks (TSQL track). PGlite cannot run T-SQL.
4. 39 SQL procedure tasks need a PostgreSQL procedure runner or extended PGlite support.
5. 17 capstone projects need manual reviewer approval. Evidence submission exists at `/api/curriculum/evidence`; auto-approval is intentionally disabled.
6. Paiza.IO is a third-party dependency. Set `EXECUTION_API_URL` to a self-hosted Piston-compatible service for production reliability.
7. Account database credentials (`DATABASE_URL`) were not available in this environment; account sync remains optional and browser-local progress is the fallback.

## Blocked task counts by cause
- HTML/CSS without authored browser specs: 184
- SQL/PLS/TSQL procedure tasks: 117
- Capstone projects: 17
- Service-style tasks dependent on external runners: 80 (JS, PHP, CS, RB, GO) plus 39 per SQL dialect
- Total blocked: 416

## Not blocked but performance-sensitive
- TS/Kotlin Check Answer runs multiple Paiza jobs. On request-limited hosts, set `EXECUTION_API_URL` or reduce concurrency.
- PGlite WASM assets must be present in production builds; dependency is now in production dependencies.
