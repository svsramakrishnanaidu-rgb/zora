"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Camera, Check, ImageSquare, SpinnerGap, Trash, X } from "@phosphor-icons/react";
import { useProgress } from "@/components/ProgressProvider";
import { toast } from "@/components/Toaster";
import { ZORA_ASSETS } from "@/lib/assets";
import {
  ACCEPTED_IMAGE_TYPES,
  DEFAULT_PROFILE_CONFIG,
  MAX_IMAGE_BYTES,
  normalizeProfileConfig,
  type CropSettings,
  type ProfileConfig,
} from "@/lib/profile-config";

type Kind = "avatar" | "banner";
type CompletedUpload = { file: File; userId: string; crop: string; version: string };

function sourceFor(kind: Kind, draft: ProfileConfig, previewUrl: string | null, userId: string | null): string {
  if (kind === "avatar") {
    if (draft.avatarSource === "custom") {
      if (previewUrl) return previewUrl;
      if (userId) return `/api/profile/media/${userId}/avatar?v=${draft.avatarVersion ?? "1"}`;
      return ZORA_ASSETS.hunterAvatar.webp;
    }
    return draft.avatarSource === "mascot" ? ZORA_ASSETS.professorZora.webp : ZORA_ASSETS.hunterAvatar.webp;
  }
  if (draft.bannerSource === "custom") {
    if (previewUrl) return previewUrl;
    if (userId) return `/api/profile/media/${userId}/banner?v=${draft.bannerVersion ?? "1"}`;
    return ZORA_ASSETS.hunterBanner.webp;
  }
  return draft.bannerSource === "twilight" ? ZORA_ASSETS.twilightBanner.webp : ZORA_ASSETS.hunterBanner.webp;
}

function CropPreview({
  kind,
  src,
  crop,
  overlay,
  onChange,
  isCustom,
  preview,
}: {
  kind: Kind;
  src: string;
  crop: CropSettings;
  overlay: number;
  onChange: (next: CropSettings) => void;
  isCustom: boolean;
  preview?: "desktop" | "mobile";
}) {
  const drag = useRef<{ x: number; y: number; startX: number; startY: number } | null>(null);
  const onPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { x: event.clientX, y: event.clientY, startX: crop.x, startY: crop.y };
  };
  const onPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!drag.current) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const dx = ((event.clientX - drag.current.x) / Math.max(1, rect.width)) * 100;
    const dy = ((event.clientY - drag.current.y) / Math.max(1, rect.height)) * 100;
    onChange({
      ...crop,
      x: Math.min(100, Math.max(0, drag.current.startX - dx)),
      y: Math.min(100, Math.max(0, drag.current.startY - dy)),
    });
  };
  const onPointerUp = () => {
    drag.current = null;
  };
  const style = isCustom
    ? { objectPosition: `${crop.x}% ${crop.y}%`, transform: crop.zoom !== 1 ? `scale(${crop.zoom})` : undefined }
    : { objectPosition: `${crop.x}% ${crop.y}%`, transform: crop.zoom !== 1 ? `scale(${crop.zoom})` : undefined };
  if (kind === "avatar") {
    return (
      <div
        className="relative mx-auto h-44 w-44 cursor-grab overflow-hidden rounded-full border-2 border-[#BB86FC]/60 bg-panel-2 touch-none active:cursor-grabbing"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        role="img"
        aria-label="Avatar crop preview. Drag to reposition."
      >
        <img src={src} alt="" draggable={false} className="h-full w-full select-none object-cover" style={style} />
      </div>
    );
  }
  return (
    <div
      className={`relative w-full cursor-grab overflow-hidden rounded-2xl border border-line bg-panel-2 touch-none active:cursor-grabbing ${
        preview === "mobile" ? "mx-auto h-56 max-w-[280px]" : "h-48 sm:h-56"
      }`}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      role="img"
      aria-label="Banner crop preview. Drag to reposition."
    >
      <img src={src} alt="" draggable={false} className="h-full w-full select-none object-cover" style={style} />
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background: `linear-gradient(90deg, rgba(13,16,30,${Math.min(0.98, overlay + 0.12)}) 0%, rgba(13,16,30,${overlay}) 38%, rgba(13,16,30,${Math.max(0, overlay - 0.42)}) 72%, rgba(13,16,30,0.12) 100%)`,
        }}
      />
    </div>
  );
}

