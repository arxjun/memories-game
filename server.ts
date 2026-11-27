import express from 'express';
import fs from 'fs';
import http from 'http';
import JSZip from 'jszip';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import { buildStandaloneHtml } from './exportStandalone.ts';
import { DEFAULT_AVATAR, botAvatarFromSeed, sanitizeAvatarConfig } from './src/game/avatar.ts';
import { getHidingCoverProfile } from './src/game/hidingCover.ts';
import { KERALA_MAPS, getEscapeJettyUnlockSeconds, getResolvedMap } from './src/game/maps.ts';
import { findGridPath } from './src/game/pathfinding.ts';
import { evaluatePlayerStealth } from './src/game/stealth.ts';
import {
  MAX_ROOM_PLAYERS,
  MAX_SEEKERS,
  type ClientToServerMessage,
  type LobbyPlayerInfo,
  type NetActorState,
  type NetMatchEndPayload,
  type NetMatchSnapshot,
  type NetNoiseEvent,
  type RoomSettings,
  type RoomSummary,
  type ServerToClientMessage,
} from './src/game/protocol.ts';
import {
  clamp,
  dist,
  hasLineOfSight,
  lerpAngle,
  normalizeAngle,
  resolveCircleWorldCollision,
} from './src/game/raycast.ts';
import type {
  AvatarConfig,
  BoxHuntRuntimeState,
  FlagRuntimeState,
  GameModeType,
  GlobalChatMessage,
  LampRuntimeState,
  MapDefinition,
  ObstacleRect,
  PlayerRole,
  PooramLevelId,
  PublicComment,
  SeekerCountOption,
  Vec2,
  WeatherRuntimeState,
} from './src/game/types.ts';
import {
  WEATHER_PRESETS,
  advanceWeatherState,
  createInitialWeatherState,
  isPositionInOpenArea,
} from './src/game/weather.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const MATCH_DURATION_SECONDS = 165;

interface ServerAiPathEntry {
  goal: Vec2;
  waypoints: Vec2[];
  idx: number;
  refreshIn: number;
  lastPos: Vec2;
  stuckTime: number;
}

const matchAiPathCaches = new WeakMap<ActiveMatchState, Map<string, ServerAiPathEntry>>();

