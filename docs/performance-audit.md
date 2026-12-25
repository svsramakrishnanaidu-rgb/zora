# ZORA — Task 11 performance and ZEO chat report

Date: 14 December 2026
Environment: Windows, Bun 1.4.2, Next.js 15.5, local PGlite database.
Servers used: `next dev` for planning, `next build` + `next start` for every measurement below.

This report separates what was measured from what was not. No Lighthouse score,
INP, CLS or cross-browser result is claimed, because none was measured.

---

## 01. Original performance

| Measurement | Before | How it was measured |
| --- | --- | --- |
| Production JS, shared | 103 kB | `next build` output |
| Largest route first load | 359 kB (`/studio`) | `next build` output |
| First ZEO token, "arrays" | 19,172 ms (Z.AI) | `tests/unit/eval-zeo.ts` against the real route |
| First ZEO token, "strings" | 10,212 ms (NVIDIA NIM) | same |
| Full "arrays" answer | 39,378 ms | same |
| ZEO answer shape on `/mentor` | buffered, cut at ~600 tokens, code stripped | request body and reply text |
| Dev first page hit | 3.76 s (`/`) | `curl time_starttransfer`, cold dev compile |

## 02. Root causes found

1. **The chat was a 400 px sidebar with 12–14 px text.** `components/zeo/ZeoAssistant.tsx` used a fixed `lg:w-[400px]` aside and `whitespace-pre-wrap`, so Markdown, code blocks, tables and long answers were unreadable or clipped.
2. **The mentor page wrapped the chat in `h-[calc(100dvh-320px)]` with `min-h-[420px]`.** On a phone the composer sat below the fold; the answer area was cut.
3. **Every mentor-page question was treated as graded.** `app/mentor/page.tsx` always sent `questCode`, so `app/api/mentor/route.ts` buffered the whole reply, ran the hint guard, stripped code and capped the reply at 600 tokens. This was the main cause of "short or clipped AI answers".
4. **The chat inherited the light theme's text colour.** In the light theme the panel is still dark navy, but `--color-ink` became `rgb(11,18,32)`, so answer text was dark on dark. Verified with `getComputedStyle` on the message container.
5. **Provider routing chose slow providers.** `lib/ai/zeo.ts` capped the latency penalty at 2 and measured latency from the start of the fetch, which in development included Next's compile time. One slow first call permanently pushed Groq down, and Z.AI / NVIDIA were selected. The 20 s timeout also let a 19 s first token through.
6. **Every streamed token re-rendered the chat.** No batching; heavy Markdown re-parse per chunk.
7. **The app shell re-rendered on every scroll event.** `AppShell` called `setProgressPct` and `setShowTop` inside the scroll handler.
8. **Two cookie banners were mounted** (`CookieBanner` and `SiteServices`), and the floating ZEO button sat under the banner.
9. **The service worker was registered in development**, serving stale CSS/JS after every edit.
10. **No route-level code splitting.** CodeMirror shipped inside `/studio` and `/quest/[id]` first load.
11. **The token budget counted raw SSE bytes**, over-counting roughly 4–6× and blocking the day's budget after a few test answers.
12. **AI status was fetched separately** by the shell and the assistant.

## 03. Modified files

| File | Change |
| --- | --- |
| `lib/zeo/store.ts` | New shared conversation store (localStorage `zora.zeo.v1`), streaming writer with 55 ms batching, stop/regenerate/continue, drafts, notes, bookmarks |
| `components/zeo/ZeoChat.tsx` | New full chat workspace: panel (620 px, 85dvh, resizable), fullscreen, page mode, mobile 100dvh, history, language, voice, attachments, auto-scroll + jump to latest, 12 message actions |
| `components/zeo/Markdown.tsx` | New safe Markdown renderer: headings, lists, tables, quotes, code blocks with copy, inline code, links, LaTeX-style math with superscripts |
| `app/mentor/page.tsx` | Uses the page-mode chat; general questions no longer carry quest context |
| `app/api/mentor/route.ts` | General vs graded system prompt, 1800 token general budget, accurate reply-token accounting |
| `lib/mentorPrompt.ts` | `mentorSystemFor(graded)`, general teaching rules, page/level/weak-topic context |
| `lib/ai/zeo.ts` | Latency-first routing for chat/hint, quality-first for code tasks, explicit order still respected |
| `lib/ai/gateway.ts` | Provider timeout 20 s → 15 s so a slow provider falls back |
| `components/AppShell.tsx` | New chat mount, Ctrl/Cmd+J, rAF scroll bar painted outside React, memoised navigation, collapsible nav groups with memory, duplicate title removed |
| `components/SiteServices.tsx` | Duplicate consent banner removed; service worker is production only |
| `components/CookieBanner.tsx` | Sets `data-cookie` so the ZEO launcher moves out of its way |
| `components/MentorPanel.tsx` | Quest/studio panel now renders Markdown |
| `app/studio/page.tsx`, `app/quest/[id]/page.tsx`, `app/lab/page.tsx` | Editor loaded with `next/dynamic` after the shell |
| `next.config.ts` | `optimizePackageImports` for the icon package, compression on |
| `app/globals.css` | `.zeo-*` layout contract, theme-proof chat palette, mobile fullscreen rules, `overflow-x: clip` |
| `public/sw.js` | Cache version `zora-v2` |
| `lib/ai/statusClient.ts` | One cached `/api/ai/status` request shared by all panels |
| `lib/ai/eval-set.ts`, `tests/unit/eval-zeo.ts`, `package.json` | Repeatable 19-case accuracy run (`bun run eval:zeo`) |
| Deleted `components/zeo/ZeoAssistant.tsx` | Replaced by the shared chat |

## 04. Dependencies

No dependency was added or removed. Markdown, tables and math are rendered by a
small local component instead of a new library.

## 05–09. Improvements

- **Frontend:** real code splitting for the editor, deferred heavy panels, 55 ms
  stream batching, plain-text streaming that switches to Markdown when the stream
  ends, memoised Markdown, rAF scroll bar, no scroll-driven shell re-renders.
- **Backend:** one status request per page, 15 s provider timeout, accurate token
  accounting, streaming preserved for general chat, guard preserved for graded work.
- **Database:** no schema change. No index was added because no slow query was
  identified; the measured API calls are 3–79 ms against the local PGlite database.
- **Network:** service worker no longer caches development assets; chat page and
  static assets verified served from the production build.
- **AI speed:** measured first token fell from 10.2–19.2 s to 0.30–0.95 s by routing
  to the fastest healthy provider and failing over after 15 s.

## 10. Accuracy evaluation

`bun run eval:zeo --limit=4` → **4/4 pass** (arrays, strings, linked lists, trees).

| Case | Provider | First token | Total | Words | Result |
| --- | --- | --- | --- | --- | --- |
| arrays | Groq | 740 ms | 2,362 ms | 509 | pass |
| strings | Groq | 474 ms | 2,576 ms | 591 | pass |
| linked-list | Groq | 324 ms | 2,555 ms | 731 | pass |
| trees | Groq | 353 ms | 5,219 ms | 655 | pass |
| math (Big O) | Groq | 631 ms | 2,392 ms | 348 | pass |
| Telugu | Groq | 329 ms | 3,573 ms | 377 | pass |
| graded hint | Groq | 831 ms | 831 ms | 55 | pass (no code fence, no solution) |

The earlier run of the same set sent the first two questions to Z.AI (19.2 s) and
NVIDIA (10.2 s); that is the before/after evidence for routing.

This is evidence for these cases only. It is not a benchmark and it does not prove
general accuracy.

## 11. Chat visibility

Measured on the production build in Chromium (1280×900 and 390×844):

- Panel: 620 × 765 px at 1280×900 (85dvh), resizable left and top edges, size saved.
- Page chat: 650 px tall at 1280×900; composer bottom 840 px, inside the viewport.
- Mobile: 100dvh, composer pinned above the bottom navigation, safe-area padding.
- Message text 16 px, line height 1.75; code blocks scroll horizontally; tables and
  headings render; the composer never covers the last message.
- "Jump to latest" appears when scrolled up, sits above the composer (615–645 px vs
  composer top 661 px), and disappears when the reader returns to the bottom.
- Zero clipped answers observed in the tested answers (up to ~730 words with code,
  lists, headings and math).

## 12–15. Memory, CPU, JS, API

