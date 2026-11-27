import { audioEngine } from './audio';
import { DEFAULT_AVATAR, botAvatarFromSeed } from './avatar';
import { getHidingCoverProfile } from './hidingCover';
import { getEscapeJettyUnlockSeconds } from './maps';
import { findGridPath } from './pathfinding';
import {
  clamp,
  computeVisionPolygon,
  dist,
  hasLineOfSight,
  lerpAngle,
  normalizeAngle,
  resolveCircleWorldCollision,
} from './raycast';
import type { ControlScheme } from './settings';
import { evaluatePlayerStealth } from './stealth';
import { detectGroundSurface } from './surfaces';
import { evaluateMapTasks } from './tasks';
import {
  RenderActorDTO,
  RenderVisionConeDTO,
  ThreeWorldRenderer,
  WorldRenderState,
} from './three/sceneEngine';
import {
  type MemorySpotPlacement,
  type OldTrivandrumPhoto,
  getMemorySpotsForMap,
  loadUnlockedMemories,
  unlockTrivandrumMemory,
} from './trivandrumMemories';
import {
  AvatarConfig,
  BoxHuntRuntimeState,
  Collectible,
  Difficulty,
  DistractionBell,
  FlagRuntimeState,
  GameModeType,
  HUDSnapshot,
  HidingSpot,
  LampRuntimeState,
  MapDefinition,
  ObstacleRect,
  PlayerRole,
  RoundResult,
  SeekerCountOption,
  SeekerRuntime,
  Vec2,
  WeatherRuntimeState,
} from './types';
import {
  WEATHER_PRESETS,
  advanceWeatherState,
  createInitialWeatherState,
  isPositionInOpenArea,
} from './weather';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
}

interface NoiseRing {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  life: number;
  maxLife: number;
  color: string;
}

interface ThrownPebble {
  startX: number;
  startY: number;
  targetX: number;
  targetY: number;
  progress: number;
  duration: number;
}

interface Footprint {
  x: number;
  y: number;
  angle: number;
  life: number;
  maxLife: number;
}

interface PuddleRipple {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  life: number;
  maxLife: number;
  soft: boolean;
}

interface BotHider {
  id: string;
  name: string;
  x: number;
  y: number;
  angle: number;
  caught: boolean;
  frozen: boolean;
  freezeCount: number;
  chancesLeft: number;
  invulnTimer: number;
  hiddenSpotId: string | null;
  hideTimer: number;
  targetCollectibleId: string | null;
  alerted: boolean;
  puddleCooldown?: number;
}

export interface EngineCallbacks {
  onHUDUpdate: (snapshot: HUDSnapshot) => void;
  onRoundEnd: (result: RoundResult) => void;
  onPauseRequested: () => void;
  onMemoryUnlocked?: (
    photo: OldTrivandrumPhoto,
    unlockedCount: number,
    totalCount: number,
  ) => void;
}

const SOLO_BOT_NAMES = ['Meenakshi', 'Appu', 'Kunju', 'Ammu'];

export class KeralaStealthEngine {
  private three: ThreeWorldRenderer;
  private canvas: HTMLCanvasElement;
  private map: MapDefinition;
  private difficulty: Difficulty;
  private playerRole: PlayerRole;
  private seekerCount: SeekerCountOption;
  private avatar: AvatarConfig;
  private callbacks: EngineCallbacks;

  private cancelNextFrame: (() => void) | null = null;
  private lastTimestamp = 0;
  private lastFrameDt = 0.016;
  private running = false;
  private paused = false;
  private finished = false;

  // Player state
  private playerPos: Vec2 = { x: 0, y: 0 };
  private playerAngle = -Math.PI / 2;
  private playerRadius = 14;
  private playerSquash = 1;
  private playerInvulnTimer = 0;
  private exitGraceLeft = 0;
  private hiddenSpot: HidingSpot | null = null;
  private usedHidingSpotIds = new Set<string>();
  private visitedZoneIds = new Set<string>();
  private inspectedSpotIds = new Set<string>();
  private bellsRung = 0;
  private pebblesThrown = 0;
  private elaneersUsed = 0;
  private roostersDisturbed = 0;
  private flagsReclaimed = 0;
  private playerFrozen = false;
  private playerFreezeCount = 0;
  private rescuesCount = 0;
  private teamPings: { x: number; y: number; life: number; maxLife: number; label: string; color: string }[] = [];
  private chancesLeft = 3;
  private maxChances = 3;
  private pebbles = 4;
  private mudTimer = 0;
  private speedBoostLeft = 0;
  private footprintSpawnTimer = 0;
  private roosterCooldowns = new Map<string, number>();

  private gameMode: GameModeType = 'CLASSIC_LAMPS';
  private headStartLeft = 5;
  private matchTimeLeft = 150;
  private lastCountdownWhole = 5;
  private weatherState: WeatherRuntimeState = createInitialWeatherState('DUSK');
  private escapeJettyAnnounced = false;
  private alertBanner: string | null = null;
  private alertBannerTimer = 0;

  private heldKeys = new Set<string>();
  private justPressedInteract = false;
  private justPressedPebble = false;
  private touchMoveVec: Vec2 = { x: 0, y: 0 };
  private pointerWorld: Vec2 | null = null;
  private controlScheme: ControlScheme = 'WASD_AND_ARROWS';
  private sneakToggleMode = false;
  private sneakToggledOn = false;
  private touchSneakActive = false;
  private moveSensitivity = 1.0;
  private aiPathCache = new Map<
    string,
    {
      goal: Vec2;
      waypoints: Vec2[];
      idx: number;
      refreshIn: number;
      lastPos: Vec2;
      stuckTime: number;
    }
  >();

  private visionBlockers: ObstacleRect[] = [];
  private collectibles: Collectible[] = [];
  private bells: DistractionBell[] = [];
  private lamps: LampRuntimeState[] = [];
  private seekers: SeekerRuntime[] = [];
  private botHiders: BotHider[] = [];
  private flagState: FlagRuntimeState | null = null;
  private boxHuntState: BoxHuntRuntimeState | null = null;
  private boxHideBotTargets: Vec2[] = [];
  private playerSeekerVisionPoly: Vec2[] = [];
  private particles: Particle[] = [];
  private noiseRings: NoiseRing[] = [];
  private puddleRipples: PuddleRipple[] = [];
  private playerPuddleCooldown = 0;
  private puddleAlertBannerCooldown = 0;
  private cicadaVegetationPoints: Vec2[] = [];
  private memorySpots: MemorySpotPlacement[] = [];
  private unlockedPhotoIds = new Set<string>();
  private thrownPebbles: ThrownPebble[] = [];
  private footprints: Footprint[] = [];

  private elapsedTime = 0;
  private alertsTriggered = 0;
  private hitstopTimer = 0;
  private shakeTime = 0;
  private shakeIntensity = 0;
  private hudSyncTimer = 0;
  private worldAnimTime = 0;

  private camX = 0;
  private camY = 0;

  private onKeyDownBound: (e: KeyboardEvent) => void;
  private onKeyUpBound: (e: KeyboardEvent) => void;
  private onBlurBound: () => void;
  private onPointerDownBound: (e: PointerEvent) => void;
  private onPointerMoveBound: (e: PointerEvent) => void;
  private onResizeBound: () => void;

  constructor(
    containerEl: HTMLElement,
    map: MapDefinition,
    difficulty: Difficulty,
    playerRole: PlayerRole,
    seekerCount: SeekerCountOption,
    callbacks: EngineCallbacks,
    avatar: AvatarConfig = DEFAULT_AVATAR,
  ) {
    this.map = map;
    this.difficulty = difficulty;
    this.playerRole = playerRole;
    this.seekerCount = seekerCount;
    this.callbacks = callbacks;
    this.avatar = avatar;

    this.three = new ThreeWorldRenderer(containerEl, map);
    this.canvas = this.three.getDomCanvas();

    this.onKeyDownBound = this.handleKeyDown.bind(this);
    this.onKeyUpBound = this.handleKeyUp.bind(this);
    this.onBlurBound = this.handleWindowBlur.bind(this);
    this.onPointerDownBound = this.handlePointerDown.bind(this);
    this.onPointerMoveBound = this.handlePointerMove.bind(this);
    this.onResizeBound = this.resizeCanvas.bind(this);

    this.initLevel();
    this.attachListeners();
    this.resizeCanvas();
  }

  private initLevel() {
    this.playerRadius = 14;
    this.playerSquash = 1;
    this.playerInvulnTimer = 0;
    this.exitGraceLeft = 0;
    this.hiddenSpot = null;
    this.usedHidingSpotIds.clear();
    this.visitedZoneIds.clear();
    this.inspectedSpotIds.clear();
    this.bellsRung = 0;
    this.pebblesThrown = 0;
    this.elaneersUsed = 0;
    this.roostersDisturbed = 0;
    this.flagsReclaimed = 0;
    this.playerFrozen = false;
    this.playerFreezeCount = 0;
    this.rescuesCount = 0;
    this.teamPings = [];
    const duskChances = this.map.difficultyTuning?.playerMaxChances ?? 3;
    this.maxChances = this.difficulty === 'MONSOON' ? Math.max(1, duskChances - 1) : duskChances;
    this.chancesLeft = this.maxChances;
    this.pebbles = this.map.startingPebbles;
    this.mudTimer = 0;
    this.speedBoostLeft = 0;
    this.footprintSpawnTimer = 0;
    this.roosterCooldowns.clear();

    this.gameMode = this.map.gameMode ?? 'CLASSIC_LAMPS';
    this.weatherState = createInitialWeatherState(this.difficulty);
    this.escapeJettyAnnounced = false;
    this.alertBanner = null;
    this.alertBannerTimer = 0;
    this.aiPathCache.clear();
    this.sneakToggledOn = false;
    this.headStartLeft = this.gameMode === 'BOX_HUNT' ? 0 : this.map.headStartSeconds;
    this.matchTimeLeft = this.map.matchDurationSeconds ?? 165;
    this.lastCountdownWhole = Math.ceil(this.headStartLeft);

    this.elapsedTime = 0;
    this.alertsTriggered = 0;
    this.hitstopTimer = 0;
    this.shakeTime = 0;
    this.shakeIntensity = 0;
    this.finished = false;

    this.visionBlockers = this.map.obstacles.filter((o) => o.blocksVision);
    this.collectibles = this.map.collectibles.map((c) => ({ ...c, collected: false }));
    this.bells = this.map.bells.map((b) => ({ ...b, cooldown: 0, ringAnim: 0 }));
    this.lamps = this.map.hazards
      .filter((hz) => hz.kind === 'LAMP_POOL')
      .map((hz) => ({
        id: hz.id,
        x: hz.x,
        y: hz.y,
        radius: hz.radius,
        lit: true,
        flashCooldown: 0,
        flashAnim: 0,
      }));
    this.cicadaVegetationPoints = [
      ...this.map.palms.map((p) => ({ x: p.x, y: p.y })),
      ...this.map.obstacles
        .filter((o) => (o.kind === 'HEDGE' && o.id !== 'cycle-stand-w') || o.id === 'heritage-banyan')
        .map((o) => ({ x: o.x + o.w * 0.5, y: o.y + o.h * 0.5 })),
      ...this.map.hidingSpots
        .filter((h) => h.kind === 'BANANA_GROVE')
        .map((h) => ({ x: h.x, y: h.y })),
    ];
    this.memorySpots = getMemorySpotsForMap(this.map.id);
    this.unlockedPhotoIds = new Set(Object.keys(loadUnlockedMemories()));
    this.flagState = this.map.flagObjective
      ? {
          status: 'AT_PICKUP',
          x: this.map.flagObjective.pickup.x,
          y: this.map.flagObjective.pickup.y,
          carrierId: null,
          carrierName: null,
          catchesUsed: 0,
          maxCatches: 2,
        }
      : null;

    if (this.gameMode === 'BOX_HUNT') {
      const cfg = this.map.boxHuntConfig ?? { totalBoxes: 4, hideSeconds: 120, findSeconds: 180 };
      const hideSeconds = this.playerRole === 'SEEKER' ? cfg.hideSeconds : 4;
      this.boxHuntState = {
        phase: 'HIDING_BOXES',
        phaseTimeLeft: hideSeconds,
        totalBoxes: cfg.totalBoxes,
        boxes: [],
      };
      this.boxHideBotTargets = this.generateRandomBoxLocations(cfg.totalBoxes);
      if (this.playerRole === 'SEEKER') {
        this.showAlertBanner('2-Min Hide Phase: Place 4 boxes anywhere on the map!', 6);
      } else {
        this.showAlertBanner('Seekers are hiding 4 treasure boxes in the backwaters...', 4);
      }
    } else {
      this.boxHuntState = null;
      this.boxHideBotTargets = [];
    }

    this.particles = [];
    this.noiseRings = [];
    this.puddleRipples = [];
    this.playerPuddleCooldown = 0;
    this.puddleAlertBannerCooldown = 0;
    this.thrownPebbles = [];
    this.footprints = [];

    const speedMult = this.difficulty === 'MONSOON' ? 1.14 : 1.0;
    const rangeMult = this.difficulty === 'MONSOON' ? 1.1 : 1.0;

    if (this.playerRole === 'HIDER') {
      this.playerPos = { ...this.map.playerSpawn };
      this.playerAngle = -Math.PI / 2;
      if (this.gameMode === 'FREEZE_TAG') {
        this.botHiders = SOLO_BOT_NAMES.map((name, idx) => {
          const a = (idx * Math.PI * 2) / SOLO_BOT_NAMES.length;
          const pos = resolveCircleWorldCollision(
            {
              x: this.map.playerSpawn.x + Math.cos(a) * 34,
              y: this.map.playerSpawn.y + Math.sin(a) * 34,
            },
            14,
            this.map.obstacles,
            this.map.bridges,
            this.map.width,
            this.map.height,
          );
          return {
            id: `bot-h-${idx}`,
            name,
            x: pos.x,
            y: pos.y,
            angle: -Math.PI / 2,
            caught: false,
            frozen: false,
            freezeCount: 0,
            chancesLeft: 1,
            invulnTimer: 0,
            hiddenSpotId: null,
            hideTimer: 0,
            targetCollectibleId: null,
            alerted: false,
          };
        });
        this.showAlertBanner(
          'Freeze Tag (4:00): Escape Seekers — touch frozen teammates (3rd freeze eliminates)!',
          6,
        );
      } else {
        this.botHiders = [];
      }

      const desiredSeekers = Math.max(1, this.seekerCount <= 0 ? this.map.seekers.length : Math.floor(this.seekerCount));
      this.seekers = Array.from({ length: desiredSeekers }, (_, slotIdx) => {
        const cfg = this.map.seekers[slotIdx % this.map.seekers.length];
        const startWp = Math.floor(slotIdx / this.map.seekers.length) % cfg.waypoints.length;
        const nextWp = (startWp + 1) % cfg.waypoints.length;
        const start = cfg.waypoints[startWp];
        const next = cfg.waypoints[nextWp] ?? start;
        const initAngle = Math.atan2(next.y - start.y, next.x - start.x);
        return {
          ...cfg,
          id: slotIdx < this.map.seekers.length ? cfg.id : `${cfg.id}-${slotIdx + 1}`,
          name: slotIdx < this.map.seekers.length ? cfg.name : `${cfg.name} #${slotIdx + 1}`,
          speed: cfg.speed * speedMult,
          visionRange: cfg.visionRange * rangeMult,
          x: start.x,
          y: start.y,
          angle: initAngle,
          targetAngle: initAngle,
          waypointIndex: nextWp,
          pauseTimer: 0,
          sweepPhase: 0,
          state: this.gameMode === 'BOX_HUNT' ? 'PATROL' : 'COUNTING',
          suspicion: 0,
          investigateTarget: null,
          searchTimer: 0,
          blindTimer: 0,
          visionPoly: [],
        };
      });
    } else {
      // Player is a Seeker!
      const s0 = this.map.seekers[0];
      const start = s0.waypoints[0];
      const next = s0.waypoints[1] ?? start;
      this.playerPos = { ...start };
      this.playerAngle = Math.atan2(next.y - start.y, next.x - start.x);

      const aiSeekerCount = Math.max(
        0,
        (this.seekerCount <= 0 ? this.map.seekers.length : Math.floor(this.seekerCount)) - 1,
      );
      this.seekers = Array.from({ length: aiSeekerCount }, (_, idx) => {
        const slotIdx = idx + 1;
        const cfg = this.map.seekers[slotIdx % this.map.seekers.length];
        const startWp = Math.floor(slotIdx / this.map.seekers.length) % cfg.waypoints.length;
        const nextWp = (startWp + 1) % cfg.waypoints.length;
        const st = cfg.waypoints[startWp];
        const nx = cfg.waypoints[nextWp] ?? st;
        const initAngle = Math.atan2(nx.y - st.y, nx.x - st.x);
        return {
          ...cfg,
          id: slotIdx < this.map.seekers.length ? cfg.id : `${cfg.id}-${slotIdx + 1}`,
          name: slotIdx < this.map.seekers.length ? cfg.name : `${cfg.name} #${slotIdx + 1}`,
          speed: cfg.speed * speedMult,
          visionRange: cfg.visionRange * rangeMult,
          x: st.x,
          y: st.y,
          angle: initAngle,
          targetAngle: initAngle,
          waypointIndex: nextWp,
          pauseTimer: 0,
          sweepPhase: 0,
          state: this.gameMode === 'BOX_HUNT' ? 'PATROL' : 'COUNTING',
          suspicion: 0,
          investigateTarget: null,
          searchTimer: 0,
          blindTimer: 0,
          visionPoly: [],
        };
      });

      // Spawn 4 AI Village Hiders
      this.botHiders = SOLO_BOT_NAMES.map((name, idx) => {
        const a = (idx * Math.PI * 2) / SOLO_BOT_NAMES.length;
        const pos = resolveCircleWorldCollision(
          {
            x: this.map.playerSpawn.x + Math.cos(a) * 26,
            y: this.map.playerSpawn.y + Math.sin(a) * 26,
          },
          14,
          this.map.obstacles,
          this.map.bridges,
          this.map.width,
          this.map.height,
        );
        return {
          id: `bot-h-${idx}`,
          name,
          x: pos.x,
          y: pos.y,
          angle: -Math.PI / 2,
          caught: false,
          frozen: false,
          freezeCount: 0,
          chancesLeft: this.difficulty === 'MONSOON' ? 1 : 2,
          invulnTimer: 0,
          hiddenSpotId: null,
          hideTimer: 0,
          targetCollectibleId: null,
          alerted: false,
        };
      });
      if (this.gameMode === 'FREEZE_TAG') {
        this.showAlertBanner(
          'Freeze Tag (10:00): Chase & freeze Hiders — 3 freezes eliminates a Hider!',
          6,
        );
      }
    }

    this.camX = this.playerPos.x;
    this.camY = this.playerPos.y;
    this.pushHUD(true);
  }

