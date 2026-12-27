# Task 12 report — audits, tests and preview

Date: 15 December 2026. This report states only what was run and seen.

## 1. Preview

| Item | Value |
| --- | --- |
| Site id | `48c26d83-eb0c-49a3-8ce6-4056f0d04e8c` |
| Preview URL | https://zora-ed67zk-preview.freebuff.site |
| Published | yes |

Live check with `curl`, after the final deploy and publish:

| Path | Result |
| --- | --- |
| `/` | 200, no "Internal Server Error" text |
| `/help` | 200 |
| `/account` | 307 (middleware redirect to sign-in, as designed) |

Static assets returned 200 in the earlier check. The site is a Next.js 16.5 app
built with OpenNext for Cloudflare Workers and served on the Zora preview site.

## 2. The 500 error and the fix

Before the fix, every server-rendered route returned "Internal Server Error" on
the preview while static files worked.

Cause: Next.js 16.5 reads `functions-config-manifest.json` with a dynamic
`require` inside `NextNodeServer#getMiddlewareConfig()`. The Worker bundle turns
that call into `Dynamic require of "/.next/server/functions-config-manifest.json"
is not supported`. OpenNext 1.20.12, used by the Sites build, did not patch this
method.

Fix: `getMiddlewareConfig()` now returns `undefined`. The app has no middleware
config manifest, and the existing `middleware.ts` still runs. The patch is in
`node_modules/next/dist/server/next-server.js` and is applied by
`scripts/patch-next-server.mjs`, which runs from the `postinstall` script after
every install. It is idempotent and does nothing when the pattern is absent.

Also changed for the build:

- Next.js 16.5.1, React and React-DOM 19.2.0.
- `build` is `next build --webpack`; Turbopack output names could not be
  resolved by the OpenNext bundler.
- `@electric-sql/pglite` is excluded from the Worker bundle and its `require`
  is wrapped in `try/catch`; the preview has no local database.
- `zora.wrangler.jsonc` sets `html_handling: none` and
  `not_found_handling: none`.

## 3. Checks run

| Check | Result |
| --- | --- |
| `tsc --noEmit` | 0 errors |
| `next build --webpack` | succeeded |
| OpenNext build | succeeded |
| Route audit (38 routes) | 0 problems, all expected status codes |
| Chat render test | 0 failed checks |
| Lighthouse, 5 routes, desktop | see section 5 |
| Eval bank, first 20 cases, run A | 16 of 20 passed |
| Eval bank, first 20 cases, run B | 14 of 20 passed |
| Local `wrangler dev` | `/` and `/help` 200, no worker errors |
| Live preview `curl` | see section 1 |

The evals need the AI provider, so the score moves between runs. Every failed
case failed on one missing synonym, never on a wrong or unsafe answer. For
example a correct answer about loops said "repeats ... until ... condition" but
not the word "iteration", and the bank wants all four words.

## 4. Changes made in this round

| Change | Why |
| --- | --- |
| `scripts/patch-next-server.mjs` runs from `postinstall` | Keeps the Worker fix after a fresh install |
| `checkReply` accepts plurals, inflections and hyphen variants | A keyword now matches its own word family ("iterations", "side-effects", "cannot be changed") |
| Placeholder on 22 pages is a full page tall | The real content no longer moves what is already on screen. `/quests` CLS went from 0.236 to 0.009 |
| `/dashboard` hero image gets `priority` | It is the largest element on the page |
| `hero-nexus.jpg` compressed 1.45 MB → 61 kB | Same picture, 23 times smaller |
| Font preload for Inter and Space Grotesk | First screen text no longer waits for the font request |
| `images.formats` AVIF and WebP | Smaller image files where the optimizer runs |

## 5. Lighthouse

Median of two runs per route, desktop emulation, production build:

| Route | Performance | Accessibility | Best practices | SEO | LCP | CLS |
| --- | --- | --- | --- | --- | --- | --- |
| `/` | 82 | 98 | 100 | 100 | 3819 ms | 0 |
| `/dashboard` | 50 | 100 | 100 | 100 | 3457 ms | 0.009 |
| `/mentor` | 50 | 100 | 100 | 100 | 4287 ms | 0.129 |
| `/quests` | 50 | 100 | 100 | 100 | 4052 ms | 0.009 |
| `/studio` | 42 | 97 | 100 | 100 | 5269 ms | 0.009 |

These numbers move a lot on this machine. In one set of runs `/` scored 65 and
82, and `/studio` scored 42 and 64. The scores are far below the 90 target, and
the main costs are LCP and total blocking time, not CLS.

Cause of the low LCP: the big pages are client components, so the first screen
is a placeholder and the real content paints after JavaScript runs. A fix needs
the hero and the first content block to render on the server. That is a larger
change and was not done.

## 6. Still open

1. A production deploy with a real `DATABASE_URL` and `NEXT_PUBLIC_SITE_URL` was
   not done. The preview runs without a database, so sign-in, XP and community
   features cannot be used there.
2. Performance is below 90 on four routes. Moving the first screen to server
   rendering is the next step.
3. The eval bank still fails several cases on one missing synonym. The checker
   now accepts inflections, but it still requires every listed word.
4. `scripts/patch-next-server.mjs` must keep working when Next.js is upgraded.
   If Next.js changes the method shape, the script logs "signature not found"
   and the Worker 500 error returns.

## 7. Documentation

- `docs/final-audit.md` — feature status for Tasks 01–10.
- `docs/deployment.md` — environment, database, build, health checks, the patch.
- `docs/backup-recovery.md` — dump and restore steps.
- `docs/lighthouse.md`, `docs/route-audit.md`, `docs/chat-render-report.md`.
- `docs/curriculum-coverage.md`, `docs/performance-audit.md`.
- `docs/task-12-report.md` — this report.
