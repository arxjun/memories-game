import * as THREE from 'three';
import { DEFAULT_AVATAR, resolveAvatarParts } from '../avatar';
import type {
  AvatarConfig,
  HazardZone,
  HidingSpot,
  ObstacleRect,
  PalmTree,
  PlayerRole,
} from '../types';
import type { ProceduralTextureBundle } from './textures3d';

export const WORLD_SCALE = 0.05; // 1 map pixel = 0.05 Three.js meters (2800px = 140m)

export interface AnimatedCharacterRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  lanternGroup?: THREE.Group;
  freezeGroup: THREE.Group;
  blindedGroup: THREE.Group;
  carriedFlagGroup: THREE.Group;
  sneakRing: THREE.Mesh;
  boostRing: THREE.Mesh;
  shadowDisc: THREE.Mesh;
  roleRing: THREE.Mesh;
  labelSprite: THREE.Sprite;
  updateLabel: (text: string, colorHex: string) => void;
}

export interface LampVisual3D {
  group: THREE.Group;
  syncState: (lit: boolean, flashAnim: number, animTime: number) => void;
}

export interface AnimatedPropHooks {
  update: (time: number, dt: number) => void;
}

function makeMat(params: THREE.MeshStandardMaterialParameters): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial(params);
}

export function createTextSprite(
  initialText = '',
  colorHex = '#fef3c7',
  bgColor = 'rgba(18, 12, 8, 0.72)',
): {
  sprite: THREE.Sprite;
  setLabel: (text: string, color?: string) => void;
} {
  const canvas = document.createElement('canvas');
  canvas.width = 320;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({
    map: tex,
    transparent: true,
    depthTest: false,
    depthWrite: false,
  });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(3.8, 0.76, 1);
  sprite.renderOrder = 30;

  let prevText = '__init__';
  let prevColor = '';

  const setLabel = (text: string, color = colorHex) => {
    if (text === prevText && color === prevColor) return;
    prevText = text;
    prevColor = color;
    sprite.visible = text.length > 0;
    if (!ctx || !text) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.font = '700 22px "Plus Jakarta Sans", system-ui, sans-serif';
    const textW = Math.min(296, ctx.measureText(text).width + 26);
    const rx = (canvas.width - textW) * 0.5;
    const ry = 12;
    const rh = 40;

    ctx.fillStyle = bgColor;
    ctx.beginPath();
    ctx.roundRect(rx, ry, textW, rh, 10);
    ctx.fill();
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.35)';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = color;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, canvas.width * 0.5, canvas.height * 0.5 + 1, 280);
    tex.needsUpdate = true;
  };

  setLabel(initialText, colorHex);
  return { sprite, setLabel };
}

function addBoxPart(
  parent: THREE.Object3D,
  w: number,
  h: number,
  d: number,
  x: number,
  bottomY: number,
  z: number,
  mat: THREE.Material,
  castShadow = true,
  receiveShadow = true,
): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, bottomY + h * 0.5, z);
  m.castShadow = castShadow;
  m.receiveShadow = receiveShadow;
  parent.add(m);
  return m;
}

function addCylPart(
  parent: THREE.Object3D,
  rTop: number,
  rBot: number,
  h: number,
  segs: number,
  x: number,
  bottomY: number,
  z: number,
  mat: THREE.Material,
  castShadow = true,
  receiveShadow = true,
): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, h, segs), mat);
  m.position.set(x, bottomY + h * 0.5, z);
  m.castShadow = castShadow;
  m.receiveShadow = receiveShadow;
  parent.add(m);
  return m;
}

