export type GameState =
  | 'TITLE_MENU'
  | 'LOBBY'
  | 'PLAYING'
  | 'PAUSED'
  | 'ROUND_SUMMARY'
  | 'GAME_OVER';

export type PlayMode = 'SOLO' | 'MULTIPLAYER';

export type PlayerRole = 'HIDER' | 'SEEKER';

export type SeekerCountOption = number;

export type Difficulty = 'DUSK' | 'MONSOON';

export type GameModeType =
  | 'CLASSIC_LAMPS'
  | 'FLAG_HOIST'
  | 'BOX_HUNT'
  | 'HIDE_SURVIVAL'
  | 'FREEZE_TAG';

export type WeatherType = 'CLEAR' | 'MONSOON_RAIN' | 'THICK_MIST';

export interface WeatherRuntimeState {
  current: WeatherType;
  label: string;
  timeLeft: number;
  intensity: number;
  nextWeather: WeatherType;
  seekerVisionMult: number;
  openAreaSpeedMult: number;
  lightningFlash?: number;
  lightningRevealLeft?: number;
  nextLightningIn?: number;
}

export interface LampRuntimeState {
  id: string;
  x: number;
  y: number;
  radius: number;
  lit: boolean;
  flashCooldown: number;
  flashAnim: number;
}

export type BoxHuntPhase = 'HIDING_BOXES' | 'FINDING_BOXES';

export interface HiddenBoxState {
  id: string;
  x: number;
  y: number;
  placedById: string;
  placedByName: string;
  found: boolean;
  foundById: string | null;
  foundByName: string | null;
}

export interface BoxHuntRuntimeState {
  phase: BoxHuntPhase;
  phaseTimeLeft: number;
  totalBoxes: number;
  boxes: HiddenBoxState[];
}

export interface Vec2 {
  x: number;
  y: number;
}

export type HouseStyle =
  | 'NALUKETTU'
  | 'PADIPPURA'
  | 'THEKKINI'
  | 'AGRAHARAM'
  | 'KOOTHAMBALAM'
  | 'INDO_SARACENIC'
  | 'PALACE_WING'
  | 'SPICE_SHED'
  | 'WALL';

export interface ObstacleRect {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  kind: 'HOUSE' | 'WATER' | 'WALL' | 'ALTAR' | 'HEDGE';
  style?: HouseStyle;
  label?: string;
  blocksVision: boolean;
  roofAxis?: 'H' | 'V';
}

export type HidingSpotKind =
  | 'HAYSTACK'
  | 'BHARANI'
  | 'BANANA_GROVE'
  | 'BOAT_CANOPY'
  | 'CHEST'
  | 'COCONUT_PILE'
  | 'WELL_SHED'
  | 'PADDY_CART'
  | 'VERANDA_ALCOVE'
  | 'NALUKETTU_PILLAR';

export type StealthCoverTier = 'SEALED_COVER' | 'PILLAR_SHADOW' | 'FOLIAGE_COVER';

export interface HidingSpot {
  id: string;
  x: number;
  y: number;
  radius: number;
  kind: HidingSpotKind;
  label: string;
}

export type HazardKind = 'DRY_FRONDS' | 'MUD_PUDDLE' | 'LAMP_POOL' | 'ROOSTER_SPOT';

export interface HazardZone {
  id: string;
  x: number;
  y: number;
  radius: number;
  kind: HazardKind;
}

export interface Collectible {
  id: string;
  x: number;
  y: number;
  kind: 'LAMP_CHECKPOINT' | 'BONUS_TREASURE' | 'PEBBLE_PILE' | 'ELANEER_BOOST';
  collected: boolean;
}

export interface DistractionBell {
  id: string;
  x: number;
  y: number;
  cooldown: number;
  ringAnim: number;
}

export interface PalmTree {
  x: number;
  y: number;
  scale: number;
  phase: number;
  species?: 'PALM' | 'JACKFRUIT';
}

export interface SeekerConfig {
  id: string;
  name: string;
  role: 'LANTERN_GUARD' | 'SWEEPER' | 'SWIFT_WATCH';
  waypoints: Vec2[];
  speed: number;
  visionRange: number;
  visionAngle: number;
  pauseDuration: number;
}

export type SeekerAlertState = 'COUNTING' | 'PATROL' | 'SUSPICIOUS' | 'ALERT' | 'SEARCHING';

export interface SeekerRuntime extends SeekerConfig {
  x: number;
  y: number;
  angle: number;
  targetAngle: number;
  waypointIndex: number;
  pauseTimer: number;
  sweepPhase: number;
  state: SeekerAlertState;
  suspicion: number;
  investigateTarget: Vec2 | null;
  searchTimer: number;
  blindTimer: number;
  visionPoly: Vec2[];
}

