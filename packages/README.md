# Packages

Shared pure modules used by the frontend, backend, services and tests. These packages and the modules in `services/*` are listed as npm workspaces in the root `package.json`; application code imports source files through the root `@/*` alias so Next.js and Vercel keep one build and lockfile.

- `shared/`: types, formatting, internationalization, asset metadata, world definitions and profile config validation.
- `curriculum/`: tracks, labs, projects, quests, lessons, starters, progression engine and ranks.
- `analytics/`: learner profile, mistake classification, spaced review and reports.

Rules:

- No database, secret or server-only imports.
- Keep browser and server shared logic deterministic and side-effect free where possible.
- Server-only grading secrets, hidden tests and harnesses stay in `services/execution`.
