# ZORA

ZORA is a full-stack learning platform for data structures, algorithms and full-stack development. It combines guided Learn tasks, practice labs, gamified progression, AI mentoring, and a World Hunters directory.

## Requirements

- Node.js 24 LTS
- Bun 1.3 or newer
- PostgreSQL, or the bundled PGlite local database for development

## Installation

```bash
git clone https://github.com/svsramakrishnanaidu-rgb/zora.git
cd zora
npm install
cp .env.example .env.local
```

Set at least `DATABASE_URL` and `AUTH_SECRET` in `.env.local`. For local development, use:

```env
DATABASE_URL=pglite:./.localdb
AUTH_SECRET=replace-with-at-least-32-random-characters
APP_URL=http://127.0.0.1:3000
```

## Development

Run the development server with Node 24:

```bash
node scripts/run-with-node24.mjs node_modules/next/dist/bin/next dev --webpack --port 3000
```

Open `http://127.0.0.1:3000`.

## Production build

```bash
node scripts/run-with-node24.mjs node_modules/next/dist/bin/next build --webpack
node scripts/run-with-node24.mjs node_modules/next/dist/bin/next start --port 3000
```

## Database

Apply migrations:

```bash
bun run db:migrate
```

Check the local database foundation:

```bash
bun run db:check
```

## Verification

```bash
bun run typecheck
bun run verify:v2
bun run verify:grading
bun run verify:quests
```

Additional project checks are available in `scripts/`.

## Deployment

See `docs/deployment.md` and `docs/deployment-requirements.md` for hosting, environment variables, and production notes.

## Private grading resources

Reference solutions, extracted reference workspaces, and some grading fixtures are intentionally excluded from this repository. Keep those files in protected storage and provide them to the deployment or CI environment through your own secret-management process.

- The standard app build uses the checked-in curriculum. To regenerate the 400-task set, restore the private `html`, `css`, `ts` and `sql` folders under `qa/authoring/rebuilt/` from protected storage before running `bun scripts/build-rebuilt-curriculum.ts`.
- For browser checks, set `QA_EMAIL` and `QA_PASSWORD` in the shell for a disposable test account.

## License

Private project. All rights reserved.