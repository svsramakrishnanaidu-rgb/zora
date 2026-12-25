"use client";

import { useEffect, useRef } from "react";

/**
 * Sandboxed preview for learner HTML. The document is written into the frame
 * after mount, so the browser reloads it when the code changes.
 */
export function HtmlPreview({
  html,
  title,
  className = "h-64 w-full bg-white",
  delay = 220,
}: {
  html: string;
  title: string;
  className?: string;
  delay?: number;
}) {
  const frame = useRef<HTMLIFrameElement>(null);

  useEffect(() => {
    const node = frame.current;
    if (!node) return;
    const id = window.setTimeout(() => {
      node.removeAttribute("srcdoc");
      node.srcdoc = html;
    }, delay);
    return () => window.clearTimeout(id);
  }, [html, delay]);

  return <iframe ref={frame} title={title} sandbox="allow-scripts" className={className} />;
}
