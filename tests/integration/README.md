# Integration tests

Checks that combine multiple modules, with PGlite for database work where possible.

- `check-foundation.ts`: applies `database/migrations` to PGlite, checks tables, indexes, RLS and rollback coverage.
- `verify-jobs.ts`: queue dedupe, claims, retries and dead-letter behavior.
- `verify-xp-idempotency.ts`: duplicate reward protection and profile write skipping.
- `verify-grading.ts`, `verify-grading-400.ts`, `verify-labs.ts`, `verify-ts-native.ts`, `verify-typescript-100.ts`, `verify-all-tasks.ts`: grading and curriculum coverage.
- `verify-execution-isolation.ts`: sandbox isolation checks.
- `verify-world-hunters*.ts`, `verify-profile-save.ts`: domain integration checks.
- `verify-sql-remote.ts` needs a configured SQL grading database; QA scripts need grading fixtures or a running server.

Run core checks with `bun run test:integration`.
