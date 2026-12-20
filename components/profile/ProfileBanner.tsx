"use client";

import { useProgress } from "@/components/ProgressProvider";
import { resolveBannerSrc } from "@/lib/profile-config";

export function ProfileBanner({ className, preview }: { className?: string; preview?: boolean }) {
  const { appearance, appearanceUserId } = useProgress();
  const src = resolveBannerSrc(appearance, appearanceUserId);
  const isCustom = appearance.bannerSource === "custom" && appearanceUserId;
  const crop = appearance.bannerCrop;
  const overlay = appearance.bannerOverlay;
  return (
    <div className={`pointer-events-none absolute inset-0 overflow-hidden ${className ?? ""}`} aria-hidden="true">
      <img
        src={src}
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
        loading={preview ? "eager" : "eager"}
        fetchPriority="high"
        decoding="async"
      />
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