function createPitchedRoof(
  w: number,
  d: number,
  peakH: number,
  axis: 'H' | 'V',
  roofMat: THREE.Material,
  trimMat: THREE.Material,
  brassMat: THREE.Material,
  baseY: number,
): THREE.Group {
  const g = new THREE.Group();
  const halfW = w * 0.5;
  const halfD = d * 0.5;
  const overhang = 0.22;

  // Built directly as an overhanging 4-slope hipped Kerala Mangalore-tile roof
  const rw = halfW + overhang;
  const rd = halfD + overhang;
  const ridgeHalf = axis === 'H' ? Math.max(0.2, rw - rd * 0.58) : Math.max(0.2, rd - rw * 0.58);

  const rx0 = axis === 'H' ? -ridgeHalf : 0;
  const rx1 = axis === 'H' ? ridgeHalf : 0;
  const rz0 = axis === 'V' ? -ridgeHalf : 0;
  const rz1 = axis === 'V' ? ridgeHalf : 0;

  const pos: number[] = [];
  const uv: number[] = [];
  const pushTri = (
    ax: number,
    ay: number,
    az: number,
    bx: number,
    by: number,
    bz: number,
    cx: number,
    cy: number,
    cz: number,
  ) => {
    pos.push(ax, ay, az, bx, by, bz, cx, cy, cz);
    uv.push(ax * 0.3, az * 0.3, bx * 0.3, bz * 0.3, cx * 0.3, cz * 0.3);
  };

  if (axis === 'H') {
    // North & South trapezoidal slopes
    pushTri(-rw, 0, -rd, rw, 0, -rd, rx1, peakH, 0);
    pushTri(-rw, 0, -rd, rx1, peakH, 0, rx0, peakH, 0);
    pushTri(rw, 0, rd, -rw, 0, rd, rx0, peakH, 0);
    pushTri(rw, 0, rd, rx0, peakH, 0, rx1, peakH, 0);
    // West & East hipped triangles
    pushTri(-rw, 0, rd, -rw, 0, -rd, rx0, peakH, 0);
    pushTri(rw, 0, -rd, rw, 0, rd, rx1, peakH, 0);
  } else {
    // West & East slopes
    pushTri(-rw, 0, rd, -rw, 0, -rd, 0, peakH, rz0);
    pushTri(-rw, 0, rd, 0, peakH, rz0, 0, peakH, rz1);
    pushTri(rw, 0, -rd, rw, 0, rd, 0, peakH, rz1);
    pushTri(rw, 0, -rd, 0, peakH, rz1, 0, peakH, rz0);
    // North & South hipped triangles
    pushTri(-rw, 0, -rd, rw, 0, -rd, 0, peakH, rz0);
    pushTri(rw, 0, rd, -rw, 0, rd, 0, peakH, rz1);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.computeVertexNormals();

  const roofMesh = new THREE.Mesh(geo, roofMat);
  roofMesh.position.y = baseY;
  roofMesh.castShadow = true;
  roofMesh.receiveShadow = true;
  g.add(roofMesh);

  // Dark teak fascia eave frame
  const fascia = new THREE.Mesh(new THREE.BoxGeometry(rw * 2, 0.11, rd * 2), trimMat);
  fascia.position.y = baseY - 0.04;
  fascia.castShadow = true;
  g.add(fascia);

  // Brass Thazhikakudam finials along the roof ridge
  const finialGeo = new THREE.ConeGeometry(0.11, 0.34, 8);
  const f1 = new THREE.Mesh(finialGeo, brassMat);
  f1.position.set(rx0, baseY + peakH + 0.16, rz0);
  f1.castShadow = true;
  g.add(f1);

  if (ridgeHalf > 0.35) {
    const f2 = new THREE.Mesh(finialGeo, brassMat);
    f2.position.set(rx1, baseY + peakH + 0.16, rz1);
    f2.castShadow = true;
    g.add(f2);
  }

  return g;
}

export function createObstacleMesh3D(
  obs: ObstacleRect,
  mapId: string,
  textures: ProceduralTextureBundle,
  animHooks: AnimatedPropHooks[],
): THREE.Group | null {
  const w = obs.w * WORLD_SCALE;
  const d = obs.h * WORLD_SCALE;
  const g = new THREE.Group();
  g.position.set((obs.x + obs.w * 0.5) * WORLD_SCALE, 0, (obs.y + obs.h * 0.5) * WORLD_SCALE);

  const stoneMat = makeMat({
    map: textures.stoneColor,
    bumpMap: textures.stoneBump,
    bumpScale: 0.06,
    roughness: 0.72,
    metalness: 0.04,
  });
  const limePlasterMat = makeMat({ color: 0xefe3ce, roughness: 0.88, metalness: 0.02 });
  const warmOchreMat = makeMat({ color: 0xd9a76a, roughness: 0.84, metalness: 0.02 });
  const teakMat = makeMat({ map: textures.woodColor, roughness: 0.45, metalness: 0.05 });
  const darkTeakMat = makeMat({ color: 0x3b2214, roughness: 0.48, metalness: 0.06 });
  const roofMat = makeMat({
    map: textures.roofColor,
    bumpMap: textures.roofBump,
    bumpScale: 0.08,
    roughness: 0.66,
    metalness: 0.04,
  });
  const copperRoofMat = makeMat({ color: 0x6b3a28, roughness: 0.44, metalness: 0.35 });
  const brassMat = makeMat({ color: 0xf5b942, roughness: 0.24, metalness: 0.86 });
  const lateriteMat = makeMat({
    map: textures.wallColor,
    roughness: 0.86,
    metalness: 0.03,
  });

  if (obs.kind === 'WATER') {
    // Sunken stone embankment + rippling translucent backwater surface
    addBoxPart(g, w + 0.16, 0.14, d + 0.16, 0, -0.08, 0, stoneMat, false, true);
    const bedMat = makeMat({ color: 0x0b2a33, roughness: 0.9, metalness: 0.0 });
    addBoxPart(g, w - 0.1, 0.06, d - 0.1, 0, -0.05, 0, bedMat, false, true);

    const waterMat = new THREE.MeshPhysicalMaterial({
      color: 0x157a82,
      emissive: 0x06252c,
      emissiveIntensity: 0.32,
      roughness: 0.12,
      metalness: 0.08,
      clearcoat: 0.85,
      clearcoatRoughness: 0.14,
      bumpMap: textures.waterBump,
      bumpScale: 0.05,
      transparent: true,
      opacity: 0.88,
    });
    const waterMesh = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.08, d - 0.08), waterMat);
    waterMesh.rotation.x = -Math.PI * 0.5;
    waterMesh.position.y = 0.04;
    waterMesh.receiveShadow = true;
    g.add(waterMesh);

    // Venice of the East (Alappuzha) realistic backwater boats, ghat mooring bollards & lotus lagoons
    if (mapId === 'backwater-kadavu') {
      const ropeMat = makeMat({ color: 0xc29a5b, roughness: 0.88, metalness: 0.02 });
      const coirCanopyMat = makeMat({ color: 0xb99153, roughness: 0.86, metalness: 0.03 });
      const crimsonSilk = makeMat({ color: 0xbe123c, roughness: 0.65, metalness: 0.05 });
      const padMat = makeMat({ color: 0x15803d, roughness: 0.65, metalness: 0.02 });
      const lotusPink = makeMat({ color: 0xf472b6, roughness: 0.5, metalness: 0.04 });
      const lotusCream = makeMat({ color: 0xfef3c7, roughness: 0.5, metalness: 0.04 });
      const lanternMat = makeMat({
        color: 0xfef08a,
        emissive: 0xf59e0b,
        emissiveIntensity: 1.9,
        roughness: 0.2,
      });

      // Canal bank timber mooring bollards & granite ghat step accents along main canal edges
      if (obs.id.startsWith('canal-') && w > 12) {
        const postCount = Math.max(2, Math.floor(w / 8));
        for (let i = 0; i < postCount; i++) {
          const px = -w * 0.36 + (i / Math.max(1, postCount - 1)) * w * 0.72;
          const pz = i % 2 === 0 ? -d * 0.48 : d * 0.48;
          addCylPart(g, 0.11, 0.13, 0.56, 8, px, 0.04, pz, darkTeakMat);
          addCylPart(g, 0.14, 0.14, 0.12, 8, px, 0.44, pz, ropeMat);
        }
      }

      if (obs.id === 'canal-mid-left') {
        // Traditional Alappuzha Chundan Vallam (Snake Boat) with high curved Aniyam stern & Muthukuda parasols
        const chundan = new THREE.Group();
        const boatLen = Math.min(w * 0.78, 13.5);
        addBoxPart(chundan, boatLen, 0.26, 0.82, 0, 0.06, 0, darkTeakMat);
        // Tapered prow & soaring curved Chundan stern (Aniyam)
        const prow = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1.5, 6), darkTeakMat);
        prow.rotation.z = Math.PI * 0.5;
        prow.position.set(-boatLen * 0.5 - 0.68, 0.22, 0);
        chundan.add(prow);

        const aniyamTail = new THREE.Mesh(new THREE.BoxGeometry(0.42, 2.1, 0.24), darkTeakMat);
        aniyamTail.rotation.z = -0.45;
        aniyamTail.position.set(boatLen * 0.5 + 0.35, 0.95, 0);
        chundan.add(aniyamTail);
        addCylPart(chundan, 0.07, 0.11, 0.4, 8, boatLen * 0.5 + 0.78, 1.85, 0, brassMat);

        // Wooden rower benches & protruding oars along both gunwales
        const seats = 11;
        for (let s = 0; s < seats; s++) {
          const sx = -boatLen * 0.38 + (s / (seats - 1)) * boatLen * 0.76;
          addBoxPart(chundan, 0.14, 0.08, 0.76, sx, 0.32, 0, teakMat);
          for (const side of [-1, 1]) {
            const oar = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 1.35, 5), teakMat);
            oar.rotation.x = side * 1.15;
            oar.position.set(sx, 0.22, side * 0.72);
            chundan.add(oar);
          }
        }
        // Two ceremonial Muthukuda silk parasols
        for (const px of [-boatLen * 0.2, boatLen * 0.22]) {
          addCylPart(chundan, 0.035, 0.04, 1.45, 6, px, 0.32, 0, brassMat);
          const umbrella = new THREE.Mesh(new THREE.ConeGeometry(0.68, 0.34, 12), crimsonSilk);
          umbrella.position.set(px, 1.78, 0);
          umbrella.castShadow = true;
          chundan.add(umbrella);
          const trimRing = new THREE.Mesh(new THREE.CylinderGeometry(0.69, 0.69, 0.06, 12), brassMat);
          trimRing.position.set(px, 1.62, 0);
          chundan.add(trimRing);
        }
        chundan.position.set(-1.5, 0.02, 0.2);
        g.add(chundan);
        animHooks.push({
          update: (t) => {
            chundan.position.y = Math.sin(t * 1.7 + 0.4) * 0.04;
            chundan.rotation.z = Math.sin(t * 1.2) * 0.025;
            chundan.rotation.x = Math.cos(t * 1.5) * 0.02;
          },
        });
      } else if (obs.id === 'canal-mid-right') {
        // Iconic Alappuzha Kettuvallam (Backwater Houseboat) with arched woven bamboo canopy & brass lantern
        const ket = new THREE.Group();
        const hullLen = Math.min(w * 0.56, 9.2);
        addBoxPart(ket, hullLen, 0.36, 1.95, 0, 0.05, 0, darkTeakMat);
        // Bow sundeck platform & bamboo railing
        addBoxPart(ket, 1.65, 0.14, 1.75, -hullLen * 0.5 + 0.9, 0.41, 0, teakMat);
        for (const rz of [-0.78, 0.78]) {
          addBoxPart(ket, 1.5, 0.08, 0.08, -hullLen * 0.5 + 0.9, 0.85, rz, ropeMat);
          addCylPart(ket, 0.04, 0.04, 0.4, 6, -hullLen * 0.5 + 0.25, 0.48, rz, ropeMat);
        }
        // Double arched coir/bamboo Kettuvallam roof cabin + teak rib arches
        for (const cx of [-0.4, 2.1]) {
          const vault = new THREE.Mesh(
            new THREE.CylinderGeometry(0.98, 0.98, 2.35, 10, 1, false, 0, Math.PI),
            coirCanopyMat,
          );
          vault.rotation.z = Math.PI * 0.5;
          vault.rotation.y = Math.PI * 0.5;
          vault.position.set(cx, 0.42, 0);
          vault.castShadow = true;
          ket.add(vault);
          for (const ribOff of [-0.95, 0, 0.95]) {
            const rib = new THREE.Mesh(new THREE.TorusGeometry(0.99, 0.045, 6, 12, Math.PI), darkTeakMat);
            rib.rotation.y = Math.PI * 0.5;
            rib.position.set(cx + ribOff, 0.42, 0);
            ket.add(rib);
          }
        }
        // Warm stern brass lantern & bamboo punting pole
        addCylPart(ket, 0.04, 0.05, 0.95, 6, hullLen * 0.5 - 0.35, 0.41, 0, brassMat);
        const glowBulb = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), lanternMat);
        glowBulb.position.set(hullLen * 0.5 - 0.35, 1.42, 0);
        ket.add(glowBulb);
        ket.position.set(0.6, 0.02, -0.15);
        g.add(ket);
        animHooks.push({
          update: (t) => {
            ket.position.y = Math.sin(t * 1.45 + 1.1) * 0.045;
            ket.rotation.x = Math.sin(t * 1.1 + 0.5) * 0.022;
          },
        });
      } else if (obs.id === 'canal-west' || obs.id === 'canal-east') {
        // Moored Alappuzha Shikara country boat
        const shikara = new THREE.Group();
        addBoxPart(shikara, 3.6, 0.24, 0.88, 0, 0.06, 0, darkTeakMat);
        const shade = new THREE.Mesh(
          new THREE.CylinderGeometry(0.48, 0.48, 1.85, 8, 1, false, 0, Math.PI),
          coirCanopyMat,
        );
        shade.rotation.z = Math.PI * 0.5;
        shade.rotation.y = Math.PI * 0.5;
        shade.position.set(0.1, 0.36, 0);
        shade.castShadow = true;
        shikara.add(shade);
        addCylPart(shikara, 0.04, 0.04, 0.72, 6, -1.35, 0.28, 0, brassMat);
        const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.1, 6, 6), lanternMat);
        lamp.position.set(-1.35, 1.04, 0);
        shikara.add(lamp);
        shikara.rotation.y = obs.id === 'canal-west' ? 0.14 : -0.18;
        g.add(shikara);
        animHooks.push({
          update: (t) => {
            shikara.position.y = Math.sin(t * 1.8 + obs.x * 0.01) * 0.035;
            shikara.rotation.z = Math.sin(t * 1.4) * 0.03;
          },
        });
      } else if (
        obs.id === 'north-kulam' ||
        obs.id === 'canal-island-north' ||
        obs.id === 'canal-island-south'
      ) {
        // Blooming Pathiramanal Water Lilies & Lotus clusters
        const clusterCount = obs.id === 'north-kulam' ? 9 : 6;
        const lotusNodes: THREE.Group[] = [];
        for (let i = 0; i < clusterCount; i++) {
          const lx = (((i * 73) % 100) / 100 - 0.5) * (w - 1.8);
          const lz = (((i * 41) % 100) / 100 - 0.5) * (d - 1.1);
          const padGroup = new THREE.Group();
          const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.04, 10), padMat);
          pad.position.y = 0.05;
          padGroup.add(pad);
          if (i % 2 === 0) {
            const bloom = new THREE.Mesh(
              new THREE.ConeGeometry(0.18, 0.22, 6),
              i % 4 === 0 ? lotusPink : lotusCream,
            );
            bloom.rotation.x = Math.PI;
            bloom.position.set(0.05, 0.18, -0.04);
            padGroup.add(bloom);
          }
          padGroup.position.set(lx, 0, lz);
          g.add(padGroup);
          lotusNodes.push(padGroup);
        }
        animHooks.push({
          update: (t) => {
            for (let i = 0; i < lotusNodes.length; i++) {
              lotusNodes[i].position.y = Math.sin(t * 2.0 + i * 0.9) * 0.02;
            }
          },
        });
      }
      return g;
    }

    // Trivandrum Botanical Lily Pond & Tiered Granite Fountain
    if (obs.id === 'botanical-pond') {
      const padMat = makeMat({ color: 0x15803d, roughness: 0.65, metalness: 0.02 });
      const lotusPink = makeMat({ color: 0xf472b6, roughness: 0.5, metalness: 0.04 });
      const lotusCream = makeMat({ color: 0xfef3c7, roughness: 0.5, metalness: 0.04 });
      // Central tiered granite fountain pedestal
      addCylPart(g, 1.35, 1.55, 0.36, 12, 0, 0, 0, stoneMat);
      addCylPart(g, 0.32, 0.44, 0.85, 10, 0, 0.36, 0, stoneMat);
      addCylPart(g, 0.88, 0.35, 0.24, 12, 0, 1.15, 0, stoneMat);
      addCylPart(g, 0.14, 0.18, 0.45, 8, 0, 1.39, 0, brassMat);

      const lotusNodes: THREE.Group[] = [];
      for (let i = 0; i < 10; i++) {
        const angle = (i * Math.PI * 2) / 10 + 0.25;
        const rx = Math.cos(angle) * (w * 0.31);
        const rz = Math.sin(angle) * (d * 0.31);
        const padGroup = new THREE.Group();
        const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.04, 10), padMat);
        pad.position.y = 0.05;
        padGroup.add(pad);
        if (i % 2 === 0) {
          const bloom = new THREE.Mesh(
            new THREE.ConeGeometry(0.2, 0.24, 6),
            i % 4 === 0 ? lotusPink : lotusCream,
          );
          bloom.rotation.x = Math.PI;
          bloom.position.set(0.06, 0.19, -0.04);
          padGroup.add(bloom);
        }
        padGroup.position.set(rx, 0, rz);
        g.add(padGroup);
        lotusNodes.push(padGroup);
      }
      animHooks.push({
        update: (t) => {
          for (let i = 0; i < lotusNodes.length; i++) {
            lotusNodes[i].position.y = Math.sin(t * 1.9 + i * 0.8) * 0.025;
          }
        },
      });
      return g;
    }

    // Default floating moored skiff on wide canals of other maps
    if (w > 12 || d > 12) {
      const skiff = new THREE.Group();
      const hullMat = makeMat({ color: 0x452412, roughness: 0.52, metalness: 0.05 });
      const hull = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.22, 0.58), hullMat);
      hull.position.y = 0.14;
      skiff.add(hull);
      const canopy = new THREE.Mesh(
        new THREE.CylinderGeometry(0.32, 0.32, 1.15, 8, 1, false, 0, Math.PI),
        makeMat({ color: 0xb89558, roughness: 0.88 }),
      );
      canopy.rotation.z = Math.PI * 0.5;
      canopy.rotation.y = Math.PI * 0.5;
      canopy.position.y = 0.26;
      skiff.add(canopy);
      skiff.position.set(0, 0, 0);
      if (d > w) skiff.rotation.y = Math.PI * 0.5;
      g.add(skiff);
      animHooks.push({
        update: (t) => {
          skiff.position.y = Math.sin(t * 1.9 + obs.x * 0.01) * 0.035;
          skiff.rotation.z = Math.sin(t * 1.3 + obs.y * 0.01) * 0.04;
        },
      });
    }

    return g;
  }

  if (obs.kind === 'WALL') {
    const wallH = 1.45;
    addBoxPart(g, w + 0.14, 0.22, d + 0.14, 0, 0, 0, stoneMat);
    addBoxPart(g, w, wallH, d, 0, 0.22, 0, lateriteMat);
    addBoxPart(g, w + 0.12, 0.14, d + 0.12, 0, 0.22 + wallH, 0, stoneMat);
    // Corner pillars along longer walls
    const pillarGeo = new THREE.BoxGeometry(0.45, wallH + 0.48, 0.45);
    const sx = w > d ? w * 0.46 : 0;
    const sz = d >= w ? d * 0.46 : 0;
    for (const sign of [-1, 1]) {
      const p = new THREE.Mesh(pillarGeo, lateriteMat);
      p.position.set(sign * sx, (wallH + 0.48) * 0.5, sign * sz);
      p.castShadow = true;
      p.receiveShadow = true;
      g.add(p);
    }
    return g;
  }

  if (obs.kind === 'HEDGE') {
    if (obs.id === 'lantern-arcade-n') {
      // Trivandrum Paper-Lantern Arcade Rack
      addBoxPart(g, w * 0.95, 0.24, d * 0.72, 0, 0, 0, stoneMat);
      addCylPart(g, 0.1, 0.12, 2.35, 8, -w * 0.42, 0.24, 0, darkTeakMat);
      addCylPart(g, 0.1, 0.12, 2.35, 8, w * 0.42, 0.24, 0, darkTeakMat);
      addBoxPart(g, w * 0.94, 0.14, 0.16, 0, 2.48, 0, darkTeakMat);
      const lanternColors = [0xf43f5e, 0xf59e0b, 0x10b981, 0xf59e0b, 0xf43f5e];
      const lanterns: THREE.Mesh[] = [];
      for (let i = 0; i < 5; i++) {
        const lx = -w * 0.34 + (i / 4) * w * 0.68;
        const c = lanternColors[i % lanternColors.length];
        const lMat = makeMat({
          color: c,
          emissive: c,
          emissiveIntensity: 1.4,
          roughness: 0.3,
        });
        addCylPart(g, 0.02, 0.02, 0.36, 6, lx, 2.12, 0, brassMat);
        const orb = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 10), lMat);
        orb.scale.set(0.95, 1.25, 0.95);
        orb.position.set(lx, 1.98, 0);
        g.add(orb);
        lanterns.push(orb);
      }
      animHooks.push({
        update: (t) => {
          lanterns.forEach((l, idx) => {
            l.position.z = Math.sin(t * 2.2 + idx * 0.9) * 0.05;
          });
        },
      });
      return g;
    }

    if (obs.id === 'kite-rack-w') {
      // Shanghumugham Paper Kite Festival Stall
      addBoxPart(g, w * 0.96, 0.22, d * 0.85, 0, 0, 0, teakMat);
      addCylPart(g, 0.08, 0.1, 1.95, 6, -w * 0.42, 0.22, 0, darkTeakMat);
      addCylPart(g, 0.08, 0.1, 1.95, 6, w * 0.42, 0.22, 0, darkTeakMat);
      addBoxPart(g, w * 0.9, 0.1, 0.12, 0, 2.08, 0, darkTeakMat);
      const kiteColors = [0xe11d48, 0xf59e0b, 0x0284c7, 0x16a34a, 0x9333ea];
      for (let i = 0; i < 5; i++) {
        const kx = -w * 0.34 + (i / 4) * w * 0.68;
        const kite = new THREE.Mesh(
          new THREE.BoxGeometry(0.62, 0.62, 0.06),
          makeMat({ color: kiteColors[i], roughness: 0.55 }),
        );
        kite.rotation.z = Math.PI * 0.25 + (i % 2 === 0 ? 0.08 : -0.08);
        kite.position.set(kx, 1.48, (i % 2 === 0 ? 1 : -1) * 0.06);
        kite.castShadow = true;
        g.add(kite);
      }
      return g;
    }

    if (obs.id === 'cycle-stand-w') {
      // Palayam Vintage Roadster Cycle Stand (stone pad + iron pipe rack + 3 parked bicycles)
      addBoxPart(g, w * 0.96, 0.14, d * 0.96, 0, 0, 0, stoneMat);
      const ironMat = makeMat({ color: 0x1e293b, roughness: 0.42, metalness: 0.78 });
      const chromeMat = makeMat({ color: 0xe2e8f0, roughness: 0.22, metalness: 0.9 });
      const saddleMat = makeMat({ color: 0x5c2d16, roughness: 0.68 });
      // Base rail
      addBoxPart(g, 0.16, 0.12, d * 0.88, -0.35, 0.14, 0, ironMat);
      for (let i = -1; i <= 1; i++) {
        const cz = i * (d * 0.28);
        const bike = new THREE.Group();
        bike.position.set(0.08, 0.14, cz);
        // Rear & front spoked wheels
        for (const wx of [-0.48, 0.48]) {
          const tire = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.045, 7, 16), ironMat);
          tire.position.set(wx, 0.34, 0);
          tire.castShadow = true;
          bike.add(tire);
          const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.08, 6), chromeMat);
          hub.rotation.x = Math.PI * 0.5;
          hub.position.set(wx, 0.34, 0);
          bike.add(hub);
        }
        // Frame & handlebars
        addBoxPart(
          bike,
          0.76,
          0.06,
          0.06,
          0,
          0.62,
          0,
          i === 0 ? makeMat({ color: 0x7f1d1d, roughness: 0.45 }) : ironMat,
        );
        addCylPart(bike, 0.035, 0.035, 0.52, 6, -0.22, 0.34, 0, ironMat);
        addCylPart(bike, 0.035, 0.035, 0.62, 6, 0.36, 0.34, 0, chromeMat);
        addBoxPart(bike, 0.08, 0.06, 0.48, 0.36, 0.94, 0, chromeMat);
        // Spring leather saddle + brass headlamp
        addBoxPart(bike, 0.22, 0.07, 0.16, -0.24, 0.86, 0, saddleMat);
        const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.065, 6, 6), brassMat);
        lamp.position.set(0.46, 0.82, 0);
        bike.add(lamp);
        g.add(bike);
      }
      return g;
    }

    const foliageDark = makeMat({ color: 0x1b4d2a, roughness: 0.88, metalness: 0.02 });
    const foliageLight = makeMat({ color: 0x2d6e39, roughness: 0.82, metalness: 0.02 });
    const flowerMat = makeMat({ color: 0xf43f5e, roughness: 0.65, metalness: 0.05 });
    const trunkMat = makeMat({ color: 0x4b3322, roughness: 0.9 });
    // Bamboo/wooden garden border rail + lush overlapping foliage clumps
    addBoxPart(g, w * 0.94, 0.35, d * 0.86, 0, 0, 0, trunkMat);
    const alongX = w >= d;
    const span = alongX ? w : d;
    const count = Math.max(3, Math.round(span / 1.05));
    for (let i = 0; i < count; i++) {
      const t = count === 1 ? 0 : i / (count - 1) - 0.5;
      const px = alongX ? t * (w - 0.7) : ((i % 2) - 0.5) * 0.18;
      const pz = alongX ? ((i % 2) - 0.5) * 0.18 : t * (d - 0.7);
      const r = 0.62 + ((i * 37) % 10) * 0.025;
      const bush = new THREE.Mesh(
        new THREE.DodecahedronGeometry(r, 1),
        i % 2 === 0 ? foliageDark : foliageLight,
      );
      bush.scale.set(1.05, 1.15, 1.05);
      bush.position.set(px, 0.68 + (i % 3) * 0.07, pz);
      bush.castShadow = true;
      bush.receiveShadow = true;
      g.add(bush);
      if (i % 2 === 0) {
        const fl = new THREE.Mesh(new THREE.SphereGeometry(0.11, 6, 6), flowerMat);
        fl.position.set(px + 0.16, 1.18, pz - 0.12);
        g.add(fl);
      }
    }
    return g;
  }

  if (obs.kind === 'ALTAR') {
    // Landmark-specific realistic Kerala towers, coastal beacons, and civic monuments
    if (obs.id === 'tangasseri-lighthouse') {
      // Iconic octagonal red-and-white striped Tangasseri Lighthouse + rotating light beam!
      const whiteBand = makeMat({ color: 0xf6efe6, roughness: 0.65, metalness: 0.04 });
      const redBand = makeMat({ color: 0xc2272d, roughness: 0.65, metalness: 0.04 });
      const domeMat = makeMat({
        color: 0xffe49a,
        emissive: 0xffb703,
        emissiveIntensity: 1.8,
        roughness: 0.15,
        metalness: 0.1,
      });
      addCylPart(g, 2.75, 2.95, 0.65, 8, 0, 0, 0, stoneMat);
      addCylPart(g, 2.15, 2.35, 0.45, 8, 0, 0.65, 0, stoneMat);
      const bandColors = [whiteBand, redBand, whiteBand, redBand, whiteBand];
      let curY = 1.1;
      for (let i = 0; i < bandColors.length; i++) {
        const rB = 1.82 - i * 0.16;
        const rT = 1.66 - i * 0.16;
        addCylPart(g, rT, rB, 1.35, 8, 0, curY, 0, bandColors[i]);
        curY += 1.35;
      }
      addCylPart(g, 1.48, 1.3, 0.25, 12, 0, curY, 0, stoneMat);
      addCylPart(g, 1.45, 1.45, 0.24, 12, 0, curY + 0.25, 0, darkTeakMat);
      const beaconY = curY + 0.49;
      addCylPart(g, 0.88, 0.92, 0.92, 10, 0, beaconY, 0, domeMat, false, false);
      const roofCone = new THREE.Mesh(new THREE.ConeGeometry(1.12, 0.85, 10), redBand);
      roofCone.position.y = beaconY + 1.32;
      roofCone.castShadow = true;
      g.add(roofCone);

      const beamGroup = new THREE.Group();
      beamGroup.position.y = beaconY + 0.46;
      const beamMat = new THREE.MeshBasicMaterial({
        color: 0xfde68a,
        transparent: true,
        opacity: 0.18,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      });
      const beamGeo = new THREE.ConeGeometry(2.6, 15.5, 14, 1, true);
      beamGeo.translate(0, -7.75, 0);
      beamGeo.rotateX(Math.PI * 0.5);
      const beam1 = new THREE.Mesh(beamGeo, beamMat);
      const beam2 = new THREE.Mesh(beamGeo, beamMat);
      beam2.rotation.y = Math.PI;
      beamGroup.add(beam1, beam2);
      g.add(beamGroup);

      animHooks.push({
        update: (t) => {
          beamGroup.rotation.y = t * 0.9;
        },
      });
      return g;
    }

    if (obs.id === 'chinnakada-clock' || obs.id === 'university-tower') {
      // 4-sided Colonial / Travancore Heritage Clock Tower
      addBoxPart(g, Math.min(w * 0.95, 3.6), 0.55, Math.min(d * 0.95, 3.6), 0, 0, 0, stoneMat);
      addBoxPart(g, 2.55, 2.35, 2.55, 0, 0.55, 0, lateriteMat);
      addBoxPart(g, 2.15, 2.55, 2.15, 0, 2.9, 0, limePlasterMat);
      addBoxPart(g, 2.4, 0.24, 2.4, 0, 5.45, 0, stoneMat);
      const dialMat = makeMat({
        color: 0xfff8e7,
        emissive: 0xf59e0b,
        emissiveIntensity: 0.55,
        roughness: 0.3,
      });
      const dialGeo = new THREE.CylinderGeometry(0.56, 0.56, 0.14, 16);
      const dirs: [number, number, number][] = [
        [0, 1.11, 0],
        [0, -1.11, 0],
        [1.11, 0, Math.PI * 0.5],
        [-1.11, 0, Math.PI * 0.5],
      ];
      for (const [dx, dz, rot] of dirs) {
        const dial = new THREE.Mesh(dialGeo, dialMat);
        dial.rotation.x = Math.PI * 0.5;
        dial.rotation.z = rot;
        dial.position.set(dx, 4.45, dz);
        g.add(dial);
      }
      const cap = new THREE.Mesh(new THREE.ConeGeometry(2.0, 1.65, 4), roofMat);
      cap.rotation.y = Math.PI * 0.25;
      cap.position.y = 6.5;
      cap.castShadow = true;
      g.add(cap);
      addCylPart(g, 0.04, 0.12, 0.85, 8, 0, 7.25, 0, brassMat);
      return g;
    }

    if (obs.id === 'heritage-banyan') {
      // Botanical Museum Heritage Banyan Tree on tiered octagonal stone seating plaza
      const rad = Math.min(w, d) * 0.48;
      addCylPart(g, rad, rad * 1.06, 0.4, 8, 0, 0, 0, stoneMat);
      addCylPart(g, rad * 0.82, rad * 0.88, 0.3, 8, 0, 0.4, 0, stoneMat);
      const barkMat = makeMat({ color: 0x563925, roughness: 0.9, metalness: 0.02 });
      const leafDark = makeMat({ color: 0x1c572c, roughness: 0.8, metalness: 0.02 });
      const leafBright = makeMat({ color: 0x2f7d3a, roughness: 0.76, metalness: 0.02 });
      addCylPart(g, 0.55, 0.88, 2.7, 10, 0, 0.7, 0, barkMat);
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2 + 0.4;
        addCylPart(
          g,
          0.11,
          0.16,
          2.1,
          6,
          Math.cos(a) * rad * 0.45,
          0.7,
          Math.sin(a) * rad * 0.45,
          barkMat,
        );
      }
      const canopyOffsets: [number, number, number, number][] = [
        [0, 3.85, 0, rad * 0.95],
        [-rad * 0.48, 3.4, rad * 0.35, rad * 0.64],
        [rad * 0.52, 3.5, -rad * 0.3, rad * 0.62],
        [0, 4.4, rad * 0.38, rad * 0.58],
      ];
      canopyOffsets.forEach(([cx, cy, cz, cr], idx) => {
        const lobe = new THREE.Mesh(
          new THREE.DodecahedronGeometry(cr, 1),
          idx % 2 === 0 ? leafDark : leafBright,
        );
        lobe.scale.set(1.15, 0.78, 1.15);
        lobe.position.set(cx, cy, cz);
        lobe.castShadow = true;
        lobe.receiveShadow = true;
        g.add(lobe);
      });
      return g;
    }

    if (obs.id === 'kanakakunnu-bandstand') {
      // Kanakakunnu Octagonal Heritage Bandstand Pavilion
      const rad = Math.min(w, d) * 0.48;
      addCylPart(g, rad, rad * 1.08, 0.38, 8, 0, 0, 0, stoneMat);
      addCylPart(g, rad * 0.88, rad * 0.92, 0.25, 8, 0, 0.38, 0, lateriteMat);
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI * 2) / 8;
        addCylPart(
          g,
          0.09,
          0.11,
          2.05,
          8,
          Math.cos(a) * rad * 0.76,
          0.63,
          Math.sin(a) * rad * 0.76,
          limePlasterMat,
        );
      }
      const bandRoof = new THREE.Mesh(new THREE.ConeGeometry(rad * 1.05, 1.45, 8), copperRoofMat);
      bandRoof.position.y = 3.35;
      bandRoof.castShadow = true;
      g.add(bandRoof);
      addCylPart(g, 0.04, 0.14, 0.55, 8, 0, 4.05, 0, brassMat);
      return g;
    }

    if (obs.id === 'trivandrum-cannon-plinth') {
      // East Fort Historic Brass Cannon on Granite & Laterite Bastion Plinth
      addBoxPart(g, w * 0.92, 0.48, d * 0.92, 0, 0, 0, lateriteMat);
      addBoxPart(g, w * 0.84, 0.18, d * 0.84, 0, 0.48, 0, stoneMat);
      // Dark-teak gun carriage + spoked wooden wheels
      addBoxPart(g, 0.82, 0.36, 1.45, 0, 0.66, 0, darkTeakMat);
      for (const wx of [-0.52, 0.52]) {
        const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.12, 12), darkTeakMat);
        wheel.rotation.z = Math.PI * 0.5;
        wheel.position.set(wx, 0.92, 0.18);
        wheel.castShadow = true;
        g.add(wheel);
        const rim = new THREE.Mesh(new THREE.TorusGeometry(0.41, 0.04, 6, 16), brassMat);
        rim.rotation.y = Math.PI * 0.5;
        rim.position.set(wx, 0.92, 0.18);
        g.add(rim);
      }
      // Angled Bronze Cannon Barrel
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.25, 1.85, 12), brassMat);
      barrel.rotation.x = Math.PI * 0.42;
      barrel.position.set(0, 1.24, 0.35);
      barrel.castShadow = true;
      g.add(barrel);
      return g;
    }

    if (obs.id === 'solar-sundial-sw') {
      // Observatory Heritage Brass Sundial on stepped circular granite pedestal
      const rad = Math.min(w, d) * 0.46;
      addCylPart(g, rad, rad * 1.08, 0.32, 12, 0, 0, 0, stoneMat);
      addCylPart(g, rad * 0.55, rad * 0.65, 1.05, 10, 0, 0.32, 0, stoneMat);
      addCylPart(g, rad * 0.72, rad * 0.72, 0.12, 16, 0, 1.37, 0, brassMat);
      const gnomon = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.75, 0.52), brassMat);
      gnomon.rotation.x = -0.45;
      gnomon.position.set(0, 1.72, 0);
      gnomon.castShadow = true;
      g.add(gnomon);
      return g;
    }

    if (
      obs.id === 'streetlamp-w' ||
      obs.id === 'streetlamp-e' ||
      obs.id === 'streetlamp-post-ne'
    ) {
      // Ornate Travancore Cast-Iron Double-Lantern Heritage Streetlamp Post
      const ironMat = makeMat({ color: 0x26292e, roughness: 0.45, metalness: 0.72 });
      const globeMat = makeMat({
        color: 0xfef08a,
        emissive: 0xf59e0b,
        emissiveIntensity: 2.0,
        roughness: 0.2,
      });
      addCylPart(g, 0.58, 0.68, 0.32, 8, 0, 0, 0, stoneMat);
      addCylPart(g, 0.12, 0.24, 2.55, 8, 0, 0.32, 0, ironMat);
      addBoxPart(g, 1.15, 0.1, 0.12, 0, 2.68, 0, ironMat);
      for (const lx of [-0.48, 0.48]) {
        const globe = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 10), globeMat);
        globe.position.set(lx, 2.9, 0);
        g.add(globe);
        addCylPart(g, 0.04, 0.22, 0.14, 8, lx, 3.08, 0, brassMat);
      }
      return g;
    }

    if (
      obs.id === 'palace-pillar' ||
      obs.id === 'south-shrine-altar' ||
      obs.id === 'north-shrine-altar'
    ) {
      // Multi-tiered Brass Oil Lamp Pillar (Thangamudi & Alappuzha)
      addBoxPart(g, w * 0.82, 0.35, d * 0.82, 0, 0, 0, stoneMat);
      addCylPart(g, 0.14, 0.28, 2.4, 10, 0, 0.35, 0, brassMat);
      const flameMat = makeMat({
        color: 0xfef08a,
        emissive: 0xf97316,
        emissiveIntensity: 2.2,
        roughness: 0.18,
      });
      for (let tier = 0; tier < 4; tier++) {
        const ty = 0.9 + tier * 0.46;
        const r = 0.66 - tier * 0.11;
        addCylPart(g, r, r * 0.55, 0.1, 12, 0, ty, 0, brassMat);
        const flame = new THREE.Mesh(new THREE.SphereGeometry(0.11, 6, 6), flameMat);
        flame.position.set(0, ty + 0.16, r * 0.72);
        g.add(flame);
      }
      const topFlame = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 8), flameMat);
      topFlame.position.set(0, 2.86, 0);
      g.add(topFlame);
      return g;
    }

    if (obs.id === 'anchal-postbox-w' || obs.id === 'anchal-postbox-e') {
      // Iconic Travancore Royal Anchal Red Hexagonal Pillar Post Box + Brass Conch Emblem
      const postRed = makeMat({ color: 0xb91c1c, roughness: 0.45, metalness: 0.12 });
      const blackTrim = makeMat({ color: 0x18181b, roughness: 0.5, metalness: 0.4 });
      addCylPart(g, 0.62, 0.72, 0.24, 6, 0, 0, 0, stoneMat);
      addCylPart(g, 0.42, 0.44, 1.35, 6, 0, 0.24, 0, postRed);
      addCylPart(g, 0.48, 0.48, 0.12, 6, 0, 1.56, 0, blackTrim);
      const domeCap = new THREE.Mesh(new THREE.SphereGeometry(0.45, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.5), postRed);
      domeCap.position.set(0, 1.66, 0);
      domeCap.castShadow = true;
      g.add(domeCap);
      addCylPart(g, 0.06, 0.11, 0.22, 8, 0, 2.08, 0, brassMat);
      // Mail slot plate + brass emblem on front
      addBoxPart(g, 0.36, 0.1, 0.08, 0, 1.32, 0.42, brassMat);
      addBoxPart(g, 0.28, 0.36, 0.06, 0, 0.85, 0.42, blackTrim);
      return g;
    }

    // Default carved Kerala Stone Pavilion Monument
    addBoxPart(g, w, 0.4, d, 0, 0, 0, stoneMat);
    const px = w * 0.34;
    const pz = d * 0.34;
    for (const sx of [-px, px]) {
      for (const sz of [-pz, pz]) {
        addBoxPart(g, 0.24, 1.4, 0.24, sx, 0.4, sz, stoneMat);
      }
    }
    const roof = createPitchedRoof(w * 0.96, d * 0.96, 0.85, 'H', copperRoofMat, darkTeakMat, brassMat, 1.8);
    g.add(roof);
    return g;
  }

  // Dedicated Old Trivandrum Architectural Landmarks
  if (obs.id === 'ksrtc-bus-shelter') {
    // Classic Old KSRTC Red & Cream Town Bus Shelter + Wooden Waiting Bench + Route Board
    const ksrtcRed = makeMat({ color: 0xb91c1c, roughness: 0.56, metalness: 0.08 });
    const creamMat = makeMat({ color: 0xfef3c7, roughness: 0.72, metalness: 0.03 });
    const ironMat = makeMat({ color: 0x334155, roughness: 0.5, metalness: 0.65 });
    addBoxPart(g, w + 0.3, 0.24, d + 0.28, 0, 0, 0, stoneMat);
    // Back half wall (cream lower, crimson upper stripe)
    addBoxPart(g, w * 0.9, 1.15, 0.24, 0, 0.24, -d * 0.36, creamMat);
    addBoxPart(g, w * 0.92, 0.42, 0.28, 0, 1.38, -d * 0.36, ksrtcRed);
    // Front slender cast-iron columns
    for (const px of [-w * 0.42, 0, w * 0.42]) {
      addCylPart(g, 0.08, 0.1, 1.95, 8, px, 0.24, d * 0.38, ironMat);
      addCylPart(g, 0.08, 0.1, 1.95, 8, px, 0.24, -d * 0.36, ironMat);
    }
    // Slatted wooden waiting bench inside
    addBoxPart(g, w * 0.7, 0.12, 0.65, 0, 0.62, -d * 0.08, teakMat);
    addBoxPart(g, 0.14, 0.38, 0.55, -w * 0.28, 0.24, -d * 0.08, ironMat);
    addBoxPart(g, 0.14, 0.38, 0.55, w * 0.28, 0.24, -d * 0.08, ironMat);
    // Pitched red-brick / corrugated canopy + illuminated KSRTC Route Board
    g.add(createPitchedRoof(w * 1.04, d * 1.04, 0.85, 'H', ksrtcRed, darkTeakMat, brassMat, 2.18));
    addBoxPart(g, w * 0.56, 0.38, 0.14, 0, 2.28, d * 0.46, creamMat);
    addBoxPart(g, w * 0.52, 0.12, 0.16, 0, 2.38, d * 0.46, ksrtcRed);
    return g;
  }

  if (obs.id === 'chaya-kada-stall') {
    // Chalai Heritage Chaya Kada Tea Stall + Gleaming Brass Samovar + Glass Counter + Banana Bunch
    const greenPaint = makeMat({ color: 0x15803d, roughness: 0.74, metalness: 0.04 });
    const charcoalGlow = makeMat({
      color: 0xf97316,
      emissive: 0xea580c,
      emissiveIntensity: 1.8,
      roughness: 0.3,
    });
    const glassMat = makeMat({ color: 0xe0f2fe, roughness: 0.15, transparent: true, opacity: 0.72 });
    const plantainMat = makeMat({ color: 0x65a30d, roughness: 0.58 });
    addBoxPart(g, w + 0.24, 0.22, d + 0.24, 0, 0, 0, stoneMat);
    // Timber back room & side walls
    addBoxPart(g, w * 0.88, 1.75, d * 0.42, 0, 0.22, -d * 0.22, greenPaint);
    // Front serving counter + dark wood bench
    addBoxPart(g, w * 0.9, 0.92, 0.62, 0, 0.22, d * 0.2, teakMat);
    // Brass Samovar boiler + ember base
    addCylPart(g, 0.26, 0.32, 0.18, 10, -w * 0.22, 1.14, d * 0.22, charcoalGlow, false, false);
    addCylPart(g, 0.32, 0.28, 0.78, 12, -w * 0.22, 1.32, d * 0.22, brassMat);
    addCylPart(g, 0.14, 0.28, 0.22, 10, -w * 0.22, 2.1, d * 0.22, brassMat);
    // Glass jar & tea tumblers on counter
    for (let gi = 0; gi < 3; gi++) {
      addCylPart(g, 0.08, 0.06, 0.18, 8, 0.25 + gi * 0.28, 1.14, d * 0.24, glassMat);
    }
    // Hanging plantain bunch under eave
    const bunch = new THREE.Mesh(new THREE.DodecahedronGeometry(0.28, 0), plantainMat);
    bunch.scale.set(0.85, 1.55, 0.85);
    bunch.position.set(w * 0.32, 1.58, d * 0.34);
    g.add(bunch);
    // Pitched tile roof
    g.add(createPitchedRoof(w * 1.06, d * 1.06, 1.02, 'H', roofMat, darkTeakMat, brassMat, 1.98));
    return g;
  }

  // HOUSE buildings tailored by style!
  const style = obs.style ?? 'NALUKETTU';
  const axis: 'H' | 'V' = obs.roofAxis ?? (w >= d ? 'H' : 'V');
  const isIndoSaracenic = style === 'INDO_SARACENIC';
  const isPalaceWing = style === 'PALACE_WING';
  const wallH = isIndoSaracenic
    ? 2.55
    : isPalaceWing
      ? 2.35
      : style === 'NALUKETTU'
        ? 2.1
        : 1.85;
  const plinthH = isIndoSaracenic || isPalaceWing ? 0.44 : 0.28;

  // 1. Raised granite veranda plinth
  addBoxPart(g, w + 0.32, plinthH, d + 0.32, 0, 0, 0, stoneMat);

  // 2. Main structural walls
  const brickRedMat = makeMat({ color: 0xa23b2c, roughness: 0.78, metalness: 0.04 });
  const wallMat =
    style === 'SPICE_SHED'
      ? teakMat
      : style === 'THEKKINI'
        ? warmOchreMat
        : isIndoSaracenic
          ? brickRedMat
          : limePlasterMat;

  const coreW = Math.max(0.6, w - 0.35);
  const coreD = Math.max(0.6, d - 0.35);
  addBoxPart(g, coreW, wallH, coreD, 0, plinthH, 0, wallMat);

  // 3. Lower laterite/cream architectural dado band & veranda columns along exterior
  addBoxPart(
    g,
    coreW + 0.08,
    isIndoSaracenic ? 0.62 : 0.52,
    coreD + 0.08,
    0,
    plinthH,
    0,
    isIndoSaracenic ? limePlasterMat : lateriteMat,
  );
  const colMat = isIndoSaracenic || isPalaceWing ? limePlasterMat : teakMat;
  const pillarCountX = Math.max(2, Math.min(6, Math.round(w / 2.2)));
  const pillarCountZ = Math.max(2, Math.min(6, Math.round(d / 2.2)));
  for (let i = 0; i < pillarCountX; i++) {
    const px = -w * 0.45 + (i / Math.max(1, pillarCountX - 1)) * w * 0.9;
    addCylPart(g, 0.09, 0.11, wallH, 6, px, plinthH, d * 0.46, colMat);
    addCylPart(g, 0.09, 0.11, wallH, 6, px, plinthH, -d * 0.46, colMat);
  }
  for (let i = 1; i < pillarCountZ - 1; i++) {
    const pz = -d * 0.45 + (i / Math.max(1, pillarCountZ - 1)) * d * 0.9;
    addCylPart(g, 0.09, 0.11, wallH, 6, w * 0.46, plinthH, pz, colMat);
    addCylPart(g, 0.09, 0.11, wallH, 6, -w * 0.46, plinthH, pz, colMat);
  }

  // Recessed warm lantern glow windows on longer facades
  const windowGlow = makeMat({
    color: 0xffd27d,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.72,
    roughness: 0.25,
  });
  const winCount = Math.max(1, Math.min(4, Math.floor(Math.max(w, d) / 2.6)));
  for (let i = 0; i < winCount; i++) {
    const offset = (i - (winCount - 1) * 0.5) * 1.9;
    if (w >= d) {
      addBoxPart(g, 0.56, 0.72, coreD + 0.12, offset, plinthH + 0.85, 0, windowGlow, false, false);
    } else {
      addBoxPart(g, coreW + 0.12, 0.72, 0.56, 0, plinthH + 0.85, offset, windowGlow, false, false);
    }
  }

  // 4. Architectural roofs tailored to building style
  const topY = plinthH + wallH;
  if (isIndoSaracenic) {
    // Napier Museum multi-tiered Indo-Saracenic roof + 4 corner ornamental turrets!
    g.add(createPitchedRoof(w, d, 1.25, axis, roofMat, darkTeakMat, brassMat, topY));
    g.add(
      createPitchedRoof(w * 0.62, d * 0.58, 1.35, axis, copperRoofMat, darkTeakMat, brassMat, topY + 0.95),
    );
    const tx = w * 0.42;
    const tz = d * 0.42;
    for (const cx of [-tx, tx]) {
      for (const cz of [-tz, tz]) {
        addBoxPart(g, 0.72, 0.82, 0.72, cx, topY, cz, brickRedMat);
        const spire = new THREE.Mesh(new THREE.ConeGeometry(0.6, 1.05, 4), copperRoofMat);
        spire.rotation.y = Math.PI * 0.25;
        spire.position.set(cx, topY + 1.34, cz);
        spire.castShadow = true;
        g.add(spire);
        addCylPart(g, 0.03, 0.06, 0.28, 6, cx, topY + 1.85, cz, brassMat);
      }
    }
  } else if (isPalaceWing) {
    // Kowdiar & Kanakakunnu Palace slate-terracotta tiered hipped roof + upper belvedere crown
    g.add(createPitchedRoof(w, d, 1.15, axis, roofMat, darkTeakMat, brassMat, topY));
    g.add(
      createPitchedRoof(w * 0.55, d * 0.55, 0.92, axis, copperRoofMat, limePlasterMat, brassMat, topY + 0.88),
    );
  } else if (style === 'PADIPPURA') {
    g.add(createPitchedRoof(w, d, 1.25, axis, roofMat, darkTeakMat, brassMat, topY));
    addBoxPart(g, Math.min(1.5, w * 0.35), wallH * 0.82, coreD + 0.18, 0, plinthH, 0, darkTeakMat);
  } else {
    const peakH = Math.min(2.15, Math.min(w, d) * 0.32 + 0.65);
    g.add(createPitchedRoof(w, d, peakH, axis, roofMat, darkTeakMat, brassMat, topY));
  }

  return g;
}

