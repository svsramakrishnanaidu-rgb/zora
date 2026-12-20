"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { Badge, Button, Panel } from "@/components/ui";

export default function ResetPage() {
  return (
    <Suspense fallback={null}>
      <ResetForm />
    </Suspense>
  );
}

function ResetForm() {
  const params = useSearchParams();
  const token = params.get("token") ?? "";
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [devLink, setDevLink] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const send = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const response = await fetch("/api/auth/password", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(token ? { mode: "reset", token, password } : { mode: "forgot", email }),
      });
      const data = (await response.json()) as { message?: string; resetUrl?: string };
      if (!response.ok) {
        setError(data.message ?? "The request failed.");
        return;
      }
      setMessage(data.message ?? "Done.");
      if (data.resetUrl) setDevLink(data.resetUrl);
    } catch {
      setError("The network did not answer. Try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <AppShell>
      <div className="mx-auto max-w-md">
        <Panel className="p-6">
          <Badge tone={token ? "mint" : "gold"}>{token ? "New password" : "Password help"}</Badge>
          <h1 className="heading-5 mt-3">{token ? "Choose a new password" : "Reset your password"}</h1>
          <p className="body-6 mt-1 text-muted">
            {token ? "This link works once and expires in 30 minutes." : "We create a reset link for the address on your account."}
          </p>

          {error ? (
            <p role="alert" className="mt-4 rounded-lg border border-[#6a2530] bg-[#2a0d12] p-2.5 text-sm text-[#ffb3b3]">
              {error}
            </p>
          ) : null}
          {message ? (
            <p role="status" className="mt-4 rounded-lg border border-[#1c5c38] bg-[#082417] p-2.5 text-sm text-[#9fe0bd]">
              {message}
            </p>
          ) : null}
          {devLink ? (
            <a href={devLink} className="caption-2 mt-2 block break-all text-cyan underline underline-offset-2">
              Open the reset link (dev only)
            </a>
          ) : null}

          <form onSubmit={send} className="mt-4 space-y-3">
            {token ? (
              <div>
                <label htmlFor="new-password" className="caption-4 block text-muted">
                  New password
                </label>
                <input
                  id="new-password"
                  type="password"
                  autoComplete="new-password"
                  minLength={10}
                  required
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  className="mt-1 w-full rounded-lg border border-line bg-abyss px-3 py-2 text-base text-ink outline-none focus:border-cyan"
                />
              </div>
            ) : (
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
            )}
            <Button type="submit" size="md" disabled={busy} className="w-full">
              {busy ? "Working…" : token ? "Save new password" : "Create reset link"}
            </Button>
          </form>

          <p className="caption-5 mt-4 text-dim">
            <Link href="/login" className="text-cyan underline underline-offset-2">
              Back to sign in
            </Link>
          </p>
        </Panel>
      </div>
    </AppShell>
  );
}
