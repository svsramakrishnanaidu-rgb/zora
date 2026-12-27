# QA pass and preview publish — 16 December 2026

## Live preview

- Preview URL: https://zora-ed67zk-preview.freebuff.site
- Site ID: `48c26d83-eb0c-49a3-8ce6-4056f0d04e8c`, environment `preview`.
- Last deploy: 2026-12-16T02:19:32Z, state succeeded. Inspect shows `published: true`.
- Production environment: not deployed.

## Bugs found and fixed

| Bug | Root cause | Fix | Test |
| --- | --- | --- | --- |
| `/help` prefetched `/developer` and logged 404 | `app/developer/` had only `[slug]`, no index page, while `/help` linked to `/developer` twice | Added `app/developer/page.tsx` operator guide (env var names only, no values) | QA sweep on local and live: 0 console errors |
| Direct `/learn/[track]/[n]` URL for the open task was read-only; Check Answer and Hint stayed disabled | `TrackView` set `review = fixedN !== undefined \|\| completed` | `review = completed`; locked tasks still show the lock panel | QA sweep clicks Check Answer on `/learn/HTML/1` and checks the honest "Grading unavailable" text; pass |
| Live preview logged a CSP error on every page | The preview host injects the Cloudflare Web Analytics beacon, which the CSP blocked | Added `https://static.cloudflareinsights.com` to `script-src` and `https://cloudflareinsights.com` to `connect-src` in `next.config.ts` | QA sweep on live preview: 46 visits, 0 issues |
| Roadmap groups flickered, self-expanded and changed scroll | Controlled `<details open>` plus one `openBand` state | Native `<details>` in `components/RoadmapGroup.tsx` (earlier pass) | `tests/integration/test-roadmap.ts`: 36 passed, 0 failed, local and live |

## Checks run

| Check | Result |
| --- | --- |
| `npx tsc --noEmit` | pass |
| `bun run build` | pass |
| `bun run verify:v2` | 4,556 checks passed, 0 failed |
| `bun run verify:quests` | pass |
| `bun tests/e2e/qa-sweep.ts --base=http://127.0.0.1:3100` | 46 route visits, 0 issues |
| `bun tests/e2e/qa-sweep.ts --base=https://zora-ed67zk-preview.freebuff.site` | 46 route visits, 0 issues |
| `bun tests/integration/test-roadmap.ts --base=http://127.0.0.1:3100` | 36 passed, 0 failed |
| `bun tests/integration/test-roadmap.ts --base=https://zora-ed67zk-preview.freebuff.site` | 36 passed, 0 failed |

QA sweep covers 23 routes at 1366×900 and 375×812: console errors, page errors, hydration warnings, failed requests, HTTP status, horizontal overflow. It also runs Check Answer on `/learn/HTML/1` and Run on `/learn/JS/1`.

## Not done (still open)

- Task validators: 0 of 2,200 live. Check Answer says "Grading unavailable — practice only" and awards no XP. Progression needs real validators.
- Server-side rewards, unlocks and v2 database tables.
- TypeScript and SQL runners; compiled languages need `EXECUTION_API_URL`.
- Lab project scaffolds, independent Final Dungeon evaluation.
- Lighthouse and axe runs on the new routes.
- Real Gemini/Groq reply test with the new Professor Zora prompt.
- Account sign-in, deletion and two-tab tests on the live preview (hosted Worker has no local database binding for app tables).
