import { audioEngine } from './audio';
import { DEFAULT_AVATAR } from './avatar';
import { getHidingCoverProfile } from './hidingCover';
import { getEscapeJettyUnlockSeconds, getResolvedMap } from './maps';
import { MultiplayerClient } from './multiplayerClient';
import { NetActorState, NetMatchEndPayload, NetMatchSnapshot } from './protocol';
import { clamp, computeVisionPolygon, dist, lerpAngle } from './raycast';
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
  GameModeType,
  HUDSnapshot,
  MapDefinition,
  ObstacleRect,
  PlayerRole,
  RoundResult,
  Vec2,
  WeatherType,
} from './types';
import { createInitialWeatherState, isPositionInOpenArea } from './weather';

interface InterpolatedActor extends NetActorState {
  renderX: number;
  renderY: number;
  renderAngle: number;
}

interface LocalNoiseRing {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  life: number;
  maxLife: number;
  color: string;
}

interface LocalPuddleRipple {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  life: number;
  maxLife: number;
  soft: boolean;
}

export interface RemoteEngineCallbacks {
  onHUDUpdate: (snapshot: HUDSnapshot) => void;
  onRoundEnd: (result: RoundResult) => void;
  onPauseRequested: () => void;
  onMemoryUnlocked?: (
    photo: OldTrivandrumPhoto,
    unlockedCount: number,
    totalCount: number,
  ) => void;
}

export class MultiplayerCanvasEngine {
  private three: ThreeWorldRenderer;
  private canvas: HTMLCanvasElement;
  private client: MultiplayerClient;
  private selfId: string;
  private selfRole: PlayerRole;
  private map: MapDefinition;
  private visionBlockers: ObstacleRect[] = [];
  private callbacks: RemoteEngineCallbacks;

  private cancelNextFrame: (() => void) | null = null;
  private lastTimestamp = 0;
  private lastFrameDt = 0.016;
  private running = false;
  private animTime = 0;
  private inputEmitTimer = 0;
  private hudTimer = 0;

  private snapshot: NetMatchSnapshot;
  private actors = new Map<string, InterpolatedActor>();
  private noiseRings: LocalNoiseRing[] = [];
  private puddleRipples: LocalPuddleRipple[] = [];
  private cicadaVegetationPoints: Vec2[] = [];
  private memorySpots: MemorySpotPlacement[] = [];
  private unlockedPhotoIds = new Set<string>();
  private localMemoryBanner: string | null = null;
  private localMemoryBannerTimer = 0;
  private puddleAlertFeedbackCooldown = 0;
  private teamPings: { x: number; y: number; life: number; maxLife: number; label: string; color: string }[] = [];
  private prevCollected = new Set<string>();
  private prevFlagStatus: string | null = null;
  private prevHeadStartWhole = 5;
  private prevSelfChances = 2;
  private prevBoxesPlaced = 0;
  private prevBoxesFound = 0;
  private prevWeather: WeatherType = 'CLEAR';
  private gameMode: GameModeType = 'CLASSIC_LAMPS';

  private camX = 0;
  private camY = 0;
  private pointerWorld: Vec2 | null = null;
  private heldKeys = new Set<string>();
  private touchMoveVec: Vec2 = { x: 0, y: 0 };
  private controlScheme: ControlScheme = 'WASD_AND_ARROWS';
  private sneakToggleMode = false;
  private sneakToggledOn = false;
  private touchSneakActive = false;
  private moveSensitivity = 1.0;
  private usedHidingSpots = new Set<string>();
  private prevHiddenSpotId: string | null = null;
  private exitGraceLeft = 0;

  private onKeyDownBound: (e: KeyboardEvent) => void;
  private onKeyUpBound: (e: KeyboardEvent) => void;
  private onBlurBound: () => void;
  private onPointerDownBound: (e: PointerEvent) => void;
  private onPointerMoveBound: (e: PointerEvent) => void;
  private onResizeBound: () => void;

  constructor(
    containerEl: HTMLElement,
    client: MultiplayerClient,
    selfId: string,
    initialSnapshot: NetMatchSnapshot,
    callbacks: RemoteEngineCallbacks,
  ) {
    this.client = client;
    this.selfId = selfId;
    this.snapshot = initialSnapshot;
    this.callbacks = callbacks;

    this.map = getResolvedMap(initialSnapshot.mapId, initialSnapshot.pooramLevel);
    this.gameMode = this.map.gameMode ?? 'CLASSIC_LAMPS';
    this.visionBlockers = this.map.obstacles.filter((o) => o.blocksVision);

    this.three = new ThreeWorldRenderer(containerEl, this.map);
    this.canvas = this.three.getDomCanvas();

    const selfActor = initialSnapshot.actors.find((a) => a.id === selfId);
    this.selfRole = selfActor?.role ?? 'HIDER';
    this.prevSelfChances = selfActor?.chancesLeft ?? 2;
    this.prevHeadStartWhole = Math.ceil(initialSnapshot.headStartLeft);
    this.prevWeather = initialSnapshot.weatherState?.current ?? 'CLEAR';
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

    this.applySnapshot(initialSnapshot);
    const me = this.actors.get(selfId);
    this.camX = me?.x ?? this.map.playerSpawn.x;
    this.camY = me?.y ?? this.map.playerSpawn.y;

    this.onKeyDownBound = this.handleKeyDown.bind(this);
    this.onKeyUpBound = this.handleKeyUp.bind(this);
    this.onBlurBound = this.handleWindowBlur.bind(this);
    this.onPointerDownBound = this.handlePointerDown.bind(this);
    this.onPointerMoveBound = this.handlePointerMove.bind(this);
    this.onResizeBound = this.resizeCanvas.bind(this);

    window.addEventListener('keydown', this.onKeyDownBound);
    window.addEventListener('keyup', this.onKeyUpBound);
    window.addEventListener('blur', this.onBlurBound);
    window.addEventListener('resize', this.onResizeBound);
    this.canvas.addEventListener('pointerdown', this.onPointerDownBound);
    this.canvas.addEventListener('pointermove', this.onPointerMoveBound);
    this.resizeCanvas();
  }

