import { resolveAssetUrl } from './shareGame';

export interface OldTrivandrumPhoto {
  id: string;
  accessionCode: string;
  title: string;
  malayalamTitle: string;
  era: string;
  district: string;
  rawImagePath: string;
  caption: string;
  unlockHint: string;
}

export interface MemorySpotPlacement {
  id: string;
  photoId: string;
  mapId: string;
  spotName: string;
  x: number;
  y: number;
}

export interface UnlockedMemoryRecord {
  unlockedAt: number;
  foundOnMapId: string;
  foundSpotName: string;
}

export const OLD_TRIVANDRUM_PHOTOS: OldTrivandrumPhoto[] = [
  {
    id: 'old_tvm_napier',
    accessionCode: 'ACC. TVM-1958-01',
    title: 'Napier Museum & Botanical Lawn',
    malayalamTitle: 'നേപ്പിയർ മ്യൂസിയം (1958)',
    era: 'c. 1958',
    district: 'Museum & Botanical Grounds',
    rawImagePath: '/src/assets/images/old_tvm_napier_1795508879853.jpg',
    caption:
      'Before sundown chimes, cousins raced vintage Raleigh bicycles along the red laterite path beneath Napier’s carved teak gables while elders debated politics beside the botanical rain trees.',
    unlockHint:
      'Visit Napier Museum Main Hall (Trivandrum) or Pathiramanal Watchtower (Venice of the East).',
  },
  {
    id: 'old_tvm_eastfort',
    accessionCode: 'ACC. TVM-1962-02',
    title: 'East Fort Stone Gate & Town Bus',
    malayalamTitle: 'കിഴക്കേ കോട്ട കവാടം (1962)',
    era: 'c. 1962',
    district: 'East Fort Precinct',
    rawImagePath: '/src/assets/images/old_tvm_eastfort_1795508881296.jpg',
    caption:
      'Brass streetlamps flickered alive along the stone bastion as the red-and-cream Route 24 town bus rolled past tiled bookshops and evening tea stalls.',
    unlockHint:
      'Visit East Fort Heritage Arch (Trivandrum) or Quilon Railway Heritage Gate (Thangamudi).',
  },
  {
    id: 'old_tvm_clocktower',
    accessionCode: 'ACC. TVM-1954-03',
    title: 'Palayam Clock Tower & Library',
    malayalamTitle: 'പാളയം ക്ലോക്ക് ടവറും ലൈബ്രറിയും (1954)',
    era: 'c. 1954',
    district: 'Palayam Boulevard',
    rawImagePath: '/src/assets/images/old_tvm_clocktower_1795508880416.jpg',
    caption:
      'University students in crisp mundus and kasavu cotton sarees carried cloth satchels past the red-brick State Public Library colonnade while the four-faced clock struck five.',
    unlockHint:
      'Visit University Clock Tower (Trivandrum) or Chinnakada Clock Tower (Thangamudi).',
  },
  {
    id: 'old_tvm_kanakakunnu',
    accessionCode: 'ACC. TVM-1965-04',
    title: 'Kanakakunnu Bandstand at Dusk',
    malayalamTitle: 'കനകക്കുന്ന് കൊട്ടാര മുറ്റം (1965)',
    era: 'c. 1965',
    district: 'Kanakakunnu Hill Gardens',
    rawImagePath: '/src/assets/images/old_tvm_kanakakunnu_1795508881154.jpg',
    caption:
      'Through bougainvillea arches and wrought-iron garden lamps, neighborhood children played olichukali hide-and-seek behind timber palace balconies until the monsoon breeze cooled the hill.',
    unlockHint:
      'Visit Kanakakunnu Main Pavilion (Trivandrum) or Alappuzha Kadavu Vilakku (Venice of the East).',
  },
  {
    id: 'old_tvm_chayakada',
    accessionCode: 'ACC. TVM-1960-05',
    title: 'Chalai Chaya Kada & Anchal Post',
    malayalamTitle: 'ചാല ചായക്കടയും അഞ്ചൽ പെട്ടിയും (1960)',
    era: 'c. 1960',
    district: 'Chalai Bazaar Lane',
    rawImagePath: '/src/assets/images/old_tvm_chayakada_1795508882873.jpg',
    caption:
      'Beside the crimson Travancore Anchal pillar postbox, a steaming brass samovar poured frothy meter tea while glass jars of achappam and kuzhalappam glowed under a hurricane lantern.',
    unlockHint:
      'Visit Chalai Heritage Chaya Kada (Trivandrum) or Alappuzha Toddy Shappu Lane (Venice of the East).',
  },
];

