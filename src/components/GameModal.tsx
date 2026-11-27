import React from 'react';
import { getCopy } from '../game/i18n';
import { ACHIEVEMENT_CATALOG } from '../game/leaderboard';
import { KERALA_MAPS, getResolvedMap } from '../game/maps';
import type { AppLanguage } from '../game/settings';
import { PlayerRole, PooramLevelId, RoundResult } from '../game/types';

interface GameModalProps {
  mode: 'PAUSED' | 'ROUND_SUMMARY' | 'GAME_OVER';
  language?: AppLanguage;
  mapId: string;
  pooramLevel?: PooramLevelId;
  playerRole: PlayerRole;
  isMultiplayer: boolean;
  result: RoundResult | null;
  leaderboardRank?: number | null;
  newlyUnlockedAchievements?: string[];
  onResume?: () => void;
  onRestart?: () => void;
  onNextMap?: () => void;
  onOpenSettings?: () => void;
  onOpenLeaderboard?: () => void;
  onOpenGuide?: () => void;
  onOpenShare?: (summaryText?: string) => void;
  onOpenMemories?: () => void;
  memoriesUnlockedCount?: number;
  memoriesTotalCount?: number;
  onReturnLobby?: () => void;
  onReturnTitle: () => void;
}

export const GameModal: React.FC<GameModalProps> = ({
  mode,
  language = 'en',
  mapId,
  pooramLevel = 1,
  playerRole,
  isMultiplayer,
  result,
  leaderboardRank = null,
  newlyUnlockedAchievements = [],
  onResume,
  onRestart,
  onNextMap,
  onOpenSettings,
  onOpenLeaderboard,
  onOpenGuide,
  onOpenShare,
  onOpenMemories,
  memoriesUnlockedCount = 0,
  memoriesTotalCount = 5,
  onReturnLobby,
  onReturnTitle,
}) => {
  const copy = getCopy(language);
  const mapIndex = KERALA_MAPS.findIndex((m) => m.id === mapId);
  const currentMap = getResolvedMap(mapId, result?.pooramLevel ?? pooramLevel);
  const hasNextMap = mapIndex >= 0 && mapIndex < KERALA_MAPS.length - 1;

  const isVictory = mode === 'ROUND_SUMMARY';

  const resolvedGameMode = result?.gameMode ?? currentMap.gameMode ?? 'CLASSIC_LAMPS';

  const summaryHeadline = result
    ? resolvedGameMode === 'FREEZE_TAG'
      ? result.victory
        ? result.playerRole === 'SEEKER'
          ? 'All Hiders Frozen!'
          : 'Hiders Escaped for 4:00!'
        : result.playerRole === 'SEEKER'
          ? 'Hiders Survived 4:00'
          : 'All Hiders Frozen / Eliminated'
      : resolvedGameMode === 'FLAG_HOIST'
        ? result.victory
          ? result.playerRole === 'SEEKER'
            ? 'Flag Defended for 4:00!'
            : 'Trivandrum Flag Hoisted!'
          : result.playerRole === 'SEEKER'
            ? 'Trivandrum Flag Was Hoisted'
            : 'Stopped Before Hoist'
        : resolvedGameMode === 'BOX_HUNT'
          ? result.victory
            ? result.playerRole === 'SEEKER'
              ? 'Hidden Boxes Protected!'
              : 'All 4 Boxes Found!'
            : result.playerRole === 'SEEKER'
              ? 'Hiders Found All 4 Boxes'
              : 'Time Expired / Caught'
          : resolvedGameMode === 'HIDE_SURVIVAL'
            ? result.victory
              ? result.playerRole === 'SEEKER'
                ? 'All Kollam Hiders Caught!'
                : result.reason?.includes('Jetty')
                  ? 'Ashtamudi Jetty Escape!'
                  : '2:45 Survived in Kollam!'
              : result.playerRole === 'SEEKER'
                ? 'Kollam Hiders Escaped'
                : 'Caught in Kollam Port'
            : result.victory
              ? result.playerRole === 'SEEKER'
                ? 'Kandu! Seekers Win'
                : result.isMultiplayer
                  ? 'Thottu! Hiders Win'
                  : 'Thottu! Home Base Tagged'
              : result.playerRole === 'SEEKER'
                ? 'Hiders Escaped'
                : 'Tagged by Seekers'
    : '';

  const roleChallenges = result
    ? currentMap.challenges.filter((ch) => ch.role === result.playerRole)
    : [];

  return (
    <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/75 p-4">
      <div className="w-full max-w-md max-h-[92vh] overflow-y-auto rounded-xl bg-[#211913] border border-amber-200/15 p-6 md:p-7 text-[#F6EFE4] shadow-2xl">
        {mode === 'PAUSED' && (
          <div className="flex flex-col gap-5">
            <div>
              <p className="text-xs text-[#A89F8F] mb-1">
                {currentMap.name} · {currentMap.malayalamSubtitle}
              </p>
              <h2 className="font-display text-2xl font-bold">
                {isMultiplayer ? copy.pauseTitleMulti : copy.pauseTitleSolo}
              </h2>
            </div>

            {playerRole === 'HIDER' ? (
              <div className="text-xs text-[#D6C7B2] space-y-1.5 border-t border-b border-white/10 py-3.5">
                <p>WASD / Arrows / Virtual Joystick — Move across the compound</p>
                <p>Shift / Sneak Button — Sneak silently past roosters and dry palm fronds</p>
                <p>Space / E / Action Button — Unfreeze teammates, hide in cover, or hoist the Trivandrum Flag</p>
                <p>Click / F / Pebble Button — Toss a pebble to lure seekers away</p>
                <p>Freeze Tag (Venice of the East) — Touch frozen Hiders to free them; 3rd freeze eliminates you!</p>
              </div>
            ) : (
              <div className="text-xs text-[#D6C7B2] space-y-1.5 border-t border-b border-white/10 py-3.5">
                <p>WASD / Arrows / Virtual Joystick — Sweep the compound with your lantern</p>
                <p>Space / E / Click / Freeze Button — Freeze/tag hiders, check cover, or catch flag (up to 2x in Trivandrum)</p>
                <p>Watch for noise rings, hiding spots, rescued hiders, and weather visibility shifts</p>
              </div>
            )}

            <div className="flex flex-col sm:flex-row flex-wrap gap-2.5">
              {onResume && (
                <button
                  type="button"
                  onClick={onResume}
                  className="flex-1 min-h-[44px] px-4 py-2.5 rounded-lg bg-[#E09F3E] hover:bg-[#F59E0B] text-[#111914] text-sm font-bold cursor-pointer whitespace-nowrap"
                >
                  {copy.resume}
                </button>
              )}
              {onOpenSettings && (
                <button
                  type="button"
                  onClick={onOpenSettings}
                  className="min-h-[44px] px-4 py-2.5 rounded-lg bg-[#2C2118] border border-[#E89B3C]/45 hover:border-[#F5B041] text-[#FDE68A] text-sm font-semibold cursor-pointer whitespace-nowrap"
                >
                  {copy.settings}
                </button>
              )}
              {onOpenGuide && (
                <button
                  type="button"
                  onClick={onOpenGuide}
                  className="min-h-[44px] px-4 py-2.5 rounded-lg bg-[#2C2118] border border-[#E89B3C]/45 hover:border-[#F5B041] text-[#FDE68A] text-sm font-semibold cursor-pointer whitespace-nowrap"
                >
                  Controls &amp; Guide
                </button>
              )}
              {onOpenMemories && (
                <button
                  type="button"
                  onClick={onOpenMemories}
                  className="min-h-[44px] px-4 py-2.5 rounded-lg bg-[#2C2118] border border-[#E89B3C]/45 hover:border-[#F5B041] text-[#FDE68A] text-sm font-semibold cursor-pointer whitespace-nowrap tabular-nums"
                >
                  Old Trivandrum ({memoriesUnlockedCount}/{memoriesTotalCount})
                </button>
              )}
              {!isMultiplayer && onRestart && (
                <button
                  type="button"
                  onClick={onRestart}
                  className="min-h-[44px] px-4 py-2.5 rounded-lg bg-white/10 hover:bg-white/15 text-sm font-semibold cursor-pointer whitespace-nowrap"
                >
                  {copy.restart}
                </button>
              )}
              <button
                type="button"
                onClick={onReturnTitle}
                className="min-h-[44px] px-4 py-2.5 rounded-lg bg-white/5 hover:bg-white/10 text-sm font-medium text-[#D6C7B2] cursor-pointer whitespace-nowrap"
              >
                {isMultiplayer ? copy.leaveRoom : copy.mapSelect}
              </button>
            </div>
          </div>
        )}

        {(mode === 'ROUND_SUMMARY' || mode === 'GAME_OVER') && result && (
          <div className="flex flex-col gap-4">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p
                  className={`text-xs font-semibold mb-1 ${
                    isVictory ? 'text-emerald-400' : 'text-red-400'
                  }`}
                >
                  {summaryHeadline}
                </p>
                <h2 className="font-display text-2xl font-bold">{result.mapName}</h2>
                {result.reason && (
                  <p className="text-xs text-[#D6C7B2] mt-1.5">{result.reason}</p>
                )}
              </div>

              {result.victory && (
                <div
                  className="flex items-center gap-1 pt-1 shrink-0"
                  aria-label={`${result.starsEarned} of ${result.tasksTotal} tasks complete`}
                >
                  {Array.from({ length: result.tasksTotal }).map((_, idx) => (
                    <svg
                      key={idx}
                      viewBox="0 0 16 16"
                      className={`w-4 h-4 ${idx < result.starsEarned ? 'text-[#FBBF24]' : 'text-white/15'}`}
                      fill="currentColor"
                    >
                      <path d="M8 1.3l2 4.2 4.6.6-3.3 3.2.8 4.6L8 11.7l-4.1 2.2.8-4.6L1.4 6.1 6 5.5z" />
                    </svg>
                  ))}
                </div>
              )}
            </div>

            {leaderboardRank !== null && (
              <div className="px-3.5 py-2 rounded-lg bg-amber-500/12 border border-amber-400/35 text-xs text-amber-200 tabular-nums">
                New Local Record · Ranked <strong>#{leaderboardRank}</strong> on {result.mapName}
              </div>
            )}

            {newlyUnlockedAchievements.length > 0 && (
              <div className="px-3.5 py-2 rounded-lg bg-emerald-500/12 border border-emerald-400/35 text-xs text-emerald-200 space-y-0.5">
                <div className="font-semibold">Achievement Unlocked</div>
                {newlyUnlockedAchievements.map((id) => {
                  const def = ACHIEVEMENT_CATALOG.find((a) => a.id === id);
                  return (
                    <div key={id} className="text-emerald-100">
                      {def?.title ?? id}
                    </div>
                  );
                })}
              </div>
            )}

            <div className="grid grid-cols-3 gap-3 py-3 border-t border-b border-white/10 text-center">
              <div>
                <div className="text-xs text-[#A89F8F]">Time</div>
                <div className="font-mono text-base font-semibold tabular-nums mt-0.5">
                  {result.elapsedTime.toFixed(1)}s
                </div>
              </div>
              <div>
                <div className="text-xs text-[#A89F8F]">
                  {resolvedGameMode === 'FREEZE_TAG' ? 'Out / Frozen' : 'Hiders Caught'}
                </div>
                <div className="font-mono text-base font-semibold tabular-nums mt-0.5">
                  {resolvedGameMode === 'FREEZE_TAG'
                    ? `${result.eliminatedCount ?? 0} Out · ${result.frozenHidersCount ?? 0} Frz`
                    : `${result.hidersCaught}/${result.hidersTotal}`}
                </div>
              </div>
              <div>
                <div className="text-xs text-[#A89F8F]">
                  {resolvedGameMode === 'FREEZE_TAG'
                    ? result.playerRole === 'HIDER'
                      ? 'Rescued'
                      : 'Spots Used'
                    : resolvedGameMode === 'BOX_HUNT'
                      ? 'Boxes Found'
                      : resolvedGameMode === 'FLAG_HOIST'
                        ? 'Trivandrum Flag'
                        : resolvedGameMode === 'HIDE_SURVIVAL'
                          ? 'Spots Used'
                          : 'Lamps Lit'}
                </div>
                <div className="font-mono text-base font-semibold tabular-nums mt-0.5">
                  {resolvedGameMode === 'FREEZE_TAG'
                    ? result.playerRole === 'HIDER'
                      ? `${result.rescuesCount ?? 0}`
                      : `${result.uniqueHidingSpotsUsed}`
                    : resolvedGameMode === 'BOX_HUNT'
                      ? `${result.boxesFound ?? 0}/${result.boxesTotal ?? 4}`
                      : resolvedGameMode === 'FLAG_HOIST'
                        ? result.flagHoisted
                          ? `Hoisted (${result.flagCatchesUsed ?? 0}/2)`
                          : `Stopped (${result.flagCatchesUsed ?? 0}/2)`
                        : resolvedGameMode === 'HIDE_SURVIVAL'
                          ? `${result.uniqueHidingSpotsUsed}`
                          : `${result.checkpointsLit}/${result.checkpointsTotal}`}
                </div>
              </div>
            </div>

            {/* Map-Specific Role Tasks Breakdown */}
            {roleChallenges.length > 0 && (
              <div className="space-y-1.5">
                <div className="text-xs font-semibold text-[#A89F8F]">
                  {result.playerRole === 'SEEKER' ? 'Seeker Map Tasks' : 'Compound Map Tasks'}
                </div>
                {roleChallenges.map((ch) => {
                  const done = result.completedChallengeIds.includes(ch.id);
                  return (
                    <div key={ch.id} className="flex items-center justify-between gap-2 text-xs">
                      <span className={done ? 'text-[#F4EDE0]' : 'text-[#A89F8F]'}>{ch.label}</span>
                      <span className={done ? 'text-emerald-400 font-semibold' : 'text-white/35'}>
                        {done ? 'Complete' : 'Incomplete'}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="flex flex-col sm:flex-row flex-wrap gap-2.5 pt-1">
              {result.isMultiplayer ? (
                <>
                  {onReturnLobby && (
                    <button
                      type="button"
                      onClick={onReturnLobby}
                      className="flex-1 px-4 py-2.5 rounded-lg bg-[#E09F3E] hover:bg-[#F59E0B] text-[#111914] text-sm font-bold cursor-pointer whitespace-nowrap"
                    >
                      Back to Lobby
                    </button>
                  )}
                  {onOpenLeaderboard && (
                    <button
                      type="button"
                      onClick={onOpenLeaderboard}
                      className="px-4 py-2.5 rounded-lg bg-white/10 hover:bg-white/15 text-sm font-semibold cursor-pointer whitespace-nowrap"
                    >
                      Leaderboard
                    </button>
                  )}
                  {onOpenShare && (
                    <button
                      type="button"
                      onClick={() =>
                        onOpenShare(
                          `I just finished ${result.mapName} (${summaryHeadline}) in ${result.elapsedTime.toFixed(1)}s in Kalikkalam!`,
                        )
                      }
                      className="px-4 py-2.5 rounded-lg bg-[#2C2118] border border-[#E89B3C]/45 hover:border-[#F5B041] text-[#FDE68A] text-sm font-semibold cursor-pointer whitespace-nowrap"
                    >
                      Share Game
                    </button>
                  )}
                  {onOpenMemories && (
                    <button
                      type="button"
                      onClick={onOpenMemories}
                      className="px-4 py-2.5 rounded-lg bg-[#2C2118] border border-[#E89B3C]/45 hover:border-[#F5B041] text-[#FDE68A] text-sm font-semibold cursor-pointer whitespace-nowrap tabular-nums"
                    >
                      Photos ({memoriesUnlockedCount}/{memoriesTotalCount})
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={onReturnTitle}
                    className="px-4 py-2.5 rounded-lg bg-white/5 hover:bg-white/10 text-sm font-medium text-[#D6C7B2] cursor-pointer whitespace-nowrap"
                  >
                    Leave Room
                  </button>
                </>
              ) : (
                <>
                  {isVictory && hasNextMap && onNextMap && (
                    <button
                      type="button"
                      onClick={onNextMap}
                      className="flex-1 px-4 py-2.5 rounded-lg bg-[#E09F3E] hover:bg-[#F59E0B] text-[#111914] text-sm font-bold cursor-pointer whitespace-nowrap"
                    >
                      Next Map
                    </button>
                  )}
                  {onRestart && (
                    <button
                      type="button"
                      onClick={onRestart}
                      className={`px-4 py-2.5 rounded-lg text-sm font-bold cursor-pointer whitespace-nowrap ${
                        !isVictory || !hasNextMap
                          ? 'flex-1 bg-[#E09F3E] hover:bg-[#F59E0B] text-[#111914]'
                          : 'bg-white/10 hover:bg-white/15 text-[#F4EDE0]'
                      }`}
                    >
                      Play Again
                    </button>
                  )}
                  {onOpenLeaderboard && (
                    <button
                      type="button"
                      onClick={onOpenLeaderboard}
                      className="px-4 py-2.5 rounded-lg bg-white/10 hover:bg-white/15 text-sm font-semibold cursor-pointer whitespace-nowrap"
                    >
                      Leaderboard
                    </button>
                  )}
                  {onOpenShare && (
                    <button
                      type="button"
                      onClick={() =>
                        onOpenShare(
                          `I just finished ${result.mapName} (${summaryHeadline}) in ${result.elapsedTime.toFixed(1)}s in Kalikkalam!`,
                        )
                      }
                      className="px-4 py-2.5 rounded-lg bg-[#2C2118] border border-[#E89B3C]/45 hover:border-[#F5B041] text-[#FDE68A] text-sm font-semibold cursor-pointer whitespace-nowrap"
                    >
                      Share Game
                    </button>
                  )}
                  {onOpenMemories && (
                    <button
                      type="button"
                      onClick={onOpenMemories}
                      className="px-4 py-2.5 rounded-lg bg-[#2C2118] border border-[#E89B3C]/45 hover:border-[#F5B041] text-[#FDE68A] text-sm font-semibold cursor-pointer whitespace-nowrap tabular-nums"
                    >
                      Photos ({memoriesUnlockedCount}/{memoriesTotalCount})
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={onReturnTitle}
                    className="px-4 py-2.5 rounded-lg bg-white/5 hover:bg-white/10 text-sm font-medium text-[#D6C7B2] cursor-pointer whitespace-nowrap"
                  >
                    Map Select
                  </button>
                </>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
