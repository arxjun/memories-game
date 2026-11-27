import type { HidingSpotKind, StealthCoverTier } from './types';

export interface HidingCoverProfile {
  tier: StealthCoverTier;
  hudTag: string;
  stealthBonusLabel: string;
  actionShort: string;
  exitShort: string;
  suspicionResetFactor: number;
  suspicionDecayMult: number;
  exitGraceSeconds: number;
}

const PROFILES: Record<HidingSpotKind, HidingCoverProfile> = {
  CHEST: {
    tier: 'SEALED_COVER',
    hudTag: 'DEEP COVER · CHEST',
    stealthBonusLabel: 'Latch Sealed · Sight Blocked & Rapid Alert Reset',
    actionShort: 'Hide in Chest',
    exitShort: 'Exit Chest',
    suspicionResetFactor: 0.15,
    suspicionDecayMult: 2.2,
    exitGraceSeconds: 1.6,
  },
  NALUKETTU_PILLAR: {
    tier: 'PILLAR_SHADOW',
    hudTag: 'PILLAR SHADOW',
    stealthBonusLabel: 'Carved Teak Pillar · Silent Footsteps & Shadow Grace',
    actionShort: 'Hide Behind Pillar',
    exitShort: 'Leave Pillar',
    suspicionResetFactor: 0.2,
    suspicionDecayMult: 2.0,
    exitGraceSeconds: 1.8,
  },
  BOAT_CANOPY: {
    tier: 'SEALED_COVER',
    hudTag: 'DEEP COVER · BOAT',
    stealthBonusLabel: 'Kettuvallam Canopy · Sight & Light Blocked',
    actionShort: 'Slip Under Canopy',
    exitShort: 'Exit Boat',
    suspicionResetFactor: 0.2,
    suspicionDecayMult: 1.9,
    exitGraceSeconds: 1.4,
  },
  BHARANI: {
    tier: 'PILLAR_SHADOW',
    hudTag: 'JAR SHADOW',
    stealthBonusLabel: 'Behind Glazed Bharani Jars · Muffled Profile',
    actionShort: 'Crouch by Jars',
    exitShort: 'Step Out',
    suspicionResetFactor: 0.28,
    suspicionDecayMult: 1.75,
    exitGraceSeconds: 1.3,
  },
  VERANDA_ALCOVE: {
    tier: 'PILLAR_SHADOW',
    hudTag: 'VERANDA SHADOW',
    stealthBonusLabel: 'Charupadi Veranda · Lantern Line-of-Sight Shield',
    actionShort: 'Duck into Alcove',
    exitShort: 'Leave Alcove',
    suspicionResetFactor: 0.25,
    suspicionDecayMult: 1.85,
    exitGraceSeconds: 1.5,
  },
  WELL_SHED: {
    tier: 'SEALED_COVER',
    hudTag: 'WELL COVER',
    stealthBonusLabel: 'Roofed Stone Well · Full Twilight Cover',
    actionShort: 'Hide by Well',
    exitShort: 'Leave Well',
    suspicionResetFactor: 0.25,
    suspicionDecayMult: 1.8,
    exitGraceSeconds: 1.4,
  },
  HAYSTACK: {
    tier: 'FOLIAGE_COVER',
    hudTag: 'CAMOUFLAGED',
    stealthBonusLabel: 'Woven Coir & Straw · Concealed Unless Inspected',
    actionShort: 'Hide in Stack',
    exitShort: 'Exit Stack',
    suspicionResetFactor: 0.35,
    suspicionDecayMult: 1.55,
    exitGraceSeconds: 1.1,
  },
  BANANA_GROVE: {
    tier: 'FOLIAGE_COVER',
    hudTag: 'CAMOUFLAGED',
    stealthBonusLabel: 'Plantain Leaf Canopy · Concealed in Foliage',
    actionShort: 'Slip into Grove',
    exitShort: 'Exit Grove',
    suspicionResetFactor: 0.35,
    suspicionDecayMult: 1.55,
    exitGraceSeconds: 1.1,
  },
  COCONUT_PILE: {
    tier: 'FOLIAGE_COVER',
    hudTag: 'CAMOUFLAGED',
    stealthBonusLabel: 'Copra Mound Cover · Concealed Unless Inspected',
    actionShort: 'Hide Behind Heap',
    exitShort: 'Leave Heap',
    suspicionResetFactor: 0.38,
    suspicionDecayMult: 1.5,
    exitGraceSeconds: 1.0,
  },
  PADDY_CART: {
    tier: 'FOLIAGE_COVER',
    hudTag: 'CART COVER',
    stealthBonusLabel: 'Under Gunny Sacks · Low Silhouette Concealment',
    actionShort: 'Crawl Under Cart',
    exitShort: 'Exit Cart',
    suspicionResetFactor: 0.35,
    suspicionDecayMult: 1.55,
    exitGraceSeconds: 1.1,
  },
};

export function getHidingCoverProfile(kind: HidingSpotKind): HidingCoverProfile {
  return PROFILES[kind];
}
