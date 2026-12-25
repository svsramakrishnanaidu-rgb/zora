import { ZORA_ASSETS } from "@/packages/shared/assets";

export type CropSettings = { x: number; y: number; zoom: number };

export type ProfileConfig = {
  version: 1;
  avatarSource: "default" | "mascot" | "custom";
  avatarCrop: CropSettings;
  bannerSource: "hunter" | "twilight" | "custom";
  bannerCrop: CropSettings;
  bannerOverlay: number;
  avatarVersion?: string;
  bannerVersion?: string;
};

export const DEFAULT_PROFILE_CONFIG: ProfileConfig = {
  version: 1,
  avatarSource: "default",
  avatarCrop: { x: 50, y: 50, zoom: 1 },
  bannerSource: "hunter",
  bannerCrop: { x: 50, y: 50, zoom: 1 },
  bannerOverlay: 0.72,
};

const clamp = (value: unknown, min: number, max: number, fallback: number) => {
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
};

function crop(raw: unknown, fallback: CropSettings): CropSettings {
  const value = (raw ?? {}) as Partial<CropSettings>;
  return {
    x: clamp(value.x, 0, 100, fallback.x),
    y: clamp(value.y, 0, 100, fallback.y),
    zoom: clamp(value.zoom, 1, 3, fallback.zoom),
  };
}

export function normalizeProfileConfig(raw: unknown): ProfileConfig {
  const value = (raw ?? {}) as Partial<ProfileConfig>;
  const avatarSource = value.avatarSource === "mascot" || value.avatarSource === "custom" ? value.avatarSource : "default";
  const bannerSource = value.bannerSource === "twilight" || value.bannerSource === "custom" ? value.bannerSource : "hunter";
  return {
    version: 1,
    avatarSource,
    avatarCrop: crop(value.avatarCrop, DEFAULT_PROFILE_CONFIG.avatarCrop),
    bannerSource,
    bannerCrop: crop(value.bannerCrop, DEFAULT_PROFILE_CONFIG.bannerCrop),
    bannerOverlay: clamp(value.bannerOverlay, 0, 0.95, DEFAULT_PROFILE_CONFIG.bannerOverlay),
    avatarVersion: typeof value.avatarVersion === "string" ? value.avatarVersion.slice(0, 40) : undefined,
    bannerVersion: typeof value.bannerVersion === "string" ? value.bannerVersion.slice(0, 40) : undefined,
  };
}

export function resolveAvatarSrc(config: ProfileConfig, userId: string | null): string {
  if (config.avatarSource === "custom" && userId) return `/api/profile/media/${userId}/avatar?v=${config.avatarVersion ?? "1"}`;
  if (config.avatarSource === "mascot") return ZORA_ASSETS.professorZora.webp;
  return ZORA_ASSETS.hunterAvatarSmall.webp;
}

export function resolveBannerSrc(config: ProfileConfig, userId: string | null): string {
  if (config.bannerSource === "custom" && userId) return `/api/profile/media/${userId}/banner?v=${config.bannerVersion ?? "1"}`;
  if (config.bannerSource === "twilight") return ZORA_ASSETS.twilightBanner.webp;
  return ZORA_ASSETS.hunterBanner.webp;
}

export const ACCEPTED_IMAGE_TYPES = ["image/png", "image/jpeg", "image/webp"];
export const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
export const MAX_DECODED_PIXELS = 24_000_000;
