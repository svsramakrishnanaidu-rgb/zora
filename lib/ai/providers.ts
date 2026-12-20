export type ProviderShape = "openai" | "cloudflare";

export type ProviderSpec = {
  id: string;
  label: string;
  /** Environment variables that must all be present. */
  env: string[];
  /** Default model. Override with <PREFIX>_MODEL. */
  model: string;
  modelEnv: string;
  baseUrl: string;
  shape: ProviderShape;
  local: boolean;
  notes: string;
};

/**
 * Chat providers the mentor can use. Every entry speaks the OpenAI chat
 * completions API, except Cloudflare Workers AI, which has its own shape.
 * Keys stay on the server. Nothing here is read by client code.
 */
export const PROVIDERS: ProviderSpec[] = [
  {
    id: "groq",
    label: "Groq",
    env: ["GROQ_API_KEY"],
    model: "openai/gpt-oss-120b",
    modelEnv: "GROQ_MODEL",
    baseUrl: "https://api.groq.com/openai/v1",
    shape: "openai",
    local: false,
    notes: "Fast answers for short explanations.",
  },
  {
    id: "gemini",
    label: "Google Gemini",
    env: ["GEMINI_API_KEY"],
    model: "gemini-3.5-flash-lite",
    modelEnv: "GEMINI_MODEL",
    baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai",
    shape: "openai",
    local: false,
    notes: "Long explanations and documents.",
  },
  {
    id: "openrouter",
    label: "OpenRouter",
    env: ["OPENROUTER_API_KEY"],
    model: "openai/gpt-4o-mini",
    modelEnv: "OPENROUTER_MODEL",
    baseUrl: "https://openrouter.ai/api/v1",
    shape: "openai",
    local: false,
    notes: "Many models behind one key.",
  },
  {
    id: "zai",
    label: "Z.AI",
    env: ["ZAI_API_KEY"],
    model: "glm-4.5-flash",
    modelEnv: "ZAI_MODEL",
    baseUrl: "https://api.z.ai/api/paas/v4",
    shape: "openai",
    local: false,
    notes: "Reasoning and code explanations.",
  },
  {
    id: "nvidia",
    label: "NVIDIA NIM",
    env: ["NVIDIA_API_KEY"],
    model: "nvidia/nemotron-3.5-lightning-30b-a3b",
    modelEnv: "NVIDIA_MODEL",
    baseUrl: "https://integrate.api.nvidia.com/v1",
    shape: "openai",
    local: false,
    notes: "Reasoning and code understanding.",
  },
  {
    id: "cloudflare",
    label: "Cloudflare Workers AI",
    env: ["CLOUDFLARE_API_TOKEN", "CLOUDFLARE_ACCOUNT_ID"],
    model: "@cf/meta/llama-3.1-8b-instruct",
    modelEnv: "CLOUDFLARE_MODEL",
    baseUrl: "https://api.cloudflare.com/client/v4",
    shape: "cloudflare",
    local: false,
    notes: "Edge inference. Answers arrive as one block.",
  },
  {
    id: "xai",
    label: "xAI Grok",
    env: ["XAI_API_KEY"],
    model: "grok-2-latest",
    modelEnv: "XAI_MODEL",
    baseUrl: "https://api.x.ai/v1",
    shape: "openai",
    local: false,
    notes: "A separate service from Groq.",
  },
  {
    id: "custom",
    label: "Custom (OpenAI compatible)",
    env: ["AI_API_KEY"],
    model: "gpt-4o-mini",
    modelEnv: "AI_MODEL",
    baseUrl: "https://api.openai.com/v1",
    shape: "openai",
    local: false,
    notes: "Any OpenAI compatible endpoint set with AI_BASE_URL.",
  },
  {
    id: "ollama",
    label: "Ollama (local)",
    env: [],
    model: "llama3.2",
    modelEnv: "OLLAMA_MODEL",
    baseUrl: process.env.OLLAMA_BASE_URL || "http://127.0.0.1:11434",
    shape: "openai",
    local: true,
    notes: "Runs on the machine that runs this server.",
  },
];

export function providerConfig(spec: ProviderSpec) {
  const missing = spec.env.filter((name) => !process.env[name]);
  const configured =
    spec.local
      ? Boolean(process.env.OLLAMA_BASE_URL || process.env.OLLAMA_ENABLED === "1")
      : missing.length === 0;
  const model = process.env[spec.modelEnv] || spec.model;
  const baseUrl =
    spec.id === "ollama"
      ? (process.env.OLLAMA_BASE_URL || "http://127.0.0.1:11434").replace(/\/$/, "") + "/v1"
      : spec.id === "custom"
        ? (process.env.AI_BASE_URL || spec.baseUrl).replace(/\/$/, "")
        : spec.baseUrl;
  return { ...spec, configured, missing, model, resolvedBaseUrl: baseUrl };
}

/** Order from AI_PROVIDER_ORDER, then a sane default. */
export function providerOrder(): string[] {
  const raw = process.env.AI_PROVIDER_ORDER;
  const preferred = raw
    ? raw.split(",").map((item) => item.trim().toLowerCase()).filter(Boolean)
    : [];
  const rest = PROVIDERS.map((item) => item.id).filter((id) => !preferred.includes(id));
  return [...preferred, ...rest];
}
