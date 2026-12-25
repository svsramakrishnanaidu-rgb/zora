# ZORA Phase 4 grading repair report

Generated: 2026-12-18T02:26:44.335Z

Reference recovery: 1700/1700 present, 1700 valid, 17/17 languages, end markers ZORA_PACK_END + ZORA_1700_END, missing=0, support files=19, Python stdin adapters=99.

| Language | Total | Executed | Passed | Failed | Blocked | Untested |
|---|---:|---:|---:|---:|---:|---:|
| C | 100 | 1 | 1 | 0 | 1 | 98 |
| CPP | 100 | 1 | 1 | 0 | 1 | 98 |
| JAVA | 100 | 1 | 1 | 0 | 1 | 98 |
| PY | 100 | 99 | 99 | 0 | 1 | 0 |
| HTML | 100 | 9 | 9 | 0 | 91 | 0 |
| CSS | 100 | 7 | 7 | 0 | 93 | 0 |
| JS | 100 | 99 | 99 | 0 | 1 | 0 |
| TS | 100 | 99 | 99 | 0 | 1 | 0 |
| PHP | 100 | 1 | 1 | 0 | 21 | 78 |
| CS | 100 | 1 | 1 | 0 | 21 | 78 |
| RB | 100 | 1 | 1 | 0 | 21 | 78 |
| GO | 100 | 1 | 1 | 0 | 21 | 78 |
| RS | 100 | 1 | 1 | 0 | 21 | 78 |
| KT | 100 | 1 | 1 | 0 | 21 | 78 |
| SQL | 100 | 3 | 3 | 0 | 40 | 57 |
| PLS | 100 | 1 | 1 | 0 | 40 | 59 |
| TSQL | 100 | 1 | 1 | 0 | 40 | 59 |

Notes:
- **C**: First task verified correct/wrong/incomplete through the isolated runner; remaining program tasks have no adapted reference execution yet.
- **CPP**: First task verified correct/wrong/incomplete through the isolated runner; remaining program tasks have no adapted reference execution yet.
- **JAVA**: First task verified correct/wrong/incomplete through the isolated runner; remaining program tasks have no adapted reference execution yet.
- **PY**: 99 adapted reference programs passed through the real grader; PY-100 is a capstone project.
- **HTML**: 9 authored browser specs verified correct/wrong/incomplete with Chromium. 91 tasks still need independently authored browser specs (or a project review workflow for the capstone).
- **CSS**: 7 authored browser specs verified correct/wrong/incomplete with Chromium. 93 tasks still need independently authored browser specs (or a project review workflow for the capstone).
- **JS**: All 99 non-project references passed the reconstructed QA adapter with 3 published examples each (534 example checks including DOM, async and module tasks). Production grading remains strict and unchanged.
- **TS**: All 99 non-project references passed: 79 through the QA adapter and 20 native compiler tasks through the real TypeScript compiler grader. Production grading remains strict and unchanged.
- **PHP**: First task verified correct/wrong/incomplete through the isolated runner; remaining program tasks have no adapted reference execution yet. Native compile-prediction tasks lack a clear executable submission contract and a local compiler runner.
- **CS**: First task verified correct/wrong/incomplete through the isolated runner; remaining program tasks have no adapted reference execution yet. Native compile-prediction tasks lack a clear executable submission contract and a local compiler runner.
- **RB**: First task verified correct/wrong/incomplete through the isolated runner; remaining program tasks have no adapted reference execution yet. Native compile-prediction tasks lack a clear executable submission contract and a local compiler runner.
- **GO**: First task verified correct/wrong/incomplete through the isolated runner; remaining program tasks have no adapted reference execution yet. Native compile-prediction tasks lack a clear executable submission contract and a local compiler runner.
- **RS**: First task verified correct/wrong/incomplete through the isolated runner; remaining program tasks have no adapted reference execution yet. Native compile-prediction tasks lack a clear executable submission contract and a local compiler runner.
- **KT**: First task verified correct/wrong/incomplete through the isolated runner; remaining program tasks have no adapted reference execution yet. Native compile-prediction tasks lack a clear executable submission contract and a local compiler runner.
- **SQL**: PostgreSQL query grading verified locally (PGlite) and through the isolated remote PostgreSQL path. 39 procedure tasks need a specified input/function contract and procedural runner support; query tasks remain untested reference executions.
- **PLS**: Query compatibility subset verified on one task. 39 procedure tasks need a native Oracle/SQL Server runner and a specified input contract; query tasks remain untested.
- **TSQL**: Query compatibility subset verified on one task. 39 procedure tasks need a native Oracle/SQL Server runner and a specified input contract; query tasks remain untested.

