# Speed and accuracy pass

Date: 26 December 2026
Base commit: `df5cd16` (main after the Neon redesign merge)
Environment: Windows, local production build (`next start`), local PGlite, Chromium via Lighthouse 13 (desktop, simulated throttling). Numbers are local only; production hardware is different.

## 1. What changed

### Speed

| File | Change |
| --- | --- |
| `next.config.ts` | Long cache headers for `/assets/*`, `/fonts/*`, `/icons/*` and `/hero-nexus.jpg`: `public, max-age=604800, stale-while-revalidate=86400`. Before, every visit re-validated these files (`Cache-Control: public, max-age=0`). `/api/*` stays `no-store`; `/sw.js` still re-validates. |
| `frontend/components/AppShell.tsx` | Preloads the route art for the current route (`ROUTE_ART` map, same files as `zora-neon.css`). The art is a CSS background, so the browser found it late. |
| `app/dashboard/page.tsx` | Hero preload now has a mobile image for screens up to 640 px and a responsive `imageSrcSet` (960w and 1440w) for wider screens. |
| `frontend/components/profile/ProfileBanner.tsx` | The Hunter banner serves `dashboard-hero-small.webp` on phones and offers `dashboard-hero-960.webp` (34 KB) and `dashboard-hero.webp` (67 KB) to larger screens. Custom banners are unchanged. |
| `public/assets/zora/backgrounds/dashboard-hero-960.webp` | New 960 × 320 WebP made from the existing hero art (34 KB). |

### Accuracy

| File | Change |
| --- | --- |
| `frontend/lib/runner.ts` | New `normalizeConsoleOutput`: console output comparison keeps line breaks. Two lines no longer match one line with a space. NBSP and CR-only line ends are normalised. |
| `frontend/components/QuestWorkspace.tsx` | Console quests use `normalizeConsoleOutput` instead of `normalizeText`. HTML text checks keep the old collapsing rule. |
| `services/execution/exec-graders.ts` | Output normalisation handles lone CR line ends and NBSP. `deepEqual` now treats two `NaN` values as equal, like the rebuilt grader. |
| `services/execution/rebuilt/grader.ts` | Same normalisation update for SQL and other rebuilt checks. |

## 2. Measurements (local)

| Check | Before | After |
| --- | --- | --- |
| `/learn` desktop Lighthouse performance | 86 | 93 |
| `/learn` desktop LCP | 2,429 ms | 1,521 ms |
| `/dashboard` desktop Lighthouse performance | 84–85 | 90 |
| `/dashboard` desktop LCP | 2,413–2,417 ms | 1,741 ms |
| `/dashboard` desktop page weight | 470 KiB | 438 KiB |
| Dashboard banner on a 390 px phone | `dashboard-hero.webp` 67 KB | `dashboard-hero-small.webp` 16 KB |
| `/assets/zora/backgrounds/dashboard-hero.webp` cache header | `public, max-age=0` | `public, max-age=604800, stale-while-revalidate=86400` |
| `/fonts/inter-400.woff2` cache header | `public, max-age=0` | `public, max-age=604800, stale-while-revalidate=86400` |

Real (unthrottled) Chromium LCP on this host stayed about 1.3 s for `/dashboard` and `/learn`; the gain is under Lighthouse's simulated slow network.

## 3. Checks run

- `npm run typecheck`: pass.
- `npm run lint`: 0 errors, 135 warnings (same as before).
- `npm run build`: pass.
- `tests/integration/verify-grading.ts`: 152 checks passed, 0 failed.
- `tests/unit/verify-quests.ts`: every code quest expectation matches its reference solution.
- `tests/unit/check-rpg.ts`, `tests/unit/verify-ranks.ts`, `tests/unit/verify-mfa.ts`, `tests/unit/verify-sql-safety.ts`: pass.
- Route and interaction check (`zora-check.mjs`): 34 routes at 1440×900 and 390×844 return 200, 0 broken images, 0 console errors, 0 overflow (same expected redirect of `/account` to `/login`), sidebar, settings, theme switch, profile dialog and the task editor work.
- Mobile/desktop hero selection: phone loads the 16 KB hero, desktop loads the full hero, no image errors.
- ZEO answer set `tests/unit/eval-zeo.ts --limit=19` against the local server: 19/19 pass, median first token 692 ms.

## 4. Limits

- Lighthouse numbers are local, desktop form factor only. Production scores were not re-measured.
- The 960w banner variant is chosen on screens where it covers the box at 1× density; high-density screens still get the 1440w file to stay sharp.
- Console quest comparison is stricter now: a quest whose reference output spans two lines needs two lines. `verify-quests` confirms all existing quest references still match.
- About 47 KiB of shared framework JavaScript is still reported as unused on first load. It was not split in this pass.
