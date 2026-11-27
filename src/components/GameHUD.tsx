import React, { useEffect, useRef, useState } from 'react';
import { getCopy } from '../game/i18n';
import type { AppLanguage } from '../game/settings';
import { type OldTrivandrumPhoto, getPhotoImageUrl } from '../game/trivandrumMemories';
import { HUDSnapshot, TeamChatMessage } from '../game/types';
import { TeamCommsPanel } from './TeamCommsPanel';

interface GameHUDProps {
  hud: HUDSnapshot;
  language?: AppLanguage;
  firstRunHint?: string | null;
  onDismissFirstRunHint?: () => void;
  onOpenSettings?: () => void;
  chatMessages: TeamChatMessage[];
  unreadChatCount: number;
  commsOpen: boolean;
  onToggleComms: () => void;
  onSendChat: (text: string, kind: 'QUICK' | 'TEXT') => void;
  onToggleMute: () => void;
  onPause: () => void;
  onTouchMove: (dx: number, dy: number) => void;
  onTouchInteract: () => void;
  onTouchPebble: () => void;
  onTouchSneak: (active: boolean) => void;
  onStartBoxHuntEarly?: () => void;
  memoriesUnlockedCount?: number;
  memoriesTotalCount?: number;
  onOpenMemories?: (photoId?: string | null) => void;
  recentMemoryToast?: {
    photo: OldTrivandrumPhoto;
    unlockedCount: number;
    totalCount: number;
  } | null;
  onDismissMemoryToast?: () => void;
}

