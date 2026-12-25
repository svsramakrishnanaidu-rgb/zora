import type { AvatarConfig } from "@/packages/shared/types";

export const SKIN_TONES = ["#f2d3b3", "#d9a77c", "#b07a52", "#7d4f33", "#4a2c1c", "#e8b98f"];
export const HAIR_STYLES = ["Short", "Long", "Braids", "Crest", "Hood", "Bald"];
export const HAIR_COLOURS = ["#1f2937", "#6b3f1d", "#b45309", "#e5e7eb", "#7c3aed", "#0ea5e9"];
export const EYE_COLOURS = ["#0ea5e9", "#22c55e", "#f59e0b", "#f43f5e", "#a855f7", "#e5e7eb"];
export const OUTFITS = ["Warden coat", "Artificer robe", "Keeper wrap", "Artisan mail", "Plain tunic", "Star cloak"];
export const ACCESSORIES = ["None", "Circlet", "Goggles", "Scarf", "Horn band", "Lantern pin"];
export const AURAS = ["None", "Mint", "Cyan", "Violet", "Gold", "Crimson"];

const AURA_COLOURS = ["transparent", "#34d399", "#22d3ee", "#a78bfa", "#fbbf24", "#f43f5e"];
const OUTFIT_COLOURS = ["#1d4ed8", "#7c3aed", "#0f766e", "#b45309", "#334155", "#0f172a"];

export function Avatar({ config, size = 120, label = "Player avatar" }: { config: AvatarConfig; size?: number; label?: string }) {
  const skin = SKIN_TONES[config.skin % SKIN_TONES.length];
  const hair = HAIR_COLOURS[config.hairColor % HAIR_COLOURS.length];
  const eyes = EYE_COLOURS[config.eyes % EYE_COLOURS.length];
  const outfit = OUTFIT_COLOURS[config.outfit % OUTFIT_COLOURS.length];
  const aura = AURA_COLOURS[config.aura % AURA_COLOURS.length];
  const style = config.hair % HAIR_STYLES.length;

  return (
    <svg viewBox="0 0 120 140" width={size} height={(size * 140) / 120} role="img" aria-label={label}>
      <title>{label}</title>
      <defs>
        <radialGradient id={`aura-${config.aura}`}>
          <stop offset="0%" stopColor={aura} stopOpacity="0.55" />
          <stop offset="100%" stopColor={aura} stopOpacity="0" />
        </radialGradient>
      </defs>
      {config.aura > 0 ? <circle cx="60" cy="66" r="58" fill={`url(#aura-${config.aura})`} /> : null}

      {/* cloak */}
      <path d="M24 132 C24 100 38 88 60 88 C82 88 96 100 96 132 Z" fill={outfit} opacity="0.95" />
      <path d="M24 132 C24 112 32 100 44 94" stroke="#0f172a" strokeOpacity="0.35" strokeWidth="2" fill="none" />

      {/* neck and head */}
      <rect x="53" y="66" width="14" height="12" rx="4" fill={skin} />
      <ellipse cx="60" cy="48" rx="23" ry="25" fill={skin} />

      {/* hair */}
      {style === 0 ? <path d="M37 44 C37 24 48 16 60 16 C72 16 83 24 83 44 C79 33 70 28 60 28 C50 28 41 33 37 44 Z" fill={hair} /> : null}
      {style === 1 ? <path d="M35 52 C35 20 48 14 60 14 C74 14 85 22 85 56 L78 56 C78 36 70 30 60 30 C50 30 42 36 42 56 Z" fill={hair} /> : null}
      {style === 2 ? (
        <g fill={hair}>
          <path d="M37 44 C37 24 48 16 60 16 C72 16 83 24 83 44 C79 33 70 28 60 28 C50 28 41 33 37 44 Z" />
          <rect x="33" y="42" width="5" height="22" rx="2.5" />
          <rect x="82" y="42" width="5" height="22" rx="2.5" />
        </g>
      ) : null}
      {style === 3 ? <path d="M38 40 L48 20 L56 32 L60 12 L64 32 L72 20 L82 40 Z" fill={hair} /> : null}
      {style === 4 ? <path d="M31 60 C31 24 44 14 60 14 C76 14 89 24 89 60 L80 60 C80 36 72 28 60 28 C48 28 40 36 40 60 Z" fill={hair} /> : null}

      {/* eyes */}
      <ellipse cx="51" cy="48" rx="4" ry="3.2" fill="#f8fafc" />
      <ellipse cx="69" cy="48" rx="4" ry="3.2" fill="#f8fafc" />
      <circle cx="51" cy="48" r="2.1" fill={eyes} />
      <circle cx="69" cy="48" r="2.1" fill={eyes} />
      <path d="M52 57 Q60 62 68 57" stroke="#7f1d1d" strokeOpacity="0.5" strokeWidth="1.6" fill="none" strokeLinecap="round" />

      {/* accessories */}
      {config.accessory % ACCESSORIES.length === 1 ? <path d="M39 30 L60 22 L81 30" stroke="#fbbf24" strokeWidth="2.4" fill="none" /> : null}
      {config.accessory % ACCESSORIES.length === 2 ? <g stroke="#22d3ee" strokeWidth="2" fill="none"><circle cx="51" cy="48" r="6" /><circle cx="69" cy="48" r="6" /><path d="M57 48 L63 48" /></g> : null}
      {config.accessory % ACCESSORIES.length === 3 ? <path d="M42 72 Q60 82 78 72 L78 78 Q60 88 42 78 Z" fill="#f43f5e" /> : null}
      {config.accessory % ACCESSORIES.length === 4 ? <g fill="#e5e7eb"><path d="M37 34 L31 18 L43 27 Z" /><path d="M83 34 L89 18 L77 27 Z" /></g> : null}
      {config.accessory % ACCESSORIES.length === 5 ? <g><circle cx="76" cy="86" r="4" fill="#fbbf24" /><circle cx="76" cy="86" r="7" fill="#fbbf24" opacity="0.25" /></g> : null}

      {/* outfit trim */}
      <path d="M46 96 L60 108 L74 96" stroke="#f8fafc" strokeOpacity="0.5" strokeWidth="2" fill="none" />
      <rect x="52" y="112" width="16" height="10" rx="2" fill="#0f172a" opacity="0.45" />
    </svg>
  );
}

