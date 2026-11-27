import React, { useCallback, useEffect, useRef, useState } from 'react';
import { TRAILER_BGM_TRACKS, type TrailerBgmTrackId, audioEngine } from '../game/audio';
import { getResolvedMap } from '../game/maps';
import { getHostedGameUrl, isStandaloneMode } from '../game/shareGame';
import { ThreeWorldRenderer } from '../game/three/sceneEngine';
import {
  TRAILER_ACTS,
  TRAILER_TOTAL_DURATION,
  evaluateTrailerFrame,
  type TrailerOverlayState,
} from '../game/trailerDirector';

interface GameplayTrailerModalProps {
  onClose: () => void;
}

const TRAILER_W = 1280;
const TRAILER_H = 720;

function formatTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${mins}:${rem.toString().padStart(2, '0')}`;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function paintCinemaOverlay(
  ctx: CanvasRenderingContext2D,
  overlay: TrailerOverlayState,
  tSec: number,
) {
  // 1. Subtle cinematic vignette & dusk grade
  const vig = ctx.createRadialGradient(
    TRAILER_W * 0.5,
    TRAILER_H * 0.5,
    TRAILER_W * 0.28,
    TRAILER_W * 0.5,
    TRAILER_H * 0.5,
    TRAILER_W * 0.68,
  );
  vig.addColorStop(0, 'rgba(12, 9, 6, 0)');
  vig.addColorStop(1, 'rgba(8, 6, 4, 0.58)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, TRAILER_W, TRAILER_H);

  // 2. White lightning/cut flash
  if (overlay.flashWhiteAlpha > 0.01) {
    ctx.fillStyle = `rgba(224, 242, 254, ${Math.min(0.45, overlay.flashWhiteAlpha)})`;
    ctx.fillRect(0, 0, TRAILER_W, TRAILER_H);
  }

  // 3. Theatrical 2.35:1 Cinema Letterbox Bars
  const barH = 54;
  ctx.fillStyle = '#080604';
  ctx.fillRect(0, 0, TRAILER_W, barH);
  ctx.fillRect(0, TRAILER_H - barH, TRAILER_W, barH);

  ctx.strokeStyle = 'rgba(245, 176, 65, 0.25)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, barH + 0.5);
  ctx.lineTo(TRAILER_W, barH + 0.5);
  ctx.moveTo(0, TRAILER_H - barH - 0.5);
  ctx.lineTo(TRAILER_W, TRAILER_H - barH - 0.5);
  ctx.stroke();

  // Top-right subtle brand watermark inside upper frame
  ctx.save();
  ctx.fillStyle = 'rgba(254, 243, 199, 0.72)';
  ctx.font = '600 12px "JetBrains Mono", monospace';
  ctx.textAlign = 'right';
  ctx.fillText('KALIKKALAM · OFFICIAL TRAILER', TRAILER_W - 28, 33);
  ctx.restore();

  // 4. Prologue Title Sequence (Act 0)
  if (overlay.showPrologueCarnos) {
    ctx.save();
    ctx.fillStyle = 'rgba(10, 7, 5, 0.44)';
    ctx.fillRect(0, barH, TRAILER_W, TRAILER_H - barH * 2);

    if (tSec < 2.25) {
      const a = tSec < 0.45 ? tSec / 0.45 : tSec > 1.85 ? (2.25 - tSec) / 0.4 : 1;
      ctx.globalAlpha = Math.max(0, Math.min(1, a));

      ctx.textAlign = 'center';
      ctx.fillStyle = '#F5B041';
      ctx.font = '400 62px "Yatra One", "Fraunces", Georgia, serif';
      ctx.fillText('CARNOS', TRAILER_W * 0.5, TRAILER_H * 0.47);

      ctx.strokeStyle = 'rgba(245, 176, 65, 0.6)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(TRAILER_W * 0.5 - 150, TRAILER_H * 0.52);
      ctx.lineTo(TRAILER_W * 0.5 + 150, TRAILER_H * 0.52);
      ctx.stroke();

      ctx.fillStyle = '#F6EFE4';
      ctx.font = '600 18px "Plus Jakarta Sans", sans-serif';
      ctx.fillText('PRESENTS · SOME MEMORIES NEVER FADE', TRAILER_W * 0.5, TRAILER_H * 0.585);
    } else {
      const local = tSec - 2.25;
      const a = local < 0.45 ? local / 0.45 : tSec > 4.6 ? (5.0 - tSec) / 0.4 : 1;
      ctx.globalAlpha = Math.max(0, Math.min(1, a));
      ctx.textAlign = 'center';

      ctx.fillStyle = '#F5B041';
      ctx.font = '700 16px "JetBrains Mono", monospace';
      ctx.fillText('KERALA CHILDHOOD HIDE & SEEK', TRAILER_W * 0.5, TRAILER_H * 0.37);

      ctx.fillStyle = '#FEF3C7';
      ctx.font = '700 76px "Fraunces", Georgia, serif';
      ctx.fillText('KALIKKALAM · കളിക്കളം', TRAILER_W * 0.5, TRAILER_H * 0.49);

      ctx.fillStyle = '#DDD0BE';
      ctx.font = '500 20px "Plus Jakarta Sans", sans-serif';
      ctx.fillText('3 Heritage Maps · 4 Game Modes · Solo & Unlimited Multiplayer', TRAILER_W * 0.5, TRAILER_H * 0.58);
    }
    ctx.restore();
  }

  // 5. Chapter Title Lower-Third (Acts 1–4)
  if (overlay.actIndex >= 1 && overlay.actIndex <= 4) {
    const enter = Math.min(1, overlay.actProgress * 4.5);
    const exit = overlay.actProgress > 0.9 ? (1 - overlay.actProgress) / 0.1 : 1;
    const cardAlpha = Math.max(0, Math.min(1, enter * exit));

    ctx.save();
    ctx.globalAlpha = cardAlpha;
    const boxX = 42 - (1 - enter) * 28;
    const boxY = TRAILER_H - barH - 122;
    const boxW = 635;
    const boxH = 98;

    drawRoundedRect(ctx, boxX, boxY, boxW, boxH, 10);
    ctx.fillStyle = 'rgba(18, 13, 10, 0.86)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(245, 176, 65, 0.42)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Accent bar
    ctx.fillStyle = '#E09F3E';
    ctx.fillRect(boxX + 14, boxY + 14, 4, boxH - 28);

    ctx.textAlign = 'left';
    ctx.fillStyle = '#F5B041';
    ctx.font = '700 13px "JetBrains Mono", monospace';
    ctx.fillText(`${overlay.chapterLabel}  ·  ${overlay.modeBadge}`, boxX + 30, boxY + 32);

    ctx.fillStyle = '#F6EFE4';
    ctx.font = '700 24px "Fraunces", Georgia, serif';
    ctx.fillText(overlay.headline, boxX + 30, boxY + 62);

    ctx.fillStyle = '#D6C6B2';
    ctx.font = '500 14px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(overlay.subline, boxX + 30, boxY + 84);
    ctx.restore();
  }

  // 6. Action Callout Banner (Top Center inside cinema frame)
  if (overlay.actionCallout) {
    ctx.save();
    ctx.font = '700 14px "JetBrains Mono", monospace';
    const textW = ctx.measureText(overlay.actionCallout).width;
    const pillW = Math.min(TRAILER_W - 120, textW + 44);
    const pillX = (TRAILER_W - pillW) * 0.5;
    const pillY = barH + 18;

    drawRoundedRect(ctx, pillX, pillY, pillW, 34, 8);
    ctx.fillStyle = 'rgba(20, 14, 10, 0.88)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.55)';
    ctx.lineWidth = 1.25;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.fillStyle = '#FDE68A';
    ctx.fillText(overlay.actionCallout, TRAILER_W * 0.5, pillY + 22);
    ctx.restore();
  }

  // 7. Finale End Card (Act 5)
  if (overlay.actIndex === 5) {
    if (!overlay.showEndCard && overlay.actionCallout == null) {
      ctx.save();
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(254, 243, 199, 0.9)';
      ctx.font = '600 22px "Fraunces", Georgia, serif';
      ctx.fillText('Discover Old Trivandrum Memories Across Every Compound', TRAILER_W * 0.5, TRAILER_H - barH - 36);
      ctx.restore();
    }

    if (overlay.showEndCard) {
      const p = Math.min(1, (tSec - 42.3) / 0.8);
      ctx.save();
      ctx.globalAlpha = p;
      ctx.fillStyle = 'rgba(12, 9, 6, 0.78)';
      ctx.fillRect(0, barH, TRAILER_W, TRAILER_H - barH * 2);

      ctx.textAlign = 'center';
      ctx.fillStyle = '#F5B041';
      ctx.font = '400 17px "Yatra One", "JetBrains Mono", serif';
      ctx.fillText('CARNOS STUDIO · KERALA HERITAGE EDITION', TRAILER_W * 0.5, TRAILER_H * 0.34);

      ctx.fillStyle = '#FEF3C7';
      ctx.font = '700 72px "Fraunces", Georgia, serif';
      ctx.fillText('KALIKKALAM · കളിക്കളം', TRAILER_W * 0.5, TRAILER_H * 0.46);

      ctx.fillStyle = '#F6EFE4';
      ctx.font = '600 20px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(
        'Thangamudi · Venice of the East · Trivandrum',
        TRAILER_W * 0.5,
        TRAILER_H * 0.545,
      );

      drawRoundedRect(ctx, TRAILER_W * 0.5 - 245, TRAILER_H * 0.6, 490, 46, 10);
      ctx.fillStyle = '#E09F3E';
      ctx.fill();

      ctx.fillStyle = '#140F0B';
      ctx.font = '700 16px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(
        'PLAY SOLO OR UNLIMITED (∞) MULTIPLAYER NOW',
        TRAILER_W * 0.5,
        TRAILER_H * 0.6 + 29,
      );
      ctx.restore();
    }
  }

  // 8. Act Fade Transitions
  if (overlay.fadeBlackAlpha > 0.01) {
    ctx.fillStyle = `rgba(8, 6, 4, ${Math.min(1, overlay.fadeBlackAlpha)})`;
    ctx.fillRect(0, 0, TRAILER_W, TRAILER_H);
  }
}

export const GameplayTrailerModal: React.FC<GameplayTrailerModalProps> = ({ onClose }) => {
  const theaterRef = useRef<HTMLDivElement | null>(null);
  const glHostRef = useRef<HTMLDivElement | null>(null);
  const compositeCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const rendererRef = useRef<ThreeWorldRenderer | null>(null);
  const rendererMapIdRef = useRef<string | null>(null);
  const firedCuesRef = useRef<Set<string>>(new Set());

  const playingRef = useRef<boolean>(true);
  const timeRef = useRef<number>(0);
  const recordingRef = useRef<boolean>(false);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);

  const [isPlaying, setIsPlaying] = useState(true);
  const [currentTime, setCurrentTime] = useState(0);
  const [activeActIdx, setActiveActIdx] = useState(0);
  const [bgmTrack, setBgmTrack] = useState<TrailerBgmTrackId>(() => audioEngine.getTrailerTrack());
  const [muted, setMuted] = useState(() => audioEngine.isMuted());
  const [isRecording, setIsRecording] = useState(false);
  const [downloadStatus, setDownloadStatus] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const standalone = isStandaloneMode();
  const hostedUrl = getHostedGameUrl();
  const trailerDownloadHref = standalone
    ? hostedUrl
      ? `${hostedUrl}/api/export-trailer`
      : ''
    : '/api/export-trailer';

  const ensureRendererForMap = useCallback((mapId: string) => {
    if (rendererMapIdRef.current === mapId && rendererRef.current) {
      return rendererRef.current;
    }
    const host = glHostRef.current;
    if (!host) return null;

    if (rendererRef.current) {
      rendererRef.current.dispose();
      rendererRef.current = null;
      rendererMapIdRef.current = null;
    }

    const map = getResolvedMap(mapId, 1);
    const next = new ThreeWorldRenderer(host, map);
    next.setFixedRenderSize(TRAILER_W, TRAILER_H);
    rendererRef.current = next;
    rendererMapIdRef.current = mapId;
    return next;
  }, []);

  const renderCompositeAt = useCallback(
    (tSec: number, dt: number, triggerAudio: boolean) => {
      const frame = evaluateTrailerFrame(tSec);
      const glRenderer = ensureRendererForMap(frame.map.id);
      const canvas = compositeCanvasRef.current;
      if (!glRenderer || !canvas) return frame;

      glRenderer.renderFrame(frame.renderState, dt);

      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(glRenderer.getDomCanvas(), 0, 0, TRAILER_W, TRAILER_H);
        paintCinemaOverlay(ctx, frame.overlay, tSec);
      }

      if (triggerAudio) {
        audioEngine.setTrailerAct(frame.act.index);
        for (const item of frame.cues) {
          if (!firedCuesRef.current.has(item.id)) {
            firedCuesRef.current.add(item.id);
            audioEngine.playTrailerCue(item.cue);
          }
        }
      }

      return frame;
    },
    [ensureRendererForMap],
  );

  const stopRecordingInternal = useCallback((saveFile: boolean) => {
    const rec = recorderRef.current;
    recordingRef.current = false;
    setIsRecording(false);
    if (!rec) return;
    if (!saveFile) {
      rec.ondataavailable = null;
      rec.onstop = null;
    }
    if (rec.state !== 'inactive') {
      try {
        rec.stop();
      } catch {
        // Ignore stop errors
      }
    }
    recorderRef.current = null;
  }, []);

  const handleClose = useCallback(() => {
    stopRecordingInternal(false);
    audioEngine.stopTrailerBGM();
    if (rendererRef.current) {
      rendererRef.current.dispose();
      rendererRef.current = null;
      rendererMapIdRef.current = null;
    }
    onClose();
  }, [onClose, stopRecordingInternal]);

  // Start trailer BGM & playback RAF loop
  useEffect(() => {
    audioEngine.startTrailerBGM(0);

    let rafId = 0;
    let lastNow = performance.now();
    let uiSyncAccum = 0;

    // Paint initial frame immediately
    renderCompositeAt(0, 0.016, false);

    const tick = (now: number) => {
      const rawDt = Math.max(0.001, (now - lastNow) / 1000);
      lastNow = now;
      const dt = Math.min(rawDt, 0.05);

      if (playingRef.current) {
        let nextT = timeRef.current + dt;
        if (nextT >= TRAILER_TOTAL_DURATION) {
          if (recordingRef.current) {
            nextT = TRAILER_TOTAL_DURATION;
            timeRef.current = nextT;
            renderCompositeAt(nextT, dt, false);
            setCurrentTime(nextT);
            playingRef.current = false;
            setIsPlaying(false);
            audioEngine.setTrailerPaused(true);
            stopRecordingInternal(true);
            rafId = requestAnimationFrame(tick);
            return;
          }
          // Loop live trailer smoothly
          nextT = 0;
          firedCuesRef.current.clear();
        }
        timeRef.current = nextT;
        const frame = renderCompositeAt(nextT, dt, true);

        uiSyncAccum += dt;
        if (uiSyncAccum >= 0.08) {
          uiSyncAccum = 0;
          setCurrentTime(nextT);
          setActiveActIdx(frame.act.index);
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      stopRecordingInternal(false);
      audioEngine.stopTrailerBGM();
      if (rendererRef.current) {
        rendererRef.current.dispose();
        rendererRef.current = null;
        rendererMapIdRef.current = null;
      }
    };
  }, [renderCompositeAt, stopRecordingInternal]);

  const jumpToTime = useCallback(
    (targetSec: number, autoPlay = true) => {
      if (recordingRef.current) return;
      const clamped = Math.max(0, Math.min(TRAILER_TOTAL_DURATION - 0.05, targetSec));
      timeRef.current = clamped;
      // Clear cues after targetSec so jumping backward replays cues naturally
      firedCuesRef.current.clear();
      const frame = renderCompositeAt(clamped, 0.016, false);
      audioEngine.setTrailerAct(frame.act.index);
      setCurrentTime(clamped);
      setActiveActIdx(frame.act.index);

      if (autoPlay && !playingRef.current) {
        playingRef.current = true;
        setIsPlaying(true);
        audioEngine.setTrailerPaused(false);
      }
    },
    [renderCompositeAt],
  );

  const togglePlayPause = useCallback(() => {
    if (recordingRef.current) return;
    if (timeRef.current >= TRAILER_TOTAL_DURATION - 0.1) {
      jumpToTime(0, true);
      return;
    }
    const next = !playingRef.current;
    playingRef.current = next;
    setIsPlaying(next);
    audioEngine.setTrailerPaused(!next);
  }, [jumpToTime]);

  const toggleMute = useCallback(() => {
    const nextMuted = !audioEngine.isMuted();
    audioEngine.setMuted(nextMuted);
    setMuted(nextMuted);
  }, []);

  const handleSelectTrack = useCallback((trackId: TrailerBgmTrackId) => {
    setBgmTrack(trackId);
    audioEngine.setTrailerTrack(trackId);
  }, []);

  const handleToggleFullscreen = useCallback(() => {
    const el = theaterRef.current;
    if (!el) return;
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    } else {
      el.requestFullscreen?.().catch(() => {});
    }
  }, []);

  const handleDownloadVideo = useCallback(() => {
    if (recordingRef.current) {
      stopRecordingInternal(true);
      return;
    }
    setErrorMessage(null);
    setDownloadStatus(null);

    const canvas = compositeCanvasRef.current;
    if (!canvas || typeof MediaRecorder === 'undefined' || typeof canvas.captureStream !== 'function') {
      setErrorMessage(
        'Video recording is not supported in this browser. Try Chrome, Edge, or Firefox desktop to save .webm.',
      );
      return;
    }

    const mimeCandidates = [
      'video/webm;codecs=vp9,opus',
      'video/webm;codecs=vp8,opus',
      'video/webm;codecs=vp8',
      'video/webm',
    ];
    const mimeType = mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m)) ?? '';

    const videoStream = canvas.captureStream(30);
    const audioStream = audioEngine.getTrailerAudioStream();
    const combined = new MediaStream();
    videoStream.getVideoTracks().forEach((t) => combined.addTrack(t));
    if (audioStream) {
      audioStream.getAudioTracks().forEach((t) => combined.addTrack(t));
    }

    let recorder: MediaRecorder;
    try {
      recorder = mimeType
        ? new MediaRecorder(combined, { mimeType, videoBitsPerSecond: 4_500_000 })
        : new MediaRecorder(combined);
    } catch {
      setErrorMessage('Could not initialize video encoder in this browser.');
      return;
    }

    recordedChunksRef.current = [];
    recorder.ondataavailable = (evt) => {
      if (evt.data && evt.data.size > 0) {
        recordedChunksRef.current.push(evt.data);
      }
    };
    recorder.onstop = () => {
      const chunks = recordedChunksRef.current;
      recordedChunksRef.current = [];
      if (chunks.length === 0) return;
      const blob = new Blob(chunks, { type: mimeType || 'video/webm' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'Kalikkalam-Gameplay-Trailer.webm';
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 4000);
      setDownloadStatus(
        'Saved Kalikkalam-Gameplay-Trailer.webm (1280x720 HD with BGM) — ready to watch or share!',
      );
    };

    // Reset timeline to 0:00 and play through cleanly for recording
    firedCuesRef.current.clear();
    timeRef.current = 0;
    setCurrentTime(0);
    setActiveActIdx(0);
    audioEngine.startTrailerBGM(0);
    renderCompositeAt(0, 0.016, true);

    playingRef.current = true;
    setIsPlaying(true);
    recordingRef.current = true;
    setIsRecording(true);
    recorderRef.current = recorder;
    recorder.start(250);
  }, [renderCompositeAt, stopRecordingInternal]);

  // Keyboard shortcuts (Escape to close, Space to toggle play/pause)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        handleClose();
      } else if (e.key === ' ') {
        const tag = document.activeElement?.tagName;
        if (tag !== 'BUTTON' && tag !== 'INPUT') {
          e.preventDefault();
          togglePlayPause();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleClose, togglePlayPause]);

  const progressPct = Math.min(100, Math.round((currentTime / TRAILER_TOTAL_DURATION) * 100));

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label="Kalikkalam Official Gameplay Movie Trailer"
    >
      {/* Offscreen Fixed 1280x720 WebGL Render Host */}
      <div
        ref={glHostRef}
        aria-hidden="true"
        className="fixed -left-[9999px] top-0 w-[1280px] h-[720px] pointer-events-none opacity-0 overflow-hidden"
      />

      <div
        ref={theaterRef}
        className="w-full max-w-5xl rounded-xl bg-[#18120D] border border-amber-200/20 text-[#F6EFE4] shadow-2xl flex flex-col overflow-hidden max-h-[95vh]"
      >
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-5 py-3 border-b border-white/10 bg-[#140F0B]">
          <div>
            <p className="text-[11px] font-mono uppercase tracking-[0.18em] text-[#F5B041]">
              <span className="font-carnos text-sm tracking-[0.2em] text-[#FEF3C7] mr-1.5">Carnos</span>
              Theatrical Showcase · All Maps &amp; Levels
            </p>
            <h2 className="font-display text-lg sm:text-xl font-bold text-[#F6EFE4]">
              Kalikkalam — Gameplay Movie Trailer
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {trailerDownloadHref && (
              <a
                href={trailerDownloadHref}
                download="Kalikkalam-Gameplay-Trailer.mp4"
                className="min-h-[38px] px-3.5 py-2 rounded-lg bg-[#E09F3E] hover:bg-[#F59E0B] text-[#140F0B] text-xs font-bold transition-colors cursor-pointer whitespace-nowrap inline-flex items-center gap-1.5"
              >
                <svg
                  viewBox="0 0 16 16"
                  className="w-3.5 h-3.5 shrink-0"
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
                Download Trailer (.mp4)
              </a>
            )}

            <button
              type="button"
              onClick={handleDownloadVideo}
              className={`min-h-[38px] px-3.5 py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap inline-flex items-center gap-1.5 ${
                isRecording
                  ? 'bg-rose-600 hover:bg-rose-500 text-white'
                  : 'bg-[#2A1E15] border border-[#E89B3C]/50 hover:border-[#F5B041] text-[#FDE68A]'
              }`}
            >
              <svg
                viewBox="0 0 16 16"
                className="w-3.5 h-3.5 shrink-0"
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
              {isRecording
                ? `Stop & Save (${progressPct}%)`
                : 'Record Custom 3D (.webm)'}
            </button>

            <button
              type="button"
              onClick={handleClose}
              className="min-h-[38px] px-3.5 py-2 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              Close
            </button>
          </div>
        </div>

        {/* 16:9 Cinema Stage */}
        <div className="relative w-full bg-[#080604] flex items-center justify-center overflow-hidden">
          <canvas
            ref={compositeCanvasRef}
            width={TRAILER_W}
            height={TRAILER_H}
            onClick={togglePlayPause}
            className="w-full max-h-[60vh] aspect-video object-contain cursor-pointer block"
          />
        </div>

        {/* Cinema Transport & Chapter Jump Controls */}
        <div className="px-4 sm:px-5 py-3.5 bg-[#1B140F] border-t border-white/10 flex flex-col gap-3 overflow-y-auto">
          {/* Scrubber & Transport */}
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              disabled={isRecording}
              onClick={togglePlayPause}
              className="min-h-[36px] px-3.5 py-1.5 rounded-lg bg-[#E09F3E] hover:bg-[#F59E0B] disabled:opacity-50 text-[#140F0B] text-xs font-bold cursor-pointer whitespace-nowrap"
            >
              {isPlaying ? 'Pause' : 'Play Trailer'}
            </button>

            <button
              type="button"
              disabled={isRecording}
              onClick={() => jumpToTime(0, true)}
              className="min-h-[36px] px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 disabled:opacity-50 text-xs font-semibold text-[#F6EFE4] cursor-pointer whitespace-nowrap"
            >
              Restart
            </button>

            <div className="flex-1 min-w-[160px] flex items-center gap-2.5">
              <span className="text-xs font-mono text-[#F5B041] tabular-nums shrink-0">
                {formatTime(currentTime)}
              </span>
              <input
                type="range"
                min={0}
                max={TRAILER_TOTAL_DURATION}
                step={0.1}
                disabled={isRecording}
                value={currentTime}
                aria-label="Trailer timeline"
                onChange={(e) => jumpToTime(Number(e.target.value), true)}
                className="w-full accent-[#E09F3E] cursor-pointer disabled:opacity-50"
              />
              <span className="text-xs font-mono text-[#A89F8F] tabular-nums shrink-0">
                {formatTime(TRAILER_TOTAL_DURATION)}
              </span>
            </div>

            <button
              type="button"
              onClick={toggleMute}
              className="min-h-[36px] px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-semibold text-[#F6EFE4] cursor-pointer whitespace-nowrap"
            >
              {muted ? 'Unmute BGM' : 'Mute BGM'}
            </button>

            <button
              type="button"
              onClick={handleToggleFullscreen}
              className="min-h-[36px] px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-semibold text-[#F6EFE4] cursor-pointer whitespace-nowrap"
            >
              Fullscreen
            </button>
          </div>

          {/* All Maps & Levels Chapter Jump Strip + BGM Track Selector */}
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-1.5">
              {TRAILER_ACTS.map((act) => {
                const active = act.index === activeActIdx;
                const shortNames = [
                  'Prologue',
                  '01 · Thangamudi',
                  '02 · Freeze Tag',
                  '02b · 4-Box Hunt',
                  '03 · Trivandrum Storm',
                  'Finale',
                ];
                return (
                  <button
                    key={act.id}
                    type="button"
                    disabled={isRecording}
                    onClick={() => jumpToTime(act.startSec + 0.05, true)}
                    className={`px-2.5 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap disabled:opacity-50 ${
                      active
                        ? 'bg-[#E09F3E]/20 border border-[#F5B041] text-[#FDE68A]'
                        : 'bg-[#261D16] border border-white/10 text-[#C8BCA9] hover:border-amber-200/30 hover:text-[#F6EFE4]'
                    }`}
                  >
                    {shortNames[act.index] ?? act.title}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Trailer BGM Track">
              <span className="text-[11px] font-mono text-[#A89F8F] mr-1">BGM:</span>
              {TRAILER_BGM_TRACKS.map((trk) => {
                const selected = trk.id === bgmTrack;
                return (
                  <button
                    key={trk.id}
                    type="button"
                    disabled={isRecording}
                    onClick={() => handleSelectTrack(trk.id)}
                    className={`px-2.5 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap disabled:opacity-50 ${
                      selected
                        ? 'bg-emerald-500/20 border border-emerald-400/60 text-emerald-200'
                        : 'bg-[#261D16] border border-white/10 text-[#C8BCA9] hover:border-amber-200/30 hover:text-[#F6EFE4]'
                    }`}
                  >
                    {trk.label}
                  </button>
                );
              })}
            </div>
          </div>

          {isRecording && (
            <div className="px-3 py-2 rounded-lg bg-amber-500/15 border border-amber-400/40 text-xs text-amber-200 flex items-center justify-between gap-3 tabular-nums">
              <span>
                Recording 1280x720 HD Movie Trailer with live Kerala BGM &amp; SFX ({formatTime(currentTime)} / {formatTime(TRAILER_TOTAL_DURATION)})...
              </span>
              <span className="font-mono font-bold text-[#F5B041]">{progressPct}%</span>
            </div>
          )}

          {downloadStatus && (
            <div className="px-3 py-2 rounded-lg bg-emerald-500/15 border border-emerald-400/40 text-xs text-emerald-200">
              {downloadStatus}
            </div>
          )}

          {errorMessage && (
            <div className="px-3 py-2 rounded-lg bg-red-500/15 border border-red-400/40 text-xs text-red-200">
              {errorMessage}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
