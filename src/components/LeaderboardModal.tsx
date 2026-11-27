import React, { useMemo, useState } from 'react';
import {
  ACHIEVEMENT_CATALOG,
  clearLocalLeaderboard,
  getAllPlayerAchievements,
  getMapLeaderboard,
} from '../game/leaderboard';
import { KERALA_MAPS } from '../game/maps';

interface LeaderboardModalProps {
  initialMapId: string;
  activePlayerName: string;
  onClose: () => void;
}

export const LeaderboardModal: React.FC<LeaderboardModalProps> = ({
  initialMapId,
  activePlayerName,
  onClose,
}) => {
  const [view, setView] = useState<'TIMES' | 'ACHIEVEMENTS'>('TIMES');
  const [selectedMapId, setSelectedMapId] = useState<string>(initialMapId);
  const [selectedPlayer, setSelectedPlayer] = useState<string>(activePlayerName.trim() || 'Player');
  const [confirmClear, setConfirmClear] = useState(false);
  const [refreshTick, setRefreshTick] = useState(0);

  const entries = useMemo(
    () => getMapLeaderboard(selectedMapId),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [selectedMapId, refreshTick],
  );

  const allPlayers = useMemo(
    () => getAllPlayerAchievements(),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [refreshTick],
  );

  const currentPlayerRecord = useMemo(() => {
    const target = selectedPlayer.trim().toLowerCase();
    return (
      allPlayers.find((p) => p.playerName.trim().toLowerCase() === target) ??
      allPlayers[0] ??
      null
    );
  }, [allPlayers, selectedPlayer]);

  const selectedMap = KERALA_MAPS.find((m) => m.id === selectedMapId) ?? KERALA_MAPS[0];

  const handleReset = () => {
    if (!confirmClear) {
      setConfirmClear(true);
      return;
    }
    clearLocalLeaderboard();
    setConfirmClear(false);
    setRefreshTick((t) => t + 1);
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/80 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Compound Leaderboard and Achievements"
    >
      <div className="w-full max-w-3xl max-h-[90vh] flex flex-col rounded-xl bg-[#211913] border border-amber-200/15 text-[#F6EFE4] shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-4 px-6 py-4 border-b border-amber-200/12">
          <div>
            <p className="text-xs text-[#B8A895]">Kalikkalam Records · Top 10 Fastest Runs</p>
            <h2 className="font-display text-2xl font-bold tracking-tight">
              Compound Leaderboard
            </h2>
          </div>

          <div className="flex items-center gap-2.5">
            <div className="inline-flex items-center p-1 bg-[#17110C] border border-amber-200/12 rounded-lg">
              <button
                type="button"
                onClick={() => setView('TIMES')}
                className={`px-3.5 py-1.5 text-xs font-semibold rounded-md cursor-pointer whitespace-nowrap ${
                  view === 'TIMES'
                    ? 'bg-[#E09F3E] text-[#111914]'
                    : 'text-[#C8BCA9] hover:text-[#F4EDE0]'
                }`}
              >
                Top 10 Times
              </button>
              <button
                type="button"
                onClick={() => setView('ACHIEVEMENTS')}
                className={`px-3.5 py-1.5 text-xs font-semibold rounded-md cursor-pointer whitespace-nowrap ${
                  view === 'ACHIEVEMENTS'
                    ? 'bg-[#E09F3E] text-[#111914]'
                    : 'text-[#C8BCA9] hover:text-[#F4EDE0]'
                }`}
              >
                Player Achievements
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              Close
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {view === 'TIMES' ? (
            <>
              {/* Map Filter Tabs */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="inline-flex flex-wrap items-center p-1 bg-[#17110C] border border-amber-200/12 rounded-lg gap-1">
                  {KERALA_MAPS.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setSelectedMapId(m.id)}
                      className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer whitespace-nowrap ${
                        selectedMapId === m.id
                          ? 'bg-white/15 text-[#F4EDE0]'
                          : 'text-[#A89F8F] hover:text-[#F4EDE0]'
                      }`}
                    >
                      0{m.index}. {m.name}
                    </button>
                  ))}
                </div>

                <span className="text-xs text-[#A89F8F] tabular-nums">
                  Par Time: {selectedMap.parTimeSeconds}s
                </span>
              </div>

              {/* Top 10 Table */}
              {entries.length === 0 ? (
                <div className="rounded-lg border border-white/10 bg-[#16100C] p-8 text-center">
                  <p className="text-sm font-medium text-[#D6C7B2]">
                    No winning runs recorded yet for {selectedMap.name}.
                  </p>
                  <p className="text-xs text-[#A89F8F] mt-1">
                    Win a Solo or Multiplayer round on this compound to claim Rank #1.
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto rounded-lg border border-white/10 bg-[#16100C]">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-white/10 text-[#A89F8F]">
                        <th className="py-2.5 px-3 font-medium">Rank</th>
                        <th className="py-2.5 px-3 font-medium">Player</th>
                        <th className="py-2.5 px-3 font-medium">Role</th>
                        <th className="py-2.5 px-3 font-medium">Mode</th>
                        <th className="py-2.5 px-3 font-medium">Tasks</th>
                        <th className="py-2.5 px-3 font-medium text-right">Time</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/8 tabular-nums">
                      {entries.map((entry, idx) => (
                        <tr key={entry.id} className="hover:bg-white/4">
                          <td className="py-2.5 px-3 font-mono font-semibold text-[#E09F3E]">
                            #{idx + 1}
                          </td>
                          <td className="py-2.5 px-3 font-semibold text-[#F4EDE0] max-w-[160px] truncate">
                            {entry.playerName}
                          </td>
                          <td
                            className={`py-2.5 px-3 font-medium ${
                              entry.role === 'SEEKER' ? 'text-amber-300' : 'text-emerald-400'
                            }`}
                          >
                            {entry.role === 'SEEKER' ? 'Seeker' : 'Hider'}
                          </td>
                          <td className="py-2.5 px-3 text-[#C8BCA9]">
                            {entry.mode === 'MULTIPLAYER' ? 'Multi' : 'Solo'} ·{' '}
                            {entry.difficulty === 'MONSOON' ? 'Monsoon' : 'Dusk'}
                          </td>
                          <td className="py-2.5 px-3 font-mono text-[#D6C7B2]">
                            {entry.starsEarned}/{entry.tasksTotal}
                          </td>
                          <td className="py-2.5 px-3 font-mono font-semibold text-right text-[#F4EDE0]">
                            {entry.timeSeconds.toFixed(2)}s
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          ) : (
            <div className="space-y-5">
              {/* Player Selector */}
              {allPlayers.length > 0 && (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs text-[#A89F8F]">Tracked Players:</span>
                  <div className="inline-flex flex-wrap items-center p-1 bg-[#17110C] border border-amber-200/12 rounded-lg gap-1">
                    {allPlayers.map((p) => (
                      <button
                        key={p.playerName}
                        type="button"
                        onClick={() => setSelectedPlayer(p.playerName)}
                        className={`px-3 py-1 text-xs font-semibold rounded-md cursor-pointer whitespace-nowrap ${
                          currentPlayerRecord?.playerName === p.playerName
                            ? 'bg-white/15 text-[#F4EDE0]'
                            : 'text-[#A89F8F] hover:text-[#F4EDE0]'
                        }`}
                      >
                        {p.playerName}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Player Summary Strip */}
              {currentPlayerRecord ? (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 py-3.5 px-4 rounded-lg border border-white/10 bg-[#16100C] tabular-nums">
                  <div>
                    <div className="text-xs text-[#A89F8F]">Player</div>
                    <div className="text-sm font-semibold text-[#F4EDE0] truncate mt-0.5">
                      {currentPlayerRecord.playerName}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-[#A89F8F]">Wins / Matches</div>
                    <div className="font-mono text-sm font-semibold mt-0.5">
                      {currentPlayerRecord.wins} / {currentPlayerRecord.matchesPlayed}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-[#A89F8F]">Tasks Completed</div>
                    <div className="font-mono text-sm font-semibold text-[#FBBF24] mt-0.5">
                      {currentPlayerRecord.totalStars}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-[#A89F8F]">Achievements</div>
                    <div className="font-mono text-sm font-semibold text-emerald-400 mt-0.5">
                      {currentPlayerRecord.unlockedAchievements.length}/{ACHIEVEMENT_CATALOG.length}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="rounded-lg border border-white/10 bg-[#16100C] p-5 text-xs text-[#C8BCA9]">
                  Complete a Solo or Multiplayer match to start tracking individual player achievements.
                </div>
              )}

              {/* Best Times Per Map for Selected Player */}
              {currentPlayerRecord && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs tabular-nums">
                  {KERALA_MAPS.map((m) => {
                    const best = currentPlayerRecord.bestTimeByMap[m.id];
                    return (
                      <div
                        key={m.id}
                        className="px-3.5 py-2.5 rounded-lg border border-white/10 bg-[#16100C] flex items-center justify-between"
                      >
                        <span className="text-[#C8BCA9] truncate">{m.name}</span>
                        <span className="font-mono font-semibold text-[#F4EDE0]">
                          {best != null ? `${best.toFixed(1)}s` : '—'}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Achievement Checklist */}
              <div className="divide-y divide-white/8 rounded-lg border border-white/10 bg-[#16100C]">
                {ACHIEVEMENT_CATALOG.map((ach) => {
                  const unlocked =
                    currentPlayerRecord?.unlockedAchievements.includes(ach.id) ?? false;
                  return (
                    <div
                      key={ach.id}
                      className="flex items-center justify-between gap-4 px-4 py-3 text-xs"
                    >
                      <div>
                        <div
                          className={`font-semibold ${
                            unlocked ? 'text-[#F4EDE0]' : 'text-[#A89F8F]'
                          }`}
                        >
                          {ach.title}
                        </div>
                        <div className="text-[#8E8677] mt-0.5">{ach.description}</div>
                      </div>
                      <span
                        className={`font-semibold shrink-0 ${
                          unlocked ? 'text-emerald-400' : 'text-white/30'
                        }`}
                      >
                        {unlocked ? 'Unlocked' : 'Locked'}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-4 px-6 py-3.5 border-t border-white/10 text-xs text-[#A89F8F]">
          <span>Stored locally on this browser per map and player name.</span>
          <button
            type="button"
            onClick={handleReset}
            className="text-xs font-medium text-red-400 hover:text-red-300 cursor-pointer whitespace-nowrap"
          >
            {confirmClear ? 'Click again to confirm reset' : 'Clear Local Records'}
          </button>
        </div>
      </div>
    </div>
  );
};
