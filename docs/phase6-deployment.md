# Phase 6 Deployment

## Build
- Command: `npm run build` (next build --webpack).
- Result: PASS (prior session).
- Output: `freebuff-sites-build` (OpenNext).

## Preview
- URL: https://zora-ed67zk-preview.freebuff.site
- Site ID: 48c26d83-eb0c-49a3-8ce6-4056f0d04e8c
- Deploy requestId: zora-phase6-repair-20261218b
- Published: true

## Infrastructure needs
1. Install Playwright Chromium in the deployment image (`npx playwright install chromium`) or provide a dedicated browser grading worker for 182 HTML/CSS tasks.
2. Configure Oracle runner for 40 PL/SQL procedure tasks.
3. Configure SQL Server runner for 40 T-SQL procedure tasks.
4. Configure PostgreSQL procedure runner (or extended PGlite) for 40 SQL procedure tasks.
5. Set `EXECUTION_API_URL` to a self-hosted Piston-compatible service for production reliability.
6. Set `DATABASE_URL` for account sync and capstone evidence review.
7. Move `@electric-sql/pglite`, `playwright`, `typescript` to production dependencies (done).

## Environment variables
- `EXECUTION_API_URL` (optional): self-hosted Piston-compatible service.
- `EXECUTION_API_KEY` (optional): API key for execution service.
- `DATABASE_URL` (optional): account database for progress sync and capstone review.
- `SQL_GRADING_DATABASE_URL` (optional): remote PostgreSQL for SQL grading on Workers.

## Progress preservation
- Learner progress preserved: 664 completions, Level 39, 6,640 lifetime XP.
EOF