# Deployment

This document describes how to run zora in production. It was written from the code in this repository. It has not been executed against a real host.

## 1. Requirements

- Node.js 20 or newer, or Bun 1.1 or newer.
- A PostgreSQL 14+ database with a connection URL. The app uses `postgres-js` and Drizzle.
- Optional: an AI provider key (Groq, Gemini, Z.AI, NVIDIA, OpenRouter, Cloudflare, xAI), ElevenLabs for voice, Tavily for research.
- Optional: a Piston-compatible code execution service if you enable compiled languages.

## 2. Environment

Copy `.env.example` to `.env.local` for local work, and set the same names on the host. Never commit the file.

| Name | Needed | Meaning |
| --- | --- | --- |
| `DATABASE_URL` | yes | `postgres://user:pass@host/db`. Use `?sslmode=require` on managed hosts. |
| `NEXT_PUBLIC_SITE_URL` | yes | Public origin, used for canonical URLs, sitemap and Open Graph. |
| `GROQ_API_KEY`, `GEMINI_API_KEY`, `OPENROUTER_API_KEY`, `ZAI_API_KEY`, `NVIDIA_API_KEY`, `CLOUDFLARE_API_TOKEN`, `XAI_API_KEY` | optional | Server-side AI providers. |
| `ELEVENLABS_API_KEY`, `TAVILY_API_KEY` | optional | Voice and research. |
| `OLLAMA_BASE_URL` | optional | Local model server. |
| `ZEO_DAILY_TOKEN_BUDGET`, `ZEO_DAILY_COST_USD` | optional | ZEO spend limits. Defaults: 250000 tokens, 2 USD per day. |
| `AI_PROVIDER_ORDER` | optional | Comma-separated route order. |
| `EXECUTION_API_URL` | optional | Code execution service for compiled languages. |

## 3. Database

```bash
bun run db:migrate          # applies ./migrations to DATABASE_URL
```

For a local PGlite database (development only), run `bun scripts/dev-db.ts` and `bun scripts/db-apply-mp.ts`.

Make one user an admin on a fresh install. There is no self-service promotion:

```bash
bun scripts/set-role.ts you@example.com admin
```

## 4. Build and run

```bash
bun install
bun run typecheck
bun run build
bun run start        # next start, port 3000
```

`bun install` runs `scripts/patch-next-server.mjs` from the `postinstall`
script. It patches `node_modules/next/dist/server/next-server.js` so
`getMiddlewareConfig()` returns `undefined`. The Cloudflare Workers build needs
this: Next.js 16.5 otherwise loads `functions-config-manifest.json` with a
dynamic `require` that fails on the Worker and makes every server route return
500. The script is safe to run many times and prints "signature not found" if a
future Next.js release changes the method.

Use one Node process per instance. Rate limits and ZEO health live in memory, so several instances need a shared limiter (Redis) before you scale out.

## 5. HTTPS and headers

Run behind a TLS-terminating proxy. `next.config.ts` already sets:

- Content-Security-Policy (scripts, styles, images, frames, workers)
- X-Content-Type-Options, Referrer-Policy, X-Frame-Options
- Permissions-Policy, Cross-Origin-Opener-Policy
- Strict-Transport-Security (enable only after HTTPS works)
- API replies: `Cache-Control: no-store`, `X-Frame-Options: DENY`
- Admin replies: `no-store`, `X-Robots-Tag: noindex`

## 6. PWA

`public/sw.js` caches the shell and visited pages. It does not cache `/api`, `/admin`, `/match`, `/account`, `/login`, `/register`, `/reset`. Bump `VERSION` when you change the caching rules.

## 7. Health checks

- `GET /api/ai/status` — providers, ZEO health, budget.
- `GET /api/admin?section=health` — database and table list (admin only).
- `GET /api/admin` — counts and recent audit rows (admin only).
- `GET /api/mp/rooms` — lobby read.

## 8. What is not automated

- No CI/CD pipeline is included.
- No scheduled database backup is included.
- No error tracking service is connected. Logs go to stdout.
- No real Git integration, deployment or production host is connected.
