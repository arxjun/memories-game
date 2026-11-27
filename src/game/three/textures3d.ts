import * as THREE from 'three';
import { getCoastalSandZones, getStoneCourtyardCircles, getStoneCourtyardRects } from '../surfaces';
import type { MapDefinition } from '../types';

export interface ProceduralTextureBundle {
  terrainColor: THREE.CanvasTexture;
  terrainRoughness: THREE.CanvasTexture;
  stoneColor: THREE.CanvasTexture;
  stoneBump: THREE.CanvasTexture;
  roofColor: THREE.CanvasTexture;
  roofBump: THREE.CanvasTexture;
  wallColor: THREE.CanvasTexture;
  woodColor: THREE.CanvasTexture;
  waterBump: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (!ctx) throw new Error('2D canvas unavailable for procedural texture');
  return [c, ctx];
}

function createTiledTexture(
  canvas: HTMLCanvasElement,
  repeatX: number,
  repeatY: number,
  isSRGB: boolean,
  anisotropy: number,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = isSRGB ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

function createStoneTextures(anisotropy: number): {
  color: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
} {
  const [cCol, gCol] = makeCanvas(512, 512);
  const [cBmp, gBmp] = makeCanvas(512, 512);

  gCol.fillStyle = '#5a5248';
  gCol.fillRect(0, 0, 512, 512);
  gBmp.fillStyle = '#202020';
  gBmp.fillRect(0, 0, 512, 512);

  const rows = 8;
  const cols = 6;
  const cellH = 512 / rows;
  const cellW = 512 / cols;

  let seed = 4123;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * (cellW * 0.5);
    for (let c = -1; c <= cols; c++) {
      const x = c * cellW + offset + 3;
      const y = r * cellH + 3;
      const w = cellW - 6;
      const h = cellH - 6;

      const base = 112 + Math.floor(rand() * 28);
      const warm = Math.floor(rand() * 14);
      gCol.fillStyle = `rgb(${base + warm}, ${base + Math.floor(warm * 0.4)}, ${base - 8})`;
      gCol.fillRect(x, y, w, h);

      // Highlight bevel & stone flecks
      gCol.fillStyle = 'rgba(235, 224, 206, 0.14)';
      gCol.fillRect(x, y, w, 3);
      gCol.fillStyle = 'rgba(20, 16, 12, 0.2)';
      gCol.fillRect(x, y + h - 3, w, 3);

      // Mossy joint specks
      if (rand() < 0.26) {
        gCol.fillStyle = 'rgba(54, 88, 44, 0.35)';
        gCol.beginPath();
        gCol.arc(x + rand() * w, y + rand() * h, 4 + rand() * 7, 0, Math.PI * 2);
        gCol.fill();
      }

      const bmpVal = 175 + Math.floor(rand() * 55);
      gBmp.fillStyle = `rgb(${bmpVal},${bmpVal},${bmpVal})`;
      gBmp.fillRect(x + 1, y + 1, w - 2, h - 2);
    }
  }

  // Fine mineral grain
  for (let i = 0; i < 2400; i++) {
    const gx = rand() * 512;
    const gy = rand() * 512;
    gCol.fillStyle = rand() > 0.5 ? 'rgba(255,250,240,0.08)' : 'rgba(18,14,10,0.12)';
    gCol.fillRect(gx, gy, 2, 2);
  }

  return {
    color: createTiledTexture(cCol, 4, 4, true, anisotropy),
    bump: createTiledTexture(cBmp, 4, 4, false, anisotropy),
  };
}

