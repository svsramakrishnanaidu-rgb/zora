"use client";

/**
 * Professor Zora's mascot: a small, original shadow creature. It bobs while idle, blinks,
 * opens its eyes on hover and glows while Professor Zora is writing an answer.
 * The drawing is plain SVG, so it stays sharp at every size and needs no image file.
 */
export function ShadowChibi({
  size = 40,
  state = "idle",
  className = "",
}: {
  size?: number;
  state?: "idle" | "busy" | "happy";
  className?: string;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 96 96"
      className={`zeo-chibi ${className}`}
      data-state={state}
      role="presentation"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <radialGradient id="zeo-aura" cx="50%" cy="55%" r="50%">
          <stop offset="0%" stopColor="#8b5cf6" stopOpacity="0.55" />
          <stop offset="55%" stopColor="#3b2a86" stopOpacity="0.32" />
          <stop offset="100%" stopColor="#0b1024" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="zeo-body" x1="50%" y1="0%" x2="50%" y2="100%">
          <stop offset="0%" stopColor="#2b2350" />
          <stop offset="60%" stopColor="#171331" />
          <stop offset="100%" stopColor="#0a0818" />
        </linearGradient>
        <linearGradient id="zeo-eye" x1="50%" y1="0%" x2="50%" y2="100%">
          <stop offset="0%" stopColor="#c9fbff" />
          <stop offset="45%" stopColor="#38e8ff" />
          <stop offset="100%" stopColor="#1a86ff" />
        </linearGradient>
        <filter id="zeo-eye-glow" x="-120%" y="-120%" width="340%" height="340%">
          <feGaussianBlur stdDeviation="2.4" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      {/* Soft shadow aura */}
      <ellipse className="zeo-chibi__aura" cx="48" cy="56" rx="44" ry="38" fill="url(#zeo-aura)" />

      {/* Ground shadow */}
      <ellipse cx="48" cy="88" rx="20" ry="4.5" fill="#050310" opacity="0.55" />

      <g className="zeo-chibi__float">
        {/* Wispy shoulders */}
        <path
          d="M28 66c-6 6-7 12-4 16 2-5 5-7 9-8l-5-8Zm40 0c6 6 7 12 4 16-2-5-5-7-9-8l5-8Z"
          fill="#120e26"
          opacity="0.9"
        />
        {/* Body */}
        <path
          d="M48 58c11 0 18 6 19 15 1 6-3 10-10 10H39c-7 0-11-4-10-10 1-9 8-15 19-15Z"
          fill="url(#zeo-body)"
          stroke="#3b2f6b"
          strokeWidth="1.4"
        />
        {/* Cloak clasp */}
        <circle cx="48" cy="70" r="2.4" fill="#38e8ff" opacity="0.85" filter="url(#zeo-eye-glow)" />

        {/* Head */}
        <path
          d="M48 16c13 0 22 9 22 21 0 12-9 21-22 21S26 49 26 37c0-12 9-21 22-21Z"
          fill="url(#zeo-body)"
          stroke="#42347a"
          strokeWidth="1.6"
        />

        {/* Horns */}
        <path d="M31 22c-4-4-6-9-4-12 4 1 8 5 9 9l-5 3Z" fill="#221a44" stroke="#4b3c86" strokeWidth="1.2" />
        <path d="M65 22c4-4 6-9 4-12-4 1-8 5-9 9l5 3Z" fill="#221a44" stroke="#4b3c86" strokeWidth="1.2" />

        {/* Spiky fringe */}
        <path
          d="M30 33c2-9 9-14 18-14s16 5 18 14c-4-3-7-5-10-4-2 1 0 4-3 4-3 0-3-3-6-3s-3 4-7 4c-3 0-5-4-7-3-1 1-2 1-3 2Z"
          fill="#0d0a1e"
          opacity="0.85"
        />

        {/* Eyes */}
        <g className="zeo-chibi__eyes">
          <ellipse className="zeo-chibi__eye" cx="39" cy="39" rx="5.4" ry="7" fill="url(#zeo-eye)" filter="url(#zeo-eye-glow)" />
          <ellipse className="zeo-chibi__eye" cx="57" cy="39" rx="5.4" ry="7" fill="url(#zeo-eye)" filter="url(#zeo-eye-glow)" />
          <circle cx="39" cy="36.5" r="1.5" fill="#f4ffff" opacity="0.95" />
          <circle cx="57" cy="36.5" r="1.5" fill="#f4ffff" opacity="0.95" />
        </g>

        {/* Mouth: a small open smile, wider while Professor Zora is thinking */}
        <path className="zeo-chibi__mouth" d="M44 50c1.6 2 6.4 2 8 0" stroke="#38e8ff" strokeWidth="1.8" strokeLinecap="round" fill="none" opacity="0.9" />

        {/* Cheek sparks */}
        <circle className="zeo-chibi__spark" cx="31" cy="48" r="1.3" fill="#8b5cf6" />
        <circle className="zeo-chibi__spark" cx="65" cy="48" r="1.3" fill="#8b5cf6" />
      </g>
    </svg>
  );
}
