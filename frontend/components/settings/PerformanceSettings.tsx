"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Gauge, Info } from "@phosphor-icons/react";
import { Badge, Button, Panel } from "@/frontend/components/ui";
import { toast } from "@/frontend/components/Toaster";
import {
  DEFAULT_PREFS,
  MODE_INFO,
  currentResolved,
  detectDevice,
  hydratePrefs,
  resetPrefs,
  savePrefs,
  usePerformancePrefs,
  type AiLength,
  type AiSpeed,
  type ImageQuality,
  type PerfMode,
} from "@/frontend/lib/prefs/performance";

function ToggleRow({
  label,
  hint,
  checked,
  onChange,
  disabled,
}: {
  label: string;
  hint: string;
  checked: boolean;
  onChange: (value: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <label className={`flex items-start justify-between gap-3 rounded-lg border border-line-soft bg-abyss p-2.5 ${disabled ? "opacity-60" : "cursor-pointer"}`}>
      <span className="min-w-0">
        <span className="body-6 block text-ink">{label}</span>
        <span className="caption-5 block text-dim">{hint}</span>
      </span>
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
        className="mt-1 h-4 w-4 shrink-0 accent-[#2bd4e8]"
      />
    </label>
  );
}

export function PerformanceSettings() {
  const { prefs, resolved } = usePerformancePrefs();
  const [device, setDevice] = useState(() => detectDevice());

  useEffect(() => {
    hydratePrefs();
    setDevice(detectDevice());
  }, []);

  const set = <K extends keyof typeof prefs>(key: K, value: (typeof prefs)[K]) => {
    savePrefs({ [key]: value } as Partial<typeof prefs>);
  };

  return (
    <div className="space-y-3">
      <Panel className="p-4">
        <div className="flex flex-wrap items-center gap-2">
          <Gauge size={18} className="text-cyan" aria-hidden="true" />
          <h2 className="heading-6">Performance mode</h2>
          <Badge tone="mint">In force: {resolved.effects}</Badge>
        </div>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          {MODE_INFO.map((mode) => (
            <button
              key={mode.id}
              type="button"
              onClick={() => {
                set("mode", mode.id as PerfMode);
                toast(`${mode.label} mode saved.`);
              }}
              aria-pressed={prefs.mode === mode.id}
              className={`rounded-xl border p-3 text-left transition-colors ${
                prefs.mode === mode.id ? "border-[#2bd4e8] bg-[#0a2a3c]" : "border-line-soft bg-abyss hover:border-[#33507f]"
              }`}
            >
              <span className="title-4 block text-ink">{mode.label}</span>
              <span className="caption-2 mt-1 block text-muted">{mode.summary}</span>
            </button>
          ))}
        </div>
        <p className="caption-5 mt-2 text-dim">
          Detected device: {device.cores} CPU threads, about {device.memoryGb} GB memory, network {device.effectiveType}
          {device.saveData ? " with data saver on" : ""}. Auto uses these values and a short frame sample.
        </p>
      </Panel>

      <Panel className="p-4">
        <h2 className="heading-6">Visual effects</h2>
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          <ToggleRow label="Animations" hint="Smooth transitions and small motion. Ultra performance turns this off." checked={prefs.animations} onChange={(value) => set("animations", value)} disabled={prefs.mode === "ultra"} />
          <ToggleRow label="Reduced motion" hint="Follows the device setting too. Motion stops; every feature still works." checked={prefs.reducedMotion} onChange={(value) => set("reducedMotion", value)} />
          <ToggleRow label="Autoplay" hint="Start videos and animations without a click." checked={prefs.autoplay} onChange={(value) => set("autoplay", value)} />
          <ToggleRow label="Decorative particles" hint="Extra background particles. Only the ultra visual mode shows them." checked={prefs.particles} onChange={(value) => set("particles", value)} />
          <ToggleRow label="Light editor" hint="Fewer editor decorations. Typing and running code stay the same." checked={prefs.editorPerf} onChange={(value) => set("editorPerf", value)} />
          <label className="rounded-lg border border-line-soft bg-abyss p-2.5">
            <span className="body-6 block text-ink">Image quality</span>
            <span className="caption-5 block text-dim">Low sends smaller images and keeps text readable.</span>
            <select
              value={prefs.imageQuality}
              onChange={(event) => set("imageQuality", event.target.value as ImageQuality)}
              className="mt-1 w-full rounded-lg border border-line bg-panel px-2 py-1.5 text-sm text-ink"
            >
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
            </select>
          </label>
        </div>
      </Panel>

      <Panel className="p-4">
        <h2 className="heading-6">Data and refresh</h2>
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          <ToggleRow label="Low data mode" hint="Smaller payloads, no autoplay, no decorative images." checked={prefs.lowData} onChange={(value) => set("lowData", value)} />
          <label className="rounded-lg border border-line-soft bg-abyss p-2.5">
            <span className="body-6 block text-ink">Background refresh</span>
            <span className="caption-5 block text-dim">How often live panels ask the server for new data.</span>
            <select
              value={prefs.refreshSeconds}
              onChange={(event) => set("refreshSeconds", Number(event.target.value))}
              className="mt-1 w-full rounded-lg border border-line bg-panel px-2 py-1.5 text-sm text-ink"
            >
              {[15, 30, 60, 120, 300].map((seconds) => (
                <option key={seconds} value={seconds}>{seconds} seconds</option>
              ))}
            </select>
          </label>
        </div>
      </Panel>

      <Panel className="p-4">
        <h2 className="heading-6">AI answers</h2>
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          <label className="rounded-lg border border-line-soft bg-abyss p-2.5">
            <span className="body-6 block text-ink">Answer length</span>
            <span className="caption-5 block text-dim">Quick is short. Detailed and deep allow a longer complete answer.</span>
            <select
              value={prefs.aiLength}
              onChange={(event) => set("aiLength", event.target.value as AiLength)}
              className="mt-1 w-full rounded-lg border border-line bg-panel px-2 py-1.5 text-sm text-ink"
            >
              <option value="quick">Quick</option>
              <option value="normal">Normal</option>
              <option value="detailed">Detailed</option>
              <option value="deep">Deep learning</option>
            </select>
          </label>
          <label className="rounded-lg border border-line-soft bg-abyss p-2.5">
            <span className="body-6 block text-ink">Speed preference</span>
            <span className="caption-5 block text-dim">Fast answers come first unless the question needs deeper code work.</span>
            <select
              value={prefs.aiSpeed}
              onChange={(event) => set("aiSpeed", event.target.value as AiSpeed)}
              className="mt-1 w-full rounded-lg border border-line bg-panel px-2 py-1.5 text-sm text-ink"
            >
              <option value="fast">Fastest answer</option>
              <option value="balanced">Balanced</option>
              <option value="quality">Quality first</option>
            </select>
          </label>
          <ToggleRow label="Prefer the local model" hint="Uses Ollama when the server has one. Falls back to the built-in guide when it does not." checked={prefs.localAi} onChange={(value) => set("localAi", value)} />
        </div>
      </Panel>

      <Panel className="p-3">
        <div className="flex flex-wrap items-center gap-2">
          <Info size={14} className="text-dim" aria-hidden="true" />
          <p className="caption-2 text-dim">Performance modes never remove lessons, quests, the editor, the AI chat or progress.</p>
          <div className="ml-auto flex gap-1.5">
            <Button size="sm" variant="ghost" onClick={() => { resetPrefs(); toast("Defaults restored."); }}>Reset</Button>
            <Link href="/downloads"><Button size="sm" variant="secondary">Offline center</Button></Link>
          </div>
        </div>
        <p className="caption-5 mt-1 text-dim">Defaults: {DEFAULT_PREFS.mode} mode, {DEFAULT_PREFS.aiLength} answers.</p>
      </Panel>
    </div>
  );
}
