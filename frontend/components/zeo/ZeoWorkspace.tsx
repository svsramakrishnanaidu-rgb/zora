"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { zeoOpenWorkspace, type ZeoContext } from "@/frontend/lib/zeo/store";

/**
 * Mounts on a learning tool page and points Professor Zora at the thread for that tool.
 * It sends no quest code, so a general question from a tool page stays
 * general. A graded page passes its own trusted context to the chat instead.
 */
export function ZeoWorkspace({ name, title, context }: { name: string; title?: string; context?: ZeoContext }) {
  const pathname = usePathname();
  useEffect(() => {
    zeoOpenWorkspace(name, { title: title ?? `Professor Zora · ${pathname}`, reuse: true });
  }, [name, title, pathname]);

  useEffect(() => {
    // Remember the tool context for the next message from the floating panel.
    if (!context) return;
    try {
      window.sessionStorage.setItem("zora.zeo.context.v1", JSON.stringify(context));
    } catch {
      /* context is optional */
    }
  }, [context]);

  return null;
}