  private attachListeners() {
    window.addEventListener('keydown', this.onKeyDownBound);
    window.addEventListener('keyup', this.onKeyUpBound);
    window.addEventListener('blur', this.onBlurBound);
    window.addEventListener('resize', this.onResizeBound);
    this.canvas.addEventListener('pointerdown', this.onPointerDownBound);
    this.canvas.addEventListener('pointermove', this.onPointerMoveBound);
  }

  public destroy() {
    this.stop();
    audioEngine.stopAmbience();
    window.removeEventListener('keydown', this.onKeyDownBound);
    window.removeEventListener('keyup', this.onKeyUpBound);
    window.removeEventListener('blur', this.onBlurBound);
    window.removeEventListener('resize', this.onResizeBound);
    this.canvas.removeEventListener('pointerdown', this.onPointerDownBound);
    this.canvas.removeEventListener('pointermove', this.onPointerMoveBound);
    this.three.dispose();
  }

  private resizeCanvas() {
    this.three.resize();
  }

  public start() {
    if (this.running) return;
    this.running = true;
    this.paused = false;
    this.lastTimestamp = performance.now();
    audioEngine.startAmbience(this.map.id, this.difficulty);
    audioEngine.setWeather(this.weatherState.current);
    const tick = () => {
      if (!this.running) return;
      const now = performance.now();
      const rawDt = (now - this.lastTimestamp) / 1000;
      this.lastTimestamp = now;
      const dt = Math.min(Math.max(rawDt, 0), 0.05);
      this.lastFrameDt = dt;

      if (!this.paused && !this.finished) {
        this.update(dt);
      }
      this.render();
      this.cancelNextFrame = this.three.afterDraw(tick);
    };
    this.cancelNextFrame = this.three.afterDraw(tick);
  }

  public stop() {
    this.running = false;
    audioEngine.stopAmbience();
    if (this.cancelNextFrame) {
      this.cancelNextFrame();
      this.cancelNextFrame = null;
    }
  }

  public setPaused(paused: boolean) {
    this.paused = paused;
    audioEngine.setAmbiencePaused(paused);
    if (paused) {
      this.heldKeys.clear();
    } else {
      this.lastTimestamp = performance.now();
    }
  }

  public restart() {
    this.initLevel();
    this.paused = false;
    this.lastTimestamp = performance.now();
    audioEngine.startAmbience(this.map.id, this.difficulty);
  }

  public setTouchMove(dx: number, dy: number) {
    const sx = dx * this.moveSensitivity;
    const sy = dy * this.moveSensitivity;
    const mag = Math.hypot(sx, sy);
    if (mag > 1) {
      this.touchMoveVec = { x: sx / mag, y: sy / mag };
    } else {
      this.touchMoveVec = { x: sx, y: sy };
    }
  }

  public applyControlSettings(opts: {
    controlScheme: ControlScheme;
    sneakToggleMode: boolean;
    moveSensitivity: number;
  }) {
    this.controlScheme = opts.controlScheme;
    this.sneakToggleMode = opts.sneakToggleMode;
    this.moveSensitivity = Math.max(0.7, Math.min(1.35, opts.moveSensitivity));
    if (!opts.sneakToggleMode) {
      this.sneakToggledOn = false;
    }
  }

  private isSneakingActive(): boolean {
    if (this.touchSneakActive) return true;
    if (this.sneakToggleMode) return this.sneakToggledOn;
    return this.heldKeys.has('ShiftLeft') || this.heldKeys.has('ShiftRight');
  }

  private readMoveAxis(): Vec2 {
    let moveX = this.touchMoveVec.x;
    let moveY = this.touchMoveVec.y;
    const allowWASD = this.controlScheme !== 'ARROWS_ONLY';
    const allowArrows = this.controlScheme !== 'WASD_ONLY';
    if ((allowWASD && this.heldKeys.has('KeyW')) || (allowArrows && this.heldKeys.has('ArrowUp'))) {
      moveY -= 1;
    }
    if ((allowWASD && this.heldKeys.has('KeyS')) || (allowArrows && this.heldKeys.has('ArrowDown'))) {
      moveY += 1;
    }
    if ((allowWASD && this.heldKeys.has('KeyA')) || (allowArrows && this.heldKeys.has('ArrowLeft'))) {
      moveX -= 1;
    }
    if ((allowWASD && this.heldKeys.has('KeyD')) || (allowArrows && this.heldKeys.has('ArrowRight'))) {
      moveX += 1;
    }
    return { x: moveX, y: moveY };
  }

  private getSteeredTarget(actorId: string, pos: Vec2, goal: Vec2, dt: number): Vec2 {
    let entry = this.aiPathCache.get(actorId);
    if (!entry) {
      const waypoints = findGridPath(this.map, pos, goal);
      entry = {
        goal: { ...goal },
        waypoints,
        idx: 0,
        refreshIn: 0.35,
        lastPos: { ...pos },
        stuckTime: 0,
      };
      this.aiPathCache.set(actorId, entry);
    } else {
      entry.refreshIn -= dt;
      if (dist(pos, entry.lastPos) < 2.0) {
        entry.stuckTime += dt;
      } else {
        entry.stuckTime = 0;
        entry.lastPos = { ...pos };
      }

      if (
        entry.refreshIn <= 0 ||
        dist(entry.goal, goal) > 28 ||
        entry.stuckTime >= 0.55 ||
        entry.idx >= entry.waypoints.length
      ) {
        entry.goal = { ...goal };
        entry.waypoints = findGridPath(this.map, pos, goal);
        entry.idx = 0;
        entry.refreshIn = 0.35;
        entry.stuckTime = 0;
      }
    }

    while (entry.idx < entry.waypoints.length - 1 && dist(pos, entry.waypoints[entry.idx]) < 20) {
      entry.idx++;
    }
    return entry.waypoints[entry.idx] ?? goal;
  }

  public triggerInteract() {
    this.justPressedInteract = true;
  }

  public triggerPebble() {
    this.justPressedPebble = true;
  }

  public toggleSneakKey(active: boolean) {
    this.touchSneakActive = active;
  }

  public spawnTeamPing(x: number, y: number, label: string, color: string) {
    this.teamPings.push({ x, y, life: 4.5, maxLife: 4.5, label, color });
    if (this.playerRole === 'SEEKER' && this.seekers.length > 0 && this.headStartLeft <= 0) {
      const ally = this.seekers[0];
      ally.investigateTarget = { x, y };
      ally.searchTimer = 4.5;
    }
  }

  public triggerStartBoxHunt() {
    if (
      this.gameMode === 'BOX_HUNT' &&
      this.playerRole === 'SEEKER' &&
      this.boxHuntState?.phase === 'HIDING_BOXES' &&
      this.boxHuntState.boxes.length >= this.boxHuntState.totalBoxes
    ) {
      this.transitionToBoxFindPhase();
      this.pushHUD(true);
    }
  }

  private showAlertBanner(message: string, duration = 5.0) {
    this.alertBanner = message;
    this.alertBannerTimer = duration;
  }

  private validateBoxPlacement(pos: Vec2): string | null {
    if (!this.boxHuntState) return 'No active box hunt';
    if (pos.x < 45 || pos.x > this.map.width - 45 || pos.y < 45 || pos.y > this.map.height - 45) {
      return 'Move inside the compound away from boundary walls.';
    }
    if (dist(pos, this.map.playerSpawn) < 160) {
      return 'Cannot hide a box inside the Hider Punnamada Ferry Pavilion.';
    }
    for (const b of this.boxHuntState.boxes) {
      if (dist(pos, b) < 55) {
        return 'Place each box at least 55px apart.';
      }
    }
    const onBridge = this.map.bridges.some(
      (br) => pos.x >= br.x + 8 && pos.x <= br.x + br.w - 8 && pos.y >= br.y + 8 && pos.y <= br.y + br.h - 8,
    );
    for (const o of this.map.obstacles) {
      if (o.kind === 'WATER' && onBridge) continue;
      if (
        pos.x >= o.x - 16 &&
        pos.x <= o.x + o.w + 16 &&
        pos.y >= o.y - 16 &&
        pos.y <= o.y + o.h + 16
      ) {
        return 'Move onto clear ground away from buildings or water.';
      }
    }
    return null;
  }

  private generateRandomBoxLocations(totalBoxes: number): Vec2[] {
    const anchors: Vec2[] = [
      { x: 650, y: 245 },
      { x: 1245, y: 745 },
      { x: 1960, y: 265 },
      { x: 1995, y: 1290 },
      { x: 645, y: 1295 },
      { x: 245, y: 420 },
      { x: 1580, y: 1345 },
      { x: 1475, y: 215 },
    ];
    const picked: Vec2[] = [];
    // Shuffle anchors slightly and jitter
    const pool = [...anchors].sort(() => Math.random() - 0.5);
    for (const base of pool) {
      if (picked.length >= totalBoxes) break;
      const candidate = {
        x: clamp(base.x + (Math.random() - 0.5) * 90, 60, this.map.width - 60),
        y: clamp(base.y + (Math.random() - 0.5) * 90, 60, this.map.height - 60),
      };
      const resolved = resolveCircleWorldCollision(
        candidate,
        18,
        this.map.obstacles,
        this.map.bridges,
        this.map.width,
        this.map.height,
      );
      if (
        dist(resolved, this.map.playerSpawn) >= 165 &&
        picked.every((p) => dist(p, resolved) >= 85)
      ) {
        picked.push(resolved);
      }
    }
    while (picked.length < totalBoxes) {
      const fb = anchors[picked.length % anchors.length];
      picked.push({ ...fb });
    }
    return picked;
  }

  private placeBoxAt(pos: Vec2, actorId: string, actorName: string): boolean {
    if (!this.boxHuntState || this.boxHuntState.phase !== 'HIDING_BOXES') return false;
    if (this.boxHuntState.boxes.length >= this.boxHuntState.totalBoxes) return false;
    const err = this.validateBoxPlacement(pos);
    if (err) {
      if (actorId === 'player') {
        this.showAlertBanner(err, 2.5);
      }
      return false;
    }

    const idx = this.boxHuntState.boxes.length + 1;
    this.boxHuntState.boxes.push({
      id: `box-${idx}`,
      x: pos.x,
      y: pos.y,
      placedById: actorId,
      placedByName: actorName,
      found: false,
      foundById: null,
      foundByName: null,
    });
    audioEngine.playBoxPlace();
    this.spawnParticles(pos.x, pos.y, '#fbbf24', 12, 85);

    if (this.boxHuntState.boxes.length >= this.boxHuntState.totalBoxes) {
      this.boxHuntState.phaseTimeLeft = Math.min(this.boxHuntState.phaseTimeLeft, 4);
      if (this.playerRole === 'SEEKER') {
        this.showAlertBanner('All 4 boxes hidden! Starting 3m Hunt...', 4);
      }
    }
    return true;
  }

  private transitionToBoxFindPhase() {
    if (!this.boxHuntState || this.boxHuntState.phase === 'FINDING_BOXES') return;
    const findSeconds = this.map.boxHuntConfig?.findSeconds ?? 180;
    this.boxHuntState.phase = 'FINDING_BOXES';
    this.boxHuntState.phaseTimeLeft = findSeconds;
    this.matchTimeLeft = findSeconds;
    for (const s of this.seekers) {
      if (s.state === 'COUNTING') s.state = 'PATROL';
    }
    audioEngine.playCountdownTick(true);
    this.showAlertBanner(
      this.playerRole === 'HIDER'
        ? '3-Min Hunt Started! Find all 4 hidden boxes!'
        : '3-Min Hunt Started! Guard your 4 boxes & catch Hiders!',
      5.5,
    );
  }

  private reclaimFlagFromCarrier(carrierName: string, byPos: Vec2) {
    if (!this.flagState || !this.map.flagObjective) return;
    const used = (this.flagState.catchesUsed ?? 0) + 1;
    const maxC = this.flagState.maxCatches ?? 2;
    this.flagState.catchesUsed = used;
    this.flagState.maxCatches = maxC;
    this.flagState.status = 'AT_PICKUP';
    this.flagState.x = this.map.flagObjective.pickup.x;
    this.flagState.y = this.map.flagObjective.pickup.y;
    this.flagState.carrierId = null;
    this.flagState.carrierName = null;
    this.flagsReclaimed += 1;
    audioEngine.playFlagPickup();
    this.spawnParticles(byPos.x, byPos.y, '#fbbf24', 18, 120);
    this.showAlertBanner(
      `Flag caught from ${carrierName} (${used}/${maxC} catches used)! Back to Kowdiar Stand!`,
      5,
    );
  }

  private handleWindowBlur() {
    this.heldKeys.clear();
    this.touchMoveVec = { x: 0, y: 0 };
    this.sneakToggledOn = false;
    this.touchSneakActive = false;
  }

