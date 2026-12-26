"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { getSupabaseBrowserClient } from "@/frontend/lib/supabase-browser";

type ExchangeResult = { ok: true } | { ok: false; message: string; mfaToken?: string };

const inFlightExchanges = new Map<string, Promise<ExchangeResult>>();

function safeNext(value: string | null): string {
  if (!value || !value.startsWith("/") || value.startsWith("//")) return "/account";
  return value;
}

function Callback() {
  const router = useRouter();
  const params = useSearchParams();
  const [error, setError] = useState<string | null>(null);
  const [mfaToken, setMfaToken] = useState<string | null>(null);
  const [mfaCode, setMfaCode] = useState("");
  const [mfaBusy, setMfaBusy] = useState(false);
  const [nextPath, setNextPath] = useState("/account");
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;

    const next = safeNext(params.get("next"));
    setNextPath(next);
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
      } else if (result.mfaToken) {
        setMfaToken(result.mfaToken);
      } else setError(result.message);
    });

    return () => {
      active = false;
    };
  }, [params, router]);

  const verifyMfa = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!mfaToken) return;
    setMfaBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/auth/mfa/verify", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ mfaToken, code: mfaCode }),
      });
      const body = (await response.json().catch(() => ({}))) as { message?: string };
      if (!response.ok) {
        setError(body.message ?? "Could not verify the code.");
        return;
      }
      window.dispatchEvent(new Event("zora:account-changed"));
      router.replace(nextPath);
    } catch {
      setError("Network error while checking the code. Try again.");
    } finally {
      setMfaBusy(false);
    }
  };

  if (mfaToken) {
    return (
      <main className="mx-auto max-w-md p-6">
        <h1 className="text-xl font-semibold">Two-step verification</h1>
        {error ? <p className="mt-2 text-sm text-red-400">{error}</p> : null}
        <form onSubmit={verifyMfa} className="mt-4 space-y-3">
          <label htmlFor="callback-mfa-code" className="text-sm text-muted">
            Enter the code from your authenticator app
          </label>
          <input
            id="callback-mfa-code"
            autoComplete="one-time-code"
            required
            value={mfaCode}
            onChange={(event) => setMfaCode(event.target.value)}
            className="w-full rounded border border-neutral-700 bg-neutral-900 px-3 py-2 text-base"
          />
          <button type="submit" disabled={mfaBusy} className="rounded bg-cyan-500 px-3 py-2 text-sm font-medium text-black">
            {mfaBusy ? "Checking…" : "Verify"}
          </button>
        </form>
      </main>
    );
  }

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
    const body = (await response.json().catch(() => ({}))) as { message?: string; mfaRequired?: boolean; mfaToken?: string };
    if (!response.ok) {
      return { ok: false, message: body.message || "Could not create your session." };
    }
    if (body.mfaRequired && body.mfaToken) {
      return { ok: false, message: body.message || "Enter your verification code.", mfaToken: body.mfaToken };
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
