# Backend

Server-side business logic for ZORA. Route handlers in `app/api/` call into this directory.

| Directory | Responsibility |
| --- | --- |
| `auth/` | Password hashing, sessions, tokens, OAuth helpers, email delivery and Supabase access-token verification |
| `db/` | Pooled PostgreSQL client, PGlite support and connection limits |
| `platform/` | Public cache, Redis REST client, atomic rate limiter, circuit breakers, retries, timeouts, HTTP helpers, logging and metrics |
| `rpg/` | XP, levels, rewards, badges, boss prerequisites and transactional claim logic |
| `profile/` | Server-side profile customization and media metadata |
| `progress/` | Curriculum progress persistence and merge logic |
| `curriculum/` | Server-only curriculum task access |
| `admin/`, `company/`, `mp/`, `world-hunters/` | Domain services for administration, career simulation, multiplayer and World Hunters presence |

## Rules

- Validate and authorize every request in the route handler or backend helper.
- Keep service credentials and database access server-only.
- Private learner data must not use the shared public cache.
- XP reward changes must stay transactional and idempotent; see `backend/rpg/server.ts`.
- Database schema and migrations live in `database/`, not here.
- AI and code execution logic live under `services/ai` and `services/execution`.
