# Scripts

Operational and build tooling that is not a test:

- Database/build helpers: `db-migrate.ts`, `db-rollback.ts`, `dev-db.ts`, `seed-local-db.ts`, `db-apply-mp.ts`, `apply-profile-migration.mjs`, `run-with-node24.mjs`, `patch-next-server.mjs`.
- Curriculum/content import tools: `import-curriculum.ts`, `import-offline-quizzes.ts`, `import-supplement.ts`, `build-rebuilt-curriculum.ts`, `build-ts-contracts.mjs`, `apply-native-contracts.ts`, `archive-removed-tracks.ts`, `extract-references.mjs`.
- Utility/report scripts: `set-role.ts`, `list-users.ts`, `debug-db.ts`, `fetch-fonts.ts`, `optimize-zora-assets.mjs`, `curriculum-report.ts`, `validate-references.mjs`, `phase3-report.mjs`, `phase4-report.mjs`, `write-prompt2-docs.mjs`.

Tests are in `tests/`. CI helpers are in `infrastructure/ci/`. The background worker is `services/worker/worker.ts`.
