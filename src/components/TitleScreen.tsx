import React, { useEffect, useState } from 'react';
import { AVATAR_GENDERS, AVATAR_PRESETS } from '../game/avatar';
import { getCopy } from '../game/i18n';
import { KERALA_MAPS, getResolvedMap } from '../game/maps';
import { fetchOpenRooms } from '../game/multiplayerClient';
import { RoomSummary } from '../game/protocol';
import type { AppLanguage } from '../game/settings';
import { getHostedGameUrl, isStandaloneMode, resolveAssetUrl } from '../game/shareGame';
import {
  AvatarConfig,
  Difficulty,
  MapProgress,
  PlayMode,
  PlayerRole,
  SeekerCountOption,
} from '../game/types';
import { AvatarPreview } from './AvatarPreview';
import { PWAInstallButton } from './PWAInstallButton';

interface TitleScreenProps {
  playMode: PlayMode;
  onSelectPlayMode: (m: PlayMode) => void;
  playerName: string;
  onChangePlayerName: (name: string) => void;
  avatar: AvatarConfig;
  selectedRole: PlayerRole;
  onSelectRole: (r: PlayerRole) => void;
  seekerCount: SeekerCountOption;
  onSelectSeekerCount: (c: SeekerCountOption) => void;
  selectedMapId: string;
  onSelectMap: (id: string) => void;
  difficulty: Difficulty;
  onSelectDifficulty: (d: Difficulty) => void;
  progress: Record<string, MapProgress>;
  lobbyError: string | null;
  initialRoomCode?: string;
  language: AppLanguage;
  muted: boolean;
  onToggleLanguage: () => void;
  onToggleMute: () => void;
  onOpenSettings: () => void;
  onOpenTutorial: () => void;
  onStartSolo: () => void;
  onCreateRoom: () => void;
  onJoinRoom: (code: string) => void;
  onOpenLeaderboard: () => void;
  onOpenAvatarCustomizer: () => void;
  onOpenCommunity: () => void;
  onOpenGuide: () => void;
  onOpenShare: () => void;
  onOpenMemories: () => void;
  onOpenTrailer: () => void;
  memoriesUnlockedCount: number;
  memoriesTotalCount: number;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  playMode,
  onSelectPlayMode,
  playerName,
  onChangePlayerName,
  avatar,
  selectedRole,
  onSelectRole,
  seekerCount,
  onSelectSeekerCount,
  selectedMapId,
  onSelectMap,
  difficulty,
  onSelectDifficulty,
  progress,
  lobbyError,
  initialRoomCode = '',
  language,
  muted,
  onToggleLanguage,
  onToggleMute,
  onOpenSettings,
  onOpenTutorial,
  onStartSolo,
  onCreateRoom,
  onJoinRoom,
  onOpenLeaderboard,
  onOpenAvatarCustomizer,
  onOpenCommunity,
  onOpenGuide,
  onOpenShare,
  onOpenMemories,
  onOpenTrailer,
  memoriesUnlockedCount,
  memoriesTotalCount,
}) => {
  const [roomCodeInput, setRoomCodeInput] = useState(initialRoomCode);
  const [openRooms, setOpenRooms] = useState<RoomSummary[]>([]);
  const copy = getCopy(language);
  const standalone = isStandaloneMode();
  const hostedUrl = getHostedGameUrl();
  const hasHostedUrl = Boolean(hostedUrl);
  const trailerDownloadHref = standalone
    ? hostedUrl
      ? `${hostedUrl}/api/export-trailer`
      : ''
    : '/api/export-trailer';

  useEffect(() => {
    if (playMode !== 'MULTIPLAYER') return;
    let active = true;
    const refresh = async () => {
      const list = await fetchOpenRooms();
      if (active) setOpenRooms(list);
    };
    refresh();
    const timer = window.setInterval(refresh, 4000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [playMode]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (document.querySelector('[role="dialog"]')) return;
      if (e.key === 'Enter' || e.key === ' ') {
        const tag = document.activeElement?.tagName;
        if (tag !== 'BUTTON' && tag !== 'INPUT' && tag !== 'TEXTAREA' && tag !== 'SELECT') {
          e.preventDefault();
          if (playMode === 'SOLO') onStartSolo();
          else onCreateRoom();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [playMode, onStartSolo, onCreateRoom]);

  const activeMap = getResolvedMap(selectedMapId);
  const activeRoleTasks = activeMap.challenges.filter((c) => c.role === selectedRole);
  const genderLabel = AVATAR_GENDERS.find((g) => g.id === avatar.gender)?.label ?? 'Neutral';
  const presetLabel = AVATAR_PRESETS.find((p) => p.id === avatar.preset)?.label ?? 'Tharavadu';

  return (
    <div className="relative w-full h-full overflow-y-auto overflow-x-hidden bg-[#120E0B] text-[#F5EFE6]">
      <img
        src={resolveAssetUrl('/src/assets/images/kuttikalam_heritage_hero_1795356519846.jpg')}
        alt="Historic Kerala laterite courtyard overlooking Ashtamudi backwaters and moored vallam canoe at twilight"
        referrerPolicy="no-referrer"
        className="fixed inset-0 w-full h-full object-cover object-right opacity-90 pointer-events-none"
      />
      <div
        className="fixed inset-0 pointer-events-none"
        style={{
          background:
            'linear-gradient(92deg, rgba(16,12,9,0.94) 0%, rgba(18,14,10,0.82) 44%, rgba(18,14,10,0.40) 76%, rgba(14,10,8,0.18) 100%)',
        }}
      />

      <div className="relative z-10 flex flex-col justify-between min-h-full w-full max-w-[1320px] mx-auto px-4 py-5 sm:px-6 md:px-12 md:py-9">
        <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-8 my-auto">
          {/* Left Column: Carnos Opening Lockup + Title Lockup + Mode / Role / Seeker Count / Start */}
          <div className="max-w-xl flex flex-col gap-4 sm:gap-5">
            <div className="flex flex-col gap-3">
              {/* Ornate Carnos Opening Emblem */}
              <div className="animate-carnos-reveal flex items-center gap-3 pb-1">
                <span className="h-[1px] w-7 sm:w-10 bg-gradient-to-r from-transparent to-[#F5B041]/80" aria-hidden="true" />
                <span className="font-carnos text-3xl sm:text-4xl tracking-[0.22em] uppercase bg-gradient-to-b from-[#FEF3C7] via-[#F5B041] to-[#B45309] bg-clip-text text-transparent drop-shadow-[0_3px_12px_rgba(245,158,11,0.35)] select-none">
                  carnos
                </span>
                <span className="h-[1px] flex-1 max-w-[140px] bg-gradient-to-r from-[#F5B041]/80 to-transparent" aria-hidden="true" />
              </div>

              <div className="flex items-center gap-3.5 sm:gap-4">
                <div className="relative w-16 h-16 sm:w-20 sm:h-20 md:w-[88px] md:h-[88px] rounded-2xl p-[3px] bg-gradient-to-br from-[#FBBF24] via-[#B45309] to-[#451A03] shadow-[0_10px_28px_rgba(0,0,0,0.65)] shrink-0">
                  <div className="w-full h-full rounded-[13px] overflow-hidden bg-[#1D120B] ring-1 ring-amber-200/30">
                    <img
                      src={resolveAssetUrl('/src/assets/images/kalikkalam_logo_crest_1795448872913.jpg')}
                      alt="Kalikkalam Kerala Heritage Crest"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover scale-105"
                    />
                  </div>
                </div>
                <div className="flex flex-col min-w-0">
                  <div className="flex items-baseline gap-2.5 flex-wrap">
                    <h1 className="font-display text-3xl sm:text-4xl md:text-[44px] font-bold tracking-tight text-[#F6EFE4] leading-none">
                      Kalikkalam
                    </h1>
                    <span className="font-display text-base sm:text-lg md:text-xl font-semibold text-[#F5B041] tracking-wide">
                      കളിക്കളം
                    </span>
                  </div>
                  <div className="mt-1.5 text-[11px] font-semibold tracking-[0.16em] uppercase text-[#D6C6B2]">
                    {copy.subtitleLine}
                  </div>
                </div>
              </div>

              <p className="text-xs sm:text-sm text-[#DDD0BE] leading-relaxed max-w-md">
                {copy.titleDescription}
              </p>
            </div>

            {/* Control Selectors: Avatar Identity + Guide + Settings + Language + Mode / Role / Seeker Count / Difficulty */}
            <div className="flex flex-col gap-3.5 max-w-lg">
              {/* Avatar Profile + Name + Quick Language & Mute */}
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={onOpenAvatarCustomizer}
                  title="Customize Avatar & Gender"
                  className="flex items-center gap-2.5 pr-3 pl-1.5 py-1.5 min-h-[44px] rounded-lg bg-[#211913]/95 border border-amber-200/15 hover:border-[#E89B3C] cursor-pointer shrink-0"
                >
                  <AvatarPreview avatar={avatar} size={34} />
                  <div className="text-left leading-tight">
                    <div className="text-[11px] font-semibold text-[#F6EFE4] whitespace-nowrap">
                      {copy.customizeAvatar}
                    </div>
                    <div className="text-[10px] text-[#B8A895] whitespace-nowrap">
                      {genderLabel} · {presetLabel}
                    </div>
                  </div>
                </button>
                <input
                  type="text"
                  value={playerName}
                  onChange={(e) => onChangePlayerName(e.target.value)}
                  placeholder="Player name"
                  maxLength={18}
                  aria-label="Player name"
                  className="px-3.5 min-h-[44px] rounded-lg bg-[#211913]/95 border border-amber-200/15 text-xs font-medium text-[#F6EFE4] placeholder:text-[#8F7F6E] focus:outline-none focus:border-[#E89B3C] w-32 sm:w-36"
                />
                <button
                  type="button"
                  onClick={onToggleLanguage}
                  aria-label="Switch language"
                  className="min-h-[44px] px-3 rounded-lg bg-[#241B14]/95 border border-amber-200/20 hover:border-[#F5B041] text-xs font-semibold text-[#FDE68A] cursor-pointer whitespace-nowrap shrink-0"
                >
                  {copy.languageLabel}
                </button>
                <button
                  type="button"
                  onClick={onToggleMute}
                  aria-label={muted ? 'Unmute audio' : 'Mute audio'}
                  className={`min-h-[44px] px-3 rounded-lg border text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0 ${
                    muted
                      ? 'bg-rose-500/15 border-rose-400/45 text-rose-200'
                      : 'bg-[#241B14]/95 border-amber-200/15 hover:border-[#E89B3C] text-[#F6EFE4]'
                  }`}
                >
                  {muted ? copy.hudMuted : copy.hudSound}
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={onOpenTutorial}
                  className="min-h-[44px] px-3.5 py-2 rounded-lg bg-emerald-500/18 border border-emerald-400/50 hover:border-emerald-300 text-xs font-semibold text-emerald-200 cursor-pointer whitespace-nowrap shrink-0"
                >
                  {copy.quickTutorial}
                </button>
                <button
                  type="button"
                  onClick={onOpenSettings}
                  className="min-h-[44px] px-3.5 py-2 rounded-lg bg-[#2A1E15]/95 border border-[#E89B3C]/50 hover:border-[#F5B041] text-xs font-semibold text-[#FDE68A] cursor-pointer whitespace-nowrap shrink-0"
                >
                  {copy.settings}
                </button>
                <button
                  type="button"
                  onClick={onOpenGuide}
                  className="min-h-[44px] px-3.5 py-2 rounded-lg bg-[#2A1E15]/95 border border-[#E89B3C]/50 hover:border-[#F5B041] text-xs font-semibold text-[#FDE68A] cursor-pointer whitespace-nowrap shrink-0"
                >
                  {copy.howToPlay}
                </button>
                <button
                  type="button"
                  onClick={onOpenLeaderboard}
                  className="min-h-[44px] px-3.5 py-2 rounded-lg bg-[#241B14]/95 border border-amber-200/15 hover:border-[#E89B3C] text-xs font-semibold text-[#F6EFE4] cursor-pointer whitespace-nowrap shrink-0"
                >
                  {copy.leaderboard}
                </button>
                <button
                  type="button"
                  onClick={onOpenCommunity}
                  className="min-h-[44px] px-3.5 py-2 rounded-lg bg-[#241B14]/95 border border-amber-200/15 hover:border-[#E89B3C] text-xs font-semibold text-[#F6EFE4] cursor-pointer whitespace-nowrap shrink-0"
                >
                  {copy.community}
                </button>
                <button
                  type="button"
                  onClick={onOpenShare}
                  className="min-h-[44px] px-3.5 py-2 rounded-lg bg-[#2A1E15]/95 border border-[#E89B3C]/50 hover:border-[#F5B041] text-xs font-semibold text-[#FDE68A] cursor-pointer whitespace-nowrap shrink-0 inline-flex items-center gap-1.5"
                >
                  <svg
                    viewBox="0 0 16 16"
                    className="w-3.5 h-3.5 text-[#F5B041] shrink-0"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.7"
                  >
                    <path
                      d="M8 2v8m0 0l-3-3m3 3l3-3M2.5 12.5h11"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                  {copy.downloadShare}
                </button>
                <PWAInstallButton language={language} compact />
                <button
                  type="button"
                  onClick={onOpenMemories}
                  className="min-h-[44px] px-3.5 py-2 rounded-lg bg-[#2A1E15]/95 border border-[#E89B3C]/50 hover:border-[#F5B041] text-xs font-semibold text-[#FDE68A] cursor-pointer whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 tabular-nums"
                >
                  <svg
                    viewBox="0 0 16 16"
                    className="w-3.5 h-3.5 text-[#F5B041] shrink-0"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.6"
                  >
                    <rect x="2" y="3" width="12" height="10" rx="1.5" />
                    <circle cx="5.5" cy="6.5" r="1.2" fill="currentColor" />
                    <path d="M3.5 11.5l3-3 2.5 2 2-2.5 2.5 3.5" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                  {copy.memoriesBtn} ({memoriesUnlockedCount}/{memoriesTotalCount})
                </button>
                <button
                  type="button"
                  onClick={onOpenTrailer}
                  className="min-h-[44px] px-3.5 py-2 rounded-lg bg-[#E09F3E]/20 border border-[#F5B041]/60 hover:bg-[#E09F3E]/30 hover:border-[#F5B041] text-xs font-semibold text-[#FEF3C7] cursor-pointer whitespace-nowrap shrink-0 inline-flex items-center gap-1.5"
                >
                  <svg
                    viewBox="0 0 16 16"
                    className="w-3.5 h-3.5 text-[#F5B041] shrink-0"
                    fill="currentColor"
                  >
                    <path d="M4.2 3.1a.6.6 0 0 1 .9-.52l7.6 4.4a.6.6 0 0 1 0 1.04l-7.6 4.4a.6.6 0 0 1-.9-.52V3.1z" />
                  </svg>
                  {copy.watchTrailer}
                </button>
                {trailerDownloadHref && (
                  <a
                    href={trailerDownloadHref}
                    download="Kalikkalam-Gameplay-Trailer.mp4"
                    className="min-h-[44px] px-3.5 py-2 rounded-lg bg-emerald-500/15 border border-emerald-400/45 hover:border-emerald-300 text-xs font-semibold text-emerald-200 cursor-pointer whitespace-nowrap shrink-0 inline-flex items-center gap-1.5"
                  >
                    <svg
                      viewBox="0 0 16 16"
                      className="w-3.5 h-3.5 shrink-0"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.7"
                    >
                      <path
                        d="M8 2v8m0 0l-3-3m3 3l3-3M2.5 12.5h11"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                    {copy.downloadTrailer}
                  </a>
                )}
              </div>

              {/* Row 1: Play Mode (Solo 1P vs Unlimited Multiplayer) */}
              <div className="flex flex-wrap items-center gap-3">
                <div
                  className="inline-flex items-center p-1 bg-[#211913]/95 border border-amber-200/12 rounded-lg"
                  role="group"
                  aria-label="Play Mode"
                >
                  <button
                    type="button"
                    onClick={() => {
                      onSelectPlayMode('SOLO');
                      if (seekerCount <= 0) onSelectSeekerCount(1);
                    }}
                    className={`px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      playMode === 'SOLO'
                        ? 'bg-[#E89B3C] text-[#1A130D]'
                        : 'text-[#D3C3AF] hover:text-[#F6EFE4]'
                    }`}
                  >
                    {copy.soloMode}
                  </button>
                  <button
                    type="button"
                    onClick={() => onSelectPlayMode('MULTIPLAYER')}
                    className={`px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      playMode === 'MULTIPLAYER'
                        ? 'bg-[#E89B3C] text-[#1A130D]'
                        : 'text-[#D3C3AF] hover:text-[#F6EFE4]'
                    }`}
                  >
                    {copy.multiplayerMode}
                  </button>
                </div>

                {/* Number of Seekers Selector (Unlimited / Custom) */}
                <div
                  className="inline-flex flex-wrap items-center gap-0.5 p-1 bg-[#211913]/95 border border-amber-200/12 rounded-lg"
                  role="group"
                  aria-label="Number of Seekers"
                >
                  {playMode === 'MULTIPLAYER' && (
                    <button
                      type="button"
                      onClick={() => onSelectSeekerCount(0)}
                      className={`px-2.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        seekerCount === 0
                          ? 'bg-[#D97706] text-[#111914]'
                          : 'text-[#C8BCA9] hover:text-[#F4EDE0]'
                      }`}
                    >
                      ∞ Seekers
                    </button>
                  )}
                  {[1, 2, 3].map((count) => (
                    <button
                      key={count}
                      type="button"
                      onClick={() => onSelectSeekerCount(count)}
                      className={`px-2.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        seekerCount === count
                          ? 'bg-[#D97706] text-[#111914]'
                          : 'text-[#C8BCA9] hover:text-[#F4EDE0]'
                      }`}
                    >
                      {count}S
                    </button>
                  ))}
                  <div className="flex items-center gap-0.5 pl-1 border-l border-white/10">
                    <button
                      type="button"
                      aria-label="Decrease seekers"
                      onClick={() =>
                        onSelectSeekerCount(
                          playMode === 'MULTIPLAYER'
                            ? Math.max(0, seekerCount - 1)
                            : Math.max(1, seekerCount - 1),
                        )
                      }
                      className="w-7 h-7 rounded bg-white/8 hover:bg-white/15 text-xs font-bold text-[#F4EDE0] cursor-pointer"
                    >
                      -
                    </button>
                    <span className="px-1.5 text-xs font-mono font-semibold text-[#F5B041] tabular-nums min-w-[26px] text-center">
                      {seekerCount <= 0 ? '∞' : seekerCount}
                    </span>
                    <button
                      type="button"
                      aria-label="Increase seekers"
                      onClick={() => onSelectSeekerCount(seekerCount <= 0 ? 1 : seekerCount + 1)}
                      className="w-7 h-7 rounded bg-white/8 hover:bg-white/15 text-xs font-bold text-[#F4EDE0] cursor-pointer"
                    >
                      +
                    </button>
                  </div>
                </div>
              </div>

              {/* Row 2: Role Selector (Hiding vs Seeking) & Difficulty */}
              <div className="flex flex-wrap items-center gap-3">
                <div
                  className="inline-flex items-center p-1 bg-[#1D1611]/95 border border-amber-200/12 rounded-lg"
                  role="group"
                  aria-label="Your Role"
                >
                  <button
                    type="button"
                    onClick={() => onSelectRole('HIDER')}
                    className={`px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      selectedRole === 'HIDER'
                        ? 'bg-emerald-500 text-[#120E0B]'
                        : 'text-[#C8BCA9] hover:text-[#F4EDE0]'
                    }`}
                  >
                    {copy.roleHiding}
                  </button>
                  <button
                    type="button"
                    onClick={() => onSelectRole('SEEKER')}
                    className={`px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      selectedRole === 'SEEKER'
                        ? 'bg-amber-400 text-[#120E0B]'
                        : 'text-[#C8BCA9] hover:text-[#F4EDE0]'
                    }`}
                  >
                    {copy.roleSeeking}
                  </button>
                </div>

                <div
                  className="inline-flex items-center p-1 bg-[#1D1611]/95 border border-amber-200/12 rounded-lg"
                  role="group"
                  aria-label="Difficulty"
                >
                  <button
                    type="button"
                    onClick={() => onSelectDifficulty('DUSK')}
                    className={`px-3 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      difficulty === 'DUSK'
                        ? 'bg-white/15 text-[#F4EDE0]'
                        : 'text-[#A89F8F] hover:text-[#F4EDE0]'
                    }`}
                  >
                    {copy.difficultyDusk}
                  </button>
                  <button
                    type="button"
                    onClick={() => onSelectDifficulty('MONSOON')}
                    className={`px-3 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      difficulty === 'MONSOON'
                        ? 'bg-white/15 text-[#F4EDE0]'
                        : 'text-[#A89F8F] hover:text-[#F4EDE0]'
                    }`}
                  >
                    {copy.difficultyMonsoon}
                  </button>
                </div>
              </div>

              {/* Action Area: Solo Start OR Multiplayer Room Create / Join */}
              {playMode === 'SOLO' ? (
                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <button
                    type="button"
                    onClick={onStartSolo}
                    className="px-7 py-3 bg-[#E09F3E] hover:bg-[#F59E0B] active:scale-[0.98] text-[#140F0B] font-bold text-sm rounded-lg transition-transform transition-colors shadow-lg cursor-pointer whitespace-nowrap shrink-0"
                  >
                    {copy.startSolo}
                  </button>
                  <span className="text-xs text-[#C8BCA9]">
                    {selectedRole === 'HIDER'
                      ? `Hiding against ${seekerCount <= 0 ? 'All Map' : seekerCount} AI ${seekerCount === 1 ? 'Seeker' : 'Seekers'}`
                      : `Seeking Hiders (${seekerCount <= 1 ? '1 Seeker' : `You + ${seekerCount - 1} AI Seekers`})`}
                  </span>
                </div>
              ) : (
                <div className="flex flex-col gap-3 pt-1">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      onClick={onCreateRoom}
                      className="px-5 py-2.5 bg-[#E09F3E] hover:bg-[#F59E0B] text-[#140F0B] font-bold text-sm rounded-lg cursor-pointer whitespace-nowrap shrink-0"
                    >
                      {copy.createRoom}
                    </button>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        value={roomCodeInput}
                        onChange={(e) => setRoomCodeInput(e.target.value.toUpperCase())}
                        placeholder="Room Code"
                        maxLength={12}
                        aria-label="Room code"
                        className="px-3 py-2.5 rounded-lg bg-[#1C1510]/95 border border-amber-200/15 text-sm font-mono text-[#F4EDE0] placeholder:text-[#7D7568] focus:outline-none focus:border-[#E09F3E] w-32"
                      />
                      <button
                        type="button"
                        onClick={() => roomCodeInput.trim() && onJoinRoom(roomCodeInput.trim())}
                        className="px-4 py-2.5 rounded-lg bg-white/12 hover:bg-white/20 text-sm font-semibold text-[#F4EDE0] cursor-pointer whitespace-nowrap shrink-0"
                      >
                        {copy.join}
                      </button>
                    </div>
                  </div>

                  {standalone && !hasHostedUrl && (
                    <p className="text-xs text-amber-200/90 leading-relaxed">
                      Running in offline standalone mode — 1 Player (Solo) works completely offline. Open the online game URL for live Multiplayer rooms.
                    </p>
                  )}

                  {lobbyError && (
                    <p className="text-xs text-red-400 font-medium">{lobbyError}</p>
                  )}

                  {openRooms.length > 0 && (
                    <div className="pt-1 space-y-1.5">
                      <div className="text-xs text-[#A89F8F]">Live Open Rooms</div>
                      <div className="flex flex-wrap gap-2">
                        {openRooms.slice(0, 4).map((r) => (
                          <button
                            key={r.code}
                            type="button"
                            disabled={r.inMatch || (r.maxPlayers !== null && r.playerCount >= r.maxPlayers)}
                            onClick={() => onJoinRoom(r.code)}
                            className="px-3 py-1.5 rounded-lg bg-[#1D1611] border border-amber-200/12 hover:border-[#E09F3E] disabled:opacity-45 text-left text-xs cursor-pointer tabular-nums"
                          >
                            <span className="font-mono font-semibold text-[#E09F3E]">{r.code}</span>
                            <span className="text-[#A89F8F]"> · {r.playerCount}/{r.maxPlayers ?? '∞'}</span>
                            <span className="text-[#C8BCA9]"> · {r.seekerCount === 0 ? '∞' : r.seekerCount}S</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Active Map Summary + Distinct Map Tasks Preview */}
            <div className="pt-2 border-t border-amber-200/12 max-w-lg space-y-2">
              <div className="flex flex-wrap items-center gap-2 text-xs text-[#B8A895]">
                <span className="text-[#F6EFE4] font-semibold">{activeMap.name}</span>
                <span aria-hidden="true">·</span>
                <span className="text-[#F5B041] font-medium">
                  {activeRoleTasks.length} {selectedRole === 'SEEKER' ? 'Seeker' : 'Hider'} Tasks
                </span>
                <span aria-hidden="true">·</span>
                <span>{activeMap.obstacles.length} Obstacles · {activeMap.hidingSpots.length} Spots</span>
                {activeMap.gameMode === 'FREEZE_TAG' && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="text-sky-300 font-medium">Freeze Tag · 4:00</span>
                  </>
                )}
                {activeMap.gameMode === 'BOX_HUNT' && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="text-emerald-300 font-medium">4-Box Hunt (2m + 3m)</span>
                  </>
                )}
                {activeMap.gameMode === 'FLAG_HOIST' && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="text-rose-300 font-medium">Flag Hoist · 4:00</span>
                  </>
                )}
                {activeMap.gameMode === 'HIDE_SURVIVAL' && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="text-sky-300 font-medium">No Lamps · 2:45 Survival</span>
                  </>
                )}
                <span aria-hidden="true">·</span>
                <span>Dynamic Rain &amp; Mist</span>
              </div>
              <p className="text-xs text-[#D8C9B5] leading-relaxed">{activeMap.summary}</p>
            </div>
          </div>

          {/* Right Column: 3 Kerala Compound Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-1 gap-3.5 w-full lg:w-[430px] shrink-0">
            {KERALA_MAPS.map((m) => {
              const isSelected = m.id === selectedMapId;
              const prog = progress[m.id];
              const stars = prog?.stars ?? 0;
              const lampsCount = m.collectibles.filter((c) => c.kind === 'LAMP_CHECKPOINT').length;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => onSelectMap(m.id)}
                  className={`group text-left flex items-stretch gap-3.5 p-2.5 rounded-xl border transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[#291F16]/95 border-[#E89B3C]'
                      : 'bg-[#1D1611]/90 border-amber-200/12 hover:border-amber-200/30'
                  }`}
                >
                  <div className="relative w-24 h-20 rounded-lg overflow-hidden shrink-0 bg-[#1B140E]">
                    <img
                      src={resolveAssetUrl(m.imagePath)}
                      alt={m.name}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-105"
                    />
                  </div>
                  <div className="flex flex-col justify-between py-0.5 min-w-0 flex-1">
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="font-display text-base font-semibold text-[#F4EDE0] truncate">
                          0{m.index}. {m.name}
                        </h3>
                        <div
                          className="flex items-center gap-0.5 shrink-0"
                          aria-label={`${stars} of 5 challenge stars`}
                        >
                          {[0, 1, 2, 3, 4].map((idx) => (
                            <svg
                              key={idx}
                              viewBox="0 0 16 16"
                              className={`w-3 h-3 ${idx < stars ? 'text-[#FBBF24]' : 'text-white/15'}`}
                              fill="currentColor"
                            >
                              <path d="M8 1.3l2 4.2 4.6.6-3.3 3.2.8 4.6L8 11.7l-4.1 2.2.8-4.6L1.4 6.1 6 5.5z" />
                            </svg>
                          ))}
                        </div>
                      </div>
                      <p className="text-xs text-[#A89F8F] truncate">{m.malayalamSubtitle}</p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#C8BCA9] tabular-nums">
                      {m.gameMode === 'FREEZE_TAG' ? (
                        <span className="text-sky-300 font-medium">Freeze Tag · 4:00</span>
                      ) : m.gameMode === 'BOX_HUNT' ? (
                        <span className="text-emerald-300 font-medium">4 Boxes · 2m + 3m</span>
                      ) : m.gameMode === 'FLAG_HOIST' ? (
                        <span className="text-rose-300 font-medium">Flag Hoist · 4:00</span>
                      ) : m.gameMode === 'HIDE_SURVIVAL' ? (
                        <span className="text-sky-300 font-medium">No Lamps · 2:45</span>
                      ) : (
                        <span>{lampsCount} Lamps</span>
                      )}
                      <span aria-hidden="true">·</span>
                      <span>{m.hidingSpots.length} Spots</span>
                      <span aria-hidden="true">·</span>
                      <span>Par {m.parTimeSeconds}s</span>
                      {prog?.bestTime != null && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-emerald-400">{prog.bestTime.toFixed(1)}s</span>
                        </>
                      )}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <div className="pt-4 border-t border-white/10 flex flex-wrap items-center justify-between gap-3 text-xs text-[#A89F8F]">
          <p>{copy.controlsHintLine}</p>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={onOpenShare}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#2A1E15] border border-[#E89B3C]/50 hover:border-[#F5B041] text-[#FDE68A] font-semibold transition-colors cursor-pointer whitespace-nowrap"
            >
              <svg viewBox="0 0 16 16" className="w-3.5 h-3.5 text-[#F5B041]" fill="none" stroke="currentColor" strokeWidth="1.6">
                <path d="M8 2v8m0 0l-3-3m3 3l3-3M2.5 12.5h11" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              Download 1-File Game (.html) &amp; Share
            </button>
            {trailerDownloadHref && (
              <a
                href={trailerDownloadHref}
                download="Kalikkalam-Gameplay-Trailer.mp4"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#241A13] border border-emerald-400/35 hover:border-emerald-300 text-emerald-200 font-medium transition-colors whitespace-nowrap"
              >
                <svg viewBox="0 0 16 16" className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="1.6">
                  <path d="M8 2v8m0 0l-3-3m3 3l3-3M2.5 12.5h11" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                Trailer (.mp4)
              </a>
            )}
            {!standalone && (
              <a
                href="/api/export-project"
                download="kalikkalam-project.zip"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#241A13] border border-amber-200/20 hover:border-[#E09F3E] text-[#D8C9B5] font-medium transition-colors whitespace-nowrap"
              >
                Source (.zip)
              </a>
            )}
            <span className="tabular-nums">∞ Hiders &amp; Seekers Supported</span>
          </div>
        </div>
      </div>
    </div>
  );
};
