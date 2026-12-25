"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Camera, GearSix, ImageSquare, LockKey, ShieldCheck, SpeakerHigh } from "@phosphor-icons/react";
import { AppShell } from "@/frontend/components/AppShell";
import { useProgress } from "@/frontend/components/ProgressProvider";
import { Badge, Panel, Toggle } from "@/frontend/components/ui";
import { openProfileCustomizer } from "@/frontend/components/profile/openCustomizer";
import { ProfileAvatar } from "@/frontend/components/profile/ProfileAvatar";

const THEMES = [
  { id: "dark", label: "Dark" },
  { id: "light", label: "Light" },
  { id: "amoled", label: "AMOLED" },
  { id: "contrast", label: "High contrast" },
] as const;

export default function SettingsPage() {
  const { progress, setSettings, accountSync } = useProgress();
  const [sound, setSound] = useState(true);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    try {
      setSound(window.localStorage.getItem("zora.sound") !== "off");
    } catch {
      /* default on */
    }
  }, []);

  const updateSound = (value: boolean) => {
    setSound(value);
    try {
      window.localStorage.setItem("zora.sound", value ? "on" : "off");
    } catch {
      /* preference still applies */
    }
    setSaved(true);
    window.setTimeout(() => setSaved(false), 1800);
  };

  return (
    <AppShell wide>
      <div className="space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-[11px] font-bold tracking-[0.2em] text-[#45E8F2] uppercase">Settings</p>
            <h1 className="mt-1 font-display text-[32px] leading-tight font-extrabold text-ink sm:text-[38px]">Your ZORA preferences</h1>
            <p className="mt-1 text-sm text-[#B9BDD4]">Profile customization, appearance, editor preferences, sound, motion and account security.</p>
          </div>
          {saved ? <Badge tone="mint">Saved</Badge> : null}
        </div>

        <div className="grid gap-4 lg:grid-cols-2">
          <Panel className="p-5">
            <div className="flex items-start gap-3">
              <ProfileAvatar size={56} />
              <div className="min-w-0 flex-1">
                <h2 className="text-lg font-extrabold text-ink">Profile customization</h2>
                <p className="mt-1 text-xs leading-5 text-[#B9BDD4]">
                  Choose a profile picture, upload your own, or pick a banner. Profile art is independent of your Hunter rank.
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={openProfileCustomizer}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#BB86FC] px-3.5 py-2 text-sm font-extrabold text-[#1B1428] hover:bg-[#D9B8FF]"
                  >
                    <Camera size={16} /> Edit picture and banner
                  </button>
                  <Link href="/profile" className="inline-flex items-center gap-1.5 rounded-xl border border-[#454961] bg-[#22263C] px-3.5 py-2 text-sm font-bold text-ink hover:border-[#BB86FC]/60">
                    <ImageSquare size={16} /> Open profile
                  </Link>
                </div>
              </div>
            </div>
            <p className="mt-3 text-[11px] text-[#8B90AA]">
              {accountSync === "enabled" ? "Profile changes sync to your account and other devices." : "Sign in to store custom uploads on your account."}
            </p>
          </Panel>

          <Panel className="p-5">
            <h2 className="flex items-center gap-2 text-lg font-extrabold text-ink"><GearSix size={20} className="text-[#45E8F2]" /> Appearance</h2>
            <p className="mt-1 text-xs text-[#B9BDD4]">Use the premium dark Hunter theme or another familiar option.</p>
            <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {THEMES.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setSettings({ theme: item.id });
                    setSaved(true);
                    window.setTimeout(() => setSaved(false), 1800);
                  }}
                  aria-pressed={progress.settings.theme === item.id}
                  className={`rounded-xl border px-2 py-2.5 text-sm font-bold transition-colors ${
                    progress.settings.theme === item.id ? "border-[#BB86FC] bg-[#463462] text-ink" : "border-[#454961] bg-[#22263C] text-[#B9BDD4] hover:text-ink"
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </Panel>

          <Panel className="p-5">
            <h2 className="text-lg font-extrabold text-ink">Editor preferences</h2>
            <div className="mt-4">
              <div className="mb-2 flex items-center justify-between text-sm font-bold text-ink">
                <label htmlFor="settings-editor-size">Code editor font size</label>
                <span className="text-[#D9B8FF]">{progress.settings.editorFontSize}px</span>
              </div>
              <input
                id="settings-editor-size"
                type="range"
                min={12}
                max={20}
                step={1}
                value={progress.settings.editorFontSize}
                onChange={(event) => setSettings({ editorFontSize: Number(event.target.value) })}
                className="w-full accent-[#BB86FC]"
              />
              <p className="mt-1 text-xs text-[#8B90AA]">Applies to the coding workspace and Playground editor.</p>
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              <Link href="/settings/performance" className="rounded-xl border border-[#454961] bg-[#22263C] px-3 py-2 text-xs font-bold text-ink hover:border-[#BB86FC]/60">
                Performance preferences
              </Link>
              <Link href="/settings/memory" className="rounded-xl border border-[#454961] bg-[#22263C] px-3 py-2 text-xs font-bold text-ink hover:border-[#BB86FC]/60">
                Professor Zora memory
              </Link>
            </div>
          </Panel>

          <Panel className="p-5">
            <h2 className="text-lg font-extrabold text-ink">Sound and motion</h2>
            <div className="mt-3 space-y-2">
              <Toggle
                checked={sound}
                onChange={updateSound}
                label="Optional sound effects"
                description="Used for rank and level celebrations when available. No sound plays during normal coding."
              />
              <Toggle
                checked={progress.settings.reducedMotion}
                onChange={(value) => setSettings({ reducedMotion: value })}
                label="Reduce motion"
                description="Skips animations, level-up overlays and long transitions."
              />
              <Toggle
                checked={progress.settings.highContrast}
                onChange={(value) => setSettings({ highContrast: value })}
                label="High contrast"
                description="Strengthens text and border contrast."
              />
            </div>
            <div className="mt-3 flex items-center gap-2 text-xs text-[#8B90AA]">
              <SpeakerHigh size={14} aria-hidden="true" /> Sound currently {sound ? "on" : "off"} for this browser.
            </div>
          </Panel>

          <Panel className="p-5 lg:col-span-2">
            <h2 className="text-lg font-extrabold text-ink">Account, notifications and privacy</h2>
            <div className="mt-3 grid gap-3 sm:grid-cols-3">
              <Link href="/account" className="rounded-xl border border-[#2D314A] bg-[#101321] p-4 transition-colors hover:border-[#BB86FC]/60">
                <p className="flex items-center gap-2 text-sm font-bold text-ink"><ShieldCheck size={17} className="text-[#50E5A8]" /> Account management</p>
                <p className="mt-1 text-xs leading-5 text-[#B9BDD4]">Sign in, password, active sessions and data export.</p>
              </Link>
              <Link href="/lobby" className="rounded-xl border border-[#2D314A] bg-[#101321] p-4 transition-colors hover:border-[#BB86FC]/60">
                <p className="flex items-center gap-2 text-sm font-bold text-ink"><SpeakerHigh size={17} className="text-[#45E8F2]" /> Notifications</p>
                <p className="mt-1 text-xs leading-5 text-[#B9BDD4]">Notification preferences and quiet hours for multiplayer activity.</p>
              </Link>
              <Link href="/privacy" className="rounded-xl border border-[#2D314A] bg-[#101321] p-4 transition-colors hover:border-[#BB86FC]/60">
                <p className="flex items-center gap-2 text-sm font-bold text-ink"><LockKey size={17} className="text-[#BB86FC]" /> Privacy and security</p>
                <p className="mt-1 text-xs leading-5 text-[#B9BDD4]">How progress, drafts and profile images are stored and protected.</p>
              </Link>
            </div>
          </Panel>
        </div>
      </div>
    </AppShell>
  );
}
