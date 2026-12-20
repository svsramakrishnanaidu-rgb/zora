# Deployment Requirements

## Dependencies
- Install production dependencies after the update: `@electric-sql/pglite`, `playwright`, and `typescript` are now production dependencies.
- Install the Chromium binary in the deployment image: `npx playwright install chromium`.
- Set `EXECUTION_API_URL` (and optional `EXECUTION_API_KEY`) for a self-hosted Piston-compatible service, or keep Paiza.IO as the fallback.
- Set `SQL_GRADING_DATABASE_URL` to an isolated PostgreSQL database/role for SQL grading on hosts where PGlite cannot run.
- Set `DATABASE_URL` for account progress sync (optional; browser-local progress remains the fallback).
- Native language-feature tasks (JS/PHP/CS/RB/GO 041-060) run in isolated local processes. Install Node 24 + Bun, Playwright Chromium, PHP 8.4 with `pdo_sqlite`/`sqlite3`, Ruby 3.3, Go 1.23 and .NET SDK 8. They are present in `.tools/` for local runs (`ZORA_PHP_BIN`, `ZORA_RUBY_BIN`, `ZORA_GO_BIN`, `ZORA_DOTNET_BIN` can override the paths).

## Build
- Build command: `npm run build` (uses `next build --webpack`).
- OpenNext output directory: `freebuff-sites-build`.
- Typecheck before deploy: `npm run typecheck`.

## Runtime
- Use Node.js 24 LTS. Node 27 alpha breaks Next.js 16 server rendering with `e.hasOwnProperty is not a function` on every route.
- The version is pinned in `.nvmrc`, `.node-version` and `package.json` (`engines.node`).
- `node scripts/run-with-node24.mjs <script>` runs a command with the pinned Node 24 (`npm run start:node24` starts the app).
- Node.js runtime for `/api/curriculum/check` and `/api/execute` (already set to `nodejs`).
- Health check: `GET /api/health/grading` (add `?deep=1` to launch Chromium).
- Grading concurrency is bounded by `GRADING_CONCURRENCY` (default 4).
- Chromium executable path must resolve after deploy and restart.
- Isolated browser context per submission; network is blocked; JavaScript is disabled for HTML/CSS grading.
- Query timeouts: 5 seconds for programs, 6 seconds for SQL.
- Resource limits: output capped at 64,000 characters; source capped at 40,000 characters.

## Verification after deploy
- Run `GET /api/health/grading?deep=1` and confirm `ok: true`.
- Run `POST /api/curriculum/check` for one HTML, CSS, TS and SQL task and confirm the result comes from the real grader.
- Run the automated scripts: `verify-all-tasks`, `verify-grading`, `verify-languages`, `verify-ts-native`, `verify-progress`, `verify-labs`, `qa-rebuilt-curriculum`, `qa-native`.
- Current audit: 1609 gradable tasks. The 100 language-feature tasks (JS/PHP/CS/RB/GO 041-060) now have runtime harnesses and server-side hidden cases; `bun scripts/qa-native.ts` verifies all 100 references pass and wrong submissions fail.
- Archived: PL/SQL (PLS) and T-SQL (TSQL) tracks (200 tasks) were removed from the active curriculum and archived in `lib/curriculum/v2/data/archive/removed-tracks.json`. Their old completions, XP and badges stay in learner history but do not block active progression. The active curriculum is 15 languages x 100 = 1,500 Learn tasks + 500 labs = 2,000 exercises. The 13 evidence-review capstones use the admin review workflow and are not code-graded.
