"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AppShell } from "@/frontend/components/AppShell";
import { Badge, Button, Panel } from "@/frontend/components/ui";
import { MfaPanel } from "@/frontend/components/MfaPanel";

type Session = {
  configured: boolean;
  user: { id: string; email: string; name: string; role: string; emailVerified: boolean } | null;
  profile: { xp: number; level: number; rank: string; streakCount: number; displayName: string } | null;
  mfaEnabled?: boolean;
  hasPassword?: boolean;
};

type Device = { id: string; userAgent: string | null; createdAt: string; current: boolean };

export default function AccountPage() {
  const router = useRouter();
  const [session, setSession] = useState<Session | null>(null);
  const [devices, setDevices] = useState<Device[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [password, setPassword] = useState("");
  const [deleteConfirm, setDeleteConfirm] = useState("");
  const [message, setMessage] = useState<string | null>(null);

  const load = useCallback(async () => {
    const response = await fetch("/api/auth/session");
    const data = (await response.json()) as Session;
    setSession(data);
    if (data.user) {
      const devicesResponse = await fetch("/api/auth/devices");
      if (devicesResponse.ok) {
        const list = (await devicesResponse.json()) as { devices: Device[] };
        setDevices(list.devices);
      }
    }
  }, []);

  useEffect(() => {
    void load().catch(() => setError("Could not load your account."));
  }, [load]);

  const logout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    try {
      window.sessionStorage.removeItem("zora:world-hunters:cache:v1");
    } catch {
      /* storage may be disabled */
    }
    window.dispatchEvent(new Event("zora:account-changed"));
    router.push("/login");
  };

  const revokeSessions = async (all: boolean) => {
    setError(null);
    setMessage(null);
    const url = all ? "/api/auth/devices?all=1" : "/api/auth/devices";
    const response = await fetch(url, { method: "DELETE" });
    const data = (await response.json().catch(() => ({}))) as { message?: string; revoked?: number };
    if (!response.ok) {
      setError(data.message ?? "Could not sign out the other devices.");
      return;
    }
    setMessage("Other devices are signed out.");
    void load();
  };

  const removeAccount = async () => {
    setError(null);
    const body = session?.hasPassword ? { password } : { confirm: deleteConfirm };
    const response = await fetch("/api/me", {
      method: "DELETE",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = (await response.json()) as { message?: string };
    if (!response.ok) {
      setError(data.message ?? "Deletion failed.");
      return;
    }
    router.push("/");
  };

  return (
    <AppShell>
      <div className="mx-auto max-w-2xl space-y-4">
        <h1 className="heading-4">Your account</h1>

        {session && !session.configured ? (
          <Panel className="p-5">
            <Badge tone="gold">Not configured</Badge>
            <p className="body-6 mt-2 text-muted">
              Accounts need a Postgres database. Set <code className="font-mono text-cyan">DATABASE_URL</code> on the server, then
              run the migration. Guest progress in this browser keeps working.
            </p>
          </Panel>
        ) : null}

        {error ? (
          <p role="alert" className="rounded-lg border border-[#6a2530] bg-[#2a0d12] p-2.5 text-sm text-[#ffb3b3]">
            {error}
          </p>
        ) : null}
        {message ? (
          <p role="status" className="rounded-lg border border-[#1c5c38] bg-[#082417] p-2.5 text-sm text-[#9fe0bd]">
            {message}
          </p>
        ) : null}

        {session?.user ? (
          <>
            <Panel className="p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="title-1">{session.user.name}</p>
                  <p className="caption-2 text-muted">{session.user.email}</p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge tone={session.user.emailVerified ? "mint" : "gold"}>
                    {session.user.emailVerified ? "Email confirmed" : "Email not confirmed"}
                  </Badge>
                  <Badge tone="violet">{session.user.role}</Badge>
                </div>
              </div>
              {session.profile ? (
                <p className="caption-2 mt-3 text-muted">
                  Level {session.profile.level} · Rank {session.profile.rank} · {session.profile.xp} XP ·{" "}
                  {session.profile.streakCount} day streak
                </p>
              ) : null}
              <div className="mt-4 flex flex-wrap gap-2">
                <Link href="/dashboard">
                  <Button size="sm">Dashboard</Button>
                </Link>
                <a href="/api/me/export">
                  <Button size="sm" variant="secondary">
                    Export my data
                  </Button>
                </a>
                <Button size="sm" variant="secondary" onClick={() => void logout()}>
                  Sign out
                </Button>
              </div>
            </Panel>

            <MfaPanel hasPassword={Boolean(session.hasPassword)} onChanged={() => void load()} />

            <Panel className="p-5">
              <p className="title-1">Devices and sessions</p>
              <div className="mt-2 flex flex-wrap gap-2">
                <Button size="sm" variant="secondary" onClick={() => void revokeSessions(true)}>
                  Sign out other devices
                </Button>
              </div>
              <ul className="mt-2 divide-y divide-line-soft">
                {devices.map((device) => (
                  <li key={device.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                    <div className="min-w-0">
                      <p className="body-6 truncate text-ink">{device.userAgent ?? "Unknown device"}</p>
                      <p className="caption-5 text-dim">
                        Since {new Date(device.createdAt).toLocaleDateString()}
                        {device.current ? " · this device" : ""}
                      </p>
                    </div>
                    {device.current ? null : (
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={async () => {
                          await fetch(`/api/auth/devices?id=${device.id}`, { method: "DELETE" });
                          setDevices((list) => list.filter((item) => item.id !== device.id));
                        }}
                      >
                        Revoke
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            </Panel>

            <Panel className="border-[#6a2530] bg-[#1a0a0e] p-5">
              <p className="title-1 text-[#ffb3b3]">Delete account</p>
              <p className="caption-2 mt-1 text-[#e09494]">
                This removes your account, submissions, drafts and conversations. It cannot be undone.
              </p>
              {confirmDelete ? (
                <div className="mt-3 space-y-2">
                  {session.hasPassword ? (
                    <>
                      <label htmlFor="confirm-password" className="caption-4 block text-[#e09494]">
                        Enter your password to confirm
                      </label>
                      <input
                        id="confirm-password"
                        type="password"
                        autoComplete="current-password"
                        value={password}
                        onChange={(event) => setPassword(event.target.value)}
                        className="w-full rounded-lg border border-[#6a2530] bg-[#2a0d12] px-3 py-2 text-base text-ink outline-none focus:border-[#ffb3b3]"
                      />
                    </>
                  ) : (
                    <>
                      <label htmlFor="confirm-delete" className="caption-4 block text-[#e09494]">
                        Type DELETE to confirm
                      </label>
                      <input
                        id="confirm-delete"
                        autoComplete="off"
                        value={deleteConfirm}
                        onChange={(event) => setDeleteConfirm(event.target.value)}
                        className="w-full rounded-lg border border-[#6a2530] bg-[#2a0d12] px-3 py-2 text-base text-ink outline-none focus:border-[#ffb3b3]"
                      />
                    </>
                  )}
                  <div className="flex gap-2">
                    <Button size="sm" variant="danger" onClick={() => void removeAccount()}>
                      Delete for good
                    </Button>
                    <Button size="sm" variant="secondary" onClick={() => setConfirmDelete(false)}>
                      Cancel
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="mt-3">
                  <Button size="sm" variant="secondary" onClick={() => setConfirmDelete(true)}>
                    Delete account
                  </Button>
                </div>
              )}
            </Panel>
          </>
        ) : null}

        {session && session.configured && !session.user ? (
          <Panel className="p-5">
            <p className="title-1">You are not signed in</p>
            <div className="mt-3 flex gap-2">
              <Link href="/login">
                <Button size="sm">Sign in</Button>
              </Link>
              <Link href="/register">
                <Button size="sm" variant="secondary">
                  Create account
                </Button>
              </Link>
            </div>
          </Panel>
        ) : null}
      </div>
    </AppShell>
  );
}