function getServerSteeredTarget(
  match: ActiveMatchState,
  actorId: string,
  pos: Vec2,
  goal: Vec2,
  dt: number,
): Vec2 {
  let cache = matchAiPathCaches.get(match);
  if (!cache) {
    cache = new Map<string, ServerAiPathEntry>();
    matchAiPathCaches.set(match, cache);
  }
  let entry = cache.get(actorId);
  if (!entry) {
    entry = {
      goal: { ...goal },
      waypoints: findGridPath(match.map, pos, goal),
      idx: 0,
      refreshIn: 0.35,
      lastPos: { ...pos },
      stuckTime: 0,
    };
    cache.set(actorId, entry);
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
      entry.waypoints = findGridPath(match.map, pos, goal);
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

interface ConnectedClient {
  id: string;
  ws: WebSocket;
  name: string;
  avatar: AvatarConfig;
  roomCode: string | null;
}

interface RoomMember {
  clientId: string;
  name: string;
  role: PlayerRole;
  avatar: AvatarConfig;
  isHost: boolean;
}

interface SimActor extends NetActorState {
  inputMoveX: number;
  inputMoveY: number;
  inputAngle: number;
  inputSneaking: boolean;
  mudTimer: number;
  puddleCooldown: number;
  exitGraceLeft: number;
  blindTimer: number;
  botWaypointIndex: number;
  botPauseTimer: number;
  botInvestigateTarget: Vec2 | null;
  botSearchTimer: number;
  botHideTimer: number;
  botTargetCollectibleId: string | null;
  waypoints: Vec2[];
  visionRange: number;
  visionAngle: number;
  baseSpeed: number;
  inspectedSpotIds: Set<string>;
  flagsReclaimed: number;
}

interface ActiveMatchState {
  map: MapDefinition;
  gameMode: GameModeType;
  visionBlockers: ObstacleRect[];
  settings: RoomSettings;
  headStartLeft: number;
  elapsedTime: number;
  matchTimeLeft: number;
  actors: Map<string, SimActor>;
  collectedIds: Set<string>;
  bellCooldowns: Map<string, number>;
  roosterCooldowns: Map<string, number>;
  lamps: LampRuntimeState[];
  pendingNoises: NetNoiseEvent[];
  alertsTriggered: number;
  flagState: FlagRuntimeState | null;
  boxHuntState: BoxHuntRuntimeState | null;
  boxHideBotTargets: Vec2[];
  weatherState: WeatherRuntimeState;
  escapeJettyAnnounced: boolean;
  alertBanner: string | null;
  alertBannerTimer: number;
  tickCounter: number;
  loopTimer: NodeJS.Timeout | null;
}

interface GameRoom {
  code: string;
  members: Map<string, RoomMember>;
  settings: RoomSettings;
  match: ActiveMatchState | null;
}

const clients = new Map<string, ConnectedClient>();
const rooms = new Map<string, GameRoom>();
const globalChatHistory: GlobalChatMessage[] = [];
const DATA_DIR = path.resolve(__dirname, 'data');
const COMMENTS_FILE = path.join(DATA_DIR, 'comments.json');

function loadComments(): PublicComment[] {
  try {
    if (!fs.existsSync(COMMENTS_FILE)) return [];
    const raw = fs.readFileSync(COMMENTS_FILE, 'utf-8');
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed;
  } catch {
    return [];
  }
}

function saveComments(comments: PublicComment[]) {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(COMMENTS_FILE, JSON.stringify(comments, null, 2), 'utf-8');
  } catch (err) {
    console.error('Failed to save comments:', err);
  }
}

let commentsStore: PublicComment[] = loadComments();

const BOT_HIDER_NAMES = [
  'Meenakshi',
  'Appu',
  'Kunju',
  'Ammu',
  'Rajan',
  'Lakshmi',
  'Suresh',
  'Gopika',
  'Devu',
  'Nandu',
];

function genId(prefix: string): string {
  return `${prefix}-${Math.random().toString(36).slice(2, 8)}`;
}

function genRoomCode(): string {
  const words = ['ORMA', 'TVM', 'KOLLAM', 'VENICE', 'THARA', 'KERALA'];
  for (let i = 0; i < 20; i++) {
    const word = words[Math.floor(Math.random() * words.length)];
    const num = 10 + Math.floor(Math.random() * 89);
    const code = `${word}-${num}`;
    if (!rooms.has(code)) return code;
  }
  return `KRL-${Date.now().toString().slice(-4)}`;
}

function sendToClient(clientId: string, msg: ServerToClientMessage) {
  const c = clients.get(clientId);
  if (!c || c.ws.readyState !== WebSocket.OPEN) return;
  c.ws.send(JSON.stringify(msg));
}

function broadcastRoom(room: GameRoom, msg: ServerToClientMessage) {
  const raw = JSON.stringify(msg);
  for (const member of room.members.values()) {
    const c = clients.get(member.clientId);
    if (c && c.ws.readyState === WebSocket.OPEN) {
      c.ws.send(raw);
    }
  }
}

function countSeekersInRoom(room: GameRoom): number {
  let count = 0;
  for (const m of room.members.values()) {
    if (m.role === 'SEEKER') count += 1;
  }
  return count;
}

function enforceSeekerCap(room: GameRoom) {
  if (room.settings.seekerCount <= 0) {
    room.settings.seekerCount = 0;
    return;
  }
  const limit = Math.max(1, Math.floor(room.settings.seekerCount)) as SeekerCountOption;
  room.settings.seekerCount = limit;
  const seekers = Array.from(room.members.values()).filter((m) => m.role === 'SEEKER');
  while (seekers.length > limit) {
    const demoted = seekers.pop();
    if (demoted) demoted.role = 'HIDER';
  }
}

function broadcastLobbyState(room: GameRoom) {
  const players: LobbyPlayerInfo[] = Array.from(room.members.values()).map((m) => ({
    id: m.clientId,
    name: m.name,
    role: m.role,
    avatar: m.avatar,
    isHost: m.isHost,
    connected: clients.has(m.clientId),
  }));

  for (const member of room.members.values()) {
    sendToClient(member.clientId, {
      type: 'lobby:state',
      payload: {
        roomCode: room.code,
        selfId: member.clientId,
        players,
        settings: room.settings,
        inMatch: room.match !== null,
        maxPlayers: MAX_ROOM_PLAYERS,
        maxSeekers: MAX_SEEKERS,
      },
    });
  }
}

function removeClientFromRoom(clientId: string) {
  const client = clients.get(clientId);
  if (!client || !client.roomCode) return;
  const room = rooms.get(client.roomCode);
  client.roomCode = null;
  if (!room) return;

  const wasHost = room.members.get(clientId)?.isHost ?? false;
  room.members.delete(clientId);

  if (room.match) {
    const actor = room.match.actors.get(clientId);
    if (
      actor &&
      room.match.flagState?.status === 'CARRIED' &&
      room.match.flagState.carrierId === clientId
    ) {
      room.match.flagState.status = 'DROPPED';
      room.match.flagState.x = actor.x;
      room.match.flagState.y = actor.y;
      room.match.flagState.carrierId = null;
      room.match.flagState.carrierName = null;
    }
    room.match.actors.delete(clientId);
  }

  if (room.members.size === 0) {
    if (room.match?.loopTimer) {
      clearInterval(room.match.loopTimer);
    }
    rooms.delete(room.code);
    return;
  }

  if (wasHost) {
    const first = room.members.values().next().value;
    if (first) first.isHost = true;
  }
  broadcastLobbyState(room);
}

function buildMatchSnapshotBase(room: GameRoom, match: ActiveMatchState): NetMatchSnapshot {
  const actors: NetActorState[] = [];
  for (const a of match.actors.values()) {
    actors.push({
      id: a.id,
      name: a.name,
      role: a.role,
      avatar: a.avatar,
      isBot: a.isBot,
      x: a.x,
      y: a.y,
      angle: a.angle,
      sneaking: a.sneaking,
      hiddenSpotId: a.hiddenSpotId,
      caught: a.caught,
      frozen: a.frozen,
      freezeCount: a.freezeCount,
      maxFreezes: a.maxFreezes,
      chancesLeft: a.chancesLeft,
      maxChances: a.maxChances,
      invulnTimer: a.invulnTimer,
      speedBoostLeft: a.speedBoostLeft,
      pebbles: a.pebbles,
      suspicion: a.suspicion,
      alerted: a.alerted,
      blinded: a.blindTimer > 0,
      tagsCount: a.tagsCount,
      rescuesCount: a.rescuesCount,
      freezesCount: a.freezesCount,
      usedSpotIds: a.usedSpotIds,
      visitedZoneIds: a.visitedZoneIds,
      bellsRung: a.bellsRung,
      pebblesThrown: a.pebblesThrown,
      elaneersUsed: a.elaneersUsed,
      roostersDisturbed: a.roostersDisturbed,
      spotsInspected: a.spotsInspected,
    });
  }

  const bellCooldowns: Record<string, number> = {};
  for (const [id, cd] of match.bellCooldowns.entries()) {
    if (cd > 0) bellCooldowns[id] = cd;
  }

  const hiders = actors.filter((a) => a.role === 'HIDER');
  const hidersAlive =
    match.gameMode === 'FREEZE_TAG'
      ? hiders.filter((a) => !a.caught && !a.frozen).length
      : hiders.filter((a) => !a.caught).length;

  const snapshot: NetMatchSnapshot = {
    roomCode: room.code,
    mapId: match.map.id,
    pooramLevel: match.settings.pooramLevel,
    difficulty: match.settings.difficulty,
    seekerCount: match.settings.seekerCount,
    headStartLeft: match.headStartLeft,
    elapsedTime: match.elapsedTime,
    matchTimeLeft: match.matchTimeLeft,
    actors,
    collectedIds: Array.from(match.collectedIds),
    bellCooldowns,
    lampStates: match.lamps.map((l) => ({ ...l })),
    noiseEvents: match.pendingNoises,
    hidersAlive,
    hidersTotal: hiders.length,
    alertsTriggered: match.alertsTriggered,
    flagState: match.flagState ? { ...match.flagState } : null,
    boxHuntState: match.boxHuntState
      ? {
          ...match.boxHuntState,
          boxes: match.boxHuntState.boxes.map((b) => ({ ...b })),
        }
      : null,
    weatherState: { ...match.weatherState },
    alertBanner: match.alertBanner,
  };
  match.pendingNoises = [];
  return snapshot;
}

function sanitizeSnapshotForMember(
  base: NetMatchSnapshot,
  match: ActiveMatchState,
  memberId: string,
  role: PlayerRole,
): NetMatchSnapshot {
  if (!base.boxHuntState || role === 'SEEKER') {
    return base;
  }
  const actor = match.actors.get(memberId);
  const viewerPos = actor ? { x: actor.x, y: actor.y } : match.map.playerSpawn;

  const maskedBoxes = base.boxHuntState.boxes.map((b) => {
    if (base.boxHuntState?.phase === 'HIDING_BOXES') {
      return { ...b, x: -9999, y: -9999 };
    }
    if (b.found) return { ...b };
    const d = dist(viewerPos, b);
    if (d <= 165 && (d <= 48 || hasLineOfSight(viewerPos, b, match.visionBlockers))) {
      return { ...b };
    }
    return { ...b, x: -9999, y: -9999 };
  });

  return {
    ...base,
    boxHuntState: {
      ...base.boxHuntState,
      boxes: maskedBoxes,
    },
  };
}

function broadcastMatchSnapshot(
  room: GameRoom,
  match: ActiveMatchState,
  msgType: 'match:started' | 'match:state',
) {
  const base = buildMatchSnapshotBase(room, match);
  for (const member of room.members.values()) {
    const snap = sanitizeSnapshotForMember(base, match, member.clientId, member.role);
    sendToClient(member.clientId, {
      type: msgType,
      snapshot: snap,
    });
  }
}

function startRoomMatch(room: GameRoom) {
  if (room.match) return;
  const map = getResolvedMap(room.settings.mapId, 1);
  const seekerSetting: SeekerCountOption =
    room.settings.seekerCount <= 0 ? 0 : Math.max(1, Math.floor(room.settings.seekerCount));
  const isMonsoon = room.settings.difficulty === 'MONSOON';
  const maxChances = isMonsoon ? 1 : 2;
  const speedMult = isMonsoon ? 1.12 : 1.0;
  const rangeMult = isMonsoon ? 1.08 : 1.0;

  const actors = new Map<string, SimActor>();
  const humanMembers = Array.from(room.members.values());
  const humanSeekers = humanMembers.filter((m) => m.role === 'SEEKER');
  const humanHiders = humanMembers.filter((m) => m.role === 'HIDER');

  // Spawn Human Seekers (unlimited cycling across map seeker patrol anchors)
  humanSeekers.forEach((m, idx) => {
    const cfg = map.seekers[idx % map.seekers.length];
    const startWp = Math.floor(idx / map.seekers.length) % cfg.waypoints.length;
    const nextWp = (startWp + 1) % cfg.waypoints.length;
    const start = cfg.waypoints[startWp];
    const next = cfg.waypoints[nextWp] ?? start;
    const angle = Math.atan2(next.y - start.y, next.x - start.x);
    actors.set(m.clientId, {
      id: m.clientId,
      name: m.name,
      role: 'SEEKER',
      avatar: m.avatar,
      isBot: false,
      x: start.x,
      y: start.y,
      angle,
      sneaking: false,
      hiddenSpotId: null,
      caught: false,
      frozen: false,
      freezeCount: 0,
      maxFreezes: 3,
      chancesLeft: 1,
      maxChances: 1,
      invulnTimer: 0,
      speedBoostLeft: 0,
      pebbles: 0,
      suspicion: 0,
      alerted: false,
      tagsCount: 0,
      rescuesCount: 0,
      freezesCount: 0,
      usedSpotIds: [],
      visitedZoneIds: [],
      bellsRung: 0,
      pebblesThrown: 0,
      elaneersUsed: 0,
      roostersDisturbed: 0,
      spotsInspected: 0,
      inspectedSpotIds: new Set<string>(),
      flagsReclaimed: 0,
      inputMoveX: 0,
      inputMoveY: 0,
      inputAngle: angle,
      inputSneaking: false,
      mudTimer: 0,
      puddleCooldown: 0,
      exitGraceLeft: 0,
      blindTimer: 0,
      botWaypointIndex: nextWp,
      botPauseTimer: 0,
      botInvestigateTarget: null,
      botSearchTimer: 0,
      botHideTimer: 0,
      botTargetCollectibleId: null,
      waypoints: cfg.waypoints,
      visionRange: cfg.visionRange * rangeMult,
      visionAngle: cfg.visionAngle,
      baseSpeed: 212 * speedMult,
    });
  });

  // Fill remaining AI Seekers (0 = Unlimited human seekers, fallback 2 bots if no human seeker)
  const neededSeekers =
    seekerSetting === 0
      ? humanSeekers.length === 0
        ? Math.min(map.seekers.length, 2)
        : 0
      : room.settings.fillWithBots || humanSeekers.length === 0
        ? Math.max(0, seekerSetting - humanSeekers.length)
        : 0;

  for (let i = 0; i < neededSeekers; i++) {
    const slotIdx = humanSeekers.length + i;
    const cfg = map.seekers[slotIdx % map.seekers.length];
    const startWp = Math.floor(slotIdx / map.seekers.length) % cfg.waypoints.length;
    const nextWp = (startWp + 1) % cfg.waypoints.length;
    const start = cfg.waypoints[startWp];
    const next = cfg.waypoints[nextWp] ?? start;
    const angle = Math.atan2(next.y - start.y, next.x - start.x);
    const botId = `bot-seeker-${i + 1}`;
    actors.set(botId, {
      id: botId,
      name: slotIdx < map.seekers.length ? cfg.name : `${cfg.name} #${slotIdx + 1}`,
      role: 'SEEKER',
      avatar: botAvatarFromSeed(i + 2, 'SEEKER'),
      isBot: true,
      x: start.x,
      y: start.y,
      angle,
      sneaking: false,
      hiddenSpotId: null,
      caught: false,
      frozen: false,
      freezeCount: 0,
      maxFreezes: 3,
      chancesLeft: 1,
      maxChances: 1,
      invulnTimer: 0,
      speedBoostLeft: 0,
      pebbles: 0,
      suspicion: 0,
      alerted: false,
      tagsCount: 0,
      rescuesCount: 0,
      freezesCount: 0,
      usedSpotIds: [],
      visitedZoneIds: [],
      bellsRung: 0,
      pebblesThrown: 0,
      elaneersUsed: 0,
      roostersDisturbed: 0,
      spotsInspected: 0,
      inspectedSpotIds: new Set<string>(),
      flagsReclaimed: 0,
      inputMoveX: 0,
      inputMoveY: 0,
      inputAngle: angle,
      inputSneaking: false,
      mudTimer: 0,
      puddleCooldown: 0,
      exitGraceLeft: 0,
      blindTimer: 0,
      botWaypointIndex: nextWp,
      botPauseTimer: 0,
      botInvestigateTarget: null,
      botSearchTimer: 0,
      botHideTimer: 0,
      botTargetCollectibleId: null,
      waypoints: cfg.waypoints,
      visionRange: cfg.visionRange * rangeMult,
      visionAngle: cfg.visionAngle,
      baseSpeed: cfg.speed * speedMult,
    });
  }

  // Spawn Human Hiders around spawn with slight jitter
  humanHiders.forEach((m, idx) => {
    const offsetAngle = (idx * Math.PI * 2) / Math.max(1, humanHiders.length);
    const rawPos = {
      x: map.playerSpawn.x + Math.cos(offsetAngle) * (idx === 0 ? 0 : 26),
      y: map.playerSpawn.y + Math.sin(offsetAngle) * (idx === 0 ? 0 : 26),
    };
    const pos = resolveCircleWorldCollision(
      rawPos,
      14,
      map.obstacles,
      map.bridges,
      map.width,
      map.height,
    );
    actors.set(m.clientId, {
      id: m.clientId,
      name: m.name,
      role: 'HIDER',
      avatar: m.avatar,
      isBot: false,
      x: pos.x,
      y: pos.y,
      angle: -Math.PI / 2,
      sneaking: false,
      hiddenSpotId: null,
      caught: false,
      frozen: false,
      freezeCount: 0,
      maxFreezes: 3,
      chancesLeft: maxChances,
      maxChances,
      invulnTimer: 0,
      speedBoostLeft: 0,
      pebbles: map.startingPebbles,
      suspicion: 0,
      alerted: false,
      tagsCount: 0,
      rescuesCount: 0,
      freezesCount: 0,
      usedSpotIds: [],
      visitedZoneIds: [],
      bellsRung: 0,
      pebblesThrown: 0,
      elaneersUsed: 0,
      roostersDisturbed: 0,
      spotsInspected: 0,
      inspectedSpotIds: new Set<string>(),
      flagsReclaimed: 0,
      inputMoveX: 0,
      inputMoveY: 0,
      inputAngle: -Math.PI / 2,
      inputSneaking: false,
      mudTimer: 0,
      puddleCooldown: 0,
      exitGraceLeft: 0,
      blindTimer: 0,
      botWaypointIndex: 0,
      botPauseTimer: 0,
      botInvestigateTarget: null,
      botSearchTimer: 0,
      botHideTimer: 0,
      botTargetCollectibleId: null,
      waypoints: [],
      visionRange: 0,
      visionAngle: 0,
      baseSpeed: 204,
    });
  });

  // Fill Bot Hiders if fillWithBots enabled or 0 human hiders (unlimited total room size)
  const desiredMinHiders = 4;
  const botsToAdd =
    room.settings.fillWithBots || humanHiders.length === 0
      ? Math.max(0, desiredMinHiders - humanHiders.length)
      : 0;

  for (let i = 0; i < botsToAdd; i++) {
    const botId = `bot-hider-${i + 1}`;
    const offsetAngle = ((humanHiders.length + i) * Math.PI * 2) / Math.max(1, botsToAdd + 1);
    const rawPos = {
      x: map.playerSpawn.x + Math.cos(offsetAngle) * 30,
      y: map.playerSpawn.y + Math.sin(offsetAngle) * 30,
    };
    const pos = resolveCircleWorldCollision(
      rawPos,
      14,
      map.obstacles,
      map.bridges,
      map.width,
      map.height,
    );
    actors.set(botId, {
      id: botId,
      name: BOT_HIDER_NAMES[i % BOT_HIDER_NAMES.length],
      role: 'HIDER',
      avatar: botAvatarFromSeed(i + 1, 'HIDER'),
      isBot: true,
      x: pos.x,
      y: pos.y,
      angle: -Math.PI / 2,
      sneaking: false,
      hiddenSpotId: null,
      caught: false,
      frozen: false,
      freezeCount: 0,
      maxFreezes: 3,
      chancesLeft: maxChances,
      maxChances,
      invulnTimer: 0,
      speedBoostLeft: 0,
      pebbles: 2,
      suspicion: 0,
      alerted: false,
      tagsCount: 0,
      rescuesCount: 0,
      freezesCount: 0,
      usedSpotIds: [],
      visitedZoneIds: [],
      bellsRung: 0,
      pebblesThrown: 0,
      elaneersUsed: 0,
      roostersDisturbed: 0,
      spotsInspected: 0,
      inspectedSpotIds: new Set<string>(),
      flagsReclaimed: 0,
      inputMoveX: 0,
      inputMoveY: 0,
      inputAngle: -Math.PI / 2,
      inputSneaking: false,
      mudTimer: 0,
      puddleCooldown: 0,
      exitGraceLeft: 0,
      blindTimer: 0,
      botWaypointIndex: 0,
      botPauseTimer: 0,
      botInvestigateTarget: null,
      botSearchTimer: 0,
      botHideTimer: 0,
      botTargetCollectibleId: null,
      waypoints: [],
      visionRange: 0,
      visionAngle: 0,
      baseSpeed: 175,
    });
  }

  const gameMode: GameModeType = map.gameMode ?? 'CLASSIC_LAMPS';
  const hasHumanSeekers = humanSeekers.length > 0;
  const boxCfg = map.boxHuntConfig ?? { totalBoxes: 4, hideSeconds: 120, findSeconds: 180 };
  const initialHideSec = hasHumanSeekers ? boxCfg.hideSeconds : 4;

  const match: ActiveMatchState = {
    map,
    gameMode,
    visionBlockers: map.obstacles.filter((o) => o.blocksVision),
    settings: { ...room.settings, seekerCount: seekerSetting },
    headStartLeft: gameMode === 'BOX_HUNT' ? 0 : map.headStartSeconds,
    elapsedTime: 0,
    matchTimeLeft:
      gameMode === 'BOX_HUNT' ? initialHideSec : (map.matchDurationSeconds ?? MATCH_DURATION_SECONDS),
    actors,
    collectedIds: new Set<string>(),
    bellCooldowns: new Map<string, number>(),
    roosterCooldowns: new Map<string, number>(),
    lamps: map.hazards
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
    pendingNoises: [],
    alertsTriggered: 0,
    flagState: map.flagObjective
      ? {
          status: 'AT_PICKUP',
          x: map.flagObjective.pickup.x,
          y: map.flagObjective.pickup.y,
          carrierId: null,
          carrierName: null,
          catchesUsed: 0,
          maxCatches: 2,
        }
      : null,
    boxHuntState:
      gameMode === 'BOX_HUNT'
        ? {
            phase: 'HIDING_BOXES',
            phaseTimeLeft: initialHideSec,
            totalBoxes: boxCfg.totalBoxes,
            boxes: [],
          }
        : null,
    boxHideBotTargets:
      gameMode === 'BOX_HUNT' ? generateBotBoxLocations(map, boxCfg.totalBoxes) : [],
    weatherState: createInitialWeatherState(room.settings.difficulty),
    escapeJettyAnnounced: false,
    alertBanner:
      gameMode === 'BOX_HUNT'
        ? hasHumanSeekers
          ? '2-Min Hide Phase: Seekers must hide 4 treasure boxes anywhere on the map!'
          : 'Seekers are hiding 4 treasure boxes in the backwaters...'
        : gameMode === 'FREEZE_TAG'
          ? 'Freeze Tag (10:00): Seekers freeze Hiders on touch — 3rd freeze eliminates!'
          : null,
    alertBannerTimer: gameMode === 'BOX_HUNT' || gameMode === 'FREEZE_TAG' ? 5.5 : 0,
    tickCounter: 0,
    loopTimer: null,
  };

  room.match = match;
  broadcastMatchSnapshot(room, match, 'match:started');

  const dt = 1 / 30;
  match.loopTimer = setInterval(() => {
    tickRoomMatch(room, match, dt);
  }, 33);
}

function setMatchAlertBanner(match: ActiveMatchState, message: string, duration = 5.5) {
  match.alertBanner = message;
  match.alertBannerTimer = duration;
}

function generateBotBoxLocations(map: MapDefinition, totalBoxes: number): Vec2[] {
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
  const pool = [...anchors].sort(() => Math.random() - 0.5);
  for (const base of pool) {
    if (picked.length >= totalBoxes) break;
    const candidate = {
      x: clamp(base.x + (Math.random() - 0.5) * 90, 60, map.width - 60),
      y: clamp(base.y + (Math.random() - 0.5) * 90, 60, map.height - 60),
    };
    const resolved = resolveCircleWorldCollision(
      candidate,
      18,
      map.obstacles,
      map.bridges,
      map.width,
      map.height,
    );
    if (dist(resolved, map.playerSpawn) >= 165 && picked.every((p) => dist(p, resolved) >= 85)) {
      picked.push(resolved);
    }
  }
  while (picked.length < totalBoxes) {
    picked.push({ ...anchors[picked.length % anchors.length] });
  }
  return picked;
}

function validateMatchBoxPlacement(match: ActiveMatchState, pos: Vec2): string | null {
  if (!match.boxHuntState) return 'No active box hunt';
  if (pos.x < 45 || pos.x > match.map.width - 45 || pos.y < 45 || pos.y > match.map.height - 45) {
    return 'Move inside the compound away from boundary walls.';
  }
  if (dist(pos, match.map.playerSpawn) < 160) {
    return 'Cannot hide a box inside the Ferry Staging Pavilion.';
  }
  for (const b of match.boxHuntState.boxes) {
    if (dist(pos, b) < 55) {
      return 'Place boxes at least 55px apart.';
    }
  }
  const onBridge = match.map.bridges.some(
    (br) => pos.x >= br.x + 8 && pos.x <= br.x + br.w - 8 && pos.y >= br.y + 8 && pos.y <= br.y + br.h - 8,
  );
  for (const o of match.map.obstacles) {
    if (o.kind === 'WATER' && onBridge) continue;
    if (
      pos.x >= o.x - 16 &&
      pos.x <= o.x + o.w + 16 &&
      pos.y >= o.y - 16 &&
      pos.y <= o.y + o.h + 16
    ) {
      return 'Place box on clear ground away from obstacles or water.';
    }
  }
  return null;
}

function placeMatchBox(
  match: ActiveMatchState,
  pos: Vec2,
  actorId: string,
  actorName: string,
): string | null {
  if (!match.boxHuntState || match.boxHuntState.phase !== 'HIDING_BOXES') return 'Not in Hide Phase';
  if (match.boxHuntState.boxes.length >= match.boxHuntState.totalBoxes) return 'All boxes placed';
  const err = validateMatchBoxPlacement(match, pos);
  if (err) return err;

  const idx = match.boxHuntState.boxes.length + 1;
  match.boxHuntState.boxes.push({
    id: `box-${idx}`,
    x: pos.x,
    y: pos.y,
    placedById: actorId,
    placedByName: actorName,
    found: false,
    foundById: null,
    foundByName: null,
  });

  if (match.boxHuntState.boxes.length >= match.boxHuntState.totalBoxes) {
    match.boxHuntState.phaseTimeLeft = Math.min(match.boxHuntState.phaseTimeLeft, 4);
    setMatchAlertBanner(match, 'All 4 boxes hidden! 3-Minute Hunt starting...', 4);
  }
  return null;
}

function transitionMatchToFindPhase(match: ActiveMatchState) {
  if (!match.boxHuntState || match.boxHuntState.phase === 'FINDING_BOXES') return;
  const findSec = match.map.boxHuntConfig?.findSeconds ?? 180;
  match.boxHuntState.phase = 'FINDING_BOXES';
  match.boxHuntState.phaseTimeLeft = findSec;
  match.matchTimeLeft = findSec;
  setMatchAlertBanner(match, '3-Minute Hunt Started! Hiders must find all 4 boxes!', 5.5);
}

function reclaimMatchFlag(match: ActiveMatchState, carrierName: string, seeker: SimActor) {
  if (!match.flagState || !match.map.flagObjective) return;
  const used = (match.flagState.catchesUsed ?? 0) + 1;
  const maxC = match.flagState.maxCatches ?? 2;
  match.flagState.catchesUsed = used;
  match.flagState.maxCatches = maxC;
  match.flagState.status = 'AT_PICKUP';
  match.flagState.x = match.map.flagObjective.pickup.x;
  match.flagState.y = match.map.flagObjective.pickup.y;
  match.flagState.carrierId = null;
  match.flagState.carrierName = null;
  seeker.flagsReclaimed += 1;
  setMatchAlertBanner(
    match,
    `${seeker.name} caught the flag from ${carrierName} (${used}/${maxC} catches used)!`,
    5,
  );
}

function emitNoiseInMatch(
  match: ActiveMatchState,
  x: number,
  y: number,
  radius: number,
  color: string,
  kind: NetNoiseEvent['kind'],
  actorName?: string,
) {
  match.pendingNoises.push({
    id: genId('n'),
    x,
    y,
    radius,
    color,
    actorName,
    kind,
  });

  const isPuddleAlert = kind === 'PUDDLE' && radius > 100;
  let alertedAny = false;
  for (const s of match.actors.values()) {
    if (s.role === 'SEEKER' && s.isBot && s.blindTimer <= 0 && match.headStartLeft <= 0) {
      if (dist({ x, y }, s) <= radius && !s.alerted) {
        alertedAny = true;
        s.suspicion = Math.max(s.suspicion, isPuddleAlert ? 0.78 : 0.6);
        s.botInvestigateTarget = { x, y };
        s.botSearchTimer = isPuddleAlert ? 5.5 : 4.0;
      }
    }
  }

  if (isPuddleAlert && !alertedAny) {
    let nearestBot: SimActor | null = null;
    let bestDist = 920;
    for (const s of match.actors.values()) {
      if (s.role === 'SEEKER' && s.isBot && s.blindTimer <= 0 && match.headStartLeft <= 0) {
        const dS = dist({ x, y }, s);
        if (dS < bestDist) {
          bestDist = dS;
          nearestBot = s;
        }
      }
    }
    if (nearestBot && !nearestBot.alerted) {
      nearestBot.suspicion = Math.max(nearestBot.suspicion, 0.7);
      nearestBot.botInvestigateTarget = { x, y };
      nearestBot.botSearchTimer = 5.5;
    }
  }
}

function endRoomMatch(room: GameRoom, match: ActiveMatchState, winnerSide: 'HIDERS' | 'SEEKERS', reason: string) {
  if (match.loopTimer) {
    clearInterval(match.loopTimer);
    match.loopTimer = null;
  }

  const checkpoints = match.map.collectibles.filter((c) => c.kind === 'LAMP_CHECKPOINT');
  const checkpointsLit = checkpoints.filter((c) => match.collectedIds.has(c.id)).length;
  const bonusCollected = match.map.collectibles.some(
    (c) => c.kind === 'BONUS_TREASURE' && match.collectedIds.has(c.id),
  );
  const hiders = Array.from(match.actors.values()).filter((a) => a.role === 'HIDER');
  const hidersCaught = hiders.filter((a) => a.caught).length;
  const frozenHidersCount = hiders.filter((a) => a.frozen && !a.caught).length;

  const boxesFound = match.boxHuntState
    ? match.boxHuntState.boxes.filter((b) => b.found).length
    : 0;
  const boxesTotal = match.boxHuntState?.totalBoxes ?? 0;

  const payload: NetMatchEndPayload = {
    winnerSide,
    reason,
    elapsedTime: match.elapsedTime,
    checkpointsLit,
    checkpointsTotal: checkpoints.length,
    hidersCaught: match.gameMode === 'FREEZE_TAG' ? frozenHidersCount + hidersCaught : hidersCaught,
    hidersTotal: hiders.length,
    alertsTriggered: match.alertsTriggered,
    bonusCollected,
    flagHoisted: match.flagState?.status === 'HOISTED',
    boxesFound,
    boxesTotal,
    frozenHidersCount,
  };

  matchAiPathCaches.delete(match);
  room.match = null;
  broadcastRoom(room, { type: 'match:ended', payload });
  broadcastLobbyState(room);
}

function tagHiderInMatch(match: ActiveMatchState, hider: SimActor, seeker: SimActor) {
  if (match.gameMode === 'FREEZE_TAG') {
    if (hider.caught || hider.frozen || hider.invulnTimer > 0) return;
    hider.freezeCount += 1;
    hider.hiddenSpotId = null;
    hider.alerted = false;
    hider.suspicion = 0;
    hider.inputMoveX = 0;
    hider.inputMoveY = 0;
    seeker.tagsCount += 1;
    seeker.freezesCount += 1;

    if (hider.freezeCount >= (hider.maxFreezes || 3)) {
      hider.caught = true;
      hider.frozen = false;
      emitNoiseInMatch(match, hider.x, hider.y, 200, 'rgba(239, 68, 68, 0.95)', 'TAG');
      setMatchAlertBanner(
        match,
        `${hider.name} was frozen 3 times by ${seeker.name} and ELIMINATED!`,
        4.5,
      );
      return;
    }

    hider.frozen = true;
    emitNoiseInMatch(match, hider.x, hider.y, 180, 'rgba(56, 189, 248, 0.9)', 'FREEZE');
    setMatchAlertBanner(
      match,
      `${hider.name} frozen (${hider.freezeCount}/3) by ${seeker.name}! Touch them to free!`,
      4.5,
    );
    return;
  }

  // In Trivandrum FLAG_HOIST: Seekers can catch the flag from a carrying Hider up to 2 times per match
  if (
    match.gameMode === 'FLAG_HOIST' &&
    match.flagState?.status === 'CARRIED' &&
    match.flagState.carrierId === hider.id
  ) {
    const used = match.flagState.catchesUsed ?? 0;
    const maxC = match.flagState.maxCatches ?? 2;
    if (used >= maxC) {
      hider.invulnTimer = 0.85;
      setMatchAlertBanner(
        match,
        `${maxC}/${maxC} flag catches already used — Seekers can no longer catch the flag!`,
        3.5,
      );
      return;
    }
    reclaimMatchFlag(match, hider.name, seeker);
    seeker.tagsCount += 1;
    emitNoiseInMatch(match, hider.x, hider.y, 180, 'rgba(251, 191, 36, 0.9)', 'TAG');
    hider.invulnTimer = 1.8;
    hider.hiddenSpotId = null;
    const pushAngle = Math.atan2(hider.y - seeker.y, hider.x - seeker.x);
    const dash = resolveCircleWorldCollision(
      { x: hider.x + Math.cos(pushAngle) * 58, y: hider.y + Math.sin(pushAngle) * 58 },
      14,
      match.map.obstacles,
      match.map.bridges,
      match.map.width,
      match.map.height,
    );
    hider.x = dash.x;
    hider.y = dash.y;
    return;
  }

  hider.chancesLeft -= 1;
  seeker.tagsCount += 1;
  emitNoiseInMatch(match, hider.x, hider.y, 180, 'rgba(248, 113, 113, 0.9)', 'TAG');

  if (match.flagState?.status === 'CARRIED' && match.flagState.carrierId === hider.id) {
    match.flagState.status = 'DROPPED';
    match.flagState.x = hider.x;
    match.flagState.y = hider.y;
    match.flagState.carrierId = null;
    match.flagState.carrierName = null;
  }

  if (hider.chancesLeft <= 0) {
    hider.caught = true;
    hider.hiddenSpotId = null;
    hider.alerted = false;
    return;
  }

  hider.invulnTimer = 1.6;
  hider.hiddenSpotId = null;
  const pushAngle = Math.atan2(hider.y - seeker.y, hider.x - seeker.x);
  const dash = resolveCircleWorldCollision(
    { x: hider.x + Math.cos(pushAngle) * 58, y: hider.y + Math.sin(pushAngle) * 58 },
    14,
    match.map.obstacles,
    match.map.bridges,
    match.map.width,
    match.map.height,
  );
  hider.x = dash.x;
  hider.y = dash.y;
}

function tickRoomMatch(room: GameRoom, match: ActiveMatchState, dt: number) {
  const map = match.map;

  if (match.alertBannerTimer > 0) {
    match.alertBannerTimer = Math.max(0, match.alertBannerTimer - dt);
    if (match.alertBannerTimer <= 0) match.alertBanner = null;
  }

  const weatherUpdate = advanceWeatherState(
    match.weatherState,
    match.settings.difficulty,
    dt,
    map.id === 'temple-agraharam',
  );
  match.weatherState = weatherUpdate.state;
  if (weatherUpdate.changed && weatherUpdate.banner) {
    setMatchAlertBanner(match, weatherUpdate.banner, 5.5);
  }
  if (weatherUpdate.lightningStruck) {
    match.pendingNoises.push({
      id: genId('n'),
      x: map.width * 0.5,
      y: map.height * 0.5,
      radius: 0,
      color: 'rgba(186, 230, 253, 0.9)',
      kind: 'THUNDER',
    });
    setMatchAlertBanner(match, 'Lightning illuminates Trivandrum! Shadows briefly exposed!', 3.2);
  }
  const lightningReveal = (match.weatherState.lightningRevealLeft ?? 0) > 0;

  if (match.gameMode === 'BOX_HUNT' && match.boxHuntState) {
    if (match.boxHuntState.phase === 'HIDING_BOXES') {
      match.boxHuntState.phaseTimeLeft = Math.max(0, match.boxHuntState.phaseTimeLeft - dt);
      match.matchTimeLeft = match.boxHuntState.phaseTimeLeft;
      const hasHumanSeekers = Array.from(match.actors.values()).some(
        (a) => a.role === 'SEEKER' && !a.isBot,
      );
      if (!hasHumanSeekers) {
        const desired = Math.min(
          match.boxHuntState.totalBoxes,
          Math.floor((4 - match.boxHuntState.phaseTimeLeft) * 1.1) + 1,
        );
        while (match.boxHuntState.boxes.length < desired) {
          const t = match.boxHideBotTargets[match.boxHuntState.boxes.length];
          if (!t) break;
          placeMatchBox(match, t, 'bot-seeker-1', 'Kadavu Seeker');
        }
      }
      if (match.boxHuntState.phaseTimeLeft <= 0) {
        if (!hasHumanSeekers) {
          while (match.boxHuntState.boxes.length < match.boxHuntState.totalBoxes) {
            const t = match.boxHideBotTargets[match.boxHuntState.boxes.length] ?? { x: 1245, y: 745 };
            placeMatchBox(match, t, 'bot-seeker-1', 'Kadavu Seeker');
          }
          transitionMatchToFindPhase(match);
        } else if (match.boxHuntState.boxes.length >= match.boxHuntState.totalBoxes) {
          transitionMatchToFindPhase(match);
        } else {
          endRoomMatch(
            room,
            match,
            'HIDERS',
            '2-minute Hide Phase ended before Seekers hid all 4 boxes!',
          );
          return;
        }
      }
    } else {
      match.elapsedTime += dt;
      match.boxHuntState.phaseTimeLeft = Math.max(0, match.boxHuntState.phaseTimeLeft - dt);
      match.matchTimeLeft = match.boxHuntState.phaseTimeLeft;
      if (match.boxHuntState.phaseTimeLeft <= 0) {
        endRoomMatch(
          room,
          match,
          'SEEKERS',
          '3 minutes expired! Seekers protected the hidden boxes.',
        );
        return;
      }
    }
  } else if (match.headStartLeft > 0) {
    match.headStartLeft = Math.max(0, match.headStartLeft - dt);
  } else {
    match.elapsedTime += dt;
    match.matchTimeLeft = Math.max(0, match.matchTimeLeft - dt);
    if (
      match.gameMode === 'HIDE_SURVIVAL' &&
      !match.escapeJettyAnnounced &&
      match.elapsedTime >= getEscapeJettyUnlockSeconds(map)
    ) {
      match.escapeJettyAnnounced = true;
      setMatchAlertBanner(match, 'Ashtamudi Escape Jetty is NOW OPEN in the North-East!', 5.5);
    }
  }

  for (const [id, cd] of match.bellCooldowns.entries()) {
    if (cd - dt <= 0) match.bellCooldowns.delete(id);
    else match.bellCooldowns.set(id, cd - dt);
  }
  for (const [id, cd] of match.roosterCooldowns.entries()) {
    if (cd - dt <= 0) match.roosterCooldowns.delete(id);
    else match.roosterCooldowns.set(id, cd - dt);
  }
  for (const l of match.lamps) {
    if (l.flashCooldown > 0) l.flashCooldown = Math.max(0, l.flashCooldown - dt);
    if (l.flashAnim > 0) l.flashAnim = Math.max(0, l.flashAnim - dt * 1.45);
  }

  const allCheckpoints = map.collectibles.filter((c) => c.kind === 'LAMP_CHECKPOINT');
  const checkpointsLit = allCheckpoints.filter((c) => match.collectedIds.has(c.id)).length;
  const lampsDone = checkpointsLit >= allCheckpoints.length;
  const flagOk = !map.flagObjective || match.flagState?.status === 'HOISTED';
  const baseActive = lampsDone && flagOk;
  const isHidingBoxes =
    match.gameMode === 'BOX_HUNT' && match.boxHuntState?.phase === 'HIDING_BOXES';

  const seekers = Array.from(match.actors.values()).filter((a) => a.role === 'SEEKER');
  const hiders = Array.from(match.actors.values()).filter((a) => a.role === 'HIDER');

  // Update Hiders (Human & Bot)
  for (let hIdx = 0; hIdx < hiders.length; hIdx++) {
    const h = hiders[hIdx];
    if (h.caught) continue;
    if (h.invulnTimer > 0) h.invulnTimer = Math.max(0, h.invulnTimer - dt);
    if (h.exitGraceLeft > 0) h.exitGraceLeft = Math.max(0, h.exitGraceLeft - dt);
    if (h.speedBoostLeft > 0) h.speedBoostLeft = Math.max(0, h.speedBoostLeft - dt);
    if (h.puddleCooldown > 0) h.puddleCooldown = Math.max(0, h.puddleCooldown - dt);
    if (h.frozen) {
      h.inputMoveX = 0;
      h.inputMoveY = 0;
      h.sneaking = false;
      h.alerted = false;
      h.suspicion = 0;
      continue;
    }

    if (h.isBot) {
      if (isHidingBoxes) {
        h.inputMoveX = 0;
        h.inputMoveY = 0;
      } else {
        updateBotHiderAI(match, h, seekers, hiders, lampsDone, baseActive, hIdx, dt);
      }
    }

    const sneaking = h.inputSneaking;
    h.sneaking = sneaking;

    if (!h.hiddenSpotId) {
      const mag = Math.hypot(h.inputMoveX, h.inputMoveY);
      if (mag > 0.05) {
        const nx = h.inputMoveX / Math.max(1, mag);
        const ny = h.inputMoveY / Math.max(1, mag);
        const onMud = map.hazards.some(
          (hz) => hz.kind === 'MUD_PUDDLE' && dist(h, hz) <= hz.radius,
        );
        let sp = sneaking ? 116 : h.baseSpeed;
        if (h.speedBoostLeft > 0 && !sneaking) sp *= 1.3;
        if (onMud) sp *= 0.72;
        if (h.speedBoostLeft <= 0 && isPositionInOpenArea(h, map, h.hiddenSpotId)) {
          sp *= match.weatherState.openAreaSpeedMult;
        }

        const nextPos = resolveCircleWorldCollision(
          { x: h.x + nx * sp * dt, y: h.y + ny * sp * dt },
          14,
          map.obstacles,
          map.bridges,
          map.width,
          map.height,
        );
        h.x = nextPos.x;
        h.y = nextPos.y;
        h.angle = lerpAngle(h.angle, Math.atan2(ny, nx), dt * 14);

        const silentShadow = h.exitGraceLeft > 0;
        if (onMud && h.puddleCooldown <= 0) {
          const quiet = sneaking || silentShadow;
          h.puddleCooldown = quiet ? 0.45 : 0.34;
          if (!quiet) {
            const alertRadius = match.weatherState.current === 'MONSOON_RAIN' ? 560 : 480;
            emitNoiseInMatch(match, h.x, h.y, alertRadius, '#38bdf8', 'PUDDLE', h.name);
          } else {
            match.pendingNoises.push({
              id: genId('n'),
              x: h.x,
              y: h.y,
              radius: 40,
              color: 'rgba(125, 211, 252, 0.55)',
              kind: 'PUDDLE',
            });
          }
        }
        const onFrond = map.hazards.some(
          (hz) => hz.kind === 'DRY_FRONDS' && dist(h, hz) <= hz.radius,
        );
        if (onFrond && !sneaking && !silentShadow && Math.random() < dt * 3.5) {
          emitNoiseInMatch(match, h.x, h.y, 220, 'rgba(217, 119, 6, 0.75)', 'FROND');
        }

        if (!sneaking && !silentShadow) {
          for (const hz of map.hazards) {
            if (
              hz.kind === 'ROOSTER_SPOT' &&
              !match.roosterCooldowns.has(hz.id) &&
              dist(h, hz) <= hz.radius
            ) {
              match.roosterCooldowns.set(hz.id, 6.0);
              h.roostersDisturbed += 1;
              emitNoiseInMatch(match, hz.x, hz.y, 275, 'rgba(251, 146, 60, 0.9)', 'ROOSTER');
            }
          }
        }
      }

      // Clamp Hiders inside Ferry Staging Pavilion during Hide Phase
      if (isHidingBoxes) {
        const dSpawn = dist(h, map.playerSpawn);
        if (dSpawn > 120) {
          const a = Math.atan2(h.y - map.playerSpawn.y, h.x - map.playerSpawn.x);
          h.x = map.playerSpawn.x + Math.cos(a) * 120;
          h.y = map.playerSpawn.y + Math.sin(a) * 120;
        }
      }

      // Track map-specific zone visits for Hiders
      for (const ch of map.challenges) {
        if (ch.role === 'HIDER' && ch.targetZones) {
          for (const z of ch.targetZones) {
            if (!h.visitedZoneIds.includes(z.id) && dist(h, z) <= z.radius) {
              h.visitedZoneIds.push(z.id);
            }
          }
        }
      }

      // Collectibles
      for (const c of map.collectibles) {
        if (match.collectedIds.has(c.id)) continue;
        if (dist(h, c) <= 34) {
          match.collectedIds.add(c.id);
          if (c.kind === 'PEBBLE_PILE') {
            h.pebbles += 2;
          } else if (c.kind === 'ELANEER_BOOST') {
            h.speedBoostLeft = 6.0;
            h.elaneersUsed += 1;
          } else if (c.kind === 'LAMP_CHECKPOINT') {
            emitNoiseInMatch(match, c.x, c.y, 170, 'rgba(251, 191, 36, 0.65)', 'LIGHT');
          }
        }
      }

      // Box Hunt Discovery (FINDING_BOXES)
      if (match.gameMode === 'BOX_HUNT' && match.boxHuntState?.phase === 'FINDING_BOXES') {
        for (const box of match.boxHuntState.boxes) {
          if (!box.found && dist(h, box) <= 30) {
            box.found = true;
            box.foundById = h.id;
            box.foundByName = h.name;
            emitNoiseInMatch(match, box.x, box.y, 200, 'rgba(52, 211, 153, 0.85)', 'FLAG');
          }
        }
        const foundCount = match.boxHuntState.boxes.filter((b) => b.found).length;
        if (foundCount >= match.boxHuntState.totalBoxes) {
          endRoomMatch(
            room,
            match,
            'HIDERS',
            `${h.name} found the final hidden treasure box within 3 minutes!`,
          );
          return;
        }
      }

      // Flag Hoisting Pickup / Carry / Hoist
      if (match.flagState && map.flagObjective) {
        if (
          (match.flagState.status === 'AT_PICKUP' || match.flagState.status === 'DROPPED') &&
          dist(h, match.flagState) <= 36
        ) {
          match.flagState.status = 'CARRIED';
          match.flagState.carrierId = h.id;
          match.flagState.carrierName = h.name;
          match.flagState.x = h.x;
          match.flagState.y = h.y;
          emitNoiseInMatch(match, h.x, h.y, 220, 'rgba(244, 63, 94, 0.85)', 'FLAG');
          setMatchAlertBanner(
            match,
            `FLAG TAKEN by ${h.name}! Seekers can intercept & reclaim it!`,
            6,
          );
          for (const s of seekers) {
            if (s.isBot) {
              s.suspicion = Math.max(s.suspicion, 0.72);
              s.botInvestigateTarget = { x: h.x, y: h.y };
              s.botSearchTimer = 5.5;
            }
          }
        } else if (match.flagState.status === 'CARRIED' && match.flagState.carrierId === h.id) {
          match.flagState.x = h.x;
          match.flagState.y = h.y;
          const pole = map.flagObjective.hoistPole;
          if (dist(h, pole) <= 46) {
            match.flagState.status = 'HOISTED';
            match.flagState.x = pole.x;
            match.flagState.y = pole.y;
            match.flagState.carrierId = null;
            match.flagState.carrierName = null;
            emitNoiseInMatch(match, pole.x, pole.y, 260, 'rgba(251, 191, 36, 0.95)', 'FLAG');
            if (match.gameMode === 'FLAG_HOIST') {
              endRoomMatch(
                room,
                match,
                'HIDERS',
                `${h.name} hoisted the Trivandrum Flag at Napier Mast! Hiders Win!`,
              );
              return;
            }
          }
        }
      }

      // Check Safe Base Win (Classic Lamps & HIDE_SURVIVAL unlocked Jetty)
      if (match.gameMode === 'CLASSIC_LAMPS') {
        const g = map.safeBase;
        if (
          baseActive &&
          h.x >= g.x - 10 &&
          h.x <= g.x + g.w + 10 &&
          h.y >= g.y - 10 &&
          h.y <= g.y + g.h + 18
        ) {
          endRoomMatch(room, match, 'HIDERS', `${h.name} tagged Home Base ("Thottu!") for the Hiders!`);
          return;
        }
      } else if (match.gameMode === 'HIDE_SURVIVAL') {
        const unlockAt = getEscapeJettyUnlockSeconds(map);
        const g = map.safeBase;
        if (
          match.elapsedTime >= unlockAt &&
          h.x >= g.x - 10 &&
          h.x <= g.x + g.w + 10 &&
          h.y >= g.y - 10 &&
          h.y <= g.y + g.h + 18
        ) {
          endRoomMatch(room, match, 'HIDERS', `${h.name} escaped via the Ashtamudi Jetty! Hiders Win!`);
          return;
        }
      }

      // Freeze Tag: active unfrozen Hider touches a frozen teammate to unfreeze them
      if (match.gameMode === 'FREEZE_TAG') {
        for (const other of hiders) {
          if (other.id !== h.id && other.frozen && !other.caught && dist(h, other) <= 36) {
            other.frozen = false;
            other.invulnTimer = 2.0;
            other.alerted = false;
            other.suspicion = 0;
            h.rescuesCount += 1;
            emitNoiseInMatch(match, other.x, other.y, 185, 'rgba(52, 211, 153, 0.9)', 'UNFREEZE');
            setMatchAlertBanner(match, `${h.name} unfroze ${other.name}!`, 4.0);
          }
        }
      }
    }
  }

  // Update Seekers (Human & Bot)
  for (const s of seekers) {
    if (match.headStartLeft > 0) continue;
    if (s.puddleCooldown > 0) s.puddleCooldown = Math.max(0, s.puddleCooldown - dt);

    if (s.blindTimer > 0) {
      s.blindTimer = Math.max(0, s.blindTimer - dt);
      s.alerted = false;
      s.suspicion = 0;
      s.botInvestigateTarget = null;
      s.angle = normalizeAngle(s.angle + dt * 4.0);
      continue;
    }

    if (s.isBot) {
      if (!isHidingBoxes) {
        updateBotSeekerAI(match, s, hiders, dt);
      }
    } else {
      const mag = Math.hypot(s.inputMoveX, s.inputMoveY);
      if (mag > 0.05) {
        const nx = s.inputMoveX / Math.max(1, mag);
        const ny = s.inputMoveY / Math.max(1, mag);
        const nextPos = resolveCircleWorldCollision(
          { x: s.x + nx * s.baseSpeed * dt, y: s.y + ny * s.baseSpeed * dt },
          14,
          map.obstacles,
          map.bridges,
          map.width,
          map.height,
        );
        s.x = nextPos.x;
        s.y = nextPos.y;
        s.angle = lerpAngle(s.angle, Math.atan2(ny, nx), dt * 14);
        const seekerInMud = map.hazards.some(
          (hz) => hz.kind === 'MUD_PUDDLE' && dist(s, hz) <= hz.radius,
        );
        if (seekerInMud && s.puddleCooldown <= 0) {
          s.puddleCooldown = 0.42;
          match.pendingNoises.push({
            id: genId('n'),
            x: s.x,
            y: s.y,
            radius: 40,
            color: 'rgba(125, 211, 252, 0.55)',
            kind: 'PUDDLE',
          });
        }
      } else {
        s.angle = lerpAngle(s.angle, s.inputAngle, dt * 10);
      }

      // Track map-specific patrol zone visits for Seekers
      for (const ch of map.challenges) {
        if (ch.role === 'SEEKER' && ch.targetZones) {
          for (const z of ch.targetZones) {
            if (!s.visitedZoneIds.includes(z.id) && dist(s, z) <= z.radius) {
              s.visitedZoneIds.push(z.id);
            }
          }
        }
      }

      if (!isHidingBoxes) {
        // Human seeker spots unhidden hiders in weather/lightning/lamp-scaled vision cone and tags on contact
        const weatherRange =
          s.visionRange *
          match.weatherState.seekerVisionMult *
          (lightningReveal ? 1.22 : 1.0);
        for (const h of hiders) {
          if (h.caught || h.frozen || h.hiddenSpotId || h.invulnTimer > 0) continue;
          const nearLamp = match.lamps.find((l) => dist(h, l) <= l.radius);
          const inLightPool = Boolean(nearLamp && nearLamp.lit);
          const effectiveShadowZone = Boolean(nearLamp && !nearLamp.lit) && !lightningReveal;
          let effSeekerRange = inLightPool
            ? weatherRange * 1.24
            : h.sneaking
              ? weatherRange * 0.85
              : weatherRange;
          if (effectiveShadowZone) effSeekerRange *= 0.65;
          const dH = dist(s, h);
          if (dH <= effSeekerRange) {
            const a = Math.atan2(h.y - s.y, h.x - s.x);
            if (Math.abs(normalizeAngle(a - s.angle)) <= s.visionAngle * 0.52 || dH < 36) {
              if (hasLineOfSight(s, h, match.visionBlockers)) {
                if (!h.alerted) {
                  h.alerted = true;
                  match.alertsTriggered += 1;
                }
                h.suspicion = 1;
              }
            }
          }
          if (dH <= 28) {
            tagHiderInMatch(match, h, s);
          }
        }
      }
    }
  }

  // Decay hider suspicion if out of sight
  for (const h of hiders) {
    if (h.caught || h.frozen || h.hiddenSpotId || isHidingBoxes) {
      h.suspicion = 0;
      h.alerted = false;
      continue;
    }
    const nearLamp = match.lamps.find((l) => dist(h, l) <= l.radius);
    const inLightPool = Boolean(nearLamp && nearLamp.lit);
    const effectiveShadowZone = Boolean(nearLamp && !nearLamp.lit) && !lightningReveal;
    const seenByAny = seekers.some((s) => {
      if (match.headStartLeft > 0 || s.blindTimer > 0) return false;
      const weatherRange =
        s.visionRange *
        match.weatherState.seekerVisionMult *
        (lightningReveal ? 1.22 : 1.0);
      let effSeekerRange = inLightPool
        ? weatherRange * 1.24
        : h.sneaking
          ? weatherRange * 0.85
          : weatherRange;
      if (effectiveShadowZone) effSeekerRange *= 0.65;
      const d = dist(s, h);
      if (d > effSeekerRange) return false;
      const a = Math.atan2(h.y - s.y, h.x - s.x);
      if (Math.abs(normalizeAngle(a - s.angle)) > s.visionAngle * 0.54 && d >= 36) return false;
      return hasLineOfSight(s, h, match.visionBlockers);
    });
    if (!seenByAny) {
      const decayMult = effectiveShadowZone ? 1.7 : 1.0;
      h.suspicion = Math.max(0, h.suspicion - dt * 0.5 * decayMult);
      if (h.suspicion <= 0.1) h.alerted = false;
    }
  }

  const hidersAlive =
    match.gameMode === 'FREEZE_TAG'
      ? hiders.filter((h) => !h.caught && !h.frozen).length
      : hiders.filter((h) => !h.caught).length;
  if (hiders.length > 0 && hidersAlive === 0) {
    endRoomMatch(
      room,
      match,
      'SEEKERS',
      match.gameMode === 'FREEZE_TAG'
        ? 'All Hiders were frozen or eliminated within 4 minutes! Seekers win!'
        : 'All Hiders were caught!',
    );
    return;
  }
  if (match.gameMode !== 'BOX_HUNT' && match.matchTimeLeft <= 0) {
    if (match.gameMode === 'FREEZE_TAG') {
      endRoomMatch(
        room,
        match,
        'HIDERS',
        '4 minutes expired! Unfrozen Hiders escaped the Seekers in Venice of the East!',
      );
    } else if (match.gameMode === 'FLAG_HOIST') {
      endRoomMatch(
        room,
        match,
        'SEEKERS',
        '4 minutes expired! Seekers stopped the Trivandrum Flag hoist.',
      );
    } else {
      endRoomMatch(room, match, 'HIDERS', 'Time expired! Surviving Hiders outlasted the Seekers.');
    }
    return;
  }

  match.tickCounter += 1;
  if (match.tickCounter % 1 === 0) {
    broadcastMatchSnapshot(room, match, 'match:state');
  }
}

function updateBotHiderAI(
  match: ActiveMatchState,
  h: SimActor,
  seekers: SimActor[],
  hiders: SimActor[],
  lampsDone: boolean,
  baseActive: boolean,
  hiderIdx: number,
  dt: number,
) {
  const nearestSeeker = seekers.reduce<{ s: SimActor | null; d: number }>(
    (acc, s) => {
      const d = dist(h, s);
      return d < acc.d ? { s, d } : acc;
    },
    { s: null, d: Infinity },
  );

  const frozenMates =
    match.gameMode === 'FREEZE_TAG'
      ? hiders.filter((other) => other.id !== h.id && other.frozen && !other.caught)
      : [];

  // If hidden, stay hidden while seeker is nearby (or exit sooner to rescue frozen teammates)
  if (h.hiddenSpotId) {
    h.botHideTimer -= dt;
    h.inputMoveX = 0;
    h.inputMoveY = 0;
    if (
      (h.botHideTimer <= 0 && nearestSeeker.d > 210) ||
      (frozenMates.length > 0 && nearestSeeker.d > 190)
    ) {
      h.hiddenSpotId = null;
    }
    return;
  }

  // Dive into a nearby hiding spot if seeker gets close and we aren't chased right next to them
  if (match.headStartLeft <= 0 && nearestSeeker.d < 220 && nearestSeeker.d > 75) {
    const spot = match.map.hidingSpots.find((sp) => dist(h, sp) < 110);
    if (spot) {
      if (match.flagState?.status === 'CARRIED' && match.flagState.carrierId === h.id) {
        match.flagState.status = 'DROPPED';
        match.flagState.x = h.x;
        match.flagState.y = h.y;
        match.flagState.carrierId = null;
        match.flagState.carrierName = null;
      }
      h.hiddenSpotId = spot.id;
      h.x = spot.x;
      h.y = spot.y;
      h.botHideTimer = 2.6 + Math.random() * 2.0;
      return;
    }
  }

  const isCarryingFlag =
    match.flagState?.status === 'CARRIED' && match.flagState.carrierId === h.id;
  const shouldSeekFlag =
    Boolean(match.map.flagObjective) &&
    Boolean(match.flagState) &&
    (match.flagState?.status === 'AT_PICKUP' || match.flagState?.status === 'DROPPED') &&
    hiderIdx % 2 === 0;

  let target: Vec2 = {
    x: match.map.safeBase.x + match.map.safeBase.w * 0.5,
    y: match.map.safeBase.y + match.map.safeBase.h * 0.5,
  };

  if (nearestSeeker.s && nearestSeeker.d < 190 && match.headStartLeft <= 0) {
    // Run away from seeker
    const awayA = Math.atan2(h.y - nearestSeeker.s.y, h.x - nearestSeeker.s.x);
    target = { x: h.x + Math.cos(awayA) * 140, y: h.y + Math.sin(awayA) * 140 };
    h.inputSneaking = false;
  } else if (match.gameMode === 'FREEZE_TAG' && frozenMates.length > 0) {
    let nearestFrozen = frozenMates[0];
    let bestFD = dist(h, nearestFrozen);
    for (let i = 1; i < frozenMates.length; i++) {
      const fd = dist(h, frozenMates[i]);
      if (fd < bestFD) {
        bestFD = fd;
        nearestFrozen = frozenMates[i];
      }
    }
    target = { x: nearestFrozen.x, y: nearestFrozen.y };
    h.inputSneaking = false;
  } else if (match.gameMode === 'FREEZE_TAG') {
    const spot =
      match.map.hidingSpots[
        (hiderIdx * 7 + Math.floor(match.elapsedTime / 11)) % match.map.hidingSpots.length
      ];
    if (spot) target = { x: spot.x, y: spot.y };
    h.inputSneaking = nearestSeeker.d < 250;
  } else if (match.gameMode === 'BOX_HUNT' && match.boxHuntState?.phase === 'FINDING_BOXES') {
    const unfound = match.boxHuntState.boxes.filter((b) => !b.found);
    if (unfound.length > 0) {
      const pick = unfound[hiderIdx % unfound.length];
      target = { x: pick.x, y: pick.y };
    }
    h.inputSneaking = false;
  } else if (isCarryingFlag && match.map.flagObjective) {
    target = { ...match.map.flagObjective.hoistPole };
    h.inputSneaking = nearestSeeker.d < 270;
  } else if (shouldSeekFlag && match.flagState) {
    target = { x: match.flagState.x, y: match.flagState.y };
    h.inputSneaking = nearestSeeker.d < 270;
  } else if (match.gameMode === 'HIDE_SURVIVAL') {
    const unlockAt = getEscapeJettyUnlockSeconds(match.map);
    if (match.elapsedTime < unlockAt) {
      const spot =
        match.map.hidingSpots[
          (hiderIdx * 9 + Math.floor(match.elapsedTime / 14)) % match.map.hidingSpots.length
        ];
      if (spot) target = { x: spot.x, y: spot.y };
    }
    h.inputSneaking = nearestSeeker.d < 260;
  } else if (!lampsDone) {
    const unlit = match.map.collectibles.filter(
      (c) => c.kind === 'LAMP_CHECKPOINT' && !match.collectedIds.has(c.id),
    );
    if (unlit.length > 0) {
      if (!h.botTargetCollectibleId || match.collectedIds.has(h.botTargetCollectibleId)) {
        const pick = unlit[Math.floor(Math.random() * unlit.length)];
        h.botTargetCollectibleId = pick.id;
      }
      const chosen = unlit.find((u) => u.id === h.botTargetCollectibleId) ?? unlit[0];
      target = { x: chosen.x, y: chosen.y };
    }
    h.inputSneaking = nearestSeeker.d < 270;
  } else if (!baseActive && match.flagState && match.map.flagObjective) {
    target =
      match.flagState.status === 'CARRIED'
        ? { ...match.map.flagObjective.hoistPole }
        : { x: match.flagState.x, y: match.flagState.y };
    h.inputSneaking = false;
  } else {
    h.inputSneaking = false;
  }

  const steerTarget = getServerSteeredTarget(match, h.id, h, target, dt);
  const dx = steerTarget.x - h.x;
  const dy = steerTarget.y - h.y;
  const d = Math.hypot(dx, dy);
  if (d > 6) {
    h.inputMoveX = dx / d;
    h.inputMoveY = dy / d;
  } else {
    h.inputMoveX = 0;
    h.inputMoveY = 0;
  }
}

function updateBotSeekerAI(
  match: ActiveMatchState,
  s: SimActor,
  hiders: SimActor[],
  dt: number,
) {
  let seesTarget: SimActor | null = null;
  let seesInLightPool = false;
  let seesInShadowZone = false;
  let seesSuspicionMult = 1.0;
  let bestD = Infinity;

  const lightningReveal = (match.weatherState.lightningRevealLeft ?? 0) > 0;
  const weatherSeekerRange =
    s.visionRange * match.weatherState.seekerVisionMult * (lightningReveal ? 1.22 : 1.0);
  for (const h of hiders) {
    if (h.caught || h.frozen || h.hiddenSpotId || h.invulnTimer > 0) continue;
    const hStealth = evaluatePlayerStealth({
      pos: h,
      map: match.map,
      lamps: match.lamps,
      hiddenSpot: null,
      isSneaking: Boolean(h.sneaking),
      exitGraceLeft: h.exitGraceLeft,
      weatherState: match.weatherState,
      maxSuspicion: h.suspicion,
      isAlerted: h.alerted,
      isCaught: h.caught,
      isFrozen: h.frozen,
      isSeekerRole: false,
      headStartLeft: match.headStartLeft,
      seekers: [s],
    });
    const nearLamp = match.lamps.find((l) => dist(h, l) <= l.radius);
    const inLightPool = Boolean(nearLamp && nearLamp.lit);
    const effectiveShadowZone = Boolean(nearLamp && !nearLamp.lit) && !lightningReveal;
    let effRange = inLightPool
      ? weatherSeekerRange * 1.24
      : h.sneaking
        ? weatherSeekerRange * 0.85
        : weatherSeekerRange;
    if (effectiveShadowZone) effRange *= 0.65;
    else effRange *= hStealth.seekerRangeMult;
    const d = dist(s, h);
    if (d <= effRange) {
      const a = Math.atan2(h.y - s.y, h.x - s.x);
      if (Math.abs(normalizeAngle(a - s.angle)) <= s.visionAngle * 0.5 || d < 36) {
        if (hasLineOfSight(s, h, match.visionBlockers) && d < bestD) {
          seesTarget = h;
          seesInLightPool = inLightPool;
          seesInShadowZone = effectiveShadowZone;
          seesSuspicionMult = hStealth.suspicionRateMult;
          bestD = d;
        }
      }
    }
  }

  if (seesTarget) {
    const lightBoost = seesInLightPool ? 1.55 : 1.0;
    const sneakDamp = seesTarget.sneaking ? 0.68 : 1.0;
    const shadowDamp = !lightningReveal
      ? seesInShadowZone
        ? 0.48
        : seesTarget.exitGraceLeft > 0
          ? 0.45
          : seesSuspicionMult
      : 1.0;
    const lightningBoost = lightningReveal ? 1.45 : 1.0;
    const susRate =
      (match.map.difficultyTuning?.suspicionRate ?? 1) *
      WEATHER_PRESETS[match.weatherState.current].suspicionRateMult *
      lightBoost *
      sneakDamp *
      shadowDamp *
      lightningBoost;
    s.suspicion = Math.min(1, s.suspicion + 1.8 * susRate * dt);
    s.botInvestigateTarget = { x: seesTarget.x, y: seesTarget.y };
    seesTarget.suspicion = Math.max(seesTarget.suspicion, s.suspicion);
    if (s.suspicion >= 1 && !s.alerted) {
      s.alerted = true;
      seesTarget.alerted = true;
      match.alertsTriggered += 1;
    }
  } else {
    const anyCoverDecay = hiders.some((h) => Boolean(h.hiddenSpotId)) ? 1.55 : 1;
    s.suspicion = Math.max(0, s.suspicion - dt * 0.45 * anyCoverDecay);
    if (s.alerted && s.suspicion <= 0.15) {
      s.alerted = false;
      s.botSearchTimer = 3.5;
    }
  }

  let moveTarget: Vec2 | null = null;
  let moveSpeed = s.baseSpeed;

  if (s.alerted && s.botInvestigateTarget) {
    moveTarget = s.botInvestigateTarget;
    moveSpeed = s.baseSpeed * 1.24;
  } else if (s.botInvestigateTarget) {
    if (dist(s, s.botInvestigateTarget) > 18) {
      moveTarget = s.botInvestigateTarget;
      moveSpeed = s.baseSpeed * 0.94;
    } else {
      s.botSearchTimer -= dt;
      s.angle = normalizeAngle(s.angle + Math.sin(match.elapsedTime * 3) * dt * 2.5);
      if (s.botSearchTimer <= 0) {
        s.botInvestigateTarget = null;
      }
    }
  } else if (s.waypoints.length > 0) {
    if (s.botPauseTimer > 0) {
      s.botPauseTimer -= dt;
    } else {
      const wp = s.waypoints[s.botWaypointIndex];
      if (dist(s, wp) < 14) {
        s.botWaypointIndex = (s.botWaypointIndex + 1) % s.waypoints.length;
        s.botPauseTimer = 0.85;
      } else {
        moveTarget = wp;
      }
    }
  }

  if (moveTarget) {
    const steerTarget = getServerSteeredTarget(match, s.id, s, moveTarget, dt);
    const dx = steerTarget.x - s.x;
    const dy = steerTarget.y - s.y;
    const d = Math.hypot(dx, dy);
    if (d > 1) {
      const desired = Math.atan2(dy, dx);
      s.angle = lerpAngle(s.angle, desired, dt * 8.5);
      const nextPos = resolveCircleWorldCollision(
        { x: s.x + (dx / d) * moveSpeed * dt, y: s.y + (dy / d) * moveSpeed * dt },
        14,
        match.map.obstacles,
        match.map.bridges,
        match.map.width,
        match.map.height,
      );
      s.x = nextPos.x;
      s.y = nextPos.y;
      const botSeekerInMud = match.map.hazards.some(
        (hz) => hz.kind === 'MUD_PUDDLE' && dist(s, hz) <= hz.radius,
      );
      if (botSeekerInMud && s.puddleCooldown <= 0) {
        s.puddleCooldown = 0.48;
        match.pendingNoises.push({
          id: genId('n'),
          x: s.x,
          y: s.y,
          radius: 40,
          color: 'rgba(125, 211, 252, 0.55)',
          kind: 'PUDDLE',
        });
      }
    }
  }

  if (s.alerted) {
    for (const h of hiders) {
      if (h.caught || h.frozen || h.hiddenSpotId || h.invulnTimer > 0) continue;
      if (dist(s, h) <= 27) {
        tagHiderInMatch(match, h, s);
      }
    }
  }
}

function handleClientInteract(room: GameRoom, clientId: string) {
  const match = room.match;
  if (!match) return;
  const actor = match.actors.get(clientId);
  if (!actor || actor.caught || actor.frozen) return;

  if (actor.role === 'SEEKER') {
    if (match.headStartLeft > 0) return;

    if (match.gameMode === 'BOX_HUNT' && match.boxHuntState?.phase === 'HIDING_BOXES') {
      const err = placeMatchBox(match, { x: actor.x, y: actor.y }, actor.id, actor.name);
      if (err) {
        setMatchAlertBanner(match, err, 2.5);
      }
      return;
    }

    // In Trivandrum FLAG_HOIST, Seeker can directly catch the flag from nearby carrier (up to 2x per match)
    if (
      match.gameMode === 'FLAG_HOIST' &&
      match.flagState?.status === 'CARRIED' &&
      match.flagState.carrierId &&
      (match.flagState.catchesUsed ?? 0) < (match.flagState.maxCatches ?? 2)
    ) {
      const carrier = match.actors.get(match.flagState.carrierId);
      if (carrier && !carrier.caught && dist(actor, carrier) <= 56) {
        tagHiderInMatch(match, carrier, actor);
        return;
      }
    }

    // Seeker interact: check nearby hiding spot to flush out hidden hiders, or lunge tag
    const spot = match.map.hidingSpots.find((sp) => dist(actor, sp) <= sp.radius + 32);
    if (spot) {
      if (!actor.inspectedSpotIds.has(spot.id)) {
        actor.inspectedSpotIds.add(spot.id);
        actor.spotsInspected = actor.inspectedSpotIds.size;
      }
      for (const h of match.actors.values()) {
        if (h.role === 'HIDER' && !h.caught && !h.frozen && h.hiddenSpotId === spot.id) {
          h.hiddenSpotId = null;
          tagHiderInMatch(match, h, actor);
        }
      }
    }
    for (const h of match.actors.values()) {
      if (h.role === 'HIDER' && !h.caught && !h.frozen && !h.hiddenSpotId && h.invulnTimer <= 0) {
        if (dist(actor, h) <= 44) {
          tagHiderInMatch(match, h, actor);
        }
      }
    }
    const snuffedLamp = match.lamps.find((l) => !l.lit && dist(actor, l) <= 56);
    if (snuffedLamp) {
      snuffedLamp.lit = true;
      match.pendingNoises.push({
        id: genId('n'),
        x: snuffedLamp.x,
        y: snuffedLamp.y,
        radius: 40,
        color: 'rgba(251, 191, 36, 0.85)',
        kind: 'VILAKKU',
      });
      setMatchAlertBanner(match, `${actor.name} relit a Vilakku!`, 2.4);
    }
    return;
  }

  // Hider interact: Exit hiding spot, unfreeze teammate, open hidden box, ring bell, toggle Vilakku, or enter hiding spot
  if (actor.hiddenSpotId) {
    const prevSpot = match.map.hidingSpots.find((sp) => sp.id === actor.hiddenSpotId);
    actor.exitGraceLeft = prevSpot ? getHidingCoverProfile(prevSpot.kind).exitGraceSeconds : 0;
    actor.hiddenSpotId = null;
    return;
  }

  if (match.gameMode === 'FREEZE_TAG') {
    for (const other of match.actors.values()) {
      if (
        other.role === 'HIDER' &&
        other.id !== actor.id &&
        other.frozen &&
        !other.caught &&
        dist(actor, other) <= 52
      ) {
        other.frozen = false;
        other.invulnTimer = 2.0;
        other.alerted = false;
        other.suspicion = 0;
        actor.rescuesCount += 1;
        emitNoiseInMatch(match, other.x, other.y, 185, 'rgba(52, 211, 153, 0.9)', 'UNFREEZE');
        setMatchAlertBanner(match, `${actor.name} unfroze ${other.name}!`, 4.0);
        return;
      }
    }
  }

  if (match.gameMode === 'BOX_HUNT' && match.boxHuntState?.phase === 'FINDING_BOXES') {
    const nearBox = match.boxHuntState.boxes.find(
      (b) => !b.found && dist(actor, b) <= 54,
    );
    if (nearBox) {
      nearBox.found = true;
      nearBox.foundById = actor.id;
      nearBox.foundByName = actor.name;
      emitNoiseInMatch(match, nearBox.x, nearBox.y, 200, 'rgba(52, 211, 153, 0.85)', 'FLAG');
      const foundCount = match.boxHuntState.boxes.filter((b) => b.found).length;
      if (foundCount >= match.boxHuntState.totalBoxes) {
        endRoomMatch(
          room,
          match,
          'HIDERS',
          `${actor.name} opened the final hidden treasure box within 3 minutes!`,
        );
      }
      return;
    }
  }

  const bell = match.map.bells.find(
    (b) => (match.bellCooldowns.get(b.id) ?? 0) <= 0 && dist(actor, b) <= 46,
  );
  if (bell) {
    match.bellCooldowns.set(bell.id, 6.5);
    actor.bellsRung += 1;
    emitNoiseInMatch(match, bell.x, bell.y, 440, 'rgba(251, 191, 36, 0.9)', 'BELL');
    return;
  }

  // Context-aware Traditional Kerala Lamp (Vilakku) toggle
  const nearLamp = match.lamps.find((l) => dist(actor, l) <= 56);
  if (nearLamp) {
    if (nearLamp.lit) {
      nearLamp.lit = false;
      match.pendingNoises.push({
        id: genId('n'),
        x: nearLamp.x,
        y: nearLamp.y,
        radius: 40,
        color: 'rgba(129, 140, 248, 0.85)',
        kind: 'VILAKKU',
      });
      setMatchAlertBanner(match, `${actor.name} snuffed a Vilakku — Shadow Zone created!`, 3.2);
    } else {
      nearLamp.lit = true;
      let blindedCount = 0;
      if (nearLamp.flashCooldown <= 0) {
        nearLamp.flashCooldown = 14.0;
        nearLamp.flashAnim = 1.0;
        for (const s of match.actors.values()) {
          if (s.role === 'SEEKER' && match.headStartLeft <= 0 && dist(nearLamp, s) <= 235) {
            s.blindTimer = 4.2;
            s.alerted = false;
            s.suspicion = 0;
            s.botInvestigateTarget = null;
            blindedCount += 1;
          }
        }
      }
      match.pendingNoises.push({
        id: genId('n'),
        x: nearLamp.x,
        y: nearLamp.y,
        radius: blindedCount > 0 ? 235 : 40,
        color: 'rgba(254, 240, 138, 0.95)',
        kind: 'VILAKKU',
      });
      if (blindedCount > 0) {
        setMatchAlertBanner(
          match,
          `Vilakku Flare by ${actor.name}! ${blindedCount} Seeker${blindedCount > 1 ? 's' : ''} BLINDED for 4.2s!`,
          3.8,
        );
      } else {
        setMatchAlertBanner(match, `${actor.name} relit a Vilakku!`, 2.4);
      }
    }
    return;
  }

  const spot = match.map.hidingSpots.find((sp) => dist(actor, sp) <= sp.radius + 26);
  if (spot) {
    if (match.flagState?.status === 'CARRIED' && match.flagState.carrierId === actor.id) {
      match.flagState.status = 'DROPPED';
      match.flagState.x = actor.x;
      match.flagState.y = actor.y;
      match.flagState.carrierId = null;
      match.flagState.carrierName = null;
    }
    const profile = getHidingCoverProfile(spot.kind);
    actor.hiddenSpotId = spot.id;
    actor.exitGraceLeft = 0;
    actor.suspicion = 0;
    actor.alerted = false;
    if (!actor.usedSpotIds.includes(spot.id)) {
      actor.usedSpotIds.push(spot.id);
    }
    actor.x = spot.x;
    actor.y = spot.y;
    for (const s of match.actors.values()) {
      if (s.role !== 'SEEKER') continue;
      s.suspicion *= profile.suspicionResetFactor;
      if (s.alerted && dist(s, spot) > 165) {
        s.alerted = false;
        s.botSearchTimer = 1.8;
      }
    }
  }
}

function handleClientPebble(room: GameRoom, clientId: string, targetX: number, targetY: number) {
  const match = room.match;
  if (!match) return;
  const actor = match.actors.get(clientId);
  if (!actor || actor.caught || actor.frozen || actor.role !== 'HIDER' || actor.hiddenSpotId || actor.pebbles <= 0) {
    return;
  }
  actor.pebbles -= 1;
  actor.pebblesThrown += 1;

  const dx = targetX - actor.x;
  const dy = targetY - actor.y;
  const d = Math.hypot(dx, dy);
  const angle = d > 1 ? Math.atan2(dy, dx) : actor.angle;
  const clampedDist = clamp(d, 70, 260);

  const resolved = resolveCircleWorldCollision(
    { x: actor.x + Math.cos(angle) * clampedDist, y: actor.y + Math.sin(angle) * clampedDist },
    6,
    match.map.obstacles,
    match.map.bridges,
    match.map.width,
    match.map.height,
  );
  emitNoiseInMatch(match, resolved.x, resolved.y, 315, 'rgba(226, 232, 240, 0.85)', 'PEBBLE');
}

async function bootstrap() {
  const app = express();
  app.use(express.json());
  app.use('/api', (_req, res, next) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    if (_req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  app.get('/api/rooms', (_req, res) => {
    const list: RoomSummary[] = [];
    for (const room of rooms.values()) {
      const host = Array.from(room.members.values()).find((m) => m.isHost);
      const seekersAssigned = countSeekersInRoom(room);
      list.push({
        code: room.code,
        hostName: host?.name ?? 'Host',
        mapId: room.settings.mapId,
        pooramLevel: room.settings.pooramLevel,
        playerCount: room.members.size,
        maxPlayers: MAX_ROOM_PLAYERS,
        seekerCount: room.settings.seekerCount,
        seekersAssigned,
        hidersAssigned: room.members.size - seekersAssigned,
        inMatch: room.match !== null,
      });
    }
    res.json({ rooms: list });
  });

  app.get('/api/export-project', async (_req, res) => {
    try {
      const zip = new JSZip();
      const rootDir = __dirname;
      const excludedDirs = new Set(['node_modules', 'dist', '.git', '.vite']);
      const excludedFiles = new Set(['.env', '.env.local', 'kalikkalam-project.zip', 'ormakal-project.zip', 'kuttikalam-project.zip']);

      const walk = (dir: string, relBase: string) => {
        const entries = fs.readdirSync(dir, { withFileTypes: true });
        for (const entry of entries) {
          if (entry.isDirectory()) {
            if (excludedDirs.has(entry.name)) continue;
            walk(path.join(dir, entry.name), relBase ? `${relBase}/${entry.name}` : entry.name);
          } else if (entry.isFile()) {
            if (excludedFiles.has(entry.name)) continue;
            const fullPath = path.join(dir, entry.name);
            const zipPath = relBase ? `${relBase}/${entry.name}` : entry.name;
            zip.file(zipPath, fs.readFileSync(fullPath));
          }
        }
      };

      walk(rootDir, '');
      const buffer = await zip.generateAsync({
        type: 'nodebuffer',
        compression: 'DEFLATE',
        compressionOptions: { level: 6 },
      });

      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', 'attachment; filename="kalikkalam-project.zip"');
      res.setHeader('Content-Length', String(buffer.length));
      res.send(buffer);
    } catch (err) {
      console.error('Project archive export error:', err);
      res.status(500).json({ error: 'Could not generate project archive.' });
    }
  });

  app.get('/api/export-standalone', async (req, res) => {
    try {
      const host = req.get('host');
      const rawProto = req.get('x-forwarded-proto') || req.protocol || 'https';
      const proto = rawProto.split(',')[0].trim();
      const onlineUrl = host ? `${proto}://${host}` : '';
      const html = await buildStandaloneHtml(__dirname, onlineUrl);
      const buffer = Buffer.from(html, 'utf8');

      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="Kalikkalam-Playable.html"');
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('Content-Length', String(buffer.length));
      res.send(buffer);
    } catch (err) {
      console.error('Standalone HTML export error:', err);
      res.status(500).json({ error: 'Could not generate standalone playable file.' });
    }
  });

  app.get('/api/export-itch', async (req, res) => {
    try {
      const host = req.get('host');
      const rawProto = req.get('x-forwarded-proto') || req.protocol || 'https';
      const proto = rawProto.split(',')[0].trim();
      const onlineUrl = host ? `${proto}://${host}` : '';
      const html = await buildStandaloneHtml(__dirname, onlineUrl);

      const zip = new JSZip();
      zip.file('index.html', html);
      zip.file(
        'README.txt',
        [
          'Kalikkalam (കളിക്കളം) — itch.io HTML5 Upload Package',
          '=======================================================',
          '',
          'Upload Instructions for itch.io:',
          '1. Go to https://itch.io/game/new',
          '2. Set "Kind of project" to: HTML',
          '3. Upload this Kalikkalam-itch-html5.zip file and check "This file will be played in the browser".',
          '4. Recommended Viewport Dimensions: 1280 x 720 (Enable "Fullscreen button" & "Mobile friendly").',
          '5. Single-Player (with obstacle-aware A* AI Seekers & Hiders) runs 100% offline inside the HTML5 embed.',
          onlineUrl
            ? `6. Live Multiplayer Domain: ${onlineUrl}`
            : '6. Host server.ts on a WebSocket-capable Node host for live multiplayer rooms.',
        ].join('\n'),
      );

      const buffer = await zip.generateAsync({
        type: 'nodebuffer',
        compression: 'DEFLATE',
        compressionOptions: { level: 6 },
      });

      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', 'attachment; filename="Kalikkalam-itch-html5.zip"');
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('Content-Length', String(buffer.length));
      res.send(buffer);
    } catch (err) {
      console.error('itch.io HTML5 bundle export error:', err);
      res.status(500).json({ error: 'Could not generate itch.io HTML5 zip bundle.' });
    }
  });

  app.get('/api/export-trailer', (_req, res) => {
    const candidates = [
      path.resolve(__dirname, 'public', 'Kalikkalam-Gameplay-Trailer.mp4'),
      path.resolve(__dirname, 'dist', 'Kalikkalam-Gameplay-Trailer.mp4'),
    ];
    const trailerPath = candidates.find((p) => fs.existsSync(p));
    if (!trailerPath) {
      res.status(404).json({ error: 'Trailer video file not found.' });
      return;
    }
    res.download(trailerPath, 'Kalikkalam-Gameplay-Trailer.mp4');
  });

  app.get('/api/comments', (req, res) => {
    const mapId = typeof req.query.mapId === 'string' ? req.query.mapId : '';
    const filtered =
      mapId && mapId !== 'all'
        ? commentsStore.filter((c) => c.mapId === mapId)
        : commentsStore;
    const sorted = [...filtered].sort((a, b) => b.createdAt - a.createdAt);
    res.json({ comments: sorted });
  });

  app.post('/api/comments', (req, res) => {
    const body = req.body ?? {};
    const text = typeof body.text === 'string' ? body.text.trim().slice(0, 280) : '';
    if (!text) {
      res.status(400).json({ error: 'Comment text is required.' });
      return;
    }
    const authorName =
      typeof body.authorName === 'string' && body.authorName.trim()
        ? body.authorName.trim().slice(0, 18)
        : 'Villager';
    const rawMapId = typeof body.mapId === 'string' ? body.mapId : KERALA_MAPS[0].id;
    const validMapId = KERALA_MAPS.some((m) => m.id === rawMapId) ? rawMapId : KERALA_MAPS[0].id;
    const comment: PublicComment = {
      id: genId('cmt'),
      mapId: validMapId,
      authorName,
      avatar: sanitizeAvatarConfig(body.avatar),
      text,
      likes: 0,
      createdAt: Date.now(),
    };
    commentsStore = [comment, ...commentsStore].slice(0, 200);
    saveComments(commentsStore);
    res.status(201).json({ comment });
  });

  app.post('/api/comments/:id/like', (req, res) => {
    const id = req.params.id;
    const found = commentsStore.find((c) => c.id === id);
    if (!found) {
      res.status(404).json({ error: 'Comment not found.' });
      return;
    }
    found.likes += 1;
    saveComments(commentsStore);
    res.json({ comment: found });
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws) => {
    const clientId = genId('p');
    const client: ConnectedClient = {
      id: clientId,
      ws,
      name: 'Player',
      avatar: { ...DEFAULT_AVATAR },
      roomCode: null,
    };
    clients.set(clientId, client);
    sendToClient(clientId, {
      type: 'chat:global:history',
      messages: globalChatHistory,
    });

    ws.on('message', (raw) => {
      let msg: ClientToServerMessage;
      try {
        msg = JSON.parse(raw.toString()) as ClientToServerMessage;
      } catch {
        return;
      }

      if (msg.type === 'chat:global:send') {
        const cleanText = (msg.text || '').trim().slice(0, 180);
        if (!cleanText) return;
        const cleanName = (msg.playerName || client.name || 'Player').trim().slice(0, 18) || 'Player';
        client.name = cleanName;
        if (msg.avatar) {
          client.avatar = sanitizeAvatarConfig(msg.avatar);
        }
        const gMsg: GlobalChatMessage = {
          id: genId('gchat'),
          senderId: clientId,
          senderName: cleanName,
          avatar: client.avatar,
          text: cleanText,
          timestamp: Date.now(),
        };
        globalChatHistory.push(gMsg);
        if (globalChatHistory.length > 40) {
          globalChatHistory.splice(0, globalChatHistory.length - 40);
        }
        const encoded = JSON.stringify({ type: 'chat:global:message', message: gMsg });
        for (const c of clients.values()) {
          if (c.ws.readyState === WebSocket.OPEN) {
            c.ws.send(encoded);
          }
        }
        return;
      }

      if (msg.type === 'room:create') {
        removeClientFromRoom(clientId);
        const code = genRoomCode();
        const rawSeekers = Number(msg.settings.seekerCount);
        const seekerCount: SeekerCountOption = Number.isFinite(rawSeekers)
          ? Math.max(0, Math.floor(rawSeekers))
          : 2;
        const cleanName = (msg.playerName || 'Host').trim().slice(0, 18) || 'Host';
        const avatar = sanitizeAvatarConfig(msg.avatar);
        const pooramLevel: PooramLevelId =
          msg.settings.pooramLevel === 2 || msg.settings.pooramLevel === 3 ? msg.settings.pooramLevel : 1;
        client.name = cleanName;
        client.avatar = avatar;
        client.roomCode = code;

        const room: GameRoom = {
          code,
          members: new Map([
            [
              clientId,
              {
                clientId,
                name: cleanName,
                role: msg.preferredRole,
                avatar,
                isHost: true,
              },
            ],
          ]),
          settings: {
            mapId: KERALA_MAPS.some((m) => m.id === msg.settings.mapId)
              ? msg.settings.mapId
              : KERALA_MAPS[0].id,
            pooramLevel,
            difficulty: msg.settings.difficulty === 'MONSOON' ? 'MONSOON' : 'DUSK',
            seekerCount,
            fillWithBots: Boolean(msg.settings.fillWithBots),
          },
          match: null,
        };
        enforceSeekerCap(room);
        rooms.set(code, room);
        broadcastLobbyState(room);
        return;
      }

      if (msg.type === 'room:join') {
        const targetCode = msg.roomCode.trim().toUpperCase();
        const room = rooms.get(targetCode);
        if (!room) {
          sendToClient(clientId, { type: 'room:error', message: `Room ${targetCode} not found.` });
          return;
        }
        if (MAX_ROOM_PLAYERS !== null && room.members.size >= MAX_ROOM_PLAYERS) {
          sendToClient(clientId, {
            type: 'room:error',
            message: `Room is full (max ${MAX_ROOM_PLAYERS} players).`,
          });
          return;
        }
        if (room.match) {
          sendToClient(clientId, {
            type: 'room:error',
            message: 'Match already in progress in this room.',
          });
          return;
        }

        removeClientFromRoom(clientId);
        const cleanName = (msg.playerName || 'Player').trim().slice(0, 18) || 'Player';
        const avatar = sanitizeAvatarConfig(msg.avatar);
        client.name = cleanName;
        client.avatar = avatar;
        client.roomCode = room.code;

        let assignedRole: PlayerRole = msg.preferredRole ?? 'HIDER';
        if (
          assignedRole === 'SEEKER' &&
          room.settings.seekerCount > 0 &&
          countSeekersInRoom(room) >= room.settings.seekerCount
        ) {
          assignedRole = 'HIDER';
        }

        room.members.set(clientId, {
          clientId,
          name: cleanName,
          role: assignedRole,
          avatar,
          isHost: room.members.size === 0,
        });
        broadcastLobbyState(room);
        return;
      }

      if (msg.type === 'room:leave') {
        removeClientFromRoom(clientId);
        return;
      }

      if (!client.roomCode) return;
      const room = rooms.get(client.roomCode);
      if (!room) return;
      const member = room.members.get(clientId);
      if (!member) return;

      if (msg.type === 'room:avatar') {
        const nextAvatar = sanitizeAvatarConfig(msg.avatar);
        client.avatar = nextAvatar;
        member.avatar = nextAvatar;
        broadcastLobbyState(room);
        return;
      }

      if (msg.type === 'room:role') {
        if (room.match) return;
        if (msg.role === 'SEEKER' && member.role !== 'SEEKER') {
          if (
            room.settings.seekerCount > 0 &&
            countSeekersInRoom(room) >= room.settings.seekerCount
          ) {
            sendToClient(clientId, {
              type: 'room:error',
              message: `Seeker slots are full (${room.settings.seekerCount}/${room.settings.seekerCount}).`,
            });
            return;
          }
        }
        member.role = msg.role;
        broadcastLobbyState(room);
        return;
      }

      if (msg.type === 'room:settings') {
        if (!member.isHost || room.match) return;
        if (msg.settings.mapId && KERALA_MAPS.some((m) => m.id === msg.settings.mapId)) {
          room.settings.mapId = msg.settings.mapId;
        }
        if (
          msg.settings.pooramLevel === 1 ||
          msg.settings.pooramLevel === 2 ||
          msg.settings.pooramLevel === 3
        ) {
          room.settings.pooramLevel = msg.settings.pooramLevel;
        }
        if (msg.settings.difficulty === 'DUSK' || msg.settings.difficulty === 'MONSOON') {
          room.settings.difficulty = msg.settings.difficulty;
        }
        if (typeof msg.settings.seekerCount === 'number' && Number.isFinite(msg.settings.seekerCount)) {
          room.settings.seekerCount = Math.max(0, Math.floor(msg.settings.seekerCount));
          enforceSeekerCap(room);
        }
        if (typeof msg.settings.fillWithBots === 'boolean') {
          room.settings.fillWithBots = msg.settings.fillWithBots;
        }
        broadcastLobbyState(room);
        return;
      }

      if (msg.type === 'match:start') {
        if (!member.isHost || room.match) return;
        startRoomMatch(room);
        return;
      }

      if (msg.type === 'player:input' && room.match) {
        const actor = room.match.actors.get(clientId);
        if (actor && !actor.caught && !actor.frozen) {
          actor.inputMoveX = clamp(msg.moveX, -1, 1);
          actor.inputMoveY = clamp(msg.moveY, -1, 1);
          actor.inputAngle = msg.angle;
          actor.inputSneaking = Boolean(msg.sneaking);
        }
        return;
      }

      if (msg.type === 'player:interact' && room.match) {
        handleClientInteract(room, clientId);
        return;
      }

      if (msg.type === 'player:start_box_hunt' && room.match) {
        const actor = room.match.actors.get(clientId);
        if (
          actor?.role === 'SEEKER' &&
          room.match.gameMode === 'BOX_HUNT' &&
          room.match.boxHuntState?.phase === 'HIDING_BOXES' &&
          room.match.boxHuntState.boxes.length >= room.match.boxHuntState.totalBoxes
        ) {
          transitionMatchToFindPhase(room.match);
        }
        return;
      }

      if (msg.type === 'player:pebble' && room.match) {
        handleClientPebble(room, clientId, msg.targetX, msg.targetY);
        return;
      }

      if (msg.type === 'chat:send') {
        const cleanText = (msg.text || '').trim().slice(0, 140);
        if (!cleanText) return;
        const senderRole = member.role;
        const chatMsg = {
          id: genId('chat'),
          senderId: clientId,
          senderName: member.name,
          role: senderRole,
          text: cleanText,
          kind: msg.kind === 'QUICK' ? ('QUICK' as const) : ('TEXT' as const),
          pingX: typeof msg.pingX === 'number' ? msg.pingX : undefined,
          pingY: typeof msg.pingY === 'number' ? msg.pingY : undefined,
          timestamp: Date.now(),
        };
        // Strictly isolate communication: Seekers only see Seeker chat, Hiders only see Hider chat
        for (const recipient of room.members.values()) {
          if (recipient.role === senderRole) {
            sendToClient(recipient.clientId, { type: 'chat:message', message: chatMsg });
          }
        }
      }
    });

    ws.on('close', () => {
      removeClientFromRoom(clientId);
      clients.delete(clientId);
    });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Kalikkalam server listening on http://localhost:${PORT}`);
  });
}

bootstrap();
