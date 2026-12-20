"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { getSupabaseBrowserClient } from "@/lib/supabase/browser";

const inFlightExchanges = new Map<string, Promise<void>>();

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

    const runExchange = async () => {
      // Reuse an in-flight exchange for the same code. This prevents
      // React Strict Mode from exchanging one authorization code twice.
      const existing = inFlightExchanges.get(code);
      if (existing) {
        await existing;
        return;
      }

      const exchangePromise = (async () => {
        const { data: existingSession } = await client.auth.getSession();
        if (existingSession.session) {
          await syncSession(existingSession.session.access_token, next, (message) => {
            if (active) setError(message);
          }, () => {
            if (active) router.replace(next);
          });
          return;
        }

        const { data, error: exchangeError } = await client.auth.exchangeCodeForSession(code);
        if (exchangeError || !data.session) {
          throw new Error(exchangeError?.message || "Could not complete sign-in.");
        }
        await syncSession(data.session.access_token, next, (message) => {
          if (active) setError(message);
        }, () => {
          if (active) router.replace(next);
        });
      })();

      inFlightExchanges.set(code, exchangePromise);
      try {
        await exchangePromise;
      } finally {
        // Keep the promise cached until navigation/unmount to avoid duplicates.
      }
    };

    runExchange().catch((exchangeError) => {
      if (active) setError(exchangeError instanceof Error ? exchangeError.message : "Could not complete sign-in.");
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

async function syncSession(
  accessToken: string,
  next: string,
  onError: (message: string) => void,
  onSuccess: () => void,
) {
  try {
    const response = await fetch("/api/auth/supabase", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ accessToken }),
    });
    if (!response.ok) {
      const body = (await response.json().catch(() => ({}))) as { message?: string };
      onError(body.message || "Could not create your session.");
      return;
    }
    onSuccess();
  } catch {
    onError("Network error while creating your session. Check your connection and try again.");
  }
}

export default function AuthCallbackPage() {
  return (
    <Suspense fallback={<main className="mx-auto max-w-md p-6">Completing sign-in…</main>}>
      <Callback />
    </Suspense>
  );
}
