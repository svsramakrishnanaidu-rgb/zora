"use client";

export type AiProvider = {
  id: string;
  label: string;
  configured: boolean;
  model: string;
  local: boolean;
  notes?: string[];
};

export type AiStatus = {
  anyConfigured: boolean;
  providers: AiProvider[];
  ollama?: { reachable: boolean; models: string[]; note: string };
  extras?: { id: string; label: string; configured: boolean }[];
  zeo?: {
    anyConfigured: boolean;
    budget: { tokens: number; limitTokens: number };
    cache: { live: number };
    languages: { id: string; label: string }[];
    ollama: { enabled: boolean; model: string };
    voice: { elevenlabs: boolean };
    research: { tavily: boolean };
  };
};

const TTL_MS = 30_000;

let cached: { at: number; data: AiStatus } | null = null;
let inflight: Promise<AiStatus | null> | null = null;

/** One shared status request for the whole page. Several panels ask; only one call goes out. */
export function loadAiStatus(force = false): Promise<AiStatus | null> {
  const now = Date.now();
  if (!force && cached && now - cached.at < TTL_MS) return Promise.resolve(cached.data);
  if (inflight) return inflight;
  inflight = fetch("/api/ai/status", { headers: { accept: "application/json" } })
    .then((response) => (response.ok ? (response.json() as Promise<AiStatus>) : null))
    .then((data) => {
      if (data) cached = { at: Date.now(), data };
      return data;
    })
    .catch(() => null)
    .finally(() => {
      inflight = null;
    });
  return inflight;
}

export function peekAiStatus(): AiStatus | null {
  return cached?.data ?? null;
}