## Remaining blocked and untested IDs by language
### C
- Blocked (1): C-100
- Untested execution (98): C-002, C-003, C-004, C-005, C-006, C-007, C-008, C-009, C-010, C-011, C-012, C-013, C-014, C-015, C-016, C-017, C-018, C-019, C-020, C-021, C-022, C-023, C-024, C-025, C-026, C-027, C-028, C-029, C-030, C-031, C-032, C-033, C-034, C-035, C-036, C-037, C-038, C-039, C-040, C-041, C-042, C-043, C-044, C-045, C-046, C-047, C-048, C-049, C-050, C-051, C-052, C-053, C-054, C-055, C-056, C-057, C-058, C-059, C-060, C-061, C-062, C-063, C-064, C-065, C-066, C-067, C-068, C-069, C-070, C-071, C-072, C-073, C-074, C-075, C-076, C-077, C-078, C-079, C-080, C-081, C-082, C-083, C-084, C-085, C-086, C-087, C-088, C-089, C-090, C-091, C-092, C-093, C-094, C-095, C-096, C-097, C-098, C-099
### CPP
- Blocked (1): CPP-100
- Untested execution (98): CPP-002, CPP-003, CPP-004, CPP-005, CPP-006, CPP-007, CPP-008, CPP-009, CPP-010, CPP-011, CPP-012, CPP-013, CPP-014, CPP-015, CPP-016, CPP-017, CPP-018, CPP-019, CPP-020, CPP-021, CPP-022, CPP-023, CPP-024, CPP-025, CPP-026, CPP-027, CPP-028, CPP-029, CPP-030, CPP-031, CPP-032, CPP-033, CPP-034, CPP-035, CPP-036, CPP-037, CPP-038, CPP-039, CPP-040, CPP-041, CPP-042, CPP-043, CPP-044, CPP-045, CPP-046, CPP-047, CPP-048, CPP-049, CPP-050, CPP-051, CPP-052, CPP-053, CPP-054, CPP-055, CPP-056, CPP-057, CPP-058, CPP-059, CPP-060, CPP-061, CPP-062, CPP-063, CPP-064, CPP-065, CPP-066, CPP-067, CPP-068, CPP-069, CPP-070, CPP-071, CPP-072, CPP-073, CPP-074, CPP-075, CPP-076, CPP-077, CPP-078, CPP-079, CPP-080, CPP-081, CPP-082, CPP-083, CPP-084, CPP-085, CPP-086, CPP-087, CPP-088, CPP-089, CPP-090, CPP-091, CPP-092, CPP-093, CPP-094, CPP-095, CPP-096, CPP-097, CPP-098, CPP-099
### JAVA
- Blocked (1): JAVA-100
- Untested execution (98): JAVA-002, JAVA-003, JAVA-004, JAVA-005, JAVA-006, JAVA-007, JAVA-008, JAVA-009, JAVA-010, JAVA-011, JAVA-012, JAVA-013, JAVA-014, JAVA-015, JAVA-016, JAVA-017, JAVA-018, JAVA-019, JAVA-020, JAVA-021, JAVA-022, JAVA-023, JAVA-024, JAVA-025, JAVA-026, JAVA-027, JAVA-028, JAVA-029, JAVA-030, JAVA-031, JAVA-032, JAVA-033, JAVA-034, JAVA-035, JAVA-036, JAVA-037, JAVA-038, JAVA-039, JAVA-040, JAVA-041, JAVA-042, JAVA-043, JAVA-044, JAVA-045, JAVA-046, JAVA-047, JAVA-048, JAVA-049, JAVA-050, JAVA-051, JAVA-052, JAVA-053, JAVA-054, JAVA-055, JAVA-056, JAVA-057, JAVA-058, JAVA-059, JAVA-060, JAVA-061, JAVA-062, JAVA-063, JAVA-064, JAVA-065, JAVA-066, JAVA-067, JAVA-068, JAVA-069, JAVA-070, JAVA-071, JAVA-072, JAVA-073, JAVA-074, JAVA-075, JAVA-076, JAVA-077, JAVA-078, JAVA-079, JAVA-080, JAVA-081, JAVA-082, JAVA-083, JAVA-084, JAVA-085, JAVA-086, JAVA-087, JAVA-088, JAVA-089, JAVA-090, JAVA-091, JAVA-092, JAVA-093, JAVA-094, JAVA-095, JAVA-096, JAVA-097, JAVA-098, JAVA-099
### PY
- Blocked (1): PY-100
- Untested execution (0): none
### HTML
- Blocked (91): HTML-010, HTML-011, HTML-012, HTML-013, HTML-014, HTML-015, HTML-016, HTML-017, HTML-018, HTML-019, HTML-020, HTML-021, HTML-022, HTML-023, HTML-024, HTML-025, HTML-026, HTML-027, HTML-028, HTML-029, HTML-030, HTML-031, HTML-032, HTML-033, HTML-034, HTML-035, HTML-036, HTML-037, HTML-038, HTML-039, HTML-040, HTML-041, HTML-042, HTML-043, HTML-044, HTML-045, HTML-046, HTML-047, HTML-048, HTML-049, HTML-050, HTML-051, HTML-052, HTML-053, HTML-054, HTML-055, HTML-056, HTML-057, HTML-058, HTML-059, HTML-060, HTML-061, HTML-062, HTML-063, HTML-064, HTML-065, HTML-066, HTML-067, HTML-068, HTML-069, HTML-070, HTML-071, HTML-072, HTML-073, HTML-074, HTML-075, HTML-076, HTML-077, HTML-078, HTML-079, HTML-080, HTML-081, HTML-082, HTML-083, HTML-084, HTML-085, HTML-086, HTML-087, HTML-088, HTML-089, HTML-090, HTML-091, HTML-092, HTML-093, HTML-094, HTML-095, HTML-096, HTML-097, HTML-098, HTML-099, HTML-100
- Untested execution (0): none
### CSS
- Blocked (93): CSS-008, CSS-009, CSS-010, CSS-011, CSS-012, CSS-013, CSS-014, CSS-015, CSS-016, CSS-017, CSS-018, CSS-019, CSS-020, CSS-021, CSS-022, CSS-023, CSS-024, CSS-025, CSS-026, CSS-027, CSS-028, CSS-029, CSS-030, CSS-031, CSS-032, CSS-033, CSS-034, CSS-035, CSS-036, CSS-037, CSS-038, CSS-039, CSS-040, CSS-041, CSS-042, CSS-043, CSS-044, CSS-045, CSS-046, CSS-047, CSS-048, CSS-049, CSS-050, CSS-051, CSS-052, CSS-053, CSS-054, CSS-055, CSS-056, CSS-057, CSS-058, CSS-059, CSS-060, CSS-061, CSS-062, CSS-063, CSS-064, CSS-065, CSS-066, CSS-067, CSS-068, CSS-069, CSS-070, CSS-071, CSS-072, CSS-073, CSS-074, CSS-075, CSS-076, CSS-077, CSS-078, CSS-079, CSS-080, CSS-081, CSS-082, CSS-083, CSS-084, CSS-085, CSS-086, CSS-087, CSS-088, CSS-089, CSS-090, CSS-091, CSS-092, CSS-093, CSS-094, CSS-095, CSS-096, CSS-097, CSS-098, CSS-099, CSS-100
- Untested execution (0): none
### JS
- Blocked (1): JS-100
- Untested execution (0): none
### TS
- Blocked (1): TS-100
- Untested execution (0): none
### PHP
- Blocked (21): PHP-100, PHP-041, PHP-042, PHP-043, PHP-044, PHP-045, PHP-046, PHP-047, PHP-048, PHP-049, PHP-050, PHP-051, PHP-052, PHP-053, PHP-054, PHP-055, PHP-056, PHP-057, PHP-058, PHP-059, PHP-060
- Untested execution (78): PHP-002, PHP-003, PHP-004, PHP-005, PHP-006, PHP-007, PHP-008, PHP-009, PHP-010, PHP-011, PHP-012, PHP-013, PHP-014, PHP-015, PHP-016, PHP-017, PHP-018, PHP-019, PHP-020, PHP-021, PHP-022, PHP-023, PHP-024, PHP-025, PHP-026, PHP-027, PHP-028, PHP-029, PHP-030, PHP-031, PHP-032, PHP-033, PHP-034, PHP-035, PHP-036, PHP-037, PHP-038, PHP-039, PHP-040, PHP-061, PHP-062, PHP-063, PHP-064, PHP-065, PHP-066, PHP-067, PHP-068, PHP-069, PHP-070, PHP-071, PHP-072, PHP-073, PHP-074, PHP-075, PHP-076, PHP-077, PHP-078, PHP-079, PHP-080, PHP-081, PHP-082, PHP-083, PHP-084, PHP-085, PHP-086, PHP-087, PHP-088, PHP-089, PHP-090, PHP-091, PHP-092, PHP-093, PHP-094, PHP-095, PHP-096, PHP-097, PHP-098, PHP-099
### CS
- Blocked (21): CS-100, CS-041, CS-042, CS-043, CS-044, CS-045, CS-046, CS-047, CS-048, CS-049, CS-050, CS-051, CS-052, CS-053, CS-054, CS-055, CS-056, CS-057, CS-058, CS-059, CS-060
- Untested execution (78): CS-002, CS-003, CS-004, CS-005, CS-006, CS-007, CS-008, CS-009, CS-010, CS-011, CS-012, CS-013, CS-014, CS-015, CS-016, CS-017, CS-018, CS-019, CS-020, CS-021, CS-022, CS-023, CS-024, CS-025, CS-026, CS-027, CS-028, CS-029, CS-030, CS-031, CS-032, CS-033, CS-034, CS-035, CS-036, CS-037, CS-038, CS-039, CS-040, CS-061, CS-062, CS-063, CS-064, CS-065, CS-066, CS-067, CS-068, CS-069, CS-070, CS-071, CS-072, CS-073, CS-074, CS-075, CS-076, CS-077, CS-078, CS-079, CS-080, CS-081, CS-082, CS-083, CS-084, CS-085, CS-086, CS-087, CS-088, CS-089, CS-090, CS-091, CS-092, CS-093, CS-094, CS-095, CS-096, CS-097, CS-098, CS-099
### RB
- Blocked (21): RB-100, RB-041, RB-042, RB-043, RB-044, RB-045, RB-046, RB-047, RB-048, RB-049, RB-050, RB-051, RB-052, RB-053, RB-054, RB-055, RB-056, RB-057, RB-058, RB-059, RB-060
- Untested execution (78): RB-002, RB-003, RB-004, RB-005, RB-006, RB-007, RB-008, RB-009, RB-010, RB-011, RB-012, RB-013, RB-014, RB-015, RB-016, RB-017, RB-018, RB-019, RB-020, RB-021, RB-022, RB-023, RB-024, RB-025, RB-026, RB-027, RB-028, RB-029, RB-030, RB-031, RB-032, RB-033, RB-034, RB-035, RB-036, RB-037, RB-038, RB-039, RB-040, RB-061, RB-062, RB-063, RB-064, RB-065, RB-066, RB-067, RB-068, RB-069, RB-070, RB-071, RB-072, RB-073, RB-074, RB-075, RB-076, RB-077, RB-078, RB-079, RB-080, RB-081, RB-082, RB-083, RB-084, RB-085, RB-086, RB-087, RB-088, RB-089, RB-090, RB-091, RB-092, RB-093, RB-094, RB-095, RB-096, RB-097, RB-098, RB-099
### GO
- Blocked (21): GO-100, GO-041, GO-042, GO-043, GO-044, GO-045, GO-046, GO-047, GO-048, GO-049, GO-050, GO-051, GO-052, GO-053, GO-054, GO-055, GO-056, GO-057, GO-058, GO-059, GO-060
- Untested execution (78): GO-002, GO-003, GO-004, GO-005, GO-006, GO-007, GO-008, GO-009, GO-010, GO-011, GO-012, GO-013, GO-014, GO-015, GO-016, GO-017, GO-018, GO-019, GO-020, GO-021, GO-022, GO-023, GO-024, GO-025, GO-026, GO-027, GO-028, GO-029, GO-030, GO-031, GO-032, GO-033, GO-034, GO-035, GO-036, GO-037, GO-038, GO-039, GO-040, GO-061, GO-062, GO-063, GO-064, GO-065, GO-066, GO-067, GO-068, GO-069, GO-070, GO-071, GO-072, GO-073, GO-074, GO-075, GO-076, GO-077, GO-078, GO-079, GO-080, GO-081, GO-082, GO-083, GO-084, GO-085, GO-086, GO-087, GO-088, GO-089, GO-090, GO-091, GO-092, GO-093, GO-094, GO-095, GO-096, GO-097, GO-098, GO-099
### RS
- Blocked (21): RS-100, RS-041, RS-042, RS-043, RS-044, RS-045, RS-046, RS-047, RS-048, RS-049, RS-050, RS-051, RS-052, RS-053, RS-054, RS-055, RS-056, RS-057, RS-058, RS-059, RS-060
- Untested execution (78): RS-002, RS-003, RS-004, RS-005, RS-006, RS-007, RS-008, RS-009, RS-010, RS-011, RS-012, RS-013, RS-014, RS-015, RS-016, RS-017, RS-018, RS-019, RS-020, RS-021, RS-022, RS-023, RS-024, RS-025, RS-026, RS-027, RS-028, RS-029, RS-030, RS-031, RS-032, RS-033, RS-034, RS-035, RS-036, RS-037, RS-038, RS-039, RS-040, RS-061, RS-062, RS-063, RS-064, RS-065, RS-066, RS-067, RS-068, RS-069, RS-070, RS-071, RS-072, RS-073, RS-074, RS-075, RS-076, RS-077, RS-078, RS-079, RS-080, RS-081, RS-082, RS-083, RS-084, RS-085, RS-086, RS-087, RS-088, RS-089, RS-090, RS-091, RS-092, RS-093, RS-094, RS-095, RS-096, RS-097, RS-098, RS-099
### KT
- Blocked (21): KT-100, KT-041, KT-042, KT-043, KT-044, KT-045, KT-046, KT-047, KT-048, KT-049, KT-050, KT-051, KT-052, KT-053, KT-054, KT-055, KT-056, KT-057, KT-058, KT-059, KT-060
- Untested execution (78): KT-002, KT-003, KT-004, KT-005, KT-006, KT-007, KT-008, KT-009, KT-010, KT-011, KT-012, KT-013, KT-014, KT-015, KT-016, KT-017, KT-018, KT-019, KT-020, KT-021, KT-022, KT-023, KT-024, KT-025, KT-026, KT-027, KT-028, KT-029, KT-030, KT-031, KT-032, KT-033, KT-034, KT-035, KT-036, KT-037, KT-038, KT-039, KT-040, KT-061, KT-062, KT-063, KT-064, KT-065, KT-066, KT-067, KT-068, KT-069, KT-070, KT-071, KT-072, KT-073, KT-074, KT-075, KT-076, KT-077, KT-078, KT-079, KT-080, KT-081, KT-082, KT-083, KT-084, KT-085, KT-086, KT-087, KT-088, KT-089, KT-090, KT-091, KT-092, KT-093, KT-094, KT-095, KT-096, KT-097, KT-098, KT-099
### SQL
- Blocked (40): SQL-061, SQL-062, SQL-063, SQL-064, SQL-065, SQL-066, SQL-067, SQL-068, SQL-069, SQL-070, SQL-071, SQL-072, SQL-073, SQL-074, SQL-075, SQL-076, SQL-077, SQL-078, SQL-079, SQL-080, SQL-081, SQL-082, SQL-083, SQL-084, SQL-085, SQL-086, SQL-087, SQL-088, SQL-089, SQL-090, SQL-091, SQL-092, SQL-093, SQL-094, SQL-095, SQL-096, SQL-097, SQL-098, SQL-099, SQL-100
- Untested execution (57): SQL-002, SQL-003, SQL-005, SQL-006, SQL-007, SQL-009, SQL-010, SQL-011, SQL-012, SQL-013, SQL-014, SQL-015, SQL-016, SQL-017, SQL-018, SQL-019, SQL-020, SQL-021, SQL-022, SQL-023, SQL-024, SQL-025, SQL-026, SQL-027, SQL-028, SQL-029, SQL-030, SQL-031, SQL-032, SQL-033, SQL-034, SQL-035, SQL-036, SQL-037, SQL-038, SQL-039, SQL-040, SQL-041, SQL-042, SQL-043, SQL-044, SQL-045, SQL-046, SQL-047, SQL-048, SQL-049, SQL-050, SQL-051, SQL-052, SQL-053, SQL-054, SQL-055, SQL-056, SQL-057, SQL-058, SQL-059, SQL-060
### PLS
- Blocked (40): PLS-061, PLS-062, PLS-063, PLS-064, PLS-065, PLS-066, PLS-067, PLS-068, PLS-069, PLS-070, PLS-071, PLS-072, PLS-073, PLS-074, PLS-075, PLS-076, PLS-077, PLS-078, PLS-079, PLS-080, PLS-081, PLS-082, PLS-083, PLS-084, PLS-085, PLS-086, PLS-087, PLS-088, PLS-089, PLS-090, PLS-091, PLS-092, PLS-093, PLS-094, PLS-095, PLS-096, PLS-097, PLS-098, PLS-099, PLS-100
- Untested execution (59): PLS-002, PLS-003, PLS-004, PLS-005, PLS-006, PLS-007, PLS-008, PLS-009, PLS-010, PLS-011, PLS-012, PLS-013, PLS-014, PLS-015, PLS-016, PLS-017, PLS-018, PLS-019, PLS-020, PLS-021, PLS-022, PLS-023, PLS-024, PLS-025, PLS-026, PLS-027, PLS-028, PLS-029, PLS-030, PLS-031, PLS-032, PLS-033, PLS-034, PLS-035, PLS-036, PLS-037, PLS-038, PLS-039, PLS-040, PLS-041, PLS-042, PLS-043, PLS-044, PLS-045, PLS-046, PLS-047, PLS-048, PLS-049, PLS-050, PLS-051, PLS-052, PLS-053, PLS-054, PLS-055, PLS-056, PLS-057, PLS-058, PLS-059, PLS-060
### TSQL
- Blocked (40): TSQL-061, TSQL-062, TSQL-063, TSQL-064, TSQL-065, TSQL-066, TSQL-067, TSQL-068, TSQL-069, TSQL-070, TSQL-071, TSQL-072, TSQL-073, TSQL-074, TSQL-075, TSQL-076, TSQL-077, TSQL-078, TSQL-079, TSQL-080, TSQL-081, TSQL-082, TSQL-083, TSQL-084, TSQL-085, TSQL-086, TSQL-087, TSQL-088, TSQL-089, TSQL-090, TSQL-091, TSQL-092, TSQL-093, TSQL-094, TSQL-095, TSQL-096, TSQL-097, TSQL-098, TSQL-099, TSQL-100
- Untested execution (59): TSQL-002, TSQL-003, TSQL-004, TSQL-005, TSQL-006, TSQL-007, TSQL-008, TSQL-009, TSQL-010, TSQL-011, TSQL-012, TSQL-013, TSQL-014, TSQL-015, TSQL-016, TSQL-017, TSQL-018, TSQL-019, TSQL-020, TSQL-021, TSQL-022, TSQL-023, TSQL-024, TSQL-025, TSQL-026, TSQL-027, TSQL-028, TSQL-029, TSQL-030, TSQL-031, TSQL-032, TSQL-033, TSQL-034, TSQL-035, TSQL-036, TSQL-037, TSQL-038, TSQL-039, TSQL-040, TSQL-041, TSQL-042, TSQL-043, TSQL-044, TSQL-045, TSQL-046, TSQL-047, TSQL-048, TSQL-049, TSQL-050, TSQL-051, TSQL-052, TSQL-053, TSQL-054, TSQL-055, TSQL-056, TSQL-057, TSQL-058, TSQL-059, TSQL-060

