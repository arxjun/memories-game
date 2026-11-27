import React, { useEffect, useRef, useState } from 'react';
import { PlayerRole, TeamChatMessage } from '../game/types';

export const HIDER_QUICK_SIGNALS = [
  'Coast is clear — move now!',
  'Seeker near me — stay hidden!',
  'Tossing pebble distraction!',
  'Flag / Escape point clear!',
];

export const SEEKER_QUICK_SIGNALS = [
  'Searching North side!',
  'Checking hiding spots here!',
  'Found someone — converging!',
  'Guard the Flag / Exit!',
];

interface TeamCommsPanelProps {
  role: PlayerRole;
  messages: TeamChatMessage[];
  onSendSignal: (text: string, kind: 'QUICK' | 'TEXT') => void;
  compact?: boolean;
  onClose?: () => void;
}

function formatMsgTime(ts: number): string {
  const d = new Date(ts);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export const TeamCommsPanel: React.FC<TeamCommsPanelProps> = ({
  role,
  messages,
  onSendSignal,
  compact = false,
  onClose,
}) => {
  const [draft, setDraft] = useState('');
  const feedRef = useRef<HTMLDivElement | null>(null);

  const roleMessages = messages.filter((m) => m.role === role);
  const presets = role === 'SEEKER' ? SEEKER_QUICK_SIGNALS : HIDER_QUICK_SIGNALS;
  const isSeeker = role === 'SEEKER';

  useEffect(() => {
    if (feedRef.current) {
      feedRef.current.scrollTop = feedRef.current.scrollHeight;
    }
  }, [roleMessages.length]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = draft.trim();
    if (!clean) return;
    onSendSignal(clean, 'TEXT');
    setDraft('');
  };

  return (
    <div
      className={`flex flex-col rounded-xl border border-amber-200/15 bg-[#1B140E] text-[#F6EFE4] shadow-xl ${
        compact ? 'w-72 sm:w-80 p-3 gap-2.5' : 'w-full p-4 gap-3'
      }`}
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-2">
        <div className="min-w-0">
          <div
            className={`text-xs font-semibold truncate ${
              isSeeker ? 'text-amber-300' : 'text-emerald-400'
            }`}
          >
            {isSeeker ? 'Seeker Lantern Channel' : 'Hider Whisper Channel'}
          </div>
          <div className="text-[11px] text-[#A89F8F] truncate">
            {isSeeker ? 'Only visible to Seekers' : 'Only visible to Hiders'}
          </div>
        </div>

        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="px-2.5 py-1 rounded bg-white/8 hover:bg-white/15 text-xs text-[#D6C7B2] cursor-pointer whitespace-nowrap"
          >
            Hide
          </button>
        )}
      </div>

      {/* Quick Role-Specific Callout Buttons */}
      <div className="grid grid-cols-2 gap-1.5">
        {presets.map((label, idx) => (
          <button
            key={label}
            type="button"
            onClick={() => onSendSignal(label, 'QUICK')}
            className={`px-2.5 py-1.5 rounded-md border text-left text-[11px] font-medium leading-tight transition-colors cursor-pointer ${
              isSeeker
                ? 'bg-amber-500/10 border-amber-500/25 hover:border-amber-400 text-amber-100'
                : 'bg-emerald-500/10 border-emerald-500/25 hover:border-emerald-400 text-emerald-100'
            }`}
          >
            <span className="font-mono opacity-70 mr-1">{idx + 1}.</span>
            {label}
          </button>
        ))}
      </div>

      {/* Role-Isolated Message Feed */}
      <div
        ref={feedRef}
        className={`overflow-y-auto rounded-lg border border-white/8 bg-[#130D09] px-2.5 py-2 space-y-1.5 ${
          compact ? 'h-28' : 'h-32'
        }`}
      >
        {roleMessages.length === 0 ? (
          <p className="text-[11px] text-[#7D7568] italic">
            {isSeeker
              ? 'Send a lantern callout or message to your fellow Seeker.'
              : 'Whisper cover warnings or lamp plans to fellow Hiders.'}
          </p>
        ) : (
          roleMessages.map((msg) => (
            <div key={msg.id} className="text-xs leading-snug">
              <span className="font-mono text-[10px] text-[#7D7568] mr-1.5 tabular-nums">
                {formatMsgTime(msg.timestamp)}
              </span>
              <span
                className={`font-semibold mr-1.5 ${
                  isSeeker ? 'text-amber-300' : 'text-emerald-400'
                }`}
              >
                {msg.senderName}:
              </span>
              <span className="text-[#EDE4D4] break-words">{msg.text}</span>
            </div>
          ))
        )}
      </div>

      {/* Text Input */}
      <form onSubmit={handleSubmit} className="flex items-center gap-1.5">
        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.currentTarget.blur();
            }
          }}
          placeholder={isSeeker ? 'Message Seekers...' : 'Whisper to Hiders...'}
          maxLength={140}
          aria-label={isSeeker ? 'Message Seekers' : 'Whisper to Hiders'}
          className="flex-1 min-w-0 px-2.5 py-1.5 rounded-md bg-[#130D09] border border-white/15 text-xs text-[#F4EDE0] placeholder:text-[#7D7568] focus:outline-none focus:border-[#E09F3E]"
        />
        <button
          type="submit"
          className={`px-3 py-1.5 rounded-md text-xs font-bold cursor-pointer whitespace-nowrap shrink-0 ${
            isSeeker
              ? 'bg-amber-400 hover:bg-amber-300 text-[#111914]'
              : 'bg-emerald-500 hover:bg-emerald-400 text-[#0B1410]'
          }`}
        >
          Send
        </button>
      </form>
    </div>
  );
};
