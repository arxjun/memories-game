import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { clamp } from '../raycast';
import type {
  AvatarConfig,
  BoxHuntRuntimeState,
  Difficulty,
  FlagRuntimeState,
  LampRuntimeState,
  MapDefinition,
  PlayerRole,
  SeekerAlertState,
  Vec2,
  WeatherRuntimeState,
} from '../types';
import { OLD_TRIVANDRUM_PHOTOS, getMemorySpotsForMap } from '../trivandrumMemories';
import {
  type AnimatedCharacterRig,
  type AnimatedPropHooks,
  type HidingSpotVisual3D,
  type LampVisual3D,
  WORLD_SCALE,
  createBridgeMesh3D,
  createCharacterMesh3D,
  createHazardMesh3D,
  createHidingSpotMesh3D,
  createLampHazardMesh3D,
  createObstacleMesh3D,
  createPalmTreeGroup,
  createTextSprite,
} from './models3d';
import { type ProceduralTextureBundle, buildProceduralTextureBundle } from './textures3d';

export interface RenderActorDTO {
  id: string;
  name: string;
  role: PlayerRole;
  x: number;
  y: number;
  angle: number;
  avatar?: AvatarConfig;
  isSelf: boolean;
  hidden: boolean;
  caught: boolean;
  frozen: boolean;
  alerted: boolean;
  blinded?: boolean;
  suspicion?: number;
  sneaking?: boolean;
  speedBoost?: boolean;
  invulnBlink?: boolean;
  carryingFlag?: boolean;
  countingLeft?: number;
  label?: string;
  labelColor?: string;
}

export interface RenderVisionConeDTO {
  x: number;
  y: number;
  poly: Vec2[];
  state: SeekerAlertState;
}

export interface RenderCollectibleDTO {
  id: string;
  x: number;
  y: number;
  kind: 'LAMP_CHECKPOINT' | 'BONUS_TREASURE' | 'PEBBLE_PILE' | 'ELANEER_BOOST';
  collected: boolean;
}

export interface RenderBellDTO {
  id: string;
  x: number;
  y: number;
  ready: boolean;
  ringAnim: number;
}

export interface RenderRingDTO {
  x: number;
  y: number;
  radius: number;
  alpha: number;
  color: string;
}

export interface RenderPingDTO {
  x: number;
  y: number;
  label: string;
  color: string;
  alpha: number;
}

export interface RenderPebbleDTO {
  x: number;
  y: number;
  heightRatio: number; // 0..1 parabolic arc
}

export interface RenderFootprintDTO {
  x: number;
  y: number;
  angle: number;
  alpha: number;
}

export interface RenderParticleDTO {
  x: number;
  y: number;
  size: number;
  color: string;
  alpha: number;
}

export interface RenderPuddleRippleDTO {
  x: number;
  y: number;
  radius: number;
  alpha: number;
  soft?: boolean;
}

export interface CinematicCameraOverride {
  lookAtX?: number;
  lookAtY?: number;
  lookAtHeight?: number;
  offsetX?: number;
  height?: number;
  offsetZ?: number;
  fov?: number;
}

export interface WorldRenderState {
  animTime: number;
  camX: number;
  camY: number;
  shakeOffsetX?: number;
  shakeOffsetY?: number;
  cinematicCamera?: CinematicCameraOverride;
  difficulty: Difficulty;
  weatherState: WeatherRuntimeState;
  headStartLeft: number;
  elapsedTime: number;
  selfRole: PlayerRole;
  viewerPos: Vec2;
  nearbyHidingSpotId: string | null;
  hideRingRadius: number;
  baseActive: boolean;
  flagState: FlagRuntimeState | null;
  boxHuntState: BoxHuntRuntimeState | null;
  lamps?: LampRuntimeState[];
  actors: RenderActorDTO[];
  visionCones: RenderVisionConeDTO[];
  collectibles: RenderCollectibleDTO[];
  bells: RenderBellDTO[];
  noiseRings: RenderRingDTO[];
  puddleRipples?: RenderPuddleRippleDTO[];
  teamPings: RenderPingDTO[];
  pebbles: RenderPebbleDTO[];
  footprints: RenderFootprintDTO[];
  particles: RenderParticleDTO[];
  unlockedPhotoIds?: string[];
  worldPrompt?: { x: number; y: number; text: string; color: string } | null;
}

function detectSoftwareGl(): boolean {
  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    let rendererStr = '';
    if (ext) {
      rendererStr = String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '');
    } else {
      rendererStr = String(gl.getParameter(gl.RENDERER) || '');
    }
    const lose = gl.getExtension('WEBGL_lose_context');
    lose?.loseContext();
    return /SwiftShader|llvmpipe|Software|ANGLE \(.*SwiftShader/i.test(rendererStr);
  } catch {
    return true;
  }
}

export class ThreeWorldRenderer {
  public readonly isSoftwareGl: boolean;
  private container: HTMLElement;
  private canvas: HTMLCanvasElement;
  private map: MapDefinition;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private textures: ProceduralTextureBundle;
  private pmremGenerator: THREE.PMREMGenerator;
  private envRenderTarget: THREE.WebGLRenderTarget;

  private keyLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private rimLight: THREE.DirectionalLight;
  private fog: THREE.FogExp2;

  private animHooks: AnimatedPropHooks[] = [];
  private hidingVisuals = new Map<string, HidingSpotVisual3D>();
  private lampVisuals = new Map<string, LampVisual3D>();
  private collectibleGroups = new Map<string, THREE.Group>();
  private memorySpotGroups = new Map<
    string,
    {
      photoId: string;
      framePivot: THREE.Group;
      ringMat: THREE.MeshBasicMaterial;
      printMat: THREE.MeshStandardMaterial;
      labelSprite: THREE.Sprite;
    }
  >();
  private bellGroups = new Map<string, { root: THREE.Group; bellBody: THREE.Mesh; ringMat: THREE.MeshBasicMaterial }>();
  private actorEntries = new Map<
    string,
    { rig: AnimatedCharacterRig; role: PlayerRole; avatarSig: string; prevX: number; prevY: number }
  >();
  private safeBaseRing: THREE.Mesh | null = null;
  private flagPickupGroup: THREE.Group | null = null;
  private flagHoistedCloth: THREE.Mesh | null = null;
  private flagDroppedGroup: THREE.Group | null = null;
  private boxMeshes = new Map<string, THREE.Group>();

  private visionMeshes: THREE.Mesh[] = [];
  private ringPool: THREE.Mesh[] = [];
  private puddleRipplePool: {
    outer: THREE.Mesh;
    mid: THREE.Mesh;
    inner: THREE.Mesh;
    crest: THREE.Mesh;
  }[] = [];
  private pebblePool: { rock: THREE.Mesh; shadow: THREE.Mesh }[] = [];
  private footprintPool: THREE.Mesh[] = [];
  private particlePool: THREE.Mesh[] = [];
  private pingPool: { ring: THREE.Mesh; label: THREE.Sprite; setLabel: (t: string, c?: string) => void }[] = [];
  private worldPromptSprite: { sprite: THREE.Sprite; setLabel: (t: string, c?: string) => void };
  private _lightningTargetColor = new THREE.Color(0xc7dcff);

  private rainMesh: THREE.InstancedMesh;
  private rainDrops: { x: number; y: number; z: number; speed: number }[] = [];
  private readonly rainCount = 420;

  private disposed = false;
  private contextLost = false;
  private fixedSize: { w: number; h: number } | null = null;
  private raycaster = new THREE.Raycaster();
  private groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private _ndc = new THREE.Vector2();
  private _hit = new THREE.Vector3();
  private _mat4 = new THREE.Matrix4();
  private _pos = new THREE.Vector3();
  private _quat = new THREE.Quaternion();
  private _scale = new THREE.Vector3(1, 1, 1);

  private onContextLostBound: (e: Event) => void;
  private onContextRestoredBound: () => void;