## Root causes
- **web**: Only 16 of 200 HTML/CSS view tasks have authored browser specs. The other 184 need requirement-specific DOM/computed-style assertions; Playwright Chromium is also unavailable on the Cloudflare Workers host unless a browser grading service is provided.
- **procedures**: SQL/PLS/TSQL 061..099 are procedural tasks. The published task text does not name a callable routine or parameter contract, and Oracle PL/SQL and SQL Server engines are not available. Grading them needs authored per-task call specs plus native database runners.
- **jsTsReferences**: Function-style archived references do not read standard input. The separate QA adapter now runs them with their published examples; production grading still requires a standard-input program, which is verified by verify-grading.
- **capstones**: 17 capstone projects (one per language) require an independent evidence/review workflow. No automated project reviewer exists.
- **nativeCompile**: RS-045 and KT-041 are compile-prediction tasks with no callable learner entry point specified, and no local Rust/Kotlin compiler is installed on the QA host (Paiza is the configured remote sandbox).
- **deployedSql**: PGlite cannot load /pglite.data on Cloudflare Workers; SQL_GRADING_DATABASE_URL is required on the deployed server and was not configured in this environment. Remote SQL path was verified only against a temporary local PostgreSQL socket server.
- **labs**: All 500 labs have feature-level grading implemented and verified by tests/integration/verify-labs.ts; full project evidence review is a separate workflow.

