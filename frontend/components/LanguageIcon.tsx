"use client";

import type { CSSProperties } from "react";

const COLORS: Record<string, { bg: string; fg: string; label: string }> = {
  C: { bg: "#5C6BC0", fg: "#FFFFFF", label: "C" },
  CPP: { bg: "#00599C", fg: "#FFFFFF", label: "C++" },
  JAVA: { bg: "#E76F00", fg: "#FFFFFF", label: "Java" },
  PY: { bg: "#3776AB", fg: "#FFD43B", label: "Py" },
  HTML: { bg: "#E44D26", fg: "#FFFFFF", label: "5" },
  CSS: { bg: "#1572B6", fg: "#FFFFFF", label: "3" },
  JS: { bg: "#F7DF1E", fg: "#1B1B1B", label: "JS" },
  TS: { bg: "#3178C6", fg: "#FFFFFF", label: "TS" },
  PHP: { bg: "#777BB4", fg: "#FFFFFF", label: "php" },
  CS: { bg: "#68217A", fg: "#FFFFFF", label: "C#" },
  RB: { bg: "#CC342D", fg: "#FFFFFF", label: "Rb" },
  GO: { bg: "#00ADD8", fg: "#FFFFFF", label: "Go" },
  RS: { bg: "#CE4A24", fg: "#FFFFFF", label: "Rs" },
  KT: { bg: "#7F52FF", fg: "#FFFFFF", label: "Kt" },
  SQL: { bg: "#45E8F2", fg: "#0D101E", label: "SQL" },
  LAB: { bg: "#BB86FC", fg: "#1B1428", label: "LAB" },
};

export function LanguageIcon({
  track,
  size = 40,
  className,
  style,
}: {
  track: string;
  size?: number;
  className?: string;
  style?: CSSProperties;
}) {
  const meta = COLORS[track] ?? { bg: "#2B2F47", fg: "#F7F7FF", label: track.slice(0, 3) };
  const short = track === "HTML" || track === "CSS" ? meta.label : track === "PY" || track === "PHP" || track === "JS" || track === "TS" || track === "GO" || track === "RB" || track === "RS" || track === "KT" ? meta.label : meta.label;
  return (
    <span
      className={`inline-grid shrink-0 place-items-center rounded-[10px] font-extrabold shadow-[inset_0_0_0_1px_rgba(255,255,255,0.14)] ${className ?? ""}`}
      style={{
        width: size,
        height: size,
        background: meta.bg,
        color: meta.fg,
        fontSize: Math.max(10, Math.round(size * (short.length > 2 ? 0.3 : 0.36))),
        ...style,
      }}
      aria-hidden="true"
      data-language={track}
    >
      {short}
    </span>
  );
}

export function trackFromInput(value: string): string {
  if (value.startsWith("LAB-")) return "LAB";
  return value.split("-")[0] || "LAB";
}
