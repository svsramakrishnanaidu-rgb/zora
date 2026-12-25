"use client";

import { useProgress } from "@/frontend/components/ProgressProvider";
import { resolveAvatarSrc } from "@/packages/shared/profile-config";

export function ProfileAvatar({
  size = 40,
  className,
  ring = true,
  alt,
}: {
  size?: number;
  className?: string;
  ring?: boolean;
  alt?: string;
}) {
  const { progress, appearance, appearanceUserId } = useProgress();
  const src = resolveAvatarSrc(appearance, appearanceUserId);
  const isCustom = appearance.avatarSource === "custom" && appearanceUserId;
  const crop = appearance.avatarCrop;
  return (
    <span
      className={`relative inline-grid shrink-0 place-items-center overflow-hidden rounded-full bg-[#22263c] ${ring ? "ring-2 ring-[#BB86FC]/60" : ""} ${className ?? ""}`}
      style={{ width: size, height: size }}
    >
      <img
        src={src}
        alt={alt ?? `${progress.name} profile picture`}
        width={size}
        height={size}
        className="h-full w-full rounded-full object-cover"
        style={
          isCustom
            ? { objectPosition: "50% 50%" }
            : {
                objectPosition: `${crop.x}% ${crop.y}%`,
                transform: crop.zoom !== 1 ? `scale(${crop.zoom})` : undefined,
              }
        }
        loading="eager"
        fetchPriority="low"
        decoding="async"
      />
    </span>
  );
}
