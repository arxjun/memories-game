import { getResolvedMap } from './maps';
import { computeVisionPolygon, lerpAngle } from './raycast';
import type {
  RenderActorDTO,
  RenderParticleDTO,
  RenderPuddleRippleDTO,
  RenderRingDTO,
  RenderVisionConeDTO,
  WorldRenderState,
} from './three/sceneEngine';
import type { AvatarConfig, LampRuntimeState, MapDefinition, Vec2, WeatherType } from './types';

export type TrailerAudioCue =
  | 'TITLE_HIT'
  | 'SWOOSH'
  | 'FREEZE'
  | 'UNFREEZE'
  | 'BELL'
  | 'SPLASH'
  | 'VILAKKU_FLASH'
  | 'THUNDER'
  | 'FLAG_HOIST'
  | 'MEMORY_CHIME';

export interface TrailerActMeta {
  id: string;
  index: number;
  startSec: number;
  endSec: number;
  mapId: string;
  chapterLabel: string;
  title: string;
  subtitle: string;
  modeBadge: string;
}

export interface TrailerOverlayState {
  actIndex: number;
  actProgress: number; // 0..1
  fadeBlackAlpha: number; // 0..1
  flashWhiteAlpha: number; // 0..1
  showPrologueCarnos: boolean;
  showEndCard: boolean;
  chapterLabel: string;
  headline: string;
  subline: string;
  modeBadge: string;
  actionCallout: string | null;
}

export interface TrailerFrameOutput {
  act: TrailerActMeta;
  map: MapDefinition;
  renderState: WorldRenderState;
  overlay: TrailerOverlayState;
  cues: { id: string; cue: TrailerAudioCue }[];
}

export const TRAILER_ACTS: TrailerActMeta[] = [
  {
    id: 'prologue',
    index: 0,
    startSec: 0,
    endSec: 5.0,
    mapId: 'temple-agraharam',
    chapterLabel: 'KALIKKALAM · കളിക്കളം',
    title: 'CARNOS PRESENTS',
    subtitle: 'Some childhood memories never fade.',
    modeBadge: 'KERALA HERITAGE HIDE & SEEK',
  },
  {
    id: 'kollam',
    index: 1,
    startSec: 5.0,
    endSec: 13.0,
    mapId: 'kollam-ashtamudi',
    chapterLabel: 'MAP 01 · THANGAMUDI (KOLLAM PORT)',
    title: 'VANISH INTO THE PORT',
    subtitle: 'Zero lamps. 40 hiding spots. Cross Ashtamudi Lake to the Boat Jetty.',
    modeBadge: 'HIDE SURVIVAL · 3:00 · JETTY ESCAPE',
  },
  {
    id: 'venice-freeze',
    index: 2,
    startSec: 13.0,
    endSec: 22.0,
    mapId: 'backwater-kadavu',
    chapterLabel: 'MAP 02 · VENICE OF THE EAST (ALAPPUZHA)',
    title: 'FREEZE TAG IN THE BACKWATERS',
    subtitle: 'Rescue frozen allies before the 3rd freeze eliminates them.',
    modeBadge: 'FREEZE TAG · 10:00 · 3-FREEZE RULE',
  },
  {
    id: 'venice-boxhunt',
    index: 3,
    startSec: 22.0,
    endSec: 29.0,
    mapId: 'backwater-kadavu',
    chapterLabel: 'MODE SPOTLIGHT · 4-BOX HUNT',
    title: 'FOUR LOCKED CHESTS. ONE CHANCE.',
    subtitle: 'Ring brass bells to lure Seekers and unlatch every hidden box.',
    modeBadge: '4-BOX HUNT · 2M HIDE + 3M SEEK',
  },
  {
    id: 'trivandrum-climax',
    index: 4,
    startSec: 29.0,
    endSec: 40.0,
    mapId: 'temple-agraharam',
    chapterLabel: 'MAP 03 · TRIVANDRUM (THIRUVANANTHAPURAM)',
    title: 'MONSOON STORM & VILAKKU SHADOWS',
    subtitle: 'Splash carefully, flash Kerala lamps to blind Seekers, and hoist the flag.',
    modeBadge: 'FLAG HOIST · 5:00 · DYNAMIC WEATHER',
  },
  {
    id: 'finale',
    index: 5,
    startSec: 40.0,
    endSec: 46.0,
    mapId: 'temple-agraharam',
    chapterLabel: 'OLD TRIVANDRUM MEMORIES · കളിക്കളം',
    title: 'KALIKKALAM · കളിക്കളം',
    subtitle: 'Play 1-Player Solo or Unlimited (∞) Multiplayer.',
    modeBadge: 'FREE ONLINE & OFFLINE SINGLE-FILE EDITION',
  },
];

export const TRAILER_TOTAL_DURATION = 46.0;

const HIDER_AVATAR_A: AvatarConfig = {
  gender: 'FEMALE',
  preset: 'festival',
  skinTone: '#b97b52',
  outfitColor: '#f5efe6',
  accentColor: '#e11d48',
  hairColor: '#1a1412',
  hairStyle: 'BRAID',
  accessory: 'JASMINE',
  outfitStyle: 'PATTU_PAVADAI',
  pattern: 'KASAVU_BORDER',
};

const HIDER_AVATAR_B: AvatarConfig = {
  gender: 'MALE',
  preset: 'kalari',
  skinTone: '#9e6642',
  outfitColor: '#fef3c7',
  accentColor: '#059669',
  hairColor: '#1f1815',
  hairStyle: 'SHORT',
  accessory: 'HEADBAND',
  outfitStyle: 'MUNDU_SHIRT',
  pattern: 'KASAVU_BORDER',
};

