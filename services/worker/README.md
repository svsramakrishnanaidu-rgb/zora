# Background worker

Durable Postgres-backed job queue and worker process.

- `jobs/queue.ts`: enqueue with queued dedupe, `FOR UPDATE SKIP LOCKED` claims, completion, retry backoff, dead-lettering, stale recovery and snapshots.
- `jobs/handlers.ts`: job handlers (`hunter_sync`, `last_seen`).
- `jobs/schedule.ts`: queue-or-after() scheduling with throttling fallback.
- `worker.ts`: standalone polling process with graceful shutdown.

Run locally from the repository root:

```bash
bun run worker
```

The worker needs `DATABASE_URL`. The queue is disabled in the web app until migration `0008_background_jobs.sql` is applied and `ZORA_QUEUE_ENABLED=1` is set. Deploy the worker as a separate service; it does not serve HTTP requests.