  private handleKeyDown(e: KeyboardEvent) {
    const active = document.activeElement;
    if (active instanceof HTMLInputElement || active instanceof HTMLTextAreaElement) {
      return;
    }
    audioEngine.unlock();
    if (e.code === 'Escape' || e.code === 'KeyP') {
      if (!this.finished) {
        e.preventDefault();
        this.callbacks.onPauseRequested();
      }
      return;
    }
    if (this.paused || this.finished) return;

    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
      if (this.sneakToggleMode) {
        if (!e.repeat) {
          this.sneakToggledOn = !this.sneakToggledOn;
        }
      } else {
        this.heldKeys.add(e.code);
      }
    } else {
      const movementKeys = [
        'KeyW',
        'KeyA',
        'KeyS',
        'KeyD',
        'ArrowUp',
        'ArrowDown',
        'ArrowLeft',
        'ArrowRight',
      ];
      if (movementKeys.includes(e.code)) {
        if (e.code.startsWith('Arrow')) e.preventDefault();
        this.heldKeys.add(e.code);
      }
    }
    if ((e.code === 'Space' || e.code === 'KeyE') && !e.repeat) {
      e.preventDefault();
      this.justPressedInteract = true;
    }
    if (e.code === 'KeyF' && !e.repeat) {
      e.preventDefault();
      this.justPressedPebble = true;
    }
  }

  private handleKeyUp(e: KeyboardEvent) {
    this.heldKeys.delete(e.code);
  }

  private screenToWorld(clientX: number, clientY: number): Vec2 {
    const hit = this.three.screenToWorld(clientX, clientY);
    if (hit) return hit;
    const rect = this.canvas.getBoundingClientRect();
    const cx = this.getClampedCamX(rect.width);
    const cy = this.getClampedCamY(rect.height);
    return {
      x: clientX - rect.left + cx - rect.width * 0.5,
      y: clientY - rect.top + cy - rect.height * 0.5,
    };
  }

  private handlePointerMove(e: PointerEvent) {
    this.pointerWorld = this.screenToWorld(e.clientX, e.clientY);
  }

  private handlePointerDown(e: PointerEvent) {
    audioEngine.unlock();
    if (this.paused || this.finished) return;

    const worldPos = this.screenToWorld(e.clientX, e.clientY);
    this.pointerWorld = worldPos;

    if (e.pointerType === 'touch') {
      if (this.playerRole === 'HIDER') {
        if (this.hiddenSpot && dist(worldPos, this.hiddenSpot) <= this.hiddenSpot.radius + 58) {
          this.justPressedInteract = true;
          return;
        }
        const nearSpot = this.findNearestHidingSpot();
        if (nearSpot && dist(worldPos, nearSpot) <= nearSpot.radius + 52) {
          this.justPressedInteract = true;
          return;
        }
        const nearBell = this.bells.find(
          (b) => b.cooldown <= 0 && dist(this.playerPos, b) <= 46 && dist(worldPos, b) <= 56,
        );
        if (nearBell) {
          this.justPressedInteract = true;
          return;
        }
        const nearLamp = this.lamps.find(
          (l) => dist(this.playerPos, l) <= 56 && dist(worldPos, l) <= 64,
        );
        if (nearLamp) {
          this.justPressedInteract = true;
          return;
        }
        if (this.gameMode === 'FREEZE_TAG') {
          const frozenMate = this.botHiders.find(
            (b) => b.frozen && !b.caught && dist(this.playerPos, b) <= 52 && dist(worldPos, b) <= 58,
          );
          if (frozenMate) {
            this.justPressedInteract = true;
            return;
          }
        }
        if (!this.hiddenSpot && !this.playerFrozen && this.pebbles > 0) {
          this.justPressedPebble = true;
        }
      } else {
        this.justPressedInteract = true;
      }
      return;
    }

    if (e.button === 0) {
      if (this.playerRole === 'HIDER') {
        const nearSpot = this.findNearestHidingSpot();
        const nearLamp = this.lamps.find(
          (l) => dist(this.playerPos, l) <= 56 && dist(worldPos, l) <= 54,
        );
        if (this.hiddenSpot && dist(worldPos, this.hiddenSpot) <= this.hiddenSpot.radius + 36) {
          this.justPressedInteract = true;
        } else if (!this.hiddenSpot && nearLamp) {
          this.justPressedInteract = true;
        } else if (!this.hiddenSpot && nearSpot && dist(worldPos, nearSpot) <= nearSpot.radius + 32) {
          this.justPressedInteract = true;
        } else {
          this.justPressedPebble = true;
        }
      } else {
        this.justPressedInteract = true;
      }
    }
  }

  private getClampedCamX(viewW: number): number {
    if (viewW >= this.map.width) return this.map.width * 0.5;
    return clamp(this.camX, viewW * 0.5, this.map.width - viewW * 0.5);
  }

  private getClampedCamY(viewH: number): number {
    if (viewH >= this.map.height) return this.map.height * 0.5;
    return clamp(this.camY, viewH * 0.5, this.map.height - viewH * 0.5);
  }

  private emitNoise(x: number, y: number, radius: number, color = 'rgba(245, 158, 11, 0.7)') {
    this.noiseRings.push({
      x,
      y,
      radius: 10,
      maxRadius: radius,
      life: 0.68,
      maxLife: 0.68,
      color,
    });

    const isPuddleReveal = color === '#38bdf8';
    let alertedAny = false;
    for (const s of this.seekers) {
      if (s.state === 'COUNTING' || s.blindTimer > 0) continue;
      if (dist({ x, y }, s) <= radius) {
        alertedAny = true;
        if (s.state !== 'ALERT') {
          s.state = isPuddleReveal && dist({ x, y }, s) <= 155 ? 'ALERT' : 'SUSPICIOUS';
          s.suspicion = Math.max(s.suspicion, isPuddleReveal ? 0.78 : 0.55);
          s.investigateTarget = { x, y };
          s.searchTimer = isPuddleReveal ? 5.5 : 4.2;
        } else if (isPuddleReveal) {
          s.investigateTarget = { x, y };
        }
      }
    }

    // Monsoon puddle splash echoes carry across quiet night compounds to draw the nearest Seeker
    if (isPuddleReveal && !alertedAny) {
      let nearestSeeker: SeekerRuntime | null = null;
      let bestDist = 920;
      for (const s of this.seekers) {
        if (s.state === 'COUNTING' || s.blindTimer > 0) continue;
        const dS = dist({ x, y }, s);
        if (dS < bestDist) {
          bestDist = dS;
          nearestSeeker = s;
        }
      }
      if (nearestSeeker && nearestSeeker.state !== 'ALERT') {
        nearestSeeker.state = 'SUSPICIOUS';
        nearestSeeker.suspicion = Math.max(nearestSeeker.suspicion, 0.68);
        nearestSeeker.investigateTarget = { x, y };
        nearestSeeker.searchTimer = 5.5;
      }
    }
  }

  private triggerMonsoonPuddleRipple(
    x: number,
    y: number,
    actorName: string,
    quiet: boolean,
    actorRole: PlayerRole,
    isLocalPlayer: boolean,
  ) {
    this.puddleRipples.push({
      x,
      y,
      radius: 8,
      maxRadius: quiet ? 36 : 86,
      life: quiet ? 0.58 : 0.92,
      maxLife: quiet ? 0.58 : 0.92,
      soft: quiet,
    });

    if (!quiet) {
      this.puddleRipples.push({
        x,
        y,
        radius: 5,
        maxRadius: 52,
        life: 0.54,
        maxLife: 0.54,
        soft: true,
      });
      this.spawnParticles(x, y, '#bae6fd', 7, 84);
    }

    audioEngine.playPuddleSplash(quiet);

    if (!quiet && actorRole === 'HIDER') {
      const alertRadius = this.weatherState.current === 'MONSOON_RAIN' ? 560 : 480;
      this.emitNoise(x, y, alertRadius, '#38bdf8');
      this.teamPings.push({
        x,
        y,
        life: 4.0,
        maxLife: 4.0,
        label: isLocalPlayer ? 'Splash! Position Revealed' : `Splash! ${actorName} Revealed`,
        color: '#38bdf8',
      });

      if (this.playerRole === 'SEEKER') {
        if (this.puddleAlertBannerCooldown <= 0) {
          this.puddleAlertBannerCooldown = 1.6;
          audioEngine.playPuddleSoundAlert(true);
        }
        this.showAlertBanner(
          `Puddle Alert! ${actorName}'s monsoon splash revealed their position!`,
          3.4,
        );
      } else if (isLocalPlayer && this.puddleAlertBannerCooldown <= 0) {
        this.puddleAlertBannerCooldown = 2.4;
        audioEngine.playPuddleSoundAlert(false);
        this.showAlertBanner(
          'Monsoon Puddle Splash! Sound alert revealed your position to Seekers!',
          3.2,
        );
      }
    }
  }

  private spawnParticles(x: number, y: number, color: string, count: number, speed = 90) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = (0.35 + Math.random() * 0.75) * speed;
      const life = 0.25 + Math.random() * 0.35;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        life,
        maxLife: life,
        size: 2.2 + Math.random() * 3,
        color,
      });
    }
  }

  private update(dt: number) {
    this.worldAnimTime += dt;

    if (this.shakeTime > 0) {
      this.shakeTime = Math.max(0, this.shakeTime - dt);
    }

    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      this.updateParticles(dt);
      return;
    }

    if (this.alertBannerTimer > 0) {
      this.alertBannerTimer = Math.max(0, this.alertBannerTimer - dt);
      if (this.alertBannerTimer <= 0) this.alertBanner = null;
    }

    // Dynamic weather progression across every map (+ lightning strikes on Trivandrum)
    const weatherUpdate = advanceWeatherState(
      this.weatherState,
      this.difficulty,
      dt,
      this.map.id === 'temple-agraharam',
    );
    this.weatherState = weatherUpdate.state;
    if (weatherUpdate.changed) {
      audioEngine.setWeather(this.weatherState.current);
      if (weatherUpdate.banner) {
        this.showAlertBanner(weatherUpdate.banner, 5.5);
      }
    }
    if (weatherUpdate.lightningStruck) {
      audioEngine.playThunderRoll();
      this.shakeTime = 0.24;
      this.shakeIntensity = 6.5;
      this.showAlertBanner('Lightning illuminates Trivandrum! Shadows briefly exposed!', 3.2);
    }

    if (this.gameMode === 'BOX_HUNT' && this.boxHuntState) {
      if (this.boxHuntState.phase === 'HIDING_BOXES') {
        this.boxHuntState.phaseTimeLeft = Math.max(0, this.boxHuntState.phaseTimeLeft - dt);
        this.matchTimeLeft = this.boxHuntState.phaseTimeLeft;

        // Solo Hider: AI Seekers place their 4 hidden boxes smoothly during the 4s countdown
        if (this.playerRole === 'HIDER') {
          const desiredPlaced = Math.min(
            this.boxHuntState.totalBoxes,
            Math.floor((4 - this.boxHuntState.phaseTimeLeft) * 1.1) + 1,
          );
          while (this.boxHuntState.boxes.length < desiredPlaced) {
            const target = this.boxHideBotTargets[this.boxHuntState.boxes.length];
            if (!target) break;
            this.placeBoxAt(target, 'ai-seeker', 'Kadavu Seeker');
          }
          if (this.boxHuntState.phaseTimeLeft <= 0) {
            while (this.boxHuntState.boxes.length < this.boxHuntState.totalBoxes) {
              const target =
                this.boxHideBotTargets[this.boxHuntState.boxes.length] ?? { x: 1245, y: 745 };
              this.placeBoxAt(target, 'ai-seeker', 'Kadavu Seeker');
            }
            this.transitionToBoxFindPhase();
          }
        } else {
          // Solo Seeker: wait for all 4 boxes within 2 minutes
          if (this.boxHuntState.phaseTimeLeft <= 0) {
            if (this.boxHuntState.boxes.length >= this.boxHuntState.totalBoxes) {
              this.transitionToBoxFindPhase();
            } else {
              this.finishRound(
                false,
                '2-minute Hide Phase ended before you hid all 4 boxes!',
              );
              return;
            }
          }
        }
      } else {
        // FINDING_BOXES (3 minutes)
        this.elapsedTime += dt;
        this.boxHuntState.phaseTimeLeft = Math.max(0, this.boxHuntState.phaseTimeLeft - dt);
        this.matchTimeLeft = this.boxHuntState.phaseTimeLeft;
        if (this.boxHuntState.phaseTimeLeft <= 0) {
          if (this.playerRole === 'SEEKER') {
            this.finishRound(true, '3 minutes ran out! You protected the hidden boxes.');
          } else {
            this.finishRound(false, '3 minutes expired before you found all 4 hidden boxes!');
          }
          return;
        }
      }
    } else if (this.headStartLeft > 0) {
      this.headStartLeft = Math.max(0, this.headStartLeft - dt);
      const whole = Math.ceil(this.headStartLeft);
      if (whole !== this.lastCountdownWhole) {
        this.lastCountdownWhole = whole;
        if (whole > 0) {
          audioEngine.playCountdownTick(false);
        } else {
          audioEngine.playCountdownTick(true);
          for (const s of this.seekers) s.state = 'PATROL';
        }
      }
    } else {
      this.elapsedTime += dt;
      if (
        this.gameMode === 'HIDE_SURVIVAL' &&
        !this.escapeJettyAnnounced &&
        this.elapsedTime >= getEscapeJettyUnlockSeconds(this.map)
      ) {
        this.escapeJettyAnnounced = true;
        this.showAlertBanner('Ashtamudi Escape Jetty is NOW OPEN in the North-East!', 5.5);
        audioEngine.playTempleBell();
      }
      if (
        this.gameMode === 'FLAG_HOIST' ||
        this.gameMode === 'HIDE_SURVIVAL' ||
        this.gameMode === 'FREEZE_TAG' ||
        this.playerRole === 'SEEKER'
      ) {
        this.matchTimeLeft = Math.max(0, this.matchTimeLeft - dt);
        if (this.matchTimeLeft <= 0) {
          if (this.gameMode === 'FREEZE_TAG') {
            if (this.playerRole === 'HIDER') {
              this.finishRound(
                true,
                '4 minutes survived! Unfrozen Hiders escaped the Seekers in Venice of the East!',
              );
            } else {
              this.finishRound(
                false,
                '4 minutes expired! Surviving Hiders escaped before everyone was frozen.',
              );
            }
          } else if (this.gameMode === 'FLAG_HOIST') {
            if (this.playerRole === 'SEEKER') {
              this.finishRound(true, '4 minutes ran out! You stopped the Trivandrum Flag hoist.');
            } else {
              this.finishRound(false, '4 minutes ran out before you hoisted the Trivandrum Flag!');
            }
          } else if (this.gameMode === 'HIDE_SURVIVAL') {
            if (this.playerRole === 'HIDER') {
              this.finishRound(true, '2:45 survived across Thangamudi! Victory!');
            } else {
              this.finishRound(false, 'Time ran out! Surviving Kollam Hiders outlasted you.');
            }
          } else {
            this.finishRound(false, 'Time ran out! Surviving Hiders outlasted you.');
          }
          return;
        }
      }
    }

    if (this.playerInvulnTimer > 0) this.playerInvulnTimer = Math.max(0, this.playerInvulnTimer - dt);
    if (this.exitGraceLeft > 0) this.exitGraceLeft = Math.max(0, this.exitGraceLeft - dt);
    if (this.mudTimer > 0) this.mudTimer = Math.max(0, this.mudTimer - dt);
    if (this.speedBoostLeft > 0) this.speedBoostLeft = Math.max(0, this.speedBoostLeft - dt);
    if (this.playerPuddleCooldown > 0) {
      this.playerPuddleCooldown = Math.max(0, this.playerPuddleCooldown - dt);
    }
    if (this.puddleAlertBannerCooldown > 0) {
      this.puddleAlertBannerCooldown = Math.max(0, this.puddleAlertBannerCooldown - dt);
    }

    for (const l of this.lamps) {
      if (l.flashCooldown > 0) l.flashCooldown = Math.max(0, l.flashCooldown - dt);
      if (l.flashAnim > 0) l.flashAnim = Math.max(0, l.flashAnim - dt * 1.45);
    }

    for (const [id, cd] of this.roosterCooldowns.entries()) {
      if (cd - dt <= 0) this.roosterCooldowns.delete(id);
      else this.roosterCooldowns.set(id, cd - dt);
    }

    if (this.justPressedInteract) {
      this.justPressedInteract = false;
      this.handleInteractAction();
    }
    if (this.justPressedPebble) {
      this.justPressedPebble = false;
      this.handlePebbleToss();
    }

    const sneaking = this.isSneakingActive();

    if (this.playerRole === 'HIDER') {
      this.updatePlayerAsHider(dt, sneaking);
      if (this.finished) return;
      if (this.gameMode === 'FREEZE_TAG' && this.botHiders.length > 0) {
        this.updateBotHiders(dt);
        if (this.finished) return;
      }
      const nearLamp = this.lamps.find((l) => dist(this.playerPos, l) <= l.radius);
      const inLightPool = Boolean(nearLamp && nearLamp.lit);
      const inShadowZone = Boolean(nearLamp && !nearLamp.lit);
      if (!(this.gameMode === 'BOX_HUNT' && this.boxHuntState?.phase === 'HIDING_BOXES')) {
        this.updateSeekers(dt, sneaking, inLightPool, inShadowZone);
      }
    } else {
      this.updatePlayerAsSeeker(dt);
      if (this.finished) return;
      this.updateBotHiders(dt);
      if (this.finished) return;
      this.updateSeekersAsTeammate(dt);
    }

    // Proximity-modulated nighttime cicada chorus near lush Kerala foliage
    if (this.cicadaVegetationPoints.length > 0) {
      let bestDist = Infinity;
      let bestDx = 0;
      for (const vp of this.cicadaVegetationPoints) {
        const dVeg = dist(this.playerPos, vp);
        if (dVeg < bestDist) {
          bestDist = dVeg;
          bestDx = vp.x - this.playerPos.x;
        }
      }
      const prox01 = clamp(1 - bestDist / 420, 0, 1);
      const pan = clamp(bestDx / 260, -0.8, 0.8);
      audioEngine.updateCicadaProximity(prox01, pan);
    }

    for (const bell of this.bells) {
      if (bell.cooldown > 0) bell.cooldown = Math.max(0, bell.cooldown - dt);
      if (bell.ringAnim > 0) bell.ringAnim = Math.max(0, bell.ringAnim - dt);
    }

    for (let i = this.thrownPebbles.length - 1; i >= 0; i--) {
      const p = this.thrownPebbles[i];
      p.progress += dt / p.duration;
      if (p.progress >= 1) {
        audioEngine.playPebbleClink();
        this.emitNoise(p.targetX, p.targetY, 315, 'rgba(226, 232, 240, 0.85)');
        this.spawnParticles(p.targetX, p.targetY, '#e2e8f0', 9, 85);
        this.thrownPebbles.splice(i, 1);
      }
    }

    for (let i = this.footprints.length - 1; i >= 0; i--) {
      this.footprints[i].life -= dt;
      if (this.footprints[i].life <= 0) this.footprints.splice(i, 1);
    }

    for (let i = this.noiseRings.length - 1; i >= 0; i--) {
      const r = this.noiseRings[i];
      r.life -= dt;
      r.radius = r.maxRadius * (1 - r.life / r.maxLife);
      if (r.life <= 0) this.noiseRings.splice(i, 1);
    }

    for (let i = this.puddleRipples.length - 1; i >= 0; i--) {
      const pr = this.puddleRipples[i];
      pr.life -= dt;
      pr.radius = pr.maxRadius * (1 - pr.life / pr.maxLife);
      if (pr.life <= 0) this.puddleRipples.splice(i, 1);
    }

    for (let i = this.teamPings.length - 1; i >= 0; i--) {
      this.teamPings[i].life -= dt;
      if (this.teamPings[i].life <= 0) this.teamPings.splice(i, 1);
    }

    this.updateParticles(dt);

    const camLerp = 1 - Math.exp(-8.5 * dt);
    this.camX += (this.playerPos.x - this.camX) * camLerp;
    this.camY += (this.playerPos.y - this.camY) * camLerp;

    this.hudSyncTimer -= dt;
    if (this.hudSyncTimer <= 0) {
      this.hudSyncTimer = 0.08;
      this.pushHUD(false);
    }
  }

  private updatePlayerAsHider(dt: number, sneaking: boolean) {
    if (this.playerFrozen) {
      this.playerSquash = 1;
      return;
    }

    const { x: moveX, y: moveY } = this.readMoveAxis();

    const mag = Math.hypot(moveX, moveY);
    if (this.hiddenSpot) {
      if (mag > 0.1) {
        this.playerAngle = lerpAngle(this.playerAngle, Math.atan2(moveY, moveX), dt * 10);
      }
    } else if (mag > 0.05) {
      const nx = moveX / Math.max(1, mag);
      const ny = moveY / Math.max(1, mag);
      const onMud = this.map.hazards.some(
        (hz) => hz.kind === 'MUD_PUDDLE' && dist(this.playerPos, hz) <= hz.radius,
      );
      let baseSpeed = sneaking ? 116 : 204;
      if (this.speedBoostLeft > 0 && !sneaking) baseSpeed *= 1.32;
      if (onMud) baseSpeed *= 0.72;
      if (
        this.speedBoostLeft <= 0 &&
        isPositionInOpenArea(this.playerPos, this.map, null)
      ) {
        baseSpeed *= this.weatherState.openAreaSpeedMult;
      }

      const nextPos = {
        x: this.playerPos.x + nx * baseSpeed * dt,
        y: this.playerPos.y + ny * baseSpeed * dt,
      };
      this.playerPos = resolveCircleWorldCollision(
        nextPos,
        this.playerRadius,
        this.map.obstacles,
        this.map.bridges,
        this.map.width,
        this.map.height,
      );
      this.playerAngle = lerpAngle(this.playerAngle, Math.atan2(ny, nx), dt * 14);
      this.playerSquash = 1 + Math.sin(this.worldAnimTime * (sneaking ? 10 : 17)) * 0.07;

      if (this.speedBoostLeft > 0 && Math.random() < dt * 14) {
        this.spawnParticles(this.playerPos.x, this.playerPos.y, '#6ee7b7', 1, 30);
      }

      const onFrond = this.map.hazards.some(
        (hz) => hz.kind === 'DRY_FRONDS' && dist(this.playerPos, hz) <= hz.radius,
      );
      const silentShadow = this.exitGraceLeft > 0;
      const surface = detectGroundSurface(this.map, this.playerPos);
      audioEngine.playFootstep(sneaking || silentShadow, surface);

      if (onFrond && !sneaking && !silentShadow && Math.random() < dt * 4.5) {
        this.emitNoise(this.playerPos.x, this.playerPos.y, 225, 'rgba(217, 119, 6, 0.75)');
        this.spawnParticles(this.playerPos.x, this.playerPos.y, '#b45309', 4, 55);
      }

      if (!sneaking && !silentShadow) {
        for (const hz of this.map.hazards) {
          if (
            hz.kind === 'ROOSTER_SPOT' &&
            !this.roosterCooldowns.has(hz.id) &&
            dist(this.playerPos, hz) <= hz.radius
          ) {
            this.roosterCooldowns.set(hz.id, 6.0);
            this.roostersDisturbed += 1;
            audioEngine.playRoosterAlert();
            this.emitNoise(hz.x, hz.y, 275, 'rgba(251, 146, 60, 0.9)');
            this.spawnParticles(hz.x, hz.y, '#f97316', 10, 90);
          }
        }
      }

      // Clamp Hider inside Ferry Staging Pavilion during Box Hunt Hide Phase
      if (this.gameMode === 'BOX_HUNT' && this.boxHuntState?.phase === 'HIDING_BOXES') {
        const dSpawn = dist(this.playerPos, this.map.playerSpawn);
        if (dSpawn > 120) {
          const a = Math.atan2(
            this.playerPos.y - this.map.playerSpawn.y,
            this.playerPos.x - this.map.playerSpawn.x,
          );
          this.playerPos = {
            x: this.map.playerSpawn.x + Math.cos(a) * 120,
            y: this.map.playerSpawn.y + Math.sin(a) * 120,
          };
        }
      }

      if (onMud) {
        this.mudTimer = 5.0;
        if (this.playerPuddleCooldown <= 0) {
          const quiet = sneaking || silentShadow;
          this.playerPuddleCooldown = quiet ? 0.45 : 0.34;
          this.triggerMonsoonPuddleRipple(
            this.playerPos.x,
            this.playerPos.y,
            'You',
            quiet,
            'HIDER',
            true,
          );
        }
      }
      if (this.mudTimer > 0 && !sneaking && !silentShadow) {
        this.footprintSpawnTimer -= dt;
        if (this.footprintSpawnTimer <= 0) {
          this.footprintSpawnTimer = 0.24;
          this.footprints.push({
            x: this.playerPos.x,
            y: this.playerPos.y,
            angle: this.playerAngle,
            life: 9.0,
            maxLife: 9.0,
          });
        }
      }
    } else {
      this.playerSquash += (1 - this.playerSquash) * Math.min(1, dt * 12);
    }

    for (const ch of this.map.challenges) {
      if (ch.role === 'HIDER' && ch.targetZones) {
        for (const z of ch.targetZones) {
          if (!this.visitedZoneIds.has(z.id) && dist(this.playerPos, z) <= z.radius) {
            this.visitedZoneIds.add(z.id);
          }
        }
      }
    }

    this.checkMemorySpotsDiscovery();

    for (const c of this.collectibles) {
      if (c.collected) continue;
      if (dist(this.playerPos, c) <= this.playerRadius + 20) {
        c.collected = true;
        if (c.kind === 'PEBBLE_PILE') {
          this.pebbles += 2;
          audioEngine.playPebbleClink();
          this.spawnParticles(c.x, c.y, '#cbd5e1', 10, 80);
        } else if (c.kind === 'ELANEER_BOOST') {
          this.speedBoostLeft = 6.0;
          this.elaneersUsed += 1;
          audioEngine.playSpeedBoost();
          this.spawnParticles(c.x, c.y, '#34d399', 14, 100);
        } else if (c.kind === 'BONUS_TREASURE') {
          audioEngine.playKeyCollect(true);
          this.spawnParticles(c.x, c.y, '#fbbf24', 18, 120);
        } else {
          audioEngine.playKeyCollect(false);
          this.spawnParticles(c.x, c.y, '#f59e0b', 16, 110);
        }
      }
    }

    // Freeze Tag: Touching any frozen teammate Hider immediately sets them free
    if (this.gameMode === 'FREEZE_TAG' && !this.hiddenSpot && !this.playerFrozen) {
      for (const mate of this.botHiders) {
        if (mate.frozen && !mate.caught && dist(this.playerPos, mate) <= 36) {
          mate.frozen = false;
          mate.invulnTimer = 2.0;
          this.rescuesCount += 1;
          audioEngine.playUnfreezeChime();
          this.spawnParticles(mate.x, mate.y, '#34d399', 16, 110);
          this.showAlertBanner(`You touched and unfroze ${mate.name}!`, 3.5);
        }
      }
    }

    // Box Hunt: Discover & open hidden boxes on close contact during FINDING_BOXES
    if (
      this.gameMode === 'BOX_HUNT' &&
      this.boxHuntState?.phase === 'FINDING_BOXES' &&
      !this.hiddenSpot
    ) {
      for (const box of this.boxHuntState.boxes) {
        if (!box.found && dist(this.playerPos, box) <= 30) {
          box.found = true;
          box.foundById = 'player';
          box.foundByName = 'You';
          audioEngine.playBoxFound();
          this.emitNoise(box.x, box.y, 200, 'rgba(52, 211, 153, 0.85)');
          this.spawnParticles(box.x, box.y, '#34d399', 18, 115);
        }
      }
      const foundCount = this.boxHuntState.boxes.filter((b) => b.found).length;
      if (foundCount >= this.boxHuntState.totalBoxes) {
        this.finishRound(true, 'Found all 4 hidden treasure boxes within 3 minutes!');
        return;
      }
    }

    // Flag Hoisting Objective (Trivandrum FLAG_HOIST)
    if (!this.hiddenSpot && this.flagState && this.map.flagObjective) {
      if (
        (this.flagState.status === 'AT_PICKUP' || this.flagState.status === 'DROPPED') &&
        dist(this.playerPos, this.flagState) <= 36
      ) {
        this.flagState.status = 'CARRIED';
        this.flagState.carrierId = 'player';
        this.flagState.carrierName = 'You';
        this.flagState.x = this.playerPos.x;
        this.flagState.y = this.playerPos.y;
        audioEngine.playFlagTakenAlert();
        this.showAlertBanner('FLAG TAKEN! Seekers alerted — race to Napier Grounds Flagpole!', 5.5);
        this.spawnParticles(this.playerPos.x, this.playerPos.y, '#fbbf24', 16, 110);
        for (const s of this.seekers) {
          if (s.state !== 'COUNTING') {
            if (s.state === 'PATROL') s.state = 'SUSPICIOUS';
            s.suspicion = Math.max(s.suspicion, 0.7);
            s.investigateTarget = { ...this.playerPos };
            s.searchTimer = 5.5;
          }
        }
      } else if (this.flagState.status === 'CARRIED' && this.flagState.carrierId === 'player') {
        this.flagState.x = this.playerPos.x;
        this.flagState.y = this.playerPos.y;
        const pole = this.map.flagObjective.hoistPole;
        if (dist(this.playerPos, pole) <= 46) {
          this.flagState.status = 'HOISTED';
          this.flagState.x = pole.x;
          this.flagState.y = pole.y;
          this.flagState.carrierId = null;
          this.flagState.carrierName = null;
          audioEngine.playFlagHoist();
          this.emitNoise(pole.x, pole.y, 260, 'rgba(251, 191, 36, 0.9)');
          this.spawnParticles(pole.x, pole.y, '#fbbf24', 26, 140);
          if (this.gameMode === 'FLAG_HOIST') {
            this.finishRound(true, 'Trivandrum Flag hoisted at Napier Mast! Victory!');
            return;
          }
        }
      }
    }

    if (this.gameMode === 'CLASSIC_LAMPS') {
      const total = this.collectibles.filter((c) => c.kind === 'LAMP_CHECKPOINT').length;
      const lit = this.collectibles.filter(
        (c) => c.kind === 'LAMP_CHECKPOINT' && c.collected,
      ).length;
      const flagOk = !this.map.flagObjective || this.flagState?.status === 'HOISTED';
      const g = this.map.safeBase;
      if (
        lit >= total &&
        flagOk &&
        !this.hiddenSpot &&
        this.playerPos.x >= g.x - 10 &&
        this.playerPos.x <= g.x + g.w + 10 &&
        this.playerPos.y >= g.y - 10 &&
        this.playerPos.y <= g.y + g.h + 18
      ) {
        this.finishRound(true, 'Thottu! You tagged the Home Base unseen.');
      }
    } else if (this.gameMode === 'HIDE_SURVIVAL') {
      const unlockAt = getEscapeJettyUnlockSeconds(this.map);
      const g = this.map.safeBase;
      if (
        this.elapsedTime >= unlockAt &&
        !this.hiddenSpot &&
        this.playerPos.x >= g.x - 10 &&
        this.playerPos.x <= g.x + g.w + 10 &&
        this.playerPos.y >= g.y - 10 &&
        this.playerPos.y <= g.y + g.h + 18
      ) {
        this.finishRound(true, 'Escaped via the Ashtamudi Jetty! Victory!');
      }
    }
  }

  private updatePlayerAsSeeker(dt: number) {
    if (this.headStartLeft > 0) {
      this.playerSeekerVisionPoly = [];
      return;
    }

    const { x: moveX, y: moveY } = this.readMoveAxis();

    const mag = Math.hypot(moveX, moveY);
    if (mag > 0.05) {
      const nx = moveX / Math.max(1, mag);
      const ny = moveY / Math.max(1, mag);
      const speed = this.difficulty === 'MONSOON' ? 222 : 212;
      this.playerPos = resolveCircleWorldCollision(
        { x: this.playerPos.x + nx * speed * dt, y: this.playerPos.y + ny * speed * dt },
        this.playerRadius,
        this.map.obstacles,
        this.map.bridges,
        this.map.width,
        this.map.height,
      );
      this.playerAngle = lerpAngle(this.playerAngle, Math.atan2(ny, nx), dt * 14);
      audioEngine.playFootstep(false, detectGroundSurface(this.map, this.playerPos));
      const onMud = this.map.hazards.some(
        (hz) => hz.kind === 'MUD_PUDDLE' && dist(this.playerPos, hz) <= hz.radius,
      );
      if (onMud && this.playerPuddleCooldown <= 0) {
        this.playerPuddleCooldown = 0.36;
        this.triggerMonsoonPuddleRipple(
          this.playerPos.x,
          this.playerPos.y,
          'You',
          true,
          'SEEKER',
          true,
        );
      }
    } else if (this.pointerWorld) {
      const targetA = Math.atan2(
        this.pointerWorld.y - this.playerPos.y,
        this.pointerWorld.x - this.playerPos.x,
      );
      this.playerAngle = lerpAngle(this.playerAngle, targetA, dt * 10);
    }

    for (const ch of this.map.challenges) {
      if (ch.role === 'SEEKER' && ch.targetZones) {
        for (const z of ch.targetZones) {
          if (!this.visitedZoneIds.has(z.id) && dist(this.playerPos, z) <= z.radius) {
            this.visitedZoneIds.add(z.id);
          }
        }
      }
    }

    this.checkMemorySpotsDiscovery();

    const isHidingBoxes =
      this.gameMode === 'BOX_HUNT' && this.boxHuntState?.phase === 'HIDING_BOXES';

    const visionRange = 265 * this.weatherState.seekerVisionMult;
    this.playerSeekerVisionPoly = isHidingBoxes
      ? []
      : computeVisionPolygon(
          this.playerPos,
          this.playerAngle,
          Math.PI * 0.48,
          visionRange,
          this.visionBlockers,
          this.map.width,
          this.map.height,
          32,
        );

    if (isHidingBoxes) return;

    // Spot & tag visible bot hiders
    for (const h of this.botHiders) {
      if (h.caught || h.frozen || h.hiddenSpotId || h.invulnTimer > 0) continue;
      const dH = dist(this.playerPos, h);
      if (dH <= visionRange) {
        const a = Math.atan2(h.y - this.playerPos.y, h.x - this.playerPos.x);
        if (Math.abs(normalizeAngle(a - this.playerAngle)) <= Math.PI * 0.25 || dH < 36) {
          if (hasLineOfSight(this.playerPos, h, this.visionBlockers)) {
            if (!h.alerted) {
              h.alerted = true;
              this.alertsTriggered += 1;
              audioEngine.playAlertSting();
            }
          }
        }
      }
      if (dH <= 28) {
        this.tagBotHider(h, this.playerPos);
      }
    }
  }

  private checkMemorySpotsDiscovery() {
    if (this.hiddenSpot || this.playerFrozen || this.memorySpots.length === 0) return;
    for (const spot of this.memorySpots) {
      if (this.unlockedPhotoIds.has(spot.photoId)) continue;
      if (dist(this.playerPos, spot) <= 48) {
        const res = unlockTrivandrumMemory(spot.photoId, this.map.id, spot.spotName);
        this.unlockedPhotoIds.add(spot.photoId);
        if (res.isNew && res.photo) {
          audioEngine.playMemoryUnlockChime();
          this.spawnParticles(spot.x, spot.y, '#fde68a', 20, 115);
          this.showAlertBanner(
            `Old Trivandrum Photo Unlocked: ${res.photo.title} (${res.unlockedCount}/${res.totalCount})`,
            4.8,
          );
          this.callbacks.onMemoryUnlocked?.(res.photo, res.unlockedCount, res.totalCount);
        }
      }
    }
  }

  private checkFreezeTagAllFrozen(): boolean {
    if (this.gameMode !== 'FREEZE_TAG') return false;
    const allBotsFrozenOrElim = this.botHiders.every((b) => b.caught || b.frozen);
    const playerFrozenOrOutOrSeeker =
      this.playerRole === 'HIDER' ? this.playerFrozen || this.playerFreezeCount >= 3 : true;
    return allBotsFrozenOrElim && playerFrozenOrOutOrSeeker;
  }

  private tagBotHider(h: BotHider, byPos: Vec2) {
    if (this.gameMode === 'FREEZE_TAG') {
      if (h.frozen || h.caught || h.invulnTimer > 0) return;
      h.freezeCount += 1;
      h.hiddenSpotId = null;
      h.alerted = false;

      if (h.freezeCount >= 3) {
        h.caught = true;
        h.frozen = false;
        audioEngine.playTagHit();
        this.hitstopTimer = 0.055;
        this.shakeTime = 0.18;
        this.shakeIntensity = 6;
        this.spawnParticles(h.x, h.y, '#ef4444', 22, 140);

        if (this.checkFreezeTagAllFrozen()) {
          this.finishRound(
            this.playerRole === 'SEEKER',
            this.playerRole === 'SEEKER'
              ? 'You froze & eliminated every Hider in Venice of the East!'
              : 'All Hiders were frozen or eliminated!',
          );
          return;
        }
        this.showAlertBanner(
          `${h.name} was frozen 3 times and ELIMINATED!`,
          4.2,
        );
        return;
      }

      h.frozen = true;
      audioEngine.playFreezeHit();
      this.hitstopTimer = 0.04;
      this.shakeTime = 0.14;
      this.shakeIntensity = 4;
      this.spawnParticles(h.x, h.y, '#38bdf8', 18, 120);

      if (this.checkFreezeTagAllFrozen()) {
        this.finishRound(
          this.playerRole === 'SEEKER',
          this.playerRole === 'SEEKER'
            ? 'You touched and froze every Hider in Venice of the East!'
            : 'All Hiders were frozen in place!',
        );
        return;
      }
      this.showAlertBanner(
        this.playerRole === 'HIDER'
          ? `${h.name} was frozen (${h.freezeCount}/3)! Touch them to set them free!`
          : `Froze ${h.name} (${h.freezeCount}/3)! 3rd freeze eliminates them!`,
        3.8,
      );
      return;
    }

    // In Trivandrum FLAG_HOIST: Seekers can catch the flag from a carrying Hider up to 2 times per match
    if (
      this.gameMode === 'FLAG_HOIST' &&
      this.flagState?.status === 'CARRIED' &&
      this.flagState.carrierId === h.id
    ) {
      const used = this.flagState.catchesUsed ?? 0;
      const maxC = this.flagState.maxCatches ?? 2;
      if (used >= maxC) {
        h.invulnTimer = 0.9;
        this.showAlertBanner(
          `${maxC}/${maxC} flag catches already used — Seekers can no longer catch the flag!`,
          3.4,
        );
        return;
      }
      this.reclaimFlagFromCarrier(h.name, byPos);
      audioEngine.playTagHit();
      this.hitstopTimer = 0.05;
      this.shakeTime = 0.16;
      this.shakeIntensity = 5;
      h.invulnTimer = 1.8;
      h.hiddenSpotId = null;
      const pushAngle = Math.atan2(h.y - byPos.y, h.x - byPos.x);
      const dash = resolveCircleWorldCollision(
        { x: h.x + Math.cos(pushAngle) * 62, y: h.y + Math.sin(pushAngle) * 62 },
        14,
        this.map.obstacles,
        this.map.bridges,
        this.map.width,
        this.map.height,
      );
      h.x = dash.x;
      h.y = dash.y;
      return;
    }

    h.chancesLeft -= 1;
    audioEngine.playTagHit();
    this.hitstopTimer = 0.05;
    this.shakeTime = 0.16;
    this.shakeIntensity = 5;
    this.spawnParticles(h.x, h.y, '#f87171', 16, 125);

    if (this.flagState?.status === 'CARRIED' && this.flagState.carrierId === h.id) {
      this.flagState.status = 'DROPPED';
      this.flagState.x = h.x;
      this.flagState.y = h.y;
      this.flagState.carrierId = null;
      this.flagState.carrierName = null;
    }

    if (h.chancesLeft <= 0) {
      h.caught = true;
      h.hiddenSpotId = null;
      const alive = this.botHiders.filter((b) => !b.caught).length;
      if (alive === 0) {
        this.finishRound(true, 'You caught every Hider in the compound!');
      }
      return;
    }

    h.invulnTimer = 1.6;
    h.hiddenSpotId = null;
    const pushAngle = Math.atan2(h.y - byPos.y, h.x - byPos.x);
    const dash = resolveCircleWorldCollision(
      { x: h.x + Math.cos(pushAngle) * 62, y: h.y + Math.sin(pushAngle) * 62 },
      14,
      this.map.obstacles,
      this.map.bridges,
      this.map.width,
      this.map.height,
    );
    h.x = dash.x;
    h.y = dash.y;
  }

  private updateBotHiders(dt: number) {
    const total = this.collectibles.filter((c) => c.kind === 'LAMP_CHECKPOINT').length;
    const lit = this.collectibles.filter(
      (c) => c.kind === 'LAMP_CHECKPOINT' && c.collected,
    ).length;
    const flagOk = !this.map.flagObjective || this.flagState?.status === 'HOISTED';
    const baseActive = lit >= total && flagOk;

    const isHidingBoxes =
      this.gameMode === 'BOX_HUNT' && this.boxHuntState?.phase === 'HIDING_BOXES';

    const allSeekers: Vec2[] =
      this.playerRole === 'SEEKER' ? [this.playerPos, ...this.seekers] : [...this.seekers];

    for (let idx = 0; idx < this.botHiders.length; idx++) {
      const h = this.botHiders[idx];
      if (h.caught || h.frozen) continue;
      if (h.invulnTimer > 0) h.invulnTimer = Math.max(0, h.invulnTimer - dt);
      if ((h.puddleCooldown ?? 0) > 0) h.puddleCooldown = Math.max(0, (h.puddleCooldown ?? 0) - dt);

      if (isHidingBoxes) {
        const a = this.worldAnimTime * 0.9 + idx * 1.5;
        h.x = this.map.playerSpawn.x + Math.cos(a) * 44;
        h.y = this.map.playerSpawn.y + Math.sin(a) * 34;
        h.angle = a + Math.PI * 0.5;
        continue;
      }

      const nearest = allSeekers.reduce<{ p: Vec2; d: number }>(
        (acc, p) => {
          const d = dist(h, p);
          return d < acc.d ? { p, d } : acc;
        },
        { p: allSeekers[0] ?? this.playerPos, d: Infinity },
      );

      // Freeze Tag: Unfrozen AI hiders automatically unfreeze any frozen teammate (player or bot) on contact
      if (this.gameMode === 'FREEZE_TAG' && !h.hiddenSpotId) {
        if (
          this.playerRole === 'HIDER' &&
          this.playerFrozen &&
          dist(h, this.playerPos) <= 36
        ) {
          this.playerFrozen = false;
          this.playerInvulnTimer = 2.2;
          audioEngine.playUnfreezeChime();
          this.spawnParticles(this.playerPos.x, this.playerPos.y, '#34d399', 16, 110);
          this.showAlertBanner(`${h.name} touched and unfroze you! Run!`, 3.5);
        }
        for (const other of this.botHiders) {
          if (other.id !== h.id && other.frozen && !other.caught && dist(h, other) <= 36) {
            other.frozen = false;
            other.invulnTimer = 2.0;
            audioEngine.playUnfreezeChime();
            this.spawnParticles(other.x, other.y, '#34d399', 14, 100);
          }
        }
      }

      if (h.hiddenSpotId) {
        h.hideTimer -= dt;
        const someoneFrozen =
          this.gameMode === 'FREEZE_TAG' &&
          ((this.playerRole === 'HIDER' && this.playerFrozen) ||
            this.botHiders.some((b) => b.frozen && !b.caught));
        if ((h.hideTimer <= 0 || someoneFrozen) && nearest.d > 190) {
          h.hiddenSpotId = null;
        }
        continue;
      }

      if (this.headStartLeft <= 0 && nearest.d < 220 && nearest.d > 80) {
        const spot = this.map.hidingSpots.find((sp) => dist(h, sp) < 110);
        if (spot) {
          if (this.flagState?.status === 'CARRIED' && this.flagState.carrierId === h.id) {
            this.flagState.status = 'DROPPED';
            this.flagState.x = h.x;
            this.flagState.y = h.y;
            this.flagState.carrierId = null;
            this.flagState.carrierName = null;
          }
          h.hiddenSpotId = spot.id;
          h.x = spot.x;
          h.y = spot.y;
          h.hideTimer = 2.8 + Math.random() * 2.2;
          continue;
        }
      }

      const isCarryingFlag =
        this.flagState?.status === 'CARRIED' && this.flagState.carrierId === h.id;
      const shouldSeekFlag =
        Boolean(this.map.flagObjective) &&
        Boolean(this.flagState) &&
        (this.flagState?.status === 'AT_PICKUP' || this.flagState?.status === 'DROPPED') &&
        idx % 2 === 0;

      let target: Vec2 = {
        x: this.map.safeBase.x + this.map.safeBase.w * 0.5,
        y: this.map.safeBase.y + this.map.safeBase.h * 0.5,
      };
      if (this.headStartLeft <= 0 && nearest.d < 185) {
        const awayA = Math.atan2(h.y - nearest.p.y, h.x - nearest.p.x);
        target = { x: h.x + Math.cos(awayA) * 140, y: h.y + Math.sin(awayA) * 140 };
      } else if (this.gameMode === 'FREEZE_TAG') {
        const frozenTargets: Vec2[] = [];
        if (this.playerRole === 'HIDER' && this.playerFrozen) {
          frozenTargets.push(this.playerPos);
        }
        for (const other of this.botHiders) {
          if (other.id !== h.id && other.frozen && !other.caught) {
            frozenTargets.push({ x: other.x, y: other.y });
          }
        }
        if (frozenTargets.length > 0) {
          target = frozenTargets.reduce((best, ft) =>
            dist(h, ft) < dist(h, best) ? ft : best,
          );
        } else {
          const roamSpot =
            this.map.hidingSpots[
              (idx * 7 + Math.floor(this.elapsedTime / 12)) % this.map.hidingSpots.length
            ];
          if (roamSpot) target = { x: roamSpot.x, y: roamSpot.y };
        }
      } else if (this.gameMode === 'BOX_HUNT' && this.boxHuntState?.phase === 'FINDING_BOXES') {
        const unfound = this.boxHuntState.boxes.filter((b) => !b.found);
        if (unfound.length > 0) {
          const pickedBox = unfound[idx % unfound.length];
          target = { x: pickedBox.x, y: pickedBox.y };
        }
      } else if (isCarryingFlag && this.map.flagObjective) {
        target = { ...this.map.flagObjective.hoistPole };
      } else if (shouldSeekFlag && this.flagState) {
        target = { x: this.flagState.x, y: this.flagState.y };
      } else if (this.gameMode === 'HIDE_SURVIVAL') {
        const unlockAt = getEscapeJettyUnlockSeconds(this.map);
        if (this.elapsedTime < unlockAt) {
          const spotTarget = this.map.hidingSpots[(idx * 9 + Math.floor(this.elapsedTime / 14)) % this.map.hidingSpots.length];
          if (spotTarget) target = { x: spotTarget.x, y: spotTarget.y };
        }
      } else if (lit < total) {
        const unlit = this.collectibles.filter(
          (c) => c.kind === 'LAMP_CHECKPOINT' && !c.collected,
        );
        if (unlit.length > 0) {
          if (!h.targetCollectibleId || this.collectibles.find((c) => c.id === h.targetCollectibleId)?.collected) {
            h.targetCollectibleId = unlit[Math.floor(Math.random() * unlit.length)].id;
          }
          const chosen = unlit.find((u) => u.id === h.targetCollectibleId) ?? unlit[0];
          target = { x: chosen.x, y: chosen.y };
        }
      } else if (!flagOk && this.flagState && this.map.flagObjective) {
        target =
          this.flagState.status === 'CARRIED'
            ? { ...this.map.flagObjective.hoistPole }
            : { x: this.flagState.x, y: this.flagState.y };
      }

      const steerTarget = this.getSteeredTarget(h.id, h, target, dt);
      const dx = steerTarget.x - h.x;
      const dy = steerTarget.y - h.y;
      const d = Math.hypot(dx, dy);
      if (d > 6) {
        let sp = 174;
        if (isPositionInOpenArea(h, this.map, null)) {
          sp *= this.weatherState.openAreaSpeedMult;
        }
        const nextPos = resolveCircleWorldCollision(
          { x: h.x + (dx / d) * sp * dt, y: h.y + (dy / d) * sp * dt },
          14,
          this.map.obstacles,
          this.map.bridges,
          this.map.width,
          this.map.height,
        );
        h.x = nextPos.x;
        h.y = nextPos.y;
        h.angle = lerpAngle(h.angle, Math.atan2(dy, dx), dt * 12);

        const onMud = this.map.hazards.some(
          (hz) => hz.kind === 'MUD_PUDDLE' && dist(h, hz) <= hz.radius,
        );
        if (onMud && (h.puddleCooldown ?? 0) <= 0) {
          const quiet = nearest.d > 140 && nearest.d < 225;
          h.puddleCooldown = quiet ? 0.55 : 0.42;
          this.triggerMonsoonPuddleRipple(h.x, h.y, h.name, quiet, 'HIDER', false);
        }

        const onFrond = this.map.hazards.some(
          (hz) => hz.kind === 'DRY_FRONDS' && dist(h, hz) <= hz.radius,
        );
        if (onFrond && Math.random() < dt * 2.5) {
          this.emitNoise(h.x, h.y, 225, 'rgba(217, 119, 6, 0.75)');
        }
      }

      if (this.gameMode === 'BOX_HUNT' && this.boxHuntState?.phase === 'FINDING_BOXES') {
        for (const box of this.boxHuntState.boxes) {
          if (!box.found && dist(h, box) <= 30) {
            box.found = true;
            box.foundById = h.id;
            box.foundByName = h.name;
            audioEngine.playBoxFound();
            this.spawnParticles(box.x, box.y, '#34d399', 16, 110);
          }
        }
        const foundCount = this.boxHuntState.boxes.filter((b) => b.found).length;
        if (foundCount >= this.boxHuntState.totalBoxes) {
          this.finishRound(
            false,
            `${h.name} found all 4 hidden treasure boxes within 3 minutes!`,
          );
          return;
        }
      }

      if (this.flagState && this.map.flagObjective) {
        if (
          (this.flagState.status === 'AT_PICKUP' || this.flagState.status === 'DROPPED') &&
          dist(h, this.flagState) <= 36
        ) {
          this.flagState.status = 'CARRIED';
          this.flagState.carrierId = h.id;
          this.flagState.carrierName = h.name;
          this.flagState.x = h.x;
          this.flagState.y = h.y;
          audioEngine.playFlagTakenAlert();
          this.showAlertBanner(
            `FLAG TAKEN by ${h.name}! Intercept & take the flag back!`,
            6,
          );
        } else if (this.flagState.status === 'CARRIED' && this.flagState.carrierId === h.id) {
          this.flagState.x = h.x;
          this.flagState.y = h.y;
          const pole = this.map.flagObjective.hoistPole;
          if (dist(h, pole) <= 46) {
            this.flagState.status = 'HOISTED';
            this.flagState.x = pole.x;
            this.flagState.y = pole.y;
            this.flagState.carrierId = null;
            this.flagState.carrierName = null;
            audioEngine.playFlagHoist();
            this.spawnParticles(pole.x, pole.y, '#fbbf24', 22, 130);
            if (this.gameMode === 'FLAG_HOIST') {
              this.finishRound(
                false,
                `${h.name} hoisted the Trivandrum Flag at Napier Mast!`,
              );
              return;
            }
          }
        }
      }

      for (const c of this.collectibles) {
        if (c.collected || c.kind !== 'LAMP_CHECKPOINT') continue;
        if (dist(h, c) <= 32) {
          c.collected = true;
          audioEngine.playKeyCollect(false);
          this.emitNoise(c.x, c.y, 210, 'rgba(251, 191, 36, 0.75)');
        }
      }

      if (this.gameMode === 'CLASSIC_LAMPS') {
        const g = this.map.safeBase;
        if (
          baseActive &&
          h.x >= g.x - 10 &&
          h.x <= g.x + g.w + 10 &&
          h.y >= g.y - 10 &&
          h.y <= g.y + g.h + 18
        ) {
          this.finishRound(false, `${h.name} lit the lamps and tagged Home Base before you!`);
          return;
        }
      } else if (this.gameMode === 'HIDE_SURVIVAL') {
        const unlockAt = getEscapeJettyUnlockSeconds(this.map);
        const g = this.map.safeBase;
        if (
          this.elapsedTime >= unlockAt &&
          h.x >= g.x - 10 &&
          h.x <= g.x + g.w + 10 &&
          h.y >= g.y - 10 &&
          h.y <= g.y + g.h + 18
        ) {
          this.finishRound(false, `${h.name} escaped through the Ashtamudi Jetty!`);
          return;
        }
      }
    }
  }

  private updateSeekersAsTeammate(dt: number) {
    const lightningReveal = (this.weatherState.lightningRevealLeft ?? 0) > 0;
    for (const s of this.seekers) {
      if (this.headStartLeft > 0) {
        s.state = 'COUNTING';
        s.visionPoly = [];
        continue;
      }
      if (s.blindTimer > 0) {
        s.blindTimer = Math.max(0, s.blindTimer - dt);
        s.visionPoly = [];
        s.angle = normalizeAngle(s.angle + dt * 3.8);
        continue;
      }
      const effRange =
        s.visionRange *
        this.weatherState.seekerVisionMult *
        (lightningReveal ? 1.22 : 1.0);
      let targetHider: BotHider | null = null;
      let bestD = Infinity;
      for (const h of this.botHiders) {
        if (h.caught || h.frozen || h.hiddenSpotId || h.invulnTimer > 0) continue;
        const dH = dist(s, h);
        if (dH <= effRange) {
          const a = Math.atan2(h.y - s.y, h.x - s.x);
          if (Math.abs(normalizeAngle(a - s.angle)) <= s.visionAngle * 0.5 || dH < 36) {
            if (hasLineOfSight(s, h, this.visionBlockers) && dH < bestD) {
              targetHider = h;
              bestD = dH;
            }
          }
        }
      }

      if (targetHider) {
        s.state = 'ALERT';
        s.investigateTarget = { x: targetHider.x, y: targetHider.y };
      } else if (s.state === 'ALERT') {
        s.state = 'PATROL';
        s.investigateTarget = null;
      }

      let moveTarget: Vec2 | null = null;
      let moveSpeed = s.speed;
      if (s.state === 'ALERT' && s.investigateTarget) {
        moveTarget = s.investigateTarget;
        moveSpeed = s.speed * 1.2;
      } else {
        const wp = s.waypoints[s.waypointIndex];
        if (dist(s, wp) < 12) {
          s.waypointIndex = (s.waypointIndex + 1) % s.waypoints.length;
        } else {
          moveTarget = wp;
        }
      }

      if (moveTarget) {
        const steerTarget = this.getSteeredTarget(s.id, s, moveTarget, dt);
        const dx = steerTarget.x - s.x;
        const dy = steerTarget.y - s.y;
        const d = Math.hypot(dx, dy);
        if (d > 1) {
          s.angle = lerpAngle(s.angle, Math.atan2(dy, dx), dt * 8.5);
          const nextPos = resolveCircleWorldCollision(
            { x: s.x + (dx / d) * moveSpeed * dt, y: s.y + (dy / d) * moveSpeed * dt },
            14,
            this.map.obstacles,
            this.map.bridges,
            this.map.width,
            this.map.height,
          );
          s.x = nextPos.x;
          s.y = nextPos.y;
          if (
            this.map.hazards.some((hz) => hz.kind === 'MUD_PUDDLE' && dist(s, hz) <= hz.radius) &&
            Math.random() < dt * 2.4
          ) {
            this.puddleRipples.push({
              x: s.x,
              y: s.y,
              radius: 7,
              maxRadius: 34,
              life: 0.55,
              maxLife: 0.55,
              soft: true,
            });
          }
        }
      }

      for (const h of this.botHiders) {
        if (h.caught || h.frozen || h.hiddenSpotId || h.invulnTimer > 0) continue;
        if (dist(s, h) <= 27) {
          this.tagBotHider(h, s);
          if (this.finished) return;
        }
      }

      s.visionPoly = computeVisionPolygon(
        { x: s.x, y: s.y },
        s.angle,
        s.visionAngle,
        effRange,
        this.visionBlockers,
        this.map.width,
        this.map.height,
        28,
      );
    }
  }

  private updateParticles(dt: number) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.92;
      p.vy *= 0.92;
      p.life -= dt;
      if (p.life <= 0) this.particles.splice(i, 1);
    }
  }

  private handleInteractAction() {
    if (this.playerRole === 'SEEKER') {
      if (this.headStartLeft > 0) return;

      if (this.gameMode === 'BOX_HUNT' && this.boxHuntState?.phase === 'HIDING_BOXES') {
        this.placeBoxAt(this.playerPos, 'player', 'You');
        this.pushHUD(true);
        return;
      }

      // In Trivandrum FLAG_HOIST, Seeker can directly catch the taken flag from the carrier (up to 2x per match)
      if (
        this.gameMode === 'FLAG_HOIST' &&
        this.flagState?.status === 'CARRIED' &&
        this.flagState.carrierId &&
        (this.flagState.catchesUsed ?? 0) < (this.flagState.maxCatches ?? 2)
      ) {
        const carrier = this.botHiders.find((b) => b.id === this.flagState?.carrierId && !b.caught);
        if (carrier && dist(this.playerPos, carrier) <= 56) {
          this.tagBotHider(carrier, this.playerPos);
          this.pushHUD(true);
          return;
        }
      }

      const spot = this.map.hidingSpots.find((sp) => dist(this.playerPos, sp) <= sp.radius + 32);
      if (spot) {
        this.inspectedSpotIds.add(spot.id);
        this.spawnParticles(spot.x, spot.y, '#fbbf24', 8, 70);
        for (const h of this.botHiders) {
          if (!h.caught && h.hiddenSpotId === spot.id) {
            h.hiddenSpotId = null;
            this.tagBotHider(h, this.playerPos);
          }
        }
      }
      for (const h of this.botHiders) {
        if (!h.caught && !h.frozen && !h.hiddenSpotId && h.invulnTimer <= 0 && dist(this.playerPos, h) <= 44) {
          this.tagBotHider(h, this.playerPos);
        }
      }
      const snuffedLamp = this.lamps.find(
        (l) => !l.lit && dist(this.playerPos, l) <= 56,
      );
      if (snuffedLamp) {
        snuffedLamp.lit = true;
        audioEngine.playVilakkuToggle(true, false);
        this.spawnParticles(snuffedLamp.x, snuffedLamp.y, '#fbbf24', 12, 75);
        this.showAlertBanner('Relit Vilakku — Light Pool restored!', 2.6);
        this.pushHUD(true);
      }
      return;
    }

    if (this.playerFrozen) return;

    if (this.gameMode === 'FREEZE_TAG') {
      const frozenMate = this.botHiders.find(
        (b) => b.frozen && !b.caught && dist(this.playerPos, b) <= 48,
      );
      if (frozenMate) {
        frozenMate.frozen = false;
        frozenMate.invulnTimer = 2.0;
        this.rescuesCount += 1;
        audioEngine.playUnfreezeChime();
        this.spawnParticles(frozenMate.x, frozenMate.y, '#34d399', 16, 110);
        this.showAlertBanner(`You touched and unfroze ${frozenMate.name}!`, 3.5);
        this.pushHUD(true);
        return;
      }
    }

    if (this.hiddenSpot) {
      const exitingSpot = this.hiddenSpot;
      const profile = getHidingCoverProfile(exitingSpot.kind);
      this.hiddenSpot = null;
      this.exitGraceLeft = profile.exitGraceSeconds;
      this.playerSquash = 1.15;
      audioEngine.playHideToggle(false, exitingSpot.kind);
      this.spawnParticles(this.playerPos.x, this.playerPos.y, '#34d399', 10, 65);
      this.pushHUD(true);
      return;
    }

    // Box Hunt: Hider opens nearby hidden box via Interact
    if (this.gameMode === 'BOX_HUNT' && this.boxHuntState?.phase === 'FINDING_BOXES') {
      const nearBox = this.boxHuntState.boxes.find(
        (b) => !b.found && dist(this.playerPos, b) <= 54,
      );
      if (nearBox) {
        nearBox.found = true;
        nearBox.foundById = 'player';
        nearBox.foundByName = 'You';
        audioEngine.playBoxFound();
        this.emitNoise(nearBox.x, nearBox.y, 200, 'rgba(52, 211, 153, 0.85)');
        this.spawnParticles(nearBox.x, nearBox.y, '#34d399', 18, 115);
        const foundCount = this.boxHuntState.boxes.filter((b) => b.found).length;
        if (foundCount >= this.boxHuntState.totalBoxes) {
          this.finishRound(true, 'Found all 4 hidden treasure boxes within 3 minutes!');
        } else {
          this.pushHUD(true);
        }
        return;
      }
    }

    const nearbyBell = this.bells.find(
      (b) => b.cooldown <= 0 && dist(this.playerPos, b) <= 46,
    );
    if (nearbyBell) {
      nearbyBell.cooldown = 6.5;
      nearbyBell.ringAnim = 1.2;
      this.bellsRung += 1;
      audioEngine.playTempleBell();
      this.emitNoise(nearbyBell.x, nearbyBell.y, 440, 'rgba(251, 191, 36, 0.9)');
      this.spawnParticles(nearbyBell.x, nearbyBell.y, '#fbbf24', 14, 95);
      this.shakeTime = 0.14;
      this.shakeIntensity = 3;
      this.pushHUD(true);
      return;
    }

    // Context-aware Traditional Kerala Lamp (Vilakku) toggle:
    // Lit -> Snuff to carve a stealth Shadow Zone; Snuffed -> Relight & Flash-Blind nearby Seekers!
    const nearLamp = this.lamps.find((l) => dist(this.playerPos, l) <= 56);
    if (nearLamp) {
      if (nearLamp.lit) {
        nearLamp.lit = false;
        audioEngine.playVilakkuToggle(false, false);
        this.spawnParticles(nearLamp.x, nearLamp.y, '#818cf8', 12, 75);
        this.showAlertBanner('Vilakku snuffed — Shadow Zone conceals you nearby!', 3.2);
      } else {
        nearLamp.lit = true;
        let blindedCount = 0;
        if (nearLamp.flashCooldown <= 0) {
          nearLamp.flashCooldown = 14.0;
          nearLamp.flashAnim = 1.0;
          for (const s of this.seekers) {
            if (s.state !== 'COUNTING' && dist(nearLamp, s) <= 235) {
              s.blindTimer = 4.2;
              s.state = 'PATROL';
              s.suspicion = 0;
              s.investigateTarget = null;
              s.visionPoly = [];
              blindedCount += 1;
              this.spawnParticles(s.x, s.y - 14, '#fef08a', 14, 95);
            }
          }
        }
        audioEngine.playVilakkuToggle(true, blindedCount > 0);
        this.spawnParticles(nearLamp.x, nearLamp.y, '#fef08a', 20, 125);
        if (blindedCount > 0) {
          this.shakeTime = 0.16;
          this.shakeIntensity = 4.5;
          this.showAlertBanner(
            `Vilakku Flare! ${blindedCount} Seeker${blindedCount > 1 ? 's' : ''} BLINDED for 4.2s!`,
            3.8,
          );
        } else {
          this.showAlertBanner('Vilakku relit!', 2.4);
        }
      }
      this.pushHUD(true);
      return;
    }

    const nearbySpot = this.findNearestHidingSpot();
    if (nearbySpot) {
      if (this.flagState?.status === 'CARRIED' && this.flagState.carrierId === 'player') {
        this.flagState.status = 'DROPPED';
        this.flagState.x = this.playerPos.x;
        this.flagState.y = this.playerPos.y;
        this.flagState.carrierId = null;
        this.flagState.carrierName = null;
      }
      const profile = getHidingCoverProfile(nearbySpot.kind);
      this.hiddenSpot = nearbySpot;
      this.usedHidingSpotIds.add(nearbySpot.id);
      this.playerPos = { x: nearbySpot.x, y: nearbySpot.y };
      this.mudTimer = 0;
      this.playerSquash = 0.82;
      for (const s of this.seekers) {
        s.suspicion *= profile.suspicionResetFactor;
        if (s.state === 'ALERT' && dist(s, nearbySpot) > 125) {
          s.state = 'SEARCHING';
          s.searchTimer = 2.6;
        }
      }
      audioEngine.playHideToggle(true, nearbySpot.kind);
      this.spawnParticles(nearbySpot.x, nearbySpot.y, '#10b981', 12, 65);
      this.pushHUD(true);
    }
  }

  private handlePebbleToss() {
    if (this.playerRole !== 'HIDER' || this.pebbles <= 0 || this.hiddenSpot || this.playerFrozen) return;
    this.pebbles -= 1;
    this.pebblesThrown += 1;

    let dirAngle = this.playerAngle;
    let targetDist = 210;
    if (this.pointerWorld) {
      const dx = this.pointerWorld.x - this.playerPos.x;
      const dy = this.pointerWorld.y - this.playerPos.y;
      const d = Math.hypot(dx, dy);
      if (d > 20) {
        dirAngle = Math.atan2(dy, dx);
        targetDist = clamp(d, 70, 260);
      }
    }

    const rawTarget = {
      x: this.playerPos.x + Math.cos(dirAngle) * targetDist,
      y: this.playerPos.y + Math.sin(dirAngle) * targetDist,
    };
    const resolved = resolveCircleWorldCollision(
      rawTarget,
      6,
      this.map.obstacles,
      this.map.bridges,
      this.map.width,
      this.map.height,
    );

    this.thrownPebbles.push({
      startX: this.playerPos.x,
      startY: this.playerPos.y,
      targetX: resolved.x,
      targetY: resolved.y,
      progress: 0,
      duration: 0.28,
    });
    this.playerAngle = dirAngle;
    this.pushHUD(true);
  }

  private findNearestHidingSpot(): HidingSpot | null {
    let best: HidingSpot | null = null;
    let bestD = Infinity;
    for (const h of this.map.hidingSpots) {
      const d = dist(this.playerPos, h);
      if (d <= h.radius + 26 && d < bestD) {
        best = h;
        bestD = d;
      }
    }
    return best;
  }

  private updateSeekers(dt: number, sneaking: boolean, inLightPool: boolean, inShadowZone: boolean) {
    const canSeePlayer =
      !this.hiddenSpot && !this.playerFrozen && this.playerInvulnTimer <= 0 && this.headStartLeft <= 0;
    const lightningReveal = (this.weatherState.lightningRevealLeft ?? 0) > 0;
    const effectiveShadowZone = inShadowZone && !lightningReveal;

    const playerStealthEval = canSeePlayer
      ? evaluatePlayerStealth({
          pos: this.playerPos,
          map: this.map,
          lamps: this.lamps,
          hiddenSpot: this.hiddenSpot,
          isSneaking: sneaking,
          exitGraceLeft: this.exitGraceLeft,
          weatherState: this.weatherState,
          maxSuspicion: 0,
          isAlerted: false,
          isCaught: false,
          isFrozen: false,
          isSeekerRole: false,
          headStartLeft: this.headStartLeft,
          seekers: this.seekers,
        })
      : null;

    for (const s of this.seekers) {
      if (this.headStartLeft > 0) {
        s.state = 'COUNTING';
        s.visionPoly = [];
        continue;
      }

      if (s.blindTimer > 0) {
        s.blindTimer = Math.max(0, s.blindTimer - dt);
        s.state = 'PATROL';
        s.suspicion = 0;
        s.investigateTarget = null;
        s.visionPoly = [];
        s.angle = normalizeAngle(s.angle + dt * 4.0);
        continue;
      }

      const weatherVisionRange =
        s.visionRange *
        this.weatherState.seekerVisionMult *
        (lightningReveal ? 1.22 : 1.0);

      if (s.state === 'PATROL' && this.footprints.length > 0) {
        for (const fp of this.footprints) {
          const dFp = dist(s, fp);
          if (dFp < weatherVisionRange * 0.75) {
            const aFp = Math.atan2(fp.y - s.y, fp.x - s.x);
            if (Math.abs(normalizeAngle(aFp - s.angle)) < s.visionAngle * 0.55) {
              if (hasLineOfSight(s, fp, this.visionBlockers)) {
                s.state = 'SUSPICIOUS';
                s.suspicion = Math.max(s.suspicion, 0.45);
                s.investigateTarget = { x: fp.x, y: fp.y };
                s.searchTimer = 3.6;
                break;
              }
            }
          }
        }
      }

      // Check closest visible unfrozen Hider (player OR teammate bot in Freeze Tag)
      let seesPlayer = false;
      let spottedPos: Vec2 | null = null;
      let spottedDist = Infinity;

      if (canSeePlayer) {
        const dPlayer = dist(s, this.playerPos);
        let effRange = inLightPool
          ? weatherVisionRange * 1.24
          : sneaking
            ? weatherVisionRange * 0.85
            : weatherVisionRange;
        if (effectiveShadowZone) {
          effRange *= 0.65;
        } else if (playerStealthEval) {
          effRange *= playerStealthEval.seekerRangeMult;
        }
        if (dPlayer <= effRange) {
          const angleToPlayer = Math.atan2(this.playerPos.y - s.y, this.playerPos.x - s.x);
          const angleDiff = Math.abs(normalizeAngle(angleToPlayer - s.angle));
          if (angleDiff <= s.visionAngle * 0.5 || dPlayer < 36) {
            if (hasLineOfSight(s, this.playerPos, this.visionBlockers)) {
              seesPlayer = true;
              spottedPos = this.playerPos;
              spottedDist = dPlayer;
            }
          }
        }
      }

      if (this.gameMode === 'FREEZE_TAG') {
        for (const b of this.botHiders) {
          if (b.caught || b.frozen || b.hiddenSpotId || b.invulnTimer > 0) continue;
          const dB = dist(s, b);
          if (dB <= weatherVisionRange && dB < spottedDist) {
            const aB = Math.atan2(b.y - s.y, b.x - s.x);
            if (Math.abs(normalizeAngle(aB - s.angle)) <= s.visionAngle * 0.5 || dB < 36) {
              if (hasLineOfSight(s, b, this.visionBlockers)) {
                spottedPos = { x: b.x, y: b.y };
                spottedDist = dB;
              }
            }
          }
        }
      }

      if (spottedPos) {
        const proximityFactor = clamp(
          1.35 - spottedDist / Math.max(80, weatherVisionRange),
          0.45,
          1.45,
        );
        const lightBoost = seesPlayer && inLightPool ? 1.55 : 1.0;
        const sneakDamp = seesPlayer && sneaking ? 0.68 : 1.0;
        const shadowDamp =
          seesPlayer && !lightningReveal
            ? effectiveShadowZone
              ? 0.48
              : this.exitGraceLeft > 0
                ? 0.45
                : playerStealthEval
                  ? playerStealthEval.suspicionRateMult
                  : 1.0
            : 1.0;
        const lightningBoost = seesPlayer && lightningReveal ? 1.45 : 1.0;
        const suspicionMult =
          (this.map.difficultyTuning?.suspicionRate ?? 1.0) *
          WEATHER_PRESETS[this.weatherState.current].suspicionRateMult;
        const fillRate =
          1.85 * proximityFactor * lightBoost * sneakDamp * shadowDamp * lightningBoost * suspicionMult;

        s.suspicion = Math.min(1, s.suspicion + fillRate * dt);
        s.investigateTarget = { ...spottedPos };

        if (s.suspicion >= 1 && s.state !== 'ALERT') {
          s.state = 'ALERT';
          this.alertsTriggered += 1;
          audioEngine.playAlertSting();
          this.hitstopTimer = 0.04;
          this.shakeTime = 0.16;
          this.shakeIntensity = 4.5;
          this.spawnParticles(s.x, s.y - 16, '#ef4444', 10, 75);
        } else if (s.suspicion >= 0.25 && s.state === 'PATROL') {
          s.state = 'SUSPICIOUS';
        }
      } else {
        const decayBoost = this.hiddenSpot
          ? getHidingCoverProfile(this.hiddenSpot.kind).suspicionDecayMult
          : effectiveShadowZone
            ? 1.7
            : 1.0;
        s.suspicion = Math.max(0, s.suspicion - dt * 0.48 * decayBoost);
        if (s.state === 'ALERT' && s.suspicion <= 0.15) {
          s.state = 'SEARCHING';
          s.searchTimer = 4.0;
        }
      }

      let moveTarget: Vec2 | null = null;
      let moveSpeed = s.speed;

      if (s.state === 'ALERT') {
        moveTarget = s.investigateTarget;
        moveSpeed = s.role === 'SWIFT_WATCH' ? s.speed * 1.38 : s.speed * 1.24;
      } else if (s.state === 'SUSPICIOUS' || s.state === 'SEARCHING') {
        if (s.investigateTarget && dist(s, s.investigateTarget) > 18) {
          moveTarget = s.investigateTarget;
          moveSpeed = s.speed * 0.92;
        } else {
          s.searchTimer -= dt;
          s.sweepPhase += dt * 2.7;
          s.angle = normalizeAngle(s.targetAngle + Math.sin(s.sweepPhase) * 0.95);
          if (s.searchTimer <= 0) {
            s.state = 'PATROL';
            s.investigateTarget = null;
          }
        }
      } else {
        if (s.pauseTimer > 0) {
          s.pauseTimer -= dt;
          if (s.role === 'SWEEPER') {
            s.sweepPhase += dt * 2.1;
            s.angle = normalizeAngle(s.targetAngle + Math.sin(s.sweepPhase) * 0.8);
          }
        } else {
          const wp = s.waypoints[s.waypointIndex];
          if (dist(s, wp) < 12) {
            s.waypointIndex = (s.waypointIndex + 1) % s.waypoints.length;
            const nextWp = s.waypoints[s.waypointIndex];
            s.targetAngle = Math.atan2(nextWp.y - s.y, nextWp.x - s.x);
            s.pauseTimer = s.pauseDuration;
            s.sweepPhase = 0;
          } else {
            moveTarget = wp;
          }
        }
      }

      if (moveTarget) {
        const steerTarget = this.getSteeredTarget(s.id, s, moveTarget, dt);
        const dx = steerTarget.x - s.x;
        const dy = steerTarget.y - s.y;
        const d = Math.hypot(dx, dy);
        if (d > 1) {
          const desiredAngle = Math.atan2(dy, dx);
          s.angle = lerpAngle(s.angle, desiredAngle, dt * 8.5);
          s.targetAngle = desiredAngle;
          const nextS = resolveCircleWorldCollision(
            { x: s.x + (dx / d) * moveSpeed * dt, y: s.y + (dy / d) * moveSpeed * dt },
            14,
            this.map.obstacles,
            this.map.bridges,
            this.map.width,
            this.map.height,
          );
          s.x = nextS.x;
          s.y = nextS.y;
          if (
            this.map.hazards.some((hz) => hz.kind === 'MUD_PUDDLE' && dist(s, hz) <= hz.radius) &&
            Math.random() < dt * 2.4
          ) {
            this.puddleRipples.push({
              x: s.x,
              y: s.y,
              radius: 7,
              maxRadius: 34,
              life: 0.55,
              maxLife: 0.55,
              soft: true,
            });
          }
        }
      }

      if (canSeePlayer && (s.state === 'ALERT' || this.gameMode === 'FREEZE_TAG') && dist(s, this.playerPos) <= 26) {
        this.handlePlayerTagged(s);
        if (this.finished) return;
      }

      if (this.gameMode === 'FREEZE_TAG' && this.headStartLeft <= 0) {
        for (const b of this.botHiders) {
          if (b.caught || b.frozen || b.hiddenSpotId || b.invulnTimer > 0) continue;
          if (dist(s, b) <= 27) {
            this.tagBotHider(b, s);
            if (this.finished) return;
          }
        }
      }

      s.visionPoly = computeVisionPolygon(
        { x: s.x, y: s.y },
        s.angle,
        s.visionAngle,
        weatherVisionRange,
        this.visionBlockers,
        this.map.width,
        this.map.height,
        30,
      );
    }
  }

  private handlePlayerTagged(seeker: SeekerRuntime) {
    if (this.gameMode === 'FREEZE_TAG') {
      if (this.playerFrozen || this.playerInvulnTimer > 0) return;
      this.playerFreezeCount += 1;
      this.hiddenSpot = null;

      if (this.playerFreezeCount >= 3) {
        audioEngine.playTagHit();
        this.hitstopTimer = 0.065;
        this.shakeTime = 0.25;
        this.shakeIntensity = 7;
        this.spawnParticles(this.playerPos.x, this.playerPos.y, '#ef4444', 24, 145);
        this.finishRound(
          false,
          `${seeker.name} froze you for the 3rd time — Eliminated!`,
        );
        return;
      }

      this.playerFrozen = true;
      audioEngine.playFreezeHit();
      this.hitstopTimer = 0.055;
      this.shakeTime = 0.22;
      this.shakeIntensity = 6;
      this.spawnParticles(this.playerPos.x, this.playerPos.y, '#38bdf8', 22, 130);

      if (this.checkFreezeTagAllFrozen()) {
        this.finishRound(
          false,
          `${seeker.name} touched and froze every Hider in Venice of the East!`,
        );
        return;
      }
      this.showAlertBanner(
        `Frozen (${this.playerFreezeCount}/3) by ${seeker.name}! Wait for an ally to touch you (3rd freeze eliminates)!`,
        5.5,
      );
      seeker.pauseTimer = 0.9;
      seeker.state = 'PATROL';
      seeker.investigateTarget = null;
      seeker.suspicion = 0;
      this.pushHUD(true);
      return;
    }

    // In Trivandrum FLAG_HOIST: Seekers can catch the flag from you up to 2 times per match
    if (
      this.gameMode === 'FLAG_HOIST' &&
      this.flagState?.status === 'CARRIED' &&
      this.flagState.carrierId === 'player'
    ) {
      const used = this.flagState.catchesUsed ?? 0;
      const maxC = this.flagState.maxCatches ?? 2;
      if (used >= maxC) {
        this.playerInvulnTimer = 0.9;
        seeker.pauseTimer = 0.9;
        seeker.state = 'PATROL';
        seeker.suspicion = 0;
        this.showAlertBanner(
          `Seekers already used all ${maxC}/${maxC} flag catches — sprint to the Napier Mast!`,
          3.4,
        );
        return;
      }
      this.reclaimFlagFromCarrier('You', seeker);
      audioEngine.playTagHit();
      this.hitstopTimer = 0.06;
      this.shakeTime = 0.22;
      this.shakeIntensity = 6;
      this.playerInvulnTimer = 1.8;
      const pushAngle = Math.atan2(this.playerPos.y - seeker.y, this.playerPos.x - seeker.x);
      const dashTarget = {
        x: this.playerPos.x + Math.cos(pushAngle) * 58,
        y: this.playerPos.y + Math.sin(pushAngle) * 58,
      };
      this.playerPos = resolveCircleWorldCollision(
        dashTarget,
        this.playerRadius,
        this.map.obstacles,
        this.map.bridges,
        this.map.width,
        this.map.height,
      );
      seeker.pauseTimer = 1.1;
      seeker.state = 'SEARCHING';
      seeker.searchTimer = 2.5;
      seeker.suspicion = 0.3;
      this.pushHUD(true);
      return;
    }

    this.chancesLeft -= 1;
    audioEngine.playTagHit();
    this.hitstopTimer = 0.065;
    this.shakeTime = 0.25;
    this.shakeIntensity = 7;
    this.spawnParticles(this.playerPos.x, this.playerPos.y, '#f87171', 20, 145);

    if (this.flagState?.status === 'CARRIED' && this.flagState.carrierId === 'player') {
      this.flagState.status = 'DROPPED';
      this.flagState.x = this.playerPos.x;
      this.flagState.y = this.playerPos.y;
      this.flagState.carrierId = null;
      this.flagState.carrierName = null;
    }

    if (this.chancesLeft <= 0) {
      this.finishRound(false, `${seeker.name} tagged you ("Kandu!") before you reached base.`);
      return;
    }

    this.playerInvulnTimer = 1.6;
    const pushAngle = Math.atan2(this.playerPos.y - seeker.y, this.playerPos.x - seeker.x);
    const dashTarget = {
      x: this.playerPos.x + Math.cos(pushAngle) * 58,
      y: this.playerPos.y + Math.sin(pushAngle) * 58,
    };
    this.playerPos = resolveCircleWorldCollision(
      dashTarget,
      this.playerRadius,
      this.map.obstacles,
      this.map.bridges,
      this.map.width,
      this.map.height,
    );
    seeker.pauseTimer = 1.1;
    seeker.state = 'SEARCHING';
    seeker.searchTimer = 2.5;
    seeker.suspicion = 0.3;
    this.pushHUD(true);
  }

  private finishRound(victory: boolean, reason: string) {
    this.finished = true;
    audioEngine.setAmbiencePaused(true);
    if (victory) audioEngine.playVictory();
    else audioEngine.playGameOver();

    const checkpointsTotal = this.collectibles.filter((c) => c.kind === 'LAMP_CHECKPOINT').length;
    const checkpointsLit = this.collectibles.filter(
      (c) => c.kind === 'LAMP_CHECKPOINT' && c.collected,
    ).length;
    const bonusCollected = this.collectibles.some(
      (c) => c.kind === 'BONUS_TREASURE' && c.collected,
    );
    const uniqueHidingSpotsUsed = this.usedHidingSpotIds.size;

    const hidersTotal =
      this.gameMode === 'FREEZE_TAG'
        ? (this.playerRole === 'HIDER' ? 1 : 0) + this.botHiders.length
        : this.playerRole === 'HIDER'
          ? 1
          : this.botHiders.length;
    const eliminatedCount =
      this.gameMode === 'FREEZE_TAG'
        ? this.botHiders.filter((b) => b.caught).length +
          (this.playerRole === 'HIDER' && this.playerFreezeCount >= 3 ? 1 : 0)
        : 0;
    const frozenHidersCount =
      this.gameMode === 'FREEZE_TAG'
        ? (this.playerRole === 'HIDER' && this.playerFrozen ? 1 : 0) +
          this.botHiders.filter((b) => b.frozen && !b.caught).length
        : 0;
    const hidersCaught =
      this.gameMode === 'FREEZE_TAG'
        ? frozenHidersCount + eliminatedCount
        : this.playerRole === 'HIDER'
          ? victory
            ? 0
            : 1
          : this.botHiders.filter((b) => b.caught).length;

    const boxesFound = this.boxHuntState
      ? this.boxHuntState.boxes.filter((b) => b.found).length
      : 0;
    const boxesTotal = this.boxHuntState?.totalBoxes ?? 0;

    const evalRes = evaluateMapTasks(
      this.map,
      this.playerRole,
      {
        elapsedTime: this.elapsedTime,
        checkpointsLit,
        checkpointsTotal,
        hidersCaught,
        hidersTotal,
        alertsTriggered: this.alertsTriggered,
        bonusCollected,
        usedSpotIds: Array.from(this.usedHidingSpotIds),
        visitedZoneIds: Array.from(this.visitedZoneIds),
        bellsRung: this.bellsRung,
        pebblesThrown: this.pebblesThrown,
        elaneersUsed: this.elaneersUsed,
        roostersDisturbed: this.roostersDisturbed,
        spotsInspected: this.inspectedSpotIds.size,
        escapedBase: victory && this.playerRole === 'HIDER',
        flagHoisted: this.flagState?.status === 'HOISTED',
        flagsReclaimed: this.flagsReclaimed,
        boxesPlaced: this.boxHuntState?.boxes.length ?? 0,
        boxesFound,
        boxesTotal,
        boxHuntPhase: this.boxHuntState?.phase,
        rescuesCount: this.rescuesCount,
        frozenHidersCount,
        isFrozen: this.playerFrozen,
      },
      true,
      victory,
    );
    const completedChallengeIds = evalRes.completedIds;

    const winnerSide: 'HIDERS' | 'SEEKERS' =
      (this.playerRole === 'HIDER' && victory) || (this.playerRole === 'SEEKER' && !victory)
        ? 'HIDERS'
        : 'SEEKERS';

    this.pushHUD(true);
    this.callbacks.onRoundEnd({
      victory,
      winnerSide,
      playerRole: this.playerRole,
      isMultiplayer: false,
      mapId: this.map.id,
      mapName: this.map.name,
      gameMode: this.gameMode,
      pooramLevel: this.map.pooramLevel,
      elapsedTime: this.elapsedTime,
      parTime: this.map.parTimeSeconds,
      checkpointsLit,
      checkpointsTotal,
      hidersCaught,
      hidersTotal,
      alertsTriggered: this.alertsTriggered,
      bonusCollected,
      uniqueHidingSpotsUsed: uniqueHidingSpotsUsed,
      boxesFound,
      boxesTotal,
      flagHoisted: this.flagState?.status === 'HOISTED',
      rescuesCount: this.rescuesCount,
      frozenHidersCount,
      eliminatedCount,
      flagCatchesUsed: this.flagState?.catchesUsed ?? 0,
      starsEarned: completedChallengeIds.length,
      tasksTotal: evalRes.tasks.length,
      completedChallengeIds,
      reason,
    });
  }

  private pushHUD(force: boolean) {
    if (!force && this.finished) return;
    const checkpointsTotal = this.collectibles.filter((c) => c.kind === 'LAMP_CHECKPOINT').length;
    const checkpointsLit = this.collectibles.filter(
      (c) => c.kind === 'LAMP_CHECKPOINT' && c.collected,
    ).length;
    const bonusCollected = this.collectibles.some(
      (c) => c.kind === 'BONUS_TREASURE' && c.collected,
    );
    const sneaking = this.isSneakingActive();
    const nearLampZone = this.lamps.find((l) => dist(this.playerPos, l) <= l.radius);
    const lightningActive = (this.weatherState.lightningRevealLeft ?? 0) > 0;
    const inLightPool = Boolean(nearLampZone && nearLampZone.lit);
    const inShadowZone = Boolean(nearLampZone && !nearLampZone.lit) && !lightningActive;
    const blindedSeekersCount = this.seekers.filter((s) => s.blindTimer > 0).length;

    let maxSuspicion = 0;
    let anyAlert = false;
    let anySus = false;
    for (const s of this.seekers) {
      if (s.suspicion > maxSuspicion) maxSuspicion = s.suspicion;
      if (s.state === 'ALERT') anyAlert = true;
      else if (s.state === 'SUSPICIOUS' || s.state === 'SEARCHING') anySus = true;
    }

    const stealthStatus: HUDSnapshot['stealthStatus'] =
      this.headStartLeft > 0
        ? 'COUNTDOWN'
        : this.playerFrozen
          ? 'FROZEN'
          : this.playerRole === 'SEEKER'
            ? 'SEEKING'
            : this.hiddenSpot
              ? 'HIDDEN'
              : anyAlert
                ? 'SPOTTED'
                : anySus || maxSuspicion > 0.2
                  ? 'SUSPICIOUS'
                  : 'CLEAR';

    let nearbyPrompt: string | null = null;
    if (this.playerRole === 'HIDER') {
      if (this.playerFrozen) {
        nearbyPrompt = 'FROZEN IN PLACE · Wait for an unfrozen Hider to touch you!';
      } else if (this.gameMode === 'FREEZE_TAG') {
        const frozenMate = this.botHiders.find(
          (b) => b.frozen && !b.caught && dist(this.playerPos, b) <= 52,
        );
        if (frozenMate) {
          nearbyPrompt = `Touch / Space · Unfreeze ${frozenMate.name}!`;
        }
      }
      if (!nearbyPrompt && !this.playerFrozen) {
        if (this.hiddenSpot) {
          nearbyPrompt = `Space · Exit ${this.hiddenSpot.label}`;
        } else if (this.gameMode === 'BOX_HUNT' && this.boxHuntState?.phase === 'HIDING_BOXES') {
          nearbyPrompt = `Wait in Punnamada Ferry Pavilion (${Math.ceil(this.boxHuntState.phaseTimeLeft)}s)`;
        } else if (this.gameMode === 'BOX_HUNT' && this.boxHuntState?.phase === 'FINDING_BOXES') {
          const nearBox = this.boxHuntState.boxes.find(
            (b) => !b.found && dist(this.playerPos, b) <= 54,
          );
          if (nearBox) {
            nearbyPrompt = 'Space · Open Hidden Box';
          }
        }
        if (!nearbyPrompt && !this.hiddenSpot) {
          const bell = this.bells.find((b) => b.cooldown <= 0 && dist(this.playerPos, b) <= 46);
          if (bell) {
            nearbyPrompt = 'Space · Ring Brass Bell';
          } else {
            const nearLamp = this.lamps.find((l) => dist(this.playerPos, l) <= 56);
            if (nearLamp) {
              nearbyPrompt = nearLamp.lit
                ? 'Space · Extinguish Vilakku (Shadow Zone)'
                : nearLamp.flashCooldown <= 0
                  ? 'Space · Relight & Flash Vilakku!'
                  : 'Space · Relight Vilakku';
            } else {
              const spot = this.findNearestHidingSpot();
              if (spot) nearbyPrompt = `Space · Hide in ${spot.label}`;
            }
          }
        }
      }
    } else if (this.headStartLeft <= 0) {
      if (this.gameMode === 'BOX_HUNT' && this.boxHuntState?.phase === 'HIDING_BOXES') {
        nearbyPrompt =
          this.boxHuntState.boxes.length < this.boxHuntState.totalBoxes
            ? `Space / Click · Place Box (${this.boxHuntState.boxes.length}/${this.boxHuntState.totalBoxes})`
            : 'All 4 Boxes Placed · Click Start Hunt or Wait';
      } else if (
        this.gameMode === 'FLAG_HOIST' &&
        this.flagState?.status === 'CARRIED' &&
        (this.flagState.catchesUsed ?? 0) < (this.flagState.maxCatches ?? 2) &&
        dist(this.playerPos, this.flagState) <= 56
      ) {
        nearbyPrompt = `Space / Click · Catch Flag (${this.flagState.catchesUsed ?? 0}/${this.flagState.maxCatches ?? 2})`;
      } else {
        const snuffedLamp = this.lamps.find((l) => !l.lit && dist(this.playerPos, l) <= 56);
        if (snuffedLamp) {
          nearbyPrompt = 'Space / Click · Relight Vilakku';
        } else {
          const spot = this.map.hidingSpots.find((h) => dist(this.playerPos, h) <= h.radius + 32);
          if (spot) nearbyPrompt = `Space / Click · Check ${spot.label}`;
        }
      }
    }

    const hidersTotal =
      this.gameMode === 'FREEZE_TAG'
        ? (this.playerRole === 'HIDER' ? 1 : 0) + this.botHiders.length
        : this.playerRole === 'HIDER'
          ? 1
          : this.botHiders.length;
    const eliminatedCount =
      this.gameMode === 'FREEZE_TAG'
        ? this.botHiders.filter((b) => b.caught).length +
          (this.playerRole === 'HIDER' && this.playerFreezeCount >= 3 ? 1 : 0)
        : 0;
    const frozenHidersCount =
      this.gameMode === 'FREEZE_TAG'
        ? (this.playerRole === 'HIDER' && this.playerFrozen ? 1 : 0) +
          this.botHiders.filter((b) => b.frozen && !b.caught).length
        : 0;
    const hidersAlive =
      this.gameMode === 'FREEZE_TAG'
        ? Math.max(0, hidersTotal - frozenHidersCount - eliminatedCount)
        : this.playerRole === 'HIDER'
          ? 1
          : this.botHiders.filter((b) => !b.caught).length;
    const hidersCaught = hidersTotal - hidersAlive;
    const boxesFound = this.boxHuntState
      ? this.boxHuntState.boxes.filter((b) => b.found).length
      : 0;
    const boxesTotal = this.boxHuntState?.totalBoxes ?? 0;

    const { tasks } = evaluateMapTasks(
      this.map,
      this.playerRole,
      {
        elapsedTime: this.elapsedTime,
        checkpointsLit,
        checkpointsTotal,
        hidersCaught,
        hidersTotal,
        alertsTriggered: this.alertsTriggered,
        bonusCollected,
        usedSpotIds: Array.from(this.usedHidingSpotIds),
        visitedZoneIds: Array.from(this.visitedZoneIds),
        bellsRung: this.bellsRung,
        pebblesThrown: this.pebblesThrown,
        elaneersUsed: this.elaneersUsed,
        roostersDisturbed: this.roostersDisturbed,
        spotsInspected: this.inspectedSpotIds.size,
        escapedBase: false,
        flagHoisted: this.flagState?.status === 'HOISTED',
        flagsReclaimed: this.flagsReclaimed,
        boxesPlaced: this.boxHuntState?.boxes.length ?? 0,
        boxesFound,
        boxesTotal,
        boxHuntPhase: this.boxHuntState?.phase,
        rescuesCount: this.rescuesCount,
        frozenHidersCount,
        isFrozen: this.playerFrozen,
      },
      false,
      false,
    );

    const flagOk = !this.map.flagObjective || this.flagState?.status === 'HOISTED';
    if (
      !nearbyPrompt &&
      this.playerRole === 'HIDER' &&
      !this.playerFrozen &&
      this.flagState?.status === 'CARRIED' &&
      this.flagState.carrierId === 'player'
    ) {
      nearbyPrompt = `Carrying Flag · Hoist at ${this.map.flagObjective?.hoistLabel ?? 'Flagpole'} to WIN!`;
    }

    const showCountdownMatchLeft =
      this.gameMode === 'BOX_HUNT' ||
      this.gameMode === 'FLAG_HOIST' ||
      this.gameMode === 'HIDE_SURVIVAL' ||
      this.gameMode === 'FREEZE_TAG' ||
      this.playerRole === 'SEEKER';

    const inOpenArea = isPositionInOpenArea(
      this.playerPos,
      this.map,
      this.hiddenSpot?.id ?? null,
    );
    const escapeJettyOpenIn =
      this.gameMode === 'HIDE_SURVIVAL'
        ? Math.max(
            0,
            Math.ceil(getEscapeJettyUnlockSeconds(this.map) - this.elapsedTime),
          )
        : null;

    const baseActive =
      this.gameMode === 'HIDE_SURVIVAL'
        ? escapeJettyOpenIn === 0
        : checkpointsLit >= checkpointsTotal && flagOk;

    const stealthEval = evaluatePlayerStealth({
      pos: this.playerPos,
      map: this.map,
      lamps: this.lamps,
      hiddenSpot: this.hiddenSpot,
      isSneaking: sneaking,
      exitGraceLeft: this.exitGraceLeft,
      weatherState: this.weatherState,
      maxSuspicion,
      isAlerted: anyAlert,
      isCaught: this.playerFreezeCount >= 3,
      isFrozen: this.playerFrozen,
      isSeekerRole: this.playerRole === 'SEEKER',
      headStartLeft: this.headStartLeft,
      seekers: this.seekers,
    });

    this.callbacks.onHUDUpdate({
      mapId: this.map.id,
      mapName: this.map.name,
      gameMode: this.gameMode,
      pooramLevel: this.map.pooramLevel,
      playerRole: this.playerRole,
      seekerCount: this.seekerCount,
      elapsedTime: this.elapsedTime,
      parTime: this.map.parTimeSeconds,
      matchTimeLeft: showCountdownMatchLeft ? this.matchTimeLeft : null,
      headStartLeft: this.headStartLeft,
      checkpointsLit,
      checkpointsTotal,
      hidersAlive,
      hidersTotal,
      bonusCollected,
      uniqueHidingSpotsUsed: this.usedHidingSpotIds.size,
      pebbles: this.pebbles,
      speedBoostLeft: this.speedBoostLeft,
      chancesLeft: this.chancesLeft,
      maxChances: this.maxChances,
      isHidden: Boolean(this.hiddenSpot),
      hiddenSpotLabel: this.hiddenSpot?.label ?? null,
      hiddenCoverTier: this.hiddenSpot ? getHidingCoverProfile(this.hiddenSpot.kind).tier : null,
      stealthBonusLabel: this.hiddenSpot
        ? getHidingCoverProfile(this.hiddenSpot.kind).stealthBonusLabel
        : this.exitGraceLeft > 0
          ? `Shadow Grace · Silent Steps (${this.exitGraceLeft.toFixed(1)}s)`
          : null,
      exitGraceLeft: this.exitGraceLeft,
      isCaught: this.playerFreezeCount >= 3,
      isFrozen: this.playerFrozen,
      freezeCount: this.playerFreezeCount,
      maxFreezes: 3,
      eliminatedCount,
      frozenHidersCount,
      rescuesCount: this.rescuesCount,
      isSneaking: sneaking,
      inLightPool,
      inShadowZone,
      lightningActive,
      blindedSeekersCount,
      stealthStatus,
      stealthLevel: stealthEval.stealthLevel,
      stealthSource: stealthEval.source,
      stealthDetail: stealthEval.detail,
      maxSuspicion,
      alertsTriggered: this.alertsTriggered,
      baseActive,
      nearbyPrompt,
      alertBanner: this.alertBanner,
      muted: audioEngine.isMuted(),
      playerX: this.playerPos.x,
      playerY: this.playerPos.y,
      flagState: this.flagState ? { ...this.flagState } : null,
      boxHuntState: this.boxHuntState
        ? {
            ...this.boxHuntState,
            boxes: this.boxHuntState.boxes.map((b) => ({ ...b })),
          }
        : null,
      weatherState: { ...this.weatherState },
      inOpenArea,
      escapeJettyOpenIn,
      tasks,
    });
  }

  private render() {
    let shakeX = 0;
    let shakeY = 0;
    if (this.shakeTime > 0) {
      const decay = this.shakeTime / 0.25;
      shakeX = (Math.random() - 0.5) * 2 * this.shakeIntensity * decay;
      shakeY = (Math.random() - 0.5) * 2 * this.shakeIntensity * decay;
    }

    const totalLamps = this.collectibles.filter((c) => c.kind === 'LAMP_CHECKPOINT').length;
    const litLamps = this.collectibles.filter(
      (c) => c.kind === 'LAMP_CHECKPOINT' && c.collected,
    ).length;
    const flagOk = !this.map.flagObjective || this.flagState?.status === 'HOISTED';
    const baseActive =
      this.gameMode === 'HIDE_SURVIVAL'
        ? this.elapsedTime >= getEscapeJettyUnlockSeconds(this.map)
        : litLamps >= totalLamps && flagOk;

    const sneaking = this.isSneakingActive();

    const visionCones: RenderVisionConeDTO[] = [];
    if (this.playerRole === 'SEEKER' && this.headStartLeft <= 0) {
      visionCones.push({
        x: this.playerPos.x,
        y: this.playerPos.y,
        poly: this.playerSeekerVisionPoly,
        state: 'PATROL',
      });
    }
    for (const s of this.seekers) {
      if (s.state === 'COUNTING') continue;
      visionCones.push({
        x: s.x,
        y: s.y,
        poly: s.visionPoly,
        state: s.state,
      });
    }

    const actors: RenderActorDTO[] = [];
    for (let idx = 0; idx < this.seekers.length; idx++) {
      const s = this.seekers[idx];
      actors.push({
        id: s.id,
        name: s.name,
        role: 'SEEKER',
        x: s.x,
        y: s.y,
        angle: s.angle,
        avatar: botAvatarFromSeed(idx + 2, 'SEEKER'),
        isSelf: false,
        hidden: false,
        caught: false,
        frozen: false,
        alerted: s.state === 'ALERT',
        blinded: s.blindTimer > 0,
        suspicion: s.suspicion,
        countingLeft: s.state === 'COUNTING' ? this.headStartLeft : 0,
        label:
          s.blindTimer > 0
            ? `BLINDED! (${s.blindTimer.toFixed(1)}s)`
            : s.state === 'ALERT'
              ? 'Kandu!'
              : s.suspicion > 0.12
                ? '?'
                : undefined,
        labelColor:
          s.blindTimer > 0 ? '#fef08a' : s.state === 'ALERT' ? '#ef4444' : '#f59e0b',
      });
    }

    for (let idx = 0; idx < this.botHiders.length; idx++) {
      const h = this.botHiders[idx];
      if (h.caught || h.hiddenSpotId) continue;
      if (
        this.playerRole === 'SEEKER' &&
        !h.frozen &&
        !hasLineOfSight(this.playerPos, h, this.visionBlockers) &&
        dist(this.playerPos, h) > 65
      ) {
        continue;
      }
      actors.push({
        id: h.id,
        name: h.name,
        role: 'HIDER',
        x: h.x,
        y: h.y,
        angle: h.angle,
        avatar: botAvatarFromSeed(idx + 1, 'HIDER'),
        isSelf: false,
        hidden: Boolean(h.hiddenSpotId),
        caught: h.caught,
        frozen: h.frozen,
        alerted: h.alerted && !h.frozen,
        invulnBlink: h.invulnTimer > 0 && Math.floor(this.worldAnimTime * 16) % 2 === 0,
        carryingFlag: this.flagState?.status === 'CARRIED' && this.flagState.carrierId === h.id,
        label: h.frozen
          ? this.playerRole === 'HIDER'
            ? `${h.name} · FREE (${h.freezeCount}/3)`
            : `${h.name} · FROZEN (${h.freezeCount}/3)`
          : h.name,
        labelColor: h.frozen ? '#7dd3fc' : h.alerted ? '#f87171' : '#d1fae5',
      });
    }

    actors.push({
      id: 'player',
      name: 'You',
      role: this.playerRole,
      x: this.playerPos.x,
      y: this.playerPos.y,
      angle: this.playerAngle,
      avatar: this.avatar,
      isSelf: true,
      hidden: Boolean(this.hiddenSpot),
      caught: this.playerFreezeCount >= 3,
      frozen: this.playerFrozen,
      alerted: false,
      sneaking,
      speedBoost: this.speedBoostLeft > 0,
      invulnBlink:
        this.playerInvulnTimer > 0 && Math.floor(this.worldAnimTime * 16) % 2 === 0,
      carryingFlag: this.flagState?.status === 'CARRIED' && this.flagState.carrierId === 'player',
      countingLeft: this.playerRole === 'SEEKER' && this.headStartLeft > 0 ? this.headStartLeft : 0,
      label: this.playerFrozen
        ? `FROZEN (${this.playerFreezeCount}/3) · WAIT FOR ALLY`
        : 'You',
      labelColor: this.playerFrozen ? '#7dd3fc' : '#fde68a',
    });

    let worldPrompt: WorldRenderState['worldPrompt'] = null;
    if (this.playerRole === 'HIDER') {
      if (this.hiddenSpot) {
        worldPrompt = {
          x: this.hiddenSpot.x,
          y: this.hiddenSpot.y - this.hiddenSpot.radius,
          text: `HIDDEN · [Space] Exit ${this.hiddenSpot.label}`,
          color: '#34d399',
        };
      } else {
        const bell = this.bells.find((b) => b.cooldown <= 0 && dist(this.playerPos, b) <= 46);
        if (bell) {
          worldPrompt = { x: bell.x, y: bell.y - 12, text: '[Space] Ring Bell', color: '#fde68a' };
        } else {
          const nearLamp = this.lamps.find((l) => dist(this.playerPos, l) <= 56);
          if (nearLamp) {
            worldPrompt = {
              x: nearLamp.x,
              y: nearLamp.y - 16,
              text: nearLamp.lit
                ? '[Space] Extinguish Vilakku (Shadow)'
                : nearLamp.flashCooldown <= 0
                  ? '[Space] Relight & Flash Vilakku!'
                  : '[Space] Relight Vilakku',
              color: nearLamp.lit ? '#93c5fd' : '#fef08a',
            };
          } else {
            const spot = this.findNearestHidingSpot();
            if (spot) {
              worldPrompt = {
                x: spot.x,
                y: spot.y - spot.radius,
                text: `[Space] Hide · ${spot.label}`,
                color: '#fef3c7',
              };
            }
          }
        }
      }
    }

    const renderState: WorldRenderState = {
      animTime: this.worldAnimTime,
      camX: clamp(this.camX, 240, this.map.width - 240),
      camY: clamp(this.camY, 200, this.map.height - 200),
      shakeOffsetX: shakeX,
      shakeOffsetY: shakeY,
      difficulty: this.difficulty,
      weatherState: this.weatherState,
      headStartLeft: this.headStartLeft,
      elapsedTime: this.elapsedTime,
      selfRole: this.playerRole,
      viewerPos: this.playerPos,
      nearbyHidingSpotId: this.hiddenSpot?.id ?? null,
      hideRingRadius: this.playerRole === 'SEEKER' ? 32 : 26,
      baseActive,
      flagState: this.flagState,
      boxHuntState: this.boxHuntState,
      lamps: this.lamps,
      unlockedPhotoIds: Array.from(this.unlockedPhotoIds),
      actors,
      visionCones,
      collectibles: this.collectibles,
      bells: this.bells.map((b) => ({
        id: b.id,
        x: b.x,
        y: b.y,
        ready: b.cooldown <= 0,
        ringAnim: b.ringAnim,
      })),
      noiseRings: this.noiseRings.map((r) => ({
        x: r.x,
        y: r.y,
        radius: r.radius,
        alpha: clamp(r.life / r.maxLife, 0, 1),
        color: r.color,
      })),
      puddleRipples: this.puddleRipples.map((pr) => ({
        x: pr.x,
        y: pr.y,
        radius: pr.radius,
        alpha: clamp(pr.life / pr.maxLife, 0, 1),
        soft: pr.soft,
      })),
      teamPings: this.teamPings.map((p) => ({
        x: p.x,
        y: p.y,
        label: p.label,
        color: p.color,
        alpha: clamp(p.life / p.maxLife, 0, 1),
      })),
      pebbles: this.thrownPebbles.map((p) => {
        const t = clamp(p.progress, 0, 1);
        return {
          x: p.startX + (p.targetX - p.startX) * t,
          y: p.startY + (p.targetY - p.startY) * t,
          heightRatio: Math.sin(t * Math.PI),
        };
      }),
      footprints: this.footprints.map((f) => ({
        x: f.x,
        y: f.y,
        angle: f.angle,
        alpha: clamp(f.life / f.maxLife, 0, 1),
      })),
      particles: this.particles.map((p) => ({
        x: p.x,
        y: p.y,
        size: p.size,
        color: p.color,
        alpha: clamp(p.life / p.maxLife, 0, 1),
      })),
      worldPrompt,
    };

    this.three.renderFrame(renderState, this.lastFrameDt);
  }
}
