"use client";

import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { ZORA_ASSETS } from "@/packages/shared/assets";

export function ZeoLauncher({ onOpen, priority = "high" }: { onOpen: () => void; priority?: "high" | "low" }) {
  const buttonRef = useRef<HTMLButtonElement>(null);
  const dragRef = useRef<{ startX: number; startY: number; originX: number; originY: number } | null>(null);
  const movedRef = useRef(false);
  const suppressClickRef = useRef(false);
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem("zora.zeo.pos");
      if (!raw) return;
      const parsed = JSON.parse(raw) as { x?: number; y?: number };
      if (typeof parsed.x === "number" && typeof parsed.y === "number") {
        setPos({
          x: Math.min(Math.max(4, parsed.x), Math.max(4, window.innerWidth - 130)),
          y: Math.min(Math.max(4, parsed.y), Math.max(4, window.innerHeight - 130)),
        });
      }
    } catch {
      /* default bottom-right position */
    }
  }, []);

  const savePos = (next: { x: number; y: number }) => {
    setPos(next);
    try {
      window.localStorage.setItem("zora.zeo.pos", JSON.stringify(next));
    } catch {
      /* position still applies for this visit */
    }
  };

  const onPointerDown = (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (event.button !== 0) return;
    const rect = buttonRef.current?.getBoundingClientRect();
    if (!rect) return;
    dragRef.current = { startX: event.clientX, startY: event.clientY, originX: rect.left, originY: rect.top };
    movedRef.current = false;
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const onPointerMove = (event: ReactPointerEvent<HTMLButtonElement>) => {
    const drag = dragRef.current;
    if (!drag) return;
    const dx = event.clientX - drag.startX;
    const dy = event.clientY - drag.startY;
    if (!movedRef.current && Math.hypot(dx, dy) < 5) return;
    movedRef.current = true;
    const width = buttonRef.current?.offsetWidth ?? 108;
    const height = buttonRef.current?.offsetHeight ?? 108;
    setPos({
      x: Math.min(Math.max(4, drag.originX + dx), Math.max(4, window.innerWidth - width - 4)),
      y: Math.min(Math.max(4, drag.originY + dy), Math.max(4, window.innerHeight - height - 4)),
    });
  };

  const onPointerUp = () => {
    if (dragRef.current && movedRef.current) {
      suppressClickRef.current = true;
      if (pos) savePos(pos);
    }
    dragRef.current = null;
  };

  return (
    <button
      ref={buttonRef}
      type="button"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onClick={() => {
        if (suppressClickRef.current) {
          suppressClickRef.current = false;
          return;
        }
        onOpen();
      }}
      aria-label="Open Professor Zora, the AI mentor"
      title="Ask Zora (Ctrl+J). Drag to move."
      className="zeo-launcher group fixed z-40 flex touch-none items-end gap-1.5 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#45E8F2]"
      style={pos ? { left: pos.x, top: pos.y, right: "auto", bottom: "auto" } : { right: 16, bottom: 16 }}
    >
      <span className="mb-9 rounded-2xl rounded-br-md border border-[#E4CEFF]/60 bg-[#D9B8FF] px-3.5 py-2 text-sm font-extrabold text-[#1B1428] shadow-[0_10px_28px_-12px_rgba(187,134,252,0.9)] transition-transform duration-200 group-hover:-translate-y-0.5" aria-hidden="true">
        Ask Zora
      </span>
      <picture>
        <source type="image/avif" srcSet="/assets/zora/Mascot/professor-zora-224.avif" />
        <img
          src={ZORA_ASSETS.professorZoraSmall.webp}
          alt=""
          width={112}
          height={112}
          fetchPriority={priority}
          decoding="async"
          draggable={false}
          className="h-[96px] w-[96px] select-none object-contain drop-shadow-[0_14px_26px_rgba(0,0,0,0.55)] transition-transform duration-200 group-hover:-translate-y-1 sm:h-[112px] sm:w-[112px]"
        />
      </picture>
    </button>
  );
}
