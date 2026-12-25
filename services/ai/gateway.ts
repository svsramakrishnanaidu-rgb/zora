import { PROVIDERS, providerConfig, providerOrder } from "@/services/ai/providers";
import { recordFailure, recordSuccess, timeoutFor } from "@/services/ai/health";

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

function frameHasText(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed.startsWith("data:")) return false;
  const payload = trimmed.slice(5).trim();
  if (!payload || payload === "[DONE]") return false;
  try {
    const parsed = JSON.parse(payload) as {
      choices?: { delta?: { content?: unknown }; message?: { content?: unknown } }[];
    };
    const choice = parsed.choices?.[0];
    const text = choice?.delta?.content ?? choice?.message?.content;
    return typeof text === "string" && text.trim().length > 0;
  } catch {
    return false;
  }
}

/**
 * Waits for the first non-empty content frame before committing to a
 * provider. A 200 response with an empty body or an error frame is treated
 * as a failed attempt, so the next provider can answer instead of showing
 * an empty reply. The timeout on the fetch still runs while we wait.
 */
async function peekFirstContent(
  stream: ReadableStream<Uint8Array>,
): Promise<{ ok: true; chunks: Uint8Array[]; reader: ReadableStreamDefaultReader<Uint8Array> } | { ok: false }> {
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  const decoder = new TextDecoder();
  let buffer = "";
  let found = false;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) {
        if (!found && buffer && frameHasText(buffer)) found = true;
        break;
      }
      if (value) {
        chunks.push(value);
        buffer += decoder.decode(value, { stream: true });
        let newline = buffer.indexOf("\n");
        while (newline >= 0) {
          const line = buffer.slice(0, newline);
          buffer = buffer.slice(newline + 1);
          if (frameHasText(line)) {
            found = true;
            break;
          }
          newline = buffer.indexOf("\n");
        }
        if (found) break;
      }
    }
  } catch (error) {
    void reader.cancel().catch(() => {});
    throw error;
  }
  if (!found) {
    void reader.cancel().catch(() => {});
    return { ok: false };
  }
  return { ok: true, chunks, reader };
}

function replayStream(
  initial: Uint8Array[],
  reader: ReadableStreamDefaultReader<Uint8Array>,
  onDone: () => void,
): ReadableStream<Uint8Array> {
  let closed = false;
  const finish = () => {
    if (closed) return;
    closed = true;
    onDone();
  };
  return new ReadableStream<Uint8Array>({
    start(controller) {
      for (const chunk of initial) controller.enqueue(chunk);
    },
    async pull(controller) {
      if (closed) return;
      try {
        const { done, value } = await reader.read();
        if (done) {
          finish();
          controller.close();
        } else if (value) {
          controller.enqueue(value);
        }
      } catch (error) {
        finish();
        controller.error(error);
      }
    },
    async cancel(reason) {
      finish();
      try {
        await reader.cancel(reason);
      } catch {
        /* the provider already closed */
      }
    },
  });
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
    const timer = setTimeout(() => controller.abort(), Math.min(timeoutFor(id), TIMEOUT_MS * 2));
    const onAbort = () => controller.abort();
    options.signal?.addEventListener("abort", onAbort, { once: true });
    let handedOff = false;
    const cleanup = () => {
      clearTimeout(timer);
      options.signal?.removeEventListener("abort", onAbort);
    };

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

      const preview = await peekFirstContent(response.body);
      if (!preview.ok) {
        attempts.push({ id, label: spec.label, ok: false, reason: "empty reply" });
        recordFailure(id, undefined, "empty reply");
        continue;
      }

      clearTimeout(timer);
      handedOff = true;
      attempts.push({ id, label: spec.label, ok: true });
      recordSuccess(id, Date.now() - started);
      return {
        stream: replayStream(preview.chunks, preview.reader, () => options.signal?.removeEventListener("abort", onAbort)),
        provider: id,
        label: spec.label,
        model: config.model,
        attempts,
      };
    } catch (error) {
      attempts.push({
        id,
        label: spec.label,
        ok: false,
        reason: error instanceof Error ? error.name : "network error",
      });
      recordFailure(id, undefined, error instanceof Error ? error.name : "network error");
    } finally {
      if (!handedOff) cleanup();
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
