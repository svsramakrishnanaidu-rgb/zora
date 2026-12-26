# ZORA Security Incident Response Plan

Draft: 2026-12-26. Owner must fill contact names, phone numbers and legal notice email.

## Roles

- Incident lead: [NAME, CONTACT].
- Technical responder: [NAME, CONTACT].
- Privacy/legal contact: [NAME, CONTACT].
- Communications: [NAME, CONTACT].

## Severity

- SEV1: confirmed data breach, admin takeover, secret leak, or full outage. Start response now.
- SEV2: likely breach, MFA bypass attempt, key suspected leaked, major feature outage.
- SEV3: limited abuse, rate-limit or single-account problem.

## Steps

1. Detect and record. Source can be alerts, a user report to [SECURITY EMAIL], CI/CodeQL, dependency audit or log review. Open an incident log with time (UTC), reporter, symptoms and affected systems. Do not paste secrets into the log.
2. Contain. Revoke affected sessions (`/api/auth/devices?all=1&includeCurrent=1` or database session delete), disable compromised admin roles, rotate the affected keys, block abusive IPs at the edge, roll back a bad deploy with Vercel rollback, or turn off a feature flag.
3. Assess. Find what data and accounts are affected, how access happened, and whether personal data was exposed. Keep evidence: audit_logs, access logs, deploy IDs, commit hashes.
4. Eradicate. Patch the cause, add a test, merge through CI, deploy and smoke test. Rotate all secrets that could have been exposed.
5. Notify. Tell affected users and the data protection authority when the law requires it (for example DPDP breach notification to the Data Protection Board and affected users; GDPR 72-hour rule where it applies). Use the legal contact. Do not speculate in public messages.
6. Recover. Confirm service health, check that no stale sessions or keys remain, watch logs for repeat activity.
7. Review. Write a short post-incident report: timeline, cause, impact, what worked, what to change, owners and dates. Update this plan and security tests.

## Quick actions

- Rotate Vercel/App secrets: update Vercel environment variables and redeploy. Rotating `AUTH_SECRET` invalidates signed sessions (all users sign in again). Rotating `MFA_ENCRYPTION_KEY` makes existing TOTP secrets unreadable, so MFA users need a reset.
- Revoke Supabase service role key in Supabase dashboard and update Vercel.
- Stop deployments/rollback: Vercel dashboard, or the CI rollback job with `VERCEL_TOKEN`.
- Database recovery: use provider point-in-time recovery or the backup workflow; run the restore drill check before switching traffic.
- Silence a noisy integration: set feature flags in `/admin` or remove the provider key in Vercel.

## Contact list

- Security reports: [SECURITY EMAIL].
- Privacy requests and breach notices: [PRIVACY EMAIL].
- Hosting provider support: [ACCOUNT LINK].
- Database provider support: [ACCOUNT LINK].