function formatSeconds(sec: number): string {
  const safe = Math.max(0, sec);
  const mins = Math.floor(safe / 60);
  const rem = Math.floor(safe % 60);
  return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

export const GameHUD: React.FC<GameHUDProps> = ({
  hud,
  language = 'en',
  firstRunHint = null,
  onDismissFirstRunHint,
  onOpenSettings,
  chatMessages,
  unreadChatCount,
  commsOpen,
  onToggleComms,
  onSendChat,
  onToggleMute,
  onPause,
  onTouchMove,
  onTouchInteract,
  onTouchPebble,
  onTouchSneak,
  onStartBoxHuntEarly,
  memoriesUnlockedCount = 0,
  memoriesTotalCount = 5,
  onOpenMemories,
  recentMemoryToast = null,
  onDismissMemoryToast,
}) => {
  const copy = getCopy(language);
  const [tasksExpanded, setTasksExpanded] = useState(() =>
    typeof window === 'undefined' ? true : window.innerWidth >= 768,
  );
  const [isTouchViewport, setIsTouchViewport] = useState(() => {
    if (typeof window === 'undefined') return false;
    return (
      window.matchMedia?.('(pointer: coarse)').matches ||
      navigator.maxTouchPoints > 0 ||
      window.innerWidth < 1024
    );
  });
  const [sneakLocked, setSneakLocked] = useState(false);
  const [knobOffset, setKnobOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const joyBaseRef = useRef<HTMLDivElement | null>(null);
  const activePointerIdRef = useRef<number | null>(null);

  useEffect(() => {
    const checkViewport = () => {
      setIsTouchViewport(
        window.matchMedia?.('(pointer: coarse)').matches ||
          navigator.maxTouchPoints > 0 ||
          window.innerWidth < 1024,
      );
    };
    window.addEventListener('resize', checkViewport);
    return () => window.removeEventListener('resize', checkViewport);
  }, []);

  useEffect(() => {
    if (hud.isFrozen || hud.isCaught) {
      setSneakLocked(false);
      onTouchSneak(false);
    }
  }, [hud.isFrozen, hud.isCaught, onTouchSneak]);

  const updateJoystickFromClient = (clientX: number, clientY: number) => {
    const el = joyBaseRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width * 0.5;
    const cy = rect.top + rect.height * 0.5;
    const maxR = rect.width * 0.36;
    const dxRaw = clientX - cx;
    const dyRaw = clientY - cy;
    const distRaw = Math.hypot(dxRaw, dyRaw);
    const clampedDist = Math.min(distRaw, maxR);
    const angle = Math.atan2(dyRaw, dxRaw);
    const kx = distRaw > 0.5 ? Math.cos(angle) * clampedDist : 0;
    const ky = distRaw > 0.5 ? Math.sin(angle) * clampedDist : 0;
    setKnobOffset({ x: kx, y: ky });

    const norm = distRaw > 6 ? clampedDist / maxR : 0;
    if (norm <= 0) {
      onTouchMove(0, 0);
    } else {
      onTouchMove(Math.cos(angle) * norm, Math.sin(angle) * norm);
    }
  };

  const resetJoystick = () => {
    activePointerIdRef.current = null;
    setKnobOffset({ x: 0, y: 0 });
    onTouchMove(0, 0);
  };

  const handleToggleTouchSneak = () => {
    const next = !sneakLocked;
    setSneakLocked(next);
    onTouchSneak(next);
  };

  const isSeeker = hud.playerRole === 'SEEKER';
  const roleMessages = chatMessages.filter((m) => m.role === hud.playerRole);
  const latestMsg = roleMessages.length > 0 ? roleMessages[roleMessages.length - 1] : null;
  const completedTasksCount = hud.tasks.filter((t) => t.completed).length;

  const hasShadowGrace = !hud.isHidden && (hud.exitGraceLeft ?? 0) > 0;

  const statusColor =
    hud.stealthStatus === 'CAUGHT'
      ? 'text-red-400'
      : hud.stealthStatus === 'FROZEN'
        ? 'text-sky-300'
        : hud.stealthStatus === 'SPOTTED'
          ? 'text-red-400'
          : hud.stealthStatus === 'SUSPICIOUS'
            ? 'text-amber-400'
            : hud.stealthStatus === 'SEEKING'
              ? 'text-amber-300'
              : hud.stealthStatus === 'HIDDEN'
                ? hud.hiddenCoverTier === 'SEALED_COVER'
                  ? 'text-emerald-300'
                  : hud.hiddenCoverTier === 'PILLAR_SHADOW'
                    ? 'text-sky-300'
                    : 'text-emerald-400'
                : hasShadowGrace
                  ? 'text-sky-300'
                  : hud.stealthStatus === 'COUNTDOWN'
                    ? 'text-amber-300'
                    : 'text-[#E7DFD0]';

  const statusLabel =
    hud.stealthStatus === 'COUNTDOWN'
      ? isSeeker
        ? `Counting ${Math.ceil(hud.headStartLeft)}s`
        : `Head Start ${Math.ceil(hud.headStartLeft)}s`
      : hud.stealthStatus === 'CAUGHT'
        ? 'Caught'
        : hud.stealthStatus === 'FROZEN'
          ? 'Frozen'
          : hud.stealthStatus === 'SEEKING'
            ? 'Seeking'
            : hud.stealthStatus === 'SPOTTED'
              ? 'Kandu!'
              : hud.stealthStatus === 'SUSPICIOUS'
                ? 'Suspicious'
                : hud.stealthStatus === 'HIDDEN'
                  ? hud.hiddenCoverTier === 'SEALED_COVER'
                    ? 'Deep Cover'
                    : hud.hiddenCoverTier === 'PILLAR_SHADOW'
                      ? 'Pillar Shadow'
                      : 'Camouflaged'
                  : hud.stealthSource === 'PILLAR_COVER'
                    ? 'Pillar Cover'
                    : hud.stealthSource === 'DARK_CORNER'
                      ? 'Dark Corner'
                      : hud.stealthSource === 'SHADOW_ZONE'
                        ? 'Shadow Zone'
                        : hasShadowGrace
                          ? 'Shadow Grace'
                          : hud.isSneaking
                            ? 'Sneaking'
                            : 'Unseen';

  const stealthPercent = Math.round(
    Math.max(0, Math.min(1, hud.stealthLevel ?? (hud.isHidden ? 0.94 : 0.35))) * 100,
  );
  const stealthBarColor =
    hud.stealthStatus === 'CAUGHT' || hud.stealthStatus === 'SPOTTED'
      ? 'bg-rose-500'
      : hud.stealthStatus === 'FROZEN'
        ? 'bg-sky-400'
        : stealthPercent >= 75
          ? 'bg-emerald-400'
          : stealthPercent >= 45
            ? 'bg-sky-400'
            : 'bg-amber-400';

  const stealthPercentTone =
    hud.stealthStatus === 'CAUGHT' || hud.stealthStatus === 'SPOTTED'
      ? 'text-rose-400'
      : stealthPercent >= 75
        ? 'text-emerald-300'
        : stealthPercent >= 45
          ? 'text-sky-300'
          : 'text-amber-300';

  const stealthTierLabel =
    hud.stealthStatus === 'CAUGHT'
      ? copy.hudStealthExposed
      : hud.stealthStatus === 'FROZEN'
        ? 'Frozen'
        : hud.stealthStatus === 'SPOTTED'
          ? copy.hudStealthExposed
          : stealthPercent >= 75
            ? copy.hudStealthConcealed
            : stealthPercent >= 45
              ? copy.hudStealthLowProfile
              : copy.hudStealthVisible;

  const stealthContextText =
    hud.lightningActive
      ? 'Lightning exposed'
      : hud.stealthDetail ??
        (hud.inShadowZone
          ? 'Vilakku Shadow'
          : hud.inLightPool
            ? 'Lit by Vilakku'
            : 'Open ground');

  const promptText = hud.nearbyPrompt ?? '';
  let touchPrimaryLabel = 'Hide / Bell';
  let touchPrimaryTone: 'amber' | 'emerald' | 'sky' = 'amber';
  if (isSeeker) {
    touchPrimaryLabel =
      hud.gameMode === 'BOX_HUNT' && hud.boxHuntState?.phase === 'HIDING_BOXES'
        ? 'Place Box'
        : hud.gameMode === 'FREEZE_TAG'
          ? 'Freeze / Check'
          : hud.gameMode === 'FLAG_HOIST' &&
              hud.flagState?.status === 'CARRIED' &&
              (hud.flagState.catchesUsed ?? 0) < (hud.flagState.maxCatches ?? 2)
            ? `Catch Flag (${hud.flagState.catchesUsed ?? 0}/${hud.flagState.maxCatches ?? 2})`
            : promptText.includes('Relight Vilakku')
              ? 'Relight Lamp'
              : 'Tag / Check';
  } else if (hud.isHidden) {
    const lbl = (hud.hiddenSpotLabel ?? '').toLowerCase();
    touchPrimaryLabel = lbl.includes('pillar')
      ? 'Leave Pillar'
      : lbl.includes('chest')
        ? 'Exit Chest'
        : 'Exit Cover';
    touchPrimaryTone = 'emerald';
  } else if (promptText.includes('Unfreeze')) {
    touchPrimaryLabel = 'Unfreeze Ally!';
    touchPrimaryTone = 'sky';
  } else if (promptText.includes('Hidden Box')) {
    touchPrimaryLabel = 'Open Box!';
    touchPrimaryTone = 'emerald';
  } else if (promptText.includes('Brass Bell')) {
    touchPrimaryLabel = 'Ring Brass Bell';
    touchPrimaryTone = 'amber';
  } else if (promptText.includes('Extinguish Vilakku')) {
    touchPrimaryLabel = 'Extinguish Lamp';
    touchPrimaryTone = 'sky';
  } else if (promptText.includes('Flash Vilakku')) {
    touchPrimaryLabel = 'Flash & Relight!';
    touchPrimaryTone = 'amber';
  } else if (promptText.includes('Relight Vilakku')) {
    touchPrimaryLabel = 'Relight Lamp';
    touchPrimaryTone = 'amber';
  } else if (promptText.includes('Pillar')) {
    touchPrimaryLabel = 'Hide Behind Pillar';
    touchPrimaryTone = 'emerald';
  } else if (promptText.includes('Chest')) {
    touchPrimaryLabel = 'Hide in Chest';
    touchPrimaryTone = 'emerald';
  } else if (promptText.includes('Hide in') || promptText.includes('Hide')) {
    touchPrimaryLabel = 'Take Cover';
    touchPrimaryTone = 'emerald';
  } else if (hud.gameMode === 'FREEZE_TAG') {
    touchPrimaryLabel = 'Unfreeze / Hide';
  } else if (hud.gameMode === 'BOX_HUNT' && hud.boxHuntState?.phase === 'FINDING_BOXES') {
    touchPrimaryLabel = 'Open / Hide';
  } else if (hud.gameMode === 'FLAG_HOIST') {
    touchPrimaryLabel = 'Flag / Hide';
  }

  return (
    <div className="pointer-events-none absolute inset-0 z-20 flex flex-col justify-between p-2 sm:p-4 md:p-5 select-none">
      {/* Top Perimeter Row */}
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-1.5 sm:gap-4">
        {/* Left: Core Metrics + Map-Specific Live Tasks */}
        <div className="flex flex-col items-start gap-1 sm:gap-2 min-w-0">
          <div className="flex flex-wrap items-center gap-x-2 sm:gap-x-3.5 gap-y-0.5 px-2.5 sm:px-3.5 py-1 sm:py-2 rounded-lg bg-[#1B140E]/92 border border-amber-200/15 text-[11px] sm:text-xs md:text-sm max-w-full">
            <span className="font-display font-semibold text-[#F4EDE0] truncate max-w-[115px] sm:max-w-none">
              {hud.mapName}
            </span>
            <span aria-hidden="true" className="text-white/25">·</span>

            <span className={isSeeker ? 'font-semibold text-amber-300' : 'font-semibold text-emerald-400'}>
              {isSeeker ? copy.hudSeeking : copy.hudHiding}
            </span>

            <span aria-hidden="true" className="text-white/25">·</span>

            <span className="text-[#D6C7B2] tabular-nums">
              {hud.gameMode === 'FREEZE_TAG' ? 'Free: ' : 'Hiders: '}
              <strong className="text-[#F4EDE0]">{hud.hidersAlive}/{hud.hidersTotal}</strong>
            </span>

            <span aria-hidden="true" className="text-white/25">·</span>

            {hud.gameMode === 'FREEZE_TAG' ? (
              <span className="text-sky-300 font-semibold tabular-nums">
                Freeze Tag · {hud.frozenHidersCount} Frozen
                {(hud.eliminatedCount ?? 0) > 0 ? ` · ${hud.eliminatedCount} Out` : ''}
                {!isSeeker ? ` · Freezes: ${hud.freezeCount ?? 0}/${hud.maxFreezes ?? 3}` : ''}
              </span>
            ) : hud.gameMode === 'BOX_HUNT' && hud.boxHuntState ? (
              <>
                <span
                  className={`font-semibold ${
                    hud.boxHuntState.phase === 'HIDING_BOXES' ? 'text-amber-300' : 'text-emerald-400'
                  }`}
                >
                  {hud.boxHuntState.phase === 'HIDING_BOXES' ? 'Hide Boxes' : 'Find Boxes'}
                </span>
                <span aria-hidden="true" className="text-white/25">·</span>
                <span className="text-[#F4EDE0] font-semibold tabular-nums">
                  {hud.boxHuntState.phase === 'HIDING_BOXES'
                    ? `Placed ${hud.boxHuntState.boxes.length}/${hud.boxHuntState.totalBoxes}`
                    : `Found ${hud.boxHuntState.boxes.filter((b) => b.found).length}/${hud.boxHuntState.totalBoxes}`}
                </span>
              </>
            ) : hud.gameMode === 'FLAG_HOIST' ? (
              <span className="text-amber-300 font-semibold tabular-nums">
                Flag Hoist · {hud.flagState?.catchesUsed ?? 0}/{hud.flagState?.maxCatches ?? 2} Catches
              </span>
            ) : hud.gameMode === 'HIDE_SURVIVAL' ? (
              <span
                className={`font-semibold tabular-nums ${
                  hud.escapeJettyOpenIn !== null && hud.escapeJettyOpenIn <= 0
                    ? 'text-emerald-400'
                    : 'text-sky-300'
                }`}
              >
                {hud.escapeJettyOpenIn !== null && hud.escapeJettyOpenIn > 0
                  ? `No Lamps · Jetty in ${Math.ceil(hud.escapeJettyOpenIn)}s`
                  : 'No Lamps · Escape Jetty Open'}
              </span>
            ) : (
              <div className="flex items-center gap-1.5 tabular-nums">
                <svg viewBox="0 0 16 16" className="w-4 h-4 text-amber-400" fill="currentColor">
                  <path d="M8 1.5c1.5 2 2 3.2 0 4.5-2-1.3-1.5-2.5 0-4.5zM4 7.5h8l-1.5 2h-5L4 7.5zM7 9.5h2v4H7v-4zm-3 4h8l1 1.5H3l1-1.5z" />
                </svg>
                <span className={hud.checkpointsLit >= hud.checkpointsTotal ? 'text-emerald-400 font-semibold' : 'text-[#F4EDE0]'}>
                  {hud.checkpointsLit}/{hud.checkpointsTotal} Lamps
                </span>
              </div>
            )}

            {hud.flagState && (
              <>
                <span aria-hidden="true" className="text-white/25">·</span>
                <span
                  className={`font-semibold tabular-nums ${
                    hud.flagState.status === 'HOISTED'
                      ? 'text-emerald-400'
                      : hud.flagState.status === 'CARRIED'
                        ? 'text-rose-300'
                        : 'text-amber-300'
                  }`}
                >
                  {hud.flagState.status === 'HOISTED'
                    ? 'Flag Hoisted'
                    : hud.flagState.status === 'CARRIED'
                      ? `Flag: ${hud.flagState.carrierName ?? 'Carried'}`
                      : hud.flagState.status === 'DROPPED'
                        ? 'Flag Dropped'
                        : 'Flag Ready'}
                </span>
              </>
            )}

            <span aria-hidden="true" className="text-white/25">·</span>

            {hud.gameMode === 'BOX_HUNT' && hud.boxHuntState ? (
              <span
                className={`font-mono tabular-nums ${
                  hud.boxHuntState.phaseTimeLeft <= 20 ? 'text-amber-300 font-semibold' : 'text-[#F4EDE0]'
                }`}
              >
                {formatSeconds(hud.boxHuntState.phaseTimeLeft)}{' '}
                {hud.boxHuntState.phase === 'HIDING_BOXES' ? 'to hide' : 'to find'}
              </span>
            ) : hud.matchTimeLeft !== null ? (
              <span
                className={`font-mono tabular-nums ${
                  hud.matchTimeLeft <= 20 ? 'text-amber-300 font-semibold' : 'text-[#F4EDE0]'
                }`}
              >
                {formatSeconds(hud.matchTimeLeft)} left
              </span>
            ) : (
              <span
                className={`font-mono tabular-nums ${
                  hud.elapsedTime > hud.parTime ? 'text-amber-300' : 'text-[#F4EDE0]'
                }`}
              >
                {formatSeconds(hud.elapsedTime)} / {formatSeconds(hud.parTime)}
              </span>
            )}

            {!isSeeker && (
              <>
                <span aria-hidden="true" className="text-white/25">·</span>
                <span className="text-[#D6C7B2] tabular-nums">
                  Pebbles: <strong className="text-[#F4EDE0]">{hud.pebbles}</strong>
                </span>
              </>
            )}

            {hud.speedBoostLeft > 0 && (
              <>
                <span aria-hidden="true" className="text-white/25">·</span>
                <span className="text-emerald-400 font-semibold tabular-nums">
                  Elaneer {hud.speedBoostLeft.toFixed(1)}s
                </span>
              </>
            )}

            <span aria-hidden="true" className="text-white/25 hidden sm:inline">·</span>
            <span
              className={`font-medium tabular-nums hidden sm:inline ${
                hud.weatherState.current === 'MONSOON_RAIN'
                  ? 'text-sky-300'
                  : hud.weatherState.current === 'THICK_MIST'
                    ? 'text-slate-300'
                    : 'text-[#D6C7B2]'
              }`}
            >
              {hud.weatherState.label}
              {hud.weatherState.current !== 'CLEAR' &&
                (isSeeker
                  ? ` (${Math.round((hud.weatherState.seekerVisionMult - 1) * 100)}% Sight)`
                  : hud.inOpenArea && hud.speedBoostLeft <= 0
                    ? ' · Open Slow'
                    : ' · Sheltered')}
            </span>

            {!isSeeker && hud.gameMode !== 'FREEZE_TAG' && (
              <>
                <span aria-hidden="true" className="text-white/25">·</span>
                <div className="flex items-center gap-1 tabular-nums" aria-label={`${hud.chancesLeft} escape chances remaining`}>
                  {Array.from({ length: hud.maxChances }).map((_, idx) => (
                    <svg
                      key={idx}
                      viewBox="0 0 16 16"
                      className={`w-3.5 h-3.5 ${idx < hud.chancesLeft ? 'text-emerald-400' : 'text-white/15'}`}
                      fill="currentColor"
                    >
                      <path d="M8 1.5L2.5 4v4.2c0 3.3 2.3 5.7 5.5 6.3 3.2-.6 5.5-3 5.5-6.3V4L8 1.5z" />
                    </svg>
                  ))}
                  <span className="ml-0.5 text-xs text-[#D6C7B2]">{hud.chancesLeft}/{hud.maxChances}</span>
                </div>
              </>
            )}
          </div>

          {/* Map-Specific Live Tasks Checklist */}
          {hud.tasks.length > 0 && (
            <div className="pointer-events-auto rounded-lg bg-[#1B140E]/92 border border-amber-200/15 px-3 py-1.5 sm:py-2 max-w-[270px] sm:max-w-[310px]">
              <button
                type="button"
                onClick={() => setTasksExpanded((prev) => !prev)}
                className="w-full flex items-center justify-between gap-4 text-[11px] sm:text-xs font-semibold text-[#E09F3E] cursor-pointer min-h-[28px]"
              >
                <span>
                  {isSeeker ? 'Seeker Tasks' : 'Compound Tasks'} · {completedTasksCount}/{hud.tasks.length}
                </span>
                <span className="text-[11px] text-[#A89F8F] font-normal">
                  {tasksExpanded ? 'Hide' : 'Show'}
                </span>
              </button>

              {tasksExpanded && (
                <div className="mt-1.5 pt-1.5 border-t border-white/8 space-y-1.5">
                  {hud.tasks.map((t) => (
                    <div
                      key={t.id}
                      className="flex items-center justify-between gap-3 text-[11px] leading-tight"
                    >
                      <span
                        className={
                          t.completed
                            ? 'text-emerald-400 line-through decoration-emerald-500/60'
                            : t.failed
                              ? 'text-red-300/80'
                              : 'text-[#EAE2D3]'
                        }
                      >
                        {t.label}
                      </span>
                      <span
                        className={`font-mono shrink-0 tabular-nums ${
                          t.completed
                            ? 'text-emerald-400 font-semibold'
                            : t.failed
                              ? 'text-red-400'
                              : 'text-[#A89F8F]'
                        }`}
                      >
                        {t.progressText}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Right Stealth / Seeking Status + Comms + Controls */}
        <div
          onPointerDown={(e) => e.stopPropagation()}
          className="flex items-center justify-end gap-1.5 sm:gap-2 shrink-0 flex-wrap"
        >
          {isSeeker ? (
            <div className="flex items-center gap-1.5 px-2.5 sm:px-3 min-h-[38px] sm:min-h-[44px] rounded-lg bg-[#1B140E]/92 border border-amber-200/15 text-[11px] sm:text-xs font-semibold tracking-wide tabular-nums">
              <svg viewBox="0 0 16 16" className={`w-3.5 h-3.5 sm:w-4 sm:h-4 ${statusColor}`} fill="currentColor">
                <path d="M8 2a6 6 0 1 0 0 12A6 6 0 0 0 8 2zm0 2.5a1 1 0 1 1 0 2 1 1 0 0 1 0-2zm-1 3.5h2v4H7V8z" />
              </svg>
              <span className={statusColor}>{statusLabel}</span>
              {hud.lightningActive && (
                <span className="text-sky-200 font-semibold">· Lightning</span>
              )}
            </div>
          ) : (
            <div
              role="meter"
              aria-label="Stealth visibility meter"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={stealthPercent}
              aria-valuetext={`${stealthPercent}% stealth, ${stealthContextText}`}
              className="flex flex-col justify-center gap-1 px-2.5 sm:px-3 py-1.5 min-w-[172px] sm:min-w-[216px] min-h-[44px] rounded-lg bg-[#1B140E]/94 border border-amber-200/20 text-[11px] sm:text-xs tabular-nums"
            >
              <div className="flex items-center justify-between gap-2.5">
                <div className="flex items-center gap-1.5 min-w-0">
                  <svg viewBox="0 0 16 16" className={`w-3.5 h-3.5 shrink-0 ${statusColor}`} fill="currentColor">
                    {hud.stealthStatus === 'HIDDEN' ||
                    hud.stealthSource === 'PILLAR_COVER' ||
                    hud.stealthSource === 'DARK_CORNER' ||
                    hud.stealthSource === 'SHADOW_ZONE' ||
                    hasShadowGrace ? (
                      <path d="M2 8s2.4-4 6-4 6 4 6 4-2.4 4-6 4-6-4-6-4zm6 2a2 2 0 1 0 0-4 2 2 0 0 0 0 4z" />
                    ) : (
                      <path d="M8 2a6 6 0 1 0 0 12A6 6 0 0 0 8 2zm0 2.5a1 1 0 1 1 0 2 1 1 0 0 1 0-2zm-1 3.5h2v4H7V8z" />
                    )}
                  </svg>
                  <span className={`font-semibold truncate ${statusColor}`}>{statusLabel}</span>
                </div>
                <span className={`font-mono font-bold shrink-0 ${stealthPercentTone}`}>
                  {stealthPercent}%
                </span>
              </div>

              <div className="relative h-2 w-full rounded-sm bg-black/60 border border-white/10 overflow-hidden">
                <div
                  style={{ transform: `scaleX(${Math.max(0.03, stealthPercent / 100)})` }}
                  className={`h-full w-full origin-left transition-transform duration-150 ease-out ${stealthBarColor}`}
                />
                <span aria-hidden="true" className="absolute inset-y-0 left-1/4 w-px bg-white/15" />
                <span aria-hidden="true" className="absolute inset-y-0 left-1/2 w-px bg-white/20" />
                <span aria-hidden="true" className="absolute inset-y-0 left-3/4 w-px bg-white/15" />
              </div>

              <div className="flex items-center justify-between gap-2 text-[10px] leading-none text-[#C8BCA9]">
                <span className="truncate">{stealthContextText}</span>
                {(hud.blindedSeekersCount ?? 0) > 0 ? (
                  <span className="text-yellow-300 font-semibold shrink-0">
                    {hud.blindedSeekersCount} Blinded
                  </span>
                ) : (
                  <span className="shrink-0 text-[#A89F8F]">{stealthTierLabel}</span>
                )}
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={onToggleComms}
            className={`pointer-events-auto min-w-[44px] min-h-[44px] px-2.5 sm:px-3 rounded-lg border text-[11px] sm:text-xs font-semibold cursor-pointer whitespace-nowrap tabular-nums ${
              commsOpen
                ? isSeeker
                  ? 'bg-amber-400 text-[#111914] border-amber-300'
                  : 'bg-emerald-500 text-[#0B1410] border-emerald-400'
                : 'bg-[#1B140E]/92 border-white/10 hover:border-white/30 text-[#F4EDE0]'
            }`}
          >
            <span className="sm:hidden">Comms</span>
            <span className="hidden sm:inline">{isSeeker ? 'Seeker Comms' : 'Hider Comms'}</span>
            {!commsOpen && unreadChatCount > 0 ? ` (${unreadChatCount})` : ''}
          </button>

          <button
            type="button"
            onClick={onToggleMute}
            aria-label={hud.muted ? 'Unmute audio' : 'Mute audio'}
            className="pointer-events-auto min-w-[44px] min-h-[44px] px-2.5 sm:px-3 rounded-lg bg-[#1B140E]/92 border border-amber-200/15 hover:border-white/30 text-[11px] sm:text-xs font-medium text-[#F4EDE0] cursor-pointer whitespace-nowrap"
          >
            {hud.muted ? copy.hudMuted : copy.hudSound}
          </button>

          {onOpenSettings && (
            <button
              type="button"
              onClick={onOpenSettings}
              aria-label="Open settings"
              className="pointer-events-auto min-w-[44px] min-h-[44px] px-2.5 sm:px-3 rounded-lg bg-[#1B140E]/92 border border-amber-200/15 hover:border-[#F5B041] text-[11px] sm:text-xs font-medium text-[#FDE68A] cursor-pointer whitespace-nowrap"
            >
              {copy.settings}
            </button>
          )}

          {onOpenMemories && (
            <button
              type="button"
              onClick={() => onOpenMemories(null)}
              aria-label="Open Old Trivandrum photo album"
              className="pointer-events-auto min-w-[44px] min-h-[44px] px-2.5 sm:px-3 rounded-lg bg-[#241A12]/95 border border-[#E89B3C]/40 hover:border-[#F5B041] text-[11px] sm:text-xs font-semibold text-[#FDE68A] cursor-pointer whitespace-nowrap tabular-nums"
            >
              {copy.hudPhotos} {memoriesUnlockedCount}/{memoriesTotalCount}
            </button>
          )}

          <button
            type="button"
            onClick={onPause}
            aria-label="Pause or menu"
            className="pointer-events-auto min-w-[44px] min-h-[44px] px-3 sm:px-3.5 rounded-lg bg-[#1B140E]/92 border border-amber-200/15 hover:border-white/30 text-[11px] sm:text-xs font-medium text-[#F4EDE0] cursor-pointer whitespace-nowrap"
          >
            {copy.hudMenu}
          </button>
        </div>
      </div>

      {/* Urgent Match Alert Banner */}
      {hud.alertBanner && (
        <div className="mx-auto px-3.5 py-1.5 sm:px-4 sm:py-2 rounded-lg bg-[#240B0E]/95 border border-rose-500/75 text-[11px] sm:text-xs md:text-sm font-semibold text-rose-100 shadow-lg text-center max-w-xl">
          {hud.alertBanner}
        </div>
      )}

      {/* First-Run Live Onboarding Hint */}
      {firstRunHint && (
        <div
          onPointerDown={(e) => e.stopPropagation()}
          className="pointer-events-auto mx-auto flex items-center gap-3 px-3.5 py-2 rounded-lg bg-[#211913]/95 border border-emerald-400/50 text-xs text-emerald-100 shadow-xl max-w-xl"
        >
          <span className="leading-snug">{firstRunHint}</span>
          {onDismissFirstRunHint && (
            <button
              type="button"
              onClick={onDismissFirstRunHint}
              className="px-2.5 py-1 rounded bg-white/10 hover:bg-white/20 text-[11px] font-semibold text-[#F6EFE4] cursor-pointer whitespace-nowrap shrink-0"
            >
              Got it
            </button>
          )}
        </div>
      )}

      {/* Collectible Memory Photo Discovery Toast */}
      {recentMemoryToast && (
        <div
          onPointerDown={(e) => e.stopPropagation()}
          className="pointer-events-auto mx-auto flex items-center gap-3 px-3 py-2 rounded-xl bg-[#221810]/96 border border-[#F5B041]/70 shadow-2xl max-w-md"
        >
          <img
            src={getPhotoImageUrl(recentMemoryToast.photo)}
            alt={recentMemoryToast.photo.title}
            referrerPolicy="no-referrer"
            className="w-12 h-10 rounded object-cover border border-amber-200/30 shrink-0"
          />
          <button
            type="button"
            onClick={() => onOpenMemories?.(recentMemoryToast.photo.id)}
            className="text-left min-w-0 flex-1 cursor-pointer"
          >
            <div className="text-[10px] font-semibold tracking-wider uppercase text-[#F5B041] tabular-nums">
              Old Trivandrum Photo Unlocked ({recentMemoryToast.unlockedCount}/{recentMemoryToast.totalCount})
            </div>
            <div className="text-xs sm:text-sm font-display font-bold text-[#F6EFE4] truncate">
              {recentMemoryToast.photo.title}
            </div>
            <div className="text-[10px] text-[#C8BCA9]">Click to view in Memories Album</div>
          </button>
          {onDismissMemoryToast && (
            <button
              type="button"
              onClick={onDismissMemoryToast}
              aria-label="Dismiss photo notification"
              className="w-7 h-7 rounded-lg bg-white/8 hover:bg-white/15 text-xs text-[#D6C7B2] cursor-pointer shrink-0"
            >
              ✕
            </button>
          )}
        </div>
      )}

      {/* Bottom Row: Virtual Analog Joystick + Prompt Banner + Touch Action Cluster + Team Comms */}
      <div className="flex items-end justify-between gap-2 sm:gap-4">
        {/* Smooth 360-Degree Virtual Analog Joystick on Mobile/Touch Viewports */}
        {isTouchViewport && (
          <div
            ref={joyBaseRef}
            aria-label="Movement joystick"
            onPointerDown={(e) => {
              e.stopPropagation();
              e.preventDefault();
              activePointerIdRef.current = e.pointerId;
              try {
                e.currentTarget.setPointerCapture(e.pointerId);
              } catch {
                // Ignore capture failures
              }
              updateJoystickFromClient(e.clientX, e.clientY);
            }}
            onPointerMove={(e) => {
              if (activePointerIdRef.current !== e.pointerId) return;
              updateJoystickFromClient(e.clientX, e.clientY);
            }}
            onPointerUp={(e) => {
              if (activePointerIdRef.current !== e.pointerId) return;
              try {
                e.currentTarget.releasePointerCapture(e.pointerId);
              } catch {
                // Ignore release failures
              }
              resetJoystick();
            }}
            onPointerCancel={resetJoystick}
            className="pointer-events-auto relative w-32 h-32 rounded-full bg-[#1B140E]/78 border-2 border-amber-200/30 shadow-xl touch-none flex items-center justify-center shrink-0"
          >
            <div className="absolute inset-3 rounded-full border border-white/10 pointer-events-none" />
            {/* 4-direction subtle compass guide ticks */}
            <span className="absolute top-1.5 left-1/2 -translate-x-1/2 w-1 h-1.5 rounded-sm bg-amber-200/45 pointer-events-none" aria-hidden="true" />
            <span className="absolute bottom-1.5 left-1/2 -translate-x-1/2 w-1 h-1.5 rounded-sm bg-amber-200/45 pointer-events-none" aria-hidden="true" />
            <span className="absolute left-1.5 top-1/2 -translate-y-1/2 w-1.5 h-1 rounded-sm bg-amber-200/45 pointer-events-none" aria-hidden="true" />
            <span className="absolute right-1.5 top-1/2 -translate-y-1/2 w-1.5 h-1 rounded-sm bg-amber-200/45 pointer-events-none" aria-hidden="true" />
            <div
              style={{
                transform: `translate3d(${knobOffset.x}px, ${knobOffset.y}px, 0)`,
              }}
              className={`w-12 h-12 rounded-full border-2 shadow-lg pointer-events-none transition-transform duration-75 ${
                hud.isFrozen
                  ? 'bg-sky-400/35 border-sky-300/70'
                  : 'bg-[#E09F3E]/90 border-[#FEF3C7]/85'
              }`}
            />
          </div>
        )}

        <div className="mx-auto flex flex-col items-center gap-1.5 min-w-0 max-w-[56%] sm:max-w-lg">
          {!commsOpen && latestMsg && (
            <div
              className={`px-3 py-1 rounded-lg bg-[#1B140E]/92 border text-[11px] sm:text-xs truncate max-w-full ${
                isSeeker
                  ? 'border-amber-400/35 text-amber-200'
                  : 'border-emerald-400/35 text-emerald-200'
              }`}
            >
              <strong className="mr-1.5">{latestMsg.senderName}:</strong>
              <span>{latestMsg.text}</span>
            </div>
          )}

          {hud.gameMode === 'BOX_HUNT' &&
            isSeeker &&
            hud.boxHuntState?.phase === 'HIDING_BOXES' &&
            hud.boxHuntState.boxes.length >= hud.boxHuntState.totalBoxes &&
            onStartBoxHuntEarly && (
              <button
                type="button"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={onStartBoxHuntEarly}
                className="pointer-events-auto min-h-[44px] px-4 py-2 rounded-lg bg-[#E09F3E] hover:bg-[#F59E0B] text-[#111914] text-xs font-bold shadow cursor-pointer"
              >
                All 4 Boxes Hidden · Start 3m Hunt Now
              </button>
            )}

          {hud.isCaught ? (
            <div className="px-3.5 py-1.5 rounded-lg bg-[#1B140E]/92 border border-red-500/40 text-[11px] sm:text-xs font-medium text-red-300 text-center">
              {hud.gameMode === 'FREEZE_TAG'
                ? 'Eliminated (frozen 3 times)! Spectating match...'
                : 'Tagged! Spectating remaining hiders...'}
            </div>
          ) : hud.isFrozen ? (
            <div className="px-3.5 py-1.5 rounded-lg bg-[#0D1E2E]/95 border border-sky-400/60 text-[11px] sm:text-xs font-semibold text-sky-200 text-center shadow-lg">
              FROZEN ({hud.freezeCount ?? 1}/{hud.maxFreezes ?? 3}) · Wait for a teammate (3rd freeze eliminates)!
            </div>
          ) : hud.nearbyPrompt ? (
            <div className="flex flex-col items-center gap-1">
              <button
                type="button"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={onTouchInteract}
                className={`pointer-events-auto min-h-[38px] px-3.5 py-1.5 rounded-lg border text-[11px] sm:text-xs font-semibold text-center cursor-pointer active:scale-[0.98] ${
                  hud.isHidden
                    ? 'bg-[#0F241B]/95 border-emerald-400/55 text-emerald-200'
                    : 'bg-[#1B140E]/92 border-amber-500/45 text-amber-200'
                }`}
              >
                {hud.nearbyPrompt}
              </button>
              {hud.stealthBonusLabel && (
                <div className="px-2.5 py-0.5 rounded bg-[#102019]/90 border border-emerald-400/30 text-[10px] sm:text-[11px] font-medium text-emerald-300 text-center">
                  {hud.stealthBonusLabel}
                </div>
              )}
            </div>
          ) : hud.stealthBonusLabel ? (
            <div className="px-3 py-1 rounded-lg bg-[#0F2028]/92 border border-sky-400/40 text-[11px] sm:text-xs font-medium text-sky-200 text-center">
              {hud.stealthBonusLabel}
            </div>
          ) : hud.headStartLeft > 0 ? (
            <div className="px-3.5 py-1.5 rounded-lg bg-[#1B140E]/92 border border-amber-400/40 text-[11px] sm:text-xs font-medium text-amber-200 tabular-nums text-center">
              {isSeeker
                ? `Counting (${Math.ceil(hud.headStartLeft)}s) · Hiders are scattering across the compound...`
                : hud.gameMode === 'FREEZE_TAG'
                  ? `Seekers counting (${Math.ceil(hud.headStartLeft)}s) · Scatter! Touch frozen teammates to rescue them.`
                  : hud.gameMode === 'FLAG_HOIST'
                    ? `Seekers counting (${Math.ceil(hud.headStartLeft)}s) · Take cover or head toward the Trivandrum Flag!`
                    : hud.gameMode === 'HIDE_SURVIVAL'
                      ? `Seekers counting (${Math.ceil(hud.headStartLeft)}s) · Scatter across Kollam's 40 hiding spots!`
                      : `Seekers counting (${Math.ceil(hud.headStartLeft)}s) · Find cover or sprint for a lamp!`}
            </div>
          ) : hud.gameMode === 'CLASSIC_LAMPS' && hud.baseActive && !isSeeker ? (
            <div className="px-3.5 py-1.5 rounded-lg bg-[#1B140E]/92 border border-emerald-500/40 text-[11px] sm:text-xs font-medium text-emerald-300 text-center">
              All lamps lit · Tag the North Home Base to win!
            </div>
          ) : hud.gameMode === 'HIDE_SURVIVAL' && hud.baseActive && !isSeeker ? (
            <div className="px-3.5 py-1.5 rounded-lg bg-[#1B140E]/92 border border-emerald-500/40 text-[11px] sm:text-xs font-medium text-emerald-300 text-center">
              Ashtamudi Escape Jetty is open in North-East — reach it to escape or survive 2:45!
            </div>
          ) : null}
        </div>

        <div
          onPointerDown={(e) => e.stopPropagation()}
          className="flex items-end gap-2 shrink-0"
        >
          {commsOpen && (
            <div className="pointer-events-auto">
              <TeamCommsPanel
                role={hud.playerRole}
                messages={chatMessages}
                onSendSignal={onSendChat}
                compact
                onClose={onToggleComms}
              />
            </div>
          )}

          {isTouchViewport && (
            <div className="pointer-events-auto flex flex-col items-end gap-2">
              {!isSeeker && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={hud.isFrozen || hud.isCaught}
                    onClick={handleToggleTouchSneak}
                    className={`min-w-[64px] min-h-[48px] px-3 rounded-xl border text-xs font-semibold touch-none active:scale-[0.96] disabled:opacity-45 cursor-pointer ${
                      sneakLocked
                        ? 'bg-emerald-500 text-[#0B1410] border-emerald-300'
                        : 'bg-[#1B140E]/92 border-white/20 text-[#F4EDE0]'
                    }`}
                  >
                    {sneakLocked ? 'Sneak ON' : 'Sneak'}
                  </button>
                  <button
                    type="button"
                    disabled={hud.isFrozen || hud.isCaught || hud.pebbles <= 0}
                    onClick={onTouchPebble}
                    className="min-w-[82px] min-h-[48px] px-3 rounded-xl bg-[#1B140E]/92 border border-white/20 active:scale-[0.96] text-xs font-semibold text-[#F4EDE0] touch-none disabled:opacity-45 tabular-nums cursor-pointer"
                  >
                    Pebble ({hud.pebbles})
                  </button>
                </div>
              )}
              <button
                type="button"
                disabled={!isSeeker && (hud.isFrozen || hud.isCaught)}
                onClick={onTouchInteract}
                className={`min-w-[132px] min-h-[56px] px-4 rounded-xl active:scale-[0.96] text-sm font-bold shadow-lg touch-none disabled:opacity-45 cursor-pointer whitespace-nowrap ${
                  touchPrimaryTone === 'emerald'
                    ? 'bg-emerald-400 text-[#091510] border border-emerald-200/70'
                    : touchPrimaryTone === 'sky'
                      ? 'bg-sky-400 text-[#081622] border border-sky-200/70'
                      : 'bg-[#E09F3E] text-[#111914] border border-amber-200/50'
                }`}
              >
                {touchPrimaryLabel}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