export const MEMORY_SPOT_PLACEMENTS: MemorySpotPlacement[] = [
  // Trivandrum (All 5 iconic Old Trivandrum spots)
  {
    id: 'mem-tvm-napier',
    photoId: 'old_tvm_napier',
    mapId: 'temple-agraharam',
    spotName: 'Napier Museum Laterite Plaza',
    x: 1300,
    y: 850,
  },
  {
    id: 'mem-tvm-eastfort',
    photoId: 'old_tvm_eastfort',
    mapId: 'temple-agraharam',
    spotName: 'East Fort Heritage Archway',
    x: 1210,
    y: 168,
  },
  {
    id: 'mem-tvm-clocktower',
    photoId: 'old_tvm_clocktower',
    mapId: 'temple-agraharam',
    spotName: 'Palayam University Clock Tower',
    x: 705,
    y: 1165,
  },
  {
    id: 'mem-tvm-kanakakunnu',
    photoId: 'old_tvm_kanakakunnu',
    mapId: 'temple-agraharam',
    spotName: 'Kanakakunnu Bandstand Lawn',
    x: 1295,
    y: 1410,
  },
  {
    id: 'mem-tvm-chayakada',
    photoId: 'old_tvm_chayakada',
    mapId: 'temple-agraharam',
    spotName: 'Chalai Heritage Chaya Kada',
    x: 990,
    y: 1340,
  },

  // Thangamudi (Kollam) Travancore Heritage Sister Landmarks
  {
    id: 'mem-kollam-eastfort',
    photoId: 'old_tvm_eastfort',
    mapId: 'kollam-ashtamudi',
    spotName: 'Quilon Railway Heritage Gate',
    x: 1430,
    y: 375,
  },
  {
    id: 'mem-kollam-clocktower',
    photoId: 'old_tvm_clocktower',
    mapId: 'kollam-ashtamudi',
    spotName: 'Chinnakada Clock Square',
    x: 1310,
    y: 1020,
  },

  // Venice of the East (Alappuzha) Sister Landmarks
  {
    id: 'mem-alp-napier',
    photoId: 'old_tvm_napier',
    mapId: 'backwater-kadavu',
    spotName: 'Pathiramanal Watchtower Terrace',
    x: 1335,
    y: 755,
  },
  {
    id: 'mem-alp-chayakada',
    photoId: 'old_tvm_chayakada',
    mapId: 'backwater-kadavu',
    spotName: 'Alappuzha Spice & Tea Wharf',
    x: 1555,
    y: 1145,
  },
  {
    id: 'mem-alp-kanakakunnu',
    photoId: 'old_tvm_kanakakunnu',
    mapId: 'backwater-kadavu',
    spotName: 'Alappuzha Kadavu Promenade',
    x: 1795,
    y: 1210,
  },
];

const MEMORIES_STORAGE_KEY = 'kalikkalam_trivandrum_memories_v1';

export function getPhotoImageUrl(photo: OldTrivandrumPhoto): string {
  return resolveAssetUrl(photo.rawImagePath);
}

export function getMemorySpotsForMap(mapId: string): MemorySpotPlacement[] {
  return MEMORY_SPOT_PLACEMENTS.filter((m) => m.mapId === mapId);
}

export function loadUnlockedMemories(): Record<string, UnlockedMemoryRecord> {
  try {
    const raw = localStorage.getItem(MEMORIES_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, UnlockedMemoryRecord>;
    if (!parsed || typeof parsed !== 'object') return {};
    const validIds = new Set(OLD_TRIVANDRUM_PHOTOS.map((p) => p.id));
    const clean: Record<string, UnlockedMemoryRecord> = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (validIds.has(k) && v && typeof v.unlockedAt === 'number') {
        clean[k] = {
          unlockedAt: v.unlockedAt,
          foundOnMapId: typeof v.foundOnMapId === 'string' ? v.foundOnMapId : 'temple-agraharam',
          foundSpotName: typeof v.foundSpotName === 'string' ? v.foundSpotName : 'Trivandrum',
        };
      }
    }
    return clean;
  } catch {
    return {};
  }
}

export function saveUnlockedMemories(next: Record<string, UnlockedMemoryRecord>): void {
  try {
    localStorage.setItem(MEMORIES_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage write errors
  }
}

export function unlockTrivandrumMemory(
  photoId: string,
  mapId: string,
  spotName: string,
): {
  isNew: boolean;
  photo: OldTrivandrumPhoto | null;
  unlockedMap: Record<string, UnlockedMemoryRecord>;
  unlockedCount: number;
  totalCount: number;
} {
  const photo = OLD_TRIVANDRUM_PHOTOS.find((p) => p.id === photoId) ?? null;
  const current = loadUnlockedMemories();
  if (!photo) {
    return {
      isNew: false,
      photo: null,
      unlockedMap: current,
      unlockedCount: Object.keys(current).length,
      totalCount: OLD_TRIVANDRUM_PHOTOS.length,
    };
  }

  if (current[photoId]) {
    return {
      isNew: false,
      photo,
      unlockedMap: current,
      unlockedCount: Object.keys(current).length,
      totalCount: OLD_TRIVANDRUM_PHOTOS.length,
    };
  }

  const next: Record<string, UnlockedMemoryRecord> = {
    ...current,
    [photoId]: {
      unlockedAt: Date.now(),
      foundOnMapId: mapId,
      foundSpotName: spotName,
    },
  };
  saveUnlockedMemories(next);

  return {
    isNew: true,
    photo,
    unlockedMap: next,
    unlockedCount: Object.keys(next).length,
    totalCount: OLD_TRIVANDRUM_PHOTOS.length,
  };
}
