import { dist } from './raycast';
import type { MapDefinition, Vec2 } from './types';

export type GroundSurface = 'MUD' | 'STONE' | 'FROND' | 'WOOD' | 'SAND';

export interface StoneZoneRect {
  x: number;
  y: number;
  w: number;
  h: number;
  label?: string;
}

export interface StoneZoneCircle {
  x: number;
  y: number;
  radius: number;
  label?: string;
}

export interface SandZoneEllipse {
  x: number;
  y: number;
  rx: number;
  ry: number;
}

function pointToSegmentDist(px: number, py: number, x1: number, y1: number, x2: number, y2: number): number {
  const vx = x2 - x1;
  const vy = y2 - y1;
  const lenSq = vx * vx + vy * vy;
  if (lenSq <= 0.0001) return Math.hypot(px - x1, py - y1);
  const t = Math.max(0, Math.min(1, ((px - x1) * vx + (py - y1) * vy) / lenSq));
  const cx = x1 + vx * t;
  const cy = y1 + vy * t;
  return Math.hypot(px - cx, py - cy);
}

export function getStoneCourtyardRects(map: MapDefinition): StoneZoneRect[] {
  const rects: StoneZoneRect[] = [];

  // Every house & stone altar sits on a dressed granite plinth apron (~28px wider on each side)
  for (const o of map.obstacles) {
    if (o.kind === 'HOUSE' || o.kind === 'ALTAR') {
      const margin = o.kind === 'HOUSE' ? 28 : 24;
      rects.push({
        x: o.x - margin,
        y: o.y - margin,
        w: o.w + margin * 2,
        h: o.h + margin * 2,
      });
    }
  }

  if (map.id === 'kollam-ashtamudi') {
    // Ashtamudi granite quays
    rects.push({ x: 1796, y: 70, w: 68, h: 1720, label: 'Ashtamudi West Quay' });
    rects.push({ x: 1968, y: 70, w: 72, h: 1720, label: 'Ashtamudi East Quay' });
    // Chinnakada cross-avenue stone roads
    rects.push({ x: 1255, y: 675, w: 110, h: 480 });
    rects.push({ x: 1065, y: 865, w: 490, h: 100 });
    // Thevally Palace Royal Nadumuttam granite courtyard
    rects.push({ x: 2215, y: 425, w: 195, h: 235, label: 'Thevally Granite Courtyard' });
  } else if (map.id === 'backwater-kadavu') {
    // Granite Kadavu steps near each canal bridge landing
    for (const b of map.bridges) {
      rects.push({ x: b.x - 42, y: b.y - 34, w: b.w + 84, h: 36 });
      rects.push({ x: b.x - 42, y: b.y + b.h - 2, w: b.w + 84, h: 36 });
    }
    // Punnamada Ferry Pavilion stone terrace
    rects.push({
      x: map.safeBase.x - 16,
      y: map.safeBase.y - 16,
      w: map.safeBase.w + 32,
      h: map.safeBase.h + 32,
    });
  } else if (map.id === 'temple-agraharam') {
    // Central Napier Museum granite promenade & garden courtyard
    rects.push({ x: 915, y: 475, w: 570, h: 380, label: 'Napier Museum Granite Plaza' });
    // East Fort Heritage Arch north stone terrace
    rects.push({ x: 1060, y: 20, w: 340, h: 155, label: 'East Fort Granite Gate Plaza' });
    // Napier Grounds flagpole stone plaza
    rects.push({ x: 215, y: 155, w: 175, h: 135, label: 'Napier Flagpole Stone Yard' });
    // Botanical Lily Pond stone perimeter promenade
    rects.push({ x: 1800, y: 150, w: 395, h: 285, label: 'Botanical Lily Pond Walk' });
  }

  return rects;
}

export function getStoneCourtyardCircles(map: MapDefinition): StoneZoneCircle[] {
  const circles: StoneZoneCircle[] = [];
  if (map.id === 'kollam-ashtamudi') {
    circles.push({ x: 257, y: 417, radius: 135, label: 'Tangasseri Lighthouse Plaza' });
    circles.push({ x: 1310, y: 915, radius: 185, label: 'Chinnakada Clock Square' });
  } else if (map.id === 'backwater-kadavu') {
    circles.push({ x: 1248, y: 758, radius: 96, label: 'Pathiramanal Stone Terrace' });
  } else if (map.id === 'temple-agraharam') {
    circles.push({ x: 1962, y: 647, radius: 138, label: 'Museum Banyan Stone Plaza' });
    circles.push({ x: 2235, y: 1395, radius: 92, label: 'Kowdiar Flag Stand Stone' });
  }
  return circles;
}

