# Architecture

ZORA keeps Next.js App Router files in the repository root so existing URLs, Vercel build settings and Vercel Git integration remain unchanged. Everything around that routing shell is split into clear modules:

- `frontend/`: UI components, CSS, browser helpers and client-side libraries.
- `backend/`: auth, database access, RPG/XP, profile, curriculum server code, platform cache/rate limits and domain services.
- `services/`: independently bounded services for AI, code execution/grading and background workers.
- `packages/`: shared types, utilities, curriculum data, progression engine and analytics.
- `database/`: Drizzle schema, SQL migrations, Supabase manifest and RLS migration.
- `infrastructure/`: CI helper scripts and production smoke checks.
- `tests/`: unit, integration, end-to-end and performance checks.
- `app/`: the thin Next.js routing layer, pages and API route handlers.

## Diagrams

The root [README](../../README.md) contains Mermaid diagrams for:

1. Authentication and sessions
2. Code grading and sandbox execution
3. Idempotent XP progression
4. Database migration and backup operations
5. CI/CD deployment and rollback

The pre-restructure inspection and file mapping are in [dependency-map.md](dependency-map.md).

## Design rules

- API route handlers in `app/api/` stay thin: validate input, call backend/services, return a response.
- Browser-only code never imports database or secret-bearing modules.
- Shared pure logic lives in `packages/` and has no server-only imports.
- Database changes require SQL migrations and manifest updates; destructive SQL is rejected by CI.
- Private learner data is never cached in the public cache and every public table has RLS enabled.
