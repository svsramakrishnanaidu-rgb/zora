# ZORA

ZORA turns data structures, algorithms and full-stack development into a coding game. Write code in the browser, ask Professor Zora for a hint and use the test results to refine your answer. Each first pass earns XP for your Hunter.

**[Start learning](https://zora-snowy.vercel.app/learn)** · [Try a TypeScript task](https://zora-snowy.vercel.app/learn/TS/1) · [View the roadmap](https://zora-snowy.vercel.app/roadmap) · [Run locally](#run-locally) · [Verification](#verification)

![ZORA Hunter overlooking a mountain citadel at twilight](public/assets/zora/Banners/hunter-banner.webp)

## Try a task

Open [TS-001 · Format a ticket label](https://zora-snowy.vercel.app/learn/TS/1). Your function receives a name and returns a label. For example, `Mira` should produce `Ticket - Mira`, including the spaces around the dash.

1. Read the examples and edit the starter function in the workspace.
2. Use **Run Code** to inspect the first sample. Try a second name, then select **Check Answer** to run the full set of tests.
3. If a check fails, compare the expected and actual output. On the first pass you earn **10 XP** and the next task opens.

[![The C workspace with the problem, code editor and test output side by side](docs/redesign-screens/workspace-desktop.png)](docs/redesign-screens/workspace-desktop.png)

*The same workspace in the C track.* [Mobile view](docs/redesign-screens/workspace-mobile.png) · [Dashboard](docs/redesign-screens/dashboard-desktop.png) · [Language selector](docs/redesign-screens/learn-desktop.png) · [Roadmap](docs/redesign-screens/roadmap-desktop.png)

## Curriculum and progression

| Stage | What you work on | Progress |
| --- | --- | --- |
| Learn | 15 active tracks with 100 tasks each | 10 XP per first pass. Finishing all 1,500 tasks unlocks Practice. |
| Practice | 500 labs across 10 projects, including a study planner and a game league | 15 XP per first pass. Each completed lab opens the next one. |
| Final Dungeon | The last challenge | Requires Hunter level 100 and all 500 labs. |

**Data structures and algorithms** cover C, C++, Java and Python. **Full-stack development** covers HTML, CSS, JavaScript, TypeScript, PHP, C#, Ruby, Go, Rust, Kotlin and SQL.

Earlier reports include PL/SQL and T-SQL. Both tracks are [archived](lib/curriculum/v2/data/archive/removed-tracks.json). Prior completions stay in learner history. The [progression engine](lib/curriculum/v2/engine.ts) defines the current unlock rules.

## How Check Answer works

The [workspace](components/learn/TaskWorkspace.tsx) sends the task ID and source to the [check endpoint](app/api/curriculum/check/route.ts). The [grader](lib/curriculum/v2/exec-graders.ts) chooses a runner for the task. If a runner is unavailable, the learner can retry without adding a failed attempt.

```mermaid
flowchart TD
    A[Check Answer] --> B{Grader result}
    B -->|Passed| C{"First pass?"}
    C -->|Yes| D[Record XP and unlock next step]
    C -->|No| E[Keep existing credit]
    B -->|Failed| F[Show test feedback]
    B -->|Unavailable| G[Keep draft and pause timer]
    F --> H[Edit and retry]
    G --> H
```

For signed-in learners with a configured database, the server also attempts to [save the pass to the account](lib/curriculum/v2/progress-server.ts). The grading response can succeed even when account sync fails.

## Run locally

Use **Node.js 24** (pinned in [.nvmrc](.nvmrc)), npm and **Bun 1.3+**. The app uses Next.js, React, TypeScript, CodeMirror and Drizzle.

```bash
git clone https://github.com/svsramakrishnanaidu-rgb/zora.git
cd zora
npm ci
cp .env.example .env.local
```

For a fresh local database, run `bun run dev:db` from the same project directory in a separate terminal. The [development database script](scripts/dev-db.ts) applies the SQL files on first use and serves PGlite on port 5432. Keep it running.

Set these values in `.env.local`. Generate a unique `AUTH_SECRET` with `openssl rand -hex 32` and paste its output into the empty field.

```dotenv
DATABASE_URL=postgres://postgres@127.0.0.1:5432/postgres
AUTH_SECRET=
APP_URL=http://127.0.0.1:3000
NEXT_PUBLIC_SITE_URL=http://127.0.0.1:3000
```

If using [PostgreSQL](docs/deployment.md#3-database), skip the PGlite server, substitute your PostgreSQL URL and run the migrations before starting the app.

In the project terminal, install the browser used for local HTML and CSS grading, then start the app.

```bash
npx playwright install chromium
node scripts/run-with-node24.mjs node_modules/next/dist/bin/next dev --webpack --port 3000
```

Open [the local app](http://127.0.0.1:3000). Some tracks require additional runtimes or an execution service. See the [grading requirements](docs/deployment-requirements.md) before testing those tracks.

## Verification

Run these checks from the repository root. They use the checked-in data and do not submit answers to a live account.

| Command | What it checks |
| --- | --- |
| `bun run verify:v2` | Task and lab counts, XP, unlocks, timers and retries |
| `bun scripts/verify-ranks.ts` | Hunter rank boundaries, badge assets and level gates |
| `bun run verify:quests` | Reference outputs for 59 code quests across 245 cases |

The [December 21, 2026 production report](docs/production-verification.json) covers **400 tasks** across HTML, CSS, TypeScript and SQL. That run accepted 400 correct submissions and rejected 500 incorrect submissions. Its scope is limited to those four tracks.

<details>
<summary>Build, grader checks and deployment</summary>

```bash
npm run typecheck
npm run build
npm run start:node24
```

- Check the [local grader health endpoint](http://127.0.0.1:3000/api/health/grading) with the server running.
- Use `bun run db:check` to exercise migrations in a separate in-memory PGlite database.
- Use `bun run verify:grading` with the required runtimes installed. Keep private reference solutions, extracted workspaces and grading fixtures in protected storage.
- The standard app build uses the checked-in curriculum. To regenerate the 400-task set, restore the private `html`, `css`, `ts` and `sql` folders under `qa/authoring/rebuilt/` from protected storage before running `bun scripts/build-rebuilt-curriculum.ts`.
- For browser checks, set `QA_EMAIL` and `QA_PASSWORD` in the shell for a disposable test account. World Hunters uses `QA1_EMAIL` and `QA2_EMAIL` with `QA_PASSWORD`. The local load test in `scripts/load-test.mjs` reads `QA_COOKIE` from the shell.
- See the [deployment guide](docs/deployment.md) for PostgreSQL migrations, environment settings and release checks.

</details>

## License

Private project. All rights reserved.
