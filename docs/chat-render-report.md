# ZEO chat render and stability results

Generated: 2026-12-14T02:28:07.742Z
Base URL: http://127.0.0.1:3000

Fixtures are deterministic. They test the interface, not the model.

## Long answer rendering

| Check | Result | Detail |
| --- | --- | --- |
| All 12 messages render | PASS | 12 of 12 articles |
| 100-word answer keeps its last line | PASS | END-OF-ANSWER-100-0 present in the page |
| 500-word answer keeps its last line | PASS | END-OF-ANSWER-500-1 present in the page |
| 1000-word answer keeps its last line | PASS | END-OF-ANSWER-1000-2 present in the page |
| 2000-word answer keeps its last line | PASS | END-OF-ANSWER-2000-3 present in the page |
| 5000-word answer keeps its last line | PASS | END-OF-ANSWER-5000-4 present in the page |
| 10000-word answer keeps its last line | PASS | END-OF-ANSWER-10000-5 present in the page |
| No message is clipped by line clamp or hidden overflow | PASS | 0 clipped messages |
| Composer never covers the answer | PASS | last message bottom 657 px, composer top 705 px |
| Last line reachable inside the scroll area | PASS | last bottom 657 px, scroller bottom 705 px |
| Tables can scroll horizontally | PASS | table 952 px in 952 px container, overflow-x auto |
| Code block keeps its shape | PASS | first line: def find_max(values): |
| Long URLs render as links | PASS | 6 long link(s) |
| Copy copies the complete answer | PASS | 9748 characters copied, fixture has 9633 |
| Jump to latest appears and works | PASS | button visible, returned true |

## Long conversation and memory

| Check | Result | Detail |
| --- | --- | --- |
| 200 message conversation stays responsive | PASS | heap 11 MB → 15 MB (+4.5 MB), 7729 DOM nodes |
| Long thread is scrollable | PASS | scroll height exceeds the viewport |

## Responsive matrix (Chromium emulation)

| Check | Result | Detail |
| --- | --- | --- |
| 320px dashboard has no horizontal overflow | PASS | overflow 0 px, 0 console errors, navigation hidden |
| 320px ZEO composer is fully visible | PASS | composer inside the viewport, 320 px wide, message text 16px, overflow 0 px |
| 360px dashboard has no horizontal overflow | PASS | overflow 0 px, 0 console errors, navigation hidden |
| 360px ZEO composer is fully visible | PASS | composer inside the viewport, 360 px wide, message text 16px, overflow 0 px |
| 375px dashboard has no horizontal overflow | PASS | overflow 0 px, 0 console errors, navigation hidden |
| 375px ZEO composer is fully visible | PASS | composer inside the viewport, 375 px wide, message text 16px, overflow 0 px |
| 390px dashboard has no horizontal overflow | PASS | overflow 0 px, 0 console errors, navigation hidden |
| 390px ZEO composer is fully visible | PASS | composer inside the viewport, 390 px wide, message text 16px, overflow 0 px |
| 414px dashboard has no horizontal overflow | PASS | overflow 0 px, 0 console errors, navigation hidden |
| 414px ZEO composer is fully visible | PASS | composer inside the viewport, 414 px wide, message text 16px, overflow 0 px |
| 768px dashboard has no horizontal overflow | PASS | overflow 0 px, 0 console errors, navigation hidden |
| 768px ZEO composer is fully visible | PASS | composer inside the viewport, 768 px wide, message text 16px, overflow 0 px |
| 1024px dashboard has no horizontal overflow | PASS | overflow 0 px, 0 console errors, navigation visible |
| 1024px ZEO composer is fully visible | PASS | composer inside the viewport, 714 px wide, message text 16px, overflow 0 px |
| 1280px dashboard has no horizontal overflow | PASS | overflow 0 px, 0 console errors, navigation visible |
| 1280px ZEO composer is fully visible | PASS | composer inside the viewport, 970 px wide, message text 16px, overflow 0 px |
| 1366px dashboard has no horizontal overflow | PASS | overflow 0 px, 0 console errors, navigation visible |
| 1366px ZEO composer is fully visible | PASS | composer inside the viewport, 1056 px wide, message text 16px, overflow 0 px |
| 1440px dashboard has no horizontal overflow | PASS | overflow 0 px, 0 console errors, navigation visible |
| 1440px ZEO composer is fully visible | PASS | composer inside the viewport, 1130 px wide, message text 16px, overflow 0 px |
| 1920px dashboard has no horizontal overflow | PASS | overflow 0 px, 0 console errors, navigation visible |
| 1920px ZEO composer is fully visible | PASS | composer inside the viewport, 1350 px wide, message text 16px, overflow 0 px |
| 2560px dashboard has no horizontal overflow | PASS | overflow 0 px, 0 console errors, navigation visible |
| 2560px ZEO composer is fully visible | PASS | composer inside the viewport, 1350 px wide, message text 16px, overflow 0 px |
