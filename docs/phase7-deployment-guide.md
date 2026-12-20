# Phase 7 Deployment Guide

## Build
- Command: `npm run build` (next build --webpack). Result: PASS (prior session).

## Infrastructure needs
1. Playwright Chromium binary (`npx playwright install chromium`) for 182 HTML/CSS tasks.
2. Oracle runner for 40 PL/SQL procedure tasks.
3. SQL Server runner for 40 T-SQL procedure tasks.
4. PostgreSQL procedure runner for 40 SQL procedure tasks.
5. `EXECUTION_API_URL` for self-hosted Piston-compatible execution.
6. `DATABASE_URL` for account sync and capstone evidence review.
7. Production deps already moved: `@electric-sql/pglite`, `playwright`, `typescript`.

## Notes
- No deployment performed in this session (forbidden by master protocol).
EOF