import { PROVIDERS, providerConfig, providerOrder } from "@/services/ai/providers";
import { healthOf, healthSnapshot, inCooldown, recordFailure, recordSuccess } from "@/services/ai/health";
import { AI_LANGUAGES } from "@/services/ai/languages";
import { HINT_STEPS, guardReply } from "@/services/ai/hints";

export type ZeoTask = "chat" | "hint" | "code" | "error" | "complexity" | "research" | "vision" | "summary" | "teach";

export type Capability = { speed: 1 | 2 | 3; cost: 1 | 2 | 3; vision: boolean; code: 1 | 2 | 3 };

/** Rough capability table. It is a routing hint, not a benchmark claim. */
const CAPABILITIES: Record<string, Capability> = {
  groq: { speed: 3, cost: 1, vision: false, code: 2 },
  gemini: { speed: 2, cost: 2, vision: true, code: 3 },
  openrouter: { speed: 2, cost: 3, vision: true, code: 3 },
  zai: { speed: 2, cost: 2, vision: false, code: 3 },
  nvidia: { speed: 2, cost: 2, vision: false, code: 3 },
  cloudflare: { speed: 3, cost: 1, vision: false, code: 1 },
  xai: { speed: 2, cost: 3, vision: true, code: 3 },
  custom: { speed: 2, cost: 2, vision: false, code: 2 },
  ollama: { speed: 1, cost: 1, vision: false, code: 2 },
};

const TASK_NEEDS: Record<ZeoTask, { vision?: boolean; code?: number; speed?: number }> = {
  chat: {},
  hint: {},
  code: { code: 2 },
  error: { code: 2 },
  complexity: {},
  research: {},
  vision: { vision: true },
  summary: { speed: 2 },
  teach: {},
};

export type SelectedProvider = {
  id: string;
  label: string;
  model: string;
  latencyMs: number;
  score: number;
  reason: string;
};

/** Providers that can serve a task, best first. No network calls. */
export function selectProviders(task: ZeoTask, options: { localOnly?: boolean; order?: string[] } = {}): SelectedProvider[] {
  const needs = TASK_NEEDS[task] ?? {};
  const wanted = options.order ?? providerOrder();
  const now = Date.now();
  const rows: SelectedProvider[] = [];

  for (const id of wanted) {
    const spec = PROVIDERS.find((item) => item.id === id);
    if (!spec) continue;
    if (options.localOnly && !spec.local) continue;
    const config = providerConfig(spec);
    if (!config.configured) continue;
    const cap = CAPABILITIES[id] ?? CAPABILITIES.custom;
    if (needs.vision && !cap.vision) continue;
    if (needs.code && cap.code < needs.code) continue;
    if (inCooldown(id, now)) continue;

    const health = healthOf(id);
    const latencyPenalty = Math.min(2, health.latencyMs / 4000);
    const failurePenalty = Math.min(2, health.fail * 0.25);
    const speedBonus = ((needs.speed ?? 1) - 1) * (cap.speed - 1) * 0.6;
    const score = Math.round((6 - cap.cost * 0.5 + cap.code * 0.4 + speedBonus - latencyPenalty - failurePenalty) * 10) / 10;
    rows.push({
      id,
      label: spec.label,
      model: config.model,
      latencyMs: health.latencyMs,
      score,
      reason: `${task} fit, cost ${cap.cost}/3, latency ${health.latencyMs || "unknown"} ms`,
    });
  }

  // Fast questions go to the fastest healthy provider. Hard code questions
  // keep quality first and use latency only as the tie-break. Providers that
  // have never answered sort last, so the first request still follows
  // AI_PROVIDER_ORDER.
  if (options.order) {
    const explicit = new Map(options.order.map((id, index) => [id, index]));
    return rows.sort((a, b) => (explicit.get(a.id) ?? 99) - (explicit.get(b.id) ?? 99));
  }
  const rank = new Map(providerOrder().map((id, index) => [id, index]));
  const qualityFirst = task === "code" || task === "complexity" || task === "vision" || task === "teach";
  return rows.sort((a, b) => {
    const measuredA = healthOf(a.id).latencyMs;
    const measuredB = healthOf(b.id).latencyMs;
    const latencyA = measuredA > 0 ? measuredA : Number.POSITIVE_INFINITY;
    const latencyB = measuredB > 0 ? measuredB : Number.POSITIVE_INFINITY;
    if (latencyA !== latencyB) {
      if (qualityFirst) {
        const gap = Math.abs(a.score - b.score);
        if (gap >= 1) return b.score - a.score;
        return latencyA - latencyB;
      }
      return latencyA - latencyB;
    }
    if (a.score !== b.score) return b.score - a.score;
    return (rank.get(a.id) ?? 99) - (rank.get(b.id) ?? 99);
  });
}

