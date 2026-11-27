import React, { useState } from 'react';
import type { AppLanguage } from '../game/settings';
import {
  buildShareUrl,
  downloadItchBundle,
  downloadStandaloneGame,
  getHostedGameUrl,
  isStandaloneMode,
  shareOrCopyGameLink,
  shareStandaloneGameFile,
} from '../game/shareGame';
import { PWAInstallButton } from './PWAInstallButton';

interface ShareGameModalProps {
  language?: AppLanguage;
  roomCode?: string;
  matchSummaryText?: string;
  onOpenTrailer?: () => void;
  onClose: () => void;
}

export const ShareGameModal: React.FC<ShareGameModalProps> = ({
  language = 'en',
  roomCode,
  matchSummaryText,
  onOpenTrailer,
  onClose,
}) => {
  const [busyAction, setBusyAction] = useState<'download' | 'itch' | 'share-file' | 'share-link' | null>(
    null,
  );
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const standalone = isStandaloneMode();
  const hostedUrl = getHostedGameUrl();
  const shareUrl = buildShareUrl(roomCode);

  const handleDownloadSingleFile = async () => {
    setBusyAction('download');
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      await downloadStandaloneGame();
      setStatusMessage(
        'Saved Kalikkalam-Playable.html — double-click it on any computer or phone to play offline!',
      );
    } catch {
      setErrorMessage('Could not package the standalone game file. Please try again.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleDownloadItchZip = async () => {
    setBusyAction('itch');
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      await downloadItchBundle();
      setStatusMessage(
        'Saved Kalikkalam-itch-html5.zip (index.html + README.txt). Upload it on itch.io with HTML5 viewport 1280×720!',
      );
    } catch {
      setErrorMessage('Could not package the itch.io HTML5 ZIP bundle. Open the online server and try again.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleShareFile = async () => {
    setBusyAction('share-file');
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const outcome = await shareStandaloneGameFile();
      if (outcome.kind !== 'cancelled') {
        setStatusMessage(outcome.message);
      }
    } catch {
      setErrorMessage('Could not prepare the game file for sharing. Try downloading it first.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleShareOrCopyLink = async () => {
    setBusyAction('share-link');
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const outcome = await shareOrCopyGameLink({
        roomCode,
        customText: matchSummaryText,
      });
      if (outcome.kind !== 'cancelled') {
        setStatusMessage(outcome.message);
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handleCopyHostedLinkOnly = async () => {
    if (!shareUrl) return;
    setErrorMessage(null);
    try {
      await navigator.clipboard?.writeText(shareUrl);
      setStatusMessage('Playable link copied to clipboard!');
    } catch {
      setErrorMessage(`Copy this link manually: ${shareUrl}`);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Download and Share Kalikkalam"
    >
      <div className="w-full max-w-lg rounded-xl bg-[#211913] border border-amber-200/20 p-5 sm:p-6 text-[#F6EFE4] shadow-2xl flex flex-col gap-4 max-h-[92vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-4 border-b border-white/10 pb-3.5">
          <div>
            <p className="text-xs text-[#F5B041] font-medium mb-1">
              All-in-One Portable Package
            </p>
            <h2 className="font-display text-2xl font-bold">Download &amp; Share Game</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] px-4 py-2 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
          >
            Close
          </button>
        </div>

        <p className="text-xs sm:text-sm text-[#DDD0BE] leading-relaxed">
          All maps (Thangamudi, Venice of the East, Trivandrum), 3D graphics, procedural Kerala
          audio, avatars, and guide are bundled into a single{' '}
          <span className="font-mono text-[#F5B041]">Kalikkalam-Playable.html</span> file. Send it to
          friends or save it to play offline in any browser without installing anything.
        </p>

        {/* Primary Action: Download Single Playable File */}
        <div className="flex flex-col gap-2.5">
          <button
            type="button"
            disabled={busyAction !== null}
            onClick={handleDownloadSingleFile}
            className="w-full min-h-[48px] px-5 py-3 rounded-lg bg-[#E09F3E] hover:bg-[#F59E0B] disabled:opacity-60 text-[#140F0B] font-bold text-sm transition-colors cursor-pointer flex items-center justify-center gap-2"
          >
            <svg
              viewBox="0 0 16 16"
              className="w-4 h-4 shrink-0"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
            >
              <path
                d="M8 2v8m0 0l-3-3m3 3l3-3M2.5 12.5h11"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            {busyAction === 'download'
              ? 'Packaging 1-File Game...'
              : 'Download Playable Game (1 File .html)'}
          </button>

          <button
            type="button"
            disabled={busyAction !== null}
            onClick={handleShareFile}
            className="w-full min-h-[46px] px-5 py-2.5 rounded-lg bg-[#2C2118] border border-[#E89B3C]/50 hover:border-[#F5B041] disabled:opacity-60 text-[#FDE68A] font-semibold text-sm transition-colors cursor-pointer flex items-center justify-center gap-2"
          >
            <svg
              viewBox="0 0 16 16"
              className="w-4 h-4 shrink-0"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
            >
              <circle cx="12" cy="3.5" r="1.75" />
              <circle cx="4" cy="8" r="1.75" />
              <circle cx="12" cy="12.5" r="1.75" />
              <path d="M5.6 7.1l4.8-2.7M5.6 8.9l4.8 2.7" strokeLinecap="round" />
            </svg>
            {busyAction === 'share-file'
              ? 'Preparing File to Share...'
              : 'Share Game File to Friends'}
          </button>

          {(hostedUrl || !standalone) && (
            <a
              href={standalone ? `${hostedUrl}/api/export-trailer` : '/api/export-trailer'}
              download="Kalikkalam-Gameplay-Trailer.mp4"
              className="w-full min-h-[44px] px-5 py-2.5 rounded-lg bg-[#2C2118] border border-emerald-400/40 hover:border-emerald-300 text-emerald-200 font-semibold text-sm transition-colors cursor-pointer flex items-center justify-center gap-2"
            >
              <svg viewBox="0 0 16 16" className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.8">
                <path d="M8 2v8m0 0l-3-3m3 3l3-3M2.5 12.5h11" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              Download Movie Trailer Video (.mp4)
            </a>
          )}

          {onOpenTrailer && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenTrailer();
              }}
              className="w-full min-h-[44px] px-5 py-2.5 rounded-lg bg-[#241B14] border border-amber-200/20 hover:border-[#F5B041] text-[#FEF3C7] font-semibold text-sm transition-colors cursor-pointer flex items-center justify-center gap-2"
            >
              <svg viewBox="0 0 16 16" className="w-4 h-4 text-[#F5B041] shrink-0" fill="currentColor">
                <path d="M4.2 3.1a.6.6 0 0 1 .9-.52l7.6 4.4a.6.6 0 0 1 0 1.04l-7.6 4.4a.6.6 0 0 1-.9-.52V3.1z" />
              </svg>
              Watch Live 3D Trailer &amp; Custom Recorder
            </button>
          )}
        </div>

        {/* Publish to itch.io (Offline Single-Player HTML5) & Install App */}
        <div className="pt-3 border-t border-white/10 flex flex-col gap-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#F5B041]">
              Publish on itch.io &amp; Mobile App
            </span>
            <span className="text-[11px] font-mono text-[#A89F8F]">Embed: 1280×720</span>
          </div>
          <p className="text-xs text-[#C8BCA9] leading-relaxed">
            Export an <span className="text-[#F6EFE4] font-medium">itch.io HTML5 ZIP</span> (contains{' '}
            <span className="font-mono text-[#F5B041]">index.html</span> + upload README for offline
            AI solo play), and share your hosted server URL below for live multiplayer rooms.
          </p>
          <div className="flex flex-wrap items-center gap-2">
            {(hostedUrl || !standalone) && (
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={handleDownloadItchZip}
                className="flex-1 min-h-[44px] px-4 py-2 rounded-lg bg-[#FA5C5C]/18 border border-[#FA5C5C]/50 hover:border-[#FA5C5C] disabled:opacity-60 text-xs font-semibold text-rose-100 cursor-pointer whitespace-nowrap"
              >
                {busyAction === 'itch'
                  ? 'Building itch.io ZIP...'
                  : 'Download itch.io HTML5 (.zip)'}
              </button>
            )}
            <PWAInstallButton language={language} />
          </div>
        </div>

        {/* Share Online Link Section (when hosted URL is available) */}
        {hostedUrl && (
          <div className="pt-3 border-t border-white/10 flex flex-col gap-2.5">
            <div className="text-xs font-semibold text-[#C8BCA9]">
              {roomCode
                ? `Invite Friends to Room ${roomCode}`
                : 'Hosted Multiplayer Domain & Share Link'}
            </div>
            <div className="flex items-center gap-2">
              <input
                type="text"
                readOnly
                value={shareUrl}
                aria-label="Shareable game URL"
                onFocus={(e) => e.currentTarget.select()}
                className="flex-1 min-w-0 px-3 py-2 rounded-lg bg-[#16100C] border border-white/12 text-xs font-mono text-[#D8C9B5] focus:outline-none focus:border-[#E09F3E]"
              />
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={handleCopyHostedLinkOnly}
                className="min-h-[38px] px-3.5 py-2 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-semibold text-[#F6EFE4] cursor-pointer whitespace-nowrap shrink-0"
              >
                Copy Link
              </button>
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={handleShareOrCopyLink}
                className="min-h-[38px] px-3.5 py-2 rounded-lg bg-emerald-500/20 border border-emerald-400/40 hover:border-emerald-300 text-xs font-semibold text-emerald-200 cursor-pointer whitespace-nowrap shrink-0"
              >
                Share Link
              </button>
            </div>
          </div>
        )}

        {statusMessage && (
          <div className="px-3.5 py-2.5 rounded-lg bg-emerald-500/15 border border-emerald-400/35 text-xs text-emerald-200 leading-relaxed">
            {statusMessage}
          </div>
        )}

        {errorMessage && (
          <div className="px-3.5 py-2.5 rounded-lg bg-red-500/15 border border-red-400/35 text-xs text-red-200 leading-relaxed">
            {errorMessage}
          </div>
        )}

        {!standalone && (
          <div className="pt-2 border-t border-white/10 flex items-center justify-between gap-3 text-xs text-[#A89F8F]">
            <span>Developer source files</span>
            <a
              href="/api/export-project"
              download="kalikkalam-project.zip"
              className="text-[#F5B041] hover:underline font-medium whitespace-nowrap"
            >
              Download Source (.zip)
            </a>
          </div>
        )}
      </div>
    </div>
  );
};
