"use client";

import { useEffect, useSyncExternalStore } from "react";

const KEY = "zora.perf.v1";

export type PerfMode = "auto" | "ultra" | "balanced" | "visual";
export type AiLength = "quick" | "normal" | "detailed" | "deep";
export type AiSpeed = "fast" | "balanced" | "quality";
export type ImageQuality = "low" | "medium" | "high";

export type PerfPrefs = {
  mode: PerfMode;
  lowData: boolean;
  animations: boolean;
  reducedMotion: boolean;
  autoplay: boolean;
  particles: boolean;
  imageQuality: ImageQuality;
  editorPerf: boolean;
  refreshSeconds: number;
  aiLength: AiLength;
  aiSpeed: AiSpeed;
  localAi: boolean;
};

export const DEFAULT_PREFS: PerfPrefs = {
  mode: "auto",
  lowData: false,
  animations: true,
  reducedMotion: false,
  autoplay: true,
  particles: true,
  imageQuality: "high",
  editorPerf: false,
  refreshSeconds: 60,
  aiLength: "normal",
  aiSpeed: "balanced",
  localAi: false,
};

export const MODE_INFO: { id: PerfMode; label: string; summary: string }[] = [
  { id: "auto", label: "Auto", summary: "Adapts effects to the device, the network and the measured frame rate." },
  { id: "ultra", label: "Ultra performance", summary: "No decorative animations, flat surfaces, deferred heavy panels, cheap editor." },
  { id: "balanced", label: "Balanced", summary: "Smooth animations and normal effects. This is the default for most devices." },
  { id: "visual", label: "Ultra visual", summary: "All cinematic effects, particles and high quality images." },
];

/** Effects actually in force. Auto resolves to one of the three fixed modes. */
export type Resolved = {
  effects: "ultra" | "balanced" | "visual";
  animations: boolean;
  reducedMotion: boolean;
  autoplay: boolean;
  particles: boolean;
  imageQuality: ImageQuality;
  editorPerf: boolean;
  lowData: boolean;
  aiLength: AiLength;
  aiSpeed: AiSpeed;
  localAi: boolean;
  refreshSeconds: number;
};

const listeners = new Set<() => void>();
let prefs: PerfPrefs = DEFAULT_PREFS;
let hydrated = false;
let resolved: Resolved = resolve(DEFAULT_PREFS, "balanced");

function safeRead(): PerfPrefs {
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return DEFAULT_PREFS;
    const parsed = JSON.parse(raw) as Partial<PerfPrefs>;
    return { ...DEFAULT_PREFS, ...parsed };
  } catch {
    return DEFAULT_PREFS;
  }
}

/** Reads the device once. No network calls and no permissions. */
export function detectDevice(): {
  memoryGb: number;
  cores: number;
  saveData: boolean;
  effectiveType: string;
  prefersReducedMotion: boolean;
  smallScreen: boolean;
} {
  if (!hydrated || typeof window === "undefined") {
    return { memoryGb: 4, cores: 4, saveData: false, effectiveType: "unknown", prefersReducedMotion: false, smallScreen: false };
  }
  const nav = navigator as Navigator & {
    deviceMemory?: number;
    hardwareConcurrency?: number;
    connection?: { saveData?: boolean; effectiveType?: string };
  };
  return {
    memoryGb: Number(nav.deviceMemory ?? 4),
    cores: Number(nav.hardwareConcurrency ?? 4),
    saveData: Boolean(nav.connection?.saveData),
    effectiveType: String(nav.connection?.effectiveType ?? "unknown"),
    prefersReducedMotion: Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches),
    smallScreen: window.innerWidth < 640,
  };
}