export function getCoastalSandZones(map: MapDefinition): SandZoneEllipse[] {
  if (map.id === 'kollam-ashtamudi') {
    return [{ x: 235, y: 205, rx: 210, ry: 150 }];
  }
  return [];
}

/**
 * Classifies the ground material under `(pos.x, pos.y)` for both 3D ground dressing
 * and the randomized footstep sound engine ('MUD' path vs 'STONE' courtyard vs 'WOOD'/'FROND'/'SAND').
 */
export function detectGroundSurface(map: MapDefinition, pos: Vec2): GroundSurface {
  // 1. Dry palm fronds crackle above any paved/unpaved layer
  for (const hz of map.hazards) {
    if (hz.kind === 'DRY_FRONDS' && dist(pos, hz) <= hz.radius) {
      return 'FROND';
    }
  }

  // 2. Mud puddles & swampy patches always register as wet MUD
  for (const hz of map.hazards) {
    if (hz.kind === 'MUD_PUDDLE' && dist(pos, hz) <= hz.radius) {
      return 'MUD';
    }
  }

  // 3. Timber bridges & boat jetties
  for (const b of map.bridges) {
    if (pos.x >= b.x && pos.x <= b.x + b.w && pos.y >= b.y && pos.y <= b.y + b.h) {
      return 'WOOD';
    }
  }
  if (
    map.id === 'kollam-ashtamudi' &&
    pos.x >= map.safeBase.x - 10 &&
    pos.x <= map.safeBase.x + map.safeBase.w + 10 &&
    pos.y >= map.safeBase.y - 10 &&
    pos.y <= map.safeBase.y + map.safeBase.h + 18
  ) {
    return 'WOOD';
  }

  // 4. Venice of the East canal muddy bund walkways (right along canals)
  if (map.id === 'backwater-kadavu') {
    if ((pos.y >= 655 && pos.y <= 692) || (pos.y >= 822 && pos.y <= 860)) {
      // Near bridge ramps it steps onto granite; elsewhere damp clay/mud bund
      const nearBridge = map.bridges.some(
        (b) => pos.x >= b.x - 38 && pos.x <= b.x + b.w + 38,
      );
      if (!nearBridge) return 'MUD';
    }
  }

  // 5. Stone courtyards, granite plazas, temple Nadappanthal & house plinth aprons
  const stoneRects = getStoneCourtyardRects(map);
  for (const r of stoneRects) {
    if (pos.x >= r.x && pos.x <= r.x + r.w && pos.y >= r.y && pos.y <= r.y + r.h) {
      return 'STONE';
    }
  }
  const stoneCircles = getStoneCourtyardCircles(map);
  for (const c of stoneCircles) {
    if (Math.hypot(pos.x - c.x, pos.y - c.y) <= c.radius) {
      return 'STONE';
    }
  }

  // Flagstone walkways connecting landmarks
  const cx = map.width * 0.48;
  const cy = map.height * 0.55;
  if (
    pointToSegmentDist(pos.x, pos.y, map.playerSpawn.x, map.playerSpawn.y, cx, cy) <= 24 ||
    pointToSegmentDist(
      pos.x,
      pos.y,
      cx,
      cy,
      map.safeBase.x + map.safeBase.w * 0.5,
      map.safeBase.y + 40,
    ) <= 24
  ) {
    return 'STONE';
  }
  if (map.flagObjective) {
    if (
      pointToSegmentDist(
        pos.x,
        pos.y,
        map.flagObjective.pickup.x,
        map.flagObjective.pickup.y,
        map.width * 0.5,
        map.height * 0.56,
      ) <= 20 ||
      pointToSegmentDist(
        pos.x,
        pos.y,
        map.width * 0.5,
        map.height * 0.56,
        map.flagObjective.hoistPole.x,
        map.flagObjective.hoistPole.y,
      ) <= 20
    ) {
      return 'STONE';
    }
  }

  // 6. Coastal sandy cove strips
  for (const s of getCoastalSandZones(map)) {
    const nx = (pos.x - s.x) / s.rx;
    const ny = (pos.y - s.y) / s.ry;
    if (nx * nx + ny * ny <= 1) {
      return 'SAND';
    }
  }

  // 7. Default unpaved earthy/monsoon footpaths across the compound -> MUD
  return 'MUD';
}
