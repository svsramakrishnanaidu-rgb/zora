# Remaining Blockers and Untested Areas

Generated: 2026-12-24 completion pass

## Fixed and verified locally in this pass

- Email delivery is implemented with a Resend-compatible HTTP API (`RESEND_API_KEY`, `EMAIL_FROM`, optional `EMAIL_API_URL`).
  - Register sends a verification email; password reset sends a single-use reset email after the response.
  - Development links are hidden when email is configured. Production never shows dev links.
  - Local mock email server received requests with bearer auth, sender, recipient and correct local links.
  - Verification link redirected 307 and marked the email verified. Reset link changed the password, and reuse returned 400.
  - Unknown email addresses produce the same generic reply and send no mail.
  - Browser check showed status messages with 0 dev links and 0 console errors.
- Shared client JavaScript was reduced:
  - Progress chunk reduced from 136 KiB to 49 KiB.
  - Quest dataset (79 KiB) is now a route-only chunk for routes that need it.
  - `/learn` modern JS first load is 691 KiB raw / 213 KiB gzip.
- Local Lighthouse desktop (3-run medians):
  - `/learn`: 96 (LCP 1226 ms, TBT 52 ms).
  - `/dashboard`: 95 (LCP 1286 ms, TBT 70 ms).
- Local grading runner now caps concurrent local processes (`ZORA_LOCAL_JOB_LIMIT`, default 6 on Windows and 8 elsewhere).
  - The timeout failures from the earlier full run were caused by test-harness CPU saturation, not wrong rules.
  - Full `verify-labs.ts` rerun passed **1500/1500** checks.
- Other fixes in this pass:
  - Performance preference hook hydration.
  - Command palette Escape handling.
  - Service worker no longer caches private routes.
  - Metrics CPU/cache reporting.
  - Joined session/profile queries.
  - API rate limits and body guards.
  - Mentor streaming tail handling.
  - Parallel auth writes.
  - Curriculum memoization.
  - Lighthouse script reports one real median run instead of mixing medians.

## Local regression results (latest code)

- TypeScript `tsc --noEmit`: passed.
- Production build `next build --webpack`: passed.
- `verify-all-tasks.ts`: 1500/1500 tasks, 21,429 assertions, 0 failures (1489 auto-gradable, 11 project/manual).
- `verify-labs.ts`: 1500/1500 checks passed.
- `verify-languages.ts`: 49 checks passed, 0 failed.
- `verify-grading.ts`: 152 checks passed, 0 failed.
- `verify-quests.ts`: passed (all code quest expectations match reference solutions).
- `verify-performance-runtime.mjs`: 19/19 + passed true.
- `verify-mobile-widths.mjs`: 66/66, max overflow 0 px.
- `verify-progress.ts`: 9/9.
- `check-rpg.ts`: 23/23.
- `check-intelligence.ts`: 49/49.
- `verify-ranks.ts`: 254.
- Local mock email flow and browser checks: passed as described above.

## Remaining external blockers and owner actions

1. **Live email provider setup.** Production needs `RESEND_API_KEY` and `EMAIL_FROM` (sender on a verified domain) in Vercel. No live provider email was sent here. Without these values, production shows the email-not-configured message and hides links.
2. **Live OAuth completion.** Supabase read-only auth config shows Google and GitHub enabled, client IDs/secrets present, `site_url` set to `https://zora-snowy.vercel.app`, and redirect allowlist includes `https://zora-snowy.vercel.app/*` and `/auth/callback`. Start redirect is verified. Real sign-in still needs a user to grant consent at the provider.
3. **Compiled-language execution service.** Local compilers are absent. Paiza guest fallback passed 49/49 language checks. Public Piston API is whitelist-only (checked 2026-12-24), so no anonymous Piston fallback was added. Set `EXECUTION_API_URL` and optional `EXECUTION_API_KEY` to a self-hosted Piston-compatible service for production reliability.
4. **Production load test.** Not run to avoid disrupting live users. Local single-process PGlite load earlier had 0 errors for `/api/me` and `/learn` up to 1000 concurrent, and `/api/world-hunters` had 0 errors to 750 with Windows loopback client errors at 1000. This is not production capacity evidence.
5. **Real mobile devices.** Android and iOS hardware was not available. Chromium responsive audit passed 66/66, and mobile Lighthouse passed locally and in production.
6. **CSP hardening.** CSP still allows `'unsafe-inline'` and `'unsafe-eval'` for Next.js inline scripts and the local code runner. A nonce/hash design needs architecture work.
7. **Credential rotation.** Rotation of pre-existing AI and Supabase keys is an owner action.
8. **Capstone projects.** 11 project/manual tasks (C-100, CPP-100, JAVA-100, PY-100, JS-100, PHP-100, CS-100, RB-100, GO-100, RS-100, KT-100) require manual evidence review by design. 1489 tasks are auto-gradable.
9. **Stale old blocker counts.** The earlier 416 blocked-task list (HTML/CSS, PL/SQL, T-SQL, SQL procedures) is no longer valid for the current 15-track curriculum. Active tracks have no PL/SQL or T-SQL track, and all 100 SQL tasks are query tasks verified by the SQL suite.

## Status rule

The project stays **PARTIAL** until the owner resolves the external items above. Local fixes, builds, and verification suites are complete.
