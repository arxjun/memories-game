import type { Difficulty, PlayerRole, PlayMode, RoundResult } from './types';

export interface LeaderboardEntry {
  id: string;
  playerName: string;
  mapId: string;
  role: PlayerRole;
  mode: PlayMode;
  difficulty: Difficulty;
  timeSeconds: number;
  starsEarned: number;
  tasksTotal: number;
  alertsTriggered: number;
  hidersCaught: number;
  achievedAt: string;
}

export interface AchievementDefinition {
  id: string;
  title: string;
  description: string;
}

export interface PlayerAchievementRecord {
  playerName: string;
  wins: number;
  matchesPlayed: number;
  totalStars: number;
  bestTimeByMap: Record<string, number>;
  unlockedAchievements: string[];
  lastPlayedAt: string;
}

interface LeaderboardStoreData {
  byMap: Record<string, LeaderboardEntry[]>;
  players: Record<string, PlayerAchievementRecord>;
}

const LEADERBOARD_STORAGE_KEY = 'kalikkalam_leaderboard_v1';
const LEGACY_KUTTIKALAM_LEADERBOARD_KEY = 'kuttikalam_leaderboard_v1';
const LEGACY_LEADERBOARD_STORAGE_KEY = 'olivukalam_leaderboard_v1';
const MAX_ENTRIES_PER_MAP = 10;

export const ACHIEVEMENT_CATALOG: AchievementDefinition[] = [
  {
    id: 'first_escape',
    title: 'Thottu! First Escape',
    description: 'Win a childhood round as a Hider.',
  },
  {
    id: 'first_catch',
    title: 'Kandu! Courtyard Watch',
    description: 'Win a match as a Seeker.',
  },
  {
    id: 'ghost_runner',
    title: 'Mango Grove Shadow',
    description: 'Win a match as a Hider with 0 Seeker alerts.',
  },
  {
    id: 'par_sprinter',
    title: 'Summer Sprinter',
    description: 'Win a Hider match under the map Par Time.',
  },
  {
    id: 'map_master',
    title: 'Master of the Compound',
    description: 'Complete every task in a single winning round.',
  },
  {
    id: 'all_maps_cleared',
    title: 'Kalikkalam Explorer',
    description: 'Record a victory across all 3 Kerala maps.',
  },
  {
    id: 'team_communicator',
    title: 'Signal Runner',
    description: 'Send a tactical callout or message to your team.',
  },
];

function loadStore(): LeaderboardStoreData {
  try {
    const raw =
      localStorage.getItem(LEADERBOARD_STORAGE_KEY) ??
      localStorage.getItem(LEGACY_KUTTIKALAM_LEADERBOARD_KEY) ??
      localStorage.getItem(LEGACY_LEADERBOARD_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<LeaderboardStoreData>;
      return {
        byMap: parsed.byMap ?? {},
        players: parsed.players ?? {},
      };
    }
  } catch {
    // Ignore storage read errors
  }
  return { byMap: {}, players: {} };
}

