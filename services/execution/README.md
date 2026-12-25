# Execution and grading service

- `exec-graders.ts`: chooses the grader for each task and language, with local concurrency gate, circuit breakers and retries.
- `grading.ts` (in `packages/curriculum/v2/grading.ts`) defines client-facing result types; server decisions stay here.
- `hidden.ts`, `lab-rules.ts`, `web-specs.ts`, `ts-native.ts`: private test data and language-specific checks.
- `native/**`: compiler harnesses and specs for C, C++, Java, PHP, Ruby, Go, Rust, Kotlin and other native tracks.
- `rebuilt/**`: HTML/CSS/TS/SQL browser and sandbox graders.

Runtime selection is controlled by `EXECUTION_PROVIDER`, `EXECUTION_API_URL`, `EXECUTION_API_KEY`, `PAIZA_API_KEY` and `ZORA_LOCAL_QUEUE_MAX`. Grading failures return an unavailable state without granting XP.
