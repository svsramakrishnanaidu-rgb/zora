# ZORA Owner-Action Checklist (External Configuration)

Production URL: https://zora-snowy.vercel.app
Supabase project ref: txymidpbzngxmdibgots
GitHub repo: svsramakrishnanaidu-rgb/zora

## 1. GitHub Actions variables and secrets
Dashboard: GitHub repo -> Settings -> Secrets and variables -> Actions.
Open: https://github.com/svsramakrishnanaidu-rgb/zora/settings/secrets/actions
Variables page: https://github.com/svsramakrishnanaidu-rgb/zora/settings/variables/actions
Environments page: https://github.com/svsramakrishnanaidu-rgb/zora/settings/environments
Create environment protection rules for `staging` and `production`.
Enter values directly on these pages. Do not paste secrets into chat.

Variables:
- `VERCEL_DEPLOY_ENABLED` = true
- `SUPABASE_STAGING_ENABLED` = true
- `SUPABASE_PRODUCTION_ENABLED` = true
- `SUPABASE_BACKUP_ENABLED` = true
- `SUPABASE_RESTORE_DRILL_ENABLED` = true
- `SUPABASE_STAGING_DB_ALLOWLIST` = the staging Supabase project ref (20 characters from the staging project URL)
- `PRODUCTION_URL` = https://zora-snowy.vercel.app

Secrets (repository level):
- `VERCEL_TOKEN` (Vercel account token)
- `VERCEL_ORG_ID`
- `VERCEL_PROJECT_ID`
- `SUPABASE_STAGING_DB_URL` (direct PostgreSQL URL of the dedicated staging database)
- `SUPABASE_PRODUCTION_DB_URL` (direct PostgreSQL URL of production project `txymidpbzngxmdibgots`)
- `BACKUP_ENCRYPTION_KEY` (random key of at least 32 characters; keep a copy in a password manager)

### Backup and restore drill

1. Make a dedicated disposable staging database. A second free Supabase project is enough; do not purchase a service. Create it at https://supabase.com/dashboard/projects and copy its direct PostgreSQL connection URL and its 20-character project ref.
2. Add the variables and secrets above in GitHub.
3. Run the backup workflow from https://github.com/svsramakrishnanaidu-rgb/zora/actions/workflows/database-backup.yml (Run workflow). The artifact must contain only `backup.enc` and `backup.enc.sha256`.
4. Copy that backup run ID. Run the restore drill from https://github.com/svsramakrishnanaidu-rgb/zora/actions/workflows/database-restore-drill.yml and enter the backup run ID in `backup_run_id`. Both jobs must finish green; a skipped job is not a pass.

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
