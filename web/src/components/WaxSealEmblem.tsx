import { useId } from "react";
import type { Locale } from "../types";

interface WaxSealSvgProps {
  locale: Locale;
  size?: number;
  withRibbons?: boolean;
  compact?: boolean;
  className?: string;
}

/**
 * Tactile 3D-feel embossed crimson-terracotta wax seal with scalloped organic rim,
 * radial specular highlight bevel, debossed gold-foil inner ring, and optional satin ribbon tails.
 */
export function WaxSealEmblem({
  locale,
  size = 76,
  withRibbons = true,
  compact = false,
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

      {/* Debossed inner dish + gold foil rim */}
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
        stroke="rgba(255, 240, 198, 0.52)"
        strokeWidth="1"
        strokeDasharray="2.2 3.2"
      />

      {/* Embossed 4-point starlight crest */}
      <path
        d="M50 26 Q50 33 57 33 Q50 33 50 40 Q50 33 43 33 Q50 33 50 26 Z"
        fill={`url(#wax-gold-${uid})`}
      />

      {/* Gold-foil text & heart */}
      {compact ? (
        <>
          <text
            x="50"
            y="56"
            textAnchor="middle"
            fill={`url(#wax-gold-${uid})`}
            fontSize={locale === "zh" ? "11.5" : "9.4"}
            fontWeight="700"
            fontFamily="'Fraunces', Georgia, serif"
          >
            {locale === "zh" ? "鎏金守护" : "GUARDIAN"}
          </text>
          <text x="50" y="71" textAnchor="middle" fill={`url(#wax-gold-${uid})`} fontSize="11">
            ♥
          </text>
        </>
      ) : (
        <>
          <text
            x="50"
            y="53"
            textAnchor="middle"
            fill={`url(#wax-gold-${uid})`}
            fontSize={locale === "zh" ? "12" : "9.6"}
            fontWeight="700"
            fontFamily="'Fraunces', Georgia, serif"
          >
            {locale === "zh" ? "鎏金守护" : "GUARDIAN"}
          </text>
          <text
            x="50"
            y="65"
            textAnchor="middle"
            fill="rgba(255, 240, 200, 0.9)"
            fontSize={locale === "zh" ? "8.5" : "7.2"}
            fontWeight="700"
            letterSpacing="0.06em"
            fontFamily="'Plus Jakarta Sans', sans-serif"
          >
            {locale === "zh" ? "珍藏印记" : "KEEPSAKE"}
          </text>
          <text x="50" y="76" textAnchor="middle" fill={`url(#wax-gold-${uid})`} fontSize="10">
            ♥
          </text>
        </>
      )}
    </svg>
  );
}
