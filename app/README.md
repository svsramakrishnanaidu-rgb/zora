# Next.js App Router shell

This directory is the Next.js App Router entry point and must stay at the repository root for existing URLs and Vercel builds.

- `page.tsx`, `layout.tsx`, route folders: pages and layouts; UI components come from `frontend/components`.
- `api/**/route.ts`: thin HTTP adapters that validate requests, call `backend/*`, `services/*` or `packages/*`, and return responses.
- `globals.css` moved to `frontend/styles/globals.css` and is imported by `layout.tsx`.

Do not put reusable business logic, database schema or service implementations here. Keep secrets server-side and keep private pages gated by `middleware.ts` plus route session checks.
