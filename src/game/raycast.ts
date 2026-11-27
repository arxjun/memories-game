import { ObstacleRect, Vec2 } from './types.ts';

export function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function distSq(a: Vec2, b: Vec2): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return dx * dx + dy * dy;
}

export function dist(a: Vec2, b: Vec2): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function normalizeAngle(a: number): number {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export function lerpAngle(current: number, target: number, t: number): number {
  const diff = normalizeAngle(target - current);
  return normalizeAngle(current + diff * Math.min(1, t));
}

/**
 * Resolves circle vs AABB collisions with smooth wall sliding,
 * respecting walkable bridges over water obstacles.
 */
export function resolveCircleWorldCollision(
  pos: Vec2,
  radius: number,
  obstacles: ObstacleRect[],
  bridges: { x: number; y: number; w: number; h: number }[],
  worldW: number,
  worldH: number,
): Vec2 {
  let x = clamp(pos.x, radius + 14, worldW - radius - 14);
  let y = clamp(pos.y, radius + 14, worldH - radius - 14);

  const onBridge = bridges.some(
    (b) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h,
  );

  for (let pass = 0; pass < 2; pass++) {
    for (const rect of obstacles) {
      if (rect.kind === 'WATER' && onBridge) {
        continue;
      }
      const nearestX = clamp(x, rect.x, rect.x + rect.w);
      const nearestY = clamp(y, rect.y, rect.y + rect.h);
      const dx = x - nearestX;
      const dy = y - nearestY;
      const d2 = dx * dx + dy * dy;

      if (d2 < radius * radius) {
        const d = Math.sqrt(d2);
        if (d > 0.0001) {
          const overlap = radius - d;
          x += (dx / d) * overlap;
          y += (dy / d) * overlap;
        } else {
          // Center inside rect: push out along nearest edge
          const leftPen = x - rect.x;
          const rightPen = rect.x + rect.w - x;
          const topPen = y - rect.y;
          const bottomPen = rect.y + rect.h - y;
          const minPen = Math.min(leftPen, rightPen, topPen, bottomPen);
          if (minPen === leftPen) x = rect.x - radius;
          else if (minPen === rightPen) x = rect.x + rect.w + radius;
          else if (minPen === topPen) y = rect.y - radius;
          else y = rect.y + rect.h + radius;
        }
      }
    }
  }

  return { x, y };
}

/**
 * Ray vs AABB slab intersection. Returns distance t in [0, maxDist] or maxDist.
 */
function rayRectIntersect(
  ox: number,
  oy: number,
  dx: number,
  dy: number,
  maxDist: number,
  rect: ObstacleRect,
): number {
  const invX = dx !== 0 ? 1 / dx : 1e9;
  const invY = dy !== 0 ? 1 / dy : 1e9;

  const t1 = (rect.x - ox) * invX;
  const t2 = (rect.x + rect.w - ox) * invX;
  const t3 = (rect.y - oy) * invY;
  const t4 = (rect.y + rect.h - oy) * invY;

  const tmin = Math.max(Math.min(t1, t2), Math.min(t3, t4));
  const tmax = Math.min(Math.max(t1, t2), Math.max(t3, t4));

  if (tmax < 0 || tmin > tmax || tmin > maxDist) {
    return maxDist;
  }
  return tmin >= 0 ? tmin : maxDist;
}

export function castVisionRay(
  ox: number,
  oy: number,
  angle: number,
  maxDist: number,
  visionBlockers: ObstacleRect[],
  worldW: number,
  worldH: number,
): Vec2 {
  const dx = Math.cos(angle);
  const dy = Math.sin(angle);
  let bestT = maxDist;

  // World bounds
  if (dx < 0) bestT = Math.min(bestT, (12 - ox) / dx);
  else if (dx > 0) bestT = Math.min(bestT, (worldW - 12 - ox) / dx);
  if (dy < 0) bestT = Math.min(bestT, (12 - oy) / dy);
  else if (dy > 0) bestT = Math.min(bestT, (worldH - 12 - oy) / dy);

  for (const rect of visionBlockers) {
    // Quick bounding check
    if (
      Math.abs(rect.x + rect.w * 0.5 - ox) > maxDist + rect.w ||
      Math.abs(rect.y + rect.h * 0.5 - oy) > maxDist + rect.h
    ) {
      continue;
    }
    const hitT = rayRectIntersect(ox, oy, dx, dy, bestT, rect);
    if (hitT < bestT) bestT = hitT;
  }

  return {
    x: ox + dx * bestT,
    y: oy + dy * bestT,
  };
}

export function computeVisionPolygon(
  origin: Vec2,
  facingAngle: number,
  fov: number,
  range: number,
  visionBlockers: ObstacleRect[],
  worldW: number,
  worldH: number,
  rayCount = 34,
): Vec2[] {
  const pts: Vec2[] = [{ x: origin.x, y: origin.y }];
  const startAngle = facingAngle - fov * 0.5;
  for (let i = 0; i <= rayCount; i++) {
    const a = startAngle + (fov * i) / rayCount;
    pts.push(castVisionRay(origin.x, origin.y, a, range, visionBlockers, worldW, worldH));
  }
  return pts;
}

export function hasLineOfSight(
  from: Vec2,
  to: Vec2,
  visionBlockers: ObstacleRect[],
): boolean {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const d = Math.hypot(dx, dy);
  if (d < 1) return true;
  const ndx = dx / d;
  const ndy = dy / d;

  for (const rect of visionBlockers) {
    const hitT = rayRectIntersect(from.x, from.y, ndx, ndy, d, rect);
    if (hitT < d - 2) {
      return false;
    }
  }
  return true;
}
