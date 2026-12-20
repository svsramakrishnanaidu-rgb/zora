"use client";

import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";

const PREFIX = "zora.chat.height.v1:";

function clampHeight(height: number, min: number, max: number): number {
  if (typeof window === "undefined") return height;
  const cap = Math.max(min, Math.min(max, Math.floor(window.innerHeight * 0.9)));
  return Math.round(Math.min(Math.max(height, min), cap));
}

function readHeight(key: string): number | null {
  try {
    const raw = window.localStorage.getItem(key);
    const value = raw ? Number(raw) : NaN;
    return Number.isFinite(value) && value > 0 ? value : null;
  } catch {
    return null;
  }
}

/**
 * Shared vertical resize frame for chat containers. The grab handle sits on
 * the bottom edge and works with mouse, touch, pen and the arrow keys. Height
 * is saved per chat and device, re-clamped when the viewport changes, and the
 * message list scrolls inside the frame so the composer stays visible.
 */
export function ChatResizeFrame({
  storeKey,
  defaultHeight = 540,
  minHeight = 260,
  maxHeight = 1100,
  className = "",
  label = "Resize chat height",
  children,
}: {
  storeKey: string;
  defaultHeight?: number;
  minHeight?: number;
  maxHeight?: number;
  className?: string;
  label?: string;
  children: ReactNode;
}) {
  const [height, setHeight] = useState(defaultHeight);
  const [dragging, setDragging] = useState(false);
  const heightRef = useRef(height);
  heightRef.current = height;
  const key = PREFIX + storeKey;

  useEffect(() => {
    const saved = readHeight(key);
    if (saved !== null) setHeight(clampHeight(saved, minHeight, maxHeight));
    const onResize = () => setHeight((value) => clampHeight(value, minHeight, maxHeight));
    window.addEventListener("resize", onResize);
    window.addEventListener("orientationchange", onResize);
    window.visualViewport?.addEventListener("resize", onResize);
    return () => {
      window.removeEventListener("resize", onResize);
      window.removeEventListener("orientationchange", onResize);
      window.visualViewport?.removeEventListener("resize", onResize);
    };
  }, [key, minHeight, maxHeight]);

  const commit = (next: number, save = true) => {
    const clamped = clampHeight(next, minHeight, maxHeight);
    setHeight(clamped);
    heightRef.current = clamped;
    if (save) {
      try {
        window.localStorage.setItem(key, String(clamped));
      } catch {
        /* The height stays for this tab. */
      }
    }
  };

  const startDrag = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.button !== undefined && event.button !== 0) return;
    event.preventDefault();
    const startY = event.clientY;
    const base = heightRef.current;
    setDragging(true);
    const onMove = (move: PointerEvent) => commit(base + (move.clientY - startY), false);
    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      setDragging(false);
      try {
        window.localStorage.setItem(key, String(heightRef.current));
      } catch {
        /* ignore */
      }
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = event.shiftKey ? 48 : 16;
    if (event.key === "ArrowDown") commit(heightRef.current + step);
    else if (event.key === "ArrowUp") commit(heightRef.current - step);
    else if (event.key === "Home" || event.key === "Enter") commit(defaultHeight);
    else if (event.key === "End") commit(maxHeight);
    else return;
    event.preventDefault();
  };

  return (
    <div className={`chat-resize-frame ${className}`} style={{ height: `${height}px` }} data-dragging={dragging || undefined}>
      <div className="chat-resize-body">{children}</div>
      <div className="chat-resize-bar">
        <div
          role="separator"
          aria-orientation="horizontal"
          aria-label={label}
          aria-valuenow={height}
          aria-valuemin={minHeight}
          tabIndex={0}
          className="chat-resize-handle"
          onPointerDown={startDrag}
          onKeyDown={onKeyDown}
        >
          <span className="chat-resize-grip" aria-hidden="true" />
        </div>
        <button type="button" className="chat-resize-reset" onClick={() => commit(defaultHeight)} aria-label="Reset chat height">
          Reset
        </button>
      </div>
    </div>
  );
}