function createRoofTextures(anisotropy: number): {
  color: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
} {
  const [cCol, gCol] = makeCanvas(512, 512);
  const [cBmp, gBmp] = makeCanvas(512, 512);

  gCol.fillStyle = '#5c2618';
  gCol.fillRect(0, 0, 512, 512);
  gBmp.fillStyle = '#303030';
  gBmp.fillRect(0, 0, 512, 512);

  const rows = 16;
  const cols = 12;
  const rh = 512 / rows;
  const cw = 512 / cols;

  let seed = 8821;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = c * cw;
      const y = r * rh;
      const shade = 0.84 + rand() * 0.3;
      const cr = Math.min(255, Math.floor(154 * shade));
      const cg = Math.min(255, Math.floor(66 * shade));
      const cb = Math.min(255, Math.floor(40 * shade));

      gCol.fillStyle = `rgb(${cr},${cg},${cb})`;
      gCol.fillRect(x + 1, y + 1, cw - 2, rh - 2);

      // Mangalore clay tile central rib highlight
      gCol.fillStyle = 'rgba(244, 178, 128, 0.22)';
      gCol.fillRect(x + cw * 0.36, y + 2, cw * 0.24, rh - 4);

      gCol.fillStyle = 'rgba(20, 8, 4, 0.35)';
      gCol.fillRect(x, y + rh - 4, cw, 4);

      const bv = 135 + Math.floor(rand() * 55);
      gBmp.fillStyle = `rgb(${bv},${bv},${bv})`;
      gBmp.fillRect(x + 1, y + 1, cw - 2, rh - 3);
      gBmp.fillStyle = '#ffffff';
      gBmp.fillRect(x + cw * 0.38, y + 2, cw * 0.22, rh - 5);
    }
  }

  return {
    color: createTiledTexture(cCol, 2, 2, true, anisotropy),
    bump: createTiledTexture(cBmp, 2, 2, false, anisotropy),
  };
}

function createWallTexture(anisotropy: number): THREE.CanvasTexture {
  const [c, g] = makeCanvas(512, 512);
  g.fillStyle = '#6c3824';
  g.fillRect(0, 0, 512, 512);
  let seed = 7711;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  const rows = 10;
  const cols = 6;
  const rh = 512 / rows;
  const cw = 512 / cols;
  for (let r = 0; r < rows; r++) {
    const ox = (r % 2) * (cw * 0.5);
    for (let col = -1; col <= cols; col++) {
      const x = col * cw + ox + 3;
      const y = r * rh + 3;
      const tone = 0.8 + rand() * 0.35;
      g.fillStyle = `rgb(${Math.floor(148 * tone)}, ${Math.floor(74 * tone)}, ${Math.floor(48 * tone)})`;
      g.fillRect(x, y, cw - 6, rh - 6);
    }
  }
  for (let i = 0; i < 1800; i++) {
    g.fillStyle = rand() > 0.5 ? 'rgba(20,10,6,0.2)' : 'rgba(220,165,120,0.1)';
    g.fillRect(rand() * 512, rand() * 512, 3, 3);
  }
  return createTiledTexture(c, 2, 1, true, anisotropy);
}

function createWoodTexture(anisotropy: number): THREE.CanvasTexture {
  const [c, g] = makeCanvas(256, 256);
  g.fillStyle = '#5c3820';
  g.fillRect(0, 0, 256, 256);
  for (let p = 0; p < 8; p++) {
    const py = p * 32;
    g.fillStyle = p % 2 === 0 ? '#683f24' : '#56341d';
    g.fillRect(0, py + 1, 256, 30);
    g.fillStyle = 'rgba(24,12,4,0.35)';
    g.fillRect(0, py, 256, 2);
    for (let s = 0; s < 12; s++) {
      g.fillStyle = 'rgba(36, 18, 8, 0.22)';
      g.fillRect(0, py + 4 + s * 2, 256, 1);
    }
  }
  return createTiledTexture(c, 2, 2, true, anisotropy);
}