  public start() {
    if (this.running) return;
    this.running = true;
    this.lastTimestamp = performance.now();
    audioEngine.startAmbience(this.map.id, this.snapshot.difficulty);
    audioEngine.setWeather(this.prevWeather);

    const tick = () => {
      if (!this.running) return;
      const now = performance.now();
      const rawDt = (now - this.lastTimestamp) / 1000;
      this.lastTimestamp = now;
      const dt = Math.min(Math.max(rawDt, 0), 0.05);
      this.lastFrameDt = dt;
      this.update(dt);
      this.render();
      this.cancelNextFrame = this.three.afterDraw(tick);
    };
    this.cancelNextFrame = this.three.afterDraw(tick);
  }

  public destroy() {
    this.running = false;
    if (this.cancelNextFrame) {
      this.cancelNextFrame();
      this.cancelNextFrame = null;
    }
    audioEngine.stopAmbience();
    window.removeEventListener('keydown', this.onKeyDownBound);
    window.removeEventListener('keyup', this.onKeyUpBound);
    window.removeEventListener('blur', this.onBlurBound);
    window.removeEventListener('resize', this.onResizeBound);
    this.canvas.removeEventListener('pointerdown', this.onPointerDownBound);
    this.canvas.removeEventListener('pointermove', this.onPointerMoveBound);
    this.three.dispose();
  }

  public applySnapshot(snap: NetMatchSnapshot) {
    this.snapshot = snap;

    const nextWeather = snap.weatherState?.current ?? 'CLEAR';
    if (nextWeather !== this.prevWeather) {
      this.prevWeather = nextWeather;
      audioEngine.setWeather(nextWeather);
    }

    const whole = Math.ceil(snap.headStartLeft);
    if (whole !== this.prevHeadStartWhole) {
      this.prevHeadStartWhole = whole;
      if (whole > 0) audioEngine.playCountdownTick(false);
      else if (whole === 0) audioEngine.playCountdownTick(true);
    }

    if (snap.flagState) {
      if (snap.flagState.status !== this.prevFlagStatus) {
        if (snap.flagState.status === 'CARRIED') {
          audioEngine.playFlagTakenAlert();
        } else if (snap.flagState.status === 'HOISTED') {
          audioEngine.playFlagHoist();
        }
        this.prevFlagStatus = snap.flagState.status;
      }
    }

    if (snap.boxHuntState) {
      const placed = snap.boxHuntState.boxes.length;
      const found = snap.boxHuntState.boxes.filter((b) => b.found).length;
      if (placed > this.prevBoxesPlaced && this.selfRole === 'SEEKER') {
        audioEngine.playBoxPlace();
      }
      if (found > this.prevBoxesFound) {
        audioEngine.playBoxFound();
      }
      this.prevBoxesPlaced = placed;
      this.prevBoxesFound = found;
    }

    // Play audio for newly collected items
    for (const id of snap.collectedIds) {
      if (!this.prevCollected.has(id)) {
        this.prevCollected.add(id);
        const col = this.map.collectibles.find((c) => c.id === id);
        if (col?.kind === 'ELANEER_BOOST') audioEngine.playSpeedBoost();
        else if (col?.kind === 'PEBBLE_PILE') audioEngine.playPebbleClink();
        else if (col?.kind === 'BONUS_TREASURE') audioEngine.playKeyCollect(true);
        else audioEngine.playKeyCollect(false);
      }
    }

    // Spawn noise rings, puddle ripples + audio cues
    for (const ev of snap.noiseEvents) {
      if (ev.kind === 'PUDDLE') {
        const soft = ev.radius < 100;
        this.puddleRipples.push({
          x: ev.x,
          y: ev.y,
          radius: 8,
          maxRadius: soft ? 36 : 86,
          life: soft ? 0.58 : 0.92,
          maxLife: soft ? 0.58 : 0.92,
          soft,
        });
        if (!soft) {
          this.puddleRipples.push({
            x: ev.x,
            y: ev.y,
            radius: 5,
            maxRadius: 52,
            life: 0.54,
            maxLife: 0.54,
            soft: true,
          });
        }
        audioEngine.playPuddleSplash(soft);
        if (!soft) {
          this.noiseRings.push({
            x: ev.x,
            y: ev.y,
            radius: 10,
            maxRadius: ev.radius,
            life: 0.72,
            maxLife: 0.72,
            color: ev.color,
          });
          const me = this.actors.get(this.selfId);
          const isNearSelf = Boolean(me && dist({ x: me.renderX, y: me.renderY }, ev) <= 52);
          const actorLabel = ev.actorName ?? 'Hider';
          this.teamPings.push({
            x: ev.x,
            y: ev.y,
            life: this.selfRole === 'SEEKER' ? 4.2 : 3.4,
            maxLife: this.selfRole === 'SEEKER' ? 4.2 : 3.4,
            label:
              this.selfRole === 'SEEKER'
                ? `Splash! ${actorLabel} Revealed`
                : isNearSelf
                  ? 'Splash! Position Revealed'
                  : `${actorLabel} Splashed`,
            color: '#38bdf8',
          });
          if (this.selfRole === 'SEEKER') {
            if (this.puddleAlertFeedbackCooldown <= 0) {
              this.puddleAlertFeedbackCooldown = 1.6;
              audioEngine.playPuddleSoundAlert(true);
            }
            this.localMemoryBanner = `Puddle Alert! ${actorLabel}'s monsoon splash revealed their position!`;
            this.localMemoryBannerTimer = 3.2;
          } else if (isNearSelf && this.puddleAlertFeedbackCooldown <= 0) {
            this.puddleAlertFeedbackCooldown = 2.4;
            audioEngine.playPuddleSoundAlert(false);
            this.localMemoryBanner = 'Monsoon Puddle Splash! Sound alert revealed your position!';
            this.localMemoryBannerTimer = 3.0;
          }
        }
        continue;
      }
      if (ev.kind === 'THUNDER') {
        audioEngine.playThunderRoll();
        continue;
      }
      if (ev.kind === 'VILAKKU') {
        const blinded = ev.radius > 100;
        const nearLamp = snap.lampStates?.find((l) => dist(l, ev) <= 18);
        audioEngine.playVilakkuToggle(nearLamp ? nearLamp.lit : true, blinded);
        if (blinded) {
          this.noiseRings.push({
            x: ev.x,
            y: ev.y,
            radius: 10,
            maxRadius: ev.radius,
            life: 0.7,
            maxLife: 0.7,
            color: ev.color,
          });
        }
        continue;
      }
      this.noiseRings.push({
        x: ev.x,
        y: ev.y,
        radius: 10,
        maxRadius: ev.radius,
        life: 0.7,
        maxLife: 0.7,
        color: ev.color,
      });
      if (ev.kind === 'BELL') audioEngine.playTempleBell();
      else if (ev.kind === 'PEBBLE') audioEngine.playPebbleClink();
      else if (ev.kind === 'ROOSTER') audioEngine.playRoosterAlert();
      else if (ev.kind === 'TAG') audioEngine.playTagHit();
      else if (ev.kind === 'FREEZE') audioEngine.playFreezeHit();
      else if (ev.kind === 'UNFREEZE') audioEngine.playUnfreezeChime();
    }

    const seenIds = new Set<string>();
    for (const a of snap.actors) {
      seenIds.add(a.id);
      const existing = this.actors.get(a.id);
      if (existing) {
        Object.assign(existing, a);
      } else {
        this.actors.set(a.id, {
          ...a,
          renderX: a.x,
          renderY: a.y,
          renderAngle: a.angle,
        });
      }
      if (a.id === this.selfId) {
        this.selfRole = a.role;
        if (a.hiddenSpotId !== this.prevHiddenSpotId) {
          if (a.hiddenSpotId) {
            const spot = this.map.hidingSpots.find((s) => s.id === a.hiddenSpotId);
            audioEngine.playHideToggle(true, spot?.kind);
            this.exitGraceLeft = 0;
          } else if (this.prevHiddenSpotId) {
            const prevSpot = this.map.hidingSpots.find((s) => s.id === this.prevHiddenSpotId);
            audioEngine.playHideToggle(false, prevSpot?.kind);
            this.exitGraceLeft = prevSpot
              ? getHidingCoverProfile(prevSpot.kind).exitGraceSeconds
              : 0;
          }
          this.prevHiddenSpotId = a.hiddenSpotId;
        }
        if (a.hiddenSpotId) this.usedHidingSpots.add(a.hiddenSpotId);
        if (a.chancesLeft < this.prevSelfChances) {
          this.prevSelfChances = a.chancesLeft;
        }
      }
    }
    for (const id of this.actors.keys()) {
      if (!seenIds.has(id)) this.actors.delete(id);
    }
  }