export type ChallengeType =
  | 'ESCAPE'
  | 'GHOST'
  | 'PAR_TIME'
  | 'BONUS_ITEM'
  | 'MASTER_HIDER'
  | 'VISIT_ZONE'
  | 'RING_BELL'
  | 'SPECIFIC_SPOTS'
  | 'USE_ELANEER'
  | 'TOSS_PEBBLES'
  | 'NO_ROOSTER'
  | 'CATCH_ALL'
  | 'INSPECT_SPOTS'
  | 'SEEKER_FAST'
  | 'PROTECT_LAMPS'
  | 'PATROL_ZONES'
  | 'HOIST_FLAG'
  | 'GUARD_FLAG'
  | 'RECLAIM_FLAG'
  | 'HIDE_BOXES'
  | 'FIND_BOXES'
  | 'PROTECT_BOXES'
  | 'FREEZE_SURVIVE'
  | 'UNFREEZE_TEAMMATES'
  | 'FREEZE_COUNT';

export interface ChallengeZoneTarget {
  id: string;
  x: number;
  y: number;
  radius: number;
}

export interface ChallengeRule {
  id: string;
  role: PlayerRole;
  label: string;
  type: ChallengeType;
  targetCount?: number;
  targetSpotIds?: string[];
  targetZones?: ChallengeZoneTarget[];
  parSeconds?: number;
}

export interface ActiveTaskProgress {
  id: string;
  label: string;
  progressText: string;
  completed: boolean;
  failed?: boolean;
}

export interface TeamChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  role: PlayerRole;
  text: string;
  kind: 'QUICK' | 'TEXT';
  pingX?: number;
  pingY?: number;
  timestamp: number;
}

export interface FlagObjectiveConfig {
  pickup: Vec2;
  pickupLabel: string;
  hoistPole: Vec2;
  hoistLabel: string;
}

export type FlagStatus = 'AT_PICKUP' | 'CARRIED' | 'DROPPED' | 'HOISTED';

export interface FlagRuntimeState {
  status: FlagStatus;
  x: number;
  y: number;
  carrierId: string | null;
  carrierName: string | null;
  catchesUsed?: number;
  maxCatches?: number;
}

export type PooramLevelId = 1 | 2 | 3;

export type AvatarGender = 'FEMALE' | 'MALE' | 'NEUTRAL';

export type AvatarPresetId =
  | 'villager'
  | 'kalari'
  | 'festival'
  | 'boatman'
  | 'scholar'
  | 'watcher'
  | 'school_kid'
  | 'trivandrum_royal';

export type AvatarHairStyle =
  | 'BUN'
  | 'BRAID'
  | 'SHORT'
  | 'WAVY'
  | 'PARTED'
  | 'KNOT'
  | 'CURLY'
  | 'PIGTAILS'
  | 'PONYTAIL'
  | 'BOB';

export type AvatarAccessory =
  | 'NONE'
  | 'JASMINE'
  | 'HEADBAND'
  | 'TILAK'
  | 'GLASSES'
  | 'MUNDH_CAP'
  | 'BINDI_MARK'
  | 'GOLD_STUDS';

export type AvatarEyewear = 'NONE' | 'ROUND_SPECS' | 'SUN_SHADES' | 'HALF_RIM';
export type AvatarBackGear = 'NONE' | 'SCHOOL_SATCHEL' | 'MUNDH_SHAWL' | 'KITE_SPOOL' | 'LANTERN_PACK';

export type AvatarFaceShape = 'OVAL' | 'ROUND' | 'HEART' | 'SQUARE';
export type AvatarEyeStyle = 'WARM' | 'BRIGHT' | 'CALM' | 'PLAYFUL';
export type AvatarEyebrowStyle = 'NATURAL' | 'ARCHED' | 'THICK';
export type AvatarExpression = 'SMILE' | 'GRIN' | 'FOCUSED' | 'WHISTLE';
export type AvatarFacialHair = 'NONE' | 'MUSTACHE' | 'STUBBLE' | 'BEARD';
export type AvatarOutfitStyle =
  | 'KASAVU_SAREE'
  | 'PATTU_PAVADAI'
  | 'MUNDU_SHIRT'
  | 'KALARI_WRAP'
  | 'KURTA_SHAWL';
export type AvatarFabricPattern = 'KASAVU_BORDER' | 'CHECKS' | 'STRIPES' | 'SOLID';

export interface AvatarConfig {
  gender: AvatarGender;
  preset: AvatarPresetId;
  skinTone: string;
  outfitColor: string;
  accentColor: string;
  hairColor: string;
  hairStyle: AvatarHairStyle;
  accessory: AvatarAccessory;
  eyewear?: AvatarEyewear;
  backGear?: AvatarBackGear;
  faceShape?: AvatarFaceShape;
  eyeStyle?: AvatarEyeStyle;
  eyeColor?: string;
  eyebrowStyle?: AvatarEyebrowStyle;
  expression?: AvatarExpression;
  facialHair?: AvatarFacialHair;
  outfitStyle?: AvatarOutfitStyle;
  pattern?: AvatarFabricPattern;
}

export interface GlobalChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  avatar: AvatarConfig;
  text: string;
  timestamp: number;
}

