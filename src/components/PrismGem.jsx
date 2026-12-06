import React, { useId } from 'react';

/**
 * Prism Faceted Gem SVG Avatar
 * - Exact hexagonal faceted obsidian geometry (viewBox="0 0 100 100")
 * - Supports 4 eye states: 'idle' (| |), 'active' (> <), 'thinking' (pulse), 'off_topic' (?)
 * - Exposes eyeGroupRef for 60fps zero-rerender lerped cursor tracking
 */
export default function PrismGem({
  size = 68,
  eyeState = 'idle',
  isBlinking = false,
  eyeGroupRef = null,
  className = ''
}) {
  const uid = useId().replace(/:/g, '');
  const shellGradId = `prism-shell-${uid}`;
  const eyeGlowId = `prism-eye-glow-${uid}`;

  return (
    <div
      className={`relative inline-flex items-center justify-center select-none ${className}`}
      style={{ width: size, height: size }}
    >
      {/* Diffused dark/crimson ambient shadow underneath; surges ONLY on direct hover */}
      <div
        aria-hidden="true"
        className="prism-gem-glow pointer-events-none absolute inset-1 rounded-full"
      />

      <svg
        width={size}
        height={size}
        viewBox="0 0 100 100"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="relative z-10 overflow-visible"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={shellGradId} x1="12" y1="8" x2="88" y2="92" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#18181f" />
            <stop offset="100%" stopColor="#09090d" />
          </linearGradient>

          <filter id={eyeGlowId} x="-40%" y="-40%" width="180%" height="180%">
            <feDropShadow dx="0" dy="0" stdDeviation="2.2" floodColor="#ffffff" floodOpacity="0.85" />
          </filter>
        </defs>

        {/* Outer Hexagonal Shell */}
        <polygon
          points="50,8 88,30 88,70 50,92 12,70 12,30"
          fill={`url(#${shellGradId})`}
          stroke="rgba(255,255,255,0.22)"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />

        {/* Top-Left Specular Highlight Facet */}
        <polygon
          points="12,30 50,8 50,24 26,38"
          fill="rgba(255,255,255,0.12)"
        />

        {/* Top-Right Emerald Refraction Facet */}
        <polygon
          points="50,8 88,30 74,38 50,24"
          fill="rgba(16,185,129,0.20)"
          stroke="rgba(16,185,129,0.45)"
          strokeWidth="1"
          strokeLinejoin="round"
        />

        {/* Bottom-Left Crimson Refraction Facet */}
        <polygon
          points="12,70 50,92 50,76 26,62"
          fill="rgba(239,68,68,0.22)"
          stroke="rgba(239,68,68,0.45)"
          strokeWidth="1"
          strokeLinejoin="round"
        />

        {/* Subtle Bevel Lines Connecting Outer & Inner Vertices */}
        <g stroke="rgba(255,255,255,0.16)" strokeWidth="1">
          <line x1="50" y1="8" x2="50" y2="24" />
          <line x1="88" y1="30" x2="74" y2="38" />
          <line x1="88" y1="70" x2="74" y2="62" />
          <line x1="50" y1="92" x2="50" y2="76" />
          <line x1="12" y1="70" x2="26" y2="62" />
          <line x1="12" y1="30" x2="26" y2="38" />
        </g>

        {/* Inner Center Hexagon Facet */}
        <polygon
          points="50,24 74,38 74,62 50,76 26,62 26,38"
          fill="#0d0d12"
          stroke="rgba(255,255,255,0.2)"
          strokeWidth="1.2"
          strokeLinejoin="round"
        />

        {/* Expressive Eyes Group (clamped ±5px via eyeGroupRef) */}
        <g ref={eyeGroupRef} filter={`url(#${eyeGlowId})`}>
          {eyeState === 'active' && (
            <g stroke="#ffffff" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" fill="none">
              <polyline points="37,45 43,50 37,55" />
              <polyline points="63,45 57,50 63,55" />
            </g>
          )}

          {eyeState === 'off_topic' && (
            <text
              x="50"
              y="57.5"
              textAnchor="middle"
              fill="#ffffff"
              fontSize="22"
              fontWeight="800"
              fontFamily="'JetBrains Mono', monospace"
            >
              ?
            </text>
          )}

          {(eyeState === 'idle' || eyeState === 'thinking') && (
            <g className={eyeState === 'thinking' ? 'prism-eyes-thinking' : ''}>
              <rect
                x="39"
                y={isBlinking ? 49 : 42}
                width="6"
                height={isBlinking ? 2 : 16}
                rx={isBlinking ? 1 : 3}
                fill="#ffffff"
                className="transition-all duration-100"
              />
              <rect
                x="55"
                y={isBlinking ? 49 : 42}
                width="6"
                height={isBlinking ? 2 : 16}
                rx={isBlinking ? 1 : 3}
                fill="#ffffff"
                className="transition-all duration-100"
              />
            </g>
          )}
        </g>
      </svg>
    </div>
  );
}
