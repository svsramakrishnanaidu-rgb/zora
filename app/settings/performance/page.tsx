import type { Metadata } from "next";
import { AppShell } from "@/frontend/components/AppShell";
import { PerformanceSettings } from "@/frontend/components/settings/PerformanceSettings";

export const metadata: Metadata = {
  title: "Performance settings",
  description: "Choose a performance mode, control animations, low data use, editor cost and AI answer length.",
};

export default function PerformanceSettingsPage() {
  return (
    <AppShell>
      <p className="caption-4 tracking-[0.14em] text-gold uppercase">Settings</p>
      <h1 className="heading-3 mt-1">Performance and data</h1>
      <p className="body-6 mt-1 max-w-[640px] text-muted">
        Pick how much visual work the app does, how much data it uses and how long Professor Zora answers should be. Your choice is saved on this device.
      </p>
      <div className="mt-3">
        <PerformanceSettings />
      </div>
    </AppShell>
  );
}