export interface PublicComment {
  id: string;
  mapId: string;
  authorName: string;
  avatar: AvatarConfig;
  text: string;
  likes: number;
  createdAt: number;
}

export interface MapDefinition {
  id: string;
  index: number;
  name: string;
  malayalamSubtitle: string;
  region: string;
  summary: string;
  imagePath: string;
  width: number;
  height: number;
  groundTint: string;
  accentTint: string;
  parTimeSeconds: number;
  headStartSeconds: number;
  startingPebbles: number;
  gameMode?: GameModeType;
  matchDurationSeconds?: number;
  escapeJettyUnlockSeconds?: number;
  boxHuntConfig?: {
    totalBoxes: number;
    hideSeconds: number;
    findSeconds: number;
  };
  pooramLevel?: PooramLevelId;
  difficultyTuning?: {
    suspicionRate?: number;
    playerMaxChances?: number;
  };
  playerSpawn: Vec2;
  safeBase: {
    x: number;
    y: number;
    w: number;
    h: number;
    label: string;
  };
  flagObjective?: FlagObjectiveConfig;
  obstacles: ObstacleRect[];
  bridges: { x: number; y: number; w: number; h: number }[];
  hidingSpots: HidingSpot[];
  hazards: HazardZone[];
  collectibles: Omit<Collectible, 'collected'>[];
  bells: Omit<DistractionBell, 'cooldown' | 'ringAnim'>[];
  palms: PalmTree[];
  seekers: SeekerConfig[];
  challenges: ChallengeRule[];
}

export interface HUDSnapshot {
  mapId: string;
  mapName: string;
  gameMode: GameModeType;
  pooramLevel?: PooramLevelId;
  playerRole: PlayerRole;
  seekerCount: SeekerCountOption;
  elapsedTime: number;
  parTime: number;
  matchTimeLeft: number | null;
  headStartLeft: number;
  checkpointsLit: number;
  checkpointsTotal: number;
  hidersAlive: number;
  hidersTotal: number;
  bonusCollected: boolean;
  uniqueHidingSpotsUsed: number;
  pebbles: number;
  speedBoostLeft: number;
  chancesLeft: number;
  maxChances: number;
  isHidden: boolean;
  hiddenSpotLabel?: string | null;
  hiddenCoverTier?: StealthCoverTier | null;
  stealthBonusLabel?: string | null;
  exitGraceLeft?: number;
  isCaught: boolean;
  isFrozen: boolean;
  freezeCount?: number;
  maxFreezes?: number;
  eliminatedCount?: number;
  frozenHidersCount: number;
  rescuesCount: number;
  isSneaking: boolean;
  inLightPool: boolean;
  inShadowZone?: boolean;
  lightningActive?: boolean;
  blindedSeekersCount?: number;
  stealthStatus:
    | 'COUNTDOWN'
    | 'HIDDEN'
    | 'FROZEN'
    | 'CLEAR'
    | 'SUSPICIOUS'
    | 'SPOTTED'
    | 'CAUGHT'
    | 'SEEKING';
  stealthLevel: number;
  stealthSource:
    | 'HIDDEN'
    | 'PILLAR_COVER'
    | 'DARK_CORNER'
    | 'SHADOW_ZONE'
    | 'SNEAKING'
    | 'LIT_LAMP'
    | 'LIGHTNING'
    | 'SPOTTED'
    | 'EXPOSED'
    | 'SEEKING'
    | 'FROZEN'
    | 'CAUGHT';
  stealthDetail?: string;
  maxSuspicion: number;
  alertsTriggered: number;
  baseActive: boolean;
  nearbyPrompt: string | null;
  alertBanner: string | null;
  muted: boolean;
  playerX: number;
  playerY: number;
  flagState: FlagRuntimeState | null;
  boxHuntState: BoxHuntRuntimeState | null;
  weatherState: WeatherRuntimeState;
  inOpenArea: boolean;
  escapeJettyOpenIn: number | null;
  tasks: ActiveTaskProgress[];
}

export interface RoundResult {
  victory: boolean;
  winnerSide: 'HIDERS' | 'SEEKERS';
  playerRole: PlayerRole;
  isMultiplayer: boolean;
  mapId: string;
  mapName: string;
  gameMode?: GameModeType;
  pooramLevel?: PooramLevelId;
  elapsedTime: number;
  parTime: number;
  checkpointsLit: number;
  checkpointsTotal: number;
  hidersCaught: number;
  hidersTotal: number;
  alertsTriggered: number;
  bonusCollected: boolean;
  uniqueHidingSpotsUsed: number;
  boxesFound?: number;
  boxesTotal?: number;
  flagHoisted?: boolean;
  rescuesCount?: number;
  frozenHidersCount?: number;
  eliminatedCount?: number;
  flagCatchesUsed?: number;
  starsEarned: number;
  tasksTotal: number;
  completedChallengeIds: string[];
  reason: string;
}

export interface MapProgress {
  bestTime: number | null;
  stars: number;
  completedChallenges: string[];
}