## Verification evidence
- **typecheck**: npx tsc --noEmit -> exit 0
- **build**: bun run build -> exit 0
- **verifyAllTasks**: 23811 assertions, 1700/1700 task audits, 1244 gradable, 500 labs contracts, 0 failed
- **verifyGrading**: 160 checks passed, 0 failed
- **verifyV2**: 4617 checks passed, 0 failed
- **verifyProgress**: 9 checks passed, 0 failed
- **verifyTsNative**: 83 checks passed, 0 failed
- **verifySqlRemote**: 8 checks passed, 0 failed
- **verifyLanguages**: 55 checks passed, 0 failed (run separately)
- **verifyLabs**: 1500 checks passed, 0 failed (500 labs correct/wrong/incomplete)
- **webSpecs**: 16/16 specs passed correct/wrong/incomplete
- **referenceValidation**: 1700/1700 present, 1700 valid, 17/17 languages, both end markers
- **referenceExecution**: PY 99/99, JS 99/99, TS 99/99 (non-project tasks)

## Infrastructure requirements
- Author browser specs for the remaining 184 HTML/CSS tasks and make Chromium or a browser grading service available on the deployed host.
- Specify the callable input contract and provide native PostgreSQL PL/pgSQL, Oracle PL/SQL and SQL Server T-SQL runners for the 117 procedure tasks.
- Provide an evidence/review workflow for the 17 capstone projects.
- Configure SQL_GRADING_DATABASE_URL on the deployed server to an isolated PostgreSQL database/role with no learner data, then redeploy and verify Run and Check Answer.
- Provide an isolated runner/adapter for C, CPP, JAVA, PHP, CS, RB, GO, RS, KT references (local compilers are not installed; Paiza remains the remote sandbox).
- For Auth/PocketBase/ZEO/Analytics/Final Dungeon/full lab project evaluation: staging credentials and a deployed environment are still needed.
