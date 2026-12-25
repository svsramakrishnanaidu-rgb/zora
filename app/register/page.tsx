"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AuthShell } from "@/frontend/components/AuthShell";
import { Badge, Button, Panel } from "@/frontend/components/ui";

export default function RegisterPage() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [sendWait, setSendWait] = useState<string | null>(null);
  const [emailState, setEmailState] = useState<{ kind: "sent" | "failed"; text: string } | null>(null);

  const strength = password.length === 0 ? 0 : password.length < 10 ? 1 : /[a-zA-Z]/.test(password) && /[0-9]/.test(password) ? 3 : 2;

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name, email, password }),
      });
      const data = (await response.json()) as { message?: string; verifyUrl?: string; emailStatus?: string; emailNotice?: string };
      if (!response.ok) {
        setError(data.message ?? "Could not create the account.");
        return;
      }
      window.dispatchEvent(new Event("zora:account-changed"));
      if (data.verifyUrl) setSendWait(data.verifyUrl);
      else if (data.emailStatus === "sent" || data.emailStatus === "failed") {
        setEmailState({
          kind: data.emailStatus,
          text: data.emailNotice ?? (data.emailStatus === "sent" ? "Check your email to confirm your address." : "The confirmation email could not be sent."),
        });
      } else router.push("/account");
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
          <Badge tone="mint">New hunter</Badge>
          <h1 className="heading-5 mt-3">Create your account</h1>
          <p className="body-6 mt-1 text-muted">Same progress rules. Your code and wins stay yours.</p>

          {error ? (
            <p role="alert" className="mt-4 rounded-lg border border-[#6a2530] bg-[#2a0d12] p-2.5 text-sm text-[#ffb3b3]">
              {error}
            </p>
          ) : null}

          <form onSubmit={submit} className="mt-4 space-y-3">
            <div>
              <label htmlFor="name" className="caption-4 block text-muted">
                Display name
              </label>
              <input
                id="name"
                required
                minLength={2}
                maxLength={40}
                value={name}
                onChange={(event) => setName(event.target.value)}
                className="mt-1 w-full rounded-lg border border-line bg-abyss px-3 py-2 text-base text-ink outline-none focus:border-cyan"
              />
            </div>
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
                  autoComplete="new-password"
                  required
                  minLength={10}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  aria-describedby="password-help"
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
              <div className="mt-1.5 flex items-center gap-2" id="password-help">
                <span className="h-1 flex-1 rounded bg-line-soft">
                  <span
                    className={`block h-1 rounded ${strength >= 3 ? "bg-mint" : strength === 2 ? "bg-gold" : "bg-[#e09494]"}`}
                    style={{ width: `${(strength / 3) * 100}%` }}
                  />
                </span>
                <span className="caption-5 text-dim">
                  {password.length === 0 ? "10+ characters, letter and number" : strength >= 3 ? "Strong enough" : "Add more characters"}
                </span>
              </div>
            </div>
            <Button type="submit" size="md" disabled={busy} className="w-full">
              {busy ? "Creating…" : "Create account"}
            </Button>
          </form>

          {sendWait ? (
            <div className="mt-4 rounded-lg border border-[#6b5620] bg-[#2a2208] p-3">
              <p className="caption-2 text-[#e8c98a]">Account created. Email delivery is not connected yet.</p>
              <a href={sendWait} className="caption-2 mt-1 block break-all text-cyan underline underline-offset-2">
                Confirm this email now (dev link)
              </a>
            </div>
          ) : null}
          {emailState ? (
            <div
              role="status"
              className={`mt-4 rounded-lg border p-3 ${emailState.kind === "sent" ? "border-[#1c5c38] bg-[#082417]" : "border-[#6b5620] bg-[#2a2208]"}`}
            >
              <p className={`caption-2 ${emailState.kind === "sent" ? "text-[#9fe0bd]" : "text-[#e8c98a]"}`}>{emailState.text}</p>
              <Link href="/account" className="caption-2 mt-1 block text-cyan underline underline-offset-2">
                Continue to your account
              </Link>
            </div>
          ) : null}

          <p className="caption-5 mt-4 text-dim">
            Already have an account?{" "}
            <Link href="/login" className="text-cyan underline underline-offset-2">
              Sign in
            </Link>
          </p>
        </Panel>
      </div>
    </AuthShell>
  );
}
