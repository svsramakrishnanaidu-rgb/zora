import type { Metadata } from "next";
import Link from "next/link";
import { AppShell } from "@/frontend/components/AppShell";
import { Button } from "@/frontend/components/ui";
import { MemorySettings } from "@/frontend/components/settings/MemorySettings";

export const metadata: Metadata = {
  title: "Professor Zora memory",
  description: "See, edit and delete what the Professor Zora mentor remembers. Turn personalisation or memory off at any time.",
};

export default function MemorySettingsPage() {
  return (
    <AppShell>
      <div className="flex flex-wrap items-end gap-2">
        <div>
          <p className="caption-4 tracking-[0.14em] text-gold uppercase">Settings</p>
          <h1 className="heading-3 mt-1">Professor Zora memory</h1>
          <p className="body-6 mt-1 max-w-[640px] text-muted">
            You control what Professor Zora remembers. Edit a fact, delete one, or turn personalisation off. Memory is stored on this device and never shared with another account.
          </p>
        </div>
        <Link href="/settings/performance" className="ml-auto"><Button size="sm" variant="secondary">Performance</Button></Link>
      </div>
      <div className="mt-3">
        <MemorySettings />
      </div>
    </AppShell>
  );
}