function saveStore(data: LeaderboardStoreData): void {
  try {
    localStorage.setItem(LEADERBOARD_STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage write errors
  }
}

function normalizePlayerKey(name: string): string {
  const clean = name.trim();
  return (clean || 'Player').toLowerCase();
}

export function getMapLeaderboard(mapId: string): LeaderboardEntry[] {
  const store = loadStore();
  return (store.byMap[mapId] ?? []).slice(0, MAX_ENTRIES_PER_MAP);
}

export function getAllPlayerAchievements(): PlayerAchievementRecord[] {
  const store = loadStore();
  return Object.values(store.players).sort((a, b) => b.wins - a.wins || b.totalStars - a.totalStars);
}

export function getPlayerAchievement(playerName: string): PlayerAchievementRecord | null {
  const store = loadStore();
  return store.players[normalizePlayerKey(playerName)] ?? null;
}

export function recordTeamCommunicationAchievement(playerName: string): string[] {
  const store = loadStore();
  const display = playerName.trim() || 'Player';
  const key = normalizePlayerKey(display);
  const now = new Date().toISOString();

  const existing: PlayerAchievementRecord = store.players[key] ?? {
    playerName: display,
    wins: 0,
    matchesPlayed: 0,
    totalStars: 0,
    bestTimeByMap: {},
    unlockedAchievements: [],
    lastPlayedAt: now,
  };
  existing.playerName = display;
  existing.lastPlayedAt = now;

  const newlyUnlocked: string[] = [];
  if (!existing.unlockedAchievements.includes('team_communicator')) {
    existing.unlockedAchievements.push('team_communicator');
    newlyUnlocked.push('team_communicator');
  }

  store.players[key] = existing;
  saveStore(store);
  return newlyUnlocked;
}

export function recordMatchLeaderboardOutcome(
  playerName: string,
  result: RoundResult,
  difficulty: Difficulty,
): { entryAdded: boolean; rank: number | null; newlyUnlocked: string[] } {
  const store = loadStore();
  const display = playerName.trim() || 'Player';
  const key = normalizePlayerKey(display);
  const now = new Date().toISOString();

  const player: PlayerAchievementRecord = store.players[key] ?? {
    playerName: display,
    wins: 0,
    matchesPlayed: 0,
    totalStars: 0,
    bestTimeByMap: {},
    unlockedAchievements: [],
    lastPlayedAt: now,
  };

  player.playerName = display;
  player.matchesPlayed += 1;
  player.lastPlayedAt = now;

  const newlyUnlocked: string[] = [];
  const unlock = (id: string) => {
    if (!player.unlockedAchievements.includes(id)) {
      player.unlockedAchievements.push(id);
      newlyUnlocked.push(id);
    }
  };

  let entryAdded = false;
  let rank: number | null = null;

  if (result.victory) {
    player.wins += 1;
    player.totalStars += result.starsEarned;

    const prevBest = player.bestTimeByMap[result.mapId];
    if (prevBest == null || result.elapsedTime < prevBest) {
      player.bestTimeByMap[result.mapId] = result.elapsedTime;
    }

    if (result.playerRole === 'HIDER') {
      unlock('first_escape');
      if (result.alertsTriggered === 0) unlock('ghost_runner');
      if (result.elapsedTime <= result.parTime) unlock('par_sprinter');
    } else {
      unlock('first_catch');
    }

    if (result.tasksTotal > 0 && result.starsEarned >= result.tasksTotal) {
      unlock('map_master');
    }

    if (
      (player.bestTimeByMap['kollam-ashtamudi'] != null ||
        player.bestTimeByMap['illam-courtyard'] != null) &&
      player.bestTimeByMap['backwater-kadavu'] != null &&
      player.bestTimeByMap['temple-agraharam'] != null
    ) {
      unlock('all_maps_cleared');
    }

    const newEntry: LeaderboardEntry = {
      id: `lb-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      playerName: display,
      mapId: result.mapId,
      role: result.playerRole,
      mode: result.isMultiplayer ? 'MULTIPLAYER' : 'SOLO',
      difficulty,
      timeSeconds: Number(result.elapsedTime.toFixed(2)),
      starsEarned: result.starsEarned,
      tasksTotal: result.tasksTotal,
      alertsTriggered: result.alertsTriggered,
      hidersCaught: result.hidersCaught,
      achievedAt: now,
    };

    const existingList = store.byMap[result.mapId] ?? [];
    const sorted = [...existingList, newEntry]
      .sort((a, b) => a.timeSeconds - b.timeSeconds)
      .slice(0, MAX_ENTRIES_PER_MAP);

    store.byMap[result.mapId] = sorted;
    const idx = sorted.findIndex((e) => e.id === newEntry.id);
    if (idx >= 0) {
      entryAdded = true;
      rank = idx + 1;
    }
  }

  store.players[key] = player;
  saveStore(store);

  return { entryAdded, rank, newlyUnlocked };
}

export function clearLocalLeaderboard(): void {
  saveStore({ byMap: {}, players: {} });
}
