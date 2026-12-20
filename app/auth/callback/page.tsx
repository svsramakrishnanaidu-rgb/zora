"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { getSupabaseBrowserClient } from "@/lib/supabase/browser";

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
    (async () => {
      const { data, error: exchangeError } = await client.auth.exchangeCodeForSession(code);
      if (!active) return;
      if (exchangeError || !data.session) {
        setError(exchangeError?.message || "Could not complete sign-in.");
        return;
      }
      const response = await fetch("/api/auth/supabase", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ accessToken: data.session.access_token }),
      });
      if (!active) return;
      if (!response.ok) {
        const body = (await response.json().catch(() => ({}))) as { message?: string };
        setError(body.message || "Could not create your session.");
        return;
      }
      router.replace(next);
    })();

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

export default function AuthCallbackPage() {
  return (
    <Suspense fallback={<main className="mx-auto max-w-md p-6">Completing sign-in…</main>}>
      <Callback />
    </Suspense>
  );
}
