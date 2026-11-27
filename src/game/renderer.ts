import { dist, hasLineOfSight } from './raycast';
import {
  BoxHuntRuntimeState,
  FlagRuntimeState,
  MapDefinition,
  ObstacleRect,
  PlayerRole,
  Vec2,
  WeatherRuntimeState,
} from './types';

export function buildMapGroundCache(map: MapDefinition): HTMLCanvasElement | null {
  const off = document.createElement('canvas');
  off.width = map.width;
  off.height = map.height;
  const g = off.getContext('2d');
  if (!g) return null;

  const { width, height, groundTint } = map;
  const areaScale = (width * height) / (1440 * 960);

  // Rich layered earthen base gradient tailored to each Kerala region
  const baseGrad = g.createLinearGradient(0, 0, width, height);
  baseGrad.addColorStop(0, groundTint);
  baseGrad.addColorStop(
    0.5,
    map.id === 'kollam-ashtamudi'
      ? '#2c241b'
      : map.id === 'backwater-kadavu'
        ? '#263321'
        : '#2b211a',
  );
  baseGrad.addColorStop(
    1,
    map.id === 'kollam-ashtamudi'
      ? '#231d16'
      : map.id === 'backwater-kadavu'
        ? '#1d2619'
        : '#211913',
  );
  g.fillStyle = baseGrad;
  g.fillRect(0, 0, width, height);

  let seed = map.index * 9973 + 137;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  // Multi-layered natural soil, laterite loam, coastal sand & mossy damp earth patches
  const patchCount = Math.round(520 * areaScale);
  for (let i = 0; i < patchCount; i++) {
    const rx = rand() * width;
    const ry = rand() * height;
    const rr = 22 + rand() * 68;
    const mod = i % 4;
    g.fillStyle =
      mod === 0
        ? 'rgba(34, 62, 34, 0.16)'
        : mod === 1
          ? 'rgba(132, 76, 42, 0.13)'
          : mod === 2
            ? 'rgba(84, 68, 52, 0.11)'
            : 'rgba(14, 10, 7, 0.12)';
    g.beginPath();
    g.ellipse(rx, ry, rr, rr * (0.55 + rand() * 0.45), rand() * Math.PI, 0, Math.PI * 2);
    g.fill();
  }

  // Fine granular laterite gravel & ground micro-texture
  const grainCount = Math.round(2400 * areaScale);
  for (let i = 0; i < grainCount; i++) {
    const gx = rand() * width;
    const gy = rand() * height;
    const r = 0.8 + rand() * 1.9;
    g.fillStyle =
      i % 3 === 0
        ? 'rgba(175, 132, 92, 0.10)'
        : i % 3 === 1
          ? 'rgba(22, 16, 12, 0.14)'
          : 'rgba(72, 96, 56, 0.10)';
    g.fillRect(gx, gy, r, r);
  }

  const drawFlagstonePath = (x1: number, y1: number, x2: number, y2: number, pathW: number) => {
    const d = Math.hypot(x2 - x1, y2 - y1);
    const steps = Math.floor(d / 30);
    // Subtle worn dirt bedding underneath flagstones
    g.save();
    g.strokeStyle = 'rgba(74, 58, 43, 0.34)';
    g.lineWidth = pathW + 14;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(x1, y1);
    g.lineTo(x2, y2);
    g.stroke();
    g.restore();

    for (let s = 0; s <= steps; s++) {
      const t = s / Math.max(1, steps);
      const px = x1 + (x2 - x1) * t + (rand() - 0.5) * 9;
      const py = y1 + (y2 - y1) * t + (rand() - 0.5) * 9;
      const sw = pathW * (0.72 + rand() * 0.3);
      const sh = 16 + rand() * 12;
      g.save();
      g.translate(px, py);
      g.rotate((rand() - 0.5) * 0.22);
      // Stone bevel shadow
      g.fillStyle = 'rgba(15, 11, 8, 0.28)';
      g.beginPath();
      g.roundRect(-sw * 0.5 + 1.5, -sh * 0.5 + 2, sw, sh, 4);
      g.fill();
      // Weathered granite slab tone
      const tone = 104 + Math.floor(rand() * 24);
      g.fillStyle = `rgba(${tone + 10}, ${tone}, ${tone - 14}, 0.42)`;
      g.beginPath();
      g.roundRect(-sw * 0.5, -sh * 0.5, sw, sh, 4);
      g.fill();
      // Top-left sunlit highlight edge
      g.strokeStyle = 'rgba(225, 208, 185, 0.16)';
      g.lineWidth = 1;
      g.stroke();
      g.restore();
    }
  };

  drawFlagstonePath(
    map.playerSpawn.x,
    map.playerSpawn.y,
    map.width * 0.48,
    map.height * 0.55,
    36,
  );
  drawFlagstonePath(
    map.width * 0.48,
    map.height * 0.55,
    map.safeBase.x + map.safeBase.w * 0.5,
    map.safeBase.y + 40,
    36,
  );
  if (map.flagObjective) {
    drawFlagstonePath(
      map.flagObjective.pickup.x,
      map.flagObjective.pickup.y,
      map.width * 0.5,
      map.height * 0.56,
      28,
    );
    drawFlagstonePath(
      map.width * 0.5,
      map.height * 0.56,
      map.flagObjective.hoistPole.x,
      map.flagObjective.hoistPole.y,
      28,
    );
  }

  // Courtyard stone plinth aprons under houses with soft ambient occlusion
  for (const rect of map.obstacles) {
    if (rect.kind === 'HOUSE') {
      g.fillStyle = 'rgba(10, 8, 6, 0.28)';
      g.fillRect(rect.x - 14, rect.y - 14, rect.w + 28, rect.h + 28);
      g.fillStyle = 'rgba(138, 122, 102, 0.28)';
      g.fillRect(rect.x - 10, rect.y - 10, rect.w + 20, rect.h + 20);
      g.strokeStyle = 'rgba(54, 42, 32, 0.48)';
      g.lineWidth = 1.5;
      g.strokeRect(rect.x - 10, rect.y - 10, rect.w + 20, rect.h + 20);
    }
  }

  // Traditional Kerala Athappookkalam floral rangoli circles at landmark courtyards
  const drawPookkalam = (cx: number, cy: number, radius: number) => {
    const rings = [
      { r: radius, color: 'rgba(20, 83, 45, 0.55)', petals: 12 },
      { r: radius * 0.78, color: 'rgba(234, 88, 12, 0.65)', petals: 10 },
      { r: radius * 0.56, color: 'rgba(250, 204, 21, 0.72)', petals: 8 },
      { r: radius * 0.34, color: 'rgba(225, 29, 72, 0.75)', petals: 6 },
    ];
    g.save();
    g.translate(cx, cy);
    g.fillStyle = 'rgba(30, 20, 12, 0.38)';
    g.beginPath();
    g.arc(0, 0, radius + 3, 0, Math.PI * 2);
    g.fill();
    for (const ring of rings) {
      g.fillStyle = ring.color;
      for (let i = 0; i < ring.petals; i++) {
        const a = (i * Math.PI * 2) / ring.petals;
        g.beginPath();
        g.ellipse(
          Math.cos(a) * ring.r * 0.45,
          Math.sin(a) * ring.r * 0.45,
          ring.r * 0.55,
          ring.r * 0.28,
          a,
          0,
          Math.PI * 2,
        );
        g.fill();
      }
    }
    g.fillStyle = 'rgba(254, 249, 195, 0.88)';
    g.beginPath();
    g.arc(0, 0, radius * 0.14, 0, Math.PI * 2);
    g.fill();
    g.restore();
  };

  if (map.id === 'kollam-ashtamudi') {
    // 1. Tangasseri Arabian Cove sandy beach apron wrapping the NW coastline
    const sandGrad = g.createRadialGradient(220, 185, 95, 230, 195, 245);
    sandGrad.addColorStop(0, 'rgba(176, 148, 108, 0.48)');
    sandGrad.addColorStop(0.65, 'rgba(148, 120, 82, 0.28)');
    sandGrad.addColorStop(1, 'rgba(110, 86, 56, 0)');
    g.fillStyle = sandGrad;
    g.beginPath();
    g.ellipse(235, 195, 240, 175, 0, 0, Math.PI * 2);
    g.fill();

    // 2. Tangasseri Lighthouse stone & coastal lawn apron
    g.save();
    const lhApron = g.createRadialGradient(257, 417, 40, 257, 417, 145);
    lhApron.addColorStop(0, 'rgba(182, 168, 146, 0.34)');
    lhApron.addColorStop(0.75, 'rgba(128, 115, 96, 0.18)');
    lhApron.addColorStop(1, 'rgba(128, 115, 96, 0)');
    g.fillStyle = lhApron;
    g.beginPath();
    g.arc(257, 417, 145, 0, Math.PI * 2);
    g.fill();
    // Compass rose / octagon cobblestone ring around Tangasseri Lighthouse
    g.strokeStyle = 'rgba(214, 204, 188, 0.24)';
    g.lineWidth = 2;
    g.beginPath();
    g.arc(257, 417, 110, 0, Math.PI * 2);
    g.stroke();
    g.restore();

    // 3. Chinnakada Clock Square heritage roundabout (radial cobblestone + kerb)
    g.save();
    g.fillStyle = 'rgba(38, 34, 32, 0.42)';
    g.beginPath();
    g.arc(1310, 915, 182, 0, Math.PI * 2);
    g.fill();
    // Heritage road avenues meeting Chinnakada Square
    g.fillStyle = 'rgba(44, 39, 36, 0.26)';
    g.fillRect(1265, 680, 90, 470);
    g.fillRect(1075, 875, 470, 80);
    // Concentric brick-cobble bands
    g.strokeStyle = 'rgba(176, 128, 86, 0.28)';
    g.lineWidth = 10;
    g.beginPath();
    g.arc(1310, 915, 142, 0, Math.PI * 2);
    g.stroke();
    // Alternating colonial white/charcoal roundabout kerb blocks
    for (let k = 0; k < 36; k++) {
      const a0 = (k * Math.PI * 2) / 36;
      const a1 = ((k + 0.72) * Math.PI * 2) / 36;
      g.strokeStyle = k % 2 === 0 ? 'rgba(232, 224, 210, 0.42)' : 'rgba(28, 25, 23, 0.55)';
      g.lineWidth = 5;
      g.beginPath();
      g.arc(1310, 915, 176, a0, a1);
      g.stroke();
    }
    g.restore();

    // 4. Ashtamudi Boat Harbour granite quays & iron mooring bollards
    g.fillStyle = 'rgba(116, 108, 100, 0.34)';
    g.fillRect(1810, 75, 50, 1710);
    g.fillRect(1970, 75, 54, 1710);
    g.strokeStyle = 'rgba(220, 212, 200, 0.16)';
    g.lineWidth = 1.5;
    for (let qy = 95; qy < 1775; qy += 28) {
      g.beginPath();
      g.moveTo(1814, qy);
      g.lineTo(1856, qy);
      g.moveTo(1974, qy);
      g.lineTo(2020, qy);
      g.stroke();
    }
    // Iron mooring bollards along the Ashtamudi Quay
    for (let by = 145; by < 1730; by += 160) {
      for (const bx of [1850, 1980]) {
        g.fillStyle = 'rgba(12, 10, 8, 0.5)';
        g.beginPath();
        g.arc(bx + 2, by + 2, 5.5, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = '#44403c';
        g.beginPath();
        g.arc(bx, by, 5, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = '#a8a29e';
        g.beginPath();
        g.arc(bx - 1, by - 1, 2.2, 0, Math.PI * 2);
        g.fill();
      }
    }

    // 5. Thevally Palace Royal Nadumuttam Granite Courtyard
    g.fillStyle = 'rgba(168, 148, 122, 0.24)';
    g.fillRect(2225, 435, 170, 215);
    g.strokeStyle = 'rgba(214, 198, 172, 0.22)';
    g.lineWidth = 1.5;
    g.strokeRect(2232, 442, 156, 200);

    // 6. Quilon Cashew Export Yard woven drying mats with sun-drying cashews
    const drawCashewMat = (mx: number, my: number) => {
      g.fillStyle = 'rgba(162, 114, 58, 0.45)';
      g.fillRect(mx, my, 82, 48);
      g.strokeStyle = 'rgba(110, 72, 32, 0.65)';
      g.lineWidth = 2;
      g.strokeRect(mx, my, 82, 48);
      // Tiny golden-tan cashew nut dots scattered across the mat
      for (let c = 0; c < 36; c++) {
        const cx = mx + 6 + rand() * 70;
        const cy = my + 6 + rand() * 36;
        g.fillStyle = c % 3 === 0 ? 'rgba(234, 179, 8, 0.55)' : 'rgba(194, 120, 62, 0.55)';
        g.beginPath();
        g.arc(cx, cy, 2, 0, Math.PI * 2);
        g.fill();
      }
    };
    drawCashewMat(568, 1292);
    drawCashewMat(662, 1292);

    // 7. Quilon Railway Heritage Gate iron rail spur & timber sleepers beside station facade
    g.save();
    g.fillStyle = 'rgba(64, 56, 48, 0.45)';
    g.fillRect(1265, 146, 330, 30);
    g.fillStyle = '#4a2b14';
    for (let sx = 1272; sx <= 1584; sx += 14) {
      g.fillRect(sx, 149, 6, 24);
    }
    g.strokeStyle = 'rgba(180, 186, 194, 0.55)';
    g.lineWidth = 2.2;
    g.beginPath();
    g.moveTo(1265, 154);
    g.lineTo(1595, 154);
    g.moveTo(1265, 168);
    g.lineTo(1595, 168);
    g.stroke();
    g.restore();

    drawPookkalam(2310, 545, 28);
    drawPookkalam(1310, 785, 22);
    drawPookkalam(180, 1640, 22);
  } else if (map.id === 'backwater-kadavu') {
    // 1. Earthen Kuttanad canal bund walkways & stone boat-landing stairs
    g.fillStyle = 'rgba(124, 96, 62, 0.36)';
    g.fillRect(18, 660, width - 36, 30);
    g.fillRect(18, 825, width - 36, 30);
    g.strokeStyle = 'rgba(72, 52, 30, 0.5)';
    g.lineWidth = 1.5;
    g.strokeRect(18, 660, width - 36, 30);
    g.strokeRect(18, 825, width - 36, 30);

    // Granite Kadavu steps near the 4 canal bridges
    for (const bx of [350, 960, 1410, 1900]) {
      for (let st = 0; st < 3; st++) {
        g.fillStyle = st % 2 === 0 ? 'rgba(140, 134, 126, 0.44)' : 'rgba(92, 86, 80, 0.44)';
        g.fillRect(bx - 36, 666 + st * 7, 30, 5);
        g.fillRect(bx + 128, 828 + st * 7, 30, 5);
      }
    }

    // 2. Flooded below-sea-level Kuttanad Kayal Nilam rice paddy terraces
    const drawPaddyPlot = (px: number, py: number, pw: number, ph: number) => {
      g.save();
      // Outer raised muddy earthen bund
      g.fillStyle = 'rgba(104, 72, 42, 0.62)';
      g.beginPath();
      g.roundRect(px - 6, py - 6, pw + 12, ph + 12, 12);
      g.fill();

      // Flooded shallow paddy basin gradient
      const pGrad = g.createLinearGradient(px, py, px + pw, py + ph);
      pGrad.addColorStop(0, 'rgba(20, 96, 56, 0.62)');
      pGrad.addColorStop(0.5, 'rgba(16, 78, 64, 0.58)');
      pGrad.addColorStop(1, 'rgba(28, 114, 54, 0.62)');
      g.fillStyle = pGrad;
      g.beginPath();
      g.roundRect(px, py, pw, ph, 8);
      g.fill();

      // Inner water irrigation dividers
      g.strokeStyle = 'rgba(134, 239, 172, 0.16)';
      g.lineWidth = 1.5;
      g.strokeRect(px + 4, py + 4, pw - 8, ph - 8);

      // Emerald planted rice sprout rows & subtle water sheen
      for (let ry = py + 12; ry < py + ph - 8; ry += 12) {
        g.strokeStyle = ry % 24 === 0 ? 'rgba(74, 222, 128, 0.28)' : 'rgba(163, 230, 53, 0.22)';
        g.lineWidth = 2;
        g.beginPath();
        g.moveTo(px + 10, ry);
        g.lineTo(px + pw - 10, ry);
        g.stroke();
      }
      // Small wooden water sluice (Thoombu) on bottom bund
      g.fillStyle = '#5c3317';
      g.fillRect(px + pw * 0.48, py + ph - 4, 14, 10);
      g.restore();
    };
    drawPaddyPlot(1580, 95, 310, 102);
    drawPaddyPlot(430, 96, 175, 112);
    drawPaddyPlot(1580, 1388, 305, 100);
    drawPaddyPlot(495, 1365, 290, 118);

    // 3. Alappuzha golden coir fiber (Kayaru) drying skeins & retting mats
    const drawCoirDryingYard = (cx: number, cy: number) => {
      g.fillStyle = 'rgba(138, 96, 46, 0.42)';
      g.fillRect(cx, cy, 86, 44);
      g.strokeStyle = 'rgba(217, 152, 64, 0.65)';
      g.lineWidth = 2;
      for (let ly = cy + 8; ly < cy + 40; ly += 8) {
        g.beginPath();
        g.moveTo(cx + 6, ly);
        g.lineTo(cx + 80, ly);
        g.stroke();
      }
      // Coiled golden coir rope rings
      for (const rx of [cx + 22, cx + 62]) {
        g.strokeStyle = 'rgba(234, 179, 8, 0.62)';
        g.lineWidth = 2.5;
        g.beginPath();
        g.arc(rx, cy + 22, 9, 0, Math.PI * 2);
        g.stroke();
      }
    };
    drawCoirDryingYard(1628, 1265);
    drawCoirDryingYard(408, 232);

    // 4. Champakulam Boatyard slipway logs sloping toward canal
    g.fillStyle = '#5c3317';
    for (let ry = 885; ry <= 942; ry += 14) {
      g.fillRect(195, ry, 105, 5);
    }

    drawPookkalam(1248, 758, 24);
    drawPookkalam(180, 1350, 26);
  } else if (map.id === 'temple-agraharam') {
    // 1. Central Napier Museum Indo-Saracenic Sandstone Courtyard
    g.save();
    g.fillStyle = 'rgba(138, 114, 92, 0.25)';
    g.beginPath();
    g.roundRect(925, 485, 550, 355, 16);
    g.fill();
    g.strokeStyle = 'rgba(214, 196, 172, 0.22)';
    g.lineWidth = 2;
    g.stroke();

    // Trivandrum Botanical Promenade avenues
    g.fillStyle = 'rgba(164, 130, 96, 0.22)';
    g.fillRect(1170, 95, 120, 1140);
    g.fillRect(790, 610, 1090, 95);

    // Subtle laterite-and-sandstone paving grid on Napier Plaza
    g.strokeStyle = 'rgba(68, 54, 42, 0.24)';
    g.lineWidth = 1;
    for (let sx = 945; sx < 1465; sx += 36) {
      g.beginPath();
      g.moveTo(sx, 490);
      g.lineTo(sx, 835);
      g.stroke();
    }
    g.restore();

    // 2. Palayam & Connemara Heritage Arcade Walk
    g.save();
    g.fillStyle = 'rgba(116, 104, 92, 0.26)';
    g.fillRect(310, 195, 142, 1065);
    g.strokeStyle = 'rgba(225, 212, 194, 0.16)';
    g.lineWidth = 1.5;
    g.strokeRect(310, 195, 142, 1065);
    // Decorative octagonal medallion pavers along Library & VJT Town Hall steps
    for (const ky of [475, 810, 1140]) {
      g.strokeStyle = 'rgba(248, 244, 236, 0.32)';
      g.lineWidth = 1.2;
      g.beginPath();
      g.arc(325, ky, 9, 0, Math.PI * 2);
      g.stroke();
    }
    g.restore();

    // 3. Museum Heritage Banyan Plaza circular stone ring
    g.save();
    g.fillStyle = 'rgba(144, 130, 112, 0.28)';
    g.beginPath();
    g.arc(1962, 647, 132, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = 'rgba(220, 206, 186, 0.24)';
    g.lineWidth = 2;
    g.stroke();
    g.restore();

    // 4. Museum Botanical Lily Pond stone border terrace
    g.fillStyle = 'rgba(120, 106, 94, 0.32)';
    g.fillRect(1795, 148, 405, 290);

    // 5. Kanakakunnu Heritage Ring Promenade & Bandstand Terrace
    g.save();
    g.strokeStyle = 'rgba(214, 198, 172, 0.2)';
    g.lineWidth = 8;
    g.beginPath();
    g.arc(1210, 680, 560, 0, Math.PI * 2);
    g.stroke();

    // Kanakakunnu Bandstand circular patio
    g.fillStyle = 'rgba(142, 126, 106, 0.26)';
    g.beginPath();
    g.arc(1439, 1412, 92, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = 'rgba(251, 191, 36, 0.22)';
    g.lineWidth = 2;
    g.stroke();
    g.restore();

    drawPookkalam(1200, 845, 30);
    drawPookkalam(1230, 210, 26);
    drawPookkalam(295, 295, 22);
    drawPookkalam(2235, 1395, 24);
  }

  const scatterCount = Math.round(720 * areaScale);
  for (let i = 0; i < scatterCount; i++) {
    const px = rand() * width;
    const py = rand() * height;
    const roll = rand();
    if (roll < 0.55) {
      g.fillStyle = 'rgba(168, 120, 82, 0.22)';
      g.beginPath();
      g.arc(px, py, 1.2 + rand() * 2, 0, Math.PI * 2);
      g.fill();
    } else if (roll < 0.88) {
      g.strokeStyle = 'rgba(66, 118, 56, 0.28)';
      g.lineWidth = 1.2;
      g.beginPath();
      g.moveTo(px, py);
      g.lineTo(px - 2, py - 5);
      g.moveTo(px, py);
      g.lineTo(px + 2.5, py - 4.5);
      g.stroke();
    } else {
      g.fillStyle = i % 2 === 0 ? 'rgba(244, 63, 94, 0.28)' : 'rgba(253, 224, 71, 0.28)';
      g.beginPath();
      g.arc(px, py, 1.8, 0, Math.PI * 2);
      g.fill();
    }
  }

  // Carved Kerala laterite stone perimeter compound wall with block joints
  g.fillStyle = '#5e2f20';
  g.fillRect(0, 0, width, 18);
  g.fillRect(0, height - 18, width, 18);
  g.fillRect(0, 0, 18, height);
  g.fillRect(width - 18, 0, 18, height);

  g.strokeStyle = 'rgba(28, 13, 8, 0.55)';
  g.lineWidth = 1.5;
  for (let bx = 32; bx < width; bx += 32) {
    g.beginPath();
    g.moveTo(bx, 0);
    g.lineTo(bx, 18);
    g.moveTo(bx, height - 18);
    g.lineTo(bx, height);
    g.stroke();
  }
  for (let by = 32; by < height; by += 32) {
    g.beginPath();
    g.moveTo(0, by);
    g.lineTo(18, by);
    g.moveTo(width - 18, by);
    g.lineTo(width, by);
    g.stroke();
  }
  g.strokeStyle = '#3b1b11';
  g.lineWidth = 3;
  g.strokeRect(17, 17, width - 34, height - 34);

  return off;
}

export function drawMapHazards(
  ctx: CanvasRenderingContext2D,
  map: MapDefinition,
  animTime: number,
  roosterCooldowns: Map<string, number>,
) {
  for (const hz of map.hazards) {
    if (hz.kind === 'DRY_FRONDS') {
      ctx.fillStyle = 'rgba(110, 68, 28, 0.36)';
      ctx.beginPath();
      ctx.arc(hz.x, hz.y, hz.radius, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#a16207';
      ctx.lineWidth = 2.2;
      for (let i = 0; i < 7; i++) {
        const a = (i * Math.PI * 2) / 7 + 0.25;
        ctx.beginPath();
        ctx.moveTo(hz.x + Math.cos(a) * 6, hz.y + Math.sin(a) * 6);
        ctx.lineTo(
          hz.x + Math.cos(a + 0.25) * (hz.radius - 6),
          hz.y + Math.sin(a + 0.25) * (hz.radius - 6),
        );
        ctx.stroke();
      }
    } else if (hz.kind === 'MUD_PUDDLE') {
      ctx.fillStyle = 'rgba(48, 35, 24, 0.88)';
      ctx.beginPath();
      ctx.ellipse(hz.x, hz.y, hz.radius, hz.radius * 0.72, 0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(186, 230, 253, 0.16)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    } else if (hz.kind === 'ROOSTER_SPOT') {
      const cooled = roosterCooldowns.has(hz.id);
      ctx.strokeStyle = cooled ? 'rgba(251, 146, 60, 0.22)' : 'rgba(251, 146, 60, 0.45)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 5]);
      ctx.beginPath();
      ctx.arc(hz.x, hz.y, hz.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      const hop = cooled ? Math.sin(animTime * 18) * 3 : Math.sin(animTime * 4) * 1;
      ctx.save();
      ctx.translate(hz.x, hz.y + hop);
      ctx.fillStyle = '#b45309';
      ctx.beginPath();
      ctx.ellipse(0, 0, 10, 7, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#14532d';
      ctx.beginPath();
      ctx.arc(-9, -3, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.arc(8, -5, 3.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else if (hz.kind === 'LAMP_POOL') {
      const flicker = 0.94 + Math.sin(animTime * 5 + hz.x) * 0.06;
      const grad = ctx.createRadialGradient(hz.x, hz.y, 4, hz.x, hz.y, hz.radius * flicker);
      grad.addColorStop(0, 'rgba(251, 191, 36, 0.38)');
      grad.addColorStop(0.65, 'rgba(245, 158, 11, 0.16)');
      grad.addColorStop(1, 'rgba(245, 158, 11, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(hz.x, hz.y, hz.radius * flicker, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#57534e';
      ctx.beginPath();
      ctx.arc(hz.x, hz.y, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.arc(hz.x, hz.y, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawCheenavalaNet(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  facingRight: boolean,
  animTime: number,
) {
  const dir = facingRight ? 1 : -1;
  const dip = Math.sin(animTime * 0.9 + y * 0.02) * 3;
  ctx.save();
  ctx.translate(x, y);

  // Granite abutment pad
  ctx.fillStyle = '#57534e';
  ctx.beginPath();
  ctx.roundRect(-8, -14, 16, 28, 3);
  ctx.fill();

  // Heavy teakwood A-frame fulcrum poles reaching out over Ashtamudi Lake
  const tipX = dir * 48;
  const tipY = dip;
  ctx.strokeStyle = '#5c3317';
  ctx.lineWidth = 4.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, -10);
  ctx.lineTo(tipX * 0.65, -4);
  ctx.moveTo(0, 10);
  ctx.lineTo(tipX * 0.65, 4);
  ctx.stroke();

  // Four cantilevered spreader poles holding the square dip net
  const arms = [
    { x: tipX + dir * 18, y: -22 + dip },
    { x: tipX + dir * 18, y: 22 + dip },
    { x: tipX - dir * 10, y: -20 + dip * 0.5 },
    { x: tipX - dir * 10, y: 20 + dip * 0.5 },
  ];

  // Translucent dark fishing net mesh polygon + fine lattice strands
  ctx.fillStyle = 'rgba(15, 23, 28, 0.42)';
  ctx.beginPath();
  ctx.moveTo(arms[0].x, arms[0].y);
  ctx.lineTo(arms[1].x, arms[1].y);
  ctx.lineTo(arms[3].x, arms[3].y);
  ctx.lineTo(arms[2].x, arms[2].y);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = 'rgba(226, 232, 240, 0.22)';
  ctx.lineWidth = 0.85;
  ctx.stroke();
  for (let i = 1; i <= 3; i++) {
    const t = i / 4;
    ctx.beginPath();
    ctx.moveTo(arms[0].x + (arms[2].x - arms[0].x) * t, arms[0].y + (arms[2].y - arms[0].y) * t);
    ctx.lineTo(arms[1].x + (arms[3].x - arms[1].x) * t, arms[1].y + (arms[3].y - arms[1].y) * t);
    ctx.stroke();
  }

  // Curved teak spreader arms & suspended stone counterweight
  ctx.strokeStyle = '#854d27';
  ctx.lineWidth = 2.4;
  for (const arm of arms) {
    ctx.beginPath();
    ctx.moveTo(tipX * 0.58, 0);
    ctx.lineTo(arm.x, arm.y);
    ctx.stroke();
  }
  ctx.fillStyle = '#78716c';
  ctx.beginPath();
  ctx.arc(-dir * 8, 12, 4.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawMooredKettuvallam(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  angle: number,
  scale: number,
  animTime: number,
) {
  const bob = Math.sin(animTime * 1.4 + y * 0.03) * 1.8;
  ctx.save();
  ctx.translate(x, y + bob);
  ctx.rotate(angle + Math.sin(animTime * 0.8 + x) * 0.025);
  ctx.scale(scale, scale);

  // Subtle water wake shadow
  ctx.fillStyle = 'rgba(4, 18, 22, 0.45)';
  ctx.beginPath();
  ctx.ellipse(2, 4, 34, 12, 0, 0, Math.PI * 2);
  ctx.fill();

  // Dark rosewood canoe hull
  ctx.fillStyle = '#3f1e0e';
  ctx.beginPath();
  ctx.moveTo(-34, 0);
  ctx.quadraticCurveTo(-18, -11, 0, -11);
  ctx.quadraticCurveTo(18, -11, 34, 0);
  ctx.quadraticCurveTo(18, 11, 0, 11);
  ctx.quadraticCurveTo(-18, 11, -34, 0);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#78350f';
  ctx.lineWidth = 1.4;
  ctx.stroke();

  // Woven coir & bamboo Kettuvallam arched roof
  const canopyGrad = ctx.createLinearGradient(0, -9, 0, 9);
  canopyGrad.addColorStop(0, '#a87e41');
  canopyGrad.addColorStop(0.5, '#c79b57');
  canopyGrad.addColorStop(1, '#7c5827');
  ctx.fillStyle = canopyGrad;
  ctx.beginPath();
  ctx.roundRect(-18, -8, 36, 16, 6);
  ctx.fill();

  ctx.strokeStyle = 'rgba(69, 26, 3, 0.55)';
  ctx.lineWidth = 1.2;
  for (let rx = -12; rx <= 12; rx += 6) {
    ctx.beginPath();
    ctx.moveTo(rx, -8);
    ctx.lineTo(rx, 8);
    ctx.stroke();
  }
  ctx.restore();
}

function drawChundanVallam(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  animTime: number,
) {
  const bob = Math.sin(animTime * 1.5 + x * 0.01) * 1.6;
  const glide = Math.sin(animTime * 0.45) * 18;
  ctx.save();
  ctx.translate(x + glide, y + bob);

  // Sleek long snake-boat wake shadow
  ctx.fillStyle = 'rgba(4, 18, 22, 0.45)';
  ctx.beginPath();
  ctx.ellipse(2, 4, 92, 11, 0, 0, Math.PI * 2);
  ctx.fill();

  // Anjali wood hull tapering to high curved Amaram stern prow
  ctx.fillStyle = '#3b1908';
  ctx.beginPath();
  ctx.moveTo(-88, 0);
  ctx.quadraticCurveTo(-45, -10, 0, -9.5);
  ctx.quadraticCurveTo(58, -9, 92, -3);
  ctx.lineTo(95, 0);
  ctx.lineTo(92, 3);
  ctx.quadraticCurveTo(58, 9, 0, 9.5);
  ctx.quadraticCurveTo(-45, 10, -88, 0);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#92400e';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Teak rower benches along hull
  ctx.strokeStyle = '#b45309';
  ctx.lineWidth = 1.5;
  for (let bx = -64; bx <= 56; bx += 12) {
    ctx.beginPath();
    ctx.moveTo(bx, -6.5);
    ctx.lineTo(bx, 6.5);
    ctx.stroke();
  }

  // Ornate brass Kumbham stern crest & traditional silk boat-race Muthukuda parasols
  ctx.fillStyle = '#fbbf24';
  ctx.beginPath();
  ctx.arc(88, 0, 4.2, 0, Math.PI * 2);
  ctx.fill();

  for (const [ux, color] of [
    [-22, '#e11d48'],
    [14, '#f59e0b'],
  ] as const) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(ux, 0, 8.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(ux, 0, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

export function drawMapWaterAndBridges(
  ctx: CanvasRenderingContext2D,
  map: MapDefinition,
  animTime: number,
) {
  for (const rect of map.obstacles) {
    if (rect.kind !== 'WATER') continue;
    const isSeaCove = rect.id === 'tangasseri-cove';
    const isTempleKulam = rect.id === 'temple-kulam';

    if (isSeaCove) {
      // Rugged coastal granite breakwater boulders framing Tangasseri Arabian Cove
      ctx.fillStyle = '#57534e';
      ctx.beginPath();
      ctx.roundRect(rect.x - 10, rect.y - 10, rect.w + 20, rect.h + 20, 14);
      ctx.fill();

      for (let bx = rect.x - 4; bx <= rect.x + rect.w + 4; bx += 22) {
        ctx.fillStyle = bx % 44 === 0 ? '#44403c' : '#68625b';
        ctx.beginPath();
        ctx.arc(bx, rect.y - 3, 9, 0, Math.PI * 2);
        ctx.arc(bx, rect.y + rect.h + 3, 9, 0, Math.PI * 2);
        ctx.fill();
      }
      for (let by = rect.y + 8; by <= rect.y + rect.h - 8; by += 22) {
        ctx.fillStyle = '#57534e';
        ctx.beginPath();
        ctx.arc(rect.x - 3, by, 9, 0, Math.PI * 2);
        ctx.arc(rect.x + rect.w + 3, by, 9, 0, Math.PI * 2);
        ctx.fill();
      }

      const seaGrad = ctx.createLinearGradient(rect.x, rect.y, rect.x + rect.w, rect.y + rect.h);
      seaGrad.addColorStop(0, '#0a3a4a');
      seaGrad.addColorStop(0.55, '#0f555e');
      seaGrad.addColorStop(1, '#1a706c');
      ctx.fillStyle = seaGrad;
      ctx.fillRect(rect.x, rect.y, rect.w, rect.h);

      // Gentle Arabian Sea surf foam crests rolling toward the sandbank
      for (let w = 0; w < 4; w++) {
        const waveShift = Math.sin(animTime * 1.9 + w * 1.4) * 6;
        ctx.strokeStyle = `rgba(224, 242, 254, ${(0.22 + w * 0.06).toFixed(2)})`;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(rect.x + 14, rect.y + 24 + w * 30 + waveShift * 0.3);
        ctx.bezierCurveTo(
          rect.x + rect.w * 0.35,
          rect.y + 18 + w * 30 - waveShift,
          rect.x + rect.w * 0.65,
          rect.y + 32 + w * 30 + waveShift,
          rect.x + rect.w - 14,
          rect.y + 22 + w * 30 - waveShift * 0.4,
        );
        ctx.stroke();
      }
      continue;
    }

    if (isTempleKulam) {
      // Authentic 4-sided stepped red-laterite & mossy-granite Vadakke Chira Temple Kulam
      const tiers = [
        { pad: 14, color: '#6b3423' },
        { pad: 9, color: '#7c402c' },
        { pad: 4, color: '#5c554d' },
      ];
      for (const tier of tiers) {
        ctx.fillStyle = tier.color;
        ctx.fillRect(rect.x - tier.pad, rect.y - tier.pad, rect.w + tier.pad * 2, rect.h + tier.pad * 2);
        ctx.strokeStyle = 'rgba(28, 18, 12, 0.55)';
        ctx.lineWidth = 1.4;
        ctx.strokeRect(rect.x - tier.pad, rect.y - tier.pad, rect.w + tier.pad * 2, rect.h + tier.pad * 2);
      }

      // Deep sacred green temple-tank water
      const kulamGrad = ctx.createRadialGradient(
        rect.x + rect.w * 0.5,
        rect.y + rect.h * 0.5,
        18,
        rect.x + rect.w * 0.5,
        rect.y + rect.h * 0.5,
        rect.w * 0.6,
      );
      kulamGrad.addColorStop(0, '#07332d');
      kulamGrad.addColorStop(0.7, '#0d4a41');
      kulamGrad.addColorStop(1, '#145b4d');
      ctx.fillStyle = kulamGrad;
      ctx.fillRect(rect.x, rect.y, rect.w, rect.h);

      // Corner granite Mandapam bollards
      for (const [cx, cy] of [
        [rect.x - 10, rect.y - 10],
        [rect.x + rect.w + 10, rect.y - 10],
        [rect.x - 10, rect.y + rect.h + 10],
        [rect.x + rect.w + 10, rect.y + rect.h + 10],
      ]) {
        ctx.fillStyle = '#a8a29e';
        ctx.beginPath();
        ctx.arc(cx, cy, 6.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fde047';
        ctx.beginPath();
        ctx.arc(cx, cy, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      // Granite Kadavu embankments & moss-tinted waterline masonry
      ctx.fillStyle = '#57534e';
      ctx.fillRect(rect.x - 8, rect.y - 8, rect.w + 16, rect.h + 16);
      ctx.fillStyle = '#3e473a';
      ctx.fillRect(rect.x - 3, rect.y - 3, rect.w + 6, rect.h + 6);
      for (let st = 0; st < 3; st++) {
        ctx.fillStyle = st % 2 === 0 ? '#78716c' : '#57534e';
        ctx.fillRect(rect.x + rect.w * 0.34, rect.y - 6 + st * 4, rect.w * 0.32, 3);
      }

      // Multi-depth backwater gradient (lighter emerald shallows at edges, deep channel center)
      const grad = ctx.createLinearGradient(rect.x, rect.y, rect.x + rect.w, rect.y);
      grad.addColorStop(0, '#134e48');
      grad.addColorStop(0.25, '#0c3b3a');
      grad.addColorStop(0.5, '#072b2d');
      grad.addColorStop(0.75, '#0c3b3a');
      grad.addColorStop(1, '#134e48');
      ctx.fillStyle = grad;
      ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
    }

    // Organic curved water reflections & ripples
    ctx.strokeStyle = 'rgba(134, 239, 172, 0.19)';
    ctx.lineWidth = 1.4;
    const offset = Math.sin(animTime * 1.5 + rect.x * 0.01) * 7;
    for (let ry = rect.y + 20; ry < rect.y + rect.h - 16; ry += 24) {
      const wave = Math.cos(animTime * 1.8 + ry * 0.04) * 4;
      ctx.beginPath();
      ctx.moveTo(rect.x + 14 + offset * 0.5, ry);
      ctx.quadraticCurveTo(
        rect.x + rect.w * 0.5,
        ry + wave,
        rect.x + Math.min(rect.w - 14, 130) + offset * 0.5,
        ry,
      );
      ctx.stroke();
    }

    const pads =
      rect.w < 360
        ? [
            { px: rect.x + rect.w * 0.26, py: rect.y + rect.h * 0.35, flower: true },
            { px: rect.x + rect.w * 0.68, py: rect.y + rect.h * 0.66, flower: false },
            { px: rect.x + rect.w * 0.48, py: rect.y + rect.h * 0.78, flower: true },
          ]
        : [
            { px: rect.x + rect.w * 0.22, py: rect.y + rect.h * 0.45, flower: true },
            { px: rect.x + rect.w * 0.76, py: rect.y + rect.h * 0.58, flower: true },
          ];
    for (const pad of pads) {
      const bob = Math.sin(animTime * 1.8 + pad.px) * 1.5;
      ctx.fillStyle = '#15803d';
      ctx.beginPath();
      ctx.arc(pad.px, pad.py + bob, 9.5, 0.2, Math.PI * 1.9);
      ctx.lineTo(pad.px, pad.py + bob);
      ctx.fill();
      if (pad.flower) {
        ctx.fillStyle = '#f472b6';
        ctx.beginPath();
        ctx.arc(pad.px + 2, pad.py - 2 + bob, 4.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fef08a';
        ctx.beginPath();
        ctx.arc(pad.px + 2, pad.py - 2 + bob, 1.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // Authentic Kollam Ashtamudi moored wooden boats & Cheenavala Chinese Fishing Nets
  if (map.id === 'kollam-ashtamudi') {
    drawMooredKettuvallam(ctx, 1915, 210, Math.PI * 0.5, 1.08, animTime);
    drawMooredKettuvallam(ctx, 1915, 1245, -Math.PI * 0.48, 1.15, animTime);
    drawMooredKettuvallam(ctx, 215, 185, 0.14, 0.92, animTime);

    drawCheenavalaNet(ctx, 1860, 595, true, animTime);
    drawCheenavalaNet(ctx, 1860, 1140, true, animTime);
    drawCheenavalaNet(ctx, 1970, 725, false, animTime);
  }

  // Authentic Alappuzha Venice of the East Chundan Vallam Snake Boat & Kettuvallams
  if (map.id === 'backwater-kadavu') {
    drawChundanVallam(ctx, 735, 756, animTime);
    drawMooredKettuvallam(ctx, 185, 756, 0.08, 1.05, animTime);
    drawMooredKettuvallam(ctx, 1655, 756, -0.06, 1.12, animTime);
    drawMooredKettuvallam(ctx, 2175, 756, Math.PI + 0.05, 0.98, animTime);
    drawMooredKettuvallam(ctx, 1660, 510, 0.22, 0.85, animTime);
  }

  for (const b of map.bridges) {
    // Bridge water shadow
    ctx.fillStyle = 'rgba(0,0,0,0.36)';
    ctx.fillRect(b.x + 6, b.y + 7, b.w, b.h);

    // Granite abutment ends
    ctx.fillStyle = '#57534e';
    ctx.fillRect(b.x - 4, b.y - 3, 14, b.h + 6);
    ctx.fillRect(b.x + b.w - 10, b.y - 3, 14, b.h + 6);

    // Weathered teak plank deck with subtle center crown highlight
    const plankGrad = ctx.createLinearGradient(b.x, b.y, b.x + b.w, b.y);
    plankGrad.addColorStop(0, '#5a351c');
    plankGrad.addColorStop(0.5, '#7c4c2b');
    plankGrad.addColorStop(1, '#5a351c');
    ctx.fillStyle = plankGrad;
    ctx.fillRect(b.x, b.y, b.w, b.h);

    ctx.strokeStyle = '#331c0d';
    ctx.lineWidth = 2;
    for (let py = b.y + 10; py < b.y + b.h; py += 11) {
      ctx.beginPath();
      ctx.moveTo(b.x + 3, py);
      ctx.lineTo(b.x + b.w - 3, py);
      ctx.stroke();
    }
    // Side parapet timber beams + iron bolt pins (wrought-iron Venetian rail trim on Alappuzha)
    ctx.fillStyle = map.id === 'backwater-kadavu' ? '#6b3a1d' : '#854d27';
    ctx.fillRect(b.x - 4, b.y, 9, b.h);
    ctx.fillRect(b.x + b.w - 5, b.y, 9, b.h);
    ctx.fillStyle = map.id === 'backwater-kadavu' ? '#d97706' : '#292524';
    for (let ry = b.y + 8; ry < b.y + b.h - 4; ry += 24) {
      ctx.fillRect(b.x - 2, ry, 5, 5);
      ctx.fillRect(b.x + b.w - 3, ry, 5, 5);
    }
  }
}

export function drawMapSafeBase(
  ctx: CanvasRenderingContext2D,
  map: MapDefinition,
  lit: number,
  total: number,
  flagRequired = false,
  flagHoisted = true,
  elapsedTime = 0,
) {
  const mode = map.gameMode ?? 'CLASSIC_LAMPS';
  const g = map.safeBase;
  ctx.save();

  if (mode === 'HIDE_SURVIVAL') {
    const unlockAt = Math.floor((map.matchDurationSeconds ?? 180) * 0.5);
    const open = elapsedTime >= unlockAt;
    const secsLeft = Math.max(0, Math.ceil(unlockAt - elapsedTime));

    ctx.fillStyle = open ? 'rgba(16, 185, 129, 0.28)' : 'rgba(217, 119, 6, 0.16)';
    ctx.fillRect(g.x - 8, g.y, g.w + 16, g.h + 12);

    // Jetty wooden deck planks
    ctx.strokeStyle = 'rgba(120, 65, 25, 0.55)';
    ctx.lineWidth = 2;
    for (let px = g.x + 12; px < g.x + g.w - 8; px += 14) {
      ctx.beginPath();
      ctx.moveTo(px, g.y + 4);
      ctx.lineTo(px, g.y + g.h - 4);
      ctx.stroke();
    }

    ctx.fillStyle = '#5c3317';
    ctx.fillRect(g.x - 10, g.y - 4, 18, g.h + 6);
    ctx.fillRect(g.x + g.w - 8, g.y - 4, 18, g.h + 6);

    ctx.strokeStyle = open ? '#34d399' : '#f59e0b';
    ctx.lineWidth = 2.8;
    ctx.strokeRect(g.x, g.y, g.w, g.h);

    ctx.font = '600 10px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = open ? '#a7f3d0' : '#fde68a';
    ctx.fillText(
      open ? 'ESCAPE JETTY · TAG TO WIN!' : `JETTY LOCKED · OPENS ${secsLeft}s`,
      g.x + g.w * 0.5,
      g.y + g.h * 0.58,
    );
    ctx.restore();
    return;
  }

  if (mode === 'BOX_HUNT' || mode === 'FREEZE_TAG') {
    ctx.fillStyle = 'rgba(20, 184, 166, 0.16)';
    ctx.fillRect(g.x - 8, g.y, g.w + 16, g.h + 12);
    ctx.fillStyle = '#5c3317';
    ctx.fillRect(g.x - 10, g.y - 4, 18, g.h + 6);
    ctx.fillRect(g.x + g.w - 8, g.y - 4, 18, g.h + 6);
    ctx.strokeStyle = '#2dd4bf';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(g.x, g.y, g.w, g.h);
    ctx.font = '600 10px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#99f6e4';
    ctx.fillText('PUNNAMADA FERRY PAVILION', g.x + g.w * 0.5, g.y + g.h * 0.58);
    ctx.restore();
    return;
  }

  if (mode === 'FLAG_HOIST') {
    ctx.fillStyle = flagHoisted ? 'rgba(16, 185, 129, 0.28)' : 'rgba(217, 119, 6, 0.18)';
    ctx.fillRect(g.x - 8, g.y, g.w + 16, g.h + 12);
    ctx.fillStyle = '#7c2d12';
    ctx.fillRect(g.x - 10, g.y - 4, 20, g.h + 6);
    ctx.fillRect(g.x + g.w - 10, g.y - 4, 20, g.h + 6);
    ctx.strokeStyle = flagHoisted ? '#34d399' : '#f59e0b';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(g.x, g.y, g.w, g.h);
    ctx.font = '600 10px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = flagHoisted ? '#a7f3d0' : '#fde68a';
    ctx.fillText(
      flagHoisted ? 'TRIVANDRUM FLAG HOISTED!' : 'EAST FORT ARCH · RALLY',
      g.x + g.w * 0.5,
      g.y + g.h * 0.58,
    );
    ctx.restore();
    return;
  }

  const active = lit >= total && (!flagRequired || flagHoisted);
  ctx.fillStyle = active ? 'rgba(16, 185, 129, 0.28)' : 'rgba(217, 119, 6, 0.2)';
  ctx.fillRect(g.x - 8, g.y, g.w + 16, g.h + 12);

  ctx.fillStyle = '#7c2d12';
  ctx.fillRect(g.x - 10, g.y - 4, 20, g.h + 6);
  ctx.fillRect(g.x + g.w - 10, g.y - 4, 20, g.h + 6);

  ctx.strokeStyle = active ? '#34d399' : '#f59e0b';
  ctx.lineWidth = 3;
  ctx.strokeRect(g.x, g.y, g.w, g.h);

  ctx.font = '600 11px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = active ? '#a7f3d0' : '#fde68a';
  const label = active
    ? 'HOME BASE · TAG TO WIN!'
    : flagRequired && !flagHoisted
      ? `BASE (${lit}/${total} LAMPS · FLAG)`
      : `BASE (${lit}/${total} LAMPS)`;
  ctx.fillText(label, g.x + g.w * 0.5, g.y + g.h * 0.58);
  ctx.restore();
}

function drawWavingBanner(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  animTime: number,
) {
  const wave1 = Math.sin(animTime * 6.5) * 3.5;
  const wave2 = Math.cos(animTime * 5.2) * 4;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.quadraticCurveTo(x + w * 0.5, y + wave1, x + w, y + wave2 * 0.6);
  ctx.lineTo(x + w * 0.82, y + h * 0.5 + wave2 * 0.5);
  ctx.lineTo(x + w, y + h + wave2 * 0.4);
  ctx.quadraticCurveTo(x + w * 0.5, y + h + wave1, x, y + h);
  ctx.closePath();
  ctx.fillStyle = '#e11d48';
  ctx.fill();
  ctx.strokeStyle = '#fbbf24';
  ctx.lineWidth = 1.6;
  ctx.stroke();

  // Golden border stripe inside banner
  ctx.fillStyle = '#fbbf24';
  ctx.beginPath();
  ctx.arc(x + w * 0.34, y + h * 0.5 + wave1 * 0.3, 3.2, 0, Math.PI * 2);
  ctx.fill();
}

export function drawCarriedFlag(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  animTime: number,
) {
  ctx.save();
  ctx.translate(x + 9, y - 6);
  ctx.strokeStyle = '#fde68a';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(0, 10);
  ctx.lineTo(0, -24);
  ctx.stroke();

  ctx.fillStyle = '#fbbf24';
  ctx.beginPath();
  ctx.arc(0, -25, 3, 0, Math.PI * 2);
  ctx.fill();

  drawWavingBanner(ctx, 1, -23, 24, 14, animTime);
  ctx.restore();
}

export function drawMapFlagObjective(
  ctx: CanvasRenderingContext2D,
  map: MapDefinition,
  flagState: FlagRuntimeState | null,
  animTime: number,
  viewerPos: Vec2,
  viewerRole: PlayerRole,
) {
  const obj = map.flagObjective;
  if (!obj || !flagState) return;

  // 1. Flag Pickup Pedestal
  const px = obj.pickup.x;
  const py = obj.pickup.y;
  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.arc(px + 3, py + 4, 24, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#57534e';
  ctx.beginPath();
  ctx.arc(px, py, 22, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle =
    flagState.status === 'AT_PICKUP'
      ? '#fbbf24'
      : flagState.status === 'CARRIED'
        ? '#f43f5e'
        : '#78716c';
  ctx.lineWidth = 2.5;
  ctx.stroke();

  ctx.fillStyle = '#78716c';
  ctx.beginPath();
  ctx.arc(px, py, 14, 0, Math.PI * 2);
  ctx.fill();

  if (flagState.status === 'AT_PICKUP') {
    const pulse = 27 + Math.sin(animTime * 4.5) * 4;
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.72)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(px, py, pulse, 0, Math.PI * 2);
    ctx.stroke();

    // Flag standing upright in pedestal
    ctx.strokeStyle = '#fde68a';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(px, py + 4);
    ctx.lineTo(px, py - 30);
    ctx.stroke();
    drawWavingBanner(ctx, px + 1, py - 29, 26, 15, animTime);
  } else if (flagState.status === 'CARRIED') {
    const pulse = 26 + Math.sin(animTime * 6.5) * 5;
    ctx.strokeStyle = 'rgba(244, 63, 94, 0.75)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(px, py, pulse, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.font = '600 11px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle =
    flagState.status === 'AT_PICKUP'
      ? '#fde68a'
      : flagState.status === 'CARRIED'
        ? '#fda4af'
        : '#a8a29e';
  ctx.fillText(
    flagState.status === 'AT_PICKUP'
      ? 'TAKE TRIVANDRUM FLAG'
      : flagState.status === 'CARRIED'
        ? 'FLAG TAKEN!'
        : obj.pickupLabel,
    px,
    py + 38,
  );
  ctx.restore();

  // 2. Dropped Flag on Ground
  if (flagState.status === 'DROPPED') {
    const dx = flagState.x;
    const dy = flagState.y;
    const pulse = 22 + Math.sin(animTime * 6) * 4;
    ctx.save();
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.85)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(dx, dy, pulse, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = '#fde68a';
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.moveTo(dx - 8, dy + 8);
    ctx.lineTo(dx + 6, dy - 18);
    ctx.stroke();
    drawWavingBanner(ctx, dx + 6, dy - 18, 22, 13, animTime);

    ctx.font = '600 10px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fde68a';
    ctx.fillText('DROPPED FLAG', dx, dy + 26);
    ctx.restore();
  }

  // 3. Napier Grounds Flagpole (Hoist Destination)
  const hx = obj.hoistPole.x;
  const hy = obj.hoistPole.y;
  const hoisted = flagState.status === 'HOISTED';
  ctx.save();

  const glowRadius = hoisted ? 68 : flagState.status === 'CARRIED' ? 54 : 36;
  const glow = ctx.createRadialGradient(hx, hy, 4, hx, hy, glowRadius);
  glow.addColorStop(0, hoisted ? 'rgba(251, 191, 36, 0.45)' : 'rgba(225, 29, 72, 0.25)');
  glow.addColorStop(1, 'rgba(251, 191, 36, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(hx, hy, glowRadius, 0, Math.PI * 2);
  ctx.fill();

  // Granite circular heritage plinth base
  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  ctx.beginPath();
  ctx.arc(hx + 4, hy + 5, 28, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#78716c';
  ctx.beginPath();
  ctx.arc(hx, hy, 27, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#a8a29e';
  ctx.beginPath();
  ctx.arc(hx, hy, 19, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = hoisted ? '#34d399' : '#fbbf24';
  ctx.lineWidth = 2.5;
  ctx.stroke();

  if (flagState.status === 'CARRIED' && viewerRole === 'HIDER') {
    const pulse = 32 + Math.sin(animTime * 5.5) * 5;
    ctx.strokeStyle = 'rgba(52, 211, 153, 0.85)';
    ctx.setLineDash([6, 4]);
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(hx, hy, pulse, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // Tall golden brass flagpole mast
  ctx.strokeStyle = '#b45309';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(hx, hy + 2);
  ctx.lineTo(hx, hy - 56);
  ctx.stroke();
  ctx.strokeStyle = '#fbbf24';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(hx, hy + 2);
  ctx.lineTo(hx, hy - 56);
  ctx.stroke();

  ctx.fillStyle = '#fde047';
  ctx.beginPath();
  ctx.arc(hx, hy - 58, 5, 0, Math.PI * 2);
  ctx.fill();

  if (hoisted) {
    drawWavingBanner(ctx, hx + 2, hy - 55, 34, 20, animTime);
  }

  ctx.font = '600 11px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = hoisted ? '#a7f3d0' : '#fde68a';
  ctx.fillText(
    hoisted
      ? 'FLAG HOISTED!'
      : flagState.status === 'CARRIED'
        ? 'HOIST FLAG HERE'
        : obj.hoistLabel,
    hx,
    hy + 44,
  );
  ctx.restore();

  // Subtle compass indicator around Hider pointing to target (Pickup or Hoist Pole)
  if (viewerRole === 'HIDER' && !hoisted) {
    const target =
      flagState.status === 'CARRIED'
        ? obj.hoistPole
        : flagState.status === 'DROPPED'
          ? { x: flagState.x, y: flagState.y }
          : obj.pickup;
    const dTarget = dist(viewerPos, target);
    if (dTarget > 95) {
      const a = Math.atan2(target.y - viewerPos.y, target.x - viewerPos.x);
      const ix = viewerPos.x + Math.cos(a) * 38;
      const iy = viewerPos.y + Math.sin(a) * 38;
      ctx.save();
      ctx.translate(ix, iy);
      ctx.rotate(a);
      ctx.fillStyle = flagState.status === 'CARRIED' ? '#34d399' : '#fbbf24';
      ctx.beginPath();
      ctx.moveTo(8, 0);
      ctx.lineTo(-4, -5);
      ctx.lineTo(-2, 0);
      ctx.lineTo(-4, 5);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  // Compass indicator for Seekers when flag is taken so they can intercept & reclaim it
  if (viewerRole === 'SEEKER' && flagState.status === 'CARRIED') {
    const target = { x: flagState.x, y: flagState.y };
    const dCarrier = dist(viewerPos, target);
    if (dCarrier > 68) {
      const a = Math.atan2(target.y - viewerPos.y, target.x - viewerPos.x);
      const ix = viewerPos.x + Math.cos(a) * 40;
      const iy = viewerPos.y + Math.sin(a) * 40;
      ctx.save();
      ctx.translate(ix, iy);
      ctx.rotate(a);
      ctx.fillStyle = '#f43f5e';
      ctx.beginPath();
      ctx.moveTo(10, 0);
      ctx.lineTo(-4, -6);
      ctx.lineTo(-2, 0);
      ctx.lineTo(-4, 6);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }
}

export function drawHiddenBoxes(
  ctx: CanvasRenderingContext2D,
  map: MapDefinition,
  boxHuntState: BoxHuntRuntimeState | null,
  viewerPos: Vec2,
  viewerRole: PlayerRole,
  visionBlockers: ObstacleRect[],
  animTime: number,
) {
  if (!boxHuntState || map.gameMode !== 'BOX_HUNT') return;

  // Draw Staging Perimeter ring during HIDING_BOXES phase
  if (boxHuntState.phase === 'HIDING_BOXES') {
    ctx.save();
    ctx.strokeStyle = 'rgba(45, 212, 191, 0.55)';
    ctx.lineWidth = 2.2;
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.arc(map.playerSpawn.x, map.playerSpawn.y, 130, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  for (let i = 0; i < boxHuntState.boxes.length; i++) {
    const box = boxHuntState.boxes[i];
    if (box.x < -100 || box.y < -100) continue;

    if (viewerRole === 'HIDER') {
      if (boxHuntState.phase === 'HIDING_BOXES') continue;
      if (!box.found) {
        const d = dist(viewerPos, box);
        if (d > 165) continue;
        if (d > 48 && !hasLineOfSight(viewerPos, box, visionBlockers)) continue;
      }
    }

    const nearbyOpen =
      viewerRole === 'HIDER' &&
      boxHuntState.phase === 'FINDING_BOXES' &&
      !box.found &&
      dist(viewerPos, box) <= 54;

    ctx.save();
    ctx.translate(box.x, box.y);

    // Shadow
    ctx.fillStyle = 'rgba(0,0,0,0.38)';
    ctx.beginPath();
    ctx.ellipse(3, 5, 16, 11, 0, 0, Math.PI * 2);
    ctx.fill();

    // Subtle shimmer or open highlight ring
    if (box.found) {
      ctx.strokeStyle = 'rgba(52, 211, 153, 0.78)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 22, 0, Math.PI * 2);
      ctx.stroke();
    } else if (nearbyOpen) {
      const pulse = 22 + Math.sin(animTime * 6) * 3;
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(0, 0, pulse, 0, Math.PI * 2);
      ctx.stroke();
    } else if (viewerRole === 'SEEKER') {
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.45)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, 0, 20, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Brass-bound Kerala treasure chest
    ctx.fillStyle = box.found ? '#065f46' : '#5c2d12';
    ctx.beginPath();
    ctx.roundRect(-14, -10, 28, 20, 4);
    ctx.fill();
    ctx.strokeStyle = box.found ? '#34d399' : '#f59e0b';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Brass straps & clasp
    ctx.fillStyle = box.found ? '#6ee7b7' : '#fbbf24';
    ctx.fillRect(-9, -10, 3, 20);
    ctx.fillRect(6, -10, 3, 20);
    ctx.beginPath();
    ctx.arc(0, 0, 3.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.font = '600 10px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = box.found ? '#a7f3d0' : '#fde68a';
    const label = box.found
      ? `BOX #${i + 1} FOUND`
      : nearbyOpen
        ? '[Space] Open Box'
        : viewerRole === 'SEEKER'
          ? `BOX #${i + 1}`
          : `BOX #${i + 1}`;
    ctx.fillText(label, 0, -16);
    ctx.restore();
  }
}

export function drawMapHidingSpots(
  ctx: CanvasRenderingContext2D,
  map: MapDefinition,
  animTime: number,
  viewerPos: Vec2,
  viewerHiddenSpotId: string | null,
  highlightRange: number,
) {
  for (const h of map.hidingSpots) {
    const isHere = viewerHiddenSpotId === h.id;
    const nearby = !viewerHiddenSpotId && dist(viewerPos, h) <= h.radius + highlightRange;

    if (nearby || isHere) {
      ctx.strokeStyle = isHere ? '#34d399' : 'rgba(251, 191, 36, 0.85)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(h.x, h.y, h.radius + 6, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.fillStyle = 'rgba(0,0,0,0.36)';
    ctx.beginPath();
    ctx.ellipse(h.x + 4, h.y + 5, h.radius + 1, h.radius * 0.88, 0, 0, Math.PI * 2);
    ctx.fill();

    switch (h.kind) {
      case 'HAYSTACK': {
        const hayGrad = ctx.createRadialGradient(h.x - 5, h.y - 5, 3, h.x, h.y, h.radius);
        hayGrad.addColorStop(0, '#facc15');
        hayGrad.addColorStop(0.55, '#ca8a04');
        hayGrad.addColorStop(1, '#784804');
        ctx.fillStyle = hayGrad;
        ctx.beginPath();
        ctx.arc(h.x, h.y, h.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(254, 240, 138, 0.55)';
        ctx.lineWidth = 1.1;
        for (let i = 0; i < 12; i++) {
          const a = (i * Math.PI) / 6;
          ctx.beginPath();
          ctx.moveTo(h.x + Math.cos(a) * 4, h.y + Math.sin(a) * 4);
          ctx.lineTo(h.x + Math.cos(a) * (h.radius - 2), h.y + Math.sin(a) * (h.radius - 2));
          ctx.stroke();
        }
        break;
      }
      case 'BHARANI': {
        const jars = [
          { dx: -9, dy: -4, r: 11 },
          { dx: 10, dy: -2, r: 10 },
          { dx: 0, dy: 9, r: 11 },
        ];
        for (const j of jars) {
          const jGrad = ctx.createRadialGradient(
            h.x + j.dx - 3,
            h.y + j.dy - 3,
            1,
            h.x + j.dx,
            h.y + j.dy,
            j.r,
          );
          jGrad.addColorStop(0, '#c2410c');
          jGrad.addColorStop(0.5, '#7c2d12');
          jGrad.addColorStop(1, '#3b1509');
          ctx.fillStyle = jGrad;
          ctx.beginPath();
          ctx.arc(h.x + j.dx, h.y + j.dy, j.r, 0, Math.PI * 2);
          ctx.fill();
          // White glazed top shoulder & tied crimson cloth lid
          ctx.fillStyle = '#fef3c7';
          ctx.beginPath();
          ctx.arc(h.x + j.dx, h.y + j.dy, j.r * 0.36, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#991b1b';
          ctx.beginPath();
          ctx.arc(h.x + j.dx, h.y + j.dy, j.r * 0.22, 0, Math.PI * 2);
          ctx.fill();
        }
        break;
      }
      case 'BANANA_GROVE': {
        for (let i = 0; i < 7; i++) {
          const a = (i * Math.PI * 2) / 7 + Math.sin(animTime * 1.4 + h.x) * 0.06;
          ctx.save();
          ctx.translate(h.x, h.y);
          ctx.rotate(a);
          ctx.fillStyle = i % 2 === 0 ? '#15803d' : '#14532d';
          ctx.beginPath();
          ctx.moveTo(2, 0);
          ctx.quadraticCurveTo(15, -8, 30, -1);
          ctx.quadraticCurveTo(15, 8, 2, 0);
          ctx.fill();
          ctx.strokeStyle = 'rgba(134, 239, 172, 0.35)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(3, 0);
          ctx.lineTo(27, -0.5);
          ctx.stroke();
          ctx.restore();
        }
        break;
      }
      case 'BOAT_CANOPY': {
        ctx.save();
        ctx.translate(h.x, h.y);
        ctx.fillStyle = '#3b1906';
        ctx.beginPath();
        ctx.ellipse(0, 0, h.radius + 11, h.radius * 0.65, 0, 0, Math.PI * 2);
        ctx.fill();
        const roof = ctx.createLinearGradient(0, -13, 0, 13);
        roof.addColorStop(0, '#c08c40');
        roof.addColorStop(0.5, '#d6a860');
        roof.addColorStop(1, '#855823');
        ctx.fillStyle = roof;
        ctx.beginPath();
        ctx.roundRect(-22, -13, 44, 26, 8);
        ctx.fill();
        ctx.strokeStyle = '#65350f';
        ctx.lineWidth = 1.6;
        for (let rx = -14; rx <= 14; rx += 7) {
          ctx.beginPath();
          ctx.moveTo(rx, -12);
          ctx.lineTo(rx, 12);
          ctx.stroke();
        }
        ctx.restore();
        break;
      }
      case 'COCONUT_PILE': {
        const nuts = [
          { dx: -9, dy: 5, c1: '#4ade80', c2: '#14532d' },
          { dx: 9, dy: 5, c1: '#22c55e', c2: '#14532d' },
          { dx: 0, dy: -8, c1: '#b45309', c2: '#451a03' },
          { dx: -10, dy: -4, c1: '#ca8a04', c2: '#713f12' },
          { dx: 9, dy: -5, c1: '#4ade80', c2: '#166534' },
          { dx: 0, dy: 1, c1: '#86efac', c2: '#15803d' },
        ];
        for (const n of nuts) {
          const ng = ctx.createRadialGradient(h.x + n.dx - 2, h.y + n.dy - 2, 1, h.x + n.dx, h.y + n.dy, 8.5);
          ng.addColorStop(0, n.c1);
          ng.addColorStop(1, n.c2);
          ctx.fillStyle = ng;
          ctx.beginPath();
          ctx.arc(h.x + n.dx, h.y + n.dy, 8.5, 0, Math.PI * 2);
          ctx.fill();
        }
        break;
      }
      case 'WELL_SHED': {
        ctx.fillStyle = '#68625b';
        ctx.beginPath();
        ctx.arc(h.x, h.y, h.radius - 1, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#072a3b';
        ctx.beginPath();
        ctx.arc(h.x, h.y, h.radius - 9, 0, Math.PI * 2);
        ctx.fill();
        const tileGrad = ctx.createLinearGradient(h.x, h.y - 8, h.x, h.y + 8);
        tileGrad.addColorStop(0, '#b9481a');
        tileGrad.addColorStop(1, '#7c2d12');
        ctx.fillStyle = tileGrad;
        ctx.beginPath();
        ctx.roundRect(h.x - 19, h.y - 8, 38, 16, 4);
        ctx.fill();
        ctx.strokeStyle = '#fde68a';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(h.x - 16, h.y);
        ctx.lineTo(h.x + 16, h.y);
        ctx.stroke();
        break;
      }
      case 'PADDY_CART': {
        ctx.save();
        ctx.translate(h.x, h.y);
        // Wooden spoked wheels
        ctx.fillStyle = '#3b1906';
        ctx.fillRect(-20, -17, 40, 4);
        ctx.fillRect(-20, 13, 40, 4);
        ctx.fillStyle = '#6b3616';
        ctx.beginPath();
        ctx.roundRect(-18, -13, 36, 26, 3);
        ctx.fill();
        // Woven gunny spice/paddy sacks
        ctx.fillStyle = '#c9b496';
        ctx.beginPath();
        ctx.roundRect(-14, -9, 13, 18, 4);
        ctx.roundRect(1, -9, 13, 18, 4);
        ctx.fill();
        ctx.strokeStyle = '#785a3a';
        ctx.lineWidth = 1;
        ctx.strokeRect(-14, -9, 13, 18);
        ctx.strokeRect(1, -9, 13, 18);
        ctx.restore();
        break;
      }
      case 'VERANDA_ALCOVE': {
        ctx.fillStyle = '#4e2a13';
        ctx.beginPath();
        ctx.roundRect(h.x - 20, h.y - 11, 40, 22, 4);
        ctx.fill();
        ctx.fillStyle = '#783f1a';
        ctx.fillRect(h.x - 16, h.y - 7, 32, 14);
        ctx.strokeStyle = '#d97706';
        ctx.lineWidth = 1.4;
        ctx.strokeRect(h.x - 16, h.y - 7, 32, 14);
        break;
      }
      case 'NALUKETTU_PILLAR': {
        ctx.fillStyle = '#524c46';
        ctx.beginPath();
        ctx.roundRect(h.x - 15, h.y - 15, 30, 30, 4);
        ctx.fill();
        ctx.fillStyle = '#6b3e1b';
        ctx.beginPath();
        ctx.arc(h.x, h.y, 10, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#eab308';
        ctx.lineWidth = 1.8;
        ctx.stroke();
        break;
      }
      default: {
        ctx.fillStyle = '#451a03';
        ctx.beginPath();
        ctx.roundRect(h.x - 21, h.y - 14, 42, 28, 5);
        ctx.fill();
        ctx.fillStyle = '#78350f';
        ctx.fillRect(h.x - 16, h.y - 10, 32, 20);
        ctx.fillStyle = '#d97706';
        ctx.fillRect(h.x - 12, h.y - 14, 3, 28);
        ctx.fillRect(h.x + 9, h.y - 14, 3, 28);
        ctx.fillStyle = '#fde047';
        ctx.beginPath();
        ctx.arc(h.x, h.y, 3.2, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
    }
  }
}

function drawTangasseriLighthouse(
  ctx: CanvasRenderingContext2D,
  rect: ObstacleRect,
  animTime: number,
) {
  const cx = rect.x + rect.w * 0.5;
  const cy = rect.y + rect.h * 0.5;
  const baseR = rect.w * 0.44;
  ctx.save();

  // Long atmospheric twilight cast shadow from the 144ft tower
  ctx.fillStyle = 'rgba(0, 0, 0, 0.34)';
  ctx.beginPath();
  ctx.moveTo(cx - baseR * 0.65, cy + baseR * 0.45);
  ctx.lineTo(cx + 84, cy + 56);
  ctx.lineTo(cx + 68, cy + 78);
  ctx.lineTo(cx - baseR * 0.85, cy + baseR * 0.65);
  ctx.closePath();
  ctx.fill();

  // Octagonal carved granite plinth
  ctx.fillStyle = '#57534e';
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4 + Math.PI / 8;
    const vx = cx + Math.cos(a) * (baseR + 7);
    const vy = cy + Math.sin(a) * (baseR + 7);
    if (i === 0) ctx.moveTo(vx, vy);
    else ctx.lineTo(vx, vy);
  }
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#a8a29e';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Concentric stepped red-and-white cylindrical lighthouse rings (authentic Tangasseri stripes)
  const rings = [
    { r: baseR - 2, color: '#f2ece1' },
    { r: baseR * 0.78, color: '#b91c1c' },
    { r: baseR * 0.6, color: '#f2ece1' },
    { r: baseR * 0.43, color: '#b91c1c' },
    { r: baseR * 0.27, color: '#f2ece1' },
  ];
  for (const ring of rings) {
    ctx.fillStyle = ring.color;
    ctx.beginPath();
    ctx.arc(cx, cy, ring.r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Dark cast-iron gallery ring & glass lantern room
  ctx.strokeStyle = '#1c1917';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(cx, cy, baseR * 0.28, 0, Math.PI * 2);
  ctx.stroke();

  const lanternGlow = ctx.createRadialGradient(cx, cy, 2, cx, cy, baseR * 0.55);
  lanternGlow.addColorStop(0, 'rgba(254, 240, 138, 0.95)');
  lanternGlow.addColorStop(0.5, 'rgba(251, 191, 36, 0.35)');
  lanternGlow.addColorStop(1, 'rgba(251, 191, 36, 0)');
  ctx.fillStyle = lanternGlow;
  ctx.beginPath();
  ctx.arc(cx, cy, baseR * 0.55, 0, Math.PI * 2);
  ctx.fill();

  // Slowly rotating coastal lighthouse beam sweeping Tangasseri Cove
  const beamAngle = animTime * 0.45 - 0.8;
  const beamGrad = ctx.createRadialGradient(cx, cy, 8, cx, cy, 225);
  beamGrad.addColorStop(0, 'rgba(254, 240, 138, 0.32)');
  beamGrad.addColorStop(1, 'rgba(254, 240, 138, 0)');
  ctx.fillStyle = beamGrad;
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.arc(cx, cy, 225, beamAngle - 0.22, beamAngle + 0.22);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#fef08a';
  ctx.beginPath();
  ctx.arc(cx, cy, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawChinnakadaClockTower(
  ctx: CanvasRenderingContext2D,
  rect: ObstacleRect,
  animTime: number,
) {
  const cx = rect.x + rect.w * 0.5;
  const cy = rect.y + rect.h * 0.5;
  ctx.save();

  // Ground drop shadow
  ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
  ctx.fillRect(rect.x + 12, rect.y + 14, rect.w, rect.h);

  // Granite stepped colonial plinth
  ctx.fillStyle = '#78716c';
  ctx.beginPath();
  ctx.roundRect(rect.x - 5, rect.y - 5, rect.w + 10, rect.h + 10, 6);
  ctx.fill();

  // Colonial terracotta-red brick walls & cream limestone corner pilasters
  ctx.fillStyle = '#992d22';
  ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
  ctx.strokeStyle = '#efe5d4';
  ctx.lineWidth = 4;
  ctx.strokeRect(rect.x + 4, rect.y + 4, rect.w - 8, rect.h - 8);

  // Pyramidal Mangalore tile cupola roof
  const rPad = 14;
  const roofGrad = ctx.createLinearGradient(rect.x, rect.y, rect.x + rect.w, rect.y + rect.h);
  roofGrad.addColorStop(0, '#c25222');
  roofGrad.addColorStop(1, '#7c2d12');
  ctx.fillStyle = roofGrad;
  ctx.fillRect(rect.x + rPad, rect.y + rPad, rect.w - rPad * 2, rect.h - rPad * 2);
  ctx.strokeStyle = '#451a03';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(rect.x + rPad, rect.y + rPad);
  ctx.lineTo(cx, cy);
  ctx.lineTo(rect.x + rect.w - rPad, rect.y + rPad);
  ctx.moveTo(rect.x + rPad, rect.y + rect.h - rPad);
  ctx.lineTo(cx, cy);
  ctx.lineTo(rect.x + rect.w - rPad, rect.y + rect.h - rPad);
  ctx.stroke();

  // 4 Heritage White Clock Faces on N / S / E / W sides with moving clock hands
  const dials = [
    { x: cx, y: rect.y + 10 },
    { x: cx, y: rect.y + rect.h - 10 },
    { x: rect.x + 10, y: cy },
    { x: rect.x + rect.w - 10, y: cy },
  ];
  for (const d of dials) {
    ctx.fillStyle = '#faf6ee';
    ctx.beginPath();
    ctx.arc(d.x, d.y, 7.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#292524';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    const minAng = animTime * 0.4;
    ctx.beginPath();
    ctx.moveTo(d.x, d.y);
    ctx.lineTo(d.x + Math.cos(minAng) * 4.8, d.y + Math.sin(minAng) * 4.8);
    ctx.stroke();
  }

  // Brass spire finial at apex
  ctx.fillStyle = '#f59e0b';
  ctx.beginPath();
  ctx.arc(cx, cy, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawPathiramanalWatchtower(
  ctx: CanvasRenderingContext2D,
  rect: ObstacleRect,
  animTime: number,
) {
  const cx = rect.x + rect.w * 0.5;
  const cy = rect.y + rect.h * 0.5;
  const r = Math.min(rect.w, rect.h) * 0.52;
  ctx.save();

  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  ctx.beginPath();
  ctx.arc(cx + 6, cy + 7, r + 4, 0, Math.PI * 2);
  ctx.fill();

  // Bamboo deck platform & corner stilts
  ctx.fillStyle = '#5c3317';
  ctx.beginPath();
  ctx.roundRect(rect.x + 2, rect.y + 2, rect.w - 4, rect.h - 4, 8);
  ctx.fill();
  ctx.strokeStyle = '#a16207';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Octagonal thatched bamboo pavilion roof
  const thatchGrad = ctx.createRadialGradient(cx - 6, cy - 6, 4, cx, cy, r);
  thatchGrad.addColorStop(0, '#eab308');
  thatchGrad.addColorStop(0.55, '#a16207');
  thatchGrad.addColorStop(1, '#65350f');
  ctx.fillStyle = thatchGrad;
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4 + Math.PI / 8;
    const vx = cx + Math.cos(a) * r;
    const vy = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(vx, vy);
    else ctx.lineTo(vx, vy);
  }
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#451a03';
  ctx.lineWidth = 1.6;
  ctx.stroke();

  // Radiating bamboo rafters
  ctx.strokeStyle = 'rgba(69, 26, 3, 0.55)';
  ctx.lineWidth = 1.2;
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4 + Math.PI / 8;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
    ctx.stroke();
  }

  // Warm watch-lantern apex
  const pulse = 0.8 + Math.sin(animTime * 4) * 0.2;
  ctx.fillStyle = `rgba(253, 224, 71, ${pulse.toFixed(2)})`;
  ctx.beginPath();
  ctx.arc(cx, cy, 4.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawNapierMuseum(
  ctx: CanvasRenderingContext2D,
  rect: ObstacleRect,
  animTime: number,
) {
  const cx = rect.x + rect.w * 0.5;
  const cy = rect.y + rect.h * 0.5;
  ctx.save();

  // Grand museum courtyard shadow
  ctx.fillStyle = 'rgba(0,0,0,0.48)';
  ctx.fillRect(rect.x + 12, rect.y + 14, rect.w, rect.h);

  // Granite stepped plinth & cream-ochre masonry gallery walls
  ctx.fillStyle = '#78716c';
  ctx.fillRect(rect.x - 4, rect.y - 4, rect.w + 8, rect.h + 8);
  ctx.fillStyle = '#f3e5cc';
  ctx.fillRect(rect.x, rect.y, rect.w, rect.h);

  // Polychrome red & cream Indo-Saracenic brickwork bands along veranda
  for (let lx = rect.x + 24; lx < rect.x + rect.w - 20; lx += 44) {
    const flicker = 0.25 + 0.1 * Math.sin(animTime * 4 + lx);
    ctx.fillStyle = `rgba(251, 191, 36, ${flicker.toFixed(2)})`;
    ctx.fillRect(lx, rect.y + rect.h - 6, 16, 5);
    ctx.fillRect(lx, rect.y + 1, 16, 5);
  }

  // Crimson-terracotta Mangalore tiled roof slopes
  const lowerGrad = ctx.createLinearGradient(rect.x, rect.y, rect.x, rect.y + rect.h);
  lowerGrad.addColorStop(0, '#b91c1c');
  lowerGrad.addColorStop(0.5, '#991b1b');
  lowerGrad.addColorStop(1, '#6b1616');
  ctx.fillStyle = lowerGrad;
  ctx.fillRect(rect.x + 7, rect.y + 7, rect.w - 14, rect.h - 14);

  // Cream Gothic rib stripes
  ctx.strokeStyle = 'rgba(254, 243, 199, 0.22)';
  ctx.lineWidth = 1.4;
  for (let tx = rect.x + 20; tx < rect.x + rect.w - 14; tx += 16) {
    ctx.beginPath();
    ctx.moveTo(tx, rect.y + 9);
    ctx.lineTo(tx, rect.y + rect.h - 9);
    ctx.stroke();
  }

  // Upper Clerestory Gothic roof hall
  const uPadX = 56;
  const uPadY = 44;
  const upperGrad = ctx.createLinearGradient(rect.x, rect.y + uPadY, rect.x, rect.y + rect.h - uPadY);
  upperGrad.addColorStop(0, '#dc2626');
  upperGrad.addColorStop(0.5, '#991b1b');
  upperGrad.addColorStop(1, '#7f1d1d');
  ctx.fillStyle = upperGrad;
  ctx.fillRect(rect.x + uPadX, rect.y + uPadY, rect.w - uPadX * 2, rect.h - uPadY * 2);
  ctx.strokeStyle = '#fde68a';
  ctx.lineWidth = 2;
  ctx.strokeRect(rect.x + uPadX, rect.y + uPadY, rect.w - uPadX * 2, rect.h - uPadY * 2);

  // Central cream-and-gold ridge beam
  const ridgeX1 = rect.x + uPadX + 42;
  const ridgeX2 = rect.x + rect.w - uPadX - 42;
  ctx.strokeStyle = '#fef3c7';
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.moveTo(ridgeX1, cy);
  ctx.lineTo(ridgeX2, cy);
  ctx.stroke();

  // Four corner Indo-Saracenic turret caps & central brass finials
  const corners: Array<[number, number]> = [
    [rect.x + 14, rect.y + 14],
    [rect.x + rect.w - 14, rect.y + 14],
    [rect.x + 14, rect.y + rect.h - 14],
    [rect.x + rect.w - 14, rect.y + rect.h - 14],
  ];
  for (const [tx, ty] of corners) {
    ctx.fillStyle = '#0f766e';
    ctx.beginPath();
    ctx.arc(tx, ty, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 1.6;
    ctx.stroke();
  }
  for (const fx of [ridgeX1, cx, ridgeX2]) {
    ctx.fillStyle = '#fbbf24';
    ctx.beginPath();
    ctx.arc(fx, cy, 5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

export function drawMapHousesWallsAndHedges(
  ctx: CanvasRenderingContext2D,
  map: MapDefinition,
  animTime = 0,
) {
  for (const rect of map.obstacles) {
    if (rect.kind === 'WATER') continue;

    if (rect.kind === 'WALL') {
      // Carved Kerala laterite stone (vettukallu) masonry with moss & bevels
      ctx.fillStyle = 'rgba(0,0,0,0.38)';
      ctx.fillRect(rect.x + 5, rect.y + 6, rect.w, rect.h);

      const horiz = rect.w >= rect.h;
      ctx.fillStyle = '#6f2e1e';
      ctx.fillRect(rect.x, rect.y, rect.w, rect.h);

      if (horiz) {
        for (let bx = rect.x + 2; bx < rect.x + rect.w - 8; bx += 26) {
          const bw = Math.min(23, rect.x + rect.w - bx - 2);
          ctx.fillStyle = Math.floor(bx / 26) % 2 === 0 ? '#883a27' : '#783221';
          ctx.fillRect(bx, rect.y + 2, bw, rect.h - 4);
        }
      } else {
        for (let by = rect.y + 2; by < rect.y + rect.h - 8; by += 26) {
          const bh = Math.min(23, rect.y + rect.h - by - 2);
          ctx.fillStyle = Math.floor(by / 26) % 2 === 0 ? '#883a27' : '#783221';
          ctx.fillRect(rect.x + 2, by, rect.w - 4, bh);
        }
      }
      // St. Thomas Fort stone bastion cannon embrasures on Kollam fort walls
      if (rect.id === 'fort-wall-w' || rect.id === 'fort-rampart-sw') {
        ctx.fillStyle = '#a8a29e';
        if (horiz) {
          for (let mx = rect.x + 18; mx < rect.x + rect.w - 18; mx += 44) {
            ctx.fillRect(mx, rect.y - 2, 16, 6);
          }
        } else {
          for (let my = rect.y + 18; my < rect.y + rect.h - 18; my += 44) {
            ctx.fillRect(rect.x - 2, my, 6, 16);
          }
        }
      }

      // Sunlit stone top rim & mossy weathering
      ctx.fillStyle = 'rgba(63, 98, 42, 0.34)';
      ctx.fillRect(rect.x + 6, rect.y + 1, Math.max(8, rect.w - 12), 4);
      ctx.strokeStyle = '#3b160d';
      ctx.lineWidth = 2;
      ctx.strokeRect(rect.x, rect.y, rect.w, rect.h);
      continue;
    }

    if (rect.kind === 'HEDGE') {
      // Bespoke Shanghumugham Kite Stall Display
      if (rect.id === 'kite-rack-w') {
        ctx.fillStyle = 'rgba(0,0,0,0.38)';
        ctx.fillRect(rect.x + 5, rect.y + 6, rect.w, rect.h);
        ctx.fillStyle = '#5c3317';
        ctx.fillRect(rect.x, rect.y + 11, rect.w, 12);
        const colors = ['#0284c7', '#f59e0b', '#10b981', '#e11d48', '#8b5cf6', '#f97316'];
        for (let i = 0; i < 6; i++) {
          const px = rect.x + 15 + i * 24;
          const py = rect.y + rect.h * 0.5;
          ctx.fillStyle = colors[i % colors.length];
          ctx.beginPath();
          ctx.moveTo(px, py - 12);
          ctx.lineTo(px + 10, py);
          ctx.lineTo(px, py + 12);
          ctx.lineTo(px - 10, py);
          ctx.closePath();
          ctx.fill();
          ctx.strokeStyle = '#fef3c7';
          ctx.lineWidth = 1.4;
          ctx.stroke();
        }
        continue;
      }

      // Bespoke Trivandrum Paper-Lantern Arcade
      if (rect.id === 'lantern-arcade-n') {
        ctx.fillStyle = 'rgba(0,0,0,0.4)';
        ctx.fillRect(rect.x + 4, rect.y + 6, rect.w, rect.h);
        ctx.fillStyle = '#292524';
        ctx.fillRect(rect.x + 2, rect.y + 12, rect.w - 4, 12);
        ctx.strokeStyle = '#78716c';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(rect.x + 2, rect.y + 12, rect.w - 4, 12);
        const lColors = ['#f59e0b', '#f43f5e', '#38bdf8', '#fbbf24', '#10b981'];
        for (let i = 0; i < 5; i++) {
          const tx = rect.x + 16 + i * 24;
          const ty = rect.y + rect.h * 0.5;
          const flicker = 0.8 + Math.sin(animTime * 6 + i * 1.3) * 0.2;
          const glow = ctx.createRadialGradient(tx, ty, 2, tx, ty, 18 * flicker);
          glow.addColorStop(0, 'rgba(253, 224, 71, 0.45)');
          glow.addColorStop(1, 'rgba(253, 224, 71, 0)');
          ctx.fillStyle = glow;
          ctx.beginPath();
          ctx.arc(tx, ty, 18 * flicker, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = lColors[i % lColors.length];
          ctx.beginPath();
          ctx.arc(tx, ty, 6.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#fef9c3';
          ctx.beginPath();
          ctx.arc(tx, ty, 2.8 * flicker, 0, Math.PI * 2);
          ctx.fill();
        }
        continue;
      }

      ctx.fillStyle = 'rgba(0,0,0,0.34)';
      ctx.beginPath();
      ctx.roundRect(rect.x + 5, rect.y + 6, rect.w, rect.h, 12);
      ctx.fill();

      const horiz = rect.w >= rect.h;
      const count = Math.max(3, Math.floor((horiz ? rect.w : rect.h) / 20));
      for (let i = 0; i <= count; i++) {
        const t = i / count;
        const cx = horiz ? rect.x + 12 + t * (rect.w - 24) : rect.x + rect.w * 0.5;
        const cy = horiz ? rect.y + rect.h * 0.5 : rect.y + 12 + t * (rect.h - 24);
        ctx.fillStyle = i % 2 === 0 ? '#124626' : '#165b31';
        ctx.beginPath();
        ctx.arc(cx, cy, 14.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(74, 222, 128, 0.16)';
        ctx.beginPath();
        ctx.arc(cx - 3, cy - 3, 7, 0, Math.PI * 2);
        ctx.fill();
        if (i % 3 === 1) {
          ctx.fillStyle = '#e11d48';
          ctx.beginPath();
          ctx.arc(cx + 3, cy - 3, 2.4, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      continue;
    }

    if (rect.kind === 'ALTAR') {
      if (rect.id === 'tangasseri-lighthouse') {
        drawTangasseriLighthouse(ctx, rect, animTime);
        continue;
      }
      if (rect.id === 'chinnakada-clock') {
        drawChinnakadaClockTower(ctx, rect, animTime);
        continue;
      }

      ctx.fillStyle = 'rgba(0,0,0,0.36)';
      ctx.fillRect(rect.x + 5, rect.y + 6, rect.w, rect.h);
      ctx.fillStyle = '#57534e';
      ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
      ctx.fillStyle = '#a8a29e';
      ctx.fillRect(rect.x + 6, rect.y + 6, rect.w - 12, rect.h - 12);

      const cx = rect.x + rect.w * 0.5;
      const cy = rect.y + rect.h * 0.5;

      if (rect.id === 'kanakakunnu-bandstand') {
        // Octagonal Kanakakunnu Heritage Garden Bandstand Gazebo
        ctx.fillStyle = '#7c2d12';
        ctx.beginPath();
        ctx.arc(cx, cy, rect.w * 0.44, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#b91c1c';
        ctx.beginPath();
        ctx.arc(cx, cy, rect.w * 0.36, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#fde68a';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = '#fbbf24';
        ctx.beginPath();
        ctx.arc(cx, cy, 6, 0, Math.PI * 2);
        ctx.fill();
        continue;
      }

      if (rect.id === 'university-tower') {
        // Heritage University of Kerala Clock Tower
        ctx.fillStyle = '#fef3c7';
        ctx.fillRect(cx - 18, cy - 18, 36, 36);
        ctx.strokeStyle = '#92400e';
        ctx.lineWidth = 2.5;
        ctx.strokeRect(cx - 18, cy - 18, 36, 36);
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(cx, cy, 11, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#1c1917';
        ctx.lineWidth = 1.6;
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx, cy - 7);
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + 6, cy + 2);
        ctx.stroke();
        continue;
      }

      if (rect.id === 'north-shrine-altar') {
        // Karumadi Sarpakavu sacred stone shrine & flickering oil chiras (Map 02 Alappuzha)
        ctx.fillStyle = '#14532d';
        ctx.beginPath();
        ctx.arc(cx, cy, 24, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#78716c';
        ctx.beginPath();
        ctx.roundRect(cx - 10, cy - 10, 20, 20, 4);
        ctx.fill();
        ctx.fillStyle = '#d6d3d1';
        ctx.beginPath();
        ctx.arc(cx, cy - 2, 5.5, 0, Math.PI * 2);
        ctx.fill();
        for (const [lx, ly] of [
          [cx - 14, cy + 12],
          [cx + 14, cy + 12],
        ]) {
          ctx.fillStyle = '#fbbf24';
          ctx.beginPath();
          ctx.arc(lx, ly, 2.8, 0, Math.PI * 2);
          ctx.fill();
        }
        continue;
      }

      if (rect.id === 'streetlamp-w' || rect.id === 'streetlamp-e' || rect.id === 'streetlamp-post-ne') {
        // Cast-iron Double-Globe Heritage Streetlamp with warm lantern glow
        const pulse = 0.88 + Math.sin(animTime * 4.5 + rect.x) * 0.12;
        const glow = ctx.createRadialGradient(cx, cy, 4, cx, cy, 32 * pulse);
        glow.addColorStop(0, 'rgba(254, 240, 138, 0.48)');
        glow.addColorStop(1, 'rgba(251, 191, 36, 0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(cx, cy, 32 * pulse, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#1f2937';
        ctx.beginPath();
        ctx.arc(cx, cy, 12, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fef08a';
        ctx.beginPath();
        ctx.arc(cx - 6, cy, 4.5, 0, Math.PI * 2);
        ctx.arc(cx + 6, cy, 4.5, 0, Math.PI * 2);
        ctx.fill();
        continue;
      }

      if (rect.id === 'trivandrum-cannon-plinth') {
        // East Fort Brass Heritage Cannon on stepped stone plinth
        ctx.fillStyle = '#44403c';
        ctx.beginPath();
        ctx.roundRect(cx - 20, cy - 14, 40, 28, 5);
        ctx.fill();
        ctx.fillStyle = '#5c3317';
        ctx.fillRect(cx - 12, cy - 8, 22, 16);
        ctx.fillStyle = '#b45309';
        ctx.beginPath();
        ctx.roundRect(cx - 18, cy - 5, 36, 10, 4);
        ctx.fill();
        ctx.fillStyle = '#fbbf24';
        ctx.beginPath();
        ctx.arc(cx + 18, cy, 4, 0, Math.PI * 2);
        ctx.fill();
        continue;
      }

      if (rect.id === 'solar-sundial-sw') {
        // Trivandrum Observatory Brass Sundial on stepped plinth
        ctx.fillStyle = '#57534e';
        ctx.beginPath();
        ctx.arc(cx, cy, 20, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#d97706';
        ctx.beginPath();
        ctx.arc(cx, cy, 13, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#fef3c7';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + 9, cy - 7);
        ctx.stroke();
        continue;
      }

      if (rect.id === 'heritage-banyan' || rect.w > 90) {
        // Sprawling Heritage Banyan Plaza with botanical bench ring & hanging lanterns
        ctx.strokeStyle = '#451a03';
        ctx.lineWidth = 3;
        for (let r = 0; r < 6; r++) {
          const a = (r * Math.PI) / 3;
          ctx.beginPath();
          ctx.moveTo(cx, cy);
          ctx.lineTo(cx + Math.cos(a) * rect.w * 0.42, cy + Math.sin(a) * rect.h * 0.42);
          ctx.stroke();
        }
        ctx.fillStyle = '#14532d';
        ctx.beginPath();
        ctx.arc(cx, cy, rect.w * 0.46, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#166534';
        ctx.beginPath();
        ctx.arc(cx - 7, cy - 7, rect.w * 0.34, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#22c55e';
        ctx.globalAlpha = 0.32;
        ctx.beginPath();
        ctx.arc(cx - 10, cy - 10, rect.w * 0.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;

        for (let d = 0; d < 8; d++) {
          const a = (d * Math.PI) / 4;
          ctx.fillStyle = '#fde047';
          ctx.beginPath();
          ctx.arc(cx + Math.cos(a) * (rect.w * 0.48), cy + Math.sin(a) * (rect.h * 0.48), 2.4, 0, Math.PI * 2);
          ctx.fill();
        }
      } else {
        // Granite Heritage Garden Lantern Pillar
        ctx.fillStyle = '#78716c';
        ctx.beginPath();
        ctx.arc(cx, cy, rect.w * 0.3, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#d97706';
        ctx.beginPath();
        ctx.arc(cx, cy, 8, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fde047';
        ctx.beginPath();
        ctx.arc(cx, cy, 4, 0, Math.PI * 2);
        ctx.fill();
      }
      continue;
    }

    if (rect.id === 'island-watchtower') {
      drawPathiramanalWatchtower(ctx, rect, animTime);
      continue;
    }

    if (rect.id === 'napier-museum') {
      drawNapierMuseum(ctx, rect, animTime);
      continue;
    }

    // Realistic Kerala Architecture (Mangalore Terracotta Roofs, Limewash Verandas & Rosewood Pillars)
    const isThevally = rect.id.startsWith('thevally-');
    const isPalaceWing = rect.style === 'PALACE_WING';
    const isIndoSaracenic = rect.style === 'INDO_SARACENIC';
    const isRailwayGate = rect.id === 'cardamom-exchange';

    // Layered ground drop shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.44)';
    ctx.fillRect(rect.x + 9, rect.y + 11, rect.w, rect.h);

    // Granite plinth rim & Kerala limewash veranda border
    ctx.fillStyle = '#6b655e';
    ctx.fillRect(rect.x - 2, rect.y - 2, rect.w + 4, rect.h + 4);
    ctx.fillStyle = isThevally || isRailwayGate ? '#efe5d2' : '#dfd4be';
    ctx.fillRect(rect.x, rect.y, rect.w, rect.h);

    // Carved dark rosewood veranda columns
    ctx.fillStyle = '#3b1808';
    for (let px = rect.x + 12; px < rect.x + rect.w - 8; px += 28) {
      ctx.fillRect(px, rect.y + rect.h - 5, 4.5, 5);
      ctx.fillRect(px, rect.y, 4.5, 5);
    }

    // Subtle warm window/veranda lantern glow peeking beneath eaves
    ctx.fillStyle = 'rgba(251, 191, 36, 0.32)';
    ctx.fillRect(rect.x + rect.w * 0.44, rect.y + rect.h - 4, 18, 4);

    // Multi-tone weathered Mangalore clay tile slope gradient
    const roofGrad = ctx.createLinearGradient(rect.x, rect.y, rect.x, rect.y + rect.h);
    if (isThevally || isIndoSaracenic) {
      roofGrad.addColorStop(0, '#b91c1c');
      roofGrad.addColorStop(0.5, '#8c2d19');
      roofGrad.addColorStop(1, '#5e1d10');
    } else if (isPalaceWing) {
      roofGrad.addColorStop(0, '#a8431e');
      roofGrad.addColorStop(0.5, '#7c2d12');
      roofGrad.addColorStop(1, '#581a0c');
    } else if (rect.style === 'SPICE_SHED') {
      roofGrad.addColorStop(0, '#7e4823');
      roofGrad.addColorStop(1, '#4c2812');
    } else if (rect.style === 'AGRAHARAM') {
      roofGrad.addColorStop(0, '#a85219');
      roofGrad.addColorStop(1, '#6b320d');
    } else {
      roofGrad.addColorStop(0, '#b94f14');
      roofGrad.addColorStop(1, '#6f270e');
    }
    ctx.fillStyle = roofGrad;
    ctx.fillRect(rect.x + 5, rect.y + 5, rect.w - 10, rect.h - 10);

    // Subtle mossy weathering patches on terracotta tiles
    ctx.fillStyle = 'rgba(42, 74, 38, 0.16)';
    ctx.fillRect(rect.x + 12, rect.y + 10, Math.min(34, rect.w * 0.25), Math.min(20, rect.h * 0.2));

    const horiz = rect.roofAxis !== 'V';
    if (horiz) {
      // Staggered Mangalore clay tile course lines
      ctx.strokeStyle = 'rgba(24, 9, 4, 0.34)';
      ctx.lineWidth = 1.3;
      for (let ty = rect.y + 14; ty < rect.y + rect.h - 10; ty += 10) {
        ctx.beginPath();
        ctx.moveTo(rect.x + 7, ty);
        ctx.lineTo(rect.x + rect.w - 7, ty);
        ctx.stroke();
      }
      // Subtle vertical tile channel grooves
      ctx.strokeStyle = 'rgba(255, 224, 194, 0.08)';
      ctx.lineWidth = 1;
      for (let tx = rect.x + 14; tx < rect.x + rect.w - 12; tx += 14) {
        ctx.beginPath();
        ctx.moveTo(tx, rect.y + 7);
        ctx.lineTo(tx, rect.y + rect.h - 7);
        ctx.stroke();
      }

      const ridgePad = Math.min(rect.w * 0.24, rect.h * 0.45);
      // Lime-mortared ridge cap tile
      ctx.strokeStyle = isThevally ? 'rgba(245, 232, 210, 0.55)' : 'rgba(245, 198, 130, 0.42)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(rect.x + ridgePad, rect.y + rect.h * 0.5);
      ctx.lineTo(rect.x + rect.w - ridgePad, rect.y + rect.h * 0.5);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(38, 15, 6, 0.55)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(rect.x + 5, rect.y + 5);
      ctx.lineTo(rect.x + ridgePad, rect.y + rect.h * 0.5);
      ctx.lineTo(rect.x + 5, rect.y + rect.h - 5);
      ctx.moveTo(rect.x + rect.w - 5, rect.y + 5);
      ctx.lineTo(rect.x + rect.w - ridgePad, rect.y + rect.h * 0.5);
      ctx.lineTo(rect.x + rect.w - 5, rect.y + rect.h - 5);
      ctx.stroke();

      if (isPalaceWing || isIndoSaracenic || rect.style === 'PADIPPURA' || isThevally) {
        ctx.fillStyle = '#fbbf24';
        ctx.beginPath();
        ctx.arc(rect.x + ridgePad, rect.y + rect.h * 0.5, 4.2, 0, Math.PI * 2);
        ctx.arc(rect.x + rect.w - ridgePad, rect.y + rect.h * 0.5, 4.2, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      ctx.strokeStyle = 'rgba(24, 9, 4, 0.34)';
      ctx.lineWidth = 1.3;
      for (let tx = rect.x + 14; tx < rect.x + rect.w - 10; tx += 10) {
        ctx.beginPath();
        ctx.moveTo(tx, rect.y + 7);
        ctx.lineTo(tx, rect.y + rect.h - 7);
        ctx.stroke();
      }
      const ridgePad = Math.min(rect.h * 0.24, rect.w * 0.45);
      ctx.strokeStyle = isThevally ? 'rgba(245, 232, 210, 0.55)' : 'rgba(245, 198, 130, 0.42)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(rect.x + rect.w * 0.5, rect.y + ridgePad);
      ctx.lineTo(rect.x + rect.w * 0.5, rect.y + rect.h - ridgePad);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(38, 15, 6, 0.55)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(rect.x + 5, rect.y + 5);
      ctx.lineTo(rect.x + rect.w * 0.5, rect.y + ridgePad);
      ctx.lineTo(rect.x + rect.w - 5, rect.y + 5);
      ctx.moveTo(rect.x + 5, rect.y + rect.h - 5);
      ctx.lineTo(rect.x + rect.w * 0.5, rect.y + rect.h - ridgePad);
      ctx.lineTo(rect.x + rect.w - 5, rect.y + rect.h - 5);
      ctx.stroke();

      if (isPalaceWing || isIndoSaracenic || rect.style === 'PADIPPURA' || isThevally) {
        ctx.fillStyle = '#fbbf24';
        ctx.beginPath();
        ctx.arc(rect.x + rect.w * 0.5, rect.y + ridgePad, 4.2, 0, Math.PI * 2);
        ctx.arc(rect.x + rect.w * 0.5, rect.y + rect.h - ridgePad, 4.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Palace Wing cream parapet trim along eaves
    if (isPalaceWing) {
      ctx.fillStyle = '#fef3c7';
      for (let fy = rect.y + 18; fy < rect.y + rect.h - 14; fy += 24) {
        ctx.beginPath();
        ctx.arc(rect.x + 4, fy, 2.8, 0, Math.PI * 2);
        ctx.arc(rect.x + rect.w - 4, fy, 2.8, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Quilon Railway Heritage Gate colonial pediment crest
    if (isRailwayGate) {
      ctx.fillStyle = '#faf6ee';
      ctx.beginPath();
      ctx.arc(rect.x + rect.w * 0.5, rect.y + 12, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#78350f';
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    ctx.strokeStyle = '#36160c';
    ctx.lineWidth = 2;
    ctx.strokeRect(rect.x + 5, rect.y + 5, rect.w - 10, rect.h - 10);
  }

  // Subtle heritage landmark plaques on signature places across ALL 3 maps
  const landmarkSets: Record<string, Set<string>> = {
    'kollam-ashtamudi': new Set([
      'tangasseri-lighthouse',
      'chinnakada-clock',
      'thevally-north',
      'cashew-roastery',
      'cheenavala-boathouse',
      'cardamom-exchange',
    ]),
    'backwater-kadavu': new Set([
      'island-watchtower',
      'ettukettu-north',
      'boat-shed',
      'south-coir-yard',
      'north-shrine-altar',
      'south-rice-mill',
    ]),
    'temple-agraharam': new Set([
      'napier-museum',
      'sri-chitra-nw',
      'kowdiar-pavilion',
      'kanakakunnu-palace',
      'university-tower',
      'kanakakunnu-bandstand',
      'trivandrum-cannon-plinth',
      'solar-sundial-sw',
      'heritage-banyan',
      'botanical-pond',
    ]),
  };

  const activeLandmarks = landmarkSets[map.id];
  if (activeLandmarks) {
    ctx.save();
    ctx.font = '600 10.5px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    for (const rect of map.obstacles) {
      if (!rect.label || !activeLandmarks.has(rect.id)) continue;
      const lx = rect.x + rect.w * 0.5;
      const ly = rect.y + rect.h + 17;
      const tw = ctx.measureText(rect.label).width + 14;
      ctx.fillStyle = 'rgba(18, 13, 10, 0.74)';
      ctx.beginPath();
      ctx.roundRect(lx - tw * 0.5, ly - 10, tw, 15, 4);
      ctx.fill();
      ctx.fillStyle = 'rgba(246, 239, 228, 0.9)';
      ctx.fillText(rect.label, lx, ly + 1);
    }
    ctx.restore();
  }

  // Trivandrum festive botanical & marigold garland bunting across East Fort Heritage Arch
  if (map.id === 'temple-agraharam') {
    const gx1 = 1075;
    const gx2 = 1385;
    const gy = 96;
    ctx.save();
    ctx.strokeStyle = '#15803d';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(gx1, gy);
    ctx.quadraticCurveTo((gx1 + gx2) * 0.5, gy + 24, gx2, gy);
    ctx.stroke();
    for (let i = 1; i < 12; i++) {
      const t = i / 12;
      const fx = gx1 + (gx2 - gx1) * t;
      const fy = gy + Math.sin(t * Math.PI) * 14;
      ctx.fillStyle = i % 2 === 0 ? '#f59e0b' : '#f43f5e';
      ctx.beginPath();
      ctx.arc(fx, fy, 4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

export function drawMapPalmCanopies(
  ctx: CanvasRenderingContext2D,
  map: MapDefinition,
  animTime: number,
  viewerPos: Vec2,
) {
  for (const tree of map.palms) {
    const dPlayer = dist(viewerPos, tree);
    const alpha = dPlayer < 80 ? 0.28 : 0.92;
    const sway = Math.sin(animTime * 1.5 + tree.phase) * 0.08;

    ctx.save();
    ctx.translate(tree.x, tree.y);
    ctx.scale(tree.scale, tree.scale);
    ctx.globalAlpha = alpha;

    if (tree.species === 'JACKFRUIT') {
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      ctx.beginPath();
      ctx.arc(9, 11, 38, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#124927';
      ctx.beginPath();
      ctx.arc(0, 0, 36, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#166534';
      ctx.beginPath();
      ctx.arc(-6, -6, 26, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#22c55e';
      ctx.globalAlpha = alpha * 0.25;
      ctx.beginPath();
      ctx.arc(-11, -11, 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = '#84cc16';
      ctx.beginPath();
      ctx.ellipse(10, 8, 5.5, 3.8, 0.4, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Soft dappled palm shadow
      ctx.fillStyle = 'rgba(0, 0, 0, 0.2)';
      ctx.beginPath();
      ctx.arc(10, 12, 34, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#5c4033';
      ctx.beginPath();
      ctx.arc(0, 0, 8, 0, Math.PI * 2);
      ctx.fill();

      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI * 2) / 8 + sway;
        ctx.save();
        ctx.rotate(a);
        // Tapered curved feathered coconut frond
        ctx.fillStyle = i % 2 === 0 ? '#157038' : '#13572d';
        ctx.beginPath();
        ctx.moveTo(3, 0);
        ctx.quadraticCurveTo(24, -10, 50, 0);
        ctx.quadraticCurveTo(24, 10, 3, 0);
        ctx.fill();
        // Central palm midrib highlight
        ctx.strokeStyle = 'rgba(134, 239, 172, 0.32)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(4, 0);
        ctx.lineTo(47, 0);
        ctx.stroke();
        ctx.restore();
      }
      // Clustered green tender coconuts (Elaneer) at crown center
      ctx.fillStyle = '#65a30d';
      ctx.beginPath();
      ctx.arc(3, 3, 4.2, 0, Math.PI * 2);
      ctx.arc(-3, 2, 3.6, 0, Math.PI * 2);
      ctx.arc(1, -3, 3.4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

export function drawVisionPolygon(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  range: number,
  poly: Vec2[],
  state: 'PATROL' | 'SUSPICIOUS' | 'ALERT',
) {
  if (poly.length < 3) return;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(poly[0].x, poly[0].y);
  for (let i = 1; i < poly.length; i++) {
    ctx.lineTo(poly[i].x, poly[i].y);
  }
  ctx.closePath();

  const grad = ctx.createRadialGradient(x, y, 8, x, y, range);
  if (state === 'ALERT') {
    grad.addColorStop(0, 'rgba(239, 68, 68, 0.42)');
    grad.addColorStop(1, 'rgba(239, 68, 68, 0.05)');
  } else if (state === 'SUSPICIOUS') {
    grad.addColorStop(0, 'rgba(245, 158, 11, 0.36)');
    grad.addColorStop(1, 'rgba(245, 158, 11, 0.04)');
  } else {
    grad.addColorStop(0, 'rgba(253, 224, 71, 0.25)');
    grad.addColorStop(1, 'rgba(253, 224, 71, 0.02)');
  }
  ctx.fillStyle = grad;
  ctx.fill();

  ctx.strokeStyle =
    state === 'ALERT'
      ? 'rgba(239, 68, 68, 0.45)'
      : state === 'SUSPICIOUS'
        ? 'rgba(245, 158, 11, 0.4)'
        : 'rgba(253, 224, 71, 0.16)';
  ctx.lineWidth = 1.25;
  ctx.stroke();
  ctx.restore();
}

export function drawAtmosphereOverlay(
  ctx: CanvasRenderingContext2D,
  viewW: number,
  viewH: number,
  difficulty: 'DUSK' | 'MONSOON',
  animTime: number,
  weatherState?: WeatherRuntimeState | null,
) {
  ctx.save();
  const weather = weatherState?.current ?? (difficulty === 'MONSOON' ? 'MONSOON_RAIN' : 'CLEAR');
  const intensity = weatherState
    ? Math.max(0, Math.min(1, weatherState.intensity))
    : difficulty === 'MONSOON'
      ? 1
      : 0;

  if (weather === 'MONSOON_RAIN' && intensity > 0.05) {
    // Cool monsoon storm wash
    ctx.fillStyle = `rgba(12, 28, 48, ${(0.14 * intensity).toFixed(3)})`;
    ctx.fillRect(0, 0, viewW, viewH);

    // Slanted rain streaks
    ctx.strokeStyle = `rgba(186, 230, 253, ${(0.24 * intensity).toFixed(3)})`;
    ctx.lineWidth = 1.25;
    const dropCount = Math.round(115 * intensity);
    for (let i = 0; i < dropCount; i++) {
      const rx = ((i * 197 + animTime * 480) % (viewW + 160)) - 80;
      const ry = ((i * 131 + animTime * 880) % (viewH + 160)) - 80;
      ctx.beginPath();
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx - 13, ry + 28);
      ctx.stroke();
    }

    // Subtle puddle splash rings
    ctx.strokeStyle = `rgba(186, 230, 253, ${(0.16 * intensity).toFixed(3)})`;
    ctx.lineWidth = 1;
    for (let s = 0; s < 14; s++) {
      const cycle = (animTime * 2.1 + s * 0.37) % 1;
      const sx = ((s * 313 + Math.floor(animTime * 2.1 + s * 0.37) * 97) % viewW + viewW) % viewW;
      const sy = ((s * 227 + Math.floor(animTime * 2.1 + s * 0.37) * 71) % viewH + viewH) % viewH;
      ctx.beginPath();
      ctx.arc(sx, sy, 2 + cycle * 11, 0, Math.PI * 2);
      ctx.stroke();
    }
  } else if (weather === 'THICK_MIST' && intensity > 0.05) {
    // Ambient mist wash
    ctx.fillStyle = `rgba(203, 213, 225, ${(0.12 * intensity).toFixed(3)})`;
    ctx.fillRect(0, 0, viewW, viewH);

    // Drifting mist clouds across screen
    for (let m = 0; m < 10; m++) {
      const speed = 28 + (m % 3) * 14;
      const mx = ((m * 290 + animTime * speed) % (viewW + 420)) - 210;
      const my = ((m * 165 + Math.sin(animTime * 0.4 + m) * 28) % viewH + viewH) % viewH;
      const mr = 140 + (m % 4) * 45;
      const fogGrad = ctx.createRadialGradient(mx, my, 12, mx, my, mr);
      fogGrad.addColorStop(0, `rgba(226, 232, 240, ${(0.17 * intensity).toFixed(3)})`);
      fogGrad.addColorStop(1, 'rgba(226, 232, 240, 0)');
      ctx.fillStyle = fogGrad;
      ctx.beginPath();
      ctx.arc(mx, my, mr, 0, Math.PI * 2);
      ctx.fill();
    }

    // Thick peripheral mist vignette reducing distant clarity
    const outerRadius = Math.max(viewW, viewH) * 0.62;
    const innerRadius = Math.min(viewW, viewH) * 0.16;
    const vig = ctx.createRadialGradient(
      viewW * 0.5,
      viewH * 0.5,
      innerRadius,
      viewW * 0.5,
      viewH * 0.5,
      outerRadius,
    );
    vig.addColorStop(0, 'rgba(148, 163, 184, 0.02)');
    vig.addColorStop(0.55, `rgba(148, 163, 184, ${(0.18 * intensity).toFixed(3)})`);
    vig.addColorStop(1, `rgba(100, 116, 139, ${(0.48 * intensity).toFixed(3)})`);
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, viewW, viewH);
  } else {
    // Warm nostalgic childhood golden-hour vignette + Kerala dusk fireflies
    const duskGlow = ctx.createRadialGradient(
      viewW * 0.5,
      viewH * 0.45,
      Math.min(viewW, viewH) * 0.25,
      viewW * 0.5,
      viewH * 0.5,
      Math.max(viewW, viewH) * 0.72,
    );
    duskGlow.addColorStop(0, 'rgba(251, 191, 36, 0.04)');
    duskGlow.addColorStop(1, 'rgba(42, 24, 10, 0.20)');
    ctx.fillStyle = duskGlow;
    ctx.fillRect(0, 0, viewW, viewH);

    for (let i = 0; i < 24; i++) {
      const fx = ((i * 251 + Math.sin(animTime * 0.7 + i) * 35) % viewW + viewW) % viewW;
      const fy = ((i * 173 + Math.cos(animTime * 0.6 + i * 1.4) * 30) % viewH + viewH) % viewH;
      const glow = 0.28 + 0.58 * Math.abs(Math.sin(animTime * 2.2 + i));
      ctx.fillStyle = i % 3 === 0 ? `rgba(251, 191, 36, ${glow})` : `rgba(253, 224, 71, ${glow})`;
      ctx.beginPath();
      ctx.arc(fx, fy, i % 4 === 0 ? 2.4 : 1.9, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}
