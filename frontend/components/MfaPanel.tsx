"use client";

import { useCallback, useEffect, useState } from "react";
import { Badge, Button, Panel } from "@/frontend/components/ui";

type MfaStatus = { enabled: boolean; setupPending: boolean; recoveryCodesRemaining: number };

export function MfaPanel({ hasPassword, onChanged }: { hasPassword: boolean; onChanged?: () => void }) {
  const [status, setStatus] = useState<MfaStatus | null>(null);
  const [secret, setSecret] = useState<string | null>(null);
  const [uri, setUri] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [mode, setMode] = useState<"idle" | "setup" | "disable">("idle");

  const load = useCallback(async () => {
    const response = await fetch("/api/auth/mfa");
    if (response.ok) setStatus((await response.json()) as MfaStatus);
  }, []);

  useEffect(() => {
    void load().catch(() => undefined);
  }, [load]);

  const post = async (body: Record<string, unknown>) => {
    setError(null);
    setBusy(true);
    try {
      const response = await fetch("/api/auth/mfa", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = (await response.json().catch(() => ({}))) as {
        message?: string;
        secret?: string;
        otpauthUri?: string;
        recoveryCodes?: string[];
      };
      if (!response.ok) {
        setError(data.message ?? "Could not update two-step verification.");
        return null;
      }
      return data;
    } catch {
      setError("The network did not answer. Try again.");
      return null;
    } finally {
      setBusy(false);
    }
  };

  const startSetup = async () => {
    const data = await post({ action: "setup" });
    if (!data) return;
    setMode("setup");
    setSecret(data.secret ?? null);
    setUri(data.otpauthUri ?? null);
    setCode("");
    setPassword("");
    setRecoveryCodes(null);
  };

  const enable = async () => {
    const data = await post({ action: "enable", code, password: password || undefined });
    if (!data) return;
    setRecoveryCodes(data.recoveryCodes ?? []);
    setMode("idle");
    setSecret(null);
    setUri(null);
    setCode("");
    setPassword("");
    await load();
    onChanged?.();
  };

  const disable = async () => {
    const data = await post({ action: "disable", code, password: password || undefined });
    if (!data) return;
    setMode("idle");
    setCode("");
    setPassword("");
    await load();
    onChanged?.();
  };

  const enabled = Boolean(status?.enabled);

  return (
    <Panel className="p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="title-1">Two-step verification</p>
        <Badge tone={enabled ? "mint" : "gold"}>{enabled ? "On" : "Off"}</Badge>
      </div>
      <p className="caption-2 mt-1 text-muted">
        Add a code from an authenticator app after your password. Recovery codes help you get back in if you lose the app.
      </p>

      {error ? (
        <p role="alert" className="mt-3 rounded-lg border border-[#6a2530] bg-[#2a0d12] p-2.5 text-sm text-[#ffb3b3]">
          {error}
        </p>
      ) : null}

      {recoveryCodes ? (
        <div className="mt-3 rounded-lg border border-[#1c5c38] bg-[#082417] p-3">
          <p className="body-6 text-[#9fe0bd]">Save these recovery codes now. They are shown only once.</p>
          <ul className="mt-2 grid grid-cols-2 gap-1 font-mono text-sm text-ink">
            {recoveryCodes.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>
      ) : null}

      {mode === "setup" ? (
        <div className="mt-3 space-y-2">
          <p className="caption-2 text-muted">Add this key to your authenticator app:</p>
          <p className="rounded-lg border border-line bg-abyss px-3 py-2 font-mono text-sm break-all text-cyan">{secret}</p>
          {uri ? (
            <p className="caption-5 text-dim break-all">
              Or open: <span className="font-mono text-muted">{uri}</span>
            </p>
          ) : null}
          <label htmlFor="mfa-enable-code" className="caption-4 block text-muted">
            Six-digit code from the app
          </label>
          <input
            id="mfa-enable-code"
            inputMode="numeric"
            autoComplete="one-time-code"
            value={code}
            onChange={(event) => setCode(event.target.value)}
            className="w-full rounded-lg border border-line bg-abyss px-3 py-2 text-base text-ink outline-none focus:border-cyan"
          />
          {hasPassword ? (
            <>
              <label htmlFor="mfa-enable-password" className="caption-4 block text-muted">
                Your password
              </label>
              <input
                id="mfa-enable-password"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                className="w-full rounded-lg border border-line bg-abyss px-3 py-2 text-base text-ink outline-none focus:border-cyan"
              />
            </>
          ) : null}
          <div className="flex gap-2">
            <Button size="sm" disabled={busy || !code.trim()} onClick={() => void enable()}>
              Turn on
            </Button>
            <Button size="sm" variant="secondary" onClick={() => setMode("idle")}>
              Cancel
            </Button>
          </div>
        </div>
      ) : null}

      {mode === "disable" ? (
        <div className="mt-3 space-y-2">
          <label htmlFor="mfa-disable-code" className="caption-4 block text-muted">
            Current authenticator or recovery code
          </label>
          <input
            id="mfa-disable-code"
            autoComplete="one-time-code"
            value={code}
            onChange={(event) => setCode(event.target.value)}
            className="w-full rounded-lg border border-line bg-abyss px-3 py-2 text-base text-ink outline-none focus:border-cyan"
          />
          {hasPassword ? (
            <>
              <label htmlFor="mfa-disable-password" className="caption-4 block text-muted">
                Your password
              </label>
              <input
                id="mfa-disable-password"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                className="w-full rounded-lg border border-line bg-abyss px-3 py-2 text-base text-ink outline-none focus:border-cyan"
              />
            </>
          ) : null}
          <div className="flex gap-2">
            <Button size="sm" variant="danger" disabled={busy || !code.trim()} onClick={() => void disable()}>
              Turn off
            </Button>
            <Button size="sm" variant="secondary" onClick={() => setMode("idle")}>
              Cancel
            </Button>
          </div>
        </div>
      ) : null}

      {mode === "idle" ? (
        <div className="mt-3">
          {enabled ? (
            <Button size="sm" variant="secondary" onClick={() => setMode("disable")}>
              Turn off two-step verification
            </Button>
          ) : (
            <Button size="sm" disabled={busy} onClick={() => void startSetup()}>
              Set up two-step verification
            </Button>
          )}
        </div>
      ) : null}
    </Panel>
  );
}
