import { useId } from "react";
import type { Locale } from "../types";

interface WaxSealSvgProps {
  locale?: Locale;
  size?: number;
  withRibbons?: boolean;
  compact?: boolean;
  className?: string;
}

/**
 * Tactile 3D-feel embossed crimson-terracotta wax seal with scalloped organic rim,
 * radial specular highlight bevel, debossed gold-foil inner ring, optional satin ribbon tails,
 * and a language-agnostic sculpted golden-yellow paw print crest.
 */
export function WaxSealEmblem({
  size = 76,
  withRibbons = true,
  className = "",
}: WaxSealSvgProps) {
  const uid = useId().replace(/:/g, "");
  const h = withRibbons ? Math.round(size * 1.24) : size;
  const viewH = withRibbons ? 124 : 100;

  return (
    <svg
      viewBox={`0 0 100 ${viewH}`}
      width={size}
      height={h}
      className={`wax-seal-svg ${className}`}
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <radialGradient id={`wax-outer-${uid}`} cx="34%" cy="30%" r="72%">
          <stop offset="0%" stopColor="#E5614A" />
          <stop offset="44%" stopColor="#B83226" />
          <stop offset="82%" stopColor="#851D16" />
          <stop offset="100%" stopColor="#5D100C" />
        </radialGradient>
        <radialGradient id={`wax-dish-${uid}`} cx="62%" cy="66%" r="68%">
          <stop offset="0%" stopColor="#CF4635" />
          <stop offset="68%" stopColor="#97221A" />
          <stop offset="100%" stopColor="#6A1410" />
        </radialGradient>
        <linearGradient id={`wax-gold-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#FFF5D6" />
          <stop offset="45%" stopColor="#E6BA63" />
          <stop offset="100%" stopColor="#A67122" />
        </linearGradient>
        <linearGradient
          id={`wax-paw-gold-${uid}`}
          gradientUnits="userSpaceOnUse"
          x1="31"
          y1="31"
          x2="69"
          y2="69"
        >
          <stop offset="0%" stopColor="#FFF5D6" />
          <stop offset="46%" stopColor="#E6BA63" />
          <stop offset="100%" stopColor="#A67122" />
        </linearGradient>
        <linearGradient
          id={`wax-paw-rim-${uid}`}
          gradientUnits="userSpaceOnUse"
          x1="31"
          y1="31"
          x2="69"
          y2="69"
        >
          <stop offset="0%" stopColor="rgba(255, 250, 232, 0.78)" />
          <stop offset="50%" stopColor="rgba(255, 236, 184, 0.18)" />
          <stop offset="100%" stopColor="rgba(110, 68, 12, 0.52)" />
        </linearGradient>
        <linearGradient id={`wax-bevel-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="rgba(255,232,208,0.68)" />
          <stop offset="50%" stopColor="rgba(255,210,180,0.12)" />
          <stop offset="100%" stopColor="rgba(48,8,6,0.58)" />
        </linearGradient>
        <linearGradient id={`wax-ribbon-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#EED49F" />
          <stop offset="55%" stopColor="#C89339" />
          <stop offset="100%" stopColor="#94651D" />
        </linearGradient>
        <filter id={`wax-shadow-${uid}`} x="-20%" y="-20%" width="140%" height="145%">
          <feDropShadow dx="0" dy="3" stdDeviation="3.2" floodColor="#3A110C" floodOpacity="0.32" />
        </filter>
        <filter id={`wax-paw-shadow-${uid}`} x="-25%" y="-25%" width="150%" height="155%">
          <feDropShadow dx="0.6" dy="1.4" stdDeviation="1.15" floodColor="#3B0805" floodOpacity="0.62" />
        </filter>
      </defs>

      {withRibbons && (
        <g opacity="0.96">
          <path
            d="M36 66 L50 66 L41 120 L32 112 L24 120 Z"
            fill={`url(#wax-ribbon-${uid})`}
          />
          <path
            d="M50 66 L64 66 L76 120 L68 112 L59 120 Z"
            fill={`url(#wax-ribbon-${uid})`}
          />
          <line x1="34" y1="74" x2="29" y2="113" stroke="rgba(255,248,230,0.48)" strokeWidth="1" />
          <line x1="66" y1="74" x2="71" y2="113" stroke="rgba(255,248,230,0.48)" strokeWidth="1" />
        </g>
      )}

      {/* Organic scalloped wax seal disc */}
      <g filter={`url(#wax-shadow-${uid})`}>
        <path
          d="M50 5 C55 4, 60 8, 66 8 C72 8, 76 13, 81 17 C86 21, 90 26, 91 33 C92 39, 95 44, 94 50 C95 56, 92 62, 90 68 C88 74, 84 80, 79 84 C74 88, 69 92, 62 92 C56 93, 55 96, 50 95 C44 96, 40 93, 34 92 C28 90, 22 87, 18 82 C13 77, 9 72, 8 65 C7 59, 4 55, 6 49 C5 43, 8 37, 10 31 C12 25, 16 19, 21 15 C26 11, 32 8, 38 7 C43 7, 45 4, 50 5 Z"
          fill={`url(#wax-outer-${uid})`}
          stroke={`url(#wax-bevel-${uid})`}
          strokeWidth="2.4"
        />
      </g>

      {/* Debossed inner dish + double gold foil ring */}
      <circle
        cx="50"
        cy="50"
        r="34"
        fill={`url(#wax-dish-${uid})`}
        stroke={`url(#wax-gold-${uid})`}
        strokeWidth="2.4"
      />
      <circle
        cx="50"
        cy="50"
        r="29"
        fill="none"
        stroke="rgba(255, 240, 198, 0.56)"
        strokeWidth="1"
        strokeDasharray="2.2 3.2"
      />

      {/* Sculpted 3D-feel embossed golden-yellow paw print (1 main pad + 4 plump angled toe beans) */}
      <g transform="translate(0.7 1.45)" fill="rgba(54, 9, 6, 0.52)">
        <ellipse cx="34.2" cy="47.2" rx="4.0" ry="5.6" transform="rotate(-30 34.2 47.2)" />
        <ellipse cx="43.8" cy="38.8" rx="4.4" ry="6.0" transform="rotate(-12 43.8 38.8)" />
        <ellipse cx="56.2" cy="38.8" rx="4.4" ry="6.0" transform="rotate(12 56.2 38.8)" />
        <ellipse cx="65.8" cy="47.2" rx="4.0" ry="5.6" transform="rotate(30 65.8 47.2)" />
        <path d="M50 47.8 C56.8 47.8, 64 54.4, 64 60.6 C64 66.0, 59.2 68.2, 54.8 66.4 C52.5 65.4, 51.3 64.9, 50 64.9 C48.7 64.9, 47.5 65.4, 45.2 66.4 C40.8 68.2, 36 66.0, 36 60.6 C36 54.4, 43.2 47.8, 50 47.8 Z" />
      </g>
      <g
        filter={`url(#wax-paw-shadow-${uid})`}
        fill={`url(#wax-paw-gold-${uid})`}
        stroke={`url(#wax-paw-rim-${uid})`}
        strokeWidth="0.75"
        strokeLinejoin="round"
      >
        <ellipse cx="34.2" cy="47.2" rx="4.0" ry="5.6" transform="rotate(-30 34.2 47.2)" />
        <ellipse cx="43.8" cy="38.8" rx="4.4" ry="6.0" transform="rotate(-12 43.8 38.8)" />
        <ellipse cx="56.2" cy="38.8" rx="4.4" ry="6.0" transform="rotate(12 56.2 38.8)" />
        <ellipse cx="65.8" cy="47.2" rx="4.0" ry="5.6" transform="rotate(30 65.8 47.2)" />
        <path d="M50 47.8 C56.8 47.8, 64 54.4, 64 60.6 C64 66.0, 59.2 68.2, 54.8 66.4 C52.5 65.4, 51.3 64.9, 50 64.9 C48.7 64.9, 47.5 65.4, 45.2 66.4 C40.8 68.2, 36 66.0, 36 60.6 C36 54.4, 43.2 47.8, 50 47.8 Z" />
      </g>
    </svg>
  );
}
