# Grading and deployment requirements

ZORA can serve the Learn interface even when a language runner is unavailable. Check the runtimes you intend to offer before opening a deployment to learners.

## Build

Use **Node.js 24** with the versions in [the project manifest](../package.json) and [.nvmrc](../.nvmrc). The build uses webpack. For local Cloudflare previews, use `zora.open-next.config.ts` and `zora.wrangler.jsonc`. Stage the worker entry and assets under `zora-sites-build/` before running `wrangler dev --config zora.wrangler.jsonc`. Set `ZORA_BUN` to override the Bun executable.

```bash
npm ci
npm run typecheck
npm run build
npm run start:node24
```

See the [deployment guide](deployment.md) for environment variables, account storage and migrations.

## Choose the runtimes

| Feature | What the host needs |
| --- | --- |
| HTML and CSS | Install Chromium with `npx playwright install chromium` on local hosts. The [browser launcher](../lib/curriculum/v2/rebuilt/browser.ts) selects bundled Chromium on Vercel. |
| TypeScript | Ship TypeScript, QuickJS and the WebAssembly runtime files listed in [next.config.ts](../next.config.ts). |
| SQL | Ship PGlite. Where the SQL runner supports a remote database, use a separate PostgreSQL database and role through `SQL_GRADING_DATABASE_URL`. Keep account storage separate. |
| Compiled programs | Set `EXECUTION_API_URL` for a Piston-compatible service and provide `EXECUTION_API_KEY` if required. The [adapter](../lib/curriculum/v2/exec-graders.ts) can use local tools or Paiza.IO on supported tracks. Check where a submission will run before enabling it. |
| Account sync | Set `DATABASE_URL` using the [database guide](deployment.md#3-database). |

For native language features in tasks 041–060 of JS, PHP, C#, Ruby and Go, check the matching harness in [native graders](../lib/curriculum/v2/native). The development toolchain includes Node 24, Bun, Playwright Chromium, PHP 8.4 with `pdo_sqlite` and `sqlite3`, Ruby 3.3, Go 1.23 and .NET SDK 8. The local `.tools/` directory is ignored by Git. Set `ZORA_PHP_BIN`, `ZORA_RUBY_BIN`, `ZORA_GO_BIN` or `ZORA_DOTNET_BIN` to override local paths.

## Runtime checks

1. Run the [local checks](../README.md#verification). Some additional suites require private fixtures, installed language runtimes or a running server.
2. Check `GET /api/health/grading` on the deployed host. The [extended check](../app/api/health/grading/route.ts) at `GET /api/health/grading?deep=1` exercises a browser page and a database query. Inspect the individual results if the response is 503.
3. Test each supported runner in a test environment with a correct submission and a deliberately incorrect one. For `POST /api/curriculum/check`, distinguish `unavailable` from `failed`. Only a verified pass should receive credit.
4. Confirm that repeating a passing task leaves XP unchanged. Check account persistence separately after a reload.

The [submission endpoint](../app/api/curriculum/check/route.ts) caps source at 40,000 characters. The [execution module](../lib/curriculum/v2/exec-graders.ts) defines a five-second program timeout and a six-second SQL timeout. It also truncates local program output at 64,000 characters per stream. Check individual runner limits when diagnosing slow cases.

Keep `/api/curriculum/check` and `/api/execute` on the Node.js runtime. The [rebuilt grader](../lib/curriculum/v2/rebuilt/grader.ts) defaults to four concurrent jobs through `GRADING_CONCURRENCY`. Its HTML and CSS browser contexts disable JavaScript and block service workers.

## Interpret the reports

The [December 21, 2026 production run](production-verification.json) checked 400 tasks across HTML, CSS, TypeScript and SQL without a learner session. It did not test learner account sync or every active track.

The [current curriculum](../lib/curriculum/v2/engine.ts) has 1,500 Learn tasks and 500 labs. PL/SQL and T-SQL are [archived](../lib/curriculum/v2/data/archive/removed-tracks.json). Their prior completions, XP and badges stay in learner history.