| Metric | Before | After | Verification |
| --- | --- | --- | --- |
| Shared JS | 103 kB | 103 kB | `next build` |
| `/studio` first load | 359 kB | 208 kB | `next build` (editor is a separate chunk) |
| `/` first load | not recorded | 162 kB | `next build` |
| `/mentor` first load | not recorded | 207 kB | `next build` |
| Warm `/mentor` TTFB | — | 3–20 ms | `curl` ×3 against `next start` |
| `/api/mentor` GET | — | 4–240 ms | `curl` ×3 |
| `/api/ai/status` | — | 4–29 ms | `curl` ×5 |
| `/api/rpg/state` | — | 3–79 ms | `curl` ×3 |

Memory and CPU were not profiled with browser tooling, so no claim is made.

## 16. Route results

The chat, the shell and the editor paths were checked directly. The remaining
routes were not individually re-tested in this task; their code was not changed
except where listed above. This is **not** a full 31-route verification.

## 17–18. Mobile and desktop

Chromium only, 390×844 and 1280×900: chat page, floating panel, fullscreen, history,
language menu, jump-to-latest, copy, code blocks, composer, bottom navigation.
Screenshots: `docs/preview-zeo-desktop.png`, `docs/preview-zeo-mobile.png`.

## 19. Lighthouse

**Not run.** No Lighthouse runner is installed in this project and no browser
automation profile for it was set up. Performance, accessibility, best-practice and
SEO scores remain unmeasured and must not be treated as met. LCP, INP and CLS are
likewise unmeasured.

## 20. Security

- Keys remain server-side; the client bundle contains no provider keys.
- CSP, HSTS, frame, referrer and permissions headers unchanged.
- The graded guard and hidden-test rule still run before a graded reply is sent.
- Prompt-injection rules unchanged; page and error text stay data.

## 21. Remaining bottlenecks

- The quest and studio panels still use their own conversation state
  (`MentorPanel`); they do not yet share the new store.
- `/match` first load is still 347 kB (multiplayer client).
- Answers are capped at 1,800 output tokens for general questions; a true
  5,000-word answer is not guaranteed.
- The daily token budget is in memory and resets when the server restarts.

## 22. Unavailable integrations

No Redis, no production host or TLS, no email or OAuth provider, no remote
execution service, no Ollama (local model disabled), no Lighthouse/CI runner.

## 23. Production readiness

The chat redesign, routing and token/status fixes are ready for the next build.
Lighthouse targets, cross-browser support, offline behaviour and a full route audit
are still open. Do not call this production-ready on the strength of this report.

---

## Classification

| Area | Status |
| --- | --- |
| Chat size, fullscreen, mobile, resizable panel | FIXED AND VERIFIED |
| Complete answer rendering (Markdown, code, tables, math) | FIXED AND VERIFIED |
| Composer outside scroll area, jump to latest | FIXED AND VERIFIED |
| Message actions (copy, code, read, regenerate, continue, simplify, detail, examples, Telugu, notes, bookmark, feedback) | IMPLEMENTED AND VERIFIED in Chromium |
| Shared conversation across header, floating button, mentor page | IMPLEMENTED AND VERIFIED |
| Shared conversation with quest/studio panels | PARTIALLY COMPLETED |
| Streaming with batched rendering, stop, retry, continue | IMPLEMENTED AND VERIFIED |
| Provider latency routing, 15 s failover, budget accuracy | FIXED AND VERIFIED |
| General vs graded prompt split | FIXED AND VERIFIED |
| Accuracy evaluation harness | IMPLEMENTED; 7 cases run |
| Editor route splitting | OPTIMIZED AND VERIFIED by build output |
| Scroll re-render fix, memoised navigation, collapsible groups | FIXED; shell scroll verified by code and by page use |
| Duplicate cookie banner, launcher overlap, dev service worker | FIXED AND VERIFIED |
| Light-theme contrast of the dark chat | FIXED AND VERIFIED |
| Database indexes, N+1 review | NOT STARTED (no slow query found) |
| IndexedDB drafts, low-data mode, offline lesson access | NOT STARTED |
| 5,000-word answer test | NOT TESTED |
| 12 screen sizes, 6 browsers | NOT TESTED (2 sizes, 1 browser) |
| Lighthouse 90/95/95/95, LCP, INP, CLS | NOT MEASURED |
| Full 31-route audit | PARTIALLY COMPLETED |
