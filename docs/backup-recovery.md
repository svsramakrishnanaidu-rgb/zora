# Backup and recovery

ZORA has GitHub Actions backup and restore-drill workflows. `database-backup.yml` dumps, verifies and encrypts the production `public` schema, data and row-count stats with AES-256-GCM. The artifact contains only `backup.enc` and `backup.enc.sha256`. `database-restore-drill.yml` restores one specific backup run into an allowlisted, disposable staging database and checks the checksum, tables, row counts and RLS. Both workflows stay disabled until their variables and secrets are set. Manual commands below remain a fallback.

## What to back up

1. **PostgreSQL** — all tables in `public`. Users, profiles, sessions, XP events, certificates, multiplayer rooms, forum content and flags live here.
2. **Environment secrets** — provider keys and `DATABASE_URL`. Store them in a password manager, not in the repository or a database backup.
3. **Nothing else is needed** — learner progress (drafts, notes, mistakes, character choices) is local to each browser and cannot be backed up by the server.

## Backup

```bash
pg_dump "$DATABASE_URL" --format=custom --file=zora-$(date +%F).dump
```

- Keep at least 7 daily copies and 4 weekly copies.
- Store copies away from the database host.
- Test encryption at rest. The dump contains emails and password hashes.
- Record who can read the backups.

## Restore

```bash
# Stop the app so writes stop.
pg_restore --clean --if-exists --dbname="$DATABASE_URL" zora-YYYY-MM-DD.dump
bun run db:migrate     # bring the schema forward after an older restore
```

Then check:

- `/api/admin?section=health` returns the table list.
- Sign in works for one test account.
- One certificate verification code resolves.
- One multiplayer room can be created and joined.

## Recovery testing

Do this once per release on a non-production database:

1. Take a dump.
2. Create a scratch database.
3. Restore the dump.
4. Run the smoke script: `bash tests/e2e/smoke-mp.sh` against a server pointed at the scratch database.
5. Delete the scratch database.

No restore has been performed for this build, because no production database exists in this environment.

## Data loss limits

- Local learner progress is lost if the browser clears site data. This is by design and not recoverable.
- A lost database loses accounts, server XP, certificates and community content. Local progress remains on each device.
