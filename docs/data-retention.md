# ZORA Data Retention Schedule

Draft: 2026-12-26. Values in brackets are proposed defaults for the owner to confirm.

| Data | Where | Retention | Action on account deletion |
| --- | --- | --- | --- |
| Account row (email, name, hash) | `users` | While account exists | Deleted at once; email may be kept only as a tombstone if required |
| Profile, XP, badges, submissions, drafts, certificates | profile/progress tables | While account exists | Cascades with user row (verify FK cascade in schema before relying on it) |
| AI conversations and messages | `ai_conversations`, `ai_messages` | While account exists, or [12] months of inactivity | Cascades with user row |
| Sessions and devices | `sessions` | Until expiry or revoke; inactive cleanup [30] days | Deleted with user row; all sessions revoked on delete |
| MFA secret and recovery hashes | `profiles.settings.mfa` | Until MFA is turned off | Deleted with profile; also removed from export and API |
| Auth tokens (reset, verify, MFA challenge) | `auth_tokens` | 10 to 60 minutes; unused tokens purged [7] days | Deleted with user row |
| Rate-limit keys | memory or Redis | Window length (seconds to 1 hour) | Expire automatically |
| Audit logs | `audit_logs` | [180] days for security events; admin actions [1] year | Actor id kept as needed for security records; no raw email or IP in new events |
| Background jobs | `background_jobs` (migration 0008, local only) | [30] days after done | Remove queued jobs for deleted user |
| Database backups | Provider backup / GitHub artifact | Provider default [7-35] days; restore-drill artifacts [7] days | Deleted by expiry; do not restore deleted users except for disaster recovery |
| Application logs | Hosting provider | Provider default [7-30] days | Expire by provider policy; no secrets or raw tokens logged |

## Cleanup automation

- Auth tokens: purge expired rows with a scheduled job or SQL task once the owner approves a schedule.
- Sessions: remove expired sessions on the same schedule.
- Audit logs: archive or delete rows older than the retention period.
- Backups: confirm provider backup retention and artifact expiry settings.

## Rights requests

When a deletion request is accepted, the account is removed from the live database. Backups that still contain the account are not edited; they expire by schedule and are not restored except for disaster recovery, after which the deletion is applied again.
