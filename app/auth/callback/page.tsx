"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { getSupabaseBrowserClient } from "@/frontend/lib/supabase-browser";

type ExchangeResult = { ok: true } | { ok: false; message: string };

const inFlightExchanges = new Map<string, Promise<ExchangeResult>>();

function safeNext(value: string | null): string {
  if (!value || !value.startsWith("/") || value.startsWith("//")) return "/account";
  return value;
}

function Callback() {
  const router = useRouter();
  const params = useSearchParams();
  const [error, setError] = useState<string | null>(null);
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;

    const next = safeNext(params.get("next"));
    const code = params.get("code");
    const oauthError = params.get("error_description") || params.get("error");
    const client = getSupabaseBrowserClient();

    if (oauthError) {
      setError(oauthError);
      return;
    }
    if (!client) {
      setError("Supabase is not configured.");
      return;
    }
    if (!code) {
      setError("The sign-in link is missing its code.");
      return;
    }

    let active = true;

    // Reuse one exchange per authorization code, and give every caller its own
    // navigation or error update. This prevents a duplicate code exchange from
    // hanging on "Completing sign-in...".
    const existing = inFlightExchanges.get(code);
    const exchange = existing ?? runExchange(client, code);
    if (!existing) inFlightExchanges.set(code, exchange);
    void exchange.then((result) => {
      if (!active) return;
      if (result.ok) {
        window.dispatchEvent(new Event("zora:account-changed"));
        router.replace(next);
      } else setError(result.message);
    });

    return () => {
      active = false;
    };
  }, [params, router]);

  if (error) {
    return (
      <main className="mx-auto max-w-md p-6">
        <h1 className="text-xl font-semibold">Sign-in failed</h1>
        <p className="mt-2 text-sm text-red-400">{error}</p>
        <a href="/login" className="mt-4 inline-block text-cyan underline">Back to login</a>
      </main>
    );
  }
  return <main className="mx-auto max-w-md p-6">Completing sign-in…</main>;
}

async function runExchange(
  client: NonNullable<ReturnType<typeof getSupabaseBrowserClient>>,
  code: string,
): Promise<ExchangeResult> {
  try {
    const { data: existingSession } = await client.auth.getSession();
    if (existingSession.session) {
      return await syncSession(existingSession.session.access_token);
    }
    const { data, error: exchangeError } = await client.auth.exchangeCodeForSession(code);
    if (exchangeError || !data.session) {
      return { ok: false, message: exchangeError?.message || "Could not complete sign-in." };
    }
    return await syncSession(data.session.access_token);
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : "Could not complete sign-in." };
  }
}

async function syncSession(accessToken: string): Promise<ExchangeResult> {
  try {
    const response = await fetch("/api/auth/supabase", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ accessToken }),
    });
    if (!response.ok) {
      const body = (await response.json().catch(() => ({}))) as { message?: string };
      return { ok: false, message: body.message || "Could not create your session." };
    }
    return { ok: true };
  } catch {
    return { ok: false, message: "Network error while creating your session. Check your connection and try again." };
  }
}

export default function AuthCallbackPage() {
  return (
    <Suspense fallback={<main className="mx-auto max-w-md p-6">Completing sign-in…</main>}>
      <Callback />
    </Suspense>
  );
}
