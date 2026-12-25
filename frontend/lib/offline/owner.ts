"use client";

const DEVICE_KEY = "zora.offline.owner.v1";

/**
 * Offline records must not mix between accounts on one device. The account id
 * comes from the session when the network can answer, otherwise a stable
 * device id is used and the records stay local.
 */
export async function offlineOwner(): Promise<string> {
  try {
    if (!document.cookie.split(";").some((c) => c.trim().startsWith("zora_session="))) {
      throw new Error("no session");
    }
    const response = await fetch("/api/me", { cache: "no-store" });
    if (response.ok) {
      const data = (await response.json()) as { user?: { id?: string } };
      if (data.user?.id) return `user:${data.user.id}`;
    }
  } catch {
    /* offline: use the device id */
  }
  try {
    const existing = window.localStorage.getItem(DEVICE_KEY);
    if (existing) return existing;
    const created = `device:${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
    window.localStorage.setItem(DEVICE_KEY, created);
    return created;
  } catch {
    return "device:unknown";
  }
}
