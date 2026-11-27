import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AvatarCustomizerModal } from './components/AvatarCustomizerModal';
import { CommunityHubModal } from './components/CommunityHubModal';
import { GameHUD } from './components/GameHUD';
import { GameModal } from './components/GameModal';
import { GameplayTrailerModal } from './components/GameplayTrailerModal';
import { HowToPlayModal } from './components/HowToPlayModal';
import { LeaderboardModal } from './components/LeaderboardModal';
import { LoadingScreen } from './components/LoadingScreen';
import { LobbyScreen } from './components/LobbyScreen';
import { OldTrivandrumAlbumModal } from './components/OldTrivandrumAlbumModal';
import { OnboardingTutorialModal } from './components/OnboardingTutorialModal';
import { OfflineIndicator } from './components/PWAInstallButton';
import { SettingsModal } from './components/SettingsModal';
import { ShareGameModal } from './components/ShareGameModal';
import { TitleScreen } from './components/TitleScreen';
import { audioEngine } from './game/audio';
import { DEFAULT_AVATAR, sanitizeAvatarConfig } from './game/avatar';
import { KeralaStealthEngine } from './game/engine';
import {
  recordMatchLeaderboardOutcome,
  recordTeamCommunicationAchievement,
} from './game/leaderboard';
import { KERALA_MAPS, getResolvedMap } from './game/maps';
import { MultiplayerClient } from './game/multiplayerClient';
import { LobbyStatePayload, NetMatchSnapshot, RoomSettings } from './game/protocol';
import { MultiplayerCanvasEngine } from './game/remoteEngine';
import {
  type GameSettings,
  loadGameSettings,
  saveGameSettings,
} from './game/settings';
import {
  OLD_TRIVANDRUM_PHOTOS,
  type OldTrivandrumPhoto,
  type UnlockedMemoryRecord,
  loadUnlockedMemories,
} from './game/trivandrumMemories';
import {
  AvatarConfig,
  Difficulty,
  GameState,
  GlobalChatMessage,
  HUDSnapshot,
  MapProgress,
  PlayMode,
  PlayerRole,
  PooramLevelId,
  RoundResult,
  SeekerCountOption,
  TeamChatMessage,
} from './game/types';

const STORAGE_KEY = 'kalikkalam_progress_v1';
const LEGACY_KUTTIKALAM_STORAGE_KEY = 'kuttikalam_progress_v1';
const LEGACY_STORAGE_KEY = 'olivukalam_progress_v1';
const PLAYER_NAME_KEY = 'kalikkalam_player_name_v1';
const LEGACY_KUTTIKALAM_NAME_KEY = 'kuttikalam_player_name_v1';
const LEGACY_PLAYER_NAME_KEY = 'olivukalam_player_name_v1';
const AVATAR_STORAGE_KEY = 'kalikkalam_avatar_v1';
const LEGACY_KUTTIKALAM_AVATAR_KEY = 'kuttikalam_avatar_v1';
const LEGACY_AVATAR_STORAGE_KEY = 'olivukalam_avatar_v1';

function loadProgress(): Record<string, MapProgress> {
  try {
    const raw =
      localStorage.getItem(STORAGE_KEY) ??
      localStorage.getItem(LEGACY_KUTTIKALAM_STORAGE_KEY) ??
      localStorage.getItem(LEGACY_STORAGE_KEY);
    if (raw) return JSON.parse(raw) as Record<string, MapProgress>;
  } catch {
    // Ignore storage read errors
  }
  return {};
}

function saveProgress(next: Record<string, MapProgress>) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage write errors
  }
}

function loadPlayerName(): string {
  try {
    const raw =
      localStorage.getItem(PLAYER_NAME_KEY) ??
      localStorage.getItem(LEGACY_KUTTIKALAM_NAME_KEY) ??
      localStorage.getItem(LEGACY_PLAYER_NAME_KEY);
    if (raw && raw.trim()) return raw.trim();
  } catch {
    // Ignore storage read errors
  }
  return 'Player';
}

function loadAvatar(): AvatarConfig {
  try {
    const raw =
      localStorage.getItem(AVATAR_STORAGE_KEY) ??
      localStorage.getItem(LEGACY_KUTTIKALAM_AVATAR_KEY) ??
      localStorage.getItem(LEGACY_AVATAR_STORAGE_KEY);
    if (raw) return sanitizeAvatarConfig(JSON.parse(raw));
  } catch {
    // Ignore storage read errors
  }
  return { ...DEFAULT_AVATAR };
}

function loadInitialRoomCode(): string {
  try {
    const raw = new URLSearchParams(window.location.search).get('room');
    if (raw) {
      const clean = raw.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
      if (clean.length >= 3 && clean.length <= 12) return clean;
    }
  } catch {
    // Ignore URL parsing issues
  }
  return '';
}

