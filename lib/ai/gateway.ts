import { PROVIDERS, providerConfig, providerOrder } from "./providers";
import { recordFailure, recordSuccess, timeoutFor } from "./health";

export type ChatMessage = { role: "system" | "user" | "assistant"; content: string };

export type Attempt = { id: string; label: string; ok: boolean; status?: number; reason?: string };

export type GatewayResult = {
  stream: ReadableStream<Uint8Array>;
  provider: string;
  label: string;
  model: string;
  attempts: Attempt[];
};

// A provider that has sent nothing before its adaptive limit is skipped and
// the next healthy provider answers. The limit starts at 15 seconds and
// tightens or widens from the measured time to the first token.
const TIMEOUT_MS = 15000;

function sse(text: string) {
  const encoder = new TextEncoder();
  return new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(encoder.encode(`data: ${JSON.stringify({ choices: [{ delta: { content: text } }] })}\n\n`));
      controller.enqueue(encoder.encode("data: [DONE]\n\n"));
      controller.close();
    },
  });
}

function ollamaReachable(spec: ReturnType<typeof providerConfig>) {
  return Boolean(spec.configured);
}

/**
 * Sends one chat request to the first healthy provider in order.
 * A failed provider is skipped and the next one is tried. No request is
 * sent twice to the same provider, and no request goes to every provider.
 */
export async function streamChat(
  messages: ChatMessage[],
  options: { signal?: AbortSignal; maxTokens?: number; order?: string[] } = {},
): Promise<GatewayResult> {
  const attempts: Attempt[] = [];
  const order = options.order ?? providerOrder();

  for (const id of order) {
    const spec = PROVIDERS.find((item) => item.id === id);
    if (!spec) continue;
    const config = providerConfig(spec);
    if (!config.configured) continue;
    if (spec.local && !ollamaReachable(config)) continue;

    const started = Date.now();
    const controller = new AbortController();
    const limitMs = options.signal ? timeoutFor(id) : timeoutFor(id);
    const timer = setTimeout(() => controller.abort(), Math.min(limitMs, TIMEOUT_MS * 2));
    const onAbort = () => controller.abort();
    options.signal?.addEventListener("abort", onAbort, { once: true });

    try {
      if (config.shape === "cloudflare") {
        const account = process.env.CLOUDFLARE_ACCOUNT_ID ?? "";
        const response = await fetch(
          `${config.resolvedBaseUrl}/accounts/${account}/ai/run/${config.model}`,
          {
            method: "POST",
            headers: {
              "content-type": "application/json",
              authorization: `Bearer ${process.env.CLOUDFLARE_API_TOKEN ?? ""}`,
            },
            body: JSON.stringify({ messages, max_tokens: options.maxTokens ?? 500, stream: false }),
            signal: controller.signal,
          },
        );
        if (!response.ok) {
          attempts.push({ id, label: spec.label, ok: false, status: response.status });
          recordFailure(id, response.status);
          continue;
        }
        const data = (await response.json()) as { result?: { response?: string } };
        const text = (data.result?.response ?? "").trim();
        if (!text) {
          attempts.push({ id, label: spec.label, ok: false, reason: "empty reply" });
          recordFailure(id, undefined, "empty reply");
          continue;
        }
        attempts.push({ id, label: spec.label, ok: true });
        recordSuccess(id, Date.now() - started);
        return { stream: sse(text), provider: id, label: spec.label, model: config.model, attempts };
      }

      const key =
        id === "ollama"
          ? "ollama"
          : (process.env[spec.env[0]] ?? "");
      const response = await fetch(`${config.resolvedBaseUrl}/chat/completions`, {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${key}` },
        body: JSON.stringify({
          model: config.model,
          messages,
          stream: true,
          temperature: 0.4,
          max_tokens: options.maxTokens ?? 500,
        }),
        signal: controller.signal,
      });

      if (!response.ok || !response.body) {
        attempts.push({ id, label: spec.label, ok: false, status: response.status });
        recordFailure(id, response.status);
        continue;
      }

      attempts.push({ id, label: spec.label, ok: true });
      recordSuccess(id, Date.now() - started);
      return { stream: response.body, provider: id, label: spec.label, model: config.model, attempts };
    } catch (error) {
      attempts.push({
        id,
        label: spec.label,
        ok: false,
        reason: error instanceof Error ? error.name : "network error",
      });
      recordFailure(id, undefined, error instanceof Error ? error.name : "network error");
    } finally {
      clearTimeout(timer);
      options.signal?.removeEventListener("abort", onAbort);
    }
  }

  throw Object.assign(new Error("no_provider"), { attempts });
}

export function providerSnapshot() {
  return PROVIDERS.map((spec) => {
    const config = providerConfig(spec);
    return {
      id: spec.id,
      label: spec.label,
      configured: config.configured,
      missing: config.missing,
      model: config.model,
      local: spec.local,
      notes: spec.notes,
    };
  });
}