/* ------------------------------------------------------------------ */
/* Budget                                                              */
/* ------------------------------------------------------------------ */

type BudgetState = { day: string; tokens: number; costUsd: number; requests: number; blocked: number };

const budgetStore = globalThis as typeof globalThis & { __zeoBudget?: BudgetState };

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

export function budgetState(): BudgetState {
  if (!budgetStore.__zeoBudget || budgetStore.__zeoBudget.day !== today()) {
    budgetStore.__zeoBudget = { day: today(), tokens: 0, costUsd: 0, requests: 0, blocked: 0 };
  }
  return budgetStore.__zeoBudget;
}

export function budgetLimits() {
  return {
    tokens: Number(process.env.ZEO_DAILY_TOKEN_BUDGET ?? 250_000),
    costUsd: Number(process.env.ZEO_DAILY_COST_USD ?? 2),
  };
}

export function budgetCheck(estimatedTokens: number): { allowed: boolean; reason?: string } {
  const limits = budgetLimits();
  const state = budgetState();
  if (state.tokens + estimatedTokens > limits.tokens) {
    state.blocked += 1;
    return { allowed: false, reason: `The daily token limit (${limits.tokens}) is reached. The local guide still works.` };
  }
  if (limits.costUsd > 0 && state.costUsd > limits.costUsd) {
    state.blocked += 1;
    return { allowed: false, reason: `The daily spending limit ($${limits.costUsd}) is reached.` };
  }
  return { allowed: true };
}

export function recordUsage(promptChars: number, replyChars: number): void {
  const state = budgetState();
  const tokens = Math.ceil(promptChars / 4) + Math.ceil(replyChars / 4);
  state.tokens += tokens;
  state.requests += 1;
  state.costUsd = Math.round((state.costUsd + tokens * 0.0000008) * 10000) / 10000;
}

/* ------------------------------------------------------------------ */
/* Semantic cache                                                      */
/* ------------------------------------------------------------------ */

type CacheEntry = { text: string; at: number; hits: number };

const cacheStore = globalThis as typeof globalThis & { __zeoCache?: Map<string, CacheEntry>; __zeoCacheStats?: { hits: number; lookups: number } };

function cacheCounters() {
  if (!cacheStore.__zeoCacheStats) cacheStore.__zeoCacheStats = { hits: 0, lookups: 0 };
  return cacheStore.__zeoCacheStats;
}

function cache(): Map<string, CacheEntry> {
  if (!cacheStore.__zeoCache) cacheStore.__zeoCache = new Map();
  return cacheStore.__zeoCache;
}

export function cacheStats() {
  const now = Date.now();
  let live = 0;
  for (const entry of cache().values()) if (now - entry.at < 10 * 60_000) live += 1;
  const counters = cacheCounters();
  return { entries: cache().size, live, limit: 80, hits: counters.hits, lookups: counters.lookups };
}

export function cacheKey(parts: string[]): string {
  const text = parts.join("|").toLowerCase().replace(/\s+/g, " ").trim().slice(0, 4000);
  let hash = 2166136261;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return `${text.length}-${(hash >>> 0).toString(36)}`;
}

export function cacheGet(key: string): string | null {
  cacheCounters().lookups += 1;
  const entry = cache().get(key);
  if (!entry) return null;
  cacheCounters().hits += 1;
  if (Date.now() - entry.at > 10 * 60_000) {
    cache().delete(key);
    return null;
  }
  entry.hits += 1;
  return entry.text;
}