export function createBridgeMesh3D(
  bridge: { x: number; y: number; w: number; h: number },
  textures: ProceduralTextureBundle,
): THREE.Group {
  const w = bridge.w * WORLD_SCALE;
  const d = bridge.h * WORLD_SCALE;
  const g = new THREE.Group();
  g.position.set(
    (bridge.x + bridge.w * 0.5) * WORLD_SCALE,
    0,
    (bridge.y + bridge.h * 0.5) * WORLD_SCALE,
  );

  const woodMat = makeMat({ map: textures.woodColor, roughness: 0.52, metalness: 0.05 });
  const darkWood = makeMat({ color: 0x3b2212, roughness: 0.45, metalness: 0.06 });
  const ropeMat = makeMat({ color: 0xc29a5b, roughness: 0.88, metalness: 0.02 });
  const stoneMat = makeMat({ map: textures.stoneColor, roughness: 0.78 });

  // Stone bridge abutments at ends
  const spanX = w >= d;
  if (spanX) {
    addBoxPart(g, 0.55, 0.32, d + 0.25, -w * 0.46, 0, 0, stoneMat);
    addBoxPart(g, 0.55, 0.32, d + 0.25, w * 0.46, 0, 0, stoneMat);
  } else {
    addBoxPart(g, w + 0.25, 0.32, 0.55, 0, 0, -d * 0.46, stoneMat);
    addBoxPart(g, w + 0.25, 0.32, 0.55, 0, 0, d * 0.46, stoneMat);
  }

  // Gently arched plank deck segments
  const segs = 7;
  for (let i = 0; i < segs; i++) {
    const t = i / (segs - 1) - 0.5;
    const archY = Math.cos(t * Math.PI) * 0.32 + 0.14;
    if (spanX) {
      addBoxPart(g, (w / segs) * 1.03, 0.14, d * 0.94, t * w * 0.88, archY, 0, woodMat);
    } else {
      addBoxPart(g, w * 0.94, 0.14, (d / segs) * 1.03, 0, archY, t * d * 0.88, woodMat);
    }
  }

  // Side timber posts & handrails
  const postCount = 4;
  for (let i = 0; i < postCount; i++) {
    const t = i / (postCount - 1) - 0.5;
    const archY = Math.cos(t * Math.PI) * 0.32 + 0.22;
    if (spanX) {
      addBoxPart(g, 0.16, 0.75, 0.16, t * w * 0.86, archY, -d * 0.44, darkWood);
      addBoxPart(g, 0.16, 0.75, 0.16, t * w * 0.86, archY, d * 0.44, darkWood);
    } else {
      addBoxPart(g, 0.16, 0.75, 0.16, -w * 0.44, archY, t * d * 0.86, darkWood);
      addBoxPart(g, 0.16, 0.75, 0.16, w * 0.44, archY, t * d * 0.86, darkWood);
    }
  }
  if (spanX) {
    addBoxPart(g, w * 0.9, 0.08, 0.1, 0, 1.02, -d * 0.44, ropeMat);
    addBoxPart(g, w * 0.9, 0.08, 0.1, 0, 1.02, d * 0.44, ropeMat);
  } else {
    addBoxPart(g, 0.1, 0.08, d * 0.9, -w * 0.44, 1.02, 0, ropeMat);
    addBoxPart(g, 0.1, 0.08, d * 0.9, w * 0.44, 1.02, 0, ropeMat);
  }

  return g;
}

