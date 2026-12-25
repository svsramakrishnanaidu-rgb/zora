// Checks the ZEO routing, cache, budget and teaching rules. No network calls.
// Run with: bun tests/unit/check-zeo.ts
import {
  budgetCheck,
  budgetLimits,
  budgetState,
  cacheClear,
  cacheGet,
  cacheKey,
  cacheSet,
  cacheStats,
  selectProviders,
  summarizeHistory,
  zeoStatus,
} from "@/services/ai/zeo";
import { recordFailure, recordSuccess, resetHealth } from "@/services/ai/health";
import { guardReply, hintInstruction, looksLikeFullSolution, HINT_STEPS } from "@/services/ai/hints";
import { AI_LANGUAGES, languageFor } from "@/services/ai/languages";

let pass = 0;
let fail = 0;

function check(name: string, ok: boolean, detail?: string) {
  if (ok) {
    pass += 1;
    console.log(`PASS ${name}`);
  } else {
    fail += 1;
    console.log(`FAIL ${name}${detail ? ` — ${detail}` : ""}`);
  }
}

const env = process.env as Record<string, string | undefined>;
const saved: Record<string, string | undefined> = {
  GROQ_API_KEY: env.GROQ_API_KEY,
  GEMINI_API_KEY: env.GEMINI_API_KEY,
  OPENROUTER_API_KEY: env.OPENROUTER_API_KEY,
  ZAI_API_KEY: env.ZAI_API_KEY,
  NVIDIA_API_KEY: env.NVIDIA_API_KEY,
  XAI_API_KEY: env.XAI_API_KEY,
  OLLAMA_BASE_URL: env.OLLAMA_BASE_URL,
  CLOUDFLARE_API_TOKEN: env.CLOUDFLARE_API_TOKEN,
  CLOUDFLARE_ACCOUNT_ID: env.CLOUDFLARE_ACCOUNT_ID,
  AI_PROVIDER_ORDER: env.AI_PROVIDER_ORDER,
  ZEO_DAILY_TOKEN_BUDGET: env.ZEO_DAILY_TOKEN_BUDGET,
  ZEO_DAILY_COST_USD: env.ZEO_DAILY_COST_USD,
};

function clearKeys() {
  for (const key of ["GROQ_API_KEY", "GEMINI_API_KEY", "OPENROUTER_API_KEY", "ZAI_API_KEY", "NVIDIA_API_KEY", "XAI_API_KEY", "OLLAMA_BASE_URL", "CLOUDFLARE_API_TOKEN", "CLOUDFLARE_ACCOUNT_ID"]) {
    delete env[key];
  }
}

// 1. Missing credentials
clearKeys();
resetHealth();
const none = selectProviders("chat");
check("no keys means no providers", none.length === 0, `${none.length} found`);
check("status reports not configured", zeoStatus().anyConfigured === false);

// 2. Configured provider is selected
env.GROQ_API_KEY = "test-groq";
env.GEMINI_API_KEY = "test-gemini";
env.XAI_API_KEY = "test-xai";
env.AI_PROVIDER_ORDER = "groq,gemini,xai";
const chat = selectProviders("chat");
check("chat route uses configured providers", chat.length === 3, `${chat.length}`);
check("routing is ordered by score", chat.every((item, index) => index === 0 || chat[index - 1].score >= item.score));

// 3. Task capability: vision skips text-only models
const vision = selectProviders("vision");
check("vision excludes text-only Groq", vision.every((item) => item.id !== "groq"), vision.map((item) => item.id).join(","));
check("vision includes Gemini", vision.some((item) => item.id === "gemini"));

// 4. Cooldown after a rate limit
resetHealth();
recordFailure("groq", 429);
const afterLimit = selectProviders("chat");
check("rate limited provider leaves the route", !afterLimit.some((item) => item.id === "groq"), afterLimit.map((item) => item.id).join(","));
recordSuccess("groq", 220);
const afterOk = selectProviders("chat");
check("successful call returns provider to the route", afterOk.some((item) => item.id === "groq"));