const HIDER_AVATAR_C: AvatarConfig = {
  gender: 'NEUTRAL',
  preset: 'scholar',
  skinTone: '#c68b60',
  outfitColor: '#e0f2fe',
  accentColor: '#d97706',
  hairColor: '#271d18',
  hairStyle: 'WAVY',
  accessory: 'GLASSES',
  outfitStyle: 'KURTA_SHAWL',
  pattern: 'SOLID',
};

const SEEKER_AVATAR: AvatarConfig = {
  gender: 'MALE',
  preset: 'watcher',
  skinTone: '#8b5535',
  outfitColor: '#92400e',
  accentColor: '#fbbf24',
  hairColor: '#181310',
  hairStyle: 'PARTED',
  accessory: 'MUNDH_CAP',
};

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function easeInOut(t: number): number {
  const x = clamp01(t);
  return x * x * (3 - 2 * x);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * clamp01(t);
}

function samplePath(points: Vec2[], t: number): { x: number; y: number; angle: number } {
  if (points.length === 0) return { x: 0, y: 0, angle: 0 };
  if (points.length === 1) return { x: points[0].x, y: points[0].y, angle: 0 };

  let totalLen = 0;
  const segLens: number[] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const d = Math.hypot(points[i + 1].x - points[i].x, points[i + 1].y - points[i].y);
    segLens.push(d);
    totalLen += d;
  }
  if (totalLen <= 0.001) {
    return { x: points[0].x, y: points[0].y, angle: 0 };
  }

  let targetDist = clamp01(t) * totalLen;
  for (let i = 0; i < segLens.length; i++) {
    const seg = segLens[i];
    if (targetDist <= seg || i === segLens.length - 1) {
      const localT = seg > 0.001 ? clamp01(targetDist / seg) : 0;
      const p0 = points[i];
      const p1 = points[i + 1];
      const angle = Math.atan2(p1.y - p0.y, p1.x - p0.x);
      return {
        x: lerp(p0.x, p1.x, localT),
        y: lerp(p0.y, p1.y, localT),
        angle,
      };
    }
    targetDist -= seg;
  }
  const last = points[points.length - 1];
  const prev = points[points.length - 2];
  return {
    x: last.x,
    y: last.y,
    angle: Math.atan2(last.y - prev.y, last.x - prev.x),
  };
}

function makeBurstParticles(
  originX: number,
  originY: number,
  localTimeSinceTrigger: number,
  count: number,
  color: string,
  spread = 56,
  duration = 1.1,
): RenderParticleDTO[] {
  if (localTimeSinceTrigger < 0 || localTimeSinceTrigger > duration) return [];
  const p = localTimeSinceTrigger / duration;
  const out: RenderParticleDTO[] = [];
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + (i % 3) * 0.25;
    const dist = spread * (0.25 + 0.75 * easeInOut(p)) * (0.7 + (i % 4) * 0.12);
    out.push({
      x: originX + Math.cos(a) * dist,
      y: originY + Math.sin(a) * dist,
      size: 2.8 + (1 - p) * 2.2,
      color,
      alpha: Math.max(0, 1 - p),
    });
  }
  return out;
}

const visionBlockersCache = new Map<string, ReturnType<typeof getResolvedMap>['obstacles']>();
function getVisionBlockers(map: MapDefinition) {
  let cached = visionBlockersCache.get(map.id);
  if (!cached) {
    cached = map.obstacles.filter((o) => o.blocksVision);
    visionBlockersCache.set(map.id, cached);
  }
  return cached;
}

function buildCone(
  map: MapDefinition,
  x: number,
  y: number,
  angle: number,
  range: number,
  fov: number,
  state: RenderVisionConeDTO['state'],
): RenderVisionConeDTO {
  return {
    x,
    y,
    state,
    poly: computeVisionPolygon({ x, y }, angle, fov, range, getVisionBlockers(map), map.width, map.height, 26),
  };
}

export function getTrailerActAtTime(tSec: number): TrailerActMeta {
  const clamped = Math.max(0, Math.min(TRAILER_TOTAL_DURATION - 0.001, tSec));
  for (const act of TRAILER_ACTS) {
    if (clamped >= act.startSec && clamped < act.endSec) {
      return act;
    }
  }
  return TRAILER_ACTS[TRAILER_ACTS.length - 1];
}

