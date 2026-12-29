# Remaining production blockers and exact setup

This file lists only blockers that still require owner or external-service action. Code changes in PRs #17, #18, #19, #20 and #21 are already merged.

## 1. Compiled-language grading in production

Status: working through Paiza guest key by default. For a self-hosted Piston service, set:
- `EXECUTION_API_URL=https://your-piston-host`
- `EXECUTION_API_KEY` (optional bearer token)

Vercel dashboard path: Project -> Settings -> Environment Variables. Apply to Production and Preview. Redeploy.

For a free self-hosted option, deploy the official Piston image and add a workflow. Do not expose the Piston port without TLS and an API key.

## 2. GitHub Actions, backups and migration sync

Status: skipped until repository variables and secrets exist.

GitHub path: Repository -> Settings -> Secrets and variables -> Actions.

Variables:
- `VERCEL_DEPLOY_ENABLED=true`
- `SUPABASE_STAGING_ENABLED=true`
- `SUPABASE_PRODUCTION_ENABLED=true`
- `SUPABASE_BACKUP_ENABLED=true`
- `PRODUCTION_URL=https://zora-snowy.vercel.app`

Secrets:
- `VERCEL_TOKEN`
- `VERCEL_ORG_ID`
- `VERCEL_PROJECT_ID`
- `SUPABASE_STAGING_DB_URL`
- `SUPABASE_PRODUCTION_DB_URL`

Environments: create `staging` and `production`. Add required reviewers to `production` if manual approval is wanted.

## 3. Background worker

Status: not deployed. Migration `0008_background_jobs.sql` is already applied to production.

Deploy `services/worker/worker.ts` to a persistent Node host (Render, Fly.io, Railway or a VM). Set:
- `DATABASE_URL` to the production database direct URL
- `WORKER_POLL_MS=1000`
- `WORKER_BATCH=5`
- `WORKER_TIMEOUT_MS=30000`

Then set in Vercel:
- `ZORA_QUEUE_ENABLED=1`

Verify by enqueuing a hunter sync job and checking the worker log for `claimed` output. Do not enable the queue before the worker is live.

## 4. Redis

Status: no hosted Redis is configured. The app does not require Redis for grading or World Hunters presence. If a cache or queue is added later, set `REDIS_URL` in Vercel and document its use.

## 5. Email and OAuth

Status: unverified.

Vercel environment variables needed:
- `EMAIL_FROM`
- `EMAIL_PROVIDER_API_KEY` or provider-specific key
- OAuth client ID and secret for each provider
- OAuth callback URL (Supabase Auth PKCE): `https://zora-snowy.vercel.app/auth/callback` (the app exchanges the code on this page; configure this exact URL in Supabase Auth -> URL Configuration -> Redirect URLs and in each OAuth provider).

Verify with one isolated test account, then remove the test data.

## 6. Protected previews

Status: anonymous preview access is blocked by Vercel SSO.

Use a Vercel SSO bypass token or test previews through an authenticated browser session. Do not disable preview protection for the whole project.

## 7. Performance

Current grading uses Paiza with 1.2 second polling. Local Python and JavaScript use a bounded concurrency gate. No new optimization was added in this pass. Measure with `time` around `verify-languages.ts` and `verify-all-tasks.ts` after any change.

## 8. Security

`npm audit --production` reports 0 vulnerabilities. Existing CodeQL and moderation QA remain 53/53 from the last verified run. No new security changes were made in this pass.