export function resolve(input: PerfPrefs, measuredFps: "good" | "slow" | "balanced" = "balanced"): Resolved {
  const device = detectDevice();
  const slowNetwork = device.saveData || /2g/.test(device.effectiveType) || device.effectiveType === "slow-2g";
  const weakDevice = device.memoryGb <= 2 || device.cores <= 2 || device.smallScreen;
  let effects: Resolved["effects"] =
    input.mode === "ultra" ? "ultra" : input.mode === "visual" ? "visual" : input.mode === "balanced" ? "balanced" : measuredFps === "slow" || slowNetwork || weakDevice ? "ultra" : "balanced";

  const reducedMotion = input.reducedMotion || device.prefersReducedMotion;
  const animations = input.animations && effects !== "ultra" && !reducedMotion;
  const particles = input.particles && effects === "visual" && !reducedMotion && !input.lowData;
  const imageQuality: ImageQuality = input.lowData || slowNetwork ? "low" : effects === "ultra" ? "medium" : input.imageQuality;
  return {
    effects,
    animations,
    reducedMotion,
    autoplay: input.autoplay && !reducedMotion && !slowNetwork,
    particles,
    imageQuality,
    editorPerf: input.editorPerf || effects === "ultra" || weakDevice,
    lowData: input.lowData || slowNetwork,
    aiLength: input.aiLength,
    aiSpeed: input.aiSpeed,
    localAi: input.localAi,
    refreshSeconds: Math.min(300, Math.max(15, input.refreshSeconds)),
  };
}

/** Publishes the resolved settings to CSS and to other modules. */
export function apply(prefsValue: PerfPrefs = prefs, fps: "good" | "slow" | "balanced" = "balanced"): Resolved {
  prefs = prefsValue;
  resolved = resolve(prefsValue, fps);
  if (typeof document !== "undefined") {
    const root = document.documentElement;
    root.dataset.perf = resolved.effects;
    root.dataset.perfAnimations = resolved.animations ? "on" : "off";
    root.dataset.perfParticles = resolved.particles ? "on" : "off";
    root.dataset.perfLowData = resolved.lowData ? "on" : "off";
    root.dataset.reducedMotion = resolved.reducedMotion ? "on" : "off";
    if (resolved.reducedMotion) root.style.setProperty("scroll-behavior", "auto");
    else root.style.removeProperty("scroll-behavior");
  }
  for (const listener of listeners) listener();
  return resolved;
}

export function hydratePrefs(): void {
  if (hydrated || typeof window === "undefined") return;
  hydrated = true;
  apply(safeRead());
  // A short frame sample picks the auto mode. It runs once per session.
  if (prefs.mode === "auto") {
    requestAnimationFrame(() => sampleFrames());
  }
}

function sampleFrames() {
  let frames = 0;
  const start = performance.now();
  const tick = () => {
    frames += 1;
    if (performance.now() - start < 1200) {
      requestAnimationFrame(tick);
      return;
    }
    const fps = (frames * 1000) / (performance.now() - start);
    apply(prefs, fps < 30 ? "slow" : fps > 50 ? "good" : "balanced");
  };
  requestAnimationFrame(tick);
}

export function savePrefs(patch: Partial<PerfPrefs>): PerfPrefs {
  prefs = { ...prefs, ...patch };
  try {
    window.localStorage.setItem(KEY, JSON.stringify(prefs));
  } catch {
    /* storage can be full; the session still uses the new value */
  }
  apply(prefs);
  return prefs;
}

export function resetPrefs(): PerfPrefs {
  prefs = DEFAULT_PREFS;
  try {
    window.localStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
  apply(prefs);
  return prefs;
}

export function currentPrefs(): PerfPrefs {
  return prefs;
}

export function currentResolved(): Resolved {
  return resolved;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

let version = 0;
export function usePerformancePrefs(): { prefs: PerfPrefs; resolved: Resolved } {
  const snapshot = useSyncExternalStore(subscribe, () => version, () => 0);
  useEffect(() => {
    const bump = () => {
      version += 1;
    };
    listeners.add(bump);
    return () => {
      listeners.delete(bump);
    };
  }, []);
  void snapshot;
  return { prefs, resolved };
}
