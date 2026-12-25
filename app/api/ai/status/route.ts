import { NextResponse } from "next/server";
import { providerSnapshot } from "@/services/ai/gateway";
import { zeoStatus } from "@/services/ai/zeo";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type OllamaStatus = { reachable: boolean; models: string[]; note: string };

async function probeOllama(): Promise<OllamaStatus> {
  const base = process.env.OLLAMA_BASE_URL;
  if (!base) {
    return {
      reachable: false,
      models: [],
      note: "Set OLLAMA_BASE_URL on the server to use a local model. A browser cannot reach Ollama on your own computer through this site.",
    };
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 2500);
  try {
    const response = await fetch(`${base.replace(/\/$/, "")}/api/tags`, { signal: controller.signal });
    if (!response.ok) return { reachable: false, models: [], note: `Ollama answered ${response.status}.` };
    const data = (await response.json()) as { models?: { name: string }[] };
    const models = (data.models ?? []).map((item) => item.name).filter(Boolean);
    return {
      reachable: true,
      models,
      note: models.length > 0 ? `${models.length} local model(s) found.` : "Ollama is running with no models yet.",
    };
  } catch {
    return { reachable: false, models: [], note: "Ollama did not answer. Check that it runs and allows this origin." };
  } finally {
    clearTimeout(timer);
  }
}

export async function GET() {
  const providers = providerSnapshot();
  const ollama = await probeOllama();
  const zeo = zeoStatus();
  return NextResponse.json(
    {
      name: "Professor Zora",
      anyConfigured: providers.some((item) => item.configured),
      providers,
      ollama,
      zeo,
      extras: [
        { id: "tavily", label: "Tavily web search", configured: Boolean(process.env.TAVILY_API_KEY) },
        { id: "elevenlabs", label: "ElevenLabs voice", configured: Boolean(process.env.ELEVENLABS_API_KEY) },
      ],
    },
    { headers: { "cache-control": "no-store" } },
  );
}
