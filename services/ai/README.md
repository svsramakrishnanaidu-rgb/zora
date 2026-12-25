# AI service (Professor Zora)

- `gateway.ts`, `providers.ts`, `zeo.ts`: provider routing, streaming and OpenAI-compatible requests.
- `hints.ts`, `brevity.ts`, `languages.ts`: hint safety and language behavior.
- `localTutor.ts`, `mentorPrompt.ts`: local fallback and prompt construction.
- `budget.ts`, `health.ts`, `eval-set.ts`, `eval/**`: spend limits, provider health and evaluation banks.

Environment variables are documented in `.env.example` (`AI_API_KEY`, `AI_BASE_URL`, `AI_MODEL`, provider-specific keys, `ZEO_DAILY_TOKEN_BUDGET`, `ZEO_DAILY_COST_USD`).

Without a provider key the mentor answers from lesson content and labels itself as the local guide. AI output never decides grading or writes XP directly.