export interface HidingSpotVisual3D {
  group: THREE.Group;
  ring: THREE.Mesh;
  lidPivot?: THREE.Group;
  stealthAura: THREE.Mesh;
}

export function createHidingSpotMesh3D(
  spot: HidingSpot,
  textures: ProceduralTextureBundle,
): HidingSpotVisual3D {
  const g = new THREE.Group();
  g.position.set(spot.x * WORLD_SCALE, 0, spot.y * WORLD_SCALE);
  const r = spot.radius * WORLD_SCALE;

  const woodMat = makeMat({ map: textures.woodColor, roughness: 0.48, metalness: 0.05 });
  const darkTeakMat = makeMat({ color: 0x3b2314, roughness: 0.42, metalness: 0.08 });
  const thatchMat = makeMat({ color: 0xcca14d, roughness: 0.9, metalness: 0.01 });
  const clayMat = makeMat({ color: 0xa44a2a, roughness: 0.44, metalness: 0.06 });
  const stoneMat = makeMat({ map: textures.stoneColor, roughness: 0.74 });
  const brassMat = makeMat({ color: 0xeab308, roughness: 0.25, metalness: 0.82 });
  const leafMat = makeMat({ color: 0x267339, roughness: 0.72, metalness: 0.03 });
  let lidPivot: THREE.Group | undefined;

  switch (spot.kind) {
    case 'BOAT_CANOPY': {
      addBoxPart(g, r * 2.1, 0.34, r * 0.95, 0, 0, 0, woodMat);
      addBoxPart(g, r * 0.45, 0.28, r * 0.45, r * 0.95, 0.18, 0, woodMat);
      const canopy = new THREE.Mesh(
        new THREE.CylinderGeometry(r * 0.56, r * 0.56, r * 1.35, 10, 1, false, 0, Math.PI),
        thatchMat,
      );
      canopy.rotation.z = Math.PI * 0.5;
      canopy.rotation.y = Math.PI * 0.5;
      canopy.position.y = 0.34;
      canopy.castShadow = true;
      g.add(canopy);
      break;
    }
    case 'WELL_SHED': {
      addCylPart(g, r * 0.78, r * 0.84, 0.62, 12, 0, 0, 0, stoneMat);
      addCylPart(g, 0.06, 0.08, 1.3, 6, -r * 0.65, 0.6, 0, woodMat);
      addCylPart(g, 0.06, 0.08, 1.3, 6, r * 0.65, 0.6, 0, woodMat);
      const roof = createPitchedRoof(
        r * 1.85,
        r * 1.55,
        0.58,
        'H',
        makeMat({ map: textures.roofColor, roughness: 0.64 }),
        woodMat,
        brassMat,
        1.85,
      );
      g.add(roof);
      break;
    }
    case 'BHARANI': {
      addBoxPart(g, r * 1.65, 0.14, r * 1.25, 0, 0, 0, woodMat);
      const offsets: [number, number, number][] = [
        [-0.36, 0.14, -0.2],
        [0.32, 0.14, -0.18],
        [0, 0.14, 0.28],
      ];
      for (const [ox, oy, oz] of offsets) {
        addCylPart(g, 0.24, 0.34, 0.68, 10, ox, oy, oz, clayMat);
        addCylPart(g, 0.22, 0.22, 0.08, 10, ox, oy + 0.68, oz, brassMat);
      }
      break;
    }
    case 'PADDY_CART': {
      addBoxPart(g, r * 1.65, 0.22, r * 1.1, 0, 0.35, 0, woodMat);
      for (const wz of [-r * 0.62, r * 0.62]) {
        const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.12, 12), woodMat);
        wheel.rotation.x = Math.PI * 0.5;
        wheel.position.set(0, 0.4, wz);
        wheel.castShadow = true;
        g.add(wheel);
      }
      addBoxPart(g, r * 1.25, 0.48, r * 0.85, 0, 0.57, 0, thatchMat);
      break;
    }
    case 'BANANA_GROVE': {
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2 + 0.3;
        const px = Math.cos(a) * r * 0.36;
        const pz = Math.sin(a) * r * 0.36;
        addCylPart(g, 0.12, 0.16, 1.35, 6, px, 0, pz, makeMat({ color: 0x3b6e30, roughness: 0.82 }));
        const blade = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.06, 0.38), leafMat);
        blade.position.set(px + Math.cos(a) * 0.45, 1.32, pz + Math.sin(a) * 0.45);
        blade.rotation.y = -a;
        blade.rotation.z = -0.22;
        blade.castShadow = true;
        g.add(blade);
      }
      break;
    }
    case 'CHEST': {
      // Ornate Travancore storage chest with brass corner bands and hinged interactive lid
      const chestW = r * 1.48;
      const chestD = r * 1.06;
      addBoxPart(g, chestW, 0.56, chestD, 0, 0, 0, woodMat);
      addBoxPart(g, chestW * 0.88, 0.06, chestD * 0.82, 0, 0.52, 0, makeMat({ color: 0x160d07, roughness: 0.95 }));
      // Corner brass straps
      addBoxPart(g, 0.12, 0.58, chestD + 0.05, -chestW * 0.42, 0, 0, brassMat);
      addBoxPart(g, 0.12, 0.58, chestD + 0.05, chestW * 0.42, 0, 0, brassMat);
      addBoxPart(g, 0.2, 0.22, 0.08, 0, 0.36, chestD * 0.52, brassMat);

      // Hinged lid rotating around the back edge (-chestD * 0.5)
      lidPivot = new THREE.Group();
      lidPivot.position.set(0, 0.56, -chestD * 0.5);
      addBoxPart(lidPivot, chestW + 0.06, 0.18, chestD + 0.04, 0, 0, chestD * 0.5, darkTeakMat);
      addBoxPart(lidPivot, 0.12, 0.2, chestD + 0.06, -chestW * 0.42, 0, chestD * 0.5, brassMat);
      addBoxPart(lidPivot, 0.12, 0.2, chestD + 0.06, chestW * 0.42, 0, chestD * 0.5, brassMat);
      addBoxPart(lidPivot, 0.22, 0.12, 0.08, 0, -0.02, chestD + 0.03, brassMat);
      g.add(lidPivot);
      break;
    }
    case 'NALUKETTU_PILLAR': {
      // Authentic Kerala Nalukettu carved teakwood veranda pillar on granite adi-thara base
      addCylPart(g, r * 0.62, r * 0.72, 0.24, 8, 0, 0, 0, stoneMat);
      addBoxPart(g, r * 0.92, 0.2, r * 0.92, 0, 0.24, 0, stoneMat);
      // Lower square pedestal + turned teak shaft
      addBoxPart(g, r * 0.56, 0.42, r * 0.56, 0, 0.44, 0, darkTeakMat);
      addCylPart(g, r * 0.26, r * 0.32, 1.38, 10, 0, 0.86, 0, woodMat);
      // Two ornamental brass collar bands around shaft
      addCylPart(g, r * 0.31, r * 0.31, 0.07, 12, 0, 1.18, 0, brassMat);
      addCylPart(g, r * 0.29, r * 0.29, 0.07, 12, 0, 1.88, 0, brassMat);
      // Carved lotus pothika corbel capital + terracotta beam header
      addBoxPart(g, r * 1.18, 0.22, r * 0.58, 0, 2.24, 0, darkTeakMat);
      addBoxPart(g, r * 0.58, 0.22, r * 1.18, 0, 2.24, 0, darkTeakMat);
      const capRoof = createPitchedRoof(
        r * 1.48,
        r * 1.48,
        0.44,
        'H',
        makeMat({ map: textures.roofColor, roughness: 0.62 }),
        darkTeakMat,
        brassMat,
        2.46,
      );
      g.add(capRoof);
      break;
    }
    case 'COCONUT_PILE': {
      const huskMat = makeMat({ color: 0x624423, roughness: 0.88 });
      const greenCoco = makeMat({ color: 0x2e7d32, roughness: 0.58 });
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI * 2) / 6;
        const c = new THREE.Mesh(new THREE.SphereGeometry(0.32, 8, 8), i % 2 === 0 ? huskMat : greenCoco);
        c.position.set(Math.cos(a) * 0.45, 0.28, Math.sin(a) * 0.45);
        c.castShadow = true;
        g.add(c);
      }
      const topC = new THREE.Mesh(new THREE.SphereGeometry(0.35, 8, 8), greenCoco);
      topC.position.set(0, 0.68, 0);
      topC.castShadow = true;
      g.add(topC);
      break;
    }
    case 'VERANDA_ALCOVE': {
      addBoxPart(g, r * 1.65, 0.24, r * 1.25, 0, 0, 0, stoneMat);
      addCylPart(g, 0.1, 0.12, 1.35, 6, -r * 0.65, 0.24, -r * 0.42, woodMat);
      addCylPart(g, 0.1, 0.12, 1.35, 6, r * 0.65, 0.24, -r * 0.42, woodMat);
      g.add(createPitchedRoof(r * 1.85, r * 1.45, 0.55, 'H', clayMat, woodMat, brassMat, 1.58));
      break;
    }
    default: {
      // HAYSTACK
      addCylPart(g, r * 0.62, r * 0.95, 0.9, 10, 0, 0, 0, thatchMat);
      const top = new THREE.Mesh(new THREE.ConeGeometry(r * 0.72, 0.65, 10), thatchMat);
      top.position.y = 1.2;
      top.castShadow = true;
      g.add(top);
      break;
    }
  }

  // Soft interior stealth aura disc shown when player actively hides here
  const stealthAura = new THREE.Mesh(
    new THREE.CircleGeometry(r + 0.08, 28),
    new THREE.MeshBasicMaterial({
      color: 0x10b981,
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
    }),
  );
  stealthAura.rotation.x = -Math.PI * 0.5;
  stealthAura.position.y = 0.04;
  stealthAura.visible = false;
  g.add(stealthAura);

  // Subtle ground ring marker that pulses when nearby / hiding
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(r + 0.12, r + 0.28, 28),
    new THREE.MeshBasicMaterial({
      color: 0x34d399,
      transparent: true,
      opacity: 0.22,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  ring.rotation.x = -Math.PI * 0.5;
  ring.position.y = 0.05;
  g.add(ring);

  return { group: g, ring, lidPivot, stealthAura };
}

export function createLampHazardMesh3D(
  hz: HazardZone,
  textures: ProceduralTextureBundle,
): LampVisual3D {
  const g = new THREE.Group();
  g.position.set(hz.x * WORLD_SCALE, 0, hz.y * WORLD_SCALE);
  const r = hz.radius * WORLD_SCALE;

  // Traditional Kerala Kalvilakku stone & brass lamp pedestal with switchable flame / shadow zone
  const stoneMat = makeMat({ map: textures.stoneColor, roughness: 0.72 });
  const brassMat = makeMat({ color: 0xf59e0b, roughness: 0.22, metalness: 0.88 });
  const flameMat = makeMat({
    color: 0xfef08a,
    emissive: 0xf59e0b,
    emissiveIntensity: 2.3,
    roughness: 0.16,
  });

  addCylPart(g, 0.34, 0.42, 0.25, 8, 0, 0, 0, stoneMat);
  addCylPart(g, 0.12, 0.18, 1.45, 8, 0, 0.25, 0, brassMat);
  addCylPart(g, 0.35, 0.14, 0.18, 10, 0, 1.7, 0, brassMat);

  const flame = new THREE.Mesh(new THREE.SphereGeometry(0.15, 8, 8), flameMat);
  flame.position.y = 1.98;
  g.add(flame);

  const poolDiscMat = new THREE.MeshBasicMaterial({
    color: 0xfbb03b,
    transparent: true,
    opacity: 0.16,
    depthWrite: false,
  });
  const poolDisc = new THREE.Mesh(new THREE.CircleGeometry(r, 32), poolDiscMat);
  poolDisc.rotation.x = -Math.PI * 0.5;
  poolDisc.position.y = 0.035;
  g.add(poolDisc);

  const shadowRingMat = new THREE.MeshBasicMaterial({
    color: 0x818cf8,
    transparent: true,
    opacity: 0.45,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const shadowRing = new THREE.Mesh(new THREE.RingGeometry(r - 0.12, r, 32), shadowRingMat);
  shadowRing.rotation.x = -Math.PI * 0.5;
  shadowRing.position.y = 0.042;
  shadowRing.visible = false;
  g.add(shadowRing);

  const flashRingMat = new THREE.MeshBasicMaterial({
    color: 0xfef08a,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const flashRing = new THREE.Mesh(new THREE.RingGeometry(0.45, 0.95, 32), flashRingMat);
  flashRing.rotation.x = -Math.PI * 0.5;
  flashRing.position.y = 0.07;
  flashRing.visible = false;
  g.add(flashRing);

  return {
    group: g,
    syncState: (lit: boolean, flashAnim: number, animTime: number) => {
      flame.visible = lit;
      if (lit) {
        const flicker = 0.92 + Math.sin(animTime * 9 + hz.x) * 0.09;
        flame.scale.setScalar(flicker + flashAnim * 0.9);
        poolDiscMat.color.setHex(0xfbb03b);
        poolDiscMat.opacity = 0.14 + Math.sin(animTime * 4 + hz.y) * 0.025 + flashAnim * 0.22;
        shadowRing.visible = false;
      } else {
        poolDiscMat.color.setHex(0x0f172a);
        poolDiscMat.opacity = 0.28 + Math.sin(animTime * 2.4 + hz.y) * 0.03;
        shadowRing.visible = true;
        shadowRingMat.opacity = 0.44 + Math.sin(animTime * 3.1 + hz.x) * 0.1;
      }

      if (flashAnim > 0.01) {
        flashRing.visible = true;
        const progress = 1 - flashAnim;
        const s = 1 + progress * (r * 3.4);
        flashRing.scale.set(s, s, 1);
        flashRingMat.opacity = flashAnim * 0.88;
      } else {
        flashRing.visible = false;
      }
    },
  };
}

export function createHazardMesh3D(
  hz: HazardZone,
  textures: ProceduralTextureBundle,
  animHooks: AnimatedPropHooks[],
): THREE.Group | null {
  const g = new THREE.Group();
  g.position.set(hz.x * WORLD_SCALE, 0, hz.y * WORLD_SCALE);
  const r = hz.radius * WORLD_SCALE;

  if (hz.kind === 'LAMP_POOL') {
    const vis = createLampHazardMesh3D(hz, textures);
    animHooks.push({
      update: (t) => vis.syncState(true, 0, t),
    });
    return vis.group;
  }

  if (hz.kind === 'ROOSTER_SPOT') {
    // Animated village rooster strutting on tiny wooden coop circle
    const rooster = new THREE.Group();
    const featherMat = makeMat({ color: 0xb91c1c, roughness: 0.72 });
    const wingMat = makeMat({ color: 0xf59e0b, roughness: 0.65 });
    const beakMat = makeMat({ color: 0xfde047, roughness: 0.4 });
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 8), featherMat);
    body.scale.set(0.85, 0.85, 1.35);
    body.position.y = 0.36;
    body.castShadow = true;
    rooster.add(body);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), wingMat);
    head.position.set(0, 0.58, 0.22);
    rooster.add(head);
    const comb = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.12, 0.14), featherMat);
    comb.position.set(0, 0.72, 0.22);
    rooster.add(comb);
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.38, 6), wingMat);
    tail.rotation.x = -Math.PI * 0.3;
    tail.position.set(0, 0.5, -0.3);
    rooster.add(tail);
    const beak = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.12, 5), beakMat);
    beak.rotation.x = Math.PI * 0.5;
    beak.position.set(0, 0.56, 0.36);
    rooster.add(beak);
    g.add(rooster);

    const warnRing = new THREE.Mesh(
      new THREE.RingGeometry(r - 0.1, r, 28),
      new THREE.MeshBasicMaterial({
        color: 0xf97316,
        transparent: true,
        opacity: 0.2,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    warnRing.rotation.x = -Math.PI * 0.5;
    warnRing.position.y = 0.03;
    g.add(warnRing);

    animHooks.push({
      update: (t) => {
        const orbit = t * 1.4 + hz.x * 0.1;
        rooster.position.set(Math.cos(orbit) * (r * 0.32), Math.abs(Math.sin(t * 7)) * 0.06, Math.sin(orbit) * (r * 0.32));
        rooster.rotation.y = -orbit;
      },
    });
    return g;
  }

  if (hz.kind === 'DRY_FRONDS') {
    const frondMat = makeMat({ color: 0xa16207, roughness: 0.9, metalness: 0.01 });
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI * 2) / 6 + (hz.x % 1);
      const blade = new THREE.Mesh(new THREE.BoxGeometry(r * 1.35, 0.05, 0.28), frondMat);
      blade.position.set(Math.cos(a) * r * 0.25, 0.04 + (i % 2) * 0.02, Math.sin(a) * r * 0.25);
      blade.rotation.y = a;
      blade.rotation.z = (i % 2 === 0 ? 1 : -1) * 0.04;
      blade.receiveShadow = true;
      g.add(blade);
    }
    return g;
  }

  // MUD_PUDDLE: damp dark mud rim + reflective monsoon rainwater pool surface
  const mudRim = new THREE.Mesh(
    new THREE.CircleGeometry(r * 0.98, 28),
    makeMat({
      color: 0x3b2718,
      roughness: 0.36,
      metalness: 0.08,
    }),
  );
  mudRim.rotation.x = -Math.PI * 0.5;
  mudRim.position.y = 0.022;
  mudRim.receiveShadow = true;
  g.add(mudRim);

  const waterSurface = new THREE.Mesh(
    new THREE.CircleGeometry(r * 0.84, 28),
    new THREE.MeshPhysicalMaterial({
      color: 0x4b5e67,
      roughness: 0.08,
      metalness: 0.22,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      transparent: true,
      opacity: 0.86,
      normalMap: textures.waterBump,
      normalScale: new THREE.Vector2(0.45, 0.45),
    }),
  );
  waterSurface.rotation.x = -Math.PI * 0.5;
  waterSurface.position.y = 0.032;
  waterSurface.receiveShadow = true;
  g.add(waterSurface);

  // Ambient monsoon raindrop ripple rings continuously shimmering across the puddle
  const ambientRipples: { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; phase: number; ox: number; oz: number }[] = [];
  for (let i = 0; i < 2; i++) {
    const rMat = new THREE.MeshBasicMaterial({
      color: 0xbfe7ff,
      transparent: true,
      opacity: 0.35,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const rMesh = new THREE.Mesh(new THREE.RingGeometry(0.16, 0.22, 24), rMat);
    rMesh.rotation.x = -Math.PI * 0.5;
    const ang = (i * Math.PI * 1.15) + (hz.x * 0.03);
    const ox = Math.cos(ang) * r * 0.28;
    const oz = Math.sin(ang) * r * 0.28;
    rMesh.position.set(ox, 0.037 + i * 0.002, oz);
    g.add(rMesh);
    ambientRipples.push({ mesh: rMesh, mat: rMat, phase: i * 0.5 + ((hz.x + hz.y) % 10) * 0.1, ox, oz });
  }

  animHooks.push({
    update: (t) => {
      for (const ar of ambientRipples) {
        const cycle = (t * 0.72 + ar.phase) % 1;
        const sc = 0.35 + cycle * (r * 2.1);
        ar.mesh.scale.set(sc, sc, 1);
        ar.mat.opacity = (1 - cycle) * (1 - cycle) * 0.42;
      }
    },
  });

  return g;
}

export function createPalmTreeGroup(
  palm: PalmTree,
  animHooks: AnimatedPropHooks[],
): THREE.Group {
  const g = new THREE.Group();
  g.position.set(palm.x * WORLD_SCALE, 0, palm.y * WORLD_SCALE);
  const s = palm.scale;

  if (palm.species === 'JACKFRUIT') {
    const barkMat = makeMat({ color: 0x573b26, roughness: 0.92, metalness: 0.02 });
    const leafDark = makeMat({ color: 0x1c5929, roughness: 0.78 });
    const leafMid = makeMat({ color: 0x2c7837, roughness: 0.75 });
    const fruitMat = makeMat({ color: 0x6b8e23, roughness: 0.65 });
    addCylPart(g, 0.22 * s, 0.36 * s, 3.1 * s, 8, 0, 0, 0, barkMat);
    // Hanging jackfruit pods on trunk
    const pod = new THREE.Mesh(new THREE.SphereGeometry(0.24 * s, 8, 8), fruitMat);
    pod.scale.set(0.85, 1.35, 0.85);
    pod.position.set(0.28 * s, 1.95 * s, 0.1 * s);
    g.add(pod);
    const crown = new THREE.Group();
    crown.position.y = 3.3 * s;
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      const lobe = new THREE.Mesh(
        new THREE.DodecahedronGeometry(1.45 * s, 1),
        i % 2 === 0 ? leafDark : leafMid,
      );
      lobe.position.set(Math.cos(a) * 0.75 * s, (i % 2) * 0.35 * s, Math.sin(a) * 0.75 * s);
      lobe.castShadow = true;
      crown.add(lobe);
    }
    g.add(crown);
    animHooks.push({
      update: (t) => {
        crown.rotation.z = Math.sin(t * 1.1 + palm.phase) * 0.03;
      },
    });
    return g;
  }

  // Tall curved Kerala Coconut Palm (segmented trunk + 7 arching fronds + coconuts)
  const trunkMat = makeMat({ color: 0x6b4e38, roughness: 0.9, metalness: 0.02 });
  const frondMat = makeMat({ color: 0x256d34, roughness: 0.74, metalness: 0.02 });
  const cocoMat = makeMat({ color: 0x4b7722, roughness: 0.55 });

  const leanX = Math.cos(palm.phase) * 0.45 * s;
  const leanZ = Math.sin(palm.phase) * 0.45 * s;
  const segs = 5;
  const totalH = 5.4 * s;
  for (let i = 0; i < segs; i++) {
    const t0 = i / segs;
    const t1 = (i + 1) / segs;
    const seg = addCylPart(
      g,
      (0.22 - t1 * 0.08) * s,
      (0.24 - t0 * 0.08) * s,
      (totalH / segs) * 1.05,
      7,
      leanX * t0,
      t0 * totalH,
      leanZ * t0,
      trunkMat,
    );
    seg.rotation.z = -leanX * 0.06;
    seg.rotation.x = leanZ * 0.06;
  }

  const crown = new THREE.Group();
  crown.position.set(leanX, totalH, leanZ);
  for (let i = 0; i < 3; i++) {
    const a = (i * Math.PI * 2) / 3;
    const nut = new THREE.Mesh(new THREE.SphereGeometry(0.17 * s, 7, 7), cocoMat);
    nut.position.set(Math.cos(a) * 0.22 * s, -0.1 * s, Math.sin(a) * 0.22 * s);
    crown.add(nut);
  }
  for (let i = 0; i < 7; i++) {
    const a = (i * Math.PI * 2) / 7 + palm.phase;
    const frondPivot = new THREE.Group();
    frondPivot.rotation.y = a;
    const inner = new THREE.Mesh(new THREE.BoxGeometry(1.55 * s, 0.06 * s, 0.42 * s), frondMat);
    inner.position.set(0.8 * s, 0.18 * s, 0);
    inner.rotation.z = 0.22;
    inner.castShadow = true;
    const tip = new THREE.Mesh(new THREE.BoxGeometry(1.35 * s, 0.05 * s, 0.34 * s), frondMat);
    tip.position.set(2.05 * s, 0.06 * s, 0);
    tip.rotation.z = -0.45;
    tip.castShadow = true;
    frondPivot.add(inner, tip);
    crown.add(frondPivot);
  }
  g.add(crown);

  animHooks.push({
    update: (t) => {
      crown.rotation.z = Math.sin(t * 1.5 + palm.phase) * 0.05;
      crown.rotation.x = Math.cos(t * 1.2 + palm.phase) * 0.04;
    },
  });

  return g;
}

