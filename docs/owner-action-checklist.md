# ZORA Owner-Action Checklist (External Configuration)

Production URL: https://zora-snowy.vercel.app
Supabase project ref: txymidpbzngxmdibgots
GitHub repo: svsramakrishnanaidu-rgb/zora

## 1. GitHub Actions variables and secrets
Dashboard: GitHub repo -> Settings -> Secrets and variables -> Actions.
Create environment protection rules for `staging` and `production`.

Variables:
- `VERCEL_DEPLOY_ENABLED` = true
- `SUPABASE_STAGING_ENABLED` = true
- `SUPABASE_PRODUCTION_ENABLED` = true
- `SUPABASE_BACKUP_ENABLED` = true
- `PRODUCTION_URL` = https://zora-snowy.vercel.app

Secrets:
- `VERCEL_TOKEN` (Vercel account token)
- `VERCEL_ORG_ID`
- `VERCEL_PROJECT_ID`
- `SUPABASE_STAGING_DB_URL`
- `SUPABASE_PRODUCTION_DB_URL`

## 2. Persistent background worker
Deploy `services/worker/worker.ts` to a persistent Node host (Render / Fly / Railway / VM).
Environment:
- `DATABASE_URL` = production database URL
- `WORKER_POLL_MS` = 1000
- `WORKER_BATCH` = 5
- `WORKER_TIMEOUT_MS` = 30000
Then in Vercel set `ZORA_QUEUE_ENABLED` = 1. Do not enable the queue before the worker is live.

## 3. Redis (optional)
Set only if measured latency shows it is needed:
- `UPSTASH_REDIS_REST_URL`
- `UPSTASH_REDIS_REST_TOKEN`

## 4. Email
- `RESEND_API_KEY`
- `EMAIL_FROM`
Verify by sending one test email to an isolated QA account, then remove the test data.

## 5. OAuth (Supabase Auth, PKCE)
Configure in Supabase Dashboard -> Authentication -> Providers (Google, GitHub) and -> URL Configuration.
Redirect URL (exact): https://zora-snowy.vercel.app/auth/callback
Also set in each provider console the same redirect URL.
Env vars in Vercel:
- `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`
- `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`
- `AUTH_SECRET` (>= 24 chars)
- `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
Verify with one isolated QA account, then remove test data.

## 6. Protected previews
Use a Vercel SSO bypass token to test protected previews. Do not disable preview protection.

## 7. Paiza execution
Guest key is shared and best-effort; no published hard quota. For production load either:
- Set `PAIZA_API_KEY` (request from paiza.io for business use), or
- Set `EXECUTION_API_URL` to a self-hosted Piston instance.
Keep `ZORA_NODE_BIN` / `ZORA_BUN` / `FREEBUFF_BUN` available for native JS grading.
