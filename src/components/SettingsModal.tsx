import React from 'react';
import { getCopy } from '../game/i18n';
import type { AppLanguage, ControlScheme, GameSettings } from '../game/settings';
import { PWAInstallButton } from './PWAInstallButton';

interface SettingsModalProps {
  settings: GameSettings;
  onChange: (next: GameSettings) => void;
  onReplayTutorial: () => void;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  settings,
  onChange,
  onReplayTutorial,
  onClose,
}) => {
  const copy = getCopy(settings.language);

  const update = (partial: Partial<GameSettings>) => {
    onChange({ ...settings, ...partial });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
    >
      <div className="w-full max-w-lg max-h-[90dvh] flex flex-col rounded-xl bg-[#211913] border border-amber-200/20 text-[#F6EFE4] shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between gap-4 px-5 py-4 border-b border-white/10 shrink-0">
          <div>
            <div className="text-[11px] font-semibold tracking-[0.14em] uppercase text-[#F5B041]">
              Kalikkalam · കളിക്കളം
            </div>
            <h2 id="settings-modal-title" className="font-display text-xl sm:text-2xl font-bold mt-0.5">
              {copy.settingsTitle}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-4 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-semibold cursor-pointer whitespace-nowrap"
          >
            {copy.close}
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5 text-xs sm:text-sm">
          {/* Language */}
          <section className="space-y-2.5">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[#F5B041]">
              {copy.languageSection}
            </h3>
            <div className="grid grid-cols-2 gap-2" role="group" aria-label={copy.languageSection}>
              {(
                [
                  { id: 'en', label: 'English' },
                  { id: 'ml', label: 'മലയാളം (Malayalam)' },
                ] as { id: AppLanguage; label: string }[]
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => update({ language: opt.id })}
                  className={`min-h-[44px] px-3 rounded-lg border text-xs font-semibold cursor-pointer transition-colors ${
                    settings.language === opt.id
                      ? 'bg-[#E09F3E] text-[#140F0B] border-[#FBBF24]'
                      : 'bg-[#1A130E] text-[#DDD0BE] border-white/10 hover:border-amber-200/35'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </section>

          {/* Audio & Volume */}
          <section className="space-y-3 pt-3 border-t border-white/10">
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[#F5B041]">
                {copy.audioSection}
              </h3>
              <button
                type="button"
                onClick={() => update({ muted: !settings.muted })}
                className={`min-h-[38px] px-3.5 rounded-lg border text-xs font-semibold cursor-pointer whitespace-nowrap ${
                  settings.muted
                    ? 'bg-rose-500/20 border-rose-400/50 text-rose-200'
                    : 'bg-emerald-500/18 border-emerald-400/45 text-emerald-200'
                }`}
              >
                {settings.muted ? copy.hudMuted : copy.muteAll}
              </button>
            </div>

            <div className="space-y-3 rounded-xl bg-[#1A130E] border border-white/8 p-3.5">
              <label className="block space-y-1">
                <div className="flex justify-between text-xs text-[#DDD0BE] tabular-nums">
                  <span>{copy.masterVolume}</span>
                  <span className="font-mono text-[#F5B041]">{Math.round(settings.masterVolume * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={Math.round(settings.masterVolume * 100)}
                  onChange={(e) => update({ masterVolume: Number(e.target.value) / 100 })}
                  className="w-full accent-[#E09F3E] cursor-pointer"
                />
              </label>

              <label className="block space-y-1">
                <div className="flex justify-between text-xs text-[#DDD0BE] tabular-nums">
                  <span>{copy.ambienceVolume}</span>
                  <span className="font-mono text-[#F5B041]">{Math.round(settings.ambienceVolume * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={Math.round(settings.ambienceVolume * 100)}
                  onChange={(e) => update({ ambienceVolume: Number(e.target.value) / 100 })}
                  className="w-full accent-[#E09F3E] cursor-pointer"
                />
              </label>

              <label className="block space-y-1">
                <div className="flex justify-between text-xs text-[#DDD0BE] tabular-nums">
                  <span>{copy.sfxVolume}</span>
                  <span className="font-mono text-[#F5B041]">{Math.round(settings.sfxVolume * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={Math.round(settings.sfxVolume * 100)}
                  onChange={(e) => update({ sfxVolume: Number(e.target.value) / 100 })}
                  className="w-full accent-[#E09F3E] cursor-pointer"
                />
              </label>
            </div>
          </section>

          {/* Controls */}
          <section className="space-y-3 pt-3 border-t border-white/10">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[#F5B041]">
              {copy.controlsSection}
            </h3>

            <div className="space-y-3 rounded-xl bg-[#1A130E] border border-white/8 p-3.5">
              <div className="space-y-1.5">
                <div className="text-xs text-[#DDD0BE]">{copy.controlSchemeLabel}</div>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { id: 'WASD_AND_ARROWS', label: 'WASD + Arrows' },
                      { id: 'WASD_ONLY', label: 'WASD Only' },
                      { id: 'ARROWS_ONLY', label: 'Arrows Only' },
                    ] as { id: ControlScheme; label: string }[]
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => update({ controlScheme: opt.id })}
                      className={`min-h-[40px] px-2 rounded-lg border text-[11px] font-semibold cursor-pointer whitespace-nowrap ${
                        settings.controlScheme === opt.id
                          ? 'bg-[#E09F3E] text-[#140F0B] border-[#FBBF24]'
                          : 'bg-[#241B14] text-[#D6C7B2] border-white/10'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="text-xs text-[#DDD0BE]">{copy.sneakModeLabel}</div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => update({ sneakToggleMode: false })}
                    className={`min-h-[40px] px-3 rounded-lg border text-xs font-semibold cursor-pointer ${
                      !settings.sneakToggleMode
                        ? 'bg-[#E09F3E] text-[#140F0B] border-[#FBBF24]'
                        : 'bg-[#241B14] text-[#D6C7B2] border-white/10'
                    }`}
                  >
                    {copy.sneakHold}
                  </button>
                  <button
                    type="button"
                    onClick={() => update({ sneakToggleMode: true })}
                    className={`min-h-[40px] px-3 rounded-lg border text-xs font-semibold cursor-pointer ${
                      settings.sneakToggleMode
                        ? 'bg-[#E09F3E] text-[#140F0B] border-[#FBBF24]'
                        : 'bg-[#241B14] text-[#D6C7B2] border-white/10'
                    }`}
                  >
                    {copy.sneakToggle}
                  </button>
                </div>
              </div>

              <label className="block space-y-1">
                <div className="flex justify-between text-xs text-[#DDD0BE] tabular-nums">
                  <span>{copy.sensitivityLabel}</span>
                  <span className="font-mono text-[#F5B041]">{Math.round(settings.moveSensitivity * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={70}
                  max={135}
                  value={Math.round(settings.moveSensitivity * 100)}
                  onChange={(e) => update({ moveSensitivity: Number(e.target.value) / 100 })}
                  className="w-full accent-[#E09F3E] cursor-pointer"
                />
              </label>
            </div>
          </section>

          {/* Onboarding & Install */}
          <div className="pt-3 border-t border-white/10 flex flex-wrap items-center justify-between gap-2.5">
            <button
              type="button"
              onClick={() => {
                onClose();
                onReplayTutorial();
              }}
              className="min-h-[44px] px-4 rounded-lg bg-[#2C2118] border border-[#E89B3C]/50 hover:border-[#F5B041] text-xs font-semibold text-[#FDE68A] cursor-pointer whitespace-nowrap"
            >
              {copy.replayTutorial}
            </button>
            <PWAInstallButton language={settings.language} compact />
          </div>
        </div>
      </div>
    </div>
  );
};