export const EMBLEMS = [
  { rank: "E", name: "Unmarked", rings: 1 },
  { rank: "D", name: "Apprentice Sigil", rings: 2 },
  { rank: "C", name: "Steel Sigil", rings: 3 },
  { rank: "B", name: "Azure Sigil", rings: 4 },
  { rank: "A", name: "Ember Crest", rings: 5 },
  { rank: "S", name: "Star Crest", rings: 6 },
  { rank: "SS", name: "Sovereign Crest", rings: 7 },
  { rank: "SSS", name: "Sovereign Crown", rings: 8 },
];

export function Emblem({ rank, size = 88 }: { rank: string; size?: number }) {
  const index = Math.max(0, EMBLEMS.findIndex((item) => item.rank === rank));
  const emblem = EMBLEMS[index] ?? EMBLEMS[0];
  const colour = ["#94a3b8", "#38bdf8", "#22d3ee", "#34d399", "#fbbf24", "#f97316", "#e879f9", "#fde68a"][index] ?? "#94a3b8";
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} role="img" aria-label={`${emblem.name} emblem`}>
      <title>{emblem.name}</title>
      <defs>
        <radialGradient id={`emb-${index}`}>
          <stop offset="0%" stopColor={colour} stopOpacity="0.4" />
          <stop offset="100%" stopColor={colour} stopOpacity="0.05" />
        </radialGradient>
      </defs>
      <circle cx="50" cy="50" r="46" fill={`url(#emb-${index})`} stroke={colour} strokeWidth="1.5" />
      {Array.from({ length: emblem.rings }).map((_, ring) => (
        <circle key={ring} cx="50" cy="50" r={16 + ring * 3.4} fill="none" stroke={colour} strokeOpacity={0.25 + ring * 0.06} strokeWidth="0.9" />
      ))}
      <path d="M50 24 L58 44 L80 50 L58 56 L50 76 L42 56 L20 50 L42 44 Z" fill={colour} fillOpacity="0.85" />
      <text x="50" y="95" textAnchor="middle" fill="#cbd5e1" fontSize="8" fontFamily="monospace">
        {emblem.rank}
      </text>
    </svg>
  );
}

export function Creature({ kind, size = 72 }: { kind: "null" | "scribe" | "beast" | "knot" | "variant"; size?: number }) {
  const colours: Record<string, [string, string]> = {
    null: ["#64748b", "#1e293b"],
    scribe: ["#65a30d", "#1a2e05"],
    beast: ["#f97316", "#431407"],
    knot: ["#c084fc", "#3b0764"],
    variant: ["#fbbf24", "#451a03"],
  };
  const [front, back] = colours[kind];
  return (
    <svg viewBox="0 0 80 80" width={size} height={size} role="img" aria-label={`${kind} creature`}>
      <title>{kind} creature</title>
      <path d="M10 60 Q4 32 22 20 Q40 8 58 20 Q76 32 70 60 Q52 70 40 66 Q28 70 10 60 Z" fill={back} />
      <path d="M18 52 Q16 34 28 27 Q40 20 52 27 Q64 34 62 52 Q50 59 40 56 Q30 59 18 52 Z" fill={front} fillOpacity="0.75" />
      <circle cx="32" cy="42" r="4" fill="#f8fafc" />
      <circle cx="48" cy="42" r="4" fill="#f8fafc" />
      <circle cx="32" cy="42" r="1.8" fill="#0f172a" />
      <circle cx="48" cy="42" r="1.8" fill="#0f172a" />
      <path d="M28 20 L24 8 L34 16 M52 20 L56 8 L46 16" fill={front} />
      <path d="M34 54 Q40 50 46 54" stroke="#0f172a" strokeWidth="1.6" fill="none" />
    </svg>
  );
}

export function Companion({ kind, size = 56 }: { kind: string; size?: number }) {
  const colour = kind.includes("owl") ? "#c084fc" : kind.includes("fox") ? "#fdba74" : "#facc15";
  return (
    <svg viewBox="0 0 60 60" width={size} height={size} role="img" aria-label="Companion">
      <title>Companion: {kind}</title>
      <circle cx="30" cy="26" r="14" fill={colour} fillOpacity="0.85" />
      <path d="M18 16 L14 6 L24 12 M42 16 L46 6 L36 12" fill={colour} />
      <circle cx="24" cy="24" r="2.4" fill="#0f172a" />
      <circle cx="36" cy="24" r="2.4" fill="#0f172a" />
      <path d="M26 44 Q30 50 34 44" stroke={colour} strokeWidth="2" fill="none" />
      <path d="M30 40 L30 46" stroke={colour} strokeWidth="2" />
    </svg>
  );
}