  public spawnTeamPing(x: number, y: number, label: string, color: string) {
    this.teamPings.push({ x, y, life: 5.0, maxLife: 5.0, label, color });
  }

  public handleMatchEnded(payload: NetMatchEndPayload) {
    audioEngine.setAmbiencePaused(true);
    const victory =
      (this.selfRole === 'HIDER' && payload.winnerSide === 'HIDERS') ||
      (this.selfRole === 'SEEKER' && payload.winnerSide === 'SEEKERS');

    if (victory) audioEngine.playVictory();
    else audioEngine.playGameOver();

    const me = this.actors.get(this.selfId);
    const allHiders = Array.from(this.actors.values()).filter((a) => a.role === 'HIDER');
    const eliminatedCount =
      this.gameMode === 'FREEZE_TAG' ? allHiders.filter((a) => a.caught).length : 0;
    const frozenHidersCount =
      payload.frozenHidersCount ?? allHiders.filter((a) => a.frozen && !a.caught).length;
    const rescuesCount = me?.rescuesCount ?? 0;
    const evalRes = evaluateMapTasks(
      this.map,
      this.selfRole,
      {
        elapsedTime: payload.elapsedTime,
        checkpointsLit: payload.checkpointsLit,
        checkpointsTotal: payload.checkpointsTotal,
        hidersCaught: payload.hidersCaught,
        hidersTotal: payload.hidersTotal,
        alertsTriggered: payload.alertsTriggered,
        bonusCollected: payload.bonusCollected,
        usedSpotIds: me?.usedSpotIds ?? Array.from(this.usedHidingSpots),
        visitedZoneIds: me?.visitedZoneIds ?? [],
        bellsRung: me?.bellsRung ?? 0,
        pebblesThrown: me?.pebblesThrown ?? 0,
        elaneersUsed: me?.elaneersUsed ?? 0,
        roostersDisturbed: me?.roostersDisturbed ?? 0,
        spotsInspected: me?.spotsInspected ?? 0,
        escapedBase: victory && this.selfRole === 'HIDER',
        flagHoisted: payload.flagHoisted,
        boxesPlaced: this.snapshot.boxHuntState?.boxes.length ?? 0,
        boxesFound: payload.boxesFound ?? 0,
        boxesTotal: payload.boxesTotal ?? (this.snapshot.boxHuntState?.totalBoxes ?? 0),
        boxHuntPhase: this.snapshot.boxHuntState?.phase,
        rescuesCount,
        frozenHidersCount,
        isFrozen: Boolean(me?.frozen),
      },
      true,
      victory,
    );
    const completedChallengeIds = evalRes.completedIds;

    this.callbacks.onRoundEnd({
      victory,
      winnerSide: payload.winnerSide,
      playerRole: this.selfRole,
      isMultiplayer: true,
      mapId: this.map.id,
      mapName: this.map.name,
      gameMode: this.gameMode,
      pooramLevel: this.map.pooramLevel,
      elapsedTime: payload.elapsedTime,
      parTime: this.map.parTimeSeconds,
      checkpointsLit: payload.checkpointsLit,
      checkpointsTotal: payload.checkpointsTotal,
      hidersCaught: payload.hidersCaught,
      hidersTotal: payload.hidersTotal,
      alertsTriggered: payload.alertsTriggered,
      bonusCollected: payload.bonusCollected,
      uniqueHidingSpotsUsed: this.usedHidingSpots.size,
      boxesFound: payload.boxesFound ?? 0,
      boxesTotal: payload.boxesTotal ?? (this.snapshot.boxHuntState?.totalBoxes ?? 0),
      flagHoisted: payload.flagHoisted,
      rescuesCount,
      frozenHidersCount,
      eliminatedCount,
      flagCatchesUsed: this.snapshot.flagState?.catchesUsed ?? 0,
      starsEarned: completedChallengeIds.length,
      tasksTotal: evalRes.tasks.length,
      completedChallengeIds,
      reason: payload.reason,
    });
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

  public triggerInteract() {
    this.client.send({ type: 'player:interact' });
  }

  public triggerStartBoxHunt() {
    this.client.send({ type: 'player:start_box_hunt' });
  }

  public triggerPebble() {
    const me = this.actors.get(this.selfId);
    if (!me) return;
    const tx = this.pointerWorld?.x ?? me.renderX + Math.cos(me.renderAngle) * 190;
    const ty = this.pointerWorld?.y ?? me.renderY + Math.sin(me.renderAngle) * 190;
    this.client.send({ type: 'player:pebble', targetX: tx, targetY: ty });
  }

  public toggleSneakKey(active: boolean) {
    this.touchSneakActive = active;
  }

  private resizeCanvas() {
    this.three.resize();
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
      e.preventDefault();
      this.callbacks.onPauseRequested();
      return;
    }
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
      if (this.sneakToggleMode) {
        if (!e.repeat) {
          this.sneakToggledOn = !this.sneakToggledOn;
        }
      } else {
        this.heldKeys.add(e.code);
      }
    } else {
      const moveKeys = [
        'KeyW',
        'KeyA',
        'KeyS',
        'KeyD',
        'ArrowUp',
        'ArrowDown',
        'ArrowLeft',
        'ArrowRight',
      ];
      if (moveKeys.includes(e.code)) {
        if (e.code.startsWith('Arrow')) e.preventDefault();
        this.heldKeys.add(e.code);
      }
    }
    if ((e.code === 'Space' || e.code === 'KeyE') && !e.repeat) {
      e.preventDefault();
      this.triggerInteract();
    }
    if (e.code === 'KeyF' && !e.repeat) {
      e.preventDefault();
      this.triggerPebble();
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
    const worldPos = this.screenToWorld(e.clientX, e.clientY);
    this.pointerWorld = worldPos;
    const me = this.actors.get(this.selfId);

    if (e.pointerType === 'touch') {
      if (this.selfRole === 'HIDER' && me && !me.caught && !me.frozen) {
        if (me.hiddenSpotId) {
          const activeSpot = this.map.hidingSpots.find((h) => h.id === me.hiddenSpotId);
          if (activeSpot && dist(worldPos, activeSpot) <= activeSpot.radius + 58) {
            this.triggerInteract();
            return;
          }
        }
        const nearSpot = this.map.hidingSpots.find((h) => dist(me, h) <= h.radius + 26);
        if (nearSpot && dist(worldPos, nearSpot) <= nearSpot.radius + 52) {
          this.triggerInteract();
          return;
        }
        const nearBell = this.map.bells.find(
          (b) =>
            (this.snapshot.bellCooldowns[b.id] ?? 0) <= 0 &&
            dist(me, b) <= 46 &&
            dist(worldPos, b) <= 56,
        );
        if (nearBell) {
          this.triggerInteract();
          return;
        }
        const nearLamp = this.map.hazards.find(
          (hz) => hz.kind === 'LAMP_POOL' && dist(me, hz) <= 56 && dist(worldPos, hz) <= 64,
        );
        if (nearLamp) {
          this.triggerInteract();
          return;
        }
        if (this.gameMode === 'FREEZE_TAG') {
          const frozenMate = Array.from(this.actors.values()).find(
            (a) =>
              a.role === 'HIDER' &&
              a.id !== this.selfId &&
              a.frozen &&
              !a.caught &&
              dist(me, a) <= 52 &&
              dist(worldPos, a) <= 58,
          );
          if (frozenMate) {
            this.triggerInteract();
            return;
          }
        }
        if (!me.hiddenSpotId && me.pebbles > 0) {
          this.triggerPebble();
        }
      } else {
        this.triggerInteract();
      }
      return;
    }

    if (e.button === 0) {
      if (this.selfRole === 'HIDER') {
        if (me?.hiddenSpotId) {
          const activeSpot = this.map.hidingSpots.find((h) => h.id === me.hiddenSpotId);
          if (activeSpot && dist(worldPos, activeSpot) <= activeSpot.radius + 36) {
            this.triggerInteract();
            return;
          }
        }
        const nearLamp = me
          ? this.map.hazards.find(
              (hz) => hz.kind === 'LAMP_POOL' && dist(me, hz) <= 56 && dist(worldPos, hz) <= 54,
            )
          : undefined;
        if (!me?.hiddenSpotId && nearLamp) {
          this.triggerInteract();
          return;
        }
        const nearSpot = me
          ? this.map.hidingSpots.find((h) => dist(me, h) <= h.radius + 26)
          : undefined;
        if (!me?.hiddenSpotId && nearSpot && dist(worldPos, nearSpot) <= nearSpot.radius + 32) {
          this.triggerInteract();
        } else {
          this.triggerPebble();
        }
      } else {
        this.triggerInteract();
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

  private update(dt: number) {
    this.animTime += dt;

    // Emit local movement input to authoritative server
    this.inputEmitTimer -= dt;
    if (this.inputEmitTimer <= 0) {
      this.inputEmitTimer = 0.035;
      const { x: moveX, y: moveY } = this.readMoveAxis();

      const me = this.actors.get(this.selfId);
      let angle = me?.renderAngle ?? -Math.PI / 2;
      if (Math.hypot(moveX, moveY) > 0.1) {
        angle = Math.atan2(moveY, moveX);
      } else if (this.pointerWorld && me) {
        angle = Math.atan2(this.pointerWorld.y - me.renderY, this.pointerWorld.x - me.renderX);
      }

      const sneaking = this.isSneakingActive();
      this.client.send({
        type: 'player:input',
        moveX,
        moveY,
        angle,
        sneaking,
      });
    }

    // Smooth 60fps interpolation of all actors + local footstep surface audio
    const lerpFactor = 1 - Math.exp(-16 * dt);
    for (const a of this.actors.values()) {
      a.renderX += (a.x - a.renderX) * lerpFactor;
      a.renderY += (a.y - a.renderY) * lerpFactor;
      a.renderAngle = lerpAngle(a.renderAngle, a.angle, dt * 16);
    }

    if (this.exitGraceLeft > 0) {
      this.exitGraceLeft = Math.max(0, this.exitGraceLeft - dt);
    }

    const meActor = this.actors.get(this.selfId);
    if (meActor && !meActor.caught && !meActor.frozen && !meActor.hiddenSpotId) {
      const { x: mvX, y: mvY } = this.readMoveAxis();
      if (Math.hypot(mvX, mvY) > 0.1) {
        const sneaking = this.isSneakingActive();
        const surface = detectGroundSurface(this.map, { x: meActor.renderX, y: meActor.renderY });
        audioEngine.playFootstep((sneaking || this.exitGraceLeft > 0) && this.selfRole === 'HIDER', surface);
      }
    }

    if (meActor && this.cicadaVegetationPoints.length > 0) {
      let bestDist = Infinity;
      let bestDx = 0;
      for (const vp of this.cicadaVegetationPoints) {
        const dVeg = dist({ x: meActor.renderX, y: meActor.renderY }, vp);
        if (dVeg < bestDist) {
          bestDist = dVeg;
          bestDx = vp.x - meActor.renderX;
        }
      }
      const prox01 = clamp(1 - bestDist / 420, 0, 1);
      const pan = clamp(bestDx / 260, -0.8, 0.8);
      audioEngine.updateCicadaProximity(prox01, pan);
    }

    if (this.puddleAlertFeedbackCooldown > 0) {
      this.puddleAlertFeedbackCooldown = Math.max(0, this.puddleAlertFeedbackCooldown - dt);
    }

    if (this.localMemoryBannerTimer > 0) {
      this.localMemoryBannerTimer = Math.max(0, this.localMemoryBannerTimer - dt);
      if (this.localMemoryBannerTimer <= 0) {
        this.localMemoryBanner = null;
      }
    }

    if (
      meActor &&
      !meActor.caught &&
      !meActor.frozen &&
      !meActor.hiddenSpotId &&
      this.memorySpots.length > 0
    ) {
      const pos = { x: meActor.renderX, y: meActor.renderY };
      for (const spot of this.memorySpots) {
        if (this.unlockedPhotoIds.has(spot.photoId)) continue;
        if (dist(pos, spot) <= 48) {
          const res = unlockTrivandrumMemory(spot.photoId, this.map.id, spot.spotName);
          this.unlockedPhotoIds.add(spot.photoId);
          if (res.isNew && res.photo) {
            audioEngine.playMemoryUnlockChime();
            this.localMemoryBanner = `Old Trivandrum Photo Unlocked: ${res.photo.title} (${res.unlockedCount}/${res.totalCount})`;
            this.localMemoryBannerTimer = 4.8;
            this.callbacks.onMemoryUnlocked?.(res.photo, res.unlockedCount, res.totalCount);
          }
        }
      }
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

    const me = this.actors.get(this.selfId);
    const targetCamX = me ? me.renderX : this.map.width * 0.5;
    const targetCamY = me ? me.renderY : this.map.height * 0.5;
    const camLerp = 1 - Math.exp(-9 * dt);
    this.camX += (targetCamX - this.camX) * camLerp;
    this.camY += (targetCamY - this.camY) * camLerp;

    this.hudTimer -= dt;
    if (this.hudTimer <= 0) {
      this.hudTimer = 0.08;
      this.pushHUD();
    }
  }

  private pushHUD() {
    const me = this.actors.get(this.selfId);
    const allLamps = this.map.collectibles.filter((c) => c.kind === 'LAMP_CHECKPOINT');
    const collected = new Set(this.snapshot.collectedIds);
    const checkpointsLit = allLamps.filter((c) => collected.has(c.id)).length;
    const bonusCollected = this.map.collectibles.some(
      (c) => c.kind === 'BONUS_TREASURE' && collected.has(c.id),
    );
    const lampList =
      this.snapshot.lampStates && this.snapshot.lampStates.length > 0
        ? this.snapshot.lampStates
        : this.map.hazards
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
    const nearLampZone = me ? lampList.find((l) => dist(me, l) <= l.radius) : undefined;
    const lightningActive = (this.snapshot.weatherState?.lightningRevealLeft ?? 0) > 0;
    const inLightPool = Boolean(nearLampZone && nearLampZone.lit);
    const inShadowZone = Boolean(nearLampZone && !nearLampZone.lit) && !lightningActive;
    const blindedSeekersCount = Array.from(this.actors.values()).filter(
      (a) => a.role === 'SEEKER' && Boolean(a.blinded),
    ).length;

    const boxHunt = this.snapshot.boxHuntState ?? null;
    const allHiders = Array.from(this.actors.values()).filter((a) => a.role === 'HIDER');
    const eliminatedCount =
      this.gameMode === 'FREEZE_TAG' ? allHiders.filter((a) => a.caught).length : 0;
    const frozenHidersCount =
      this.gameMode === 'FREEZE_TAG'
        ? allHiders.filter((a) => a.frozen && !a.caught).length
        : 0;

    let nearbyPrompt: string | null = null;
    if (me && me.caught && this.gameMode === 'FREEZE_TAG') {
      nearbyPrompt = 'ELIMINATED (Frozen 3 times) · Spectating match';
    } else if (me && !me.caught) {
      if (this.selfRole === 'HIDER') {
        if (me.frozen) {
          nearbyPrompt = `FROZEN (${me.freezeCount ?? 1}/3) · Wait for an unfrozen Hider to touch you!`;
        } else if (this.gameMode === 'FREEZE_TAG') {
          const frozenMate = allHiders.find(
            (a) => a.id !== this.selfId && a.frozen && !a.caught && dist(me, a) <= 52,
          );
          if (frozenMate) {
            nearbyPrompt = `Touch / Space · Unfreeze ${frozenMate.name}!`;
          }
        }
        if (!nearbyPrompt && !me.frozen) {
          if (me.hiddenSpotId) {
            const sp = this.map.hidingSpots.find((h) => h.id === me.hiddenSpotId);
            nearbyPrompt = `Space · Exit ${sp?.label ?? 'Cover'}`;
          } else if (this.gameMode === 'BOX_HUNT' && boxHunt?.phase === 'HIDING_BOXES') {
            nearbyPrompt = `Wait in Punnamada Ferry Pavilion (${Math.ceil(boxHunt.phaseTimeLeft)}s)`;
          } else if (this.gameMode === 'BOX_HUNT' && boxHunt?.phase === 'FINDING_BOXES') {
            const nearBox = boxHunt.boxes.find(
              (b) => !b.found && b.x > -100 && dist(me, b) <= 54,
            );
            if (nearBox) nearbyPrompt = 'Space · Open Hidden Box';
          }
          if (!nearbyPrompt && !me.hiddenSpotId) {
            const bell = this.map.bells.find(
              (b) => (this.snapshot.bellCooldowns[b.id] ?? 0) <= 0 && dist(me, b) <= 46,
            );
            if (bell) {
              nearbyPrompt = 'Space · Ring Brass Bell';
            } else {
              const nearLamp = lampList.find((l) => dist(me, l) <= 56);
              if (nearLamp) {
                nearbyPrompt = nearLamp.lit
                  ? 'Space · Extinguish Vilakku (Shadow Zone)'
                  : nearLamp.flashCooldown <= 0
                    ? 'Space · Relight & Flash Vilakku!'
                    : 'Space · Relight Vilakku';
              } else {
                const spot = this.map.hidingSpots.find((h) => dist(me, h) <= h.radius + 26);
                if (spot) nearbyPrompt = `Space · Hide in ${spot.label}`;
              }
            }
          }
        }
      } else if (this.snapshot.headStartLeft <= 0) {
        if (this.gameMode === 'BOX_HUNT' && boxHunt?.phase === 'HIDING_BOXES') {
          nearbyPrompt =
            boxHunt.boxes.length < boxHunt.totalBoxes
              ? `Space / Click · Place Box (${boxHunt.boxes.length}/${boxHunt.totalBoxes})`
              : 'All 4 Boxes Placed · Click Start Hunt or Wait';
        } else if (
          this.gameMode === 'FLAG_HOIST' &&
          this.snapshot.flagState?.status === 'CARRIED' &&
          (this.snapshot.flagState.catchesUsed ?? 0) < (this.snapshot.flagState.maxCatches ?? 2) &&
          dist(me, this.snapshot.flagState) <= 56
        ) {
          nearbyPrompt = `Space / Click · Catch Flag (${this.snapshot.flagState.catchesUsed ?? 0}/${this.snapshot.flagState.maxCatches ?? 2})`;
        } else {
          const snuffedLamp = lampList.find((l) => !l.lit && dist(me, l) <= 56);
          if (snuffedLamp) {
            nearbyPrompt = 'Space / Click · Relight Vilakku';
          } else {
            const spot = this.map.hidingSpots.find((h) => dist(me, h) <= h.radius + 32);
            if (spot) nearbyPrompt = `Space / Click · Inspect ${spot.label}`;
          }
        }
      }
    }

    const stealthStatus: HUDSnapshot['stealthStatus'] =
      this.snapshot.headStartLeft > 0
        ? 'COUNTDOWN'
        : me?.caught
          ? 'CAUGHT'
          : me?.frozen
            ? 'FROZEN'
            : this.selfRole === 'SEEKER'
              ? 'SEEKING'
              : me?.hiddenSpotId
                ? 'HIDDEN'
                : me?.alerted
                  ? 'SPOTTED'
                  : (me?.suspicion ?? 0) > 0.2
                    ? 'SUSPICIOUS'
                    : 'CLEAR';

    const hidersCaught = Math.max(0, this.snapshot.hidersTotal - this.snapshot.hidersAlive);
    const boxesFound = boxHunt ? boxHunt.boxes.filter((b) => b.found).length : 0;
    const boxesTotal = boxHunt?.totalBoxes ?? 0;
    const { tasks } = evaluateMapTasks(
      this.map,
      this.selfRole,
      {
        elapsedTime: this.snapshot.elapsedTime,
        checkpointsLit,
        checkpointsTotal: allLamps.length,
        hidersCaught: this.gameMode === 'FREEZE_TAG' ? frozenHidersCount : hidersCaught,
        hidersTotal: this.snapshot.hidersTotal,
        alertsTriggered: this.snapshot.alertsTriggered,
        bonusCollected,
        usedSpotIds: me?.usedSpotIds ?? Array.from(this.usedHidingSpots),
        visitedZoneIds: me?.visitedZoneIds ?? [],
        bellsRung: me?.bellsRung ?? 0,
        pebblesThrown: me?.pebblesThrown ?? 0,
        elaneersUsed: me?.elaneersUsed ?? 0,
        roostersDisturbed: me?.roostersDisturbed ?? 0,
        spotsInspected: me?.spotsInspected ?? 0,
        escapedBase: false,
        flagHoisted: this.snapshot.flagState?.status === 'HOISTED',
        boxesPlaced: boxHunt?.boxes.length ?? 0,
        boxesFound,
        boxesTotal,
        boxHuntPhase: boxHunt?.phase,
        rescuesCount: me?.rescuesCount ?? 0,
        frozenHidersCount,
        isFrozen: Boolean(me?.frozen),
      },
      false,
      false,
    );

    const flagOk = !this.map.flagObjective || this.snapshot.flagState?.status === 'HOISTED';
    if (
      !nearbyPrompt &&
      this.selfRole === 'HIDER' &&
      !me?.frozen &&
      this.snapshot.flagState?.status === 'CARRIED' &&
      this.snapshot.flagState.carrierId === this.selfId
    ) {
      nearbyPrompt = `Carrying Flag · Hoist at ${this.map.flagObjective?.hoistLabel ?? 'Flagpole'} to WIN!`;
    }

    const weatherState =
      this.snapshot.weatherState ?? createInitialWeatherState(this.snapshot.difficulty);
    const inOpenArea = me
      ? isPositionInOpenArea(me, this.map, me.hiddenSpotId)
      : false;
    const escapeJettyOpenIn =
      this.gameMode === 'HIDE_SURVIVAL'
        ? Math.max(
            0,
            Math.ceil(
              getEscapeJettyUnlockSeconds(this.map) -
                this.snapshot.elapsedTime,
            ),
          )
        : null;
    const baseActive =
      this.gameMode === 'HIDE_SURVIVAL'
        ? escapeJettyOpenIn === 0
        : checkpointsLit >= allLamps.length && flagOk;

    const activeHiddenSpot = me?.hiddenSpotId
      ? this.map.hidingSpots.find((h) => h.id === me.hiddenSpotId) ?? null
      : null;
    const activeCoverProfile = activeHiddenSpot
      ? getHidingCoverProfile(activeHiddenSpot.kind)
      : null;

    const seekerPositions = Array.from(this.actors.values())
      .filter((a) => a.role === 'SEEKER')
      .map((a) => ({ x: a.renderX, y: a.renderY }));
    const stealthEval = evaluatePlayerStealth({
      pos: me ? { x: me.renderX, y: me.renderY } : this.map.playerSpawn,
      map: this.map,
      lamps: lampList,
      hiddenSpot: activeHiddenSpot,
      isSneaking: Boolean(me?.sneaking),
      exitGraceLeft: this.exitGraceLeft,
      weatherState,
      maxSuspicion: me?.suspicion ?? 0,
      isAlerted: Boolean(me?.alerted),
      isCaught: Boolean(me?.caught),
      isFrozen: Boolean(me?.frozen),
      isSeekerRole: this.selfRole === 'SEEKER',
      headStartLeft: this.snapshot.headStartLeft,
      seekers: seekerPositions,
    });

    this.callbacks.onHUDUpdate({
      mapId: this.map.id,
      mapName: this.map.name,
      gameMode: this.gameMode,
      pooramLevel: this.map.pooramLevel,
      playerRole: this.selfRole,
      seekerCount: this.snapshot.seekerCount,
      elapsedTime: this.snapshot.elapsedTime,
      parTime: this.map.parTimeSeconds,
      matchTimeLeft: this.snapshot.matchTimeLeft,
      headStartLeft: this.snapshot.headStartLeft,
      checkpointsLit,
      checkpointsTotal: allLamps.length,
      hidersAlive: this.snapshot.hidersAlive,
      hidersTotal: this.snapshot.hidersTotal,
      bonusCollected,
      uniqueHidingSpotsUsed: this.usedHidingSpots.size,
      pebbles: me?.pebbles ?? 0,
      speedBoostLeft: me?.speedBoostLeft ?? 0,
      chancesLeft: me?.chancesLeft ?? 0,
      maxChances: me?.maxChances ?? 2,
      isHidden: Boolean(me?.hiddenSpotId),
      hiddenSpotLabel: activeHiddenSpot?.label ?? null,
      hiddenCoverTier: activeCoverProfile?.tier ?? null,
      stealthBonusLabel: activeCoverProfile
        ? activeCoverProfile.stealthBonusLabel
        : this.exitGraceLeft > 0
          ? `Shadow Grace · Silent Steps (${this.exitGraceLeft.toFixed(1)}s)`
          : null,
      exitGraceLeft: this.exitGraceLeft,
      isCaught: Boolean(me?.caught),
      isFrozen: Boolean(me?.frozen),
      freezeCount: me?.freezeCount ?? 0,
      maxFreezes: me?.maxFreezes ?? 3,
      eliminatedCount,
      frozenHidersCount,
      rescuesCount: me?.rescuesCount ?? 0,
      isSneaking: Boolean(me?.sneaking),
      inLightPool,
      inShadowZone,
      lightningActive,
      blindedSeekersCount,
      stealthStatus,
      stealthLevel: stealthEval.stealthLevel,
      stealthSource: stealthEval.source,
      stealthDetail: stealthEval.detail,
      maxSuspicion: me?.suspicion ?? 0,
      alertsTriggered: this.snapshot.alertsTriggered,
      baseActive,
      nearbyPrompt,
      alertBanner: this.snapshot.alertBanner ?? this.localMemoryBanner ?? null,
      muted: audioEngine.isMuted(),
      playerX: me?.renderX ?? this.map.playerSpawn.x,
      playerY: me?.renderY ?? this.map.playerSpawn.y,
      flagState: this.snapshot.flagState ? { ...this.snapshot.flagState } : null,
      boxHuntState: boxHunt
        ? { ...boxHunt, boxes: boxHunt.boxes.map((b) => ({ ...b })) }
        : null,
      weatherState: { ...weatherState },
      inOpenArea,
      escapeJettyOpenIn,
      tasks,
    });
  }

  private render() {
    const collected = new Set(this.snapshot.collectedIds);
    const allLamps = this.map.collectibles.filter((c) => c.kind === 'LAMP_CHECKPOINT');
    const lit = allLamps.filter((c) => collected.has(c.id)).length;
    const flagOk = !this.map.flagObjective || this.snapshot.flagState?.status === 'HOISTED';
    const baseActive =
      this.gameMode === 'HIDE_SURVIVAL'
        ? this.snapshot.elapsedTime >= getEscapeJettyUnlockSeconds(this.map)
        : lit >= allLamps.length && flagOk;

    const me = this.actors.get(this.selfId);
    const viewerPos = me ? { x: me.renderX, y: me.renderY } : this.map.playerSpawn;

    const visionCones: RenderVisionConeDTO[] = [];
    const hideBoxPhase =
      this.gameMode === 'BOX_HUNT' && this.snapshot.boxHuntState?.phase === 'HIDING_BOXES';
    const lightningReveal = (this.snapshot.weatherState?.lightningRevealLeft ?? 0) > 0;
    if (this.snapshot.headStartLeft <= 0 && !hideBoxPhase) {
      const visionMult =
        (this.snapshot.weatherState?.seekerVisionMult ?? 1) * (lightningReveal ? 1.22 : 1.0);
      for (const a of this.actors.values()) {
        if (a.role !== 'SEEKER' || a.blinded) continue;
        const range = 250 * visionMult;
        const poly = computeVisionPolygon(
          { x: a.renderX, y: a.renderY },
          a.renderAngle,
          Math.PI * 0.46,
          range,
          this.visionBlockers,
          this.map.width,
          this.map.height,
          28,
        );
        visionCones.push({
          x: a.renderX,
          y: a.renderY,
          poly,
          state: a.alerted ? 'ALERT' : 'PATROL',
        });
      }
    }

    const actors: RenderActorDTO[] = [];
    for (const a of this.actors.values()) {
      const isSelf = a.id === this.selfId;
      if (a.role === 'HIDER') {
        if (a.caught) continue;
        if (a.hiddenSpotId && this.selfRole === 'SEEKER') continue;
        actors.push({
          id: a.id,
          name: a.name,
          role: 'HIDER',
          x: a.renderX,
          y: a.renderY,
          angle: a.renderAngle,
          avatar: a.avatar ?? DEFAULT_AVATAR,
          isSelf,
          hidden: Boolean(a.hiddenSpotId),
          caught: a.caught,
          frozen: a.frozen,
          alerted: a.alerted && !a.frozen,
          sneaking: a.sneaking,
          speedBoost: a.speedBoostLeft > 0,
          invulnBlink: a.invulnTimer > 0 && Math.floor(this.animTime * 16) % 2 === 0,
          carryingFlag:
            !a.hiddenSpotId &&
            this.snapshot.flagState?.status === 'CARRIED' &&
            this.snapshot.flagState.carrierId === a.id,
          label: a.frozen
            ? isSelf
              ? `FROZEN (${a.freezeCount ?? 1}/3) · WAIT FOR ALLY`
              : this.selfRole === 'HIDER'
                ? `${a.name} · FREE (${a.freezeCount ?? 1}/3)`
                : `${a.name} · FROZEN (${a.freezeCount ?? 1}/3)`
            : isSelf
              ? 'You'
              : a.name,
          labelColor: a.frozen ? '#7dd3fc' : a.alerted ? '#f87171' : '#ecfdf5',
        });
      } else {
        actors.push({
          id: a.id,
          name: a.name,
          role: 'SEEKER',
          x: a.renderX,
          y: a.renderY,
          angle: a.renderAngle,
          avatar: a.avatar ?? DEFAULT_AVATAR,
          isSelf,
          hidden: false,
          caught: false,
          frozen: false,
          blinded: Boolean(a.blinded),
          alerted: a.alerted,
          countingLeft: this.snapshot.headStartLeft > 0 ? this.snapshot.headStartLeft : 0,
          label: a.blinded
            ? 'BLINDED!'
            : isSelf
              ? `${a.name} (You)`
              : a.name,
          labelColor: a.blinded ? '#fef08a' : isSelf ? '#fca5a5' : '#fde68a',
        });
      }
    }

    const renderState: WorldRenderState = {
      animTime: this.animTime,
      camX: clamp(this.camX, 240, this.map.width - 240),
      camY: clamp(this.camY, 200, this.map.height - 200),
      difficulty: this.snapshot.difficulty,
      weatherState:
        this.snapshot.weatherState ?? createInitialWeatherState(this.snapshot.difficulty),
      headStartLeft: this.snapshot.headStartLeft,
      elapsedTime: this.snapshot.elapsedTime,
      selfRole: this.selfRole,
      viewerPos,
      nearbyHidingSpotId: me?.hiddenSpotId ?? null,
      hideRingRadius: this.selfRole === 'SEEKER' ? 32 : 26,
      baseActive,
      flagState: this.snapshot.flagState ?? null,
      boxHuntState: this.snapshot.boxHuntState ?? null,
      lamps:
        this.snapshot.lampStates && this.snapshot.lampStates.length > 0
          ? this.snapshot.lampStates
          : this.map.hazards
              .filter((hz) => hz.kind === 'LAMP_POOL')
              .map((hz) => ({
                id: hz.id,
                x: hz.x,
                y: hz.y,
                radius: hz.radius,
                lit: true,
                flashCooldown: 0,
                flashAnim: 0,
              })),
      unlockedPhotoIds: Array.from(this.unlockedPhotoIds),
      actors,
      visionCones,
      collectibles: this.map.collectibles.map((c) => ({
        ...c,
        collected: collected.has(c.id),
      })),
      bells: this.map.bells.map((b) => ({
        id: b.id,
        x: b.x,
        y: b.y,
        ready: (this.snapshot.bellCooldowns[b.id] ?? 0) <= 0,
        ringAnim: 0,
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
      pebbles: [],
      footprints: [],
      particles: [],
      worldPrompt: null,
    };

    this.three.renderFrame(renderState, this.lastFrameDt);
  }
}
