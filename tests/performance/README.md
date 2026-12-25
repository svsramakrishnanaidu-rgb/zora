# Performance tests

- `bench-db-volume.ts`: seeds a synthetic learner database in PGlite and measures indexed vs unindexed query times and cache read reduction.
- `load-test-local.mjs`: local progressive load harness with connection ramp and retry.
- `load-generator-worker.mjs`: HTTP generator worker for distributed runs.
- `load-test-distributed.mjs`: staged concurrency harness with safety gates; production and remote targets require explicit environment flags.
- `measure-performance.mjs`, `lighthouse.ts`, `verify-performance-runtime.mjs`: local/production performance and Lighthouse measurements.

Do not run large load tests against the live production site without explicit authorization, isolated staging and capacity limits. Local single-process results are not production capacity evidence.
