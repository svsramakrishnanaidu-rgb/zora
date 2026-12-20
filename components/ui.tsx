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
  primary:
    "bg-[#BB86FC] text-[#1B1428] border border-[#BB86FC] hover:bg-[#D9B8FF] hover:border-[#D9B8FF] active:translate-y-px disabled:bg-[#3A3352] disabled:text-[#8B84A8] disabled:border-[#3A3352]",
  secondary:
    "bg-[#22263C] text-ink border border-[#454961] hover:bg-[#2C314B] hover:border-[#BB86FC]/60 active:translate-y-px disabled:text-dim",
  ghost: "bg-transparent text-muted border border-transparent hover:text-ink hover:bg-[#22263C]",
  danger: "bg-[#FF647C] text-white border border-[#FF647C] hover:bg-[#ff7b90] active:translate-y-px",
  gold: "bg-[#FF914D] text-[#241203] border border-[#FF914D] hover:bg-[#FFB27F] active:translate-y-px",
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
        "inline-flex items-center justify-center gap-2 font-bold transition-all duration-200 ease-out disabled:cursor-not-allowed",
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
    <Tag {...props} className={cn("rounded-2xl border border-[#2D314A] bg-[#191D30] shadow-[0_10px_30px_-24px_rgba(0,0,0,0.8)]", className)}>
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
    neutral: "border-[#454961] text-[#B9BDD4] bg-[#22263C]",
    electric: "border-[#45E8F2]/40 text-[#45E8F2] bg-[#45E8F2]/10",
    gold: "border-[#FF914D]/40 text-[#FFB27F] bg-[#FF914D]/10",
    mint: "border-[#50E5A8]/40 text-[#50E5A8] bg-[#50E5A8]/10",
    violet: "border-[#BB86FC]/45 text-[#D9B8FF] bg-[#463462]/60",
    crimson: "border-[#FF647C]/45 text-[#FF9AA9] bg-[#FF647C]/10",
  } as const;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-medium",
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
    electric: "bg-gradient-to-r from-[#9B6DFF] to-[#D9B8FF]",
    gold: "bg-gradient-to-r from-[#FF914D] to-[#FFC59C]",
    mint: "bg-gradient-to-r from-[#38D39F] to-[#7BF5CD]",
    violet: "bg-gradient-to-r from-[#9B6DFF] to-[#D9B8FF]",
  } as const;
  return (
    <div className="w-full">
      {label ? <div className="mb-1 flex justify-between text-xs text-dim">{label}</div> : null}
      <div
        className="h-2.5 w-full overflow-hidden rounded-full bg-[#0D101E]"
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
        className={cn("relative z-10 w-full rounded-t-2xl border border-[#454961] bg-[#191D30] p-6 shadow-2xl sm:rounded-2xl", width)}
      >
        <div className="mb-4 flex items-center justify-between gap-4">
          <h2 className="heading-6">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-line px-2 py-1 text-sm text-muted transition-colors duration-300 hover:border-[#33507f] hover:text-ink"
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
        "w-full rounded-xl border border-[#454961] bg-[#0D101E] px-3 py-2.5 text-sm text-ink placeholder:text-[#8B90AA] focus:border-[#BB86FC] focus:outline-none",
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
        "w-full rounded-xl border border-[#454961] bg-[#0D101E] px-3 py-2.5 text-sm text-ink placeholder:text-[#8B90AA] focus:border-[#BB86FC] focus:outline-none",
        className,
      )}
    />
  );
}

export function Select({ className, children, ...props }: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      {...props}
      className={cn("rounded-lg border border-line bg-abyss px-2 py-1.5 text-sm text-ink focus:border-cyan focus:outline-none", className)}
    >
      {children}
    </select>
  );
}
