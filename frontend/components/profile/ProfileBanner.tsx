"use client";

import { useProgress } from "@/frontend/components/ProgressProvider";
import { resolveBannerSrc } from "@/packages/shared/profile-config";
import { ZORA_ASSETS } from "@/packages/shared/assets";

// Default Hunter banner: the cinematic crimson-moon key art from the Neon kit.
// Custom user banners still come from resolveBannerSrc and are never replaced.
export const DEFAULT_HUNTER_BANNER = "/assets/zora/backgrounds/dashboard-hero.webp";

export function ProfileBanner({ className, preview }: { className?: string; preview?: boolean }) {
  const { appearance, appearanceUserId } = useProgress();
  const isHunter = appearance.bannerSource === "hunter";
  const src = isHunter ? DEFAULT_HUNTER_BANNER : resolveBannerSrc(appearance, appearanceUserId);
  const srcSet = isHunter ? "/assets/zora/backgrounds/dashboard-hero-960.webp 960w, /assets/zora/backgrounds/dashboard-hero.webp 1440w" : undefined;
  const isCustom = appearance.bannerSource === "custom" && appearanceUserId;
  const crop = appearance.bannerCrop;
  const overlay = appearance.bannerOverlay;
  return (
    <div className={`pointer-events-none absolute inset-0 overflow-hidden ${className ?? ""}`} aria-hidden="true">
      <picture>
        {isHunter ? <source media="(max-width: 640px)" srcSet="/assets/zora/backgrounds/dashboard-hero-small.webp" /> : null}
        <img
          src={src}
          srcSet={srcSet}
          sizes={isHunter ? "(min-width: 641px) calc(100vw - 320px), 100vw" : undefined}
          width={isHunter ? 1440 : ZORA_ASSETS.hunterBanner.width}
          height={isHunter ? 480 : ZORA_ASSETS.hunterBanner.height}
          alt={preview ? "Banner preview" : "Hunter profile banner"}
          className="h-full w-full object-cover"
          style={
            isCustom
              ? { objectPosition: "50% 50%" }
              : {
                  objectPosition: `${crop.x}% ${crop.y}%`,
                  transform: crop.zoom !== 1 ? `scale(${crop.zoom})` : undefined,
                }
          }
          loading="eager"
          fetchPriority="high"
          decoding="async"
        />
      </picture>
      <div
        className="absolute inset-0"
        style={{
          background: `linear-gradient(90deg, rgba(16,8,16,${Math.min(0.98, overlay + 0.12)}) 0%, rgba(16,8,16,${overlay}) 38%, rgba(16,8,16,${Math.max(0, overlay - 0.42)}) 72%, rgba(16,8,16,0.12) 100%)`,
        }}
      />
      <div
        className="absolute inset-0"
        style={{
          background: "linear-gradient(0deg, rgba(16,8,16,0.8) 0%, rgba(16,8,16,0.08) 38%, transparent 70%)",
        }}
      />
    </div>
  );
}