export function cacheSet(key: string, text: string): void {
  const store = cache();
  if (store.size >= 80) {
    const oldest = [...store.entries()].sort((a, b) => a[1].at - b[1].at)[0];
    if (oldest) store.delete(oldest[0]);
  }
  store.set(key, { text, at: Date.now(), hits: 0 });
}

export function cacheClear(): void {
  cache().clear();
}

/* ------------------------------------------------------------------ */
/* Conversation memory                                                 */
/* ------------------------------------------------------------------ */

export type Turn = { role: "user" | "assistant"; content: string };

/**
 * Keeps the last turns and adds a short local summary of what came before.
 * This is a rule based summary, not a model call, and the UI says so.
 */
export function summarizeHistory(history: Turn[], keep = 6): { turns: Turn[]; summary: string | null } {
  if (history.length <= keep) return { turns: history, summary: null };
  const earlier = history.slice(0, history.length - keep);
  const questions = earlier.filter((turn) => turn.role === "user").map((turn) => turn.content.trim().slice(0, 90));
  const summary =
    questions.length === 0
      ? null
      : `Earlier in this conversation the learner asked: ${questions.slice(-5).join(" · ")}`;
  return { turns: history.slice(-keep), summary };
}

/* ------------------------------------------------------------------ */
/* Status                                                              */
/* ------------------------------------------------------------------ */

export const LOCAL_MODELS = [
  { id: "llama3.2", label: "Llama 3.2", note: "General chat" },
  { id: "qwen2.5:7b", label: "Qwen 2.5", note: "General chat" },
  { id: "qwen2.5-coder:7b", label: "Qwen Coder", note: "Code explanation" },
  { id: "deepseek-r1:7b", label: "DeepSeek R1", note: "Reasoning" },
  { id: "deepseek-coder:6.7b", label: "DeepSeek Coder", note: "Code" },
  { id: "gemma2:9b", label: "Gemma 2", note: "Explanation" },
  { id: "phi4:latest", label: "Phi 4", note: "Small and fast" },
  { id: "mistral:7b", label: "Mistral", note: "General chat" },
  { id: "gpt-oss:20b", label: "GPT-OSS", note: "Open weights" },
];

export function zeoStatus() {
  const providers = PROVIDERS.map((spec) => {
    const config = providerConfig(spec);
    const health = healthOf(spec.id);
    const capability = CAPABILITIES[spec.id] ?? CAPABILITIES.custom;
    return {
      id: spec.id,
      label: spec.label,
      configured: config.configured,
      missing: config.missing,
      model: config.model,
      local: spec.local,
      notes: spec.notes,
      health: {
        ok: health.ok,
        fail: health.fail,
        latencyMs: health.latencyMs,
        cooldown: health.cooldownUntil > Date.now(),
        lastError: health.lastError ?? null,
      },
      capabilities: capability,
    };
  });
  const budget = budgetState();
  const limits = budgetLimits();
  return {
    name: "Professor Zora",
    anyConfigured: providers.some((item) => item.configured),
    providers,
    route: selectProviders("chat").map((item) => ({ id: item.id, score: item.score })),
    budget: { ...budget, limitTokens: limits.tokens, limitCostUsd: limits.costUsd },
    cache: cacheStats(),
    health: healthSnapshot(),
    languages: AI_LANGUAGES,
    hintSteps: HINT_STEPS,
    localModels: LOCAL_MODELS,
    ollama: {
      enabled: Boolean(process.env.OLLAMA_BASE_URL),
      model: process.env.OLLAMA_MODEL ?? "llama3.2",
    },
    voice: {
      elevenlabs: Boolean(process.env.ELEVENLABS_API_KEY),
      browserSpeech: true,
    },
    research: { tavily: Boolean(process.env.TAVILY_API_KEY) },
    rules: {
      noFullAnswers: true,
      noAutoComplete: true,
      hintOnRequest: true,
      hiddenTestsProtected: true,
    },
  };
}

export function guardedReply(text: string, options: { hintLevel?: number; gradedQuest?: boolean }) {
  return guardReply(text, options);
}
