import { getHidingCoverProfile } from './hidingCover.ts';
import type {
  HUDSnapshot,
  HidingSpot,
  LampRuntimeState,
  MapDefinition,
  ObstacleRect,
  Vec2,
  WeatherRuntimeState,
} from './types.ts';

export type StealthSource = NonNullable<HUDSnapshot['stealthSource']>;

export interface PlayerStealthEvaluation {
  /** 0 = fully exposed/spotted, 1 = completely hidden/concealed */
  stealthLevel: number;
  source: StealthSource;
  detail: string;
  pillarCover01: number;
  darkCorner01: number;
  inLightPool: boolean;
  inShadowZone: boolean;
  lightningActive: boolean;
  /** Gameplay multiplier for Seeker sight range when player is unhidden */
  seekerRangeMult: number;
  /** Gameplay multiplier for Seeker suspicion fill rate when player is unhidden */
  suspicionRateMult: number;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function dist(a: Vec2, b: Vec2): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function distPointToRect(px: number, py: number, r: ObstacleRect): { d: number; dx: number; dy: number } {
  const cx = clamp(px, r.x, r.x + r.w);
  const cy = clamp(py, r.y, r.y + r.h);
  const dx = px - cx;
  const dy = py - cy;
  return { d: Math.hypot(dx, dy), dx, dy };
}

export interface EvaluateStealthParams {
  pos: Vec2;
  map: MapDefinition;
  lamps: LampRuntimeState[];
  hiddenSpot: HidingSpot | null;
  isSneaking: boolean;
  exitGraceLeft: number;
  weatherState: WeatherRuntimeState;
  maxSuspicion: number;
  isAlerted: boolean;
  isCaught: boolean;
  isFrozen: boolean;
  isSeekerRole: boolean;
  headStartLeft: number;
  seekers?: Array<Vec2>;
}

export function evaluatePlayerStealth(params: EvaluateStealthParams): PlayerStealthEvaluation {
  const {
    pos,
    map,
    lamps,
    hiddenSpot,
    isSneaking,
    exitGraceLeft,
    weatherState,
    maxSuspicion,
    isAlerted,
    isCaught,
    isFrozen,
    isSeekerRole,
    headStartLeft,
    seekers = [],
  } = params;

  const nearLamp = lamps.find((l) => dist(pos, l) <= l.radius);
  const lightningActive = (weatherState.lightningRevealLeft ?? 0) > 0;
  const inLightPool = Boolean(nearLamp && nearLamp.lit);
  const inShadowZone = Boolean(nearLamp && !nearLamp.lit) && !lightningActive;

  if (isSeekerRole) {
    return {
      stealthLevel: 0,
      source: 'SEEKING',
      detail: 'Patrolling compound',
      pillarCover01: 0,
      darkCorner01: 0,
      inLightPool,
      inShadowZone,
      lightningActive,
      seekerRangeMult: 1,
      suspicionRateMult: 1,
    };
  }

  if (isCaught) {
    return {
      stealthLevel: 0,
      source: 'CAUGHT',
      detail: 'Spectating match',
      pillarCover01: 0,
      darkCorner01: 0,
      inLightPool,
      inShadowZone,
      lightningActive,
      seekerRangeMult: 1,
      suspicionRateMult: 1,
    };
  }

  if (isFrozen) {
    return {
      stealthLevel: 0.08,
      source: 'FROZEN',
      detail: 'Frozen in place',
      pillarCover01: 0,
      darkCorner01: 0,
      inLightPool,
      inShadowZone,
      lightningActive,
      seekerRangeMult: 1,
      suspicionRateMult: 1,
    };
  }

  // 1. Active cover inside a hiding spot (temple pillars, chests, verandas, foliage)
  if (hiddenSpot) {
    const profile = getHidingCoverProfile(hiddenSpot.kind);
    let base =
      profile.tier === 'SEALED_COVER'
        ? 0.98
        : profile.tier === 'PILLAR_SHADOW'
          ? 0.94
          : 0.87;
    if (lightningActive && profile.tier !== 'SEALED_COVER') {
      base -= 0.06;
    }
    if (inShadowZone) {
      base = Math.min(1, base + 0.04);
    }
    const labelDetail =
      hiddenSpot.kind === 'NALUKETTU_PILLAR'
        ? 'Behind Carved Pillar'
        : hiddenSpot.kind === 'VERANDA_ALCOVE'
          ? 'In Veranda Shadow'
          : profile.tier === 'SEALED_COVER'
            ? 'Deep Sealed Cover'
            : 'Concealed in Cover';

    return {
      stealthLevel: clamp(base - maxSuspicion * 0.15, 0.72, 1),
      source: 'HIDDEN',
      detail: labelDetail,
      pillarCover01: hiddenSpot.kind === 'NALUKETTU_PILLAR' ? 1 : 0,
      darkCorner01: inShadowZone ? 1 : 0,
      inLightPool,
      inShadowZone,
      lightningActive,
      seekerRangeMult: 0.5,
      suspicionRateMult: 0.4,
    };
  }

  // 2. Proximity & directional cover behind temple/Nalukettu pillars & shrines
  let pillarCover01 = 0;
  let pillarName = 'Temple Pillar';

  // Find nearest Seeker and nearest lit lamp to test directional "behind pillar" occlusion
  let threatSource: Vec2 | null = null;
  let bestThreatDist = Infinity;
  for (const s of seekers) {
    const ds = dist(pos, s);
    if (ds < bestThreatDist) {
      bestThreatDist = ds;
      threatSource = s;
    }
  }
  if (!threatSource) {
    let bestLampD = Infinity;
    for (const l of lamps) {
      if (!l.lit) continue;
      const dl = dist(pos, l);
      if (dl < bestLampD) {
        bestLampD = dl;
        threatSource = l;
      }
    }
  }

  for (const sp of map.hidingSpots) {
    if (
      sp.kind !== 'NALUKETTU_PILLAR' &&
      sp.kind !== 'VERANDA_ALCOVE' &&
      sp.kind !== 'BHARANI'
    ) {
      continue;
    }
    const maxProx = sp.radius + 54;
    const dSpot = dist(pos, sp);
    if (dSpot <= maxProx) {
      let prox = clamp(1 - (dSpot - sp.radius * 0.4) / Math.max(24, maxProx - sp.radius * 0.4), 0.28, 0.92);
      if (threatSource && dSpot > 4) {
        // Check if pillar sits between threatSource (Seeker/lit lamp) and player
        const toThreatX = threatSource.x - sp.x;
        const toThreatY = threatSource.y - sp.y;
        const toPlayerX = pos.x - sp.x;
        const toPlayerY = pos.y - sp.y;
        const m1 = Math.hypot(toThreatX, toThreatY);
        const m2 = Math.hypot(toPlayerX, toPlayerY);
        if (m1 > 1 && m2 > 1) {
          const alignment = (toThreatX * toPlayerX + toThreatY * toPlayerY) / (m1 * m2);
          // alignment < -0.2 means player and threat are on opposite sides of the pillar
          if (alignment < -0.25) {
            prox = Math.min(1, prox + 0.22);
          }
        }
      }
      if (prox > pillarCover01) {
        pillarCover01 = prox;
        pillarName = sp.kind === 'VERANDA_ALCOVE' ? 'Veranda Pillar' : 'Temple Pillar';
      }
    }
  }

  for (const obs of map.obstacles) {
    if (obs.kind !== 'ALTAR') continue;
    const { d, dx, dy } = distPointToRect(pos.x, pos.y, obs);
    if (d <= 52) {
      let prox = clamp(1 - d / 58, 0.25, 0.85);
      if (threatSource) {
        const obsCx = obs.x + obs.w * 0.5;
        const obsCy = obs.y + obs.h * 0.5;
        const toThreatX = threatSource.x - obsCx;
        const toThreatY = threatSource.y - obsCy;
        const m1 = Math.hypot(toThreatX, toThreatY);
        const m2 = Math.hypot(dx, dy);
        if (m1 > 1 && m2 > 1) {
          const alignment = (toThreatX * dx + toThreatY * dy) / (m1 * m2);
          if (alignment < -0.2) prox = Math.min(1, prox + 0.2);
        }
      }
      if (prox > pillarCover01) {
        pillarCover01 = prox;
        pillarName = 'Shrine Pillar';
      }
    }
  }

  // 3. Dark corners & deep architectural wall/eave shadows
  let darkCorner01 = 0;
  let nearXSurface = false;
  let nearYSurface = false;
  let closestWallDist = Infinity;

  // Compound perimeter corners & dark boundary walls
  const marginX = Math.min(pos.x, map.width - pos.x);
  const marginY = Math.min(pos.y, map.height - pos.y);
  if (marginX <= 115) nearXSurface = true;
  if (marginY <= 115) nearYSurface = true;
  closestWallDist = Math.min(closestWallDist, marginX, marginY);

  for (const obs of map.obstacles) {
    if (!obs.blocksVision && obs.kind !== 'HOUSE' && obs.kind !== 'WALL' && obs.kind !== 'ALTAR') {
      continue;
    }
    const { d, dx, dy } = distPointToRect(pos.x, pos.y, obs);
    if (d <= 66) {
      if (d < closestWallDist) closestWallDist = d;
      if (Math.abs(dx) >= Math.abs(dy) * 0.7) nearXSurface = true;
      if (Math.abs(dy) >= Math.abs(dx) * 0.7) nearYSurface = true;
    }
  }

  if (!inLightPool && !lightningActive) {
    // True 2-axis corner (building corner / wall junction / compound corner)
    if (nearXSurface && nearYSurface) {
      darkCorner01 = clamp(1 - Math.max(0, closestWallDist - 12) / 68, 0.58, 1);
    } else if (closestWallDist <= 46) {
      // Deep wall / roof eave shadow
      darkCorner01 = clamp(0.68 - closestWallDist / 110, 0.38, 0.68);
    }
    // Further boost if well outside all lit lamps
    let minLitLampDist = Infinity;
    for (const l of lamps) {
      if (!l.lit) continue;
      const dl = dist(pos, l) - l.radius;
      if (dl < minLitLampDist) minLitLampDist = dl;
    }
    if (darkCorner01 > 0 && minLitLampDist > 90) {
      darkCorner01 = clamp(darkCorner01 + 0.14, 0, 1);
    }
  }

  // 4. Combine stealth factors into 0..1 visibility concealment score
  let level = 0.28; // baseline dusk exposure in open courtyard

  if (inLightPool) {
    level -= 0.18;
  } else {
    // Ambient darkness away from lit Vilakku pools
    level += 0.11;
  }

  if (inShadowZone) {
    level += 0.34;
  }

  if (pillarCover01 > 0) {
    level += pillarCover01 * (inLightPool ? 0.18 : 0.36);
  }

  if (darkCorner01 > 0) {
    level += darkCorner01 * 0.32;
  }

  if (isSneaking) {
    level += 0.16;
  }

  if (exitGraceLeft > 0) {
    level += 0.20;
  }

  if (weatherState.current === 'THICK_MIST') {
    level += 0.15;
  } else if (weatherState.current === 'MONSOON_RAIN') {
    level += 0.08;
  }

  if (lightningActive) {
    level -= 0.26;
  }

  if (headStartLeft > 0) {
    level = Math.max(level, 0.65);
  }

  // Seeker suspicion & alert sharply reduce concealment
  if (isAlerted) {
    level = Math.min(level, 0.12);
  } else if (maxSuspicion > 0.05) {
    level -= maxSuspicion * 0.44;
  }

  const stealthLevel = clamp(level, 0.04, 0.96);

  // Determine clear semantic source & human-readable detail
  let source: StealthSource = 'EXPOSED';
  let detail = isSneaking ? 'Crouched in open' : 'Open ground';

  if (isAlerted) {
    source = 'SPOTTED';
    detail = 'Spotted by Seeker!';
  } else if (lightningActive) {
    source = 'LIGHTNING';
    detail = 'Lightning exposed shadows!';
  } else if (inLightPool) {
    source = 'LIT_LAMP';
    detail = pillarCover01 > 0.5 ? `Lit near ${pillarName}` : 'Lit by Vilakku';
  } else if (pillarCover01 >= 0.45 && pillarCover01 >= darkCorner01 - 0.05) {
    source = 'PILLAR_COVER';
    detail = `Behind ${pillarName}`;
  } else if (inShadowZone) {
    source = 'SHADOW_ZONE';
    detail = darkCorner01 >= 0.55 ? 'Dark Corner & Vilakku Shadow' : 'Vilakku Shadow Zone';
  } else if (darkCorner01 >= 0.42) {
    source = 'DARK_CORNER';
    detail = nearXSurface && nearYSurface ? 'In Dark Corner' : 'In Wall Shadow';
  } else if (exitGraceLeft > 0) {
    source = 'SHADOW_ZONE';
    detail = 'Shadow Grace active';
  } else if (isSneaking) {
    source = 'SNEAKING';
    detail =
      weatherState.current === 'THICK_MIST'
        ? 'Sneaking in Mist'
        : weatherState.current === 'MONSOON_RAIN'
          ? 'Sneaking in Rain'
          : 'Sneaking quietly';
  } else if (weatherState.current === 'THICK_MIST') {
    detail = 'Concealed by Mist';
  }

  // Gameplay stealth bonuses when physically hugging pillar cover or dark corners
  let seekerRangeMult = 1.0;
  let suspicionRateMult = 1.0;
  if (!inLightPool && !lightningActive) {
    const coverStrength = Math.max(pillarCover01, darkCorner01);
    if (coverStrength > 0.35) {
      seekerRangeMult = clamp(1 - coverStrength * 0.22, 0.76, 1);
      suspicionRateMult = clamp(1 - coverStrength * 0.32, 0.66, 1);
    }
  }

  return {
    stealthLevel,
    source,
    detail,
    pillarCover01,
    darkCorner01,
    inLightPool,
    inShadowZone,
    lightningActive,
    seekerRangeMult,
    suspicionRateMult,
  };
}
