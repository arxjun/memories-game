import React, { useId } from 'react';
import { resolveAvatarParts } from '../game/avatar';
import { AvatarConfig } from '../game/types';

interface AvatarPreviewProps {
  avatar: AvatarConfig;
  size?: number;
  className?: string;
}

function adjustHex(hex: string, amount: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return hex;
  const num = parseInt(clean, 16);
  const clamp = (v: number) => Math.max(0, Math.min(255, v));
  const r = clamp(((num >> 16) & 255) + amount);
  const g = clamp(((num >> 8) & 255) + amount);
  const b = clamp((num & 255) + amount);
  return `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`;
}

export const AvatarPreview: React.FC<AvatarPreviewProps> = ({
  avatar,
  size = 44,
  className = '',
}) => {
  const uid = useId().replace(/:/g, '');
  const parts = resolveAvatarParts(avatar);

  const skinHighlight = adjustHex(avatar.skinTone, 24);
  const skinShadow = adjustHex(avatar.skinTone, -28);
  const hairHighlight = adjustHex(avatar.hairColor, 34);
  const outfitShadow = adjustHex(avatar.outfitColor, -26);
  const outfitHighlight = adjustHex(avatar.outfitColor, 18);

  const shoulderW = avatar.gender === 'MALE' ? 42 : avatar.gender === 'FEMALE' ? 35 : 38;
  const shoulderX = 32 - shoulderW / 2;

  const facePath = (() => {
    switch (parts.faceShape) {
      case 'ROUND':
        return 'M20 26 C20 17, 44 17, 44 26 C44 35, 39 39.5, 32 39.5 C25 39.5, 20 35, 20 26 Z';
      case 'HEART':
        return 'M20.5 25 C20.5 16.5, 43.5 16.5, 43.5 25 C43.5 32.5, 36.5 39, 32 40 C27.5 39, 20.5 32.5, 20.5 25 Z';
      case 'SQUARE':
        return 'M20 25 C20 16.5, 44 16.5, 44 25 L43 34.2 C42 38, 37.5 39.6, 32 39.6 C26.5 39.6, 22 38, 21 34.2 Z';
      default:
        // OVAL
        return 'M20.5 25.5 C20.5 16.2, 43.5 16.2, 43.5 25.5 C43.5 34, 38.2 39.8, 32 39.8 C25.8 39.8, 20.5 34, 20.5 25.5 Z';
    }
  })();

  const bgGradId = `bg-${uid}`;
  const skinGradId = `skin-${uid}`;
  const outfitGradId = `outfit-${uid}`;
  const clothClipId = `cloth-${uid}`;
  const patternId = `pat-${uid}`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      className={`shrink-0 rounded-full bg-[#130E0A] border border-amber-200/20 shadow-inner ${className}`}
      aria-label={`${avatar.gender.toLowerCase()} ${avatar.preset} realistic avatar`}
    >
      <defs>
        <radialGradient id={bgGradId} cx="35%" cy="28%" r="75%">
          <stop offset="0%" stopColor="#3B2B1E" />
          <stop offset="65%" stopColor="#1E1610" />
          <stop offset="100%" stopColor="#120C08" />
        </radialGradient>
        <radialGradient id={skinGradId} cx="40%" cy="34%" r="65%">
          <stop offset="0%" stopColor={skinHighlight} />
          <stop offset="65%" stopColor={avatar.skinTone} />
          <stop offset="100%" stopColor={skinShadow} />
        </radialGradient>
        <linearGradient id={outfitGradId} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={outfitHighlight} />
          <stop offset="60%" stopColor={avatar.outfitColor} />
          <stop offset="100%" stopColor={outfitShadow} />
        </linearGradient>
        <clipPath id={clothClipId}>
          <path
            d={`M${shoulderX} 64 L${shoulderX + 1.5} 47 C${shoulderX + 2} 41.5, ${shoulderX + 9} 39.5, 32 39.5 C${shoulderX + shoulderW - 9} 39.5, ${shoulderX + shoulderW - 2} 41.5, ${shoulderX + shoulderW - 1.5} 47 L${shoulderX + shoulderW} 64 Z`}
          />
        </clipPath>
        {parts.pattern === 'CHECKS' && (
          <pattern id={patternId} width="6" height="6" patternUnits="userSpaceOnUse">
            <rect width="6" height="6" fill="none" />
            <path d="M0 3 H6 M3 0 V6" stroke={avatar.accentColor} strokeWidth="0.8" opacity="0.48" />
          </pattern>
        )}
        {parts.pattern === 'STRIPES' && (
          <pattern id={patternId} width="6" height="6" patternUnits="userSpaceOnUse">
            <line x1="0" y1="0" x2="0" y2="6" stroke={avatar.accentColor} strokeWidth="1.2" opacity="0.45" />
          </pattern>
        )}
      </defs>

      {/* Warm twilight courtyard portrait backdrop */}
      <circle cx="32" cy="32" r="31" fill={`url(#${bgGradId})`} />
      <circle cx="19" cy="18" r="7" fill="#FBBF24" opacity="0.06" />
      <circle cx="48" cy="24" r="5" fill="#FB923C" opacity="0.05" />

      {/* Back Hair Layer */}
      {avatar.hairStyle === 'BRAID' && (
        <g>
          <path d="M21 28 C18 40, 21 53, 25 58 C29 53, 28 40, 27 30 Z" fill={avatar.hairColor} />
          <circle cx="24" cy="43" r="2.2" fill={adjustHex(avatar.hairColor, 18)} />
          <circle cx="24.5" cy="48.5" r="2" fill={adjustHex(avatar.hairColor, 18)} />
          <circle cx="25" cy="54" r="1.7" fill={avatar.accentColor} />
        </g>
      )}
      {avatar.hairStyle === 'PIGTAILS' && (
        <g fill={avatar.hairColor}>
          <path d="M20 27 C14 35, 13 48, 17 55 C20 50, 21 38, 22 30 Z" />
          <path d="M44 27 C50 35, 51 48, 47 55 C44 50, 43 38, 42 30 Z" />
          <circle cx="19.5" cy="33" r="1.8" fill={avatar.accentColor} />
          <circle cx="44.5" cy="33" r="1.8" fill={avatar.accentColor} />
        </g>
      )}
      {avatar.hairStyle === 'WAVY' && (
        <path
          d="M17.5 28 C16.5 18, 23 12, 32 12 C41 12, 47.5 18, 46.5 28 C46.5 38, 44 43, 41 43 L23 43 C20 43, 17.5 38, 17.5 28 Z"
          fill={avatar.hairColor}
        />
      )}
      {avatar.hairStyle === 'CURLY' && (
        <g fill={avatar.hairColor}>
          <circle cx="21" cy="20" r="5" />
          <circle cx="26" cy="15.5" r="5.2" />
          <circle cx="32" cy="14" r="5.5" />
          <circle cx="38" cy="15.5" r="5.2" />
          <circle cx="43" cy="20" r="5" />
          <circle cx="19.5" cy="25" r="4" />
          <circle cx="44.5" cy="25" r="4" />
        </g>
      )}
      {avatar.hairStyle === 'BUN' && (
        <g>
          <circle cx="32" cy="11.5" r="6.8" fill={avatar.hairColor} />
          <path d="M27.5 10 Q32 7.5 36.5 10" stroke={hairHighlight} strokeWidth="1.2" fill="none" opacity="0.55" />
        </g>
      )}
      {avatar.hairStyle === 'KNOT' && (
        <g>
          <circle cx="39" cy="13.5" r="5.3" fill={avatar.hairColor} />
          <path d="M35 12 Q39 10 42.5 12.5" stroke={hairHighlight} strokeWidth="1.1" fill="none" opacity="0.55" />
        </g>
      )}
      {avatar.hairStyle === 'PONYTAIL' && (
        <g>
          <circle cx="32" cy="12" r="3.4" fill={avatar.accentColor} />
          <path d="M30 11 C40 6, 48 16, 46 31 C42 25, 38 17, 32 13 Z" fill={avatar.hairColor} />
        </g>
      )}
      {avatar.hairStyle === 'BOB' && (
        <path
          d="M17 25 C17 13, 47 13, 47 25 C47.5 34, 44.5 39, 41 39 L23 39 C19.5 39, 16.5 34, 17 25 Z"
          fill={avatar.hairColor}
        />
      )}

      {/* Back Gear silhouette peeking behind shoulders */}
      {parts.backGear === 'KITE_SPOOL' && (
        <g transform="translate(11, 28) rotate(-18)">
          <polygon points="0,-10 7,0 0,10 -7,0" fill="#e11d48" stroke="#fbbf24" strokeWidth="1.2" />
          <line x1="0" y1="-10" x2="0" y2="10" stroke="#fef08a" strokeWidth="0.9" />
          <line x1="-7" y1="0" x2="7" y2="0" stroke="#fef08a" strokeWidth="0.9" />
        </g>
      )}
      {parts.backGear === 'LANTERN_PACK' && (
        <g>
          <rect x="44" y="34" width="6" height="10" rx="2" fill="#78350f" stroke="#f59e0b" strokeWidth="1" />
          <circle cx="47" cy="39" r="2" fill="#fde047" />
        </g>
      )}

      {/* Shoulders & Traditional Kerala Attire */}
      <g clipPath={`url(#${clothClipId})`}>
        <rect x="6" y="38" width="52" height="28" fill={`url(#${outfitGradId})`} />

        {(parts.pattern === 'CHECKS' || parts.pattern === 'STRIPES') && (
          <rect x="6" y="38" width="52" height="28" fill={`url(#${patternId})`} />
        )}

        {/* Style-specific realistic Kerala drapes */}
        {parts.outfitStyle === 'KASAVU_SAREE' && (
          <g>
            <path
              d={`M${shoulderX + 2} 41 L${shoulderX + shoulderW - 3} 62`}
              stroke={avatar.accentColor}
              strokeWidth="5.2"
              strokeLinecap="round"
            />
            <path
              d={`M${shoulderX + 2} 41 L${shoulderX + shoulderW - 3} 62`}
              stroke="#FEF3C7"
              strokeWidth="1.4"
              strokeLinecap="round"
              opacity="0.7"
            />
          </g>
        )}
        {parts.outfitStyle === 'PATTU_PAVADAI' && (
          <g>
            <path d="M22 40 L32 48 L42 40" fill="none" stroke={avatar.accentColor} strokeWidth="2.8" />
            <rect x="10" y="51" width="44" height="13" fill={adjustHex(avatar.outfitColor, -14)} />
            <rect x="10" y="51" width="44" height="3" fill={avatar.accentColor} />
          </g>
        )}
        {parts.outfitStyle === 'MUNDU_SHIRT' && (
          <g>
            <rect x="20" y="39" width="6.5" height="25" fill={avatar.accentColor} opacity="0.92" />
            <line x1="21.5" y1="39" x2="21.5" y2="64" stroke="#FEF3C7" strokeWidth="1" opacity="0.65" />
            <path d="M26 40 L32 47 L38 40" fill="none" stroke={outfitShadow} strokeWidth="1.4" />
          </g>
        )}
        {parts.outfitStyle === 'KALARI_WRAP' && (
          <g>
            <path
              d="M14 43 Q32 52 50 43"
              stroke={avatar.accentColor}
              strokeWidth="4.2"
              fill="none"
            />
            <path
              d="M14 49 Q32 57 50 49"
              stroke="#FEF3C7"
              strokeWidth="1.5"
              fill="none"
              opacity="0.7"
            />
          </g>
        )}
        {parts.outfitStyle === 'KURTA_SHAWL' && (
          <g>
            <path d="M27 39 L32 47 L37 39" fill={outfitHighlight} stroke={avatar.accentColor} strokeWidth="1.4" />
            <line x1="32" y1="47" x2="32" y2="62" stroke={avatar.accentColor} strokeWidth="1.5" />
            <rect x="38" y="39" width="5.5" height="25" fill={avatar.accentColor} opacity="0.88" />
          </g>
        )}

        {parts.pattern === 'KASAVU_BORDER' && (
          <rect x="8" y="58.5" width="48" height="3" fill={avatar.accentColor} opacity="0.9" />
        )}

        {/* Back Gear Shoulder Straps & Draped Shawl */}
        {parts.backGear === 'SCHOOL_SATCHEL' && (
          <g>
            <rect x="17" y="40" width="3.5" height="24" fill="#78350f" stroke="#d97706" strokeWidth="0.7" />
            <rect x="43.5" y="40" width="3.5" height="24" fill="#78350f" stroke="#d97706" strokeWidth="0.7" />
            <rect x="17" y="51" width="3.5" height="2" fill="#fbbf24" />
            <rect x="43.5" y="51" width="3.5" height="2" fill="#fbbf24" />
          </g>
        )}
        {parts.backGear === 'MUNDH_SHAWL' && (
          <g>
            <path d="M15 43 Q32 54 49 43 L49 49 Q32 60 15 49 Z" fill="#fef3c7" stroke={avatar.accentColor} strokeWidth="1.1" />
          </g>
        )}
      </g>

      {/* Neck + Collarbone Shading */}
      <rect x="27.8" y="34" width="8.4" height="9.5" rx="3.5" fill={avatar.skinTone} />
      <path d="M27.8 36 Q32 40.5 36.2 36 L36.2 38.5 Q32 42 27.8 38.5 Z" fill={skinShadow} opacity="0.5" />

      {/* Traditional Gold Chain Necklace for Kasavu / Pattu Pavadai */}
      {(parts.outfitStyle === 'KASAVU_SAREE' || parts.outfitStyle === 'PATTU_PAVADAI') && (
        <path
          d="M26.5 40.5 Q32 45 37.5 40.5"
          fill="none"
          stroke="#FBBF24"
          strokeWidth="1.35"
          strokeLinecap="round"
        />
      )}

      {/* Ears */}
      <ellipse cx="19.8" cy="27.2" rx="2.1" ry="3.4" fill={avatar.skinTone} stroke={skinShadow} strokeWidth="0.6" />
      <ellipse cx="44.2" cy="27.2" rx="2.1" ry="3.4" fill={avatar.skinTone} stroke={skinShadow} strokeWidth="0.6" />

      {/* Gold Jimikki Studs / Earrings */}
      {avatar.accessory === 'GOLD_STUDS' && (
        <g>
          <circle cx="19.4" cy="30.2" r="1.7" fill="#FBBF24" stroke="#92400E" strokeWidth="0.5" />
          <path d="M17.8 32.5 L21 32.5 L19.4 30.8 Z" fill="#F59E0B" />
          <circle cx="44.6" cy="30.2" r="1.7" fill="#FBBF24" stroke="#92400E" strokeWidth="0.5" />
          <path d="M43 32.5 L46.2 32.5 L44.6 30.8 Z" fill="#F59E0B" />
        </g>
      )}

      {/* Volumetric Head */}
      <path d={facePath} fill={`url(#${skinGradId})`} stroke={skinShadow} strokeWidth="0.6" />

      {/* Subtle Warm Cheek Blush */}
      <ellipse cx="24.8" cy="30.6" rx="2.6" ry="1.4" fill="#E11D48" opacity="0.16" />
      <ellipse cx="39.2" cy="30.6" rx="2.6" ry="1.4" fill="#E11D48" opacity="0.16" />

      {/* Subtle Nose Bridge & Shadow */}
      <path d="M31.6 25.5 L31.2 29.8 Q32 30.8 33 29.9" fill="none" stroke={skinShadow} strokeWidth="1" strokeLinecap="round" opacity="0.72" />

      {/* Facial Hair */}
      {parts.facialHair === 'STUBBLE' && (
        <path
          d="M21.5 31 C22 36.8, 26.5 39.2, 32 39.2 C37.5 39.2, 42 36.8, 42.5 31 C40.5 34.8, 36.8 36.4, 32 36.4 C27.2 36.4, 23.5 34.8, 21.5 31 Z"
          fill={avatar.hairColor}
          opacity="0.26"
        />
      )}
      {parts.facialHair === 'BEARD' && (
        <path
          d="M20.6 29.2 C20.8 36.5, 25.5 40.8, 32 40.8 C38.5 40.8, 43.2 36.5, 43.4 29.2 C41.5 32.2, 38.5 33.4, 35.8 33.2 L35.2 31.8 C33.4 31.4, 30.6 31.4, 28.8 31.8 L28.2 33.2 C25.5 33.4, 22.5 32.2, 20.6 29.2 Z"
          fill={avatar.hairColor}
        />
      )}
      {parts.facialHair === 'MUSTACHE' && (
        <path
          d="M26.8 32.2 Q29.6 30.2 32 31.4 Q34.4 30.2 37.2 32.2 Q34.6 33.1 32 32.3 Q29.4 33.1 26.8 32.2 Z"
          fill={avatar.hairColor}
        />
      )}

      {/* Layered Eyes (Sclera, Iris, Pupil, Catchlight) */}
      {parts.eyeStyle === 'PLAYFUL' ? (
        <g stroke="#1C1917" strokeWidth="1.45" fill="none" strokeLinecap="round">
          <path d="M25.2 26.8 Q27.5 24.4 29.8 26.8" />
          <path d="M34.2 26.8 Q36.5 24.4 38.8 26.8" />
        </g>
      ) : (
        <g>
          {[27.5, 36.5].map((ex) => {
            const ry = parts.eyeStyle === 'BRIGHT' ? 2.1 : parts.eyeStyle === 'CALM' ? 1.35 : 1.75;
            const irisR = parts.eyeStyle === 'BRIGHT' ? 1.45 : 1.25;
            return (
              <g key={ex}>
                <ellipse cx={ex} cy="26.4" rx="2.55" ry={ry} fill="#FAF7F2" />
                <circle cx={ex} cy="26.4" r={irisR} fill={parts.eyeColor} />
                <circle cx={ex} cy="26.4" r={irisR * 0.56} fill="#0F0B08" />
                <circle cx={ex - 0.45} cy="25.85" r="0.45" fill="#FFFFFF" />
                <path
                  d={`M${ex - 2.6} ${26.3 - ry * 0.45} Q${ex} ${26.3 - ry * 1.3} ${ex + 2.6} ${26.3 - ry * 0.45}`}
                  fill="none"
                  stroke="#1C1917"
                  strokeWidth={parts.eyeStyle === 'CALM' ? 1.25 : 0.95}
                  strokeLinecap="round"
                />
              </g>
            );
          })}
        </g>
      )}

      {/* Eyebrows */}
      <g stroke={avatar.hairColor} fill="none" strokeLinecap="round">
        {parts.eyebrowStyle === 'ARCHED' ? (
          <>
            <path d="M24.8 23.6 Q27.5 21.6 30 23.2" strokeWidth="1.15" />
            <path d="M34 23.2 Q36.5 21.6 39.2 23.6" strokeWidth="1.15" />
          </>
        ) : parts.eyebrowStyle === 'THICK' ? (
          <>
            <path d="M24.5 23.2 Q27.5 22.3 30.2 23.2" strokeWidth="1.95" />
            <path d="M33.8 23.2 Q36.5 22.3 39.5 23.2" strokeWidth="1.95" />
          </>
        ) : (
          <>
            <path d="M24.8 23.4 Q27.5 22.4 30 23.3" strokeWidth="1.35" />
            <path d="M34 23.3 Q36.5 22.4 39.2 23.4" strokeWidth="1.35" />
          </>
        )}
      </g>

      {/* Expressions (Mouth) */}
      {parts.expression === 'GRIN' && (
        <g>
          <path d="M28.4 33 Q32 36.8 35.6 33 Z" fill="#FFFFFF" stroke="#5A2312" strokeWidth="0.9" strokeLinejoin="round" />
        </g>
      )}
      {parts.expression === 'FOCUSED' && (
        <line x1="29.4" y1="33.8" x2="34.6" y2="33.6" stroke="#5A2312" strokeWidth="1.35" strokeLinecap="round" />
      )}
      {parts.expression === 'WHISTLE' && (
        <circle cx="32.5" cy="34" r="1.45" fill="#451A03" stroke="#78350F" strokeWidth="0.6" />
      )}
      {parts.expression === 'SMILE' && (
        <path
          d="M28.8 33.2 Q32 35.8 35.2 33.2"
          stroke="#5A2312"
          strokeWidth="1.35"
          fill="none"
          strokeLinecap="round"
        />
      )}

      {/* Front Hair Cap + Highlight */}
      {avatar.hairStyle === 'PARTED' ? (
        <path
          d="M19.8 25 C19.5 13.5, 44.5 13.5, 44.2 25 C40.5 18.2, 29.5 22.2, 19.8 25 Z"
          fill={avatar.hairColor}
        />
      ) : avatar.hairStyle === 'SHORT' ? (
        <path
          d="M20 24 C19.8 14, 44.2 14, 44 24 C40 19.2, 24 19.2, 20 24 Z"
          fill={avatar.hairColor}
        />
      ) : avatar.hairStyle === 'CURLY' ? (
        <path
          d="M19.8 23.5 C21.5 17.5, 26.5 17, 32 18.5 C37.5 17, 42.5 17.5, 44.2 23.5 C41 18.5, 23 18.5, 19.8 23.5 Z"
          fill={avatar.hairColor}
        />
      ) : (
        <path
          d="M19.8 24.8 C19.8 13.2, 44.2 13.2, 44.2 24.8 C39.5 19.5, 34 19.2, 32 21.4 C30 19.2, 24.5 19.5, 19.8 24.8 Z"
          fill={avatar.hairColor}
        />
      )}
      <path d="M25.5 16.5 Q32 14.5 38.5 16.5" stroke={hairHighlight} strokeWidth="1.1" fill="none" opacity="0.4" />

      {/* Forehead & Head Accessories */}
      {avatar.accessory === 'JASMINE' && (
        <g>
          <path
            d="M21 17.5 Q32 12 43 17.5"
            stroke="#FEFCE8"
            strokeWidth="3.5"
            strokeDasharray="1.8 3.1"
            strokeLinecap="round"
            fill="none"
          />
          <circle cx="22.5" cy="17.2" r="1.6" fill="#FEF08A" />
          <circle cx="41.5" cy="17.2" r="1.6" fill="#FEF08A" />
        </g>
      )}
      {avatar.accessory === 'HEADBAND' && (
        <rect x="20" y="18.4" width="24" height="3.2" rx="1.6" fill={avatar.accentColor} />
      )}
      {avatar.accessory === 'TILAK' && (
        <g>
          <ellipse cx="32" cy="21.6" rx="1.25" ry="2.1" fill="#FEF08A" />
          <circle cx="32" cy="22.4" r="0.65" fill="#DC2626" />
        </g>
      )}
      {avatar.accessory === 'BINDI_MARK' && (
        <circle cx="32" cy="22.5" r="1.35" fill="#DC2626" stroke="#FEF08A" strokeWidth="0.4" />
      )}
      {parts.eyewear === 'ROUND_SPECS' && (
        <g stroke="#E2E8F0" strokeWidth="1.25" fill="rgba(226,232,240,0.1)">
          <circle cx="27.5" cy="26.4" r="3.4" />
          <circle cx="36.5" cy="26.4" r="3.4" />
          <line x1="30.9" y1="26.4" x2="33.1" y2="26.4" />
        </g>
      )}
      {parts.eyewear === 'SUN_SHADES' && (
        <g stroke="#F59E0B" strokeWidth="1.1" fill="#1E293B">
          <rect x="23.6" y="24" width="7.4" height="4.8" rx="1.6" />
          <rect x="33" y="24" width="7.4" height="4.8" rx="1.6" />
          <line x1="31" y1="26" x2="33" y2="26" strokeWidth="1.4" />
          <line x1="24.5" y1="25" x2="27" y2="27.6" stroke="#94A3B8" strokeWidth="0.7" />
        </g>
      )}
      {parts.eyewear === 'HALF_RIM' && (
        <g stroke="#FBBF24" strokeWidth="1.2" fill="rgba(254,243,199,0.08)">
          <path d="M24 26.2 A3.5 3.3 0 0 1 31 26.2" />
          <path d="M33 26.2 A3.5 3.3 0 0 1 40 26.2" />
          <line x1="31" y1="26" x2="33" y2="26" />
        </g>
      )}
      {avatar.accessory === 'MUNDH_CAP' && (
        <path
          d="M19.8 19.8 Q32 10.5 44.2 19.8 Z"
          fill="#FEF3C7"
          stroke={avatar.accentColor}
          strokeWidth="1.6"
        />
      )}
    </svg>
  );
};