export default function App() {
  const [initialRoomCode] = useState<string>(() => loadInitialRoomCode());
  const [gameState, setGameState] = useState<GameState>('TITLE_MENU');
  const [playMode, setPlayMode] = useState<PlayMode>(() =>
    initialRoomCode ? 'MULTIPLAYER' : 'SOLO',
  );
  const [playerName, setPlayerName] = useState<string>(() => loadPlayerName());
  const [avatar, setAvatar] = useState<AvatarConfig>(() => loadAvatar());
  const [selectedRole, setSelectedRole] = useState<PlayerRole>('HIDER');
  const [seekerCount, setSeekerCount] = useState<SeekerCountOption>(2);
  const [selectedMapId, setSelectedMapId] = useState<string>(KERALA_MAPS[0].id);
  const [pooramLevel, setPooramLevel] = useState<PooramLevelId>(1);
  const [difficulty, setDifficulty] = useState<Difficulty>('DUSK');
  const [progress, setProgress] = useState<Record<string, MapProgress>>(() => loadProgress());
  const [hud, setHud] = useState<HUDSnapshot | null>(null);
  const [roundResult, setRoundResult] = useState<RoundResult | null>(null);
  const [leaderboardRank, setLeaderboardRank] = useState<number | null>(null);
  const [newAchievements, setNewAchievements] = useState<string[]>([]);
  const [showLeaderboard, setShowLeaderboard] = useState(false);
  const [showAvatarModal, setShowAvatarModal] = useState(false);
  const [showCommunityModal, setShowCommunityModal] = useState(false);
  const [showGuideModal, setShowGuideModal] = useState(false);
  const [showShareModal, setShowShareModal] = useState(false);
  const [showTrailerModal, setShowTrailerModal] = useState(false);
  const [settings, setSettings] = useState<GameSettings>(() => loadGameSettings());
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [showTutorialModal, setShowTutorialModal] = useState(false);
  const [bootLoading, setBootLoading] = useState(true);
  const [bootProgress, setBootProgress] = useState(24);
  const [matchLoading, setMatchLoading] = useState(false);
  const [matchLoadProgress, setMatchLoadProgress] = useState(0);
  const [showFirstRunHint, setShowFirstRunHint] = useState(false);
  const [shareSummaryText, setShareSummaryText] = useState<string | undefined>(undefined);
  const [unlockedMemories, setUnlockedMemories] = useState<Record<string, UnlockedMemoryRecord>>(() =>
    loadUnlockedMemories(),
  );
  const [showMemoriesModal, setShowMemoriesModal] = useState(false);
  const [memoriesInitialPhotoId, setMemoriesInitialPhotoId] = useState<string | null>(null);
  const [recentMemoryToast, setRecentMemoryToast] = useState<{
    photo: OldTrivandrumPhoto;
    unlockedCount: number;
    totalCount: number;
  } | null>(null);
  const [globalChatMessages, setGlobalChatMessages] = useState<GlobalChatMessage[]>([]);

  const [lobbyState, setLobbyState] = useState<LobbyStatePayload | null>(null);
  const [lobbyError, setLobbyError] = useState<string | null>(null);
  const [initialSnapshot, setInitialSnapshot] = useState<NetMatchSnapshot | null>(null);
  const [chatMessages, setChatMessages] = useState<TeamChatMessage[]>([]);
  const [commsOpen, setCommsOpen] = useState(false);
  const [unreadChatCount, setUnreadChatCount] = useState(0);
  const [runNonce, setRunNonce] = useState(0);

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const soloEngineRef = useRef<KeralaStealthEngine | null>(null);
  const remoteEngineRef = useRef<MultiplayerCanvasEngine | null>(null);
  const clientRef = useRef<MultiplayerClient | null>(null);
  const memoryToastTimerRef = useRef<number | null>(null);
  const pausedForMemoriesRef = useRef<boolean>(false);

  const gameStateRef = useRef<GameState>(gameState);
  const playerNameRef = useRef<string>(playerName);
  const avatarRef = useRef<AvatarConfig>(avatar);
  const difficultyRef = useRef<Difficulty>(difficulty);
  const commsOpenRef = useRef<boolean>(commsOpen);
  const hudRef = useRef<HUDSnapshot | null>(hud);
  const playModeRef = useRef<PlayMode>(playMode);
  const seekerCountRef = useRef<SeekerCountOption>(seekerCount);
  const selectedRoleRef = useRef<PlayerRole>(selectedRole);

  useEffect(() => {
    gameStateRef.current = gameState;
  }, [gameState]);
  useEffect(() => {
    playerNameRef.current = playerName;
  }, [playerName]);
  useEffect(() => {
    avatarRef.current = avatar;
  }, [avatar]);
  useEffect(() => {
    difficultyRef.current = difficulty;
  }, [difficulty]);
  useEffect(() => {
    commsOpenRef.current = commsOpen;
  }, [commsOpen]);
  useEffect(() => {
    hudRef.current = hud;
  }, [hud]);
  useEffect(() => {
    playModeRef.current = playMode;
  }, [playMode]);
  useEffect(() => {
    seekerCountRef.current = seekerCount;
  }, [seekerCount]);
  useEffect(() => {
    selectedRoleRef.current = selectedRole;
  }, [selectedRole]);

  const activeMap = useMemo(
    () => getResolvedMap(selectedMapId, pooramLevel),
    [selectedMapId, pooramLevel],
  );

  // Sync persisted audio + control settings to audioEngine and active 3D engines
  useEffect(() => {
    audioEngine.setVolumes({
      masterVolume: settings.masterVolume,
      ambienceVolume: settings.ambienceVolume,
      sfxVolume: settings.sfxVolume,
    });
    audioEngine.setMuted(settings.muted);
    const controlOpts = {
      controlScheme: settings.controlScheme,
      sneakToggleMode: settings.sneakToggleMode,
      moveSensitivity: settings.moveSensitivity,
    };
    soloEngineRef.current?.applyControlSettings(controlOpts);
    remoteEngineRef.current?.applyControlSettings(controlOpts);
  }, [settings]);

  // Brief branded startup loading screen while fonts and initial layout settle
  useEffect(() => {
    let active = true;
    const t1 = window.setTimeout(() => {
      if (active) setBootProgress(72);
    }, 180);
    const finishBoot = () => {
      if (!active) return;
      setBootProgress(100);
      window.setTimeout(() => {
        if (active) {
          setBootLoading(false);
          if (!settings.tutorialCompleted && !initialRoomCode) {
            setShowTutorialModal(true);
          }
        }
      }, 160);
    };
    const fontsReady =
      typeof document !== 'undefined' && 'fonts' in document
        ? document.fonts.ready.catch(() => {})
        : Promise.resolve();
    const minWait = new Promise<void>((resolve) => window.setTimeout(resolve, 480));
    void Promise.all([fontsReady, minWait]).then(finishBoot);
    return () => {
      active = false;
      window.clearTimeout(t1);
    };
    // Only run initial boot once on mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleUpdateSettings = useCallback((next: GameSettings) => {
    setSettings(next);
    saveGameSettings(next);
    setHud((prev) => (prev ? { ...prev, muted: next.muted } : prev));
  }, []);

  const handleFinishTutorial = useCallback(() => {
    setShowTutorialModal(false);
    setShowFirstRunHint(true);
    setSettings((prev) => {
      if (prev.tutorialCompleted) return prev;
      const next = { ...prev, tutorialCompleted: true };
      saveGameSettings(next);
      return next;
    });
  }, []);

  const handleChangePlayerName = useCallback((name: string) => {
    setPlayerName(name);
    try {
      localStorage.setItem(PLAYER_NAME_KEY, name);
    } catch {
      // Ignore storage write errors
    }
  }, []);

  const handleChangeAvatar = useCallback((next: AvatarConfig) => {
    const clean = sanitizeAvatarConfig(next);
    setAvatar(clean);
    try {
      localStorage.setItem(AVATAR_STORAGE_KEY, JSON.stringify(clean));
    } catch {
      // Ignore storage write errors
    }
    if (clientRef.current && gameStateRef.current === 'LOBBY') {
      clientRef.current.send({ type: 'room:avatar', avatar: clean });
    }
  }, []);

  const handleRoundEnd = useCallback((result: RoundResult) => {
    setRoundResult(result);
    const outcome = recordMatchLeaderboardOutcome(
      playerNameRef.current,
      result,
      difficultyRef.current,
    );
    setLeaderboardRank(outcome.rank);
    setNewAchievements(outcome.newlyUnlocked);

    if (result.victory && result.playerRole === 'HIDER') {
      setProgress((prev) => {
        const existing = prev[result.mapId];
        const mergedChallenges = Array.from(
          new Set([...(existing?.completedChallenges ?? []), ...result.completedChallengeIds]),
        );
        const bestTime =
          existing?.bestTime != null
            ? Math.min(existing.bestTime, result.elapsedTime)
            : result.elapsedTime;
        const stars = Math.max(existing?.stars ?? 0, result.starsEarned);
        const next = {
          ...prev,
          [result.mapId]: { bestTime, stars, completedChallenges: mergedChallenges },
        };
        saveProgress(next);
        return next;
      });
    }
    setGameState(result.victory ? 'ROUND_SUMMARY' : 'GAME_OVER');
  }, []);

  const handlePauseRequested = useCallback(() => {
    setGameState((curr) => {
      if (curr === 'PLAYING') {
        soloEngineRef.current?.setPaused(true);
        return 'PAUSED';
      }
      if (curr === 'PAUSED') {
        soloEngineRef.current?.setPaused(false);
        return 'PLAYING';
      }
      return curr;
    });
  }, []);

  const handleMemoryUnlocked = useCallback(
    (photo: OldTrivandrumPhoto, unlockedCount: number, totalCount: number) => {
      setUnlockedMemories(loadUnlockedMemories());
      setRecentMemoryToast({ photo, unlockedCount, totalCount });
      if (memoryToastTimerRef.current !== null) {
        window.clearTimeout(memoryToastTimerRef.current);
      }
      memoryToastTimerRef.current = window.setTimeout(() => {
        setRecentMemoryToast(null);
        memoryToastTimerRef.current = null;
      }, 6500);
    },
    [],
  );

  const handleOpenMemories = useCallback((photoId: string | null = null) => {
    if (playModeRef.current === 'SOLO' && gameStateRef.current === 'PLAYING') {
      soloEngineRef.current?.setPaused(true);
      pausedForMemoriesRef.current = true;
    } else {
      pausedForMemoriesRef.current = false;
    }
    setMemoriesInitialPhotoId(photoId ?? null);
    setRecentMemoryToast(null);
    setShowMemoriesModal(true);
  }, []);

  const handleCloseMemories = useCallback(() => {
    setShowMemoriesModal(false);
    setMemoriesInitialPhotoId(null);
    if (pausedForMemoriesRef.current && gameStateRef.current === 'PLAYING') {
      soloEngineRef.current?.setPaused(false);
    }
    pausedForMemoriesRef.current = false;
  }, []);

  const appendTeamMessage = useCallback((msg: TeamChatMessage, isSelf: boolean) => {
    setChatMessages((prev) => [...prev.slice(-49), msg]);
    if (!isSelf) {
      audioEngine.playTeamPing(msg.role);
      if (!commsOpenRef.current) {
        setUnreadChatCount((n) => n + 1);
      }
    }
    if (msg.pingX != null && msg.pingY != null) {
      const pingColor = msg.role === 'SEEKER' ? '#fbbf24' : '#34d399';
      remoteEngineRef.current?.spawnTeamPing(
        msg.pingX,
        msg.pingY,
        `${msg.senderName}: ${msg.text.slice(0, 22)}`,
        pingColor,
      );
    }
  }, []);

  const ensureClient = useCallback(() => {
    if (clientRef.current) return clientRef.current;

    const client = new MultiplayerClient({
      onLobbyState: (lobby) => {
        setLobbyState(lobby);
        setLobbyError(null);
        setSelectedMapId(lobby.settings.mapId);
        setPooramLevel(lobby.settings.pooramLevel);
        const self = lobby.players.find((p) => p.id === lobby.selfId);
        if (self) setSelectedRole(self.role);
        setSeekerCount(lobby.settings.seekerCount);
        setDifficulty(lobby.settings.difficulty);
        if (
          !lobby.inMatch &&
          (gameStateRef.current === 'TITLE_MENU' || gameStateRef.current === 'LOBBY')
        ) {
          setGameState('LOBBY');
        }
      },
      onMatchStarted: (snapshot) => {
        audioEngine.unlock();
        setLobbyError(null);
        setRoundResult(null);
        setLeaderboardRank(null);
        setNewAchievements([]);
        setUnreadChatCount(0);
        setPlayMode('MULTIPLAYER');
        setSelectedMapId(snapshot.mapId);
        setPooramLevel(snapshot.pooramLevel);
        setInitialSnapshot(snapshot);
        setRunNonce((n) => n + 1);
        setGameState('PLAYING');
      },
      onMatchState: (snapshot) => {
        remoteEngineRef.current?.applySnapshot(snapshot);
      },
      onMatchEnded: (payload) => {
        remoteEngineRef.current?.handleMatchEnded(payload);
      },
      onChatMessage: (message) => {
        const isSelf = message.senderName === (playerNameRef.current.trim() || 'Player');
        appendTeamMessage(message, isSelf);
      },
      onGlobalChatHistory: (messages) => {
        setGlobalChatMessages(messages);
      },
      onGlobalChatMessage: (message) => {
        setGlobalChatMessages((prev) => [...prev.slice(-39), message]);
      },
      onError: (message) => {
        setLobbyError(message);
      },
      onConnectionChange: (connected) => {
        if (!connected && gameStateRef.current !== 'TITLE_MENU') {
          setLobbyError('Connection to multiplayer room lost.');
        }
      },
    });
    clientRef.current = client;
    return client;
  }, [appendTeamMessage]);

  const handleEnsureGlobalChatConnected = useCallback(() => {
    const client = ensureClient();
    client.connect().catch(() => {});
  }, [ensureClient]);

  const handleSendGlobalChat = useCallback(
    async (text: string) => {
      const clean = text.trim();
      if (!clean) return;
      const client = ensureClient();
      try {
        await client.connect();
        client.send({
          type: 'chat:global:send',
          playerName: playerNameRef.current.trim() || 'Player',
          avatar: avatarRef.current,
          text: clean,
        });
      } catch {
        // Ignore connection error
      }
    },
    [ensureClient],
  );

  useEffect(() => {
    return () => {
      if (memoryToastTimerRef.current !== null) {
        window.clearTimeout(memoryToastTimerRef.current);
      }
      clientRef.current?.disconnect();
      clientRef.current = null;
    };
  }, []);

  const inCanvasView = gameState !== 'TITLE_MENU' && gameState !== 'LOBBY';

  // Mount and start isolated 60fps canvas engine whenever entering a play session
  useEffect(() => {
    if (!inCanvasView) {
      if (soloEngineRef.current) {
        soloEngineRef.current.destroy();
        soloEngineRef.current = null;
      }
      if (remoteEngineRef.current) {
        remoteEngineRef.current.destroy();
        remoteEngineRef.current = null;
      }
      return;
    }

    const viewport = viewportRef.current;
    if (!viewport) return;

    if (playMode === 'SOLO') {
      const engine = new KeralaStealthEngine(
        viewport,
        activeMap,
        difficulty,
        selectedRole,
        seekerCount,
        {
          onHUDUpdate: (snapshot) => setHud(snapshot),
          onRoundEnd: handleRoundEnd,
          onPauseRequested: handlePauseRequested,
          onMemoryUnlocked: handleMemoryUnlocked,
        },
        avatar,
      );
      soloEngineRef.current = engine;
      engine.applyControlSettings({
        controlScheme: settings.controlScheme,
        sneakToggleMode: settings.sneakToggleMode,
        moveSensitivity: settings.moveSensitivity,
      });
      setMatchLoading(true);
      setMatchLoadProgress(38);
      const mt1 = window.setTimeout(() => setMatchLoadProgress(84), 180);
      const mt2 = window.setTimeout(() => {
        setMatchLoadProgress(100);
        setMatchLoading(false);
      }, 460);
      engine.start();

      return () => {
        window.clearTimeout(mt1);
        window.clearTimeout(mt2);
        setMatchLoading(false);
        engine.destroy();
        if (soloEngineRef.current === engine) {
          soloEngineRef.current = null;
        }
      };
    }

    const client = clientRef.current;
    if (playMode === 'MULTIPLAYER' && client && lobbyState && initialSnapshot) {
      const engine = new MultiplayerCanvasEngine(
        viewport,
        client,
        lobbyState.selfId,
        initialSnapshot,
        {
          onHUDUpdate: (snapshot) => setHud(snapshot),
          onRoundEnd: handleRoundEnd,
          onPauseRequested: handlePauseRequested,
          onMemoryUnlocked: handleMemoryUnlocked,
        },
      );
      remoteEngineRef.current = engine;
      engine.applyControlSettings({
        controlScheme: settings.controlScheme,
        sneakToggleMode: settings.sneakToggleMode,
        moveSensitivity: settings.moveSensitivity,
      });
      setMatchLoading(true);
      setMatchLoadProgress(42);
      const mt1 = window.setTimeout(() => setMatchLoadProgress(86), 160);
      const mt2 = window.setTimeout(() => {
        setMatchLoadProgress(100);
        setMatchLoading(false);
      }, 420);
      engine.start();

      return () => {
        window.clearTimeout(mt1);
        window.clearTimeout(mt2);
        setMatchLoading(false);
        engine.destroy();
        if (remoteEngineRef.current === engine) {
          remoteEngineRef.current = null;
        }
      };
    }
  }, [
    inCanvasView,
    playMode,
    activeMap,
    difficulty,
    selectedRole,
    seekerCount,
    initialSnapshot,
    lobbyState?.selfId,
    avatar,
    runNonce,
    handleRoundEnd,
    handlePauseRequested,
    handleMemoryUnlocked,
  ]);

  const handleStartSolo = useCallback(() => {
    audioEngine.unlock();
    setPlayMode('SOLO');
    setLobbyError(null);
    setRoundResult(null);
    setLeaderboardRank(null);
    setNewAchievements([]);
    setChatMessages([]);
    setUnreadChatCount(0);
    setCommsOpen(false);
    if (!settings.tutorialCompleted) {
      setShowFirstRunHint(true);
    }
    setRunNonce((n) => n + 1);
    setGameState('PLAYING');
  }, [settings.tutorialCompleted]);

  const handleCreateRoom = useCallback(async () => {
    audioEngine.unlock();
    setLobbyError(null);
    setChatMessages([]);
    setUnreadChatCount(0);
    const client = ensureClient();
    try {
      await client.connect();
      client.send({
        type: 'room:create',
        playerName: playerName.trim() || 'Host',
        preferredRole: selectedRole,
        avatar,
        settings: {
          mapId: selectedMapId,
          pooramLevel,
          difficulty,
          seekerCount,
          fillWithBots: true,
        },
      });
    } catch {
      setLobbyError('Unable to reach multiplayer server.');
    }
  }, [ensureClient, playerName, selectedRole, avatar, selectedMapId, pooramLevel, difficulty, seekerCount]);

  const handleJoinRoom = useCallback(
    async (code: string) => {
      audioEngine.unlock();
      setLobbyError(null);
      setChatMessages([]);
      setUnreadChatCount(0);
      const client = ensureClient();
      try {
        await client.connect();
        client.send({
          type: 'room:join',
          roomCode: code,
          playerName: playerName.trim() || 'Player',
          preferredRole: selectedRole,
          avatar,
        });
      } catch {
        setLobbyError('Unable to reach multiplayer server.');
      }
    },
    [ensureClient, playerName, selectedRole, avatar],
  );

  const handleLobbyRole = useCallback((role: PlayerRole) => {
    setLobbyError(null);
    clientRef.current?.send({ type: 'room:role', role });
  }, []);

  const handleLobbySettings = useCallback((partial: Partial<RoomSettings>) => {
    setLobbyError(null);
    clientRef.current?.send({ type: 'room:settings', settings: partial });
  }, []);

  const handleStartMultiplayerMatch = useCallback(() => {
    audioEngine.unlock();
    setLobbyError(null);
    clientRef.current?.send({ type: 'match:start' });
  }, []);

  const handleSendChat = useCallback(
    (text: string, kind: 'QUICK' | 'TEXT') => {
      const clean = text.trim();
      if (!clean) return;

      recordTeamCommunicationAchievement(playerNameRef.current);

      const currentHud = hudRef.current;
      const pingX = kind === 'QUICK' && currentHud ? currentHud.playerX : undefined;
      const pingY = kind === 'QUICK' && currentHud ? currentHud.playerY : undefined;

      if (playModeRef.current === 'MULTIPLAYER' && clientRef.current) {
        clientRef.current.send({
          type: 'chat:send',
          text: clean,
          kind,
          pingX,
          pingY,
        });
        return;
      }

      // Solo Mode local tactical communication + AI Seeker co-op response
      const role = currentHud?.playerRole ?? selectedRoleRef.current;
      const localMsg: TeamChatMessage = {
        id: `local-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        senderId: 'self',
        senderName: playerNameRef.current.trim() || 'You',
        role,
        text: clean,
        kind,
        pingX,
        pingY,
        timestamp: Date.now(),
      };
      appendTeamMessage(localMsg, true);

      if (pingX != null && pingY != null && soloEngineRef.current) {
        soloEngineRef.current.spawnTeamPing(
          pingX,
          pingY,
          clean.slice(0, 22),
          role === 'SEEKER' ? '#fbbf24' : '#34d399',
        );
      }

      if (role === 'SEEKER' && seekerCountRef.current !== 1) {
        window.setTimeout(() => {
          if (gameStateRef.current !== 'PLAYING') return;
          const reply: TeamChatMessage = {
            id: `ai-${Date.now()}`,
            senderId: 'ai-seeker',
            senderName: 'Padippura Seeker',
            role: 'SEEKER',
            text:
              kind === 'QUICK'
                ? 'Copy! Sweeping toward your signal.'
                : 'Acknowledged — covering the courtyard lanes.',
            kind: 'QUICK',
            timestamp: Date.now(),
          };
          appendTeamMessage(reply, false);
        }, 420);
      }
    },
    [appendTeamMessage],
  );

  const handleToggleComms = useCallback(() => {
    setCommsOpen((prev) => {
      const next = !prev;
      if (next) setUnreadChatCount(0);
      return next;
    });
  }, []);

  const handleLeaveRoom = useCallback(() => {
    clientRef.current?.send({ type: 'room:leave' });
    clientRef.current?.disconnect();
    clientRef.current = null;
    setLobbyState(null);
    setInitialSnapshot(null);
    setRoundResult(null);
    setLeaderboardRank(null);
    setNewAchievements([]);
    setChatMessages([]);
    setUnreadChatCount(0);
    setCommsOpen(false);
    setHud(null);
    setLobbyError(null);
    setGameState('TITLE_MENU');
  }, []);

  const handleReturnLobby = useCallback(() => {
    setRoundResult(null);
    setLeaderboardRank(null);
    setNewAchievements([]);
    setInitialSnapshot(null);
    setHud(null);
    setCommsOpen(false);
    setGameState('LOBBY');
  }, []);

  const handleRestart = useCallback(() => {
    if (playMode !== 'SOLO') return;
    setRoundResult(null);
    setLeaderboardRank(null);
    setNewAchievements([]);
    setChatMessages([]);
    setUnreadChatCount(0);
    if (soloEngineRef.current) {
      soloEngineRef.current.restart();
      setGameState('PLAYING');
    } else {
      setRunNonce((n) => n + 1);
      setGameState('PLAYING');
    }
  }, [playMode]);

  const handleResume = useCallback(() => {
    soloEngineRef.current?.setPaused(false);
    setGameState('PLAYING');
  }, []);

  const handleNextMap = useCallback(() => {
    const idx = KERALA_MAPS.findIndex((m) => m.id === selectedMapId);
    const nextMap = KERALA_MAPS[idx + 1];
    if (nextMap) {
      setSelectedMapId(nextMap.id);
      setRoundResult(null);
      setLeaderboardRank(null);
      setNewAchievements([]);
      setChatMessages([]);
      setUnreadChatCount(0);
      setRunNonce((n) => n + 1);
      setGameState('PLAYING');
    }
  }, [selectedMapId]);

  const handleReturnTitle = useCallback(() => {
    if (playMode === 'MULTIPLAYER' || lobbyState) {
      handleLeaveRoom();
      return;
    }
    setRoundResult(null);
    setLeaderboardRank(null);
    setNewAchievements([]);
    setHud(null);
    setCommsOpen(false);
    setGameState('TITLE_MENU');
  }, [playMode, lobbyState, handleLeaveRoom]);

  const handleToggleMute = useCallback(() => {
    setSettings((prev) => {
      const next = { ...prev, muted: !prev.muted };
      saveGameSettings(next);
      audioEngine.setMuted(next.muted);
      setHud((curr) => (curr ? { ...curr, muted: next.muted } : curr));
      return next;
    });
  }, []);

  const handleToggleLanguage = useCallback(() => {
    setSettings((prev) => {
      const next: GameSettings = { ...prev, language: prev.language === 'en' ? 'ml' : 'en' };
      saveGameSettings(next);
      return next;
    });
  }, []);

  const firstRunHintText = useMemo(() => {
    if (!showFirstRunHint || !hud) return null;
    if (settings.language === 'ml') {
      return hud.playerRole === 'HIDER'
        ? 'സൂചന: WASD / Joystick വഴി നീങ്ങാം, Shift ഉപയോഗിച്ച് ശബ്ദമില്ലാതെ നടക്കാം, Space അമർത്തി തൂണുകളിലും പെട്ടികളിലും ഒളിക്കാം!'
        : 'സൂചന: ചുവന്ന നോട്ട കോണുകൾക്ക് അടുത്തേക്ക് പോയി Space / Click അമർത്തി ഒളിച്ചവരെ പിടികൂടാം!';
    }
    return hud.playerRole === 'HIDER'
      ? 'First-run tip: Move with WASD/Arrows, hold Shift to sneak silently past puddles, press Space/E near pillars or lamps to hide & flash-blind Seekers!'
      : 'First-run tip: Sweep corridors with your lantern and press Space / Click near spots or fleeing Hiders to tag them!';
  }, [showFirstRunHint, hud, settings.language]);

  const activeEngine = playMode === 'SOLO' ? soloEngineRef.current : remoteEngineRef.current;

  const unlockedMemoriesCount = Object.keys(unlockedMemories).length;
  const totalMemoriesCount = OLD_TRIVANDRUM_PHOTOS.length;

  return (
    <main className="relative w-full h-[100dvh] overflow-hidden bg-[#16110D]">
      {gameState === 'TITLE_MENU' ? (
        <TitleScreen
          playMode={playMode}
          onSelectPlayMode={(m) => {
            setLobbyError(null);
            setPlayMode(m);
          }}
          playerName={playerName}
          onChangePlayerName={handleChangePlayerName}
          avatar={avatar}
          selectedRole={selectedRole}
          onSelectRole={setSelectedRole}
          seekerCount={seekerCount}
          onSelectSeekerCount={setSeekerCount}
          selectedMapId={selectedMapId}
          onSelectMap={setSelectedMapId}
          difficulty={difficulty}
          onSelectDifficulty={setDifficulty}
          progress={progress}
          lobbyError={lobbyError}
          initialRoomCode={initialRoomCode}
          language={settings.language}
          muted={settings.muted}
          onToggleLanguage={handleToggleLanguage}
          onToggleMute={handleToggleMute}
          onOpenSettings={() => setShowSettingsModal(true)}
          onOpenTutorial={() => setShowTutorialModal(true)}
          onStartSolo={handleStartSolo}
          onCreateRoom={handleCreateRoom}
          onJoinRoom={handleJoinRoom}
          onOpenLeaderboard={() => setShowLeaderboard(true)}
          onOpenAvatarCustomizer={() => setShowAvatarModal(true)}
          onOpenCommunity={() => setShowCommunityModal(true)}
          onOpenGuide={() => setShowGuideModal(true)}
          onOpenShare={() => {
            setShareSummaryText(undefined);
            setShowShareModal(true);
          }}
          onOpenMemories={() => handleOpenMemories(null)}
          onOpenTrailer={() => {
            audioEngine.unlock();
            setShowTrailerModal(true);
          }}
          memoriesUnlockedCount={unlockedMemoriesCount}
          memoriesTotalCount={totalMemoriesCount}
        />
      ) : gameState === 'LOBBY' && lobbyState ? (
        <LobbyScreen
          lobby={lobbyState}
          error={lobbyError}
          chatMessages={chatMessages}
          onSendChat={handleSendChat}
          onSelectRole={handleLobbyRole}
          onUpdateSettings={handleLobbySettings}
          onStartMatch={handleStartMultiplayerMatch}
          onLeaveRoom={handleLeaveRoom}
          onOpenAvatarCustomizer={() => setShowAvatarModal(true)}
          onOpenCommunity={() => setShowCommunityModal(true)}
          onOpenShare={() => {
            setShareSummaryText(undefined);
            setShowShareModal(true);
          }}
          onOpenMemories={() => handleOpenMemories(null)}
          memoriesUnlockedCount={unlockedMemoriesCount}
          memoriesTotalCount={totalMemoriesCount}
        />
      ) : (
        <div className="relative w-full h-full overflow-hidden">
          {/* Isolated 3D WebGL Viewport Mount */}
          <div
            ref={viewportRef}
            className="w-full h-full relative"
          />

          {hud && (
            <GameHUD
              hud={hud}
              language={settings.language}
              firstRunHint={firstRunHintText}
              onDismissFirstRunHint={() => setShowFirstRunHint(false)}
              onOpenSettings={() => {
                if (playMode === 'SOLO' && gameState === 'PLAYING') {
                  soloEngineRef.current?.setPaused(true);
                  setGameState('PAUSED');
                }
                setShowSettingsModal(true);
              }}
              chatMessages={chatMessages}
              unreadChatCount={unreadChatCount}
              commsOpen={commsOpen}
              onToggleComms={handleToggleComms}
              onSendChat={handleSendChat}
              onToggleMute={handleToggleMute}
              onPause={handlePauseRequested}
              onTouchMove={(dx, dy) => activeEngine?.setTouchMove(dx, dy)}
              onTouchInteract={() => activeEngine?.triggerInteract()}
              onTouchPebble={() => activeEngine?.triggerPebble()}
              onTouchSneak={(active) => activeEngine?.toggleSneakKey(active)}
              onStartBoxHuntEarly={() => activeEngine?.triggerStartBoxHunt()}
              memoriesUnlockedCount={unlockedMemoriesCount}
              memoriesTotalCount={totalMemoriesCount}
              onOpenMemories={(photoId) => handleOpenMemories(photoId ?? null)}
              recentMemoryToast={recentMemoryToast}
              onDismissMemoryToast={() => setRecentMemoryToast(null)}
            />
          )}

          {(gameState === 'PAUSED' || gameState === 'ROUND_SUMMARY' || gameState === 'GAME_OVER') && (
            <GameModal
              mode={gameState}
              language={settings.language}
              mapId={selectedMapId}
              pooramLevel={pooramLevel}
              playerRole={hud?.playerRole ?? selectedRole}
              isMultiplayer={playMode === 'MULTIPLAYER'}
              result={roundResult}
              leaderboardRank={leaderboardRank}
              newlyUnlockedAchievements={newAchievements}
              onResume={gameState === 'PAUSED' ? handleResume : undefined}
              onRestart={playMode === 'SOLO' ? handleRestart : undefined}
              onNextMap={playMode === 'SOLO' ? handleNextMap : undefined}
              onOpenSettings={() => setShowSettingsModal(true)}
              onOpenLeaderboard={() => setShowLeaderboard(true)}
              onOpenGuide={() => setShowGuideModal(true)}
              onOpenShare={(summaryText) => {
                setShareSummaryText(summaryText);
                setShowShareModal(true);
              }}
              onOpenMemories={() => handleOpenMemories(null)}
              memoriesUnlockedCount={unlockedMemoriesCount}
              memoriesTotalCount={totalMemoriesCount}
              onReturnLobby={playMode === 'MULTIPLAYER' && lobbyState ? handleReturnLobby : undefined}
              onReturnTitle={handleReturnTitle}
            />
          )}
        </div>
      )}

      {showGuideModal && (
        <HowToPlayModal onClose={() => setShowGuideModal(false)} />
      )}

      {showLeaderboard && (
        <LeaderboardModal
          initialMapId={selectedMapId}
          activePlayerName={playerName}
          onClose={() => setShowLeaderboard(false)}
        />
      )}

      {showAvatarModal && (
        <AvatarCustomizerModal
          avatar={avatar}
          playerName={playerName}
          onChangePlayerName={handleChangePlayerName}
          onChangeAvatar={handleChangeAvatar}
          onClose={() => setShowAvatarModal(false)}
        />
      )}

      {showCommunityModal && (
        <CommunityHubModal
          playerName={playerName}
          avatar={avatar}
          initialMapId={selectedMapId}
          globalMessages={globalChatMessages}
          onEnsureChatConnected={handleEnsureGlobalChatConnected}
          onSendGlobalChat={handleSendGlobalChat}
          onClose={() => setShowCommunityModal(false)}
        />
      )}

      {showShareModal && (
        <ShareGameModal
          language={settings.language}
          roomCode={lobbyState?.roomCode}
          matchSummaryText={shareSummaryText}
          onOpenTrailer={() => {
            audioEngine.unlock();
            setShowTrailerModal(true);
          }}
          onClose={() => {
            setShowShareModal(false);
            setShareSummaryText(undefined);
          }}
        />
      )}

      {showSettingsModal && (
        <SettingsModal
          settings={settings}
          onChange={handleUpdateSettings}
          onReplayTutorial={() => setShowTutorialModal(true)}
          onClose={() => setShowSettingsModal(false)}
        />
      )}

      {showTutorialModal && (
        <OnboardingTutorialModal
          language={settings.language}
          onFinish={handleFinishTutorial}
        />
      )}

      {showTrailerModal && (
        <GameplayTrailerModal onClose={() => setShowTrailerModal(false)} />
      )}

      {showMemoriesModal && (
        <OldTrivandrumAlbumModal
          unlockedMemories={unlockedMemories}
          initialPhotoId={memoriesInitialPhotoId}
          onClose={handleCloseMemories}
        />
      )}

      {(bootLoading || matchLoading) && (
        <LoadingScreen
          language={settings.language}
          progress={bootLoading ? bootProgress : matchLoadProgress}
          mapTitle={matchLoading ? activeMap.name : undefined}
        />
      )}

      <OfflineIndicator language={settings.language} />
    </main>
  );
}
