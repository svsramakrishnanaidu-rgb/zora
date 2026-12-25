# ZORA upgrade progress

Date: 15 December 2026.

## Phase checklist

| Phase | Scope | Status |
| --- | --- | --- |
| 1 | Stability and QA fixes, curriculum import | Partially completed (see below) |
| 2 | Performance | Not started this round |
| 3 | ZEO AI companion and workspace | Floating window done earlier; advanced modes, memory and modes not started |
| 4 | Curriculum content | 82 supplied lessons imported; question bank and translations not expanded |
| 5 | UX, navigation, themes | Not started this round |
| 6 | Online, accounts, multiplayer | Not started this round |
| 7 | Career, projects, visual learning | Not started this round |
| 8 | Production readiness | Not started this round |

## Phase 1 changes

- Imported all 82 supplied lessons from the uploaded supplement (HTML reader with `instructorOnly`).
  Public content is in `lib/curriculum/supplement-data.ts`; grading keys and reference code are
  in `lib/curriculum/supplement-keys.ts` and imported only by `app/api/lessons/check/route.ts`.
- Coverage is now 84 published lessons plus 42 quest-only levels: 0 levels without content,
  0 curriculum validation issues.
- Lesson page `/lesson/[level]` renders supplement lessons with concept, worked example,
  walkthrough, JavaScript lab against real tests, hint, server-checked quiz, further reading.
- Roadmap and Offline Center read the new lessons; offline download default is the first
  published lesson (Z07).
- Z01: boss quiz stages are built from real quest tests/checks; options are distinct and never
  `undefined`; all 12 chapters build 6 playable stages (7 and 8 use generated markup/style facts).
- Z03: dashboard uses the shared `formatPercent` helper.
- Z04: all level displays use `rpgLevel` and total XP.
- Z05: local ZEO hint is now a guiding question, not the solution line.
- Z06: light theme no longer overrides ZEO's dark chat palette; dashboard banner text stays light.
- Z08: runner shows a beginner-friendly message for missing returns, NaN and common JS errors.
- Z10: interview shows the real question count, marks guest requirements before start, and shows
  a local score with missed topics and recommendations.
- Z11: arena and interview prompts include the quest title and goal contract.
- Z12: Java/C++ Run stays disabled until a code service is configured; learner-facing setup
  text removed from Lab and Help.
- Z14: Start and Skip are usable from the first frame, animation is faster, returning visitors
  skip the intro.
- Z09: `Mod-Enter` keymap already bound in `CodeEditor`; unchanged, not browser-retested.
- Z13: translations not completed.

## Verification run

- `bun scripts/import-supplement.ts` — 82 lessons imported, validation passed.
- Boss check: 12/12 chapters playable with 6 stages and 4 distinct quiz options.
- Reference code: 97 JavaScript tests across imported lessons, 0 failed.
- `npx tsc --noEmit` — exit 0.
- `bun tests/unit/verify-quests.ts` — all quest solutions match expectations.
- `bun run build` — exit 0.
- Production server on 127.0.0.1:3100 — `/lesson/3`, `/roadmap`, `/curriculum`, `/downloads`,
  `/lab`, `/mentor` returned 200; quiz check API returned correct/incorrect with rationale.
- Answer key string search in `.next/static` — no matches.