export function createCharacterMesh3D(
  avatarInput: AvatarConfig | undefined,
  role: PlayerRole,
  isSelf: boolean,
  textures: ProceduralTextureBundle,
): AnimatedCharacterRig {
  const avatar = avatarInput ?? DEFAULT_AVATAR;
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const skinMat = makeMat({ color: avatar.skinTone, roughness: 0.68, metalness: 0.02 });
  const outfitMat = makeMat({ color: avatar.outfitColor, roughness: 0.82, metalness: 0.02 });
  const accentMat = makeMat({ color: avatar.accentColor, roughness: 0.56, metalness: 0.14 });
  const hairMat = makeMat({ color: avatar.hairColor, roughness: 0.72, metalness: 0.04 });
  const footMat = makeMat({ color: 0x3e2723, roughness: 0.85 });
  const eyeMat = makeMat({ color: 0x111111, roughness: 0.2 });

  // Ground contact shadow + role indicator ring
  const shadowDisc = new THREE.Mesh(
    new THREE.PlaneGeometry(1.45, 1.45),
    new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
    }),
  );
  shadowDisc.rotation.x = -Math.PI * 0.5;
  shadowDisc.position.y = 0.03;
  root.add(shadowDisc);

  const ringColor = isSelf ? 0xfbbf24 : role === 'SEEKER' ? 0xef4444 : 0x34d399;
  const roleRing = new THREE.Mesh(
    new THREE.RingGeometry(0.56, 0.7, 28),
    new THREE.MeshBasicMaterial({
      color: ringColor,
      transparent: true,
      opacity: isSelf ? 0.85 : 0.45,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  roleRing.rotation.x = -Math.PI * 0.5;
  roleRing.position.y = 0.045;
  root.add(roleRing);

  const sneakRing = new THREE.Mesh(
    new THREE.RingGeometry(0.76, 0.86, 24),
    new THREE.MeshBasicMaterial({
      color: 0x34d399,
      transparent: true,
      opacity: 0.65,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  sneakRing.rotation.x = -Math.PI * 0.5;
  sneakRing.position.y = 0.05;
  sneakRing.visible = false;
  root.add(sneakRing);

  const boostRing = new THREE.Mesh(
    new THREE.RingGeometry(0.82, 0.95, 24),
    new THREE.MeshBasicMaterial({
      color: 0x6ee7b7,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  boostRing.rotation.x = -Math.PI * 0.5;
  boostRing.position.y = 0.055;
  boostRing.visible = false;
  root.add(boostRing);

  // Legs (pivoted at hip y = 0.55)
  const leftLeg = new THREE.Group();
  leftLeg.position.set(-0.14, 0.56, 0);
  addCylPart(leftLeg, 0.09, 0.08, 0.5, 8, 0, -0.5, 0, footMat);
  bodyGroup.add(leftLeg);

  const rightLeg = new THREE.Group();
  rightLeg.position.set(0.14, 0.56, 0);
  addCylPart(rightLeg, 0.09, 0.08, 0.5, 8, 0, -0.5, 0, footMat);
  bodyGroup.add(rightLeg);

  // Kerala traditional lower drape (Mundu / Pavadai)
  const lowerSkirt = addCylPart(bodyGroup, 0.24, 0.3, 0.5, 10, 0, 0.18, 0, accentMat);
  lowerSkirt.castShadow = true;

  // Torso shirt / blouse + kasavu shawl
  const torso = addCylPart(bodyGroup, 0.27, 0.24, 0.56, 10, 0, 0.62, 0, outfitMat);
  torso.castShadow = true;
  const kasavuTrim = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.14, 0.44), accentMat);
  kasavuTrim.position.set(0, 0.94, 0);
  kasavuTrim.rotation.z = 0.15;
  bodyGroup.add(kasavuTrim);

  // Arms pivoted at shoulder y = 1.12
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.33, 1.12, 0);
  addCylPart(leftArm, 0.075, 0.065, 0.46, 8, 0, -0.44, 0, skinMat);
  bodyGroup.add(leftArm);

  const rightArm = new THREE.Group();
  rightArm.position.set(0.33, 1.12, 0);
  addCylPart(rightArm, 0.075, 0.065, 0.46, 8, 0, -0.44, 0, skinMat);
  bodyGroup.add(rightArm);

  // Seeker swings a warm brass lantern in right hand!
  let lanternGroup: THREE.Group | undefined;
  if (role === 'SEEKER') {
    lanternGroup = new THREE.Group();
    lanternGroup.position.set(0, -0.46, 0.18);
    const brassMat = makeMat({ color: 0xf59e0b, roughness: 0.24, metalness: 0.85 });
    const glowMat = makeMat({
      color: 0xfef08a,
      emissive: 0xf59e0b,
      emissiveIntensity: 2.0,
      roughness: 0.2,
    });
    addCylPart(lanternGroup, 0.09, 0.11, 0.06, 8, 0, -0.18, 0, brassMat);
    addCylPart(lanternGroup, 0.07, 0.07, 0.16, 8, 0, -0.12, 0, glowMat, false, false);
    addCylPart(lanternGroup, 0.1, 0.05, 0.08, 8, 0, 0.04, 0, brassMat);
    rightArm.add(lanternGroup);
  }

  // Head + Eyes (+Z is forward!)
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), skinMat);
  head.position.set(0, 1.42, 0);
  head.castShadow = true;
  bodyGroup.add(head);

  for (const ex of [-0.08, 0.08]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.032, 6, 6), eyeMat);
    eye.position.set(ex, 1.44, 0.21);
    bodyGroup.add(eye);
  }

  const parts = resolveAvatarParts(avatar);
  if (parts.facialHair === 'MUSTACHE') {
    const stache = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.04, 0.05), hairMat);
    stache.position.set(0, 1.35, 0.235);
    bodyGroup.add(stache);
  } else if (parts.facialHair === 'BEARD' || parts.facialHair === 'STUBBLE') {
    const beard = new THREE.Mesh(
      new THREE.SphereGeometry(0.245, 10, 8, 0, Math.PI * 2, Math.PI * 0.54, Math.PI * 0.44),
      hairMat,
    );
    beard.position.set(0, 1.39, 0.015);
    bodyGroup.add(beard);
  }

  // Hair styles & accessories
  const hairCap = new THREE.Mesh(
    new THREE.SphereGeometry(0.255, 10, 10, 0, Math.PI * 2, 0, Math.PI * 0.56),
    hairMat,
  );
  hairCap.position.set(0, 1.44, -0.02);
  bodyGroup.add(hairCap);

  if (avatar.hairStyle === 'BUN' || avatar.hairStyle === 'KNOT') {
    const bun = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), hairMat);
    bun.position.set(0, 1.46, -0.25);
    bodyGroup.add(bun);
  } else if (avatar.hairStyle === 'PONYTAIL') {
    const tie = new THREE.Mesh(new THREE.TorusGeometry(0.065, 0.02, 6, 10), accentMat);
    tie.position.set(0, 1.5, -0.24);
    bodyGroup.add(tie);
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.36, 7), hairMat);
    tail.rotation.x = Math.PI * 0.82;
    tail.position.set(0, 1.35, -0.32);
    bodyGroup.add(tail);
  } else if (avatar.hairStyle === 'BOB') {
    const bobBack = new THREE.Mesh(
      new THREE.CylinderGeometry(0.255, 0.275, 0.22, 10, 1, false, Math.PI * 0.35, Math.PI * 1.3),
      hairMat,
    );
    bobBack.position.set(0, 1.34, -0.03);
    bodyGroup.add(bobBack);
  } else if (avatar.hairStyle === 'CURLY') {
    for (const [cx, cy, cz] of [
      [-0.14, 1.58, -0.08],
      [0.14, 1.58, -0.08],
      [0, 1.63, -0.04],
      [-0.16, 1.48, -0.18],
      [0.16, 1.48, -0.18],
    ]) {
      const curl = new THREE.Mesh(new THREE.SphereGeometry(0.095, 7, 7), hairMat);
      curl.position.set(cx, cy, cz);
      bodyGroup.add(curl);
    }
  } else if (avatar.hairStyle === 'WAVY') {
    const drape = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.28, 0.12), hairMat);
    drape.position.set(0, 1.28, -0.21);
    bodyGroup.add(drape);
  } else if (avatar.hairStyle === 'BRAID') {
    const braid = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.035, 0.42, 6), hairMat);
    braid.rotation.x = 0.25;
    braid.position.set(0, 1.18, -0.24);
    bodyGroup.add(braid);
  } else if (avatar.hairStyle === 'PIGTAILS') {
    for (const sx of [-0.24, 0.24]) {
      const pig = new THREE.Mesh(new THREE.SphereGeometry(0.09, 7, 7), hairMat);
      pig.position.set(sx, 1.42, -0.08);
      bodyGroup.add(pig);
    }
  }

  if (avatar.accessory === 'JASMINE') {
    const jasMat = makeMat({ color: 0xfefce8, roughness: 0.45 });
    for (let j = -2; j <= 2; j++) {
      const fl = new THREE.Mesh(new THREE.SphereGeometry(0.04, 5, 5), jasMat);
      fl.position.set(j * 0.06, 1.45, -0.24);
      bodyGroup.add(fl);
    }
  } else if (avatar.accessory === 'GOLD_STUDS') {
    const goldMat = makeMat({ color: 0xfbbf24, roughness: 0.25, metalness: 0.85 });
    for (const sx of [-0.24, 0.24]) {
      const stud = new THREE.Mesh(new THREE.SphereGeometry(0.038, 6, 6), goldMat);
      stud.position.set(sx, 1.38, 0);
      bodyGroup.add(stud);
    }
  } else if (avatar.accessory === 'MUNDH_CAP') {
    const cap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.26, 0.11, 12),
      makeMat({ color: 0xfef3c7, roughness: 0.72 }),
    );
    cap.position.set(0, 1.62, -0.01);
    bodyGroup.add(cap);
  } else if (avatar.accessory === 'TILAK' || avatar.accessory === 'BINDI_MARK') {
    const tilak = new THREE.Mesh(
      new THREE.SphereGeometry(0.028, 6, 6),
      makeMat({ color: 0xdc2626, roughness: 0.4 }),
    );
    tilak.position.set(0, 1.5, 0.23);
    bodyGroup.add(tilak);
  } else if (avatar.accessory === 'HEADBAND') {
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.028, 6, 16), accentMat);
    band.rotation.x = Math.PI * 0.46;
    band.position.set(0, 1.52, 0);
    bodyGroup.add(band);
  }

  // Eyewear (ROUND_SPECS / SUN_SHADES / HALF_RIM)
  if (parts.eyewear !== 'NONE') {
    const frameMat = makeMat({
      color: parts.eyewear === 'ROUND_SPECS' ? 0xe2e8f0 : 0xfbbf24,
      roughness: 0.25,
      metalness: 0.75,
    });
    const lensMat = makeMat({
      color: parts.eyewear === 'SUN_SHADES' ? 0x0f172a : 0xdbeafe,
      roughness: 0.15,
      metalness: 0.2,
      transparent: parts.eyewear !== 'SUN_SHADES',
      opacity: parts.eyewear === 'SUN_SHADES' ? 0.96 : 0.35,
    });
    for (const ex of [-0.08, 0.08]) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.01, 6, 14), frameMat);
      ring.position.set(ex, 1.44, 0.24);
      bodyGroup.add(ring);
      if (parts.eyewear === 'SUN_SHADES') {
        const lens = new THREE.Mesh(new THREE.CircleGeometry(0.052, 12), lensMat);
        lens.position.set(ex, 1.44, 0.242);
        bodyGroup.add(lens);
      }
    }
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.015, 0.015), frameMat);
    bridge.position.set(0, 1.44, 0.24);
    bodyGroup.add(bridge);
  }

  // Back Gear & Carry Packs
  if (parts.backGear === 'SCHOOL_SATCHEL') {
    const leatherMat = makeMat({ color: 0x78350f, roughness: 0.72 });
    const brassBuckle = makeMat({ color: 0xf59e0b, roughness: 0.25, metalness: 0.85 });
    addBoxPart(bodyGroup, 0.36, 0.42, 0.16, 0, 0.64, -0.29, leatherMat);
    addBoxPart(bodyGroup, 0.08, 0.1, 0.04, -0.09, 0.82, -0.37, brassBuckle);
    addBoxPart(bodyGroup, 0.08, 0.1, 0.04, 0.09, 0.82, -0.37, brassBuckle);
  } else if (parts.backGear === 'MUNDH_SHAWL') {
    const shawlMat = makeMat({ color: 0xfef3c7, roughness: 0.78 });
    addBoxPart(bodyGroup, 0.48, 0.32, 0.08, 0, 0.72, -0.26, shawlMat);
    addBoxPart(bodyGroup, 0.48, 0.07, 0.09, 0, 0.68, -0.26, accentMat);
  } else if (parts.backGear === 'KITE_SPOOL') {
    const kite = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.32, 0.04),
      makeMat({ color: 0xe11d48, roughness: 0.55 }),
    );
    kite.rotation.z = Math.PI * 0.25 + 0.18;
    kite.position.set(-0.08, 1.05, -0.28);
    bodyGroup.add(kite);
  } else if (parts.backGear === 'LANTERN_PACK') {
    const packMat = makeMat({ color: 0x5c3317, roughness: 0.74 });
    const brassCan = makeMat({ color: 0xf59e0b, roughness: 0.25, metalness: 0.85 });
    addBoxPart(bodyGroup, 0.34, 0.36, 0.15, 0, 0.66, -0.28, packMat);
    addCylPart(bodyGroup, 0.07, 0.07, 0.22, 8, 0.1, 0.74, -0.37, brassCan);
  }

  // Carried Heritage Flag overlay (hidden until carrying)
  const carriedFlagGroup = new THREE.Group();
  carriedFlagGroup.position.set(-0.28, 0.85, -0.18);
  const poleMat = makeMat({ color: 0xf59e0b, roughness: 0.25, metalness: 0.85 });
  const silkMat = makeMat({
    color: 0xe11d48,
    emissive: 0x9f1239,
    emissiveIntensity: 0.35,
    roughness: 0.55,
    side: THREE.DoubleSide,
  });
  addCylPart(carriedFlagGroup, 0.03, 0.03, 1.45, 6, 0, 0, 0, poleMat);
  const flagCloth = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.42, 0.04), silkMat);
  flagCloth.position.set(0.34, 1.22, 0);
  carriedFlagGroup.add(flagCloth);
  carriedFlagGroup.visible = false;
  root.add(carriedFlagGroup);

  // Freeze Tag Cyan Ice Crystal Cage (hidden unless frozen)
  const freezeGroup = new THREE.Group();
  const iceMat = new THREE.MeshPhysicalMaterial({
    color: 0x38bdf8,
    emissive: 0x0284c7,
    emissiveIntensity: 0.45,
    roughness: 0.14,
    metalness: 0.08,
    transparent: true,
    opacity: 0.56,
    clearcoat: 1.0,
  });
  for (let k = 0; k < 5; k++) {
    const a = (k * Math.PI * 2) / 5;
    const shard = new THREE.Mesh(new THREE.ConeGeometry(0.24, 1.25, 5), iceMat);
    shard.position.set(Math.cos(a) * 0.38, 0.62, Math.sin(a) * 0.38);
    shard.rotation.z = -Math.cos(a) * 0.22;
    shard.rotation.x = Math.sin(a) * 0.22;
    freezeGroup.add(shard);
  }
  const freezeRing = new THREE.Mesh(
    new THREE.RingGeometry(0.95, 1.14, 28),
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.82,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  freezeRing.rotation.x = -Math.PI * 0.5;
  freezeRing.position.y = 0.06;
  freezeGroup.add(freezeRing);
  freezeGroup.visible = false;
  root.add(freezeGroup);

  // Spinning golden daze stars halo (hidden unless Seeker is blinded by Vilakku flash)
  const blindedGroup = new THREE.Group();
  const starMat = makeMat({
    color: 0xfef08a,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.8,
    roughness: 0.2,
  });
  for (let s = 0; s < 3; s++) {
    const a = (s * Math.PI * 2) / 3;
    const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), starMat);
    star.position.set(Math.cos(a) * 0.36, 1.92, Math.sin(a) * 0.36);
    blindedGroup.add(star);
  }
  blindedGroup.visible = false;
  root.add(blindedGroup);

  // Floating Crisp Canvas Text Label above character head
  const { sprite: labelSprite, setLabel: updateLabel } = createTextSprite('', '#ecfdf5');
  labelSprite.position.set(0, 2.25, 0);
  root.add(labelSprite);

  return {
    root,
    bodyGroup,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    lanternGroup,
    freezeGroup,
    blindedGroup,
    carriedFlagGroup,
    sneakRing,
    boostRing,
    shadowDisc,
    roleRing,
    labelSprite,
    updateLabel,
  };
}
