# ZORA UI Redesign (Visual Only) — Report

Branch: `ui/zora-neon-redesign` (from `main` at `7452752`). Preview only. Not merged to `main`.

## 1. Scope

Only visual appearance changed. No change to backend, APIs, Supabase/RLS, auth providers, accounts, progress, tasks, labs, grading, XP/level/rank/achievement logic, timers, hints, auto-next, Final Dungeon unlock, World Hunters, Professor Zora AI, security config or CI/CD. No new dependencies.

## 2. Palette and theme

Design tokens live in `frontend/styles/globals.css` (`@theme`) and `frontend/styles/zora-neon.css`:

| Token | Value | Use |
| --- | --- | --- |
| Burgundy | `#800020` | Sidebar, primary gradient start |
| Crimson | `#FF1744` | Active nav, primary buttons |
| Sky blue | `#38BDF8` | XP bars, progress, charts |
| Electric purple | `#9333EA` | Cards, glows, gradient mid |
| Vivid violet | `#C026FF` | Borders, focus, badges |
| White | `#FFFFFF` | Main text |
| Dark background | `#100810` | Page background |
| Card background | `#211225` | Cards and panels |

`frontend/styles/zora-neon.css` (imported after `globals.css` in `app/layout.tsx`) contains:

- Atmosphere (page gradients, route art).
- Burgundy sidebar with crimson-gradient active items and kit SVG icons (CSS mask, tinted with `currentColor`).
- Top bar, buttons, cards, badges, meters, modal, inputs, auth shell, dashboard hero, rank frame.
- Light-theme overrides, reduced-motion handling, and performance gates (`data-perf="ultra"`, `data-perf-low-data="on"`, `data-perf-particles="off"` hide route art).
- A scoped "legacy colour bridge" that maps old hard-coded Tailwind hex classes to the new palette only in dark mode, so existing pages and components pick up the theme without logic edits. Light theme keeps its own readable colours.

## 3. Assets

All kit art is under `public/assets/zora/` (design references were not copied to `public/`):

- `backgrounds/`: 15 files. Used for auth shell (`dashboard-hero.webp`, phones use `dashboard-hero-small.webp`), sidebar art (`crimson-moon-hunter.webp`), route art per route, hunter profile banner.
- `characters/`: 11 files. Used for route art (crimson hunter, silver-haired mage, professor Zora).
- `icons/`: 30 SVGs. Used for sidebar navigation icons through `[data-zora-icon]`.
- `effects/`: 3 SVGs. Used for skill tree and analytics route art.
- `Badges/`: 17 new SVGs (`level-010`…`level-100`, `rank-e`…`rank-ss`). Used as decorative milestone watermark on the dashboard hero and as decorative shield behind the earned rank badge. The existing rank badge images stay authoritative.
- Theme CSS and colour tokens: adapted into the tokens above (not copied verbatim).

No mock XP, levels, task counts or accounts from the design boards were hardcoded. The hero shows real values from `useProgress()` / `levelInfo()`.

## 4. Modified files

Tracked files changed:

- `app/layout.tsx` — import `zora-neon.css`, `themeColor`.
- `app/dashboard/page.tsx` — preload the WebP hero, new stat icon colours.
- `app/global-error.tsx` — new palette.
- `frontend/styles/globals.css` — new `@theme` tokens, updated AMOLED/light/contrast blocks.
- `frontend/components/ui.tsx` — Button, Panel, Badge, Meter, Modal, Input/Textarea/Select use the new classes.
- `frontend/components/AppShell.tsx` — `zora-app`, `data-route`, decorative `.zora-route-art`.
- `frontend/components/AppSidebar.tsx` — burgundy sidebar classes, kit icon masks.
- `frontend/components/TopNavigation.tsx` — top bar classes.
- `frontend/components/AuthShell.tsx` — auth shell class.
- `frontend/components/hunter/HunterBanner.tsx` — hero overlay, SVG milestone watermark, sky XP fill.
- `frontend/components/hunter/HunterRankBadge.tsx` — decorative kit shield behind the real badge.
- `frontend/components/profile/ProfileBanner.tsx` — default hunter banner = `dashboard-hero.webp`; custom uploads kept.
- `frontend/components/profile/ProfileCustomizer.tsx` — preview uses the same default banner; custom upload kept.
- `frontend/components/dashboard/ContinueLearningCard.tsx` — meter classes.
- `frontend/components/dashboard/WeeklyActivityChart.tsx` — neon bar gradient.
- `frontend/components/charts.tsx` — sky/violet colours.
- `frontend/components/AchievementCard.tsx` — rarity colours.
- `frontend/components/CodeEditor.tsx` — dark plum CodeMirror theme.

New files:

