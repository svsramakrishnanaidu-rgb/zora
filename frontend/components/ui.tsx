"use client";

import { useEffect, useRef } from "react";

export function cn(...values: (string | false | null | undefined)[]): string {
  return values.filter(Boolean).join(" ");
}

type ButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "ghost" | "danger" | "gold";
  size?: "sm" | "md" | "lg";
};

const variants: Record<NonNullable<ButtonProps["variant"]>, string> = {
  primary: "z-btn z-btn-primary",
  secondary: "z-btn z-btn-secondary",
  ghost: "z-btn z-btn-ghost",
  danger: "z-btn z-btn-danger",
  gold: "z-btn z-btn-gold",
};

const sizes: Record<NonNullable<ButtonProps["size"]>, string> = {
  sm: "px-3 py-2 text-sm rounded-[10px]",
  md: "px-4 py-2.5 text-sm rounded-xl",
  lg: "px-5 py-3 text-base rounded-xl",
};

export function Button({ variant = "primary", size = "md", className, ...props }: ButtonProps) {
  return (
    <button
      type="button"
      {...props}
      className={cn(
        "inline-flex items-center justify-center gap-2 font-bold disabled:cursor-not-allowed",
        variants[variant],
        sizes[size],
        className,
      )}
    />
  );
}

export function Panel({
  className,
  children,
  as: Tag = "section",
  ...props
}: React.HTMLAttributes<HTMLElement> & { as?: "section" | "div" | "article" | "aside" }) {
  return (
    <Tag {...props} className={cn("z-panel rounded-2xl", className)}>
      {children}
    </Tag>
  );
}

export function Badge({
  children,
  tone = "neutral",
  className,
}: {
  children: React.ReactNode;
  tone?: "neutral" | "electric" | "gold" | "mint" | "violet" | "crimson";
  className?: string;
}) {
  const tones = {
    neutral: "z-badge-neutral",
    electric: "z-badge-electric",
    gold: "z-badge-gold",
    mint: "z-badge-mint",
    violet: "z-badge-violet",
    crimson: "z-badge-crimson",
  } as const;
  return (
    <span
      className={cn(
        "z-badge inline-flex items-center gap-1 border px-2 py-0.5 text-xs",
        tones[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

export function Meter({
  value,
  max,
  label,
  tone = "electric",
}: {
  value: number;
  max: number;
  label?: string;
  tone?: "electric" | "gold" | "mint" | "violet";
}) {
  const pct = max > 0 ? Math.min(100, Math.max(0, (value / max) * 100)) : 0;
  const colors = {
    electric: "z-meter-fill",
    gold: "z-meter-fill z-meter-fill--gold",
    mint: "z-meter-fill z-meter-fill--mint",
    violet: "z-meter-fill z-meter-fill--violet",
  } as const;
  return (
    <div className="w-full">
      {label ? <div className="mb-1 flex justify-between text-xs text-dim">{label}</div> : null}
      <div
        className="z-meter h-2.5 w-full overflow-hidden rounded-full"
        role="progressbar"
        aria-valuenow={Math.round(pct)}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={label ?? "progress"}
      >
        <div
          className={cn("h-full rounded-full transition-[width] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]", colors[tone])}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

export function Modal({
  open,
  onClose,
  title,
  children,
  width = "max-w-xl",
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  width?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
      if (event.key === "Tab" && ref.current) {
        const focusable = ref.current.querySelectorAll<HTMLElement>(
          'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
        );
        if (focusable.length === 0) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        } else if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        }
      }
    };
    document.addEventListener("keydown", onKey);
    const previous = document.activeElement as HTMLElement | null;
    ref.current?.querySelector<HTMLElement>("button, input, select")?.focus();
    return () => {
      document.removeEventListener("keydown", onKey);
      previous?.focus();
    };
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-0 sm:items-center sm:p-6" role="presentation">
      <div className="absolute inset-0" onClick={onClose} aria-hidden="true" />
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={cn("z-modal relative z-10 w-full rounded-t-2xl border p-6 shadow-2xl sm:rounded-2xl", width)}
      >
        <div className="mb-4 flex items-center justify-between gap-4">
          <h2 className="heading-6">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            className="z-modal-close rounded-lg border px-2 py-1 text-sm text-muted transition-colors duration-300 hover:text-ink"
            aria-label="Close dialog"
          >
            Esc
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function Toggle({
  checked,
  onChange,
  label,
  description,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  description?: string;
}) {
  return (
    <label className="flex cursor-pointer items-start justify-between gap-4 rounded-xl border border-line-soft bg-abyss p-4">
      <span>
        <span className="title-3 block text-ink">{label}</span>
        {description ? <span className="caption-2 mt-1 block text-muted">{description}</span> : null}
      </span>
      <span className="relative mt-1 inline-flex shrink-0">
        <input
          type="checkbox"
          checked={checked}
          onChange={(event) => onChange(event.target.checked)}
          className="peer sr-only"
        />
        <span className="h-6 w-11 rounded-full border border-line bg-panel-2 transition-colors duration-300 peer-checked:border-electric peer-checked:bg-electric/30 peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-cyan" />
        <span className="pointer-events-none absolute top-1 left-1 h-4 w-4 rounded-full bg-muted transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] peer-checked:translate-x-5 peer-checked:bg-cyan" />
      </span>
    </label>
  );
}

export function SectionTitle({
  eyebrow,
  title,
  description,
  right,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  right?: React.ReactNode;
}) {
  return (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
      <div>
        {eyebrow ? <div className="caption-4 mb-1 tracking-[0.14em] text-dim uppercase">{eyebrow}</div> : null}
        <h2 className="heading-5">{title}</h2>
        {description ? <p className="body-6 mt-1 max-w-[680px] text-muted">{description}</p> : null}
      </div>
      {right}
    </div>
  );
}

export function Input({ className, ...props }: React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      {...props}
      className={cn(
        "z-input w-full rounded-xl px-3 py-2.5 text-sm focus:outline-none",
        className,
      )}
    />
  );
}

export function Textarea({ className, ...props }: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      {...props}
      className={cn(
        "z-input w-full rounded-xl px-3 py-2.5 text-sm focus:outline-none",
        className,
      )}
    />
  );
}

export function Select({ className, children, ...props }: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      {...props}
      className={cn("z-input rounded-lg px-2 py-1.5 text-sm focus:outline-none", className)}
    >
      {children}
    </select>
  );
}
