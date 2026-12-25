import { normalizeProfileConfig, type ProfileConfig } from "@/packages/shared/profile-config";

type SaveOptions = { userId: string | null; guest: boolean; signal?: AbortSignal };
type SaveResult =
  | { ok: true; config: ProfileConfig; userId: string | null; localOnly?: boolean }
  | { ok: false; message: string; timedOut?: boolean };

type ProfileReply = {
  ok?: boolean;
  signedIn?: boolean;
  userId?: string;
  config?: ProfileConfig;
  message?: string;
};

async function requestProfile(init: RequestInit, timeout: number, signal?: AbortSignal) {
  const controller = new AbortController();
  const abort = () => controller.abort();
  const timer = setTimeout(abort, timeout);
  signal?.addEventListener("abort", abort, { once: true });
  try {
    signal?.throwIfAborted();
    const response = await fetch("/api/profile/customization", { ...init, signal: controller.signal });
    // Keep the deadline active while the response body is streaming.
    const data: ProfileReply | null = await response.json().catch(() => null);
    return { response, data };
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", abort);
  }
}

export async function saveProfileAppearance(input: ProfileConfig, options: SaveOptions): Promise<SaveResult> {
  const config = normalizeProfileConfig(input);
  const body = JSON.stringify(config);
  const { userId, guest, signal } = options;
  function matches(data: ProfileReply | null): data is ProfileReply & { userId: string } {
    return data?.signedIn === true && typeof data.userId === "string" && !!data.userId &&
      (!userId || data.userId === userId) && data.config?.version === 1 &&
      JSON.stringify(normalizeProfileConfig(data.config)) === body;
  }

  let timedOut = false;
  try {
    const { response, data } = await requestProfile({
      method: "PUT",
      headers: { "content-type": "application/json" },
      body,
    }, 10_000, signal);
    if (response.status === 401) {
      if (guest && !userId && data?.signedIn === false && config.bannerSource !== "custom" && config.avatarSource !== "custom") {
        try {
          window.localStorage.setItem("zora.appearance", body);
          return { ok: true, config, userId: null, localOnly: true };
        } catch {
          return { ok: false, message: "Device storage is unavailable. Sign in or enable storage and try again." };
        }
      }
      return { ok: false, message: "Sign in again to save your profile." };
    }
    if (!response.ok || data?.ok === false) {
      return { ok: false, message: data?.message ?? "Could not save your profile. Please retry." };
    }
    if (data?.ok && matches(data)) return { ok: true, config, userId: data.userId };
  } catch (error) {
    timedOut = error instanceof Error && error.name === "AbortError";
  }

  // A lost response can hide a successful write. Read once without resending it.
  if (signal?.aborted) return { ok: false, message: "Profile save cancelled." };
  try {
    const { response, data } = await requestProfile({ cache: "no-store" }, 5_000, signal);
    if (response.ok && matches(data)) return { ok: true, config, userId: data.userId };
  } catch {
    // Leave the draft in the editor until the user retries.
  }
  return { ok: false, timedOut, message: "Could not confirm your changes. Check your connection and retry." };
}
