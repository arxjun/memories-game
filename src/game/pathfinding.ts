import type { MapDefinition, ObstacleRect, Vec2 } from './types.ts';

export interface NavGrid {
  cellSize: number;
  cols: number;
  rows: number;
  width: number;
  height: number;
  blocked: Uint8Array;
}

const navGridCache = new WeakMap<MapDefinition, NavGrid>();

function pointInExpandedRect(
  px: number,
  py: number,
  r: ObstacleRect,
  pad: number,
): boolean {
  return (
    px >= r.x - pad &&
    px <= r.x + r.w + pad &&
    py >= r.y - pad &&
    py <= r.y + r.h + pad
  );
}

function pointOnBridge(
  px: number,
  py: number,
  bridges: { x: number; y: number; w: number; h: number }[],
): boolean {
  for (const b of bridges) {
    if (px >= b.x + 2 && px <= b.x + b.w - 2 && py >= b.y + 2 && py <= b.y + b.h - 2) {
      return true;
    }
  }
  return false;
}

export function getMapNavGrid(map: MapDefinition, cellSize = 36): NavGrid {
  const existing = navGridCache.get(map);
  if (existing && existing.cellSize === cellSize) return existing;

  const cols = Math.max(4, Math.ceil(map.width / cellSize));
  const rows = Math.max(4, Math.ceil(map.height / cellSize));
  const blocked = new Uint8Array(cols * rows);
  const pad = 16;

  for (let gy = 0; gy < rows; gy++) {
    const wy = (gy + 0.5) * cellSize;
    for (let gx = 0; gx < cols; gx++) {
      const wx = (gx + 0.5) * cellSize;
      if (wx < 18 || wx > map.width - 18 || wy < 18 || wy > map.height - 18) {
        blocked[gy * cols + gx] = 1;
        continue;
      }
      const onBridge = pointOnBridge(wx, wy, map.bridges);
      let hit = false;
      for (const obs of map.obstacles) {
        if (obs.kind === 'WATER' && onBridge) continue;
        if (pointInExpandedRect(wx, wy, obs, pad)) {
          hit = true;
          break;
        }
      }
      blocked[gy * cols + gx] = hit ? 1 : 0;
    }
  }

  const grid: NavGrid = {
    cellSize,
    cols,
    rows,
    width: map.width,
    height: map.height,
    blocked,
  };
  navGridCache.set(map, grid);
  return grid;
}

function findNearestWalkableCell(
  grid: NavGrid,
  gx: number,
  gy: number,
): { gx: number; gy: number } | null {
  const clampX = Math.max(0, Math.min(grid.cols - 1, gx));
  const clampY = Math.max(0, Math.min(grid.rows - 1, gy));
  if (!grid.blocked[clampY * grid.cols + clampX]) {
    return { gx: clampX, gy: clampY };
  }
  for (let radius = 1; radius <= 5; radius++) {
    let best: { gx: number; gy: number; d: number } | null = null;
    for (let dy = -radius; dy <= radius; dy++) {
      for (let dx = -radius; dx <= radius; dx++) {
        if (Math.abs(dx) !== radius && Math.abs(dy) !== radius) continue;
        const nx = clampX + dx;
        const ny = clampY + dy;
        if (nx < 0 || ny < 0 || nx >= grid.cols || ny >= grid.rows) continue;
        if (!grid.blocked[ny * grid.cols + nx]) {
          const d = dx * dx + dy * dy;
          if (!best || d < best.d) {
            best = { gx: nx, gy: ny, d };
          }
        }
      }
    }
    if (best) return { gx: best.gx, gy: best.gy };
  }
  return null;
}

function hasGridLineOfSight(grid: NavGrid, a: Vec2, b: Vec2): boolean {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dist = Math.hypot(dx, dy);
  if (dist <= grid.cellSize * 0.6) return true;
  const steps = Math.ceil(dist / (grid.cellSize * 0.4));
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const wx = a.x + dx * t;
    const wy = a.y + dy * t;
    const gx = Math.max(0, Math.min(grid.cols - 1, Math.floor(wx / grid.cellSize)));
    const gy = Math.max(0, Math.min(grid.rows - 1, Math.floor(wy / grid.cellSize)));
    if (grid.blocked[gy * grid.cols + gx]) return false;
  }
  return true;
}

/**
 * Computes an obstacle-aware smoothed A* waypoint path from `start` to `goal`.
 * Falls back to `[goal]` when direct line of sight is clear or if no path exists.
 */
