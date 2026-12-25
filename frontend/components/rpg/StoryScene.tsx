/** Original vector scene art for chapters. No external asset is needed. */
export function StoryScene({ variant, accent = "#22d3ee", label }: { variant: number; accent?: string; label: string }) {
  const mode = ((variant - 1) % 3 + 3) % 3;
  return (
    <svg viewBox="0 0 320 200" role="img" aria-label={label} className="h-full w-full">
      <title>{label}</title>
      <defs>
        <linearGradient id={`sky-${variant}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#0b1222" />
          <stop offset="100%" stopColor="#111c31" />
        </linearGradient>
        <radialGradient id={`glow-${variant}`}>
          <stop offset="0%" stopColor={accent} stopOpacity="0.55" />
          <stop offset="100%" stopColor={accent} stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="320" height="200" fill={`url(#sky-${variant})`} />
      <circle cx={mode === 0 ? 210 : mode === 1 ? 90 : 160} cy="70" r="90" fill={`url(#glow-${variant})`} />

      {mode === 0 ? (
        <g>
          {[40, 90, 140, 190, 240, 285].map((x, index) => (
            <g key={x}>
              <rect x={x - 7} y={200 - 70 - (index % 3) * 22} width="14" height={70 + (index % 3) * 22} rx="3" fill="#0f1c33" stroke={accent} strokeOpacity="0.45" />
              <rect x={x - 3} y={200 - 62 - (index % 3) * 22} width="6" height="8" fill={accent} opacity="0.7" />
            </g>
          ))}
          <path d="M0 160 Q80 150 160 162 T320 156 L320 200 L0 200 Z" fill="#071020" />
          <path d="M0 176 Q80 166 160 178 T320 172" stroke={accent} strokeOpacity="0.3" fill="none" />
        </g>
      ) : null}

      {mode === 1 ? (
        <g>
          {[30, 80, 250, 295].map((x, index) => (
            <g key={x}>
              <rect x={x} y={160 - index * 6} width="8" height={44 + index * 6} rx="3" fill="#1f2a16" />
              <circle cx={x + 4} cy={120 - index * 8} r={22 + (index % 2) * 10} fill="#1c3813" opacity="0.9" />
            </g>
          ))}
          {[110, 160, 210].map((x, index) => (
            <g key={x} opacity={0.85 - index * 0.12}>
              <rect x={x} y={64 + index * 10} width="42" height="54" rx="4" fill="#16222f" stroke={accent} strokeOpacity="0.4" />
              <path d={`M${x + 6} ${78 + index * 10} H${x + 36} M${x + 6} ${88 + index * 10} H${x + 30} M${x + 6} ${98 + index * 10} H${x + 34}`} stroke={accent} strokeOpacity="0.5" strokeWidth="2" />
            </g>
          ))}
          <path d="M0 170 Q80 158 160 170 T320 164 L320 200 L0 200 Z" fill="#0a140d" />
        </g>
      ) : null}

      {mode === 2 ? (
        <g>
          <path d="M0 178 Q60 150 120 170 T240 160 T320 176 L320 200 L0 200 Z" fill="#0b1322" />
          <path d="M60 174 Q90 120 130 150 Q160 172 190 140 Q220 112 260 174" stroke="#22304d" strokeWidth="10" fill="none" strokeLinecap="round" />
          <path d="M60 174 Q90 130 130 152" stroke={accent} strokeOpacity="0.6" strokeWidth="2" fill="none" />
          <path d="M190 146 Q220 120 260 172" stroke={accent} strokeOpacity="0.35" strokeWidth="2" fill="none" />
          <g opacity="0.5">
            <path d="M220 60 L262 60 L284 96 L262 132 L220 132 L198 96 Z" fill="#0f1a2d" stroke={accent} strokeOpacity="0.5" />
            <path d="M226 70 H256" stroke={accent} strokeOpacity="0.4" />
          </g>
          <circle cx="66" cy="150" r="6" fill={accent} opacity="0.9" />
        </g>
      ) : null}
    </svg>
  );
}