export function evaluateTrailerFrame(rawTimeSec: number): TrailerFrameOutput {
  const tSec = Math.max(0, Math.min(TRAILER_TOTAL_DURATION, rawTimeSec));
  const act = getTrailerActAtTime(tSec);
  const actElapsed = Math.max(0, tSec - act.startSec);
  const actDuration = Math.max(0.01, act.endSec - act.startSec);
  const actProgress = clamp01(actElapsed / actDuration);
  const map = getResolvedMap(act.mapId, 1);

  const cues: { id: string; cue: TrailerAudioCue }[] = [];
  const addCue = (id: string, targetSec: number, cue: TrailerAudioCue) => {
    if (Math.abs(tSec - targetSec) < 0.08) {
      cues.push({ id, cue });
    }
  };

  // Smooth fade transitions at the edges of acts
  let fadeBlackAlpha = 0;
  if (tSec < 0.45) {
    fadeBlackAlpha = 1 - tSec / 0.45;
  } else if (act.index > 0 && actElapsed < 0.28) {
    fadeBlackAlpha = 1 - actElapsed / 0.28;
  } else if (act.index < TRAILER_ACTS.length - 1 && actDuration - actElapsed < 0.22) {
    fadeBlackAlpha = 1 - (actDuration - actElapsed) / 0.22;
  } else if (tSec > TRAILER_TOTAL_DURATION - 1.0) {
    fadeBlackAlpha = clamp01((tSec - (TRAILER_TOTAL_DURATION - 1.0)) / 1.0) * 0.55;
  }

  let flashWhiteAlpha = 0;
  let actionCallout: string | null = null;
  let showPrologueCarnos = false;
  let showEndCard = false;

  // Base defaults for renderState
  let weather: WeatherType = 'CLEAR';
  let lightningFlash = 0;
  let camX = map.width * 0.5;
  let camY = map.height * 0.5;
  let cineHeight = 15;
  let cineOffsetX = 0;
  let cineOffsetZ = 14;
  let cineFov = 43;
  let lookAtHeight = 1.0;

  let actors: RenderActorDTO[] = [];
  let visionCones: RenderVisionConeDTO[] = [];
  let noiseRings: RenderRingDTO[] = [];
  let puddleRipples: RenderPuddleRippleDTO[] = [];
  let particles: RenderParticleDTO[] = [];
  let lamps: LampRuntimeState[] | undefined = undefined;
  let baseActive = false;
  let nearbyHidingSpotId: string | null = null;
  let flagState: WorldRenderState['flagState'] = null;
  let boxHuntState: WorldRenderState['boxHuntState'] = null;
  let unlockedPhotoIds: string[] = [];
  let worldPrompt: WorldRenderState['worldPrompt'] = null;

  const bells = map.bells.map((b) => ({
    id: b.id,
    x: b.x,
    y: b.y,
    ready: true,
    ringAnim: 0,
  }));

  const collectibles = map.collectibles.map((c) => ({
    id: c.id,
    x: c.x,
    y: c.y,
    kind: c.kind,
    collected: false,
  }));

  // ============================================================================
  // ACT 0: PROLOGUE — Trivandrum Dusk Sweeping Crane Shot (0s – 5s)
  // ============================================================================
  if (act.id === 'prologue') {
    showPrologueCarnos = true;
    addCue('act0-hit', 0.15, 'TITLE_HIT');

    const hider = samplePath(
      [
        { x: 1090, y: 845 },
        { x: 1185, y: 835 },
        { x: 1320, y: 845 },
      ],
      easeInOut(actProgress),
    );
    const seekerX = lerp(940, 1460, actProgress);
    const seekerY = 920;

    actors = [
      {
        id: 'tr-h1',
        name: 'Meera',
        role: 'HIDER',
        x: hider.x,
        y: hider.y,
        angle: hider.angle,
        avatar: HIDER_AVATAR_A,
        isSelf: true,
        hidden: false,
        caught: false,
        frozen: false,
        alerted: false,
        sneaking: true,
      },
      {
        id: 'tr-s1',
        name: 'Napier Guard',
        role: 'SEEKER',
        x: seekerX,
        y: seekerY,
        angle: -0.25 + Math.sin(tSec * 2.1) * 0.35,
        avatar: SEEKER_AVATAR,
        isSelf: false,
        hidden: false,
        caught: false,
        frozen: false,
        alerted: false,
      },
    ];
    visionCones = [
      buildCone(map, seekerX, seekerY, actors[1].angle, 240, Math.PI * 0.45, 'PATROL'),
    ];

    camX = lerp(1150, 1225, easeInOut(actProgress));
    camY = lerp(810, 865, easeInOut(actProgress));
    cineHeight = lerp(24, 13.5, easeInOut(actProgress));
    cineOffsetX = lerp(-12, 5, easeInOut(actProgress));
    cineOffsetZ = lerp(18, 12.5, easeInOut(actProgress));
    cineFov = 41;
    lookAtHeight = 1.6;
  }

  // ============================================================================
  // ACT 1: KOLLAM PORT (THANGAMUDI) — Stealth & Ashtamudi Escape Jetty (5s – 13s)
  // ============================================================================
  else if (act.id === 'kollam') {
    addCue('act1-swoosh', 5.05, 'SWOOSH');
    addCue('act1-cut', 9.0, 'SWOOSH');

    if (actElapsed < 4.0) {
      // Shot 1A (5s–9s): Tangasseri Lighthouse & hiding behind fisher boat
      const subP = clamp01(actElapsed / 4.0);
      const h1 = samplePath(
        [
          { x: 350, y: 315 },
          { x: 385, y: 240 },
          { x: 390, y: 192 },
        ],
        easeInOut(Math.min(1, subP * 1.18)),
      );
      const hiddenNow = subP > 0.72;
      nearbyHidingSpotId = subP > 0.5 ? 'k-boat-1' : null;
      const sx = lerp(640, 395, subP);
      const sy = 365;
      const sAngle = lerpAngle(Math.PI, Math.PI * 0.92 + Math.sin(tSec * 2.6) * 0.35, 1);

      actors = [
        {
          id: 'k-h1',
          name: 'Arjun',
          role: 'HIDER',
          x: h1.x,
          y: h1.y,
          angle: h1.angle,
          avatar: HIDER_AVATAR_B,
          isSelf: true,
          hidden: hiddenNow,
          caught: false,
          frozen: false,
          alerted: false,
          sneaking: true,
          label: hiddenNow ? 'HIDDEN!' : undefined,
          labelColor: '#34d399',
        },
        {
          id: 'k-s1',
          name: 'Lighthouse Guard',
          role: 'SEEKER',
          x: sx,
          y: sy,
          angle: sAngle,
          avatar: SEEKER_AVATAR,
          isSelf: false,
          hidden: false,
          caught: false,
          frozen: false,
          alerted: false,
          suspicion: hiddenNow ? 0.3 : 0.05,
        },
      ];
      visionCones = [
        buildCone(
          map,
          sx,
          sy,
          sAngle,
          255,
          Math.PI * 0.44,
          hiddenNow ? 'SUSPICIOUS' : 'PATROL',
        ),
      ];
      camX = lerp(310, 410, subP);
      camY = lerp(365, 290, subP);
      cineHeight = lerp(17.5, 13.0, subP);
      cineOffsetX = lerp(-6, 4, subP);
      cineOffsetZ = 14.5;
      actionCallout = hiddenNow ? '40 HIDING SPOTS · CONCEALED AT FISHER BOAT' : 'TANGASSERI LIGHTHOUSE COAST';
    } else {
      // Shot 1B (9s–13s): Dash across Ashtamudi Bridge & KSWTD Boat Jetty open!
      const subP = clamp01((actElapsed - 4.0) / 4.0);
      baseActive = true;
      const runner = samplePath(
        [
          { x: 1755, y: 945 },
          { x: 1920, y: 945 },
          { x: 2050, y: 895 },
        ],
        easeInOut(Math.min(1, subP * 1.1)),
      );
      const runner2 = samplePath(
        [
          { x: 2350, y: 230 },
          { x: 2535, y: 145 },
        ],
        easeInOut(subP),
      );
      const chaser = samplePath(
        [
          { x: 1620, y: 945 },
          { x: 1850, y: 945 },
        ],
        subP,
      );

      if (subP < 0.55) {
        actors = [
          {
            id: 'k-h2',
            name: 'Meera',
            role: 'HIDER',
            x: runner.x,
            y: runner.y,
            angle: runner.angle,
            avatar: HIDER_AVATAR_A,
            isSelf: true,
            hidden: false,
            caught: false,
            frozen: false,
            alerted: false,
            speedBoost: true,
          },
          {
            id: 'k-s2',
            name: 'Ashtamudi Watch',
            role: 'SEEKER',
            x: chaser.x,
            y: chaser.y,
            angle: chaser.angle,
            avatar: SEEKER_AVATAR,
            isSelf: false,
            hidden: false,
            caught: false,
            frozen: false,
            alerted: true,
          },
        ];
        visionCones = [buildCone(map, chaser.x, chaser.y, chaser.angle, 260, Math.PI * 0.45, 'ALERT')];
        camX = runner.x;
        camY = runner.y;
        cineHeight = 14.5;
        cineOffsetX = -5;
        cineOffsetZ = 13.5;
        actionCallout = 'ASHTAMUDI LAKE BRIDGES · NO LAMPS';
      } else {
        // Quick cut to KSWTD Boat Jetty Escape!
        actors = [
          {
            id: 'k-h3',
            name: 'Meera',
            role: 'HIDER',
            x: runner2.x,
            y: runner2.y,
            angle: runner2.angle,
            avatar: HIDER_AVATAR_A,
            isSelf: true,
            hidden: false,
            caught: false,
            frozen: false,
            alerted: false,
            speedBoost: true,
            label: 'ESCAPING!',
            labelColor: '#34d399',
          },
        ];
        particles = makeBurstParticles(2565, 130, (subP - 0.72) * 2.5, 14, '#34d399', 55, 1.0);
        camX = lerp(2440, 2565, subP);
        camY = lerp(200, 140, subP);
        cineHeight = 13.5;
        cineOffsetX = 4;
        cineOffsetZ = 12.5;
        actionCallout = 'KSWTD BOAT JETTY OPENS AT 90s · ESCAPE!';
      }
    }
  }

  // ============================================================================
  // ACT 2: VENICE OF THE EAST — Freeze Tag & Rescue (13s – 22s)
  // ============================================================================
  else if (act.id === 'venice-freeze') {
    addCue('act2-swoosh', 13.05, 'SWOOSH');
    addCue('act2-freeze', 16.3, 'FREEZE');
    addCue('act2-unfreeze', 19.3, 'UNFREEZE');
    weather = actElapsed > 3.5 ? 'MONSOON_RAIN' : 'CLEAR';

    const freezeAt = 3.3; // local time 16.3s
    const unfreezeAt = 6.3; // local time 19.3s
    const isFrozen = actElapsed >= freezeAt && actElapsed < unfreezeAt;
    const isRescued = actElapsed >= unfreezeAt;

    const h1Pos =
      actElapsed < freezeAt
        ? samplePath(
            [
              { x: 670, y: 895 },
              { x: 920, y: 895 },
            ],
            actElapsed / freezeAt,
          )
        : isFrozen
          ? { x: 920, y: 895, angle: 0 }
          : samplePath(
              [
                { x: 920, y: 895 },
                { x: 1020, y: 825 },
                { x: 1030, y: 745 },
              ],
              (actElapsed - unfreezeAt) / (actDuration - unfreezeAt),
            );

    const rescuerPos =
      actElapsed < unfreezeAt
        ? samplePath(
            [
              { x: 1290, y: 895 },
              { x: 970, y: 895 },
            ],
            clamp01((actElapsed - 2.2) / (unfreezeAt - 2.2)),
          )
        : samplePath(
            [
              { x: 970, y: 895 },
              { x: 1025, y: 790 },
            ],
            (actElapsed - unfreezeAt) / (actDuration - unfreezeAt),
          );

    const seekerPos =
      actElapsed < freezeAt
        ? samplePath(
            [
              { x: 540, y: 905 },
              { x: 870, y: 905 },
            ],
            actElapsed / freezeAt,
          )
        : samplePath(
            [
              { x: 870, y: 905 },
              { x: 1120, y: 915 },
              { x: 1320, y: 895 },
            ],
            (actElapsed - freezeAt) / (actDuration - freezeAt),
          );

    actors = [
      {
        id: 'v-h1',
        name: 'Kiran',
        role: 'HIDER',
        x: h1Pos.x,
        y: h1Pos.y,
        angle: h1Pos.angle,
        avatar: HIDER_AVATAR_C,
        isSelf: true,
        hidden: false,
        caught: false,
        frozen: isFrozen,
        alerted: false,
        speedBoost: isRescued,
        label: isFrozen ? 'FROZEN (1/3)' : isRescued ? 'UNFROZEN!' : undefined,
        labelColor: isFrozen ? '#7dd3fc' : '#34d399',
      },
      {
        id: 'v-h2',
        name: 'Meera',
        role: 'HIDER',
        x: rescuerPos.x,
        y: rescuerPos.y,
        angle: rescuerPos.angle,
        avatar: HIDER_AVATAR_A,
        isSelf: false,
        hidden: false,
        caught: false,
        frozen: false,
        alerted: false,
        label: actElapsed >= 4.2 && actElapsed < unfreezeAt ? 'RESCUING!' : undefined,
        labelColor: '#fde68a',
      },
      {
        id: 'v-s1',
        name: 'Punnamada Warden',
        role: 'SEEKER',
        x: seekerPos.x,
        y: seekerPos.y,
        angle: seekerPos.angle,
        avatar: SEEKER_AVATAR,
        isSelf: false,
        hidden: false,
        caught: false,
        frozen: false,
        alerted: true,
      },
    ];
    visionCones = [
      buildCone(map, seekerPos.x, seekerPos.y, seekerPos.angle, 245, Math.PI * 0.45, 'ALERT'),
    ];

    if (isFrozen) {
      particles.push(...makeBurstParticles(920, 895, actElapsed - freezeAt, 14, '#38bdf8', 58, 0.9));
      actionCallout = 'TAGGED! FROZEN 1/3 — ALLIES CAN TOUCH TO UNFREEZE';
    } else if (isRescued) {
      particles.push(...makeBurstParticles(945, 895, actElapsed - unfreezeAt, 16, '#34d399', 64, 1.1));
      actionCallout = 'TEAMMATE RESCUED! DASH ACROSS PUNNAMADA BRIDGE';
    } else {
      actionCallout = 'ALAPPUZHA CANALS · 10:00 FREEZE TAG CHASE';
    }

    camX = lerp(780, 1025, easeInOut(actProgress));
    camY = lerp(900, 815, easeInOut(actProgress));
    cineHeight = lerp(13.5, 15.5, actProgress);
    cineOffsetX = lerp(-4, 6, actProgress);
    cineOffsetZ = 13.5;
  }

  // ============================================================================
  // ACT 3: VENICE OF THE EAST — 4-Box Hunt Mode & Brass Bell (22s – 29s)
  // ============================================================================
  else if (act.id === 'venice-boxhunt') {
    addCue('act3-swoosh', 22.05, 'SWOOSH');
    addCue('act3-bell', 25.0, 'BELL');
    addCue('act3-box', 27.1, 'UNFREEZE');

    const bellRang = actElapsed >= 3.0;
    const boxFound = actElapsed >= 5.1;

    // Ring Pathiramanal bell (bell-b2 at 1248, 695)
    const b2 = bells.find((b) => b.id === 'bell-b2');
    if (b2 && bellRang && actElapsed < 4.5) {
      b2.ringAnim = 1 - (actElapsed - 3.0) / 1.5;
    }

    if (bellRang && actElapsed < 4.4) {
      const rp = (actElapsed - 3.0) / 1.4;
      noiseRings.push({
        x: 1248,
        y: 695,
        radius: 20 + rp * 220,
        alpha: Math.max(0, 1 - rp),
        color: '#fbbf24',
      });
    }

    boxHuntState = {
      phase: 'FINDING_BOXES',
      phaseTimeLeft: 142,
      totalBoxes: 4,
      boxes: [
        { id: 'bh-1', x: 530, y: 885, placedById: 's', placedByName: 'Warden', found: true, foundById: 'h1', foundByName: 'Meera' },
        { id: 'bh-2', x: 1135, y: 785, placedById: 's', placedByName: 'Warden', found: false, foundById: null, foundByName: null },
        { id: 'bh-3', x: 1345, y: 785, placedById: 's', placedByName: 'Warden', found: boxFound, foundById: boxFound ? 'h1' : null, foundByName: boxFound ? 'Meera' : null },
        { id: 'bh-4', x: 1640, y: 870, placedById: 's', placedByName: 'Warden', found: false, foundById: null, foundByName: null },
      ],
    };

    const hPos = samplePath(
      [
        { x: 1120, y: 715 },
        { x: 1248, y: 710 },
        { x: 1340, y: 775 },
      ],
      easeInOut(clamp01(actElapsed / 5.4)),
    );
    const sPos = samplePath(
      [
        { x: 1465, y: 785 },
        { x: 1460, y: 720 },
        { x: 1280, y: 705 },
      ],
      easeInOut(clamp01((actElapsed - 2.6) / 4.2)),
    );

    actors = [
      {
        id: 'bh-h1',
        name: 'Meera',
        role: 'HIDER',
        x: hPos.x,
        y: hPos.y,
        angle: hPos.angle,
        avatar: HIDER_AVATAR_A,
        isSelf: true,
        hidden: false,
        caught: false,
        frozen: false,
        alerted: false,
        label: boxFound ? 'CHEST OPENED (2/4)' : bellRang ? 'BELL DISTRACTION!' : undefined,
        labelColor: '#fde68a',
      },
      {
        id: 'bh-s1',
        name: 'Pathiramanal Sweeper',
        role: 'SEEKER',
        x: sPos.x,
        y: sPos.y,
        angle: sPos.angle,
        avatar: SEEKER_AVATAR,
        isSelf: false,
        hidden: false,
        caught: false,
        frozen: false,
        alerted: bellRang,
      },
    ];
    visionCones = [
      buildCone(map, sPos.x, sPos.y, sPos.angle, 240, Math.PI * 0.5, bellRang ? 'SEARCHING' : 'PATROL'),
    ];

    if (boxFound) {
      particles = makeBurstParticles(1345, 785, actElapsed - 5.1, 18, '#fbbf24', 65, 1.2);
      actionCallout = 'TREASURE CHEST UNLATCHED! 2/4 BOXES FOUND';
    } else if (bellRang) {
      actionCallout = 'DING! BRASS BELL LURES SEEKER OFF-COURSE';
    } else {
      actionCallout = '4-BOX HUNT · PATHIRAMANAL WATCHTOWER ISLAND';
    }

    camX = lerp(1160, 1320, easeInOut(actProgress));
    camY = lerp(745, 765, easeInOut(actProgress));
    cineHeight = 13.8;
    cineOffsetX = lerp(6, -4, actProgress);
    cineOffsetZ = 12.8;
  }

  // ============================================================================
  // ACT 4: TRIVANDRUM CLIMAX — Puddle Ripples, Vilakku Blind, Lightning & Flag Hoist (29s – 40s)
  // ============================================================================
  else if (act.id === 'trivandrum-climax') {
    addCue('act4-swoosh', 29.05, 'SWOOSH');
    addCue('act4-splash', 31.3, 'SPLASH');
    addCue('act4-vilakku', 33.7, 'VILAKKU_FLASH');
    addCue('act4-thunder', 36.4, 'THUNDER');
    addCue('act4-hoist', 38.2, 'FLAG_HOIST');

    weather = 'MONSOON_RAIN';

    // Default Trivandrum Vilakku lamps
    const lampHazards = map.hazards.filter((h) => h.kind === 'LAMP_POOL');
    const lampT3Lit = actElapsed < 4.7;
    const lampFlash = actElapsed >= 4.7 && actElapsed < 5.7 ? 1 - (actElapsed - 4.7) : 0;
    lamps = lampHazards.map((hz) => ({
      id: hz.id,
      x: hz.x,
      y: hz.y,
      radius: hz.radius,
      lit: hz.id === 'hz-lamp-t3' ? lampT3Lit : true,
      flashCooldown: 0,
      flashAnim: hz.id === 'hz-lamp-t3' ? lampFlash : 0,
    }));

    // Lightning strike at 36.4s (actElapsed = 7.4s)
    if (actElapsed >= 7.4 && actElapsed <= 8.35) {
      const lp = (actElapsed - 7.4) / 0.95;
      lightningFlash = Math.max(0, Math.sin(lp * Math.PI) * (lp < 0.35 ? 1.0 : 0.65));
      flashWhiteAlpha = lightningFlash * 0.28;
    }

    if (actElapsed < 6.4) {
      // Phase 4A (29s–35.4s): Flag pickup -> step in Puddle hz-mud-t1 (1645, 1185) -> flash Vilakku hz-lamp-t3 (1215, 1020)
      const p4a = clamp01(actElapsed / 6.4);
      const runner = samplePath(
        [
          { x: 2215, y: 1385 },
          { x: 1860, y: 1220 },
          { x: 1645, y: 1185 },
          { x: 1380, y: 1090 },
          { x: 1225, y: 1025 },
        ],
        easeInOut(p4a),
      );
      const puddleTime = actElapsed - 2.3;
      const vilakkuTime = actElapsed - 4.7;
      const seekersBlinded = vilakkuTime >= 0 && vilakkuTime < 2.2;

      if (puddleTime >= 0 && puddleTime < 2.1) {
        const rp = puddleTime / 2.1;
        puddleRipples.push({
          x: 1645,
          y: 1185,
          radius: 16 + rp * 95,
          alpha: Math.max(0, 1 - rp),
          soft: false,
        });
        noiseRings.push({
          x: 1645,
          y: 1185,
          radius: 26 + rp * 210,
          alpha: Math.max(0, (1 - rp) * 0.9),
          color: '#38bdf8',
        });
      }

      if (vilakkuTime >= 0 && vilakkuTime < 1.3) {
        const vp = vilakkuTime / 1.3;
        noiseRings.push({
          x: 1215,
          y: 1020,
          radius: 25 + vp * 225,
          alpha: Math.max(0, 1 - vp),
          color: '#fef08a',
        });
        particles.push(...makeBurstParticles(1215, 1020, vilakkuTime, 18, '#fef08a', 74, 1.0));
      }

      const seeker1 = samplePath(
        [
          { x: 1030, y: 975 },
          { x: 1140, y: 1005 },
        ],
        clamp01(actElapsed / 4.7),
      );
      const seeker2 = samplePath(
        [
          { x: 1410, y: 960 },
          { x: 1295, y: 1015 },
        ],
        clamp01(actElapsed / 4.7),
      );

      actors = [
        {
          id: 'tvm-h1',
          name: 'Meera',
          role: 'HIDER',
          x: runner.x,
          y: runner.y,
          angle: runner.angle,
          avatar: HIDER_AVATAR_A,
          isSelf: true,
          hidden: false,
          caught: false,
          frozen: false,
          alerted: false,
          carryingFlag: actElapsed > 0.4,
          speedBoost: true,
        },
        {
          id: 'tvm-s1',
          name: 'Museum Sweeper',
          role: 'SEEKER',
          x: seeker1.x,
          y: seeker1.y,
          angle: seeker1.angle,
          avatar: SEEKER_AVATAR,
          isSelf: false,
          hidden: false,
          caught: false,
          frozen: false,
          alerted: !seekersBlinded,
          blinded: seekersBlinded,
          label: seekersBlinded ? 'BLINDED!' : undefined,
          labelColor: '#fde047',
        },
        {
          id: 'tvm-s2',
          name: 'Kowdiar Watch',
          role: 'SEEKER',
          x: seeker2.x,
          y: seeker2.y,
          angle: seeker2.angle,
          avatar: SEEKER_AVATAR,
          isSelf: false,
          hidden: false,
          caught: false,
          frozen: false,
          alerted: !seekersBlinded,
          blinded: seekersBlinded,
          label: seekersBlinded ? 'BLINDED!' : undefined,
          labelColor: '#fde047',
        },
      ];
      if (!seekersBlinded) {
        visionCones = [
          buildCone(map, seeker1.x, seeker1.y, seeker1.angle, 250, Math.PI * 0.46, puddleTime > 0 ? 'ALERT' : 'PATROL'),
          buildCone(map, seeker2.x, seeker2.y, seeker2.angle, 240, Math.PI * 0.44, puddleTime > 0 ? 'ALERT' : 'PATROL'),
        ];
      }

      flagState = {
        status: actElapsed < 0.4 ? 'AT_PICKUP' : 'CARRIED',
        x: runner.x,
        y: runner.y,
        carrierId: 'tvm-h1',
        carrierName: 'Meera',
        catchesUsed: 0,
        maxCatches: 2,
      };

      if (seekersBlinded) {
        actionCallout = 'VILAKKU FLASHED! SEEKERS BLINDED · SHADOW ZONE CREATED';
      } else if (puddleTime >= 0) {
        actionCallout = 'MONSOON PUDDLE RIPPLE ALERT! SEEKERS CONVERGING';
      } else {
        actionCallout = 'TRIVANDRUM FLAG CAPTURED AT KOWDIAR STAND';
      }

      camX = runner.x;
      camY = runner.y;
      cineHeight = lerp(15.5, 13.0, p4a);
      cineOffsetX = lerp(8, -4, p4a);
      cineOffsetZ = 13.5;
    } else {
      // Phase 4B (35.4s–40s): Lightning Strike & Heroic Hoist at Napier Mast (295, 225)!
      const p4b = clamp01((actElapsed - 6.4) / 4.6);
      const hoisted = actElapsed >= 9.2;
      const runner = samplePath(
        [
          { x: 430, y: 315 },
          { x: 350, y: 260 },
          { x: 305, y: 230 },
        ],
        easeInOut(Math.min(1, p4b * 1.45)),
      );
      const chaser = samplePath(
        [
          { x: 455, y: 420 },
          { x: 385, y: 295 },
        ],
        p4b,
      );

      actors = [
        {
          id: 'tvm-h1',
          name: 'Meera',
          role: 'HIDER',
          x: runner.x,
          y: runner.y,
          angle: runner.angle,
          avatar: HIDER_AVATAR_A,
          isSelf: true,
          hidden: false,
          caught: false,
          frozen: false,
          alerted: false,
          carryingFlag: !hoisted,
          label: hoisted ? 'FLAG HOISTED!' : undefined,
          labelColor: '#fb7185',
        },
        {
          id: 'tvm-s3',
          name: 'Palayam Guard',
          role: 'SEEKER',
          x: chaser.x,
          y: chaser.y,
          angle: chaser.angle,
          avatar: SEEKER_AVATAR,
          isSelf: false,
          hidden: false,
          caught: false,
          frozen: false,
          alerted: true,
        },
      ];
      visionCones = [
        buildCone(map, chaser.x, chaser.y, chaser.angle, 260, Math.PI * 0.45, 'ALERT'),
      ];

      flagState = {
        status: hoisted ? 'HOISTED' : 'CARRIED',
        x: hoisted ? 295 : runner.x,
        y: hoisted ? 225 : runner.y,
        carrierId: hoisted ? null : 'tvm-h1',
        carrierName: hoisted ? null : 'Meera',
        catchesUsed: 0,
        maxCatches: 2,
      };

      if (hoisted) {
        particles = [
          ...makeBurstParticles(295, 225, actElapsed - 9.2, 22, '#fb7185', 82, 1.6),
          ...makeBurstParticles(295, 225, actElapsed - 9.2, 14, '#fbbf24', 58, 1.5),
        ];
        actionCallout = 'TRIVANDRUM HERITAGE FLAG HOISTED AT NAPIER MAST!';
      } else if (lightningFlash > 0.15) {
        actionCallout = 'MONSOON LIGHTNING STRIKES! DASH FOR NAPIER MAST!';
      } else {
        actionCallout = 'FINAL SPRINT TO NAPIER GROUNDS FLAGPOLE!';
      }

      camX = lerp(395, 305, easeInOut(p4b));
      camY = lerp(310, 232, easeInOut(p4b));
      cineHeight = lerp(13.5, 11.5, easeInOut(p4b));
      cineOffsetX = lerp(-6, 5, p4b);
      cineOffsetZ = lerp(12.5, 10.8, p4b);
      lookAtHeight = hoisted ? 2.4 : 1.3;
    }
  }

  // ============================================================================
  // ACT 5: FINALE — Old Trivandrum Memory Photo Pedestal & Title Lockup (40s – 46s)
  // ============================================================================
  else {
    addCue('act5-memory', 40.9, 'MEMORY_CHIME');
    addCue('act5-end', 42.6, 'TITLE_HIT');

    const unlocked = actElapsed >= 0.9;
    if (unlocked) {
      unlockedPhotoIds = ['old_tvm_napier'];
    }
    showEndCard = actElapsed >= 2.3;

    const hPos = samplePath(
      [
        { x: 1215, y: 855 },
        { x: 1285, y: 850 },
      ],
      easeInOut(clamp01(actElapsed / 1.4)),
    );

    actors = [
      {
        id: 'fin-h1',
        name: 'Meera',
        role: 'HIDER',
        x: hPos.x,
        y: hPos.y,
        angle: hPos.angle,
        avatar: HIDER_AVATAR_A,
        isSelf: true,
        hidden: false,
        caught: false,
        frozen: false,
        alerted: false,
      },
      {
        id: 'fin-h2',
        name: 'Arjun',
        role: 'HIDER',
        x: 1345,
        y: 880,
        angle: Math.PI * 0.85,
        avatar: HIDER_AVATAR_B,
        isSelf: false,
        hidden: false,
        caught: false,
        frozen: false,
        alerted: false,
      },
    ];

    if (unlocked) {
      particles = makeBurstParticles(1300, 850, actElapsed - 0.9, 18, '#fbbf24', 64, 1.4);
    }

    camX = 1295;
    camY = 855;
    cineHeight = lerp(10.5, 22.0, easeInOut(actProgress));
    cineOffsetX = lerp(-4, 8, easeInOut(actProgress));
    cineOffsetZ = lerp(9.5, 16.5, easeInOut(actProgress));
    cineFov = 41;
    lookAtHeight = 1.4;
    actionCallout = unlocked && !showEndCard ? 'OLD TRIVANDRUM MEMORY UNLOCKED (c. 1958)' : null;
  }

  // Ambient raindrop puddle ripples across Trivandrum / Venice when raining
  if (weather === 'MONSOON_RAIN') {
    for (const hz of map.hazards) {
      if (hz.kind !== 'MUD_PUDDLE') continue;
      const phase = (tSec * 1.15 + hz.x * 0.013) % 1;
      puddleRipples.push({
        x: hz.x + Math.sin(hz.y + Math.floor(tSec)) * 12,
        y: hz.y + Math.cos(hz.x + Math.floor(tSec)) * 10,
        radius: 6 + phase * (hz.radius * 0.62),
        alpha: (1 - phase) * 0.42,
        soft: true,
      });
    }
  }

  const renderState: WorldRenderState = {
    animTime: tSec,
    camX,
    camY,
    cinematicCamera: {
      lookAtX: camX,
      lookAtY: camY,
      lookAtHeight,
      offsetX: cineOffsetX,
      height: cineHeight,
      offsetZ: cineOffsetZ,
      fov: cineFov,
    },
    difficulty: weather === 'MONSOON_RAIN' ? 'MONSOON' : 'DUSK',
    weatherState: {
      current: weather,
      label: weather === 'MONSOON_RAIN' ? 'Monsoon Rain' : 'Golden Dusk',
      timeLeft: 60,
      intensity: weather === 'MONSOON_RAIN' ? 0.92 : 0.25,
      nextWeather: 'CLEAR',
      seekerVisionMult: 1,
      openAreaSpeedMult: 1,
      lightningFlash,
      lightningRevealLeft: lightningFlash > 0 ? 1.5 : 0,
    },
    headStartLeft: 0,
    elapsedTime: tSec,
    selfRole: 'HIDER',
    viewerPos: actors[0] ? { x: actors[0].x, y: actors[0].y } : { x: camX, y: camY },
    nearbyHidingSpotId,
    hideRingRadius: 42,
    baseActive,
    flagState,
    boxHuntState,
    lamps,
    actors,
    visionCones,
    collectibles,
    bells,
    noiseRings,
    puddleRipples,
    teamPings: [],
    pebbles: [],
    footprints: [],
    particles,
    unlockedPhotoIds,
    worldPrompt,
  };

  return {
    act,
    map,
    renderState,
    overlay: {
      actIndex: act.index,
      actProgress,
      fadeBlackAlpha,
      flashWhiteAlpha,
      showPrologueCarnos,
      showEndCard,
      chapterLabel: act.chapterLabel,
      headline: act.title,
      subline: act.subtitle,
      modeBadge: act.modeBadge,
      actionCallout,
    },
    cues,
  };
}
