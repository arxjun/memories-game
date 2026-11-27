import React, { useState } from 'react';
import { KERALA_MAPS, getResolvedMap } from '../game/maps';
import { LobbyStatePayload, RoomSettings } from '../game/protocol';
import { resolveAssetUrl, shareOrCopyGameLink } from '../game/shareGame';
import { PlayerRole, SeekerCountOption, TeamChatMessage } from '../game/types';
import { AvatarPreview } from './AvatarPreview';
import { TeamCommsPanel } from './TeamCommsPanel';

interface LobbyScreenProps {
  lobby: LobbyStatePayload;
  error: string | null;
  chatMessages: TeamChatMessage[];
  onSendChat: (text: string, kind: 'QUICK' | 'TEXT') => void;
  onSelectRole: (role: PlayerRole) => void;
  onUpdateSettings: (partial: Partial<RoomSettings>) => void;
  onStartMatch: () => void;
  onLeaveRoom: () => void;
  onOpenAvatarCustomizer: () => void;
  onOpenCommunity: () => void;
  onOpenShare: () => void;
  onOpenMemories: () => void;
  memoriesUnlockedCount: number;
  memoriesTotalCount: number;
}

export const LobbyScreen: React.FC<LobbyScreenProps> = ({
  lobby,
  error,
  chatMessages,
  onSendChat,
  onSelectRole,
  onUpdateSettings,
  onStartMatch,
  onLeaveRoom,
  onOpenAvatarCustomizer,
  onOpenCommunity,
  onOpenShare,
  onOpenMemories,
  memoriesUnlockedCount,
  memoriesTotalCount,
}) => {
  const [copied, setCopied] = useState(false);
  const [shareFeedback, setShareFeedback] = useState<string | null>(null);
  const selfPlayer = lobby.players.find((p) => p.id === lobby.selfId);
  const selfRole: PlayerRole = selfPlayer?.role ?? 'HIDER';
  const isHost = selfPlayer?.isHost ?? false;

  const seekers = lobby.players.filter((p) => p.role === 'SEEKER');
  const hiders = lobby.players.filter((p) => p.role === 'HIDER');
  const seekerSlotsFull =
    lobby.settings.seekerCount > 0 && seekers.length >= lobby.settings.seekerCount;
  const activeMap = getResolvedMap(lobby.settings.mapId);
  const roleTasks = activeMap.challenges.filter((c) => c.role === selfRole);

  const handleCopyCode = () => {
    navigator.clipboard?.writeText(lobby.roomCode).catch(() => {});
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  const handleShareRoom = async () => {
    const outcome = await shareOrCopyGameLink({ roomCode: lobby.roomCode });
    if (outcome.kind !== 'cancelled') {
      setShareFeedback(outcome.message);
      window.setTimeout(() => setShareFeedback(null), 2400);
    }
  };

  return (
    <div className="relative w-full h-full overflow-y-auto bg-[#16110D] text-[#F6EFE4] flex items-start sm:items-center justify-center p-3 sm:p-6">
      <div className="w-full max-w-5xl rounded-xl bg-[#211913] border border-amber-200/15 p-4 sm:p-6 md:p-8 flex flex-col gap-5 sm:gap-6 shadow-2xl">
        {/* Header Row */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/10 pb-5">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-xl p-[2px] bg-gradient-to-br from-[#FBBF24] to-[#78350F] shadow-md shrink-0">
              <img
                src={resolveAssetUrl('/src/assets/images/kalikkalam_logo_crest_1795448872913.jpg')}
                alt="Kalikkalam Crest"
                referrerPolicy="no-referrer"
                className="w-full h-full rounded-[10px] object-cover"
              />
            </div>
            <div>
              <p className="text-xs text-[#A89F8F] mb-1">
                Kalikkalam Multiplayer Room ·{' '}
                {lobby.maxPlayers === null ? 'Unlimited (∞) Players' : `Max ${lobby.maxPlayers} Players`}
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-2xl md:text-3xl font-bold tracking-tight">
                  {lobby.roomCode}
                </h2>
                <button
                  type="button"
                  onClick={handleCopyCode}
                  className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-semibold cursor-pointer whitespace-nowrap"
                >
                  {copied ? 'Copied' : 'Copy Code'}
                </button>
                <button
                  type="button"
                  onClick={handleShareRoom}
                  className="px-3 py-1.5 rounded-lg bg-[#E09F3E]/20 border border-[#E09F3E]/50 hover:border-[#F5B041] text-xs font-semibold text-[#FDE68A] cursor-pointer whitespace-nowrap"
                >
                  Share Invite
                </button>
                <button
                  type="button"
                  onClick={onOpenShare}
                  className="px-3 py-1.5 rounded-lg bg-white/8 hover:bg-white/15 text-xs font-medium text-[#D6C7B2] cursor-pointer whitespace-nowrap"
                >
                  Download 1-File
                </button>
              </div>
              {shareFeedback && (
                <p className="text-[11px] text-emerald-300 mt-1">{shareFeedback}</p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <span className="text-xs text-[#C8BCA9] tabular-nums mr-1">
              {lobby.players.length} / {lobby.maxPlayers ?? '∞'} Players · {seekers.length} /{' '}
              {lobby.settings.seekerCount === 0 ? '∞' : lobby.settings.seekerCount} Seekers
            </span>
            <button
              type="button"
              onClick={onOpenAvatarCustomizer}
              className="px-3.5 py-2 rounded-lg bg-[#16100C] border border-white/12 hover:border-[#E09F3E] text-xs font-semibold text-[#F4EDE0] cursor-pointer whitespace-nowrap shrink-0"
            >
              Customize Avatar
            </button>
            <button
              type="button"
              onClick={onOpenMemories}
              className="px-3.5 py-2 rounded-lg bg-[#2A1E15] border border-[#E89B3C]/50 hover:border-[#F5B041] text-xs font-semibold text-[#FDE68A] cursor-pointer whitespace-nowrap shrink-0 tabular-nums"
            >
              Old Trivandrum ({memoriesUnlockedCount}/{memoriesTotalCount})
            </button>
            <button
              type="button"
              onClick={onOpenCommunity}
              className="px-3.5 py-2 rounded-lg bg-[#16100C] border border-white/12 hover:border-[#E09F3E] text-xs font-semibold text-[#F4EDE0] cursor-pointer whitespace-nowrap shrink-0"
            >
              Comments &amp; Chat
            </button>
            <button
              type="button"
              onClick={onLeaveRoom}
              className="px-4 py-2 rounded-lg bg-white/8 hover:bg-white/15 text-xs font-semibold text-[#D6C7B2] cursor-pointer whitespace-nowrap shrink-0"
            >
              Leave Room
            </button>
          </div>
        </div>

        {error && <p className="text-xs text-red-400 font-medium">{error}</p>}

        {/* Main Lobby Columns */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Left: Role Switcher + Player Roster + Team-Isolated Chat */}
          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-2">
              <div className="text-xs font-semibold text-[#A89F8F]">Choose Your Role</div>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => onSelectRole('HIDER')}
                  className={`px-4 py-3 rounded-lg border text-sm font-semibold transition-colors cursor-pointer ${
                    selfRole === 'HIDER'
                      ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300'
                      : 'bg-[#16100C] border-white/10 text-[#C8BCA9] hover:border-white/25'
                  }`}
                >
                  Hiding ({hiders.length})
                </button>
                <button
                  type="button"
                  disabled={seekerSlotsFull && selfRole !== 'SEEKER'}
                  onClick={() => onSelectRole('SEEKER')}
                  className={`px-4 py-3 rounded-lg border text-sm font-semibold transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                    selfRole === 'SEEKER'
                      ? 'bg-amber-500/20 border-amber-400 text-amber-300'
                      : 'bg-[#16100C] border-white/10 text-[#C8BCA9] hover:border-white/25'
                  }`}
                >
                  Seeking ({seekers.length}/
                  {lobby.settings.seekerCount === 0 ? '∞' : lobby.settings.seekerCount})
                </button>
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between text-xs text-[#A89F8F]">
                <span>Connected Players</span>
                <span className="tabular-nums">
                  {lobby.players.length}/{lobby.maxPlayers ?? '∞'}
                </span>
              </div>
              <div className="max-h-44 overflow-y-auto divide-y divide-white/8 rounded-lg border border-white/10 bg-[#16100C]">
                {lobby.players.map((p) => (
                  <div key={p.id} className="flex items-center justify-between px-3.5 py-2 text-sm">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <AvatarPreview avatar={p.avatar} size={28} />
                      <span className="font-medium text-[#F4EDE0] truncate">
                        {p.name} {p.id === lobby.selfId ? '(You)' : ''}
                      </span>
                      {p.isHost && (
                        <span className="text-xs text-[#E09F3E] font-medium shrink-0">· Host</span>
                      )}
                    </div>
                    <span
                      className={`text-xs font-semibold shrink-0 ${
                        p.role === 'SEEKER' ? 'text-amber-400' : 'text-emerald-400'
                      }`}
                    >
                      {p.role === 'SEEKER' ? 'Seeking' : 'Hiding'}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Role-Isolated Team Channel */}
            <TeamCommsPanel
              role={selfRole}
              messages={chatMessages}
              onSendSignal={onSendChat}
            />
          </div>

          {/* Right: Match Settings + Map-Specific Tasks Preview */}
          <div className="flex flex-col justify-between gap-5">
            <div className="flex flex-col gap-4">
              <div>
                <div className="text-xs font-semibold text-[#A89F8F] mb-2">
                  Number of Seekers (∞ Unlimited Supported)
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {([0, 1, 2, 3, 4] as SeekerCountOption[]).map((count) => (
                    <button
                      key={count}
                      type="button"
                      disabled={!isHost}
                      onClick={() => onUpdateSettings({ seekerCount: count })}
                      className={`px-3 py-2 rounded-lg border text-xs font-semibold transition-colors cursor-pointer disabled:cursor-default ${
                        lobby.settings.seekerCount === count
                          ? 'bg-[#D97706] border-[#D97706] text-[#111914]'
                          : 'bg-[#16100C] border-white/10 text-[#C8BCA9]'
                      }`}
                    >
                      {count === 0 ? '∞ Unlimited' : `${count} ${count === 1 ? 'Seeker' : 'Seekers'}`}
                    </button>
                  ))}
                  <div className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-white/10 bg-[#16100C]">
                    <button
                      type="button"
                      disabled={!isHost || lobby.settings.seekerCount <= 0}
                      aria-label="Decrease seeker limit"
                      onClick={() =>
                        onUpdateSettings({
                          seekerCount: Math.max(0, lobby.settings.seekerCount - 1),
                        })
                      }
                      className="w-7 h-7 rounded bg-white/8 hover:bg-white/15 disabled:opacity-40 text-xs font-bold text-[#F4EDE0] cursor-pointer"
                    >
                      -
                    </button>
                    <span className="px-2 text-xs font-mono font-semibold text-[#F5B041] tabular-nums min-w-[28px] text-center">
                      {lobby.settings.seekerCount === 0 ? '∞' : lobby.settings.seekerCount}
                    </span>
                    <button
                      type="button"
                      disabled={!isHost}
                      aria-label="Increase seeker limit"
                      onClick={() =>
                        onUpdateSettings({
                          seekerCount:
                            lobby.settings.seekerCount <= 0 ? 1 : lobby.settings.seekerCount + 1,
                        })
                      }
                      className="w-7 h-7 rounded bg-white/8 hover:bg-white/15 disabled:opacity-40 text-xs font-bold text-[#F4EDE0] cursor-pointer"
                    >
                      +
                    </button>
                  </div>
                </div>
              </div>

              <div>
                <div className="text-xs font-semibold text-[#B8A895] mb-2">Kerala Compound Map</div>
                <div className="grid grid-cols-1 gap-2">
                  {KERALA_MAPS.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      disabled={!isHost}
                      onClick={() => onUpdateSettings({ mapId: m.id })}
                      className={`flex items-center justify-between px-3.5 py-2.5 rounded-lg border text-left text-xs transition-colors cursor-pointer disabled:cursor-default ${
                        lobby.settings.mapId === m.id
                          ? 'bg-[#2B2017] border-[#E89B3C] text-[#F6EFE4]'
                          : 'bg-[#17110C] border-amber-200/12 text-[#D3C3AF]'
                      }`}
                    >
                      <span className="font-semibold">
                        0{m.index}. {m.name}
                      </span>
                      <span className="text-[#B8A895]">{m.malayalamSubtitle}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between gap-3 pt-1">
                <div className="inline-flex items-center p-1 bg-[#17110C] border border-amber-200/12 rounded-lg">
                  <button
                    type="button"
                    disabled={!isHost}
                    onClick={() => onUpdateSettings({ difficulty: 'DUSK' })}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer disabled:cursor-default ${
                      lobby.settings.difficulty === 'DUSK'
                        ? 'bg-white/15 text-[#F4EDE0]'
                        : 'text-[#A89F8F]'
                    }`}
                  >
                    Dusk
                  </button>
                  <button
                    type="button"
                    disabled={!isHost}
                    onClick={() => onUpdateSettings({ difficulty: 'MONSOON' })}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer disabled:cursor-default ${
                      lobby.settings.difficulty === 'MONSOON'
                        ? 'bg-white/15 text-[#F4EDE0]'
                        : 'text-[#A89F8F]'
                    }`}
                  >
                    Monsoon
                  </button>
                </div>

                <button
                  type="button"
                  disabled={!isHost}
                  onClick={() => onUpdateSettings({ fillWithBots: !lobby.settings.fillWithBots })}
                  className={`px-3 py-2 rounded-lg border text-xs font-semibold cursor-pointer disabled:cursor-default ${
                    lobby.settings.fillWithBots
                      ? 'bg-emerald-500/15 border-emerald-500/50 text-emerald-300'
                      : 'bg-[#16100C] border-white/10 text-[#A89F8F]'
                  }`}
                >
                  Fill Bots: {lobby.settings.fillWithBots ? 'On' : 'Off'}
                </button>
              </div>

              {/* Map & Role Tasks Preview */}
              <div className="rounded-lg border border-white/10 bg-[#16100C] p-3.5 space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-[#E09F3E]">
                    {activeMap.name} · {selfRole === 'SEEKER' ? 'Seeker Tasks' : 'Hider Tasks'}
                  </span>
                  <span className="text-[#A89F8F]">Dynamic Rain &amp; Mist</span>
                </div>
                {roleTasks.map((t) => (
                  <div key={t.id} className="text-xs text-[#C8BCA9]">
                    · {t.label}
                  </div>
                ))}
              </div>
            </div>

            <div className="flex flex-col gap-2 pt-2 border-t border-white/10">
              <p className="text-xs text-[#A89F8F]">
                Share code <strong className="text-[#F4EDE0] font-mono">{lobby.roomCode}</strong> in another browser tab or device to join (unlimited Hiders &amp; Seekers).
              </p>
              {isHost ? (
                <button
                  type="button"
                  onClick={onStartMatch}
                  className="w-full py-3 rounded-lg bg-[#E09F3E] hover:bg-[#F59E0B] text-[#111914] font-bold text-sm cursor-pointer"
                >
                  Start Multiplayer Match
                </button>
              ) : (
                <div className="w-full py-3 rounded-lg bg-[#16100C] border border-white/10 text-center text-xs text-[#C8BCA9]">
                  Waiting for Host to start the match...
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
