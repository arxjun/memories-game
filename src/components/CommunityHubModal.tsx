import React, { useEffect, useRef, useState } from 'react';
import { KERALA_MAPS } from '../game/maps';
import { fetchComments, likeComment, postComment } from '../game/multiplayerClient';
import { getHostedGameUrl, isStandaloneMode } from '../game/shareGame';
import { AvatarConfig, GlobalChatMessage, PublicComment } from '../game/types';
import { AvatarPreview } from './AvatarPreview';

interface CommunityHubModalProps {
  playerName: string;
  avatar: AvatarConfig;
  initialMapId: string;
  globalMessages: GlobalChatMessage[];
  onEnsureChatConnected: () => void;
  onSendGlobalChat: (text: string) => void;
  onClose: () => void;
}

function formatTimeAgo(ts: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return 'just now';
  const min = Math.floor(diffSec / 60);
  if (min < 60) return `${min}m ago`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}h ago`;
  return new Date(ts).toLocaleDateString();
}

export const CommunityHubModal: React.FC<CommunityHubModalProps> = ({
  playerName,
  avatar,
  initialMapId,
  globalMessages,
  onEnsureChatConnected,
  onSendGlobalChat,
  onClose,
}) => {
  const [tab, setTab] = useState<'CHAT' | 'COMMENTS'>('CHAT');
  const [chatInput, setChatInput] = useState('');
  const [filterMapId, setFilterMapId] = useState<string>('all');
  const [targetMapId, setTargetMapId] = useState<string>(initialMapId);
  const [commentInput, setCommentInput] = useState('');
  const [comments, setComments] = useState<PublicComment[]>([]);
  const [loadingComments, setLoadingComments] = useState(false);
  const [submittingComment, setSubmittingComment] = useState(false);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    onEnsureChatConnected();
  }, [onEnsureChatConnected]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [globalMessages, tab]);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoadingComments(true);
      const list = await fetchComments(filterMapId);
      if (active) {
        setComments(list);
        setLoadingComments(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [filterMapId]);

  const handleChatSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = chatInput.trim();
    if (!clean) return;
    onSendGlobalChat(clean);
    setChatInput('');
  };

  const handlePostComment = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = commentInput.trim();
    if (!clean || submittingComment) return;
    setSubmittingComment(true);
    const created = await postComment({
      mapId: targetMapId,
      authorName: playerName.trim() || 'Villager',
      avatar,
      text: clean,
    });
    setSubmittingComment(false);
    if (created) {
      setCommentInput('');
      if (filterMapId === 'all' || filterMapId === created.mapId) {
        setComments((prev) => [created, ...prev]);
      } else {
        setFilterMapId(created.mapId);
      }
    }
  };

  const handleLike = async (id: string) => {
    const updated = await likeComment(id);
    if (updated) {
      setComments((prev) => prev.map((c) => (c.id === id ? updated : c)));
    }
  };

  const mapNameFor = (id: string) =>
    KERALA_MAPS.find((m) => m.id === id)?.name ?? 'Kerala Compound';

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-4">
      <div className="w-full max-w-2xl h-[86vh] max-h-[680px] rounded-xl bg-[#211913] border border-amber-200/15 p-5 md:p-6 text-[#F6EFE4] shadow-2xl flex flex-col gap-4">
        {/* Header */}
        <div className="flex items-center justify-between gap-4 border-b border-amber-200/12 pb-3.5 shrink-0">
          <div>
            <p className="text-xs text-[#B8A895]">Kalikkalam Mango Tree Square</p>
            <h2 className="font-display text-2xl font-bold">Memories &amp; Village Chat</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
          >
            Close
          </button>
        </div>

        {/* Offline standalone notice */}
        {isStandaloneMode() && !getHostedGameUrl() && (
          <div className="px-3.5 py-2 rounded-lg bg-amber-500/12 border border-amber-400/30 text-xs text-amber-200 shrink-0">
            Running in offline standalone mode — Village Chat &amp; Comments sync when playing on the online Kalikkalam URL.
          </div>
        )}

        {/* Tab Selector */}
        <div className="flex items-center justify-between gap-3 shrink-0">
          <div className="inline-flex items-center p-1 bg-[#17110C] border border-amber-200/12 rounded-lg">
            <button
              type="button"
              onClick={() => setTab('CHAT')}
              className={`px-4 py-1.5 text-xs font-semibold rounded-md cursor-pointer whitespace-nowrap ${
                tab === 'CHAT'
                  ? 'bg-[#E09F3E] text-[#111914]'
                  : 'text-[#C8BCA9] hover:text-[#F4EDE0]'
              }`}
            >
              Live Compound Chat ({globalMessages.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('COMMENTS')}
              className={`px-4 py-1.5 text-xs font-semibold rounded-md cursor-pointer whitespace-nowrap ${
                tab === 'COMMENTS'
                  ? 'bg-[#E09F3E] text-[#111914]'
                  : 'text-[#C8BCA9] hover:text-[#F4EDE0]'
              }`}
            >
              Map Comments ({comments.length})
            </button>
          </div>

          <div className="hidden sm:flex items-center gap-2 text-xs text-[#C8BCA9]">
            <AvatarPreview avatar={avatar} size={28} />
            <span className="font-medium text-[#F4EDE0] truncate max-w-[130px]">
              {playerName.trim() || 'Player'}
            </span>
          </div>
        </div>

        {tab === 'CHAT' ? (
          <div className="flex-1 min-h-0 flex flex-col gap-3">
            <div className="flex-1 min-h-0 overflow-y-auto rounded-xl bg-[#17110C] border border-amber-200/12 p-3.5 space-y-2.5">
              {globalMessages.length === 0 ? (
                <div className="h-full flex items-center justify-center text-xs text-[#A89F8F] text-center px-6">
                  Say hello to other Kerala Seekers and Hiders, invite players to your room code, or share compound tips!
                </div>
              ) : (
                globalMessages.map((m) => (
                  <div key={m.id} className="flex items-start gap-2.5">
                    <AvatarPreview avatar={m.avatar} size={32} className="mt-0.5" />
                    <div className="flex-1 min-w-0 rounded-lg bg-[#2A2018] border border-amber-200/10 px-3 py-2">
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="font-semibold text-[#E09F3E] truncate">
                          {m.senderName}
                        </span>
                        <span className="text-[#7D7568] tabular-nums shrink-0">
                          {formatTimeAgo(m.timestamp)}
                        </span>
                      </div>
                      <p className="text-xs text-[#F4EDE0] mt-0.5 break-words leading-relaxed">
                        {m.text}
                      </p>
                    </div>
                  </div>
                ))
              )}
              <div ref={chatEndRef} />
            </div>

            <form onSubmit={handleChatSubmit} className="flex items-center gap-2 shrink-0">
              <input
                type="text"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                maxLength={180}
                placeholder="Write a live message to the village square..."
                className="flex-1 px-3.5 py-2.5 rounded-lg bg-[#16100C] border border-white/15 text-xs text-[#F4EDE0] placeholder:text-[#7D7568] focus:outline-none focus:border-[#E09F3E]"
              />
              <button
                type="submit"
                className="px-5 py-2.5 rounded-lg bg-[#E09F3E] hover:bg-[#F59E0B] text-[#111914] text-xs font-bold cursor-pointer whitespace-nowrap shrink-0"
              >
                Send
              </button>
            </form>
          </div>
        ) : (
          <div className="flex-1 min-h-0 flex flex-col gap-3">
            {/* Map Filter */}
            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setFilterMapId('all')}
                className={`px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer ${
                  filterMapId === 'all'
                    ? 'bg-[#2A2018] border-[#E09F3E] text-[#F4EDE0]'
                    : 'bg-[#16100C] border-white/10 text-[#A89F8F]'
                }`}
              >
                All Maps
              </button>
              {KERALA_MAPS.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setFilterMapId(m.id)}
                  className={`px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer ${
                    filterMapId === m.id
                      ? 'bg-[#2A2018] border-[#E09F3E] text-[#F4EDE0]'
                      : 'bg-[#16100C] border-white/10 text-[#A89F8F]'
                  }`}
                >
                  {m.name}
                </button>
              ))}
            </div>

            {/* Post Comment Form */}
            <form
              onSubmit={handlePostComment}
              className="rounded-xl bg-[#17110C] border border-amber-200/12 p-3 space-y-2.5 shrink-0"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="text-[#A89F8F]">Post comment on:</span>
                <select
                  value={targetMapId}
                  onChange={(e) => setTargetMapId(e.target.value)}
                  aria-label="Target map for comment"
                  className="px-2.5 py-1 rounded-md bg-[#1B140E] border border-white/15 text-xs text-[#F4EDE0] focus:outline-none focus:border-[#E09F3E]"
                >
                  {KERALA_MAPS.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex items-start gap-2">
                <textarea
                  value={commentInput}
                  onChange={(e) => setCommentInput(e.target.value)}
                  maxLength={280}
                  rows={2}
                  placeholder="Share hiding spots, Venice of the East box trails, or Trivandrum flag runs..."
                  className="flex-1 px-3 py-2 rounded-lg bg-[#1B140E] border border-white/15 text-xs text-[#F4EDE0] placeholder:text-[#7D7568] focus:outline-none focus:border-[#E09F3E] resize-none"
                />
                <button
                  type="submit"
                  disabled={submittingComment || !commentInput.trim()}
                  className="px-4 py-2.5 rounded-lg bg-[#E09F3E] hover:bg-[#F59E0B] disabled:opacity-50 text-[#111914] text-xs font-bold cursor-pointer whitespace-nowrap shrink-0"
                >
                  {submittingComment ? 'Posting...' : 'Post'}
                </button>
              </div>
            </form>

            {/* Comments List */}
            <div className="flex-1 min-h-0 overflow-y-auto rounded-xl bg-[#17110C] border border-amber-200/12 p-3.5 space-y-2.5">
              {loadingComments ? (
                <div className="text-xs text-[#A89F8F] text-center py-6">Loading comments...</div>
              ) : comments.length === 0 ? (
                <div className="text-xs text-[#A89F8F] text-center py-6">
                  No comments for this map yet. Be the first to post a strategy or note!
                </div>
              ) : (
                comments.map((c) => (
                  <div
                    key={c.id}
                    className="flex items-start gap-3 rounded-lg bg-[#2A2018] border border-amber-200/10 p-3"
                  >
                    <AvatarPreview avatar={c.avatar} size={36} />
                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="font-semibold text-[#F4EDE0] truncate">
                            {c.authorName}
                          </span>
                          <span className="text-[#7D7568]">·</span>
                          <span className="text-[#E09F3E] truncate">{mapNameFor(c.mapId)}</span>
                        </div>
                        <span className="text-[#7D7568] tabular-nums shrink-0">
                          {formatTimeAgo(c.createdAt)}
                        </span>
                      </div>
                      <p className="text-xs text-[#D6C7B2] mt-1 break-words leading-relaxed">
                        {c.text}
                      </p>
                      <div className="mt-2 flex items-center">
                        <button
                          type="button"
                          onClick={() => handleLike(c.id)}
                          className="px-2.5 py-1 rounded-md bg-white/8 hover:bg-white/14 text-[11px] font-semibold text-[#F4EDE0] cursor-pointer tabular-nums"
                        >
                          Like · {c.likes}
                        </button>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