- `frontend/styles/zora-neon.css`.
- `public/assets/zora/{backgrounds,characters,effects,icons}/…`, `public/assets/zora/Badges/*.svg` (from the kit).
- `docs/ui-redesign.md`, `docs/ui-redesign/before-after/` (screenshots and `perf.json`).

## 5. Verification

Local production build served with Node 24 (`scripts/run-with-node24.mjs`), tested with Playwright (Chromium).

| Check | Result |
| --- | --- |
| `npm run typecheck` | exit 0 |
| `npm run lint` | exit 0 (0 errors, 135 warnings — same warning count as before) |
| `npm run build` | exit 0, all routes built |
| 34 routes at 1440×900 and 390×844 | HTTP 200, no broken images, no console/page errors, no horizontal overflow (except `/world-hunters` and `/account` which redirect to `/login?next=…` as before) |
| Sidebar navigation | dashboard → learn OK |
| Settings dialog + theme switch | Light and Dark switch OK, `html[data-theme]` updates |
| Account menu → Customize profile | dialog opens OK (default banner and custom upload preserved) |
| `/learn/HTML/1` | CodeMirror editor renders, page loads |
| `tests/unit/check-rpg.ts` | exit 0 |
| `tests/unit/verify-mfa.ts` | exit 0 |
| `tests/unit/verify-sql-safety.ts` | exit 0 |
| `tests/integration/verify-grading.ts` | exit 0 |

Visual review (screenshots): dashboard, learn, task page, studio, rpg, quests, arena, roadmap, achievements, profile, analytics, mentor and login at desktop and mobile; plus light theme and collapsed sidebar. Screenshots are in `docs/ui-redesign/before-after/after/` (before from production: `…/before/`).

Bugs found and fixed during verification:

1. `.zora-sidebar` set `position: relative`, which overrode the fixed sidebar and pushed content 1499 px down. Fixed; verified.
2. Kit badge paths used lowercase `/assets/zora/badges/…` but the files are in `Badges/` (404). Fixed; verified.

## 6. Performance (before vs after)

Measured with a fresh browser context per route, Playwright resource timing `transferSize` (includes headers/compression as served). "Before" = production `https://zora-snowy.vercel.app`; "after" = local Node 24 production build. Transfer sizes are comparable; timing values are not (local vs CDN) so they are left out.

| Route | Before bytes / requests | After bytes / requests | JS before → after |
| --- | --- | --- | --- |
| `/login` | 369,480 B / 33 | 419,715 B / 35 (now 419 KB desktop; phones use the 16 KB small hero) | 231 KB → 213 KB |
| `/register` | 365,069 B / 31 | 417,638 B / 33 | 229 KB → 213 KB |
| `/help` | 440,799 B / 36 | 464,174 B / 62 | 228 KB → 206 KB |
| `/leaderboard` | 415,459 B / 28 | 445,181 B / 53 | 250 KB → 232 KB |
| `/privacy` | 391,673 B / 28 | 420,073 B / 53 | 222 KB → 205 KB |
| `/learn` | 414,830 B / 46 | 478,727 B / 72 | 224 KB → 208 KB |

What changed: JS is about 15–20 KB lighter per page; CSS is about +6 KB (gzip); the extra ~30–50 KB is the new WebP art (dashboard hero, sidebar art, route art). Request count rises because each kit icon is its own small cached SVG. Route art is hidden under the existing performance/reduced-data settings.

Full data: `docs/ui-redesign/before-after/perf.json`.

## 7. Deployment and preview

- Branch `ui/zora-neon-redesign` committed (`e6fbe43`) and pushed to `origin`.
- Vercel Git integration created a preview deployment. The `Vercel` commit status is `success` ("Deployment has completed").
- Preview URL: https://zora-git-ui-zora-neon-redesign-svsramakrishnanaidu-rgb.vercel.app
- The preview URL is protected by Vercel Deployment Protection (SSO). An anonymous request gets a 302 to Vercel login, so the preview could not be smoke-tested from here. Open it while signed in to Vercel to check it.
- Local preview runs at http://127.0.0.1:3000 (Node 24, `scripts/run-with-node24.mjs`).
- CI/CD workflow triggers on `main` pushes and pull requests, so a branch push does not run it. A pull request to `main` (https://github.com/svsramakrishnanaidu-rgb/zora/pull/new/ui/zora-neon-redesign) will run CI before any merge.

## 8. Unresolved problems / notes
- Merge to `main` and production deploy: not done, waiting for owner approval.
- `/dashboard` "before" on production cannot be compared directly for authenticated data; the comparison list above uses public pages.
- Page weight is about 6–12% higher on public pages due to art assets; phone auth pages now use the 16 KB small hero. Desktop sidebar art is 32 KB.
- Sidebar kit icons add one small request each (~20) compared with the old icon font/Phosphor; they are cached after first load.
- Earlier security blockers from `docs/remaining-blockers.md` are unchanged.
