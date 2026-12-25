# Unit tests

Fast checks with no network or database dependency. Run from the repository root with `bun`.

- `verify-resilience.ts`: circuit breakers, retries, timeouts and concurrency gate.
- `verify-shared-cache.ts`: cache single-flight, Redis lock and fallback behavior (mock Redis).
- `check-rpg.ts`: RPG classes, chapters, ranks, XP and reward rules.
- `verify-v2.ts`: curriculum counts, unlock rules, timers and retries.
- `verify-quests.ts`, `verify-ranks.ts`, `verify-languages.ts`, `verify-timers.ts`, `verify-progress.ts`: domain checks.
- `check-admin.ts`, `check-company.ts`, `check-intelligence.ts`, `check-mp.ts`, `check-zeo.ts`: service logic checks.
- `eval-bank.ts`, `eval-zeo.ts`: AI evaluation banks and runs.