export function findGridPath(
  map: MapDefinition,
  start: Vec2,
  goal: Vec2,
  maxSteps = 900,
): Vec2[] {
  const grid = getMapNavGrid(map);
  if (hasGridLineOfSight(grid, start, goal)) {
    return [goal];
  }

  const startCell = findNearestWalkableCell(
    grid,
    Math.floor(start.x / grid.cellSize),
    Math.floor(start.y / grid.cellSize),
  );
  const goalCell = findNearestWalkableCell(
    grid,
    Math.floor(goal.x / grid.cellSize),
    Math.floor(goal.y / grid.cellSize),
  );
  if (!startCell || !goalCell) return [goal];

  const total = grid.cols * grid.rows;
  const startIdx = startCell.gy * grid.cols + startCell.gx;
  const goalIdx = goalCell.gy * grid.cols + goalCell.gx;
  if (startIdx === goalIdx) return [goal];

  const gScore = new Float32Array(total);
  const fScore = new Float32Array(total);
  const cameFrom = new Int32Array(total);
  const closed = new Uint8Array(total);
  const inOpen = new Uint8Array(total);

  gScore.fill(Infinity);
  fScore.fill(Infinity);
  cameFrom.fill(-1);

  const openList: number[] = [startIdx];
  inOpen[startIdx] = 1;
  gScore[startIdx] = 0;
  fScore[startIdx] = Math.hypot(goalCell.gx - startCell.gx, goalCell.gy - startCell.gy);

  const dirs = [
    [1, 0, 1],
    [-1, 0, 1],
    [0, 1, 1],
    [0, -1, 1],
    [1, 1, 1.4142],
    [-1, 1, 1.4142],
    [1, -1, 1.4142],
    [-1, -1, 1.4142],
  ] as const;

  let expanded = 0;
  let foundGoal = false;

  while (openList.length > 0 && expanded < maxSteps) {
    expanded++;
    let bestPos = 0;
    let bestF = fScore[openList[0]];
    for (let i = 1; i < openList.length; i++) {
      const f = fScore[openList[i]];
      if (f < bestF) {
        bestF = f;
        bestPos = i;
      }
    }

    const current = openList[bestPos];
    openList[bestPos] = openList[openList.length - 1];
    openList.pop();
    inOpen[current] = 0;

    if (current === goalIdx) {
      foundGoal = true;
      break;
    }

    closed[current] = 1;
    const cx = current % grid.cols;
    const cy = Math.floor(current / grid.cols);

    for (const [dx, dy, cost] of dirs) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= grid.cols || ny >= grid.rows) continue;
      const nIdx = ny * grid.cols + nx;
      if (closed[nIdx] || grid.blocked[nIdx]) continue;

      // Prevent diagonal corner cutting through blocked corners
      if (dx !== 0 && dy !== 0) {
        if (grid.blocked[cy * grid.cols + nx] || grid.blocked[ny * grid.cols + cx]) {
          continue;
        }
      }

      const tentativeG = gScore[current] + cost;
      if (tentativeG < gScore[nIdx]) {
        cameFrom[nIdx] = current;
        gScore[nIdx] = tentativeG;
        fScore[nIdx] = tentativeG + Math.hypot(goalCell.gx - nx, goalCell.gy - ny);
        if (!inOpen[nIdx]) {
          openList.push(nIdx);
          inOpen[nIdx] = 1;
        }
      }
    }
  }

  if (!foundGoal) return [goal];

  const rawPoints: Vec2[] = [];
  let trace = goalIdx;
  while (trace !== -1 && trace !== startIdx) {
    const gx = trace % grid.cols;
    const gy = Math.floor(trace / grid.cols);
    rawPoints.push({
      x: (gx + 0.5) * grid.cellSize,
      y: (gy + 0.5) * grid.cellSize,
    });
    trace = cameFrom[trace];
  }
  rawPoints.reverse();
  if (rawPoints.length > 0) {
    rawPoints[rawPoints.length - 1] = goal;
  } else {
    rawPoints.push(goal);
  }

  // String-pull smoothing so Seekers take crisp diagonal lines when unobstructed
  const smoothed: Vec2[] = [];
  let anchor = start;
  let i = 0;
  while (i < rawPoints.length) {
    let furthest = i;
    for (let j = rawPoints.length - 1; j > i; j--) {
      if (hasGridLineOfSight(grid, anchor, rawPoints[j])) {
        furthest = j;
        break;
      }
    }
    smoothed.push(rawPoints[furthest]);
    anchor = rawPoints[furthest];
    i = furthest + 1;
  }

  return smoothed.length > 0 ? smoothed : [goal];
}
