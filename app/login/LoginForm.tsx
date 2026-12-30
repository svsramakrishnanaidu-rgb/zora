"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AuthShell } from "@/frontend/components/AuthShell";
import { Badge, Button, Panel } from "@/frontend/components/ui";

function safeNext(value: string | null): string {
  if (!value || !value.startsWith("/") || value.startsWith("//")) return "/account";
  return value;
}

function nextDestination(): string {
  return safeNext(new URLSearchParams(window.location.search).get("next"));
}

export function LoginForm() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [oauthBusy, setOauthBusy] = useState<string | null>(null);
  const [mfaToken, setMfaToken] = useState<string | null>(null);
  const [mfaCode, setMfaCode] = useState("");

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("error") === "state") {
      setError("The sign-in link expired. Try again.");
    }
  }, []);

  const startOAuth = async (provider: "google" | "github") => {
    setOauthBusy(provider);
    setError(null);
    try {
      // The OAuth client is large. Load it only when a learner chooses a provider.
      const { getSupabaseBrowserClient } = await import("@/frontend/lib/supabase-browser");
      const client = getSupabaseBrowserClient();
      if (!client) {
        setError("Supabase is not configured.");
        setOauthBusy(null);
        return;
      }
      const next = nextDestination();
      const { error: oauthError } = await client.auth.signInWithOAuth({
        provider,
        options: {
          redirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}`,
          ...(provider === "google" ? { queryParams: { prompt: "select_account" } } : {}),
        },
      });
      if (oauthError) {
        setError(oauthError.message);
        setOauthBusy(null);
      }
    } catch {
      setError("The sign-in service did not answer. Try again.");
      setOauthBusy(null);
    }
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = (await response.json()) as { message?: string; mfaRequired?: boolean; mfaToken?: string };
      if (!response.ok) {
        setError(data.message ?? "Could not sign in.");
        return;
      }
      if (data.mfaRequired && data.mfaToken) {
        setMfaToken(data.mfaToken);
        setMfaCode("");
        setError(null);
        return;
      }
      window.dispatchEvent(new Event("zora:account-changed"));
      router.push(nextDestination());
    } catch {
      setError("The network did not answer. Try again.");
    } finally {
      setBusy(false);
    }
  };

  const verifyMfa = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!mfaToken) return;
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/auth/mfa/verify", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ mfaToken, code: mfaCode }),
      });
      const data = (await response.json()) as { message?: string };
      if (!response.ok) {
        setError(data.message ?? "Could not verify the code.");
        return;
      }
      window.dispatchEvent(new Event("zora:account-changed"));
      router.push(nextDestination());
    } catch {
      setError("The network did not answer. Try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell>
      <div className="mx-auto max-w-md">
        <Panel className="p-6">
          <Badge tone="violet">Account</Badge>
          <h1 className="heading-5 mt-3">Sign in to zora</h1>
          <p className="body-6 mt-1 text-muted">Your device progress stays. An account adds sync and a profile.</p>

          {error ? (
            <p role="alert" className="mt-4 rounded-lg border border-[#6a2530] bg-[#2a0d12] p-2.5 text-sm text-[#ffb3b3]">
              {error}
            </p>
          ) : null}

          {mfaToken ? (
            <form onSubmit={verifyMfa} className="mt-4 space-y-3">
              <p className="caption-2 text-muted">Enter the six-digit code from your authenticator app, or one recovery code.</p>
              <div>
                <label htmlFor="mfa-code" className="caption-4 block text-muted">
                  Verification code
                </label>
                <input
                  id="mfa-code"
                  autoComplete="one-time-code"
                  required
                  value={mfaCode}
                  onChange={(event) => setMfaCode(event.target.value)}
                  className="mt-1 w-full rounded-lg border border-line bg-abyss px-3 py-2 text-base text-ink outline-none focus:border-cyan"
                />
              </div>
              <Button type="submit" size="md" disabled={busy} className="w-full">
                {busy ? "Checking…" : "Verify and sign in"}
              </Button>
              <button
                type="button"
                onClick={() => {
                  setMfaToken(null);
                  setMfaCode("");
                  setError(null);
                }}
                className="w-full text-center text-xs text-muted hover:text-ink"
              >
                Use another account
              </button>
            </form>
          ) : (
          <form onSubmit={submit} className="mt-4 space-y-3">
            <div>
              <label htmlFor="email" className="caption-4 block text-muted">
                Email
              </label>
              <input
                id="email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                className="mt-1 w-full rounded-lg border border-line bg-abyss px-3 py-2 text-base text-ink outline-none focus:border-cyan"
              />
            </div>
            <div>
              <label htmlFor="password" className="caption-4 block text-muted">
                Password
              </label>
              <div className="relative mt-1">
                <input
                  id="password"
                  type={show ? "text" : "password"}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  className="w-full rounded-lg border border-line bg-abyss px-3 py-2 pr-16 text-base text-ink outline-none focus:border-cyan"
                />
                <button
                  type="button"
                  onClick={() => setShow((value) => !value)}
                  className="absolute top-1 right-1 rounded px-2 py-1 text-xs text-muted hover:text-ink"
                  aria-label={show ? "Hide password" : "Show password"}
                >
                  {show ? "Hide" : "Show"}
                </button>
              </div>
            </div>
            <Button type="submit" size="md" disabled={busy} className="w-full">
              {busy ? "Signing in…" : "Sign in"}
            </Button>
          </form>
          )}

          {mfaToken ? null : (
          <>
          <div className="mt-4 flex items-center gap-2 text-xs text-dim">
            <span className="h-px flex-1 bg-line-soft" /> or <span className="h-px flex-1 bg-line-soft" />
          </div>

          <div className="mt-3 grid gap-2">
            <button
              type="button"
              onClick={() => startOAuth("google")}
              disabled={oauthBusy !== null}
              className="rounded-lg border border-line bg-panel px-3 py-2 text-center text-sm font-medium text-ink hover:border-[#33507f] disabled:opacity-60"
            >
              {oauthBusy === "google" ? "Redirecting…" : "Continue with Google"}
            </button>
            <button
              type="button"
              onClick={() => startOAuth("github")}
              disabled={oauthBusy !== null}
              className="rounded-lg border border-line bg-panel px-3 py-2 text-center text-sm font-medium text-ink hover:border-[#33507f] disabled:opacity-60"
            >
              {oauthBusy === "github" ? "Redirecting…" : "Continue with GitHub"}
            </button>
          </div>

          </>
          )}

          <p className="caption-5 mt-4 text-dim">
            New here?{" "}
            <Link href="/register" className="text-cyan underline underline-offset-2">
              Create an account
            </Link>
            {" · "}
            <Link href="/reset" className="text-cyan underline underline-offset-2">
              Forgot password
            </Link>
          </p>
        </Panel>
      </div>
    </AuthShell>
  );
}
