import type {
  AvatarConfig,
  BoxHuntRuntimeState,
  Difficulty,
  FlagRuntimeState,
  GlobalChatMessage,
  LampRuntimeState,
  PlayerRole,
  PooramLevelId,
  SeekerCountOption,
  TeamChatMessage,
  WeatherRuntimeState,
} from './types.ts';

export const MAX_ROOM_PLAYERS: number | null = null;
export const MAX_SEEKERS: number | null = null;

export interface LobbyPlayerInfo {
  id: string;
  name: string;
  role: PlayerRole;
  avatar: AvatarConfig;
  isHost: boolean;
  connected: boolean;
}

export interface RoomSettings {
  mapId: string;
  pooramLevel: PooramLevelId;
  difficulty: Difficulty;
  seekerCount: SeekerCountOption;
  fillWithBots: boolean;
}

export interface RoomSummary {
  code: string;
  hostName: string;
  mapId: string;
  pooramLevel: PooramLevelId;
  playerCount: number;
  maxPlayers: number | null;
  seekerCount: SeekerCountOption;
  seekersAssigned: number;
  hidersAssigned: number;
  inMatch: boolean;
}

export interface LobbyStatePayload {
  roomCode: string;
  selfId: string;
  players: LobbyPlayerInfo[];
  settings: RoomSettings;
  inMatch: boolean;
  maxPlayers: number | null;
  maxSeekers: number | null;
}

export interface NetActorState {
  id: string;
  name: string;
  role: PlayerRole;
  avatar: AvatarConfig;
  isBot: boolean;
  x: number;
  y: number;
  angle: number;
  sneaking: boolean;
  hiddenSpotId: string | null;
  caught: boolean;
  frozen: boolean;
  freezeCount: number;
  maxFreezes: number;
  chancesLeft: number;
  maxChances: number;
  invulnTimer: number;
  speedBoostLeft: number;
  pebbles: number;
  suspicion: number;
  alerted: boolean;
  blinded?: boolean;
  tagsCount: number;
  rescuesCount: number;
  freezesCount: number;
  usedSpotIds: string[];
  visitedZoneIds: string[];
  bellsRung: number;
  pebblesThrown: number;
  elaneersUsed: number;
  roostersDisturbed: number;
  spotsInspected: number;
}

export interface NetNoiseEvent {
  id: string;
  x: number;
  y: number;
  radius: number;
  color: string;
  actorName?: string;
  kind:
    | 'PEBBLE'
    | 'BELL'
    | 'FROND'
    | 'ROOSTER'
    | 'TAG'
    | 'LIGHT'
    | 'FLAG'
    | 'FREEZE'
    | 'UNFREEZE'
    | 'PUDDLE'
    | 'VILAKKU'
    | 'THUNDER';
}

export interface NetMatchSnapshot {
  roomCode: string;
  mapId: string;
  pooramLevel: PooramLevelId;
  difficulty: Difficulty;
  seekerCount: SeekerCountOption;
  headStartLeft: number;
  elapsedTime: number;
  matchTimeLeft: number;
  actors: NetActorState[];
  collectedIds: string[];
  bellCooldowns: Record<string, number>;
  lampStates?: LampRuntimeState[];
  noiseEvents: NetNoiseEvent[];
  hidersAlive: number;
  hidersTotal: number;
  alertsTriggered: number;
  flagState: FlagRuntimeState | null;
  boxHuntState: BoxHuntRuntimeState | null;
  weatherState: WeatherRuntimeState;
  alertBanner: string | null;
}

export interface NetMatchEndPayload {
  winnerSide: 'HIDERS' | 'SEEKERS';
  reason: string;
  elapsedTime: number;
  checkpointsLit: number;
  checkpointsTotal: number;
  hidersCaught: number;
  hidersTotal: number;
  alertsTriggered: number;
  bonusCollected: boolean;
  flagHoisted: boolean;
  boxesFound?: number;
  boxesTotal?: number;
  frozenHidersCount?: number;
}

export type ClientToServerMessage =
  | {
      type: 'room:create';
      playerName: string;
      preferredRole: PlayerRole;
      avatar?: AvatarConfig;
      settings: RoomSettings;
    }
  | {
      type: 'room:join';
      roomCode: string;
      playerName: string;
      preferredRole?: PlayerRole;
      avatar?: AvatarConfig;
    }
  | { type: 'room:leave' }
  | { type: 'room:role'; role: PlayerRole }
  | { type: 'room:avatar'; avatar: AvatarConfig }
  | { type: 'room:settings'; settings: Partial<RoomSettings> }
  | { type: 'match:start' }
  | {
      type: 'player:input';
      moveX: number;
      moveY: number;
      angle: number;
      sneaking: boolean;
    }
  | { type: 'player:interact' }
  | { type: 'player:start_box_hunt' }
  | { type: 'player:pebble'; targetX: number; targetY: number }
  | {
      type: 'chat:send';
      text: string;
      kind: 'QUICK' | 'TEXT';
      pingX?: number;
      pingY?: number;
    }
  | {
      type: 'chat:global:send';
      playerName: string;
      avatar?: AvatarConfig;
      text: string;
    };

export type ServerToClientMessage =
  | { type: 'lobby:state'; payload: LobbyStatePayload }
  | { type: 'room:error'; message: string }
  | { type: 'match:started'; snapshot: NetMatchSnapshot }
  | { type: 'match:state'; snapshot: NetMatchSnapshot }
  | { type: 'match:ended'; payload: NetMatchEndPayload }
  | { type: 'chat:message'; message: TeamChatMessage }
  | { type: 'chat:global:history'; messages: GlobalChatMessage[] }
  | { type: 'chat:global:message'; message: GlobalChatMessage };
