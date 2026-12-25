# Curriculum package

Shared curriculum content and pure progression logic:

- `data/`: tracks, labs and projects JSON.
- `quests/`: quest definitions and reference expectations.
- `lessons/`, `levels.ts`, `supplement-*.ts`: lesson and level content.
- `v2/engine.ts`: pure progress merge, unlock and XP rules used by browser, server and tests.
- `v2/ranks.ts`, `v2/starters.ts`: rank metadata and starter scaffolds.

Active tracks: 15 tracks with 100 tasks each. There are 500 practice labs. Server-only grading specs and hidden tests are in `services/execution`.