// 5. Local only
env.OLLAMA_BASE_URL = "http://127.0.0.1:11434";
resetHealth();
const local = selectProviders("chat", { localOnly: true });
check("local only uses Ollama", local.length > 0 && local.every((item) => item.id === "ollama"), local.map((item) => item.id).join(","));
check("local only excludes cloud providers", !local.some((item) => item.id === "groq"));

// 6. Teaching rules
const withCode = "Try this:\n```js\nfunction solve(a){return a}\n```\nThen run it.";
const hintOne = guardReply(withCode, { hintLevel: 1, gradedQuest: true });
check("hint 1 removes code", !hintOne.text.includes("```") && hintOne.removed === 1);
const hintSix = guardReply(withCode, { hintLevel: 6, gradedQuest: false });
check("hint 6 keeps text unchanged outside graded work", hintSix.text === withCode && hintSix.removed === 0);
const freeChat = guardReply(withCode, { hintLevel: 0, gradedQuest: false });
check("free chat is not filtered", freeChat.removed === 0);
const gradedNoHint = guardReply(withCode, { hintLevel: 0, gradedQuest: true });
check("graded quest always removes code", gradedNoHint.removed === 1);
check("solution detector spots a full program", looksLikeFullSolution("class Main { public static void main() { for (int i = 0; i < 3; i++) return; } }"));
check("solution detector ignores a short sentence", !looksLikeFullSolution("Think about the loop condition."));
check("six hint steps exist", HINT_STEPS.length === 6);
check("hint prompts forbid code", hintInstruction(3).toLowerCase().includes("do not include code"));

// 7. Cache
cacheClear();
const key = cacheKey(["D02", "2", "en", "why does my sum fail?"]);
cacheSet(key, "Restate the goal first.");
check("cache returns a stored reply", cacheGet(key) === "Restate the goal first.");
check("cache hit count rises", cacheStats().live === 1);
check("different prompt is a miss", cacheGet(cacheKey(["D02", "2", "en", "another question"])) === null);

// 8. Budget
env.ZEO_DAILY_TOKEN_BUDGET = "1200";
env.ZEO_DAILY_COST_USD = "0";
budgetState().tokens = 0;
check("budget allows a small request", budgetCheck(400).allowed);
budgetState().tokens = 1000;
const blocked = budgetCheck(500);
check("budget stops a large request", !blocked.allowed && Boolean(blocked.reason));
check("budget limit is read from env", budgetLimits().tokens === 1200);

// 9. Memory
const history = Array.from({ length: 10 }, (_, index) => ({
  role: index % 2 === 0 ? ("user" as const) : ("assistant" as const),
  content: `message ${index}`,
}));
const trimmed = summarizeHistory(history, 4);
check("history keeps the last turns", trimmed.turns.length === 4 && trimmed.turns[3].content === "message 9");
check("history summarises earlier questions", Boolean(trimmed.summary && trimmed.summary.includes("message 0")));
check("short history needs no summary", summarizeHistory(history.slice(0, 3), 4).summary === null);

// 10. Languages
check("nine reply languages", AI_LANGUAGES.length === 9);
check("Telugu-English mixing is supported", languageFor("mixed").instruction.toLowerCase().includes("telugu"));
check("unknown language falls back to English", languageFor("xx").id === "en");

// 11. Explicit order wins
resetHealth();
const forced = selectProviders("chat", { order: ["xai", "groq"] });
check("explicit order is respected", forced[0]?.id === "xai", forced.map((item) => item.id).join(","));

// 12. Status shape
const status = zeoStatus();
check("status names Professor Zora", status.name === "Professor Zora");
check("status lists local models", status.localModels.length >= 8);
check("status carries the teaching rules", status.rules.noFullAnswers && status.rules.hiddenTestsProtected);

for (const [key, value] of Object.entries(saved)) {
  if (value === undefined) delete env[key];
  else env[key] = value;
}

console.log(`\n${pass} passed, ${fail} failed`);
if (fail > 0) process.exit(1);
