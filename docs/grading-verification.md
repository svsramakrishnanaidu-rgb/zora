# Grading Verification

## Counts
- Total tasks: 1700
- Gradable tasks: 1284
- Blocked tasks: 416
- Labs: 500
- Typecheck: passed (`tsc --noEmit`)
- Production build: passed (`next build --webpack`)

## Language table
| Track | Total | Gradable | Blocked |
|---|---:|---:|---:|
| C | 100 | 99 | 1 |
| CPP | 100 | 99 | 1 |
| JAVA | 100 | 99 | 1 |
| PY | 100 | 99 | 1 |
| HTML | 100 | 9 | 91 |
| CSS | 100 | 7 | 93 |
| JS | 100 | 79 | 21 |
| TS | 100 | 99 | 1 |
| PHP | 100 | 79 | 21 |
| CS | 100 | 79 | 21 |
| RB | 100 | 79 | 21 |
| GO | 100 | 79 | 21 |
| RS | 100 | 99 | 1 |
| KT | 100 | 99 | 1 |
| SQL | 100 | 60 | 40 |
| PLS | 100 | 60 | 40 |
| TSQL | 100 | 60 | 40 |

## Automated checks actually run
- `bun tests/integration/verify-all-tasks.ts`: 23811 assertions, 1700/1700 task audits passed, 0 failed; 1284 gradable; 500 labs, 0 failed.
- `bun tests/integration/verify-grading.ts`: 160 checks passed, 0 failed.
- `bun tests/unit/verify-languages.ts`: 55 checks passed, 0 failed.
- `bun tests/integration/verify-ts-native.ts`: 83 checks passed, 0 failed.
- `bun tests/unit/verify-progress.ts`: 9 checks passed, 0 failed.
- `bun tests/integration/verify-labs.ts`: 1500 checks passed, 0 failed.

## Negative tests
- `verify-grading` includes deliberately incorrect submissions and checks they fail.
- TS native compile checks verify both allowed and rejected programs.
- Web grader blocks network and disables JavaScript in the browser context.

## Runtime verification status
Runtime verification against a deployed server was not performed in this session by user request. Only static analysis, typecheck, build, and the automated scripts above were run.
