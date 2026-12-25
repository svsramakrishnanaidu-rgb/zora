# Services

Supporting services separated from the Next.js route layer:

- `ai/`: Professor Zora AI gateway, providers, hints, tutor fallback, budgets, health, evaluations and memory/store helpers.
- `execution/`: code execution and grading adapters, browser/PGlite/TS sandboxing, language specs, hidden tests and retry/breaker protections.
- `worker/`: durable background job queue, handlers, scheduler and the standalone worker entry point.

These modules are imported by route handlers or run as separate processes. They use shared packages from `packages/` and backend helpers from `backend/`. Each service is an npm workspace package (`@zora/ai`, `@zora/execution`, `@zora/worker`) so it can get its own scripts and deployment pipeline later.