function createWaterBumpTexture(anisotropy: number): THREE.CanvasTexture {
  const [c, g] = makeCanvas(256, 256);
  g.fillStyle = '#808080';
  g.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 8) {
    for (let x = 0; x < 256; x += 8) {
      const wave =
        Math.sin((x / 256) * Math.PI * 6 + Math.cos((y / 256) * Math.PI * 4) * 1.4) * 0.5 +
        Math.cos((y / 256) * Math.PI * 8) * 0.5;
      const v = Math.max(0, Math.min(255, Math.floor(128 + wave * 64)));
      g.fillStyle = `rgb(${v},${v},${v})`;
      g.fillRect(x, y, 8, 8);
    }
  }
  return createTiledTexture(c, 6, 4, false, anisotropy);
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const [c, g] = makeCanvas(128, 128);
  const grad = g.createRadialGradient(64, 64, 4, 64, 64, 62);
  grad.addColorStop(0, 'rgba(6, 5, 4, 0.72)');
  grad.addColorStop(0.55, 'rgba(8, 6, 4, 0.35)');
  grad.addColorStop(1, 'rgba(8, 6, 4, 0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createTerrainTextures(
  map: MapDefinition,
  anisotropy: number,
): { color: THREE.CanvasTexture; roughness: THREE.CanvasTexture } {
  const texW = 1536;
  const texH = Math.round((map.height / map.width) * texW);
  const [cCol, g] = makeCanvas(texW, texH);
  const [cRgh, gRgh] = makeCanvas(texW, texH);

  const sx = texW / map.width;
  const sy = texH / map.height;

  // Base earthen mud-loam Kerala terrain (MUD paths default)
  const baseGrad = g.createLinearGradient(0, 0, texW, texH);
  if (map.id === 'kollam-ashtamudi') {
    baseGrad.addColorStop(0, '#5a3b26');
    baseGrad.addColorStop(0.5, '#4d3624');
    baseGrad.addColorStop(1, '#443020');
  } else if (map.id === 'backwater-kadavu') {
    baseGrad.addColorStop(0, '#444b2c');
    baseGrad.addColorStop(0.5, '#4a3d27');
    baseGrad.addColorStop(1, '#394024');
  } else {
    baseGrad.addColorStop(0, '#5e3c26');
    baseGrad.addColorStop(0.5, '#523624');
    baseGrad.addColorStop(1, '#472e1e');
  }
  g.fillStyle = baseGrad;
  g.fillRect(0, 0, texW, texH);

  // Default soil roughness = high (matte ~0.88)
  gRgh.fillStyle = '#e0e0e0';
  gRgh.fillRect(0, 0, texW, texH);

  let seed = map.index * 4099 + 19;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  // Grassy/mossy patches & damp laterite mud tracks
  for (let i = 0; i < 650; i++) {
    const rx = rand() * texW;
    const ry = rand() * texH;
    const rr = (16 + rand() * 52) * sx;
    const mod = i % 4;
    g.fillStyle =
      mod === 0
        ? 'rgba(46, 86, 40, 0.28)'
        : mod === 1
          ? 'rgba(128, 72, 38, 0.24)'
          : mod === 2
            ? 'rgba(78, 56, 38, 0.22)'
            : 'rgba(36, 68, 34, 0.22)';
    g.beginPath();
    g.ellipse(rx, ry, rr, rr * (0.5 + rand() * 0.5), rand() * Math.PI, 0, Math.PI * 2);
    g.fill();
  }

  // Paint coastal sand zones
  for (const sz of getCoastalSandZones(map)) {
    const cx = sz.x * sx;
    const cy = sz.y * sy;
    const rx = sz.rx * sx;
    const ry = sz.ry * sy;
    const sg = g.createRadialGradient(cx, cy, rx * 0.2, cx, cy, rx * 1.15);
    sg.addColorStop(0, '#c6a575');
    sg.addColorStop(0.65, '#ad8c5d');
    sg.addColorStop(1, 'rgba(130, 98, 62, 0)');
    g.fillStyle = sg;
    g.beginPath();
    g.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    g.fill();
  }

  // Paint crisp stone courtyards & granite plazas onto terrain map (plus smoother roughness)
  g.save();
  for (const r of getStoneCourtyardRects(map)) {
    g.fillStyle = '#7c7469';
    g.fillRect(r.x * sx, r.y * sy, r.w * sx, r.h * sy);
    g.strokeStyle = 'rgba(218, 206, 188, 0.35)';
    g.lineWidth = 1.5;
    g.strokeRect(r.x * sx, r.y * sy, r.w * sx, r.h * sy);

    // Subtle stone slab lines
    g.strokeStyle = 'rgba(42, 38, 34, 0.3)';
    g.lineWidth = 1;
    const step = 28 * sx;
    for (let x = r.x * sx; x < (r.x + r.w) * sx; x += step) {
      g.beginPath();
      g.moveTo(x, r.y * sy);
      g.lineTo(x, (r.y + r.h) * sy);
      g.stroke();
    }
    gRgh.fillStyle = '#8e8e8e';
    gRgh.fillRect(r.x * sx, r.y * sy, r.w * sx, r.h * sy);
  }
  for (const c of getStoneCourtyardCircles(map)) {
    g.fillStyle = '#847b70';
    g.beginPath();
    g.arc(c.x * sx, c.y * sy, c.radius * sx, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = 'rgba(225, 214, 196, 0.42)';
    g.lineWidth = 3;
    g.stroke();

    gRgh.fillStyle = '#888888';
    gRgh.beginPath();
    gRgh.arc(c.x * sx, c.y * sy, c.radius * sx, 0, Math.PI * 2);
    gRgh.fill();
  }
  g.restore();

  // Flagstone walkways connecting key landmarks
  const drawFlagstonePath = (x1: number, y1: number, x2: number, y2: number, pathW: number) => {
    const d = Math.hypot(x2 - x1, y2 - y1);
    const steps = Math.floor(d / 28);
    for (let s = 0; s <= steps; s++) {
      const t = s / Math.max(1, steps);
      const px = (x1 + (x2 - x1) * t + (rand() - 0.5) * 6) * sx;
      const py = (y1 + (y2 - y1) * t + (rand() - 0.5) * 6) * sy;
      const sw = pathW * (0.75 + rand() * 0.25) * sx;
      const sh = 18 * sy;
      g.save();
      g.translate(px, py);
      g.rotate((rand() - 0.5) * 0.2);
      const tone = 114 + Math.floor(rand() * 24);
      g.fillStyle = `rgb(${tone + 6}, ${tone}, ${tone - 10})`;
      g.fillRect(-sw * 0.5, -sh * 0.5, sw, sh);
      g.strokeStyle = 'rgba(34, 28, 22, 0.36)';
      g.lineWidth = 1;
      g.strokeRect(-sw * 0.5, -sh * 0.5, sw, sh);
      g.restore();

      gRgh.fillStyle = '#929292';
      gRgh.fillRect(px - sw * 0.5, py - sh * 0.5, sw, sh);
    }
  };

  drawFlagstonePath(map.playerSpawn.x, map.playerSpawn.y, map.width * 0.48, map.height * 0.55, 34);
  drawFlagstonePath(
    map.width * 0.48,
    map.height * 0.55,
    map.safeBase.x + map.safeBase.w * 0.5,
    map.safeBase.y + 40,
    34,
  );
  if (map.flagObjective) {
    drawFlagstonePath(
      map.flagObjective.pickup.x,
      map.flagObjective.pickup.y,
      map.width * 0.5,
      map.height * 0.56,
      26,
    );
    drawFlagstonePath(
      map.width * 0.5,
      map.height * 0.56,
      map.flagObjective.hoistPole.x,
      map.flagObjective.hoistPole.y,
      26,
    );
  }

  // Map-specific heritage ground artwork
  const drawPookkalam = (wx: number, wy: number, radius: number) => {
    const cx = wx * sx;
    const cy = wy * sy;
    const rr = radius * sx;
    const rings = [
      { r: rr, color: '#166534', petals: 12 },
      { r: rr * 0.78, color: '#ea580c', petals: 10 },
      { r: rr * 0.56, color: '#facc15', petals: 8 },
      { r: rr * 0.34, color: '#e11d48', petals: 6 },
    ];
    g.save();
    g.translate(cx, cy);
    for (const ring of rings) {
      g.fillStyle = ring.color;
      for (let i = 0; i < ring.petals; i++) {
        const a = (i * Math.PI * 2) / ring.petals;
        g.beginPath();
        g.ellipse(
          Math.cos(a) * ring.r * 0.44,
          Math.sin(a) * ring.r * 0.44,
          ring.r * 0.52,
          ring.r * 0.25,
          a,
          0,
          Math.PI * 2,
        );
        g.fill();
      }
    }
    g.fillStyle = '#fef9c3';
    g.beginPath();
    g.arc(0, 0, rr * 0.14, 0, Math.PI * 2);
    g.fill();
    g.restore();
  };

  if (map.id === 'kollam-ashtamudi') {
    // Chinnakada roundabout stripes
    g.save();
    for (let k = 0; k < 36; k++) {
      const a0 = (k * Math.PI * 2) / 36;
      const a1 = ((k + 0.72) * Math.PI * 2) / 36;
      g.strokeStyle = k % 2 === 0 ? '#ebe4d8' : '#26211e';
      g.lineWidth = 5 * sx;
      g.beginPath();
      g.arc(1310 * sx, 915 * sy, 178 * sx, a0, a1);
      g.stroke();
    }
    g.restore();
    drawPookkalam(2310, 545, 28);
    drawPookkalam(1310, 785, 22);
    drawPookkalam(180, 1640, 22);
  } else if (map.id === 'backwater-kadavu') {
    // Muddy Kuttanad canal bund paths & granite ghat coping along canal banks
    g.fillStyle = '#5a432a';
    g.fillRect(18 * sx, 654 * sy, (map.width - 36) * sx, 36 * sy);
    g.fillRect(18 * sx, 825 * sy, (map.width - 36) * sx, 36 * sy);

    // Granite ghat quay edge strips & timber ferry planks along the main canal
    g.fillStyle = '#8b8378';
    g.fillRect(24 * sx, 678 * sy, (map.width - 48) * sx, 14 * sy);
    g.fillRect(24 * sx, 824 * sy, (map.width - 48) * sx, 14 * sy);
    g.strokeStyle = 'rgba(34, 28, 22, 0.45)';
    g.lineWidth = 1.2;
    for (let gx = 40; gx < map.width - 40; gx += 46) {
      g.beginPath();
      g.moveTo(gx * sx, 678 * sy);
      g.lineTo(gx * sx, 692 * sy);
      g.moveTo(gx * sx, 824 * sy);
      g.lineTo(gx * sx, 838 * sy);
      g.stroke();
    }

    // Timber jetty boarding apron at Punnamada Ferry Pavilion & Punnamada Boat Landing
    const drawTimberApron = (jx: number, jy: number, jw: number, jh: number) => {
      g.fillStyle = '#6c4223';
      g.fillRect(jx * sx, jy * sy, jw * sx, jh * sy);
      g.fillStyle = 'rgba(30, 16, 6, 0.35)';
      for (let py = jy + 8; py < jy + jh; py += 9) {
        g.fillRect(jx * sx, py * sy, jw * sx, 1.5 * sy);
      }
      gRgh.fillStyle = '#a4a4a4';
      gRgh.fillRect(jx * sx, jy * sy, jw * sx, jh * sy);
    };
    drawTimberApron(92, 1272, 178, 154);
    drawTimberApron(505, 595, 225, 86);
    drawTimberApron(1625, 836, 220, 82);

    // Pathiramanal Lily Lagoon granite rim
    g.strokeStyle = '#877f73';
    g.lineWidth = 8 * sx;
    g.strokeRect(1548 * sx, 438 * sy, 219 * sx, 144 * sy);

    const drawPaddyPlot = (px: number, py: number, pw: number, ph: number) => {
      g.fillStyle = '#624428';
      g.fillRect((px - 6) * sx, (py - 6) * sy, (pw + 12) * sx, (ph + 12) * sy);
      g.fillStyle = '#1b5f39';
      g.fillRect(px * sx, py * sy, pw * sx, ph * sy);
      // Irrigation water channel strip inside Kuttanad paddy
      g.fillStyle = 'rgba(18, 92, 108, 0.35)';
      g.fillRect(px * sx, (py + ph * 0.48) * sy, pw * sx, 8 * sy);
      for (let ry = py + 10; ry < py + ph - 6; ry += 10) {
        g.fillStyle = ry % 20 === 0 ? '#4ade80' : '#84cc16';
        g.fillRect((px + 10) * sx, ry * sy, (pw - 20) * sx, 2 * sy);
      }
      gRgh.fillStyle = '#323232'; // Wet flooded paddy gleam
      gRgh.fillRect(px * sx, py * sy, pw * sx, ph * sy);
    };
    drawPaddyPlot(1580, 95, 310, 102);
    drawPaddyPlot(430, 96, 175, 112);
    drawPaddyPlot(1580, 1388, 305, 100);
    drawPaddyPlot(495, 1365, 290, 118);

    drawPookkalam(1248, 758, 24);
    drawPookkalam(180, 1350, 26);
  } else if (map.id === 'temple-agraharam') {
    // Trivandrum Napier Museum & Botanical Gardens radial garden walks & manicured lawns
    // Botanical grass parterres flanking the central museum promenade
    const drawGardenLawn = (lx: number, ly: number, lw: number, lh: number) => {
      g.fillStyle = '#244b2a';
      g.fillRect(lx * sx, ly * sy, lw * sx, lh * sy);
      g.strokeStyle = '#8b8378';
      g.lineWidth = 4 * sx;
      g.strokeRect(lx * sx, ly * sy, lw * sx, lh * sy);
      gRgh.fillStyle = '#c8c8c8';
      gRgh.fillRect(lx * sx, ly * sy, lw * sx, lh * sy);
    };
    drawGardenLawn(780, 415, 175, 110);
    drawGardenLawn(1465, 415, 175, 110);
    drawGardenLawn(785, 815, 195, 115);
    drawGardenLawn(1440, 815, 195, 115);

    // Red-laterite & sandstone promenade ring around Napier Museum & Botanical Grounds
    g.strokeStyle = 'rgba(182, 108, 72, 0.34)';
    g.lineWidth = 14 * sx;
    g.beginPath();
    g.arc(1215 * sx, 665 * sy, 315 * sx, 0, Math.PI * 2);
    g.stroke();

    g.strokeStyle = 'rgba(222, 206, 182, 0.28)';
    g.lineWidth = 3 * sx;
    g.beginPath();
    g.arc(1215 * sx, 665 * sy, 315 * sx, 0, Math.PI * 2);
    g.stroke();

    // Botanical Lily Pond stone rim
    g.strokeStyle = '#8b8378';
    g.lineWidth = 7 * sx;
    g.strokeRect(1816 * sx, 166 * sy, 363 * sx, 253 * sy);

    drawPookkalam(1215, 420, 30);
    drawPookkalam(295, 225, 24);
    drawPookkalam(2235, 1395, 24);
  }

  // Mud puddles glossy wet sheen in roughness map
  for (const hz of map.hazards) {
    if (hz.kind === 'MUD_PUDDLE') {
      g.fillStyle = '#332215';
      g.beginPath();
      g.arc(hz.x * sx, hz.y * sy, hz.radius * sx, 0, Math.PI * 2);
      g.fill();

      gRgh.fillStyle = '#303030'; // Glossy wet mud!
      gRgh.beginPath();
      gRgh.arc(hz.x * sx, hz.y * sy, hz.radius * sx, 0, Math.PI * 2);
      gRgh.fill();
    }
  }

  const colorTex = new THREE.CanvasTexture(cCol);
  colorTex.colorSpace = THREE.SRGBColorSpace;
  colorTex.anisotropy = anisotropy;
  colorTex.needsUpdate = true;

  const roughTex = new THREE.CanvasTexture(cRgh);
  roughTex.colorSpace = THREE.NoColorSpace;
  roughTex.anisotropy = anisotropy;
  roughTex.needsUpdate = true;

  return { color: colorTex, roughness: roughTex };
}

export function buildProceduralTextureBundle(
  map: MapDefinition,
  renderer: THREE.WebGLRenderer,
): ProceduralTextureBundle {
  const anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const terrain = createTerrainTextures(map, anisotropy);
  const stone = createStoneTextures(anisotropy);
  const roof = createRoofTextures(anisotropy);
  const wallColor = createWallTexture(anisotropy);
  const woodColor = createWoodTexture(anisotropy);
  const waterBump = createWaterBumpTexture(anisotropy);
  const contactShadow = createContactShadowTexture();

  const all: THREE.Texture[] = [
    terrain.color,
    terrain.roughness,
    stone.color,
    stone.bump,
    roof.color,
    roof.bump,
    wallColor,
    woodColor,
    waterBump,
    contactShadow,
  ];

  return {
    terrainColor: terrain.color,
    terrainRoughness: terrain.roughness,
    stoneColor: stone.color,
    stoneBump: stone.bump,
    roofColor: roof.color,
    roofBump: roof.bump,
    wallColor,
    woodColor,
    waterBump,
    contactShadow,
    dispose: () => {
      for (const tex of all) tex.dispose();
    },
  };
}