  constructor(container: HTMLElement, map: MapDefinition) {
    this.container = container;
    this.map = map;
    this.isSoftwareGl = detectSoftwareGl();

    this.canvas = document.createElement('canvas');
    this.canvas.className = 'block w-full h-full cursor-crosshair touch-none';
    this.container.appendChild(this.canvas);

    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
      alpha: false,
    });
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.14;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x161c22);
    this.fog = new THREE.FogExp2(0x161c22, 0.0082);
    this.scene.fog = this.fog;

    this.pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    this.pmremGenerator.compileEquirectangularShader();
    const roomEnv = new RoomEnvironment();
    this.envRenderTarget = this.pmremGenerator.fromScene(roomEnv, 0.04);
    this.scene.environment = this.envRenderTarget.texture;
    roomEnv.dispose();

    const aspect = Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight);
    this.camera = new THREE.PerspectiveCamera(42, aspect, 0.5, 220);

    this.textures = buildProceduralTextureBundle(map, this.renderer);

    // Three-point outdoor Kerala twilight / monsoon lighting
    this.hemiLight = new THREE.HemisphereLight(0x9fb8d4, 0x4b3522, 0.92);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(0xffdfb0, 1.85);
    this.keyLight.position.set(22, 34, 24);
    this.keyLight.castShadow = !this.isSoftwareGl;
    this.keyLight.shadow.mapSize.set(1024, 1024);
    this.keyLight.shadow.camera.near = 4;
    this.keyLight.shadow.camera.far = 96;
    const shadowHalf = 26;
    this.keyLight.shadow.camera.left = -shadowHalf;
    this.keyLight.shadow.camera.right = shadowHalf;
    this.keyLight.shadow.camera.top = shadowHalf;
    this.keyLight.shadow.camera.bottom = -shadowHalf;
    this.keyLight.shadow.bias = -0.0007;
    this.scene.add(this.keyLight);
    this.scene.add(this.keyLight.target);

    this.rimLight = new THREE.DirectionalLight(0x7aa2d6, 0.45);
    this.rimLight.position.set(-20, 16, -24);
    this.scene.add(this.rimLight);

    this.buildStaticWorld();

    // 3D Monsoon rain instanced streaks
    const rainGeo = new THREE.BoxGeometry(0.035, 0.95, 0.035);
    const rainMat = new THREE.MeshBasicMaterial({
      color: 0xcbe4ff,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    this.rainMesh = new THREE.InstancedMesh(rainGeo, rainMat, this.rainCount);
    this.rainMesh.frustumCulled = false;
    this.rainMesh.visible = false;
    for (let i = 0; i < this.rainCount; i++) {
      this.rainDrops.push({
        x: (Math.random() - 0.5) * 44,
        y: Math.random() * 18,
        z: (Math.random() - 0.5) * 34,
        speed: 19 + Math.random() * 9,
      });
    }
    this.scene.add(this.rainMesh);

    this.worldPromptSprite = createTextSprite('', '#fef3c7', 'rgba(18, 12, 8, 0.85)');
    this.worldPromptSprite.sprite.scale.set(5.4, 1.0, 1);
    this.scene.add(this.worldPromptSprite.sprite);

    this.onContextLostBound = (e) => {
      e.preventDefault();
      this.contextLost = true;
    };
    this.onContextRestoredBound = () => {
      this.contextLost = false;
      this.resize();
    };
    this.canvas.addEventListener('webglcontextlost', this.onContextLostBound);
    this.canvas.addEventListener('webglcontextrestored', this.onContextRestoredBound);

    this.resize();
  }

  public getDomCanvas(): HTMLCanvasElement {
    return this.canvas;
  }

  public setFixedRenderSize(w: number, h: number) {
    if (this.disposed) return;
    const cleanW = Math.max(1, Math.round(w));
    const cleanH = Math.max(1, Math.round(h));
    this.fixedSize = { w: cleanW, h: cleanH };
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(cleanW, cleanH, false);
    this.camera.aspect = cleanW / cleanH;
    this.camera.updateProjectionMatrix();
  }

  public resize() {
    if (this.disposed) return;
    const w = this.fixedSize ? this.fixedSize.w : Math.max(1, this.container.clientWidth);
    const h = this.fixedSize ? this.fixedSize.h : Math.max(1, this.container.clientHeight);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  public screenToWorld(clientX: number, clientY: number): Vec2 | null {
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    this._ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this._ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this._ndc, this.camera);
    const hit = this.raycaster.ray.intersectPlane(this.groundPlane, this._hit);
    if (!hit) return null;
    return {
      x: hit.x / WORLD_SCALE,
      y: hit.z / WORLD_SCALE,
    };
  }

  public afterDraw(callback: () => void): () => void {
    if (this.isSoftwareGl) {
      let timerId: number | null = null;
      const rafId = requestAnimationFrame(() => {
        timerId = window.setTimeout(callback, 80);
      });
      return () => {
        cancelAnimationFrame(rafId);
        if (timerId !== null) window.clearTimeout(timerId);
      };
    }
    const rafId = requestAnimationFrame(callback);
    return () => cancelAnimationFrame(rafId);
  }

  private buildStaticWorld() {
    const mapW = this.map.width * WORLD_SCALE;
    const mapD = this.map.height * WORLD_SCALE;

    // 1. Extended outer Kerala landscape + Arabian Sea / Backwater horizon (no black void)
    const outerColor =
      this.map.id === 'kollam-ashtamudi'
        ? 0x104754
        : this.map.id === 'backwater-kadavu'
          ? 0x154d47
          : 0x24331d;
    const outerGround = new THREE.Mesh(
      new THREE.PlaneGeometry(mapW + 180, mapD + 180),
      new THREE.MeshStandardMaterial({
        color: outerColor,
        roughness: 0.72,
        metalness: 0.08,
      }),
    );
    outerGround.rotation.x = -Math.PI * 0.5;
    outerGround.position.set(mapW * 0.5, -0.06, mapD * 0.5);
    outerGround.receiveShadow = true;
    this.scene.add(outerGround);

    // Playable Kerala compound terrain plane with painted mud paths, stone plazas, pookkalams & wet roughness map
    const terrainGeo = new THREE.PlaneGeometry(mapW, mapD);
    const terrainMat = new THREE.MeshStandardMaterial({
      map: this.textures.terrainColor,
      roughnessMap: this.textures.terrainRoughness,
      roughness: 0.92,
      metalness: 0.02,
    });
    const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
    terrainMesh.rotation.x = -Math.PI * 0.5;
    terrainMesh.position.set(mapW * 0.5, 0, mapD * 0.5);
    terrainMesh.receiveShadow = true;
    this.scene.add(terrainMesh);

    // 2. Compound boundary laterite perimeter wall (visual low curb around map bounds)
    const wallMat = new THREE.MeshStandardMaterial({
      map: this.textures.wallColor,
      roughness: 0.85,
      metalness: 0.03,
    });
    const borderH = 0.85;
    const borderT = 0.65;
    const northB = new THREE.Mesh(new THREE.BoxGeometry(mapW + borderT * 2, borderH, borderT), wallMat);
    northB.position.set(mapW * 0.5, borderH * 0.5, -borderT * 0.5);
    const southB = new THREE.Mesh(new THREE.BoxGeometry(mapW + borderT * 2, borderH, borderT), wallMat);
    southB.position.set(mapW * 0.5, borderH * 0.5, mapD + borderT * 0.5);
    const westB = new THREE.Mesh(new THREE.BoxGeometry(borderT, borderH, mapD), wallMat);
    westB.position.set(-borderT * 0.5, borderH * 0.5, mapD * 0.5);
    const eastB = new THREE.Mesh(new THREE.BoxGeometry(borderT, borderH, mapD), wallMat);
    eastB.position.set(mapW + borderT * 0.5, borderH * 0.5, mapD * 0.5);
    this.scene.add(northB, southB, westB, eastB);

    // Outer lush border palm grove via InstancedMesh (framing horizon naturally)
    const borderPositions: [number, number][] = [];
    for (let x = -4; x <= mapW + 4; x += 6.5) {
      borderPositions.push([x, -3.5], [x, mapD + 3.5]);
    }
    for (let z = 3; z <= mapD - 3; z += 6.5) {
      borderPositions.push([-3.5, z], [mapW + 3.5, z]);
    }
    const trunkInst = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.14, 0.24, 5.2, 7),
      new THREE.MeshStandardMaterial({ color: 0x624530, roughness: 0.9 }),
      borderPositions.length,
    );
    const crownInst = new THREE.InstancedMesh(
      new THREE.DodecahedronGeometry(1.8, 1),
      new THREE.MeshStandardMaterial({ color: 0x226630, roughness: 0.78 }),
      borderPositions.length,
    );
    trunkInst.frustumCulled = false;
    crownInst.frustumCulled = false;
    borderPositions.forEach(([bx, bz], i) => {
      const hScale = 0.85 + ((i * 19) % 7) * 0.08;
      this._pos.set(bx, 2.6 * hScale, bz);
      this._quat.identity();
      this._scale.set(1, hScale, 1);
      this._mat4.compose(this._pos, this._quat, this._scale);
      trunkInst.setMatrixAt(i, this._mat4);

      this._pos.set(bx, 5.3 * hScale, bz);
      this._scale.set(1.15, 0.65, 1.15);
      this._mat4.compose(this._pos, this._quat, this._scale);
      crownInst.setMatrixAt(i, this._mat4);
    });
    trunkInst.computeBoundingSphere();
    crownInst.computeBoundingSphere();
    this.scene.add(trunkInst, crownInst);

    // 3. Static Obstacles (Houses, Napier Museum, Tangasseri Lighthouse, Chinnakada Clock, Canals, Hedges, Walls)
    for (const obs of this.map.obstacles) {
      const mesh = createObstacleMesh3D(obs, this.map.id, this.textures, this.animHooks);
      if (mesh) this.scene.add(mesh);
    }

    // 4. Bridges
    for (const br of this.map.bridges) {
      this.scene.add(createBridgeMesh3D(br, this.textures));
    }

    // 5. Hiding Spots
    for (const spot of this.map.hidingSpots) {
      const vis = createHidingSpotMesh3D(spot, this.textures);
      this.scene.add(vis.group);
      this.hidingVisuals.set(spot.id, vis);
    }

    // 6. Hazards (Lamp Pools, Roosters, Mud Puddles, Dry Fronds)
    for (const hz of this.map.hazards) {
      if (hz.kind === 'LAMP_POOL') {
        const lampVis = createLampHazardMesh3D(hz, this.textures);
        this.scene.add(lampVis.group);
        this.lampVisuals.set(hz.id, lampVis);
      } else {
        const mesh = createHazardMesh3D(hz, this.textures, this.animHooks);
        if (mesh) this.scene.add(mesh);
      }
    }

    // 7. Compound Trees (Coconut Palms & Jackfruit trees)
    for (const palm of this.map.palms) {
      this.scene.add(createPalmTreeGroup(palm, this.animHooks));
    }

    // 8. Safe Base / KSWTD Boat Jetty / East Fort Heritage Arch / Punnamada Pavilion
    this.buildSafeBase3D();

    // 9. Flag Objective (Napier Grounds tall brass flagpole + Kowdiar Heritage Flag Stand)
    if (this.map.flagObjective) {
      this.buildFlagObjective3D();
    }

    // 10. Collectibles (Nilavilakku, Bonus Pearl/Chest, Elaneer Coconut, Pebbles)
    for (const col of this.map.collectibles) {
      const g = this.createCollectibleGroup(col.kind);
      g.position.set(col.x * WORLD_SCALE, 0, col.y * WORLD_SCALE);
      this.scene.add(g);
      this.collectibleGroups.set(col.id, g);
    }

    // 11. Brass Distraction Bells
    for (const bell of this.map.bells) {
      const bObj = this.createBellGroup();
      bObj.root.position.set(bell.x * WORLD_SCALE, 0, bell.y * WORLD_SCALE);
      this.scene.add(bObj.root);
      this.bellGroups.set(bell.id, bObj);
    }

    // 12. Iconic Old Trivandrum Memory Photo Pedestals
    for (const spot of getMemorySpotsForMap(this.map.id)) {
      const photoMeta = OLD_TRIVANDRUM_PHOTOS.find((p) => p.id === spot.photoId);
      const memObj = this.createMemoryPhotoSpotGroup(photoMeta?.era ?? 'Memory');
      memObj.root.position.set(spot.x * WORLD_SCALE, 0, spot.y * WORLD_SCALE);
      this.scene.add(memObj.root);
      this.memorySpotGroups.set(spot.id, {
        photoId: spot.photoId,
        framePivot: memObj.framePivot,
        ringMat: memObj.ringMat,
        printMat: memObj.printMat,
        labelSprite: memObj.labelSprite,
      });
    }
  }

  private buildSafeBase3D() {
    const sb = this.map.safeBase;
    const cx = (sb.x + sb.w * 0.5) * WORLD_SCALE;
    const cz = (sb.y + sb.h * 0.5) * WORLD_SCALE;
    const w = sb.w * WORLD_SCALE;
    const d = sb.h * WORLD_SCALE;

    const g = new THREE.Group();
    g.position.set(cx, 0, cz);

    const woodMat = new THREE.MeshStandardMaterial({ map: this.textures.woodColor, roughness: 0.48 });
    const stoneMat = new THREE.MeshStandardMaterial({ map: this.textures.stoneColor, roughness: 0.72 });
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.25, metalness: 0.85 });

    if (this.map.id === 'kollam-ashtamudi') {
      // Wooden KSWTD Boat Jetty deck + red/cream Kerala passenger ferry bow moored beside it!
      const deck = new THREE.Mesh(new THREE.BoxGeometry(w, 0.24, d), woodMat);
      deck.position.y = 0.12;
      deck.receiveShadow = true;
      g.add(deck);
      for (const px of [-w * 0.42, 0, w * 0.42]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 1.35, 6), woodMat);
        post.position.set(px, 0.75, -d * 0.42);
        post.castShadow = true;
        g.add(post);
      }
      const ferryHull = new THREE.Mesh(
        new THREE.BoxGeometry(3.4, 0.55, 1.15),
        new THREE.MeshStandardMaterial({ color: 0x0f766e, roughness: 0.45 }),
      );
      ferryHull.position.set(0, 0.28, -d * 0.88);
      g.add(ferryHull);
      const cabin = new THREE.Mesh(
        new THREE.BoxGeometry(2.2, 0.65, 0.92),
        new THREE.MeshStandardMaterial({ color: 0xf5efe6, roughness: 0.72 }),
      );
      cabin.position.set(0, 0.85, -d * 0.88);
      g.add(cabin);
    } else if (this.map.id === 'backwater-kadavu') {
      // Ornate Punnamada Ferry Pavilion (timber jetty terrace, 4 carved teak pillars, pitched canopy & brass lanterns)
      const plinth = new THREE.Mesh(new THREE.BoxGeometry(w + 0.4, 0.22, d + 0.4), stoneMat);
      plinth.position.y = 0.11;
      plinth.receiveShadow = true;
      const deck = new THREE.Mesh(new THREE.BoxGeometry(w * 0.94, 0.16, d * 0.94), woodMat);
      deck.position.y = 0.28;
      deck.receiveShadow = true;
      g.add(plinth, deck);

      const lanternGlowMat = new THREE.MeshStandardMaterial({
        color: 0xfef08a,
        emissive: 0xf59e0b,
        emissiveIntensity: 1.9,
        roughness: 0.2,
      });
      for (const px of [-w * 0.36, w * 0.36]) {
        for (const pz of [-d * 0.34, d * 0.34]) {
          const post = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 2.25, 8), woodMat);
          post.position.set(px, 1.45, pz);
          post.castShadow = true;
          g.add(post);
          const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), lanternGlowMat);
          lantern.position.set(px, 2.12, pz);
          g.add(lantern);
        }
      }
      const canopy = new THREE.Mesh(
        new THREE.ConeGeometry(Math.max(w, d) * 0.66, 1.18, 4),
        new THREE.MeshStandardMaterial({ map: this.textures.roofColor, roughness: 0.58 }),
      );
      canopy.rotation.y = Math.PI * 0.25;
      canopy.position.y = 3.12;
      canopy.castShadow = true;
      const finial = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.44, 8), brassMat);
      finial.position.y = 3.88;
      g.add(canopy, finial);

      // Small moored Alappuzha country boat beside pavilion edge
      const boat = new THREE.Group();
      const boatHull = new THREE.Mesh(
        new THREE.BoxGeometry(2.6, 0.26, 0.68),
        new THREE.MeshStandardMaterial({ color: 0x3b2112, roughness: 0.52 }),
      );
      boatHull.position.y = 0.18;
      const boatCanopy = new THREE.Mesh(
        new THREE.CylinderGeometry(0.36, 0.36, 1.25, 8, 1, false, 0, Math.PI),
        new THREE.MeshStandardMaterial({ color: 0xb99153, roughness: 0.86 }),
      );
      boatCanopy.rotation.z = Math.PI * 0.5;
      boatCanopy.rotation.y = Math.PI * 0.5;
      boatCanopy.position.y = 0.36;
      boat.add(boatHull, boatCanopy);
      boat.position.set(-w * 0.66, 0.04, 0);
      boat.rotation.y = Math.PI * 0.5;
      g.add(boat);
    } else {
      // Trivandrum East Fort Granite Heritage Archway & Streetlamp Columns
      const brickMat = new THREE.MeshStandardMaterial({ color: 0x9b3b24, roughness: 0.72 });
      const lanternMat = new THREE.MeshStandardMaterial({
        color: 0xfef08a,
        emissive: 0xf59e0b,
        emissiveIntensity: 1.7,
        roughness: 0.2,
      });
      const pad = new THREE.Mesh(new THREE.BoxGeometry(w, 0.18, d), stoneMat);
      pad.position.y = 0.09;
      pad.receiveShadow = true;
      g.add(pad);
      for (const sx of [-w * 0.4, w * 0.4]) {
        const col = new THREE.Mesh(new THREE.BoxGeometry(0.42, 2.35, 0.42), brickMat);
        col.position.set(sx, 1.18, 0);
        col.castShadow = true;
        g.add(col);
        const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 0.35, 8), stoneMat);
        cap.position.set(sx, 2.48, 0);
        g.add(cap);
        const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), lanternMat);
        lamp.position.set(sx, 2.74, 0);
        g.add(lamp);
      }
      const lintel = new THREE.Mesh(
        new THREE.BoxGeometry(w * 0.94, 0.36, 0.48),
        new THREE.MeshStandardMaterial({ map: this.textures.roofColor, roughness: 0.58 }),
      );
      lintel.position.set(0, 2.36, 0);
      lintel.castShadow = true;
      const crest = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.42, 4), brassMat);
      crest.rotation.y = Math.PI * 0.25;
      crest.position.set(0, 2.75, 0);
      g.add(lintel, crest);
    }

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(Math.max(w, d) * 0.44, Math.max(w, d) * 0.52, 36),
      new THREE.MeshBasicMaterial({
        color: 0x34d399,
        transparent: true,
        opacity: 0.55,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    ring.rotation.x = -Math.PI * 0.5;
    ring.position.y = 0.06;
    g.add(ring);
    this.safeBaseRing = ring;

    const { sprite } = createTextSprite(sb.label, '#fde68a', 'rgba(15, 11, 8, 0.78)');
    sprite.position.set(0, 2.95, 0);
    g.add(sprite);

    this.scene.add(g);
  }

  private buildFlagObjective3D() {
    const fo = this.map.flagObjective!;
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.22, metalness: 0.88 });
    const stoneMat = new THREE.MeshStandardMaterial({ map: this.textures.stoneColor, roughness: 0.72 });
    const silkMat = new THREE.MeshStandardMaterial({
      color: 0xe11d48,
      emissive: 0x9f1239,
      emissiveIntensity: 0.35,
      roughness: 0.52,
      side: THREE.DoubleSide,
    });

    // 1. Pickup Flag Stand
    const pickup = new THREE.Group();
    pickup.position.set(fo.pickup.x * WORLD_SCALE, 0, fo.pickup.y * WORLD_SCALE);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.75, 0.32, 10), stoneMat);
    base.position.y = 0.16;
    base.castShadow = true;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 2.1, 8), brassMat);
    pole.position.y = 1.1;
    const banner = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.58, 0.05), silkMat);
    banner.position.set(0.48, 1.85, 0);
    pickup.add(base, pole, banner);
    const { sprite: pickupLbl } = createTextSprite('Trivandrum Flag', '#fda4af');
    pickupLbl.position.set(0, 2.65, 0);
    pickup.add(pickupLbl);
    this.scene.add(pickup);
    this.flagPickupGroup = pickup;

    // 2. Dropped Flag indicator (moves dynamically)
    const dropped = new THREE.Group();
    const dPole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 1.6, 8), brassMat);
    dPole.position.y = 0.8;
    const dCloth = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.5, 0.05), silkMat);
    dCloth.position.set(0.42, 1.35, 0);
    dropped.add(dPole, dCloth);
    dropped.visible = false;
    this.scene.add(dropped);
    this.flagDroppedGroup = dropped;

    // 3. Tall Napier Grounds Heritage Flagpole
    const hoist = new THREE.Group();
    hoist.position.set(fo.hoistPole.x * WORLD_SCALE, 0, fo.hoistPole.y * WORLD_SCALE);
    const kBase1 = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.1, 0.38, 8), stoneMat);
    kBase1.position.y = 0.19;
    kBase1.castShadow = true;
    const kBase2 = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.78, 0.32, 8), stoneMat);
    kBase2.position.y = 0.54;
    const mastPole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.15, 5.4, 10), brassMat);
    mastPole.position.y = 3.2;
    mastPole.castShadow = true;
    const crossBar = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.25, 6), brassMat);
    crossBar.rotation.z = Math.PI * 0.5;
    crossBar.position.y = 5.4;
    const topFinial = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 8), brassMat);
    topFinial.position.y = 5.95;

    const hoistedCloth = new THREE.Mesh(new THREE.PlaneGeometry(1.45, 0.82, 6, 2), silkMat);
    hoistedCloth.position.set(0.75, 5.25, 0);
    hoistedCloth.visible = false;
    this.flagHoistedCloth = hoistedCloth;

    const poleRing = new THREE.Mesh(
      new THREE.RingGeometry(1.15, 1.32, 28),
      new THREE.MeshBasicMaterial({
        color: 0xfbbf24,
        transparent: true,
        opacity: 0.5,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    poleRing.rotation.x = -Math.PI * 0.5;
    poleRing.position.y = 0.05;

    hoist.add(kBase1, kBase2, mastPole, crossBar, topFinial, hoistedCloth, poleRing);
    const { sprite: hoistLbl } = createTextSprite('Napier Mast', '#fde68a');
    hoistLbl.position.set(0, 6.45, 0);
    hoist.add(hoistLbl);
    this.scene.add(hoist);
  }

  private createCollectibleGroup(kind: RenderCollectibleDTO['kind']): THREE.Group {
    const g = new THREE.Group();
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.22, metalness: 0.88 });
    const glowMat = new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xf59e0b,
      emissiveIntensity: 2.0,
      roughness: 0.2,
    });

    if (kind === 'LAMP_CHECKPOINT') {
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.3, 0.14, 10), brassMat);
      base.position.y = 0.2;
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.55, 8), brassMat);
      stem.position.y = 0.52;
      const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.1, 0.14, 10), brassMat);
      bowl.position.y = 0.82;
      const flame = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), glowMat);
      flame.position.y = 0.98;
      g.add(base, stem, bowl, flame);
    } else if (kind === 'BONUS_TREASURE') {
      const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, 0.35, 8), brassMat);
      ped.position.y = 0.25;
      const pearl = new THREE.Mesh(
        new THREE.SphereGeometry(0.28, 12, 10),
        new THREE.MeshPhysicalMaterial({
          color: 0xe0f2fe,
          emissive: 0x38bdf8,
          emissiveIntensity: 0.45,
          roughness: 0.12,
          clearcoat: 1.0,
        }),
      );
      pearl.position.y = 0.65;
      g.add(ped, pearl);
    } else if (kind === 'ELANEER_BOOST') {
      const nut = new THREE.Mesh(
        new THREE.SphereGeometry(0.28, 10, 10),
        new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.45 }),
      );
      nut.scale.set(0.95, 1.15, 0.95);
      nut.position.y = 0.45;
      const cap = new THREE.Mesh(
        new THREE.CylinderGeometry(0.13, 0.15, 0.08, 8),
        new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.7 }),
      );
      cap.position.y = 0.74;
      const straw = new THREE.Mesh(
        new THREE.CylinderGeometry(0.025, 0.025, 0.32, 6),
        new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.35 }),
      );
      straw.position.set(0.06, 0.86, 0);
      straw.rotation.z = -0.3;
      g.add(nut, cap, straw);
    } else {
      // PEBBLE_PILE
      const stoneMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.65 });
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI * 2) / 4;
        const p = new THREE.Mesh(new THREE.DodecahedronGeometry(0.14, 0), stoneMat);
        p.position.set(Math.cos(a) * 0.16, 0.18 + (i === 3 ? 0.12 : 0), Math.sin(a) * 0.16);
        g.add(p);
      }
    }
    return g;
  }

  private createBellGroup() {
    const root = new THREE.Group();
    const stoneMat = new THREE.MeshStandardMaterial({ map: this.textures.stoneColor, roughness: 0.72 });
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.24, metalness: 0.88 });

    const leftPost = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.25, 0.16), stoneMat);
    leftPost.position.set(-0.42, 0.62, 0);
    const rightPost = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.25, 0.16), stoneMat);
    rightPost.position.set(0.42, 0.62, 0);
    const cross = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.18, 0.22), stoneMat);
    cross.position.set(0, 1.28, 0);
    const bellBody = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.28, 0.38, 12), brassMat);
    bellBody.position.set(0, 0.96, 0);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      transparent: true,
      opacity: 0.4,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.62, 24), ringMat);
    ring.rotation.x = -Math.PI * 0.5;
    ring.position.y = 0.04;
    root.add(leftPost, rightPost, cross, bellBody, ring);
    return { root, bellBody, ringMat };
  }

  private createMemoryPhotoSpotGroup(eraLabel: string) {
    const root = new THREE.Group();
    const stoneMat = new THREE.MeshStandardMaterial({
      map: this.textures.stoneColor,
      roughness: 0.78,
      metalness: 0.05,
    });
    const brassMat = new THREE.MeshStandardMaterial({
      color: 0xd97706,
      roughness: 0.24,
      metalness: 0.85,
    });
    const printMat = new THREE.MeshStandardMaterial({
      color: 0xfef3c7,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.65,
      roughness: 0.25,
      metalness: 0.1,
    });

    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.44, 0.18, 10), stoneMat);
    plinth.position.y = 0.09;
    plinth.castShadow = true;
    plinth.receiveShadow = true;

    const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.085, 0.62, 8), brassMat);
    stand.position.y = 0.48;

    const framePivot = new THREE.Group();
    framePivot.position.y = 1.08;

    const frameOuter = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.52, 0.08), brassMat);
    frameOuter.castShadow = true;
    const printFaceFront = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.39, 0.095), printMat);
    const frameCap = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.14, 4), brassMat);
    frameCap.rotation.y = Math.PI * 0.25;
    frameCap.position.y = 0.33;
    framePivot.add(frameOuter, printFaceFront, frameCap);

    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.65, 0.8, 28), ringMat);
    ring.rotation.x = -Math.PI * 0.5;
    ring.position.y = 0.04;

    const { sprite: labelSprite } = createTextSprite(`Photo · ${eraLabel}`, '#fde68a', 'rgba(20, 14, 10, 0.82)');
    labelSprite.position.set(0, 1.78, 0);

    root.add(plinth, stand, framePivot, ring, labelSprite);
    return { root, framePivot, ringMat, printMat, labelSprite };
  }

  private ensureVisionMesh(idx: number): THREE.Mesh {
    while (this.visionMeshes.length <= idx) {
      const geo = new THREE.BufferGeometry();
      const mat = new THREE.MeshBasicMaterial({
        color: 0xfbbf24,
        transparent: true,
        opacity: 0.22,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.y = 0.055;
      mesh.frustumCulled = false;
      this.scene.add(mesh);
      this.visionMeshes.push(mesh);
    }
    return this.visionMeshes[idx];
  }

  private updateVisionGeometry(mesh: THREE.Mesh, cone: RenderVisionConeDTO) {
    if (cone.poly.length < 3) {
      mesh.visible = false;
      return;
    }
    mesh.visible = true;
    const mat = mesh.material as THREE.MeshBasicMaterial;
    if (cone.state === 'ALERT') {
      mat.color.setHex(0xef4444);
      mat.opacity = 0.3;
    } else if (cone.state === 'SUSPICIOUS' || cone.state === 'SEARCHING') {
      mat.color.setHex(0xf97316);
      mat.opacity = 0.26;
    } else {
      mat.color.setHex(0xfbbf24);
      mat.opacity = 0.19;
    }

    const triCount = cone.poly.length - 1;
    const positions = new Float32Array(triCount * 9);
    const ox = cone.x * WORLD_SCALE;
    const oz = cone.y * WORLD_SCALE;
    for (let i = 0; i < triCount; i++) {
      const p1 = cone.poly[i];
      const p2 = cone.poly[i + 1];
      const base = i * 9;
      positions[base] = ox;
      positions[base + 1] = 0;
      positions[base + 2] = oz;
      positions[base + 3] = p1.x * WORLD_SCALE;
      positions[base + 4] = 0;
      positions[base + 5] = p1.y * WORLD_SCALE;
      positions[base + 6] = p2.x * WORLD_SCALE;
      positions[base + 7] = 0;
      positions[base + 8] = p2.y * WORLD_SCALE;
    }
    mesh.geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    mesh.geometry.computeVertexNormals();
  }

  public renderFrame(state: WorldRenderState, dt: number) {
    if (this.disposed || this.contextLost) return;

    // 1. Update atmospheric lighting, fog, weather & monsoon lightning strikes
    const weather = state.weatherState.current;
    const isMonsoon = state.difficulty === 'MONSOON';
    const flash = clamp(state.weatherState.lightningFlash ?? 0, 0, 1);
    const stormPulse =
      flash > 0 ? Math.min(1, flash * (0.68 + 0.32 * Math.abs(Math.sin(state.animTime * 42)))) : 0;

    if (weather === 'MONSOON_RAIN') {
      this.fog.color.setHex(0x131d28);
      this.fog.density = 0.011;
      (this.scene.background as THREE.Color).setHex(0x131d28);
      this.keyLight.intensity = 1.25;
      this.hemiLight.intensity = 0.85;
    } else if (weather === 'THICK_MIST') {
      this.fog.color.setHex(0x28363b);
      this.fog.density = 0.016;
      (this.scene.background as THREE.Color).setHex(0x28363b);
      this.keyLight.intensity = 1.05;
      this.hemiLight.intensity = 1.05;
    } else {
      this.fog.color.setHex(isMonsoon ? 0x181f29 : 0x1b1718);
      this.fog.density = isMonsoon ? 0.0088 : 0.0068;
      (this.scene.background as THREE.Color).copy(this.fog.color);
      this.keyLight.intensity = isMonsoon ? 1.55 : 2.05;
      this.hemiLight.intensity = 0.92;
    }

    if (stormPulse > 0.02) {
      this.fog.color.lerp(this._lightningTargetColor, stormPulse * 0.65);
      (this.scene.background as THREE.Color).copy(this.fog.color);
      this.fog.density *= 1 - stormPulse * 0.42;
      this.keyLight.intensity += stormPulse * 2.85;
      this.hemiLight.intensity += stormPulse * 1.45;
      this.keyLight.color.setHex(0xeef6ff);
    } else {
      this.keyLight.color.setHex(0xffdfb0);
    }

    // 2. Smooth 3/4 Elevated Isometric Perspective Camera (or Cinematic Trailer Camera)
    let targetX = state.camX * WORLD_SCALE + (state.shakeOffsetX ?? 0) * WORLD_SCALE;
    let targetZ = state.camY * WORLD_SCALE + (state.shakeOffsetY ?? 0) * WORLD_SCALE;

    if (state.cinematicCamera) {
      const cine = state.cinematicCamera;
      const nextFov = cine.fov ?? 44;
      if (Math.abs(this.camera.fov - nextFov) > 0.05) {
        this.camera.fov = nextFov;
        this.camera.updateProjectionMatrix();
      }
      const lookX = (cine.lookAtX ?? state.camX) * WORLD_SCALE + (state.shakeOffsetX ?? 0) * WORLD_SCALE;
      const lookZ = (cine.lookAtY ?? state.camY) * WORLD_SCALE + (state.shakeOffsetY ?? 0) * WORLD_SCALE;
      targetX = lookX;
      targetZ = lookZ;
      this.camera.position.set(
        lookX + (cine.offsetX ?? 0),
        cine.height ?? 14.5,
        lookZ + (cine.offsetZ ?? 13.5),
      );
      this.camera.lookAt(lookX, cine.lookAtHeight ?? 1.0, lookZ);
    } else {
      if (Math.abs(this.camera.fov - 42) > 0.05) {
        this.camera.fov = 42;
        this.camera.updateProjectionMatrix();
      }
      const viewW = this.fixedSize ? this.fixedSize.w : Math.max(1, this.container.clientWidth);
      const viewH = this.fixedSize ? this.fixedSize.h : Math.max(1, this.container.clientHeight);
      const zoomAdjust = clamp(960 / Math.min(viewW, viewH * 1.35), 0.78, 1.28);
      this.camera.position.set(
        targetX,
        21.5 * zoomAdjust,
        targetZ + 17.2 * zoomAdjust,
      );
      this.camera.lookAt(targetX, 0.7, targetZ - 0.6);
    }

    // Keep shadow frustum anchored tightly to visible area around camera target
    this.keyLight.position.set(targetX + 20, 32, targetZ + 22);
    this.keyLight.target.position.set(targetX, 0, targetZ);
    this.keyLight.target.updateMatrixWorld();

    // 3. Animate water ripples, backwater boats, lighthouse rotating beam, roosters, swaying palms
    this.textures.waterBump.offset.x = (state.animTime * 0.03) % 1;
    this.textures.waterBump.offset.y = (state.animTime * 0.014) % 1;
    for (const hook of this.animHooks) {
      hook.update(state.animTime, dt);
    }

    // 4. Monsoon 3D rain streaks around camera
    if (weather === 'MONSOON_RAIN') {
      this.rainMesh.visible = true;
      for (let i = 0; i < this.rainCount; i++) {
        const drop = this.rainDrops[i];
        drop.y -= drop.speed * dt;
        drop.x -= 2.4 * dt;
        if (drop.y < 0) {
          drop.y = 18;
          drop.x = (Math.random() - 0.5) * 44;
          drop.z = (Math.random() - 0.5) * 34;
        }
        this._pos.set(targetX + drop.x, drop.y, targetZ + drop.z);
        this._quat.setFromEuler(new THREE.Euler(0, 0, 0.14));
        this._scale.set(1, 1, 1);
        this._mat4.compose(this._pos, this._quat, this._scale);
        this.rainMesh.setMatrixAt(i, this._mat4);
      }
      this.rainMesh.instanceMatrix.needsUpdate = true;
    } else {
      this.rainMesh.visible = false;
    }

    // 5. Hiding spot ring highlights, hinged chest lid animation & active stealth cover aura
    for (const spot of this.map.hidingSpots) {
      const vis = this.hidingVisuals.get(spot.id);
      if (!vis) continue;
      const mat = vis.ring.material as THREE.MeshBasicMaterial;
      const d = Math.hypot(state.viewerPos.x - spot.x, state.viewerPos.y - spot.y);
      const isNear = d <= spot.radius + state.hideRingRadius;
      const isCurrent = state.nearbyHidingSpotId === spot.id;
      mat.opacity = isCurrent
        ? 0.72 + Math.sin(state.animTime * 4.2) * 0.16
        : isNear
          ? 0.56
          : 0.18;
      mat.color.setHex(isCurrent ? 0x10b981 : isNear ? 0xfbbf24 : 0x34d399);

      vis.stealthAura.visible = isCurrent;
      if (isCurrent) {
        (vis.stealthAura.material as THREE.MeshBasicMaterial).opacity =
          0.2 + Math.sin(state.animTime * 3.6) * 0.08;
      }

      if (vis.lidPivot) {
        // Chest lid cracks invitingly open when Hider approaches, snaps tight shut when concealed inside!
        const targetRotX = isCurrent ? 0 : isNear ? -0.58 : -0.05;
        vis.lidPivot.rotation.x += (targetRotX - vis.lidPivot.rotation.x) * Math.min(1, dt * 10);
      }
    }

    // 5b. Dynamic Vilakku Lamps (Lit Light Pools vs Snuffed Shadow Zones vs Flash Blinding Bursts)
    const lampStateById = new Map<string, LampRuntimeState>();
    if (state.lamps) {
      for (const l of state.lamps) {
        lampStateById.set(l.id, l);
      }
    }
    for (const [id, lampVis] of this.lampVisuals.entries()) {
      const st = lampStateById.get(id);
      lampVis.syncState(st ? st.lit : true, st ? st.flashAnim : 0, state.animTime);
    }

    // 6. Safe base unlock glow
    if (this.safeBaseRing) {
      const mat = this.safeBaseRing.material as THREE.MeshBasicMaterial;
      mat.color.setHex(state.baseActive ? 0x34d399 : 0xf59e0b);
      mat.opacity = state.baseActive ? 0.55 + Math.sin(state.animTime * 4) * 0.2 : 0.25;
    }

    // 7. Flag Objective state sync
    if (state.flagState && this.map.flagObjective) {
      if (this.flagPickupGroup) {
        this.flagPickupGroup.visible = state.flagState.status === 'AT_PICKUP';
      }
      if (this.flagDroppedGroup) {
        this.flagDroppedGroup.visible = state.flagState.status === 'DROPPED';
        if (state.flagState.status === 'DROPPED') {
          this.flagDroppedGroup.position.set(
            state.flagState.x * WORLD_SCALE,
            0,
            state.flagState.y * WORLD_SCALE,
          );
        }
      }
      if (this.flagHoistedCloth) {
        this.flagHoistedCloth.visible = state.flagState.status === 'HOISTED';
        if (this.flagHoistedCloth.visible) {
          this.flagHoistedCloth.rotation.y = Math.sin(state.animTime * 4.5) * 0.22;
        }
      }
    }

    // 8. Box Hunt 3D boxes
    if (state.boxHuntState) {
      const activeBoxIds = new Set<string>();
      for (const b of state.boxHuntState.boxes) {
        if (b.x < -100) continue;
        activeBoxIds.add(b.id);
        let mesh = this.boxMeshes.get(b.id);
        if (!mesh) {
          mesh = new THREE.Group();
          const boxBody = new THREE.Mesh(
            new THREE.BoxGeometry(0.95, 0.65, 0.72),
            new THREE.MeshStandardMaterial({ map: this.textures.woodColor, roughness: 0.45 }),
          );
          boxBody.position.y = 0.32;
          boxBody.castShadow = true;
          const trim = new THREE.Mesh(
            new THREE.BoxGeometry(1.0, 0.1, 0.76),
            new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.25, metalness: 0.85 }),
          );
          trim.position.y = 0.62;
          mesh.add(boxBody, trim);
          this.scene.add(mesh);
          this.boxMeshes.set(b.id, mesh);
        }
        mesh.position.set(b.x * WORLD_SCALE, 0, b.y * WORLD_SCALE);
        mesh.visible = !b.found;
      }
      for (const [id, m] of this.boxMeshes.entries()) {
        if (!activeBoxIds.has(id)) {
          m.visible = false;
        }
      }
    }

    // 9. Collectibles bobbing & rotating
    for (const c of state.collectibles) {
      const g = this.collectibleGroups.get(c.id);
      if (!g) continue;
      g.visible = !c.collected;
      if (!c.collected) {
        g.position.y = Math.sin(state.animTime * 3.2 + c.x * 0.02) * 0.12;
        g.rotation.y = state.animTime * 1.4 + c.y * 0.01;
      }
    }

    // 10. Bells wobble & ready tint
    for (const bell of state.bells) {
      const bObj = this.bellGroups.get(bell.id);
      if (!bObj) continue;
      bObj.ringMat.color.setHex(bell.ready ? 0xfbbf24 : 0x78716c);
      bObj.ringMat.opacity = bell.ready ? 0.45 : 0.16;
      bObj.bellBody.rotation.z =
        bell.ringAnim > 0 ? Math.sin(state.animTime * 28) * 0.38 : 0;
    }

    // 10b. Old Trivandrum Memory Photo Pedestals
    const unlockedSet = new Set(state.unlockedPhotoIds ?? []);
    for (const [spotId, memObj] of this.memorySpotGroups.entries()) {
      const unlocked = unlockedSet.has(memObj.photoId);
      memObj.framePivot.rotation.y = state.animTime * (unlocked ? 0.45 : 1.25);
      memObj.framePivot.position.y =
        (unlocked ? 0.98 : 1.12) + Math.sin(state.animTime * 2.6 + spotId.length) * 0.08;
      memObj.ringMat.color.setHex(unlocked ? 0x34d399 : 0xfbbf24);
      memObj.ringMat.opacity = unlocked
        ? 0.22
        : 0.48 + Math.sin(state.animTime * 3.8) * 0.18;
      memObj.printMat.emissive.setHex(unlocked ? 0x10b981 : 0xf59e0b);
      memObj.printMat.emissiveIntensity = unlocked ? 0.25 : 0.72;
      memObj.labelSprite.visible = !unlocked;
    }

    // 11. Seeker Vision Cones
    for (let i = 0; i < state.visionCones.length; i++) {
      const mesh = this.ensureVisionMesh(i);
      this.updateVisionGeometry(mesh, state.visionCones[i]);
    }
    for (let i = state.visionCones.length; i < this.visionMeshes.length; i++) {
      this.visionMeshes[i].visible = false;
    }

    // 12. Animated Actors (Players, Bot Hiders, Seekers)
    const seenActors = new Set<string>();
    for (const a of state.actors) {
      if (a.caught) continue;
      if (a.hidden && !a.isSelf && state.selfRole === 'SEEKER') continue;
      if (a.invulnBlink) continue;

      seenActors.add(a.id);
      const sig = JSON.stringify(a.avatar ?? null);
      let entry = this.actorEntries.get(a.id);
      if (!entry || entry.role !== a.role || entry.avatarSig !== sig) {
        if (entry) {
          this.scene.remove(entry.rig.root);
        }
        const rig = createCharacterMesh3D(a.avatar, a.role, a.isSelf, this.textures);
        this.scene.add(rig.root);
        entry = { rig, role: a.role, avatarSig: sig, prevX: a.x, prevY: a.y };
        this.actorEntries.set(a.id, entry);
      }

      const rig = entry.rig;
      rig.root.visible = !(a.hidden && a.isSelf);
      rig.root.position.set(a.x * WORLD_SCALE, 0, a.y * WORLD_SCALE);
      rig.bodyGroup.rotation.y = Math.PI * 0.5 - a.angle;

      // Walk cycle vs idle
      const moveDist = Math.hypot(a.x - entry.prevX, a.y - entry.prevY);
      entry.prevX = a.x;
      entry.prevY = a.y;
      const isMoving = moveDist > 0.25 && !a.frozen && !(a.countingLeft && a.countingLeft > 0);
      const walkWave = isMoving ? Math.sin(state.animTime * (a.sneaking ? 10 : 15)) : 0;

      rig.leftLeg.rotation.x = walkWave * 0.55;
      rig.rightLeg.rotation.x = -walkWave * 0.55;
      rig.leftArm.rotation.x = -walkWave * 0.45;
      rig.rightArm.rotation.x = a.role === 'SEEKER' ? -0.45 + walkWave * 0.2 : walkWave * 0.45;
      rig.bodyGroup.position.y = isMoving ? Math.abs(Math.sin(state.animTime * 15)) * 0.06 : 0;

      rig.freezeGroup.visible = a.frozen;
      if (a.frozen) {
        rig.freezeGroup.rotation.y = state.animTime * 0.5;
      }
      rig.blindedGroup.visible = Boolean(a.blinded);
      if (a.blinded) {
        rig.blindedGroup.rotation.y = state.animTime * 4.2;
      }
      rig.carriedFlagGroup.visible = Boolean(a.carryingFlag && !a.hidden);
      rig.sneakRing.visible = Boolean(a.sneaking && a.isSelf && !a.frozen);
      rig.boostRing.visible = Boolean(a.speedBoost && a.isSelf);

      if (a.countingLeft && a.countingLeft > 0) {
        rig.updateLabel(`COUNTING ${Math.ceil(a.countingLeft)}`, '#fde68a');
      } else if (a.label) {
        rig.updateLabel(a.label, a.labelColor ?? '#ecfdf5');
      } else {
        rig.updateLabel('', '#ecfdf5');
      }
    }
    for (const [id, entry] of this.actorEntries.entries()) {
      entry.rig.root.visible = seenActors.has(id) && entry.rig.root.visible;
    }

    // 13. Thrown Pebbles
    for (let i = 0; i < state.pebbles.length; i++) {
      while (this.pebblePool.length <= i) {
        const rock = new THREE.Mesh(
          new THREE.DodecahedronGeometry(0.16, 0),
          new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.45 }),
        );
        const shadow = new THREE.Mesh(
          new THREE.CircleGeometry(0.16, 10),
          new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.35, depthWrite: false }),
        );
        shadow.rotation.x = -Math.PI * 0.5;
        shadow.position.y = 0.04;
        this.scene.add(rock, shadow);
        this.pebblePool.push({ rock, shadow });
      }
      const p = state.pebbles[i];
      const item = this.pebblePool[i];
      item.rock.visible = true;
      item.shadow.visible = true;
      item.rock.position.set(p.x * WORLD_SCALE, 0.22 + p.heightRatio * 1.9, p.y * WORLD_SCALE);
      item.shadow.position.set(p.x * WORLD_SCALE, 0.04, p.y * WORLD_SCALE);
    }
    for (let i = state.pebbles.length; i < this.pebblePool.length; i++) {
      this.pebblePool[i].rock.visible = false;
      this.pebblePool[i].shadow.visible = false;
    }

    // 14. Noise Ripples
    for (let i = 0; i < state.noiseRings.length; i++) {
      while (this.ringPool.length <= i) {
        const ring = new THREE.Mesh(
          new THREE.RingGeometry(0.86, 1.0, 32),
          new THREE.MeshBasicMaterial({
            color: 0xfbbf24,
            transparent: true,
            opacity: 0.8,
            side: THREE.DoubleSide,
            depthWrite: false,
          }),
        );
        ring.rotation.x = -Math.PI * 0.5;
        ring.position.y = 0.08;
        this.scene.add(ring);
        this.ringPool.push(ring);
      }
      const nr = state.noiseRings[i];
      const m = this.ringPool[i];
      m.visible = true;
      m.position.set(nr.x * WORLD_SCALE, 0.08, nr.y * WORLD_SCALE);
      const rMeters = Math.max(0.2, nr.radius * WORLD_SCALE);
      m.scale.set(rMeters, rMeters, 1);
      const mat = m.material as THREE.MeshBasicMaterial;
      mat.opacity = nr.alpha;
      mat.color.set(nr.color.startsWith('rgba') ? '#f59e0b' : nr.color);
    }
    for (let i = state.noiseRings.length; i < this.ringPool.length; i++) {
      this.ringPool[i].visible = false;
    }

    // 14b. Expanding Monsoon Puddle Water Ripples (3-wave concentric ripples + splash crown)
    const puddles = state.puddleRipples ?? [];
    for (let i = 0; i < puddles.length; i++) {
      while (this.puddleRipplePool.length <= i) {
        const outer = new THREE.Mesh(
          new THREE.RingGeometry(0.86, 1.0, 32),
          new THREE.MeshBasicMaterial({
            color: 0xbfe7ff,
            transparent: true,
            opacity: 0.78,
            side: THREE.DoubleSide,
            depthWrite: false,
          }),
        );
        outer.rotation.x = -Math.PI * 0.5;
        outer.position.y = 0.048;

        const mid = new THREE.Mesh(
          new THREE.RingGeometry(0.62, 0.75, 28),
          new THREE.MeshBasicMaterial({
            color: 0x7dd3fc,
            transparent: true,
            opacity: 0.65,
            side: THREE.DoubleSide,
            depthWrite: false,
          }),
        );
        mid.rotation.x = -Math.PI * 0.5;
        mid.position.y = 0.05;

        const inner = new THREE.Mesh(
          new THREE.RingGeometry(0.36, 0.48, 24),
          new THREE.MeshBasicMaterial({
            color: 0xe0f2fe,
            transparent: true,
            opacity: 0.58,
            side: THREE.DoubleSide,
            depthWrite: false,
          }),
        );
        inner.rotation.x = -Math.PI * 0.5;
        inner.position.y = 0.052;

        const crest = new THREE.Mesh(
          new THREE.CylinderGeometry(0.32, 0.48, 0.34, 20, 1, true),
          new THREE.MeshBasicMaterial({
            color: 0xe0f2fe,
            transparent: true,
            opacity: 0.5,
            side: THREE.DoubleSide,
            depthWrite: false,
          }),
        );
        crest.position.y = 0.19;

        this.scene.add(outer, mid, inner, crest);
        this.puddleRipplePool.push({ outer, mid, inner, crest });
      }
      const pr = puddles[i];
      const item = this.puddleRipplePool[i];
      const rMeters = Math.max(0.18, pr.radius * WORLD_SCALE);
      const px = pr.x * WORLD_SCALE;
      const pz = pr.y * WORLD_SCALE;

      item.outer.visible = true;
      item.outer.position.set(px, 0.048, pz);
      item.outer.scale.set(rMeters, rMeters, 1);
      (item.outer.material as THREE.MeshBasicMaterial).opacity = pr.alpha * (pr.soft ? 0.48 : 0.85);

      item.mid.visible = !pr.soft && pr.alpha > 0.12;
      item.mid.position.set(px, 0.05, pz);
      item.mid.scale.set(rMeters * 0.74, rMeters * 0.74, 1);
      (item.mid.material as THREE.MeshBasicMaterial).opacity = pr.alpha * 0.68;

      item.inner.visible = pr.alpha > 0.18;
      item.inner.position.set(px, 0.052, pz);
      item.inner.scale.set(rMeters * 0.46, rMeters * 0.46, 1);
      (item.inner.material as THREE.MeshBasicMaterial).opacity = pr.alpha * (pr.soft ? 0.36 : 0.62);

      const crestPhase = pr.alpha;
      item.crest.visible = !pr.soft && crestPhase > 0.48;
      if (item.crest.visible) {
        const crestH = (crestPhase - 0.48) * 1.9;
        item.crest.position.set(px, 0.05 + crestH * 0.2, pz);
        item.crest.scale.set(0.55 + (1 - crestPhase) * 1.4, Math.max(0.15, crestH), 0.55 + (1 - crestPhase) * 1.4);
        (item.crest.material as THREE.MeshBasicMaterial).opacity = (crestPhase - 0.48) * 0.9;
      }
    }
    for (let i = puddles.length; i < this.puddleRipplePool.length; i++) {
      this.puddleRipplePool[i].outer.visible = false;
      this.puddleRipplePool[i].mid.visible = false;
      this.puddleRipplePool[i].inner.visible = false;
      this.puddleRipplePool[i].crest.visible = false;
    }

    // 15. Muddy Footprints
    for (let i = 0; i < state.footprints.length; i++) {
      while (this.footprintPool.length <= i) {
        const fp = new THREE.Mesh(
          new THREE.CircleGeometry(0.2, 8),
          new THREE.MeshBasicMaterial({
            color: 0x3b2616,
            transparent: true,
            opacity: 0.5,
            depthWrite: false,
          }),
        );
        fp.rotation.x = -Math.PI * 0.5;
        fp.position.y = 0.035;
        this.scene.add(fp);
        this.footprintPool.push(fp);
      }
      const f = state.footprints[i];
      const m = this.footprintPool[i];
      m.visible = true;
      m.position.set(f.x * WORLD_SCALE, 0.035, f.y * WORLD_SCALE);
      (m.material as THREE.MeshBasicMaterial).opacity = f.alpha * 0.6;
    }
    for (let i = state.footprints.length; i < this.footprintPool.length; i++) {
      this.footprintPool[i].visible = false;
    }

    // 16. Particles
    for (let i = 0; i < state.particles.length; i++) {
      while (this.particlePool.length <= i) {
        const pt = new THREE.Mesh(
          new THREE.SphereGeometry(0.14, 6, 6),
          new THREE.MeshBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.8 }),
        );
        this.scene.add(pt);
        this.particlePool.push(pt);
      }
      const p = state.particles[i];
      const m = this.particlePool[i];
      m.visible = true;
      m.position.set(p.x * WORLD_SCALE, 0.35 + (1 - p.alpha) * 0.9, p.y * WORLD_SCALE);
      m.scale.setScalar(Math.max(0.3, p.size * 0.25));
      const mat = m.material as THREE.MeshBasicMaterial;
      mat.color.set(p.color);
      mat.opacity = p.alpha;
    }
    for (let i = state.particles.length; i < this.particlePool.length; i++) {
      this.particlePool[i].visible = false;
    }

    // 17. Team Ping Beacons
    for (let i = 0; i < state.teamPings.length; i++) {
      while (this.pingPool.length <= i) {
        const ring = new THREE.Mesh(
          new THREE.RingGeometry(0.9, 1.15, 28),
          new THREE.MeshBasicMaterial({
            color: 0x34d399,
            transparent: true,
            opacity: 0.8,
            side: THREE.DoubleSide,
            depthWrite: false,
          }),
        );
        ring.rotation.x = -Math.PI * 0.5;
        ring.position.y = 0.09;
        const lbl = createTextSprite('', '#34d399');
        this.scene.add(ring, lbl.sprite);
        this.pingPool.push({ ring, label: lbl.sprite, setLabel: lbl.setLabel });
      }
      const pg = state.teamPings[i];
      const item = this.pingPool[i];
      item.ring.visible = true;
      item.label.visible = true;
      item.ring.position.set(pg.x * WORLD_SCALE, 0.09, pg.y * WORLD_SCALE);
      const pulse = 1 + Math.sin(state.animTime * 6) * 0.18;
      item.ring.scale.set(pulse, pulse, 1);
      const rMat = item.ring.material as THREE.MeshBasicMaterial;
      rMat.color.set(pg.color);
      rMat.opacity = pg.alpha;
      item.label.position.set(pg.x * WORLD_SCALE, 2.5, pg.y * WORLD_SCALE);
      item.setLabel(pg.label, pg.color);
    }
    for (let i = state.teamPings.length; i < this.pingPool.length; i++) {
      this.pingPool[i].ring.visible = false;
      this.pingPool[i].label.visible = false;
    }

    // 18. Nearby Interactive World Prompt
    if (state.worldPrompt) {
      this.worldPromptSprite.sprite.position.set(
        state.worldPrompt.x * WORLD_SCALE,
        2.5,
        state.worldPrompt.y * WORLD_SCALE,
      );
      this.worldPromptSprite.setLabel(state.worldPrompt.text, state.worldPrompt.color);
    } else {
      this.worldPromptSprite.setLabel('', '#fef3c7');
    }

    this.renderer.render(this.scene, this.camera);
  }

  public dispose() {
    if (this.disposed) return;
    this.disposed = true;

    this.canvas.removeEventListener('webglcontextlost', this.onContextLostBound);
    this.canvas.removeEventListener('webglcontextrestored', this.onContextRestoredBound);

    this.scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.InstancedMesh) {
        obj.geometry?.dispose();
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) {
          m?.dispose();
        }
      } else if (obj instanceof THREE.Sprite) {
        obj.material?.map?.dispose();
        obj.material?.dispose();
      }
    });

    this.textures.dispose();
    this.envRenderTarget.dispose();
    this.pmremGenerator.dispose();
    this.renderer.dispose();
    if (this.canvas.parentElement === this.container) {
      this.container.removeChild(this.canvas);
    }
  }
}
