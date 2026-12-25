"use client";

import { BookmarkSimple } from "@phosphor-icons/react";
import { useBookmarks } from "@/frontend/lib/bookmarks";
import { toast } from "@/frontend/components/Toaster";

export function BookmarkButton({ questId, label }: { questId: string; label: string }) {
  const { ids, toggle } = useBookmarks();
  const saved = ids.includes(questId);

  return (
    <button
      type="button"
      onClick={() => {
        toggle(questId);
        toast(saved ? "Removed from bookmarks." : `Saved ${label}.`, saved ? "info" : "ok");
      }}
      aria-pressed={saved}
      className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
        saved ? "border-[#6b5620] bg-[#2a2208] text-gold" : "border-line bg-panel text-muted hover:text-ink"
      }`}
    >
      <BookmarkSimple size={13} weight={saved ? "fill" : "regular"} aria-hidden="true" />
      {saved ? "Saved" : "Bookmark"}
    </button>
  );
}