function Slider({
  label,
  value,
  min,
  max,
  step,
  suffix,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  suffix?: string;
  onChange: (value: number) => void;
}) {
  return (
    <label className="block text-xs font-semibold text-[#B9BDD4]">
      <span className="mb-1 flex items-center justify-between">
        <span>{label}</span>
        <span className="font-mono text-[11px] text-[#D9B8FF]">
          {Math.round(value * 100) / 100}
          {suffix}
        </span>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
        className="w-full accent-[#BB86FC]"
      />
    </label>
  );
}

export function ProfileCustomizer({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { appearance, appearanceUserId, saveAppearance, accountSync } = useProgress();
  const [draft, resetDraft] = useState<ProfileConfig>(appearance);
  const edited = useRef(false);
  const setDraft = useCallback((action: React.SetStateAction<ProfileConfig>) => {
    edited.current = true;
    resetDraft(action);
  }, []);
  const [tab, setTab] = useState<Kind>("avatar");
  const [preview, setPreview] = useState<"desktop" | "mobile">("desktop");
  const [pending, setPending] = useState<Partial<Record<Kind, File>>>({});
  const [previewUrls, setPreviewUrls] = useState<Partial<Record<Kind, string>>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const savingRef = useRef(false);
  const completedUploads = useRef<Partial<Record<Kind, CompletedUpload>>>({});
  const avatarInput = useRef<HTMLInputElement>(null);
  const bannerInput = useRef<HTMLInputElement>(null);
  const previewUrlsRef = useRef(previewUrls);
  previewUrlsRef.current = previewUrls;

  useEffect(() => {
    if (!open) {
      edited.current = false;
      completedUploads.current = {};
      setTab("avatar");
      setError(null);
      setPending({});
      setPreviewUrls((current) => {
        Object.values(current).forEach((url) => {
          if (url) URL.revokeObjectURL(url);
        });
        return {};
      });
    } else if (!edited.current) {
      // A late account load may initialize the form, but never replace user edits.
      resetDraft(normalizeProfileConfig(appearance));
    }
  }, [open, appearance]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !busy) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, busy, onClose]);

  useEffect(
    () => () => {
      Object.values(previewUrlsRef.current).forEach((url) => {
        if (url) URL.revokeObjectURL(url);
      });
    },
    [],
  );

  const pickFile = useCallback((kind: Kind, file: File | undefined) => {
    if (!file) return;
    setError(null);
    if (!ACCEPTED_IMAGE_TYPES.includes(file.type)) {
      setError("Use a PNG, JPEG or WebP image.");
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      setError("The image is larger than 8 MB.");
      return;
    }
    const url = URL.createObjectURL(file);
    setPreviewUrls((current) => {
      if (current[kind]) URL.revokeObjectURL(current[kind]!);
      return { ...current, [kind]: url };
    });
    setPending((current) => ({ ...current, [kind]: file }));
    setDraft((current) =>
      kind === "avatar"
        ? { ...current, avatarSource: "custom" }
        : { ...current, bannerSource: "custom" },
    );
  }, [setDraft]);

  const updateCrop = (kind: Kind, crop: CropSettings) => {
    setDraft((current) => (kind === "avatar" ? { ...current, avatarCrop: crop } : { ...current, bannerCrop: crop }));
  };

  const upload = useCallback(
    (kind: Kind, file: File, crop: CropSettings, onProgress?: (value: number) => void): Promise<string> =>
      new Promise((resolve, reject) => {
        const form = new FormData();
        form.set("kind", kind);
        form.set("file", file);
        form.set("crop", JSON.stringify(crop));
        const xhr = new XMLHttpRequest();
        xhr.open("POST", "/api/profile/media");
        xhr.responseType = "json";
        xhr.timeout = 30_000;
        xhr.upload.onprogress = (event) => {
          if (event.lengthComputable && onProgress) {
            onProgress(Math.round((event.loaded / event.total) * 100));
          }
        };
        xhr.onload = () => {
          const data = (xhr.response ?? {}) as { ok?: boolean; version?: string; message?: string };
          if (xhr.status >= 200 && xhr.status < 300 && data.ok && data.version) {
            resolve(data.version);
            return;
          }
          if (xhr.status === 401) {
            reject(new Error("Your session expired. Sign in again to upload."));
            return;
          }
          reject(new Error(data.message ?? "The image could not be uploaded."));
        };
        xhr.onerror = () => reject(new Error("The server could not be reached. Your previous profile is kept."));
        xhr.ontimeout = () => reject(new Error("Upload timed out. Check your connection and retry."));
        xhr.send(form);
      }),
    [],
  );

  const save = async () => {
    if (savingRef.current) return;
    savingRef.current = true;
    setBusy(true);
    setError(null);
    setUploadProgress(null);
    try {
      const next: ProfileConfig = normalizeProfileConfig(draft);
      if (pending.avatar || pending.banner) {
        if (accountSync !== "enabled" || !appearanceUserId) {
          throw new Error("Sign in to upload a custom picture or banner.");
        }
        const sizes = { avatar: pending.avatar?.size ?? 0, banner: pending.banner?.size ?? 0 };
        const total = sizes.avatar + sizes.banner;
        const progress = { avatar: 0, banner: 0 };
        setUploadProgress(0);
        const uploads = (["avatar", "banner"] as const).map(async (kind) => {
          const file = pending[kind];
          if (!file) return;
          const crop = kind === "avatar" ? next.avatarCrop : next.bannerCrop;
          const report = (percent: number) => {
            progress[kind] = sizes[kind] * percent;
            if (total) setUploadProgress(Math.floor((progress.avatar + progress.banner) / total));
          };
          // A retry after a failed settings request can reuse a completed upload.
          const key = JSON.stringify(crop);
          let saved = completedUploads.current[kind];
          if (saved?.file !== file || saved.userId !== appearanceUserId || saved.crop !== key) {
            const version = await upload(kind, file, crop, report);
            saved = { file, userId: appearanceUserId, crop: key, version };
            completedUploads.current[kind] = saved;
          }
          report(100);
          if (kind === "avatar") next.avatarVersion = saved.version;
          else next.bannerVersion = saved.version;
        });
        // Finish both requests before allowing a retry, even if one fails early.
        const results = await Promise.allSettled(uploads);
        const failure = results.find((result) => result.status === "rejected");
        if (failure) throw failure.reason;
        setUploadProgress(null);
      }
      const result = await saveAppearance(next);
      if (!result.ok) throw new Error(result.message ?? "Customization could not be saved.");
      toast(result.localOnly ? "Saved on this device. Sign in to sync across devices." : "Profile customization saved.", "ok");
      onClose();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Customization could not be saved.");
    } finally {
      setBusy(false);
      savingRef.current = false;
      setUploadProgress(null);
    }
  };

  const restoreDefaults = () => {
    completedUploads.current = {};
    setPreviewUrls((current) => {
      Object.values(current).forEach((url) => {
        if (url) URL.revokeObjectURL(url);
      });
      return {};
    });
    setDraft(normalizeProfileConfig(DEFAULT_PROFILE_CONFIG));
    setPending({});
    setError(null);
  };

  const avatarSrc = sourceFor("avatar", draft, previewUrls.avatar ?? null, appearanceUserId);
  const bannerSrc = sourceFor("banner", draft, previewUrls.banner ?? null, appearanceUserId);
  const avatarActiveCrop = draft.avatarCrop;
  const bannerActiveCrop = draft.bannerCrop;
  const memoTabs = useMemo(
    () => [
      { id: "avatar" as Kind, label: "Profile picture", icon: Camera },
      { id: "banner" as Kind, label: "Profile banner", icon: ImageSquare },
    ],
    [],
  );

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center bg-black/70 p-0 backdrop-blur-sm sm:items-center sm:p-6" role="presentation">
      <div className="absolute inset-0" onClick={() => !busy && onClose()} aria-hidden="true" />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Customize profile"
        className="relative z-10 flex max-h-[94dvh] w-full max-w-3xl flex-col overflow-hidden rounded-t-2xl border border-[#2d314a] bg-[#191D30] shadow-2xl sm:rounded-2xl"
      >
        <div className="flex items-center justify-between gap-3 border-b border-[#2d314a] px-5 py-4">
          <div>
            <p className="text-[11px] font-bold tracking-[0.16em] text-[#45E8F2] uppercase">Profile customization</p>
            <h2 className="mt-0.5 text-xl font-extrabold text-ink">Make it yours</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            aria-label="Close profile customization"
            className="grid h-10 w-10 place-items-center rounded-xl border border-[#454961] bg-[#22263C] text-[#B9BDD4] hover:text-ink disabled:opacity-50"
          >
            <X size={18} />
          </button>
        </div>

        <div inert={busy} className="flex gap-2 border-b border-[#2d314a] px-5 py-3" role="tablist" aria-label="Customization type">
          {memoTabs.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={tab === item.id}
                onClick={() => setTab(item.id)}
                className={`inline-flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-bold transition-colors ${
                  tab === item.id ? "bg-[#463462] text-ink" : "text-[#B9BDD4] hover:bg-[#22263C] hover:text-ink"
                }`}
              >
                <Icon size={16} /> {item.label}
              </button>
            );
          })}
        </div>

        <div inert={busy} className="hunter-scroll min-h-0 flex-1 overflow-y-auto px-5 py-5">
          {tab === "avatar" ? (
            <div className="grid gap-5 md:grid-cols-[220px_1fr]">
              <div>
                <CropPreview
                  kind="avatar"
                  src={avatarSrc}
                  crop={avatarActiveCrop}
                  overlay={0}
                  isCustom={draft.avatarSource === "custom"}
                  onChange={(next) => updateCrop("avatar", next)}
                />
                <p className="mt-2 text-center text-xs text-[#8B90AA]">Drag the picture to reposition.</p>
              </div>
              <div className="space-y-4">
                <div>
                  <p className="mb-2 text-xs font-bold tracking-[0.12em] text-[#B9BDD4] uppercase">Choose picture</p>
                  <div className="grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setDraft((c) => ({ ...c, avatarSource: "default", avatarVersion: undefined }));
                        setPending((c) => ({ ...c, avatar: undefined }));
                      }}
                      className={`rounded-xl border p-2 text-left text-xs font-semibold transition-colors ${
                        draft.avatarSource === "default" ? "border-[#BB86FC] bg-[#2A2142] text-ink" : "border-[#454961] bg-[#101321] text-[#B9BDD4] hover:border-[#BB86FC]/60"
                      }`}
                    >
                      <img src={ZORA_ASSETS.hunterAvatar.webp} alt="" className="mb-1 h-16 w-16 rounded-full object-cover" />
                      Hunter
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setDraft((c) => ({ ...c, avatarSource: "mascot", avatarVersion: undefined }));
                        setPending((c) => ({ ...c, avatar: undefined }));
                      }}
                      className={`rounded-xl border p-2 text-left text-xs font-semibold transition-colors ${
                        draft.avatarSource === "mascot" ? "border-[#BB86FC] bg-[#2A2142] text-ink" : "border-[#454961] bg-[#101321] text-[#B9BDD4] hover:border-[#BB86FC]/60"
                      }`}
                    >
                      <img src={ZORA_ASSETS.professorZora.webp} alt="" className="mb-1 h-16 w-16 rounded-full object-cover" />
                      Mascot
                    </button>
                    <button
                      type="button"
                      onClick={() => avatarInput.current?.click()}
                      className={`rounded-xl border border-dashed p-2 text-left text-xs font-semibold transition-colors ${
                        draft.avatarSource === "custom" ? "border-[#BB86FC] bg-[#2A2142] text-ink" : "border-[#454961] bg-[#101321] text-[#B9BDD4] hover:border-[#BB86FC]/60"
                      }`}
                    >
                      <span className="mb-1 grid h-16 w-16 place-items-center rounded-full bg-[#22263C] text-[#45E8F2]">
                        <Camera size={22} />
                      </span>
                      Upload
                    </button>
                  </div>
                  <input
                    ref={avatarInput}
                    type="file"
                    accept={ACCEPTED_IMAGE_TYPES.join(",")}
                    className="sr-only"
                    aria-label="Upload profile picture"
                    onChange={(event) => pickFile("avatar", event.target.files?.[0])}
                  />
                </div>
                <div className="grid gap-3 sm:grid-cols-3">
                  <Slider label="Horizontal" value={avatarActiveCrop.x} min={0} max={100} step={1} suffix="%" onChange={(x) => updateCrop("avatar", { ...avatarActiveCrop, x })} />
                  <Slider label="Vertical" value={avatarActiveCrop.y} min={0} max={100} step={1} suffix="%" onChange={(y) => updateCrop("avatar", { ...avatarActiveCrop, y })} />
                  <Slider label="Zoom" value={avatarActiveCrop.zoom} min={1} max={3} step={0.05} suffix="×" onChange={(zoom) => updateCrop("avatar", { ...avatarActiveCrop, zoom })} />
                </div>
                <p className="text-xs leading-5 text-[#8B90AA]">
                  PNG, JPEG or WebP up to 8 MB. Saved pictures are validated, cropped to 512×512 and stored on your account.
                </p>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-bold tracking-[0.12em] text-[#B9BDD4] uppercase">Choose banner</p>
                <div className="flex rounded-xl border border-[#454961] bg-[#101321] p-1">
                  {(["desktop", "mobile"] as const).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setPreview(mode)}
                      aria-pressed={preview === mode}
                      className={`rounded-lg px-2.5 py-1 text-xs font-bold capitalize ${preview === mode ? "bg-[#463462] text-ink" : "text-[#B9BDD4] hover:text-ink"}`}
                    >
                      {mode}
                    </button>
                  ))}
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: "hunter", label: "Hunter", src: ZORA_ASSETS.hunterBanner.webp },
                    { id: "twilight", label: "Twilight", src: ZORA_ASSETS.twilightBanner.webp },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setDraft((c) => ({ ...c, bannerSource: item.id, bannerVersion: undefined }));
                      setPending((c) => ({ ...c, banner: undefined }));
                    }}
                    className={`overflow-hidden rounded-xl border text-left transition-colors ${
                      draft.bannerSource === item.id ? "border-[#BB86FC] bg-[#2A2142]" : "border-[#454961] bg-[#101321] hover:border-[#BB86FC]/60"
                    }`}
                  >
                    <img src={item.src} alt="" className="h-16 w-full object-cover" />
                    <span className="block px-2 py-1.5 text-xs font-bold text-ink">{item.label}</span>
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => bannerInput.current?.click()}
                  className={`overflow-hidden rounded-xl border border-dashed text-left transition-colors ${
                    draft.bannerSource === "custom" ? "border-[#BB86FC] bg-[#2A2142]" : "border-[#454961] bg-[#101321] hover:border-[#BB86FC]/60"
                  }`}
                >
                  <span className="grid h-16 w-full place-items-center bg-[#22263C] text-[#45E8F2]">
                    <ImageSquare size={22} />
                  </span>
                  <span className="block px-2 py-1.5 text-xs font-bold text-ink">Upload</span>
                </button>
              </div>
              <input
                ref={bannerInput}
                type="file"
                accept={ACCEPTED_IMAGE_TYPES.join(",")}
                className="sr-only"
                aria-label="Upload profile banner"
                onChange={(event) => pickFile("banner", event.target.files?.[0])}
              />
              <CropPreview
                kind="banner"
                src={bannerSrc}
                crop={bannerActiveCrop}
                overlay={draft.bannerOverlay}
                preview={preview}
                isCustom={draft.bannerSource === "custom"}
                onChange={(next) => updateCrop("banner", next)}
              />
              <div className="grid gap-3 sm:grid-cols-4">
                <Slider label="Horizontal" value={bannerActiveCrop.x} min={0} max={100} step={1} suffix="%" onChange={(x) => updateCrop("banner", { ...bannerActiveCrop, x })} />
                <Slider label="Vertical" value={bannerActiveCrop.y} min={0} max={100} step={1} suffix="%" onChange={(y) => updateCrop("banner", { ...bannerActiveCrop, y })} />
                <Slider label="Zoom" value={bannerActiveCrop.zoom} min={1} max={3} step={0.05} suffix="×" onChange={(zoom) => updateCrop("banner", { ...bannerActiveCrop, zoom })} />
                <Slider label="Dark overlay" value={draft.bannerOverlay} min={0} max={0.95} step={0.01} onChange={(bannerOverlay) => setDraft((c) => ({ ...c, bannerOverlay }))} />
              </div>
              <p className="text-xs leading-5 text-[#8B90AA]">
                Custom banners are validated, re-encoded to 2160×600 and saved on your account. Hunter rank badges stay automatic.
              </p>
            </div>
          )}
        </div>

        {error ? (
          <p role="alert" className="mx-5 mb-2 rounded-xl border border-[#FF647C]/50 bg-[#FF647C]/10 px-3 py-2 text-sm text-[#FFB3BF]">
            {error}
          </p>
        ) : null}

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#2d314a] px-5 py-4">
          <div className="flex flex-wrap items-center gap-3">
            {uploadProgress !== null ? (
              <span role="status" className="text-xs font-semibold text-[#45E8F2]">
                {uploadProgress === 100 ? "Processing images…" : `Uploading… ${uploadProgress}%`}
              </span>
            ) : null}
            <button
              type="button"
              onClick={restoreDefaults}
              disabled={busy}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#454961] bg-[#22263C] px-3 py-2 text-sm font-bold text-[#B9BDD4] hover:text-ink disabled:opacity-50"
            >
              <Trash size={15} /> Restore defaults
            </button>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={busy}
              className="rounded-xl border border-[#454961] bg-transparent px-4 py-2 text-sm font-bold text-[#B9BDD4] hover:bg-[#22263C] hover:text-ink disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={save}
              disabled={busy}
              className="inline-flex items-center gap-2 rounded-xl bg-[#BB86FC] px-4 py-2 text-sm font-extrabold text-[#1B1428] transition-colors hover:bg-[#D9B8FF] disabled:opacity-60"
            >
              {busy ? <SpinnerGap size={16} className="animate-spin" /> : <Check size={16} weight="bold" />}
              {busy ? "Saving…" : "Save changes"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function openProfileCustomizer() {
  if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent("zora:open-customizer"));
}
