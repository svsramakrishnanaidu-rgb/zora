"use client";

import { useProgress } from "@/frontend/components/ProgressProvider";
import { resolveBannerSrc } from "@/packages/shared/profile-config";
import { ZORA_ASSETS } from "@/packages/shared/assets";

const HUNTER_BANNER_SRCSET = "/assets/zora/Banners/hunter-banner-768.webp 768w, /assets/zora/Banners/hunter-banner-1440.webp 1440w, /assets/zora/Banners/hunter-banner.webp 2172w";
const HUNTER_BANNER_AVIF_SRCSET = "/assets/zora/Banners/hunter-banner-768.avif 768w, /assets/zora/Banners/hunter-banner-1440.avif 1440w";

export function ProfileBanner({ className, preview }: { className?: string; preview?: boolean }) {
  const { appearance, appearanceUserId } = useProgress();
  const isHunter = appearance.bannerSource === "hunter";
  const src = isHunter ? "/assets/zora/Banners/hunter-banner-768.webp" : resolveBannerSrc(appearance, appearanceUserId);
  const srcSet = isHunter ? HUNTER_BANNER_SRCSET : undefined;
  const isCustom = appearance.bannerSource === "custom" && appearanceUserId;
  const crop = appearance.bannerCrop;
  const overlay = appearance.bannerOverlay;
  return (
    <div className={`pointer-events-none absolute inset-0 overflow-hidden ${className ?? ""}`} aria-hidden="true">
      <picture>
        {isHunter ? (
          <source type="image/avif" srcSet={HUNTER_BANNER_AVIF_SRCSET} sizes="(min-width: 1024px) 700px, 100vw" />
        ) : null}
        <img
          src={src}
          srcSet={srcSet}
          sizes={isHunter ? "(min-width: 1024px) 700px, 100vw" : undefined}
          width={ZORA_ASSETS.hunterBanner.width}
          height={ZORA_ASSETS.hunterBanner.height}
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
          background: `linear-gradient(90deg, rgba(13,16,30,${Math.min(0.98, overlay + 0.12)}) 0%, rgba(13,16,30,${overlay}) 38%, rgba(13,16,30,${Math.max(0, overlay - 0.42)}) 72%, rgba(13,16,30,0.12) 100%)`,
        }}
      />
      <div
        className="absolute inset-0"
        style={{
          background: "linear-gradient(0deg, rgba(13,16,30,0.8) 0%, rgba(13,16,30,0.08) 38%, transparent 70%)",
        }}
      />
    </div>
  );
}
