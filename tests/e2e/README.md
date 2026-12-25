# End-to-end tests

Browser and deployed-flow checks. Start a local production server or set `BASE_URL` first.

- `verify-csp-runner.mjs`: checks main-page CSP without `unsafe-eval`, isolated runner frame CSP, and sandbox execution in Chromium.
- `verify-mobile-widths.mjs`, `verify-interactions.mjs`, `verify-redesign.mjs`, `verify-assets.mjs`: UI, responsive and asset checks.
- `verify-production.ts`: production grading verification; uses public submission endpoints without a session.
- `qa-login.mjs` (shared login helper), `capture-redesign.mjs`: QA helpers.
- `qa-sweep.ts`, `qa-web-specs.ts`, `qa-native.ts`, `qa-rebuilt-curriculum.ts`, `qa-execute-references.ts`, `runtime-grading-comprehensive.ts`: grading QA flows.
- `verify-sql-remote.ts`, `smoke-mp.sh`: environment-dependent checks.

These checks may need `QA_EMAIL`, `QA_PASSWORD`, `QA1_EMAIL`, `QA2_EMAIL` for a disposable test account. Do not use real learner credentials.
