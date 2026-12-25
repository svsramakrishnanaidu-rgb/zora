# Tests

Run commands from the repository root so fixtures and report paths resolve.

## Unit

`tests/unit/` — pure logic and contract checks:

```bash
bun tests/unit/verify-resilience.ts
bun tests/unit/verify-shared-cache.ts
bun tests/unit/check-rpg.ts
bun tests/unit/verify-v2.ts
bun run test:unit
```

## Integration

`tests/integration/` — PGlite database, queue, XP, grading and world-hunters checks:

```bash
bun tests/integration/check-foundation.ts
bun tests/integration/verify-jobs.ts
bun tests/integration/verify-xp-idempotency.ts
bun run test:integration
```

Some grading checks need local runtimes or Playwright Chromium; see `docs/deployment-requirements.md`.

## End-to-end

`tests/e2e/` — browser, CSP, responsive and production checks. Most need a running server:

```bash
BASE_URL=http://127.0.0.1:3004 node tests/e2e/verify-csp-runner.mjs
BASE_URL=http://127.0.0.1:3003 node tests/e2e/verify-mobile-widths.mjs
bun tests/e2e/verify-production.ts
```

## Performance

`tests/performance/` — database volume benchmark and load tools:

```bash
bun tests/performance/bench-db-volume.ts
node tests/performance/load-test-local.mjs
node tests/performance/load-generator-worker.mjs
node tests/performance/load-test-distributed.mjs
```

Never run large load tests against production without explicit authorization and isolated infrastructure.
