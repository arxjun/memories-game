import React from 'react';
import { getCopy } from '../game/i18n';
import type { AppLanguage } from '../game/settings';
import { resolveAssetUrl } from '../game/shareGame';

interface LoadingScreenProps {
  language: AppLanguage;
  progress: number; // 0..100
  mapTitle?: string;
}

export const LoadingScreen: React.FC<LoadingScreenProps> = ({
  language,
  progress,
  mapTitle,
}) => {
  const copy = getCopy(language);
  const clamped = Math.max(8, Math.min(100, Math.round(progress)));

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#140F0B] text-[#F6EFE4] px-6"
    >
      <div className="w-full max-w-sm flex flex-col items-center text-center gap-4">
        <div className="w-20 h-20 rounded-2xl p-[3px] bg-gradient-to-br from-[#FBBF24] via-[#B45309] to-[#451A03] shadow-2xl">
          <div className="w-full h-full rounded-[13px] overflow-hidden bg-[#1D120B]">
            <img
              src={resolveAssetUrl('/src/assets/images/kalikkalam_logo_crest_1795448872913.jpg')}
              alt="Kalikkalam crest"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>
        </div>

        <div>
          <div className="font-display text-2xl font-bold text-[#F6EFE4]">
            Kalikkalam <span className="text-[#F5B041]">കളിക്കളം</span>
          </div>
          <p className="text-sm font-medium text-[#E7DFD0] mt-1">
            {mapTitle ? `${mapTitle} — ${copy.loadingTitle}` : copy.loadingTitle}
          </p>
          <p className="text-xs text-[#A89F8F] mt-1">{copy.loadingSubtitle}</p>
        </div>

        <div className="w-full space-y-1.5">
          <div className="h-2 w-full rounded-sm bg-white/10 overflow-hidden">
            <div
              style={{ transform: `scaleX(${clamped / 100})` }}
              className="h-full w-full origin-left bg-[#E09F3E] transition-transform duration-200 ease-out"
            />
          </div>
          <div className="flex justify-between text-[11px] font-mono text-[#B8A895] tabular-nums">
            <span>{language === 'ml' ? 'തയ്യാറാക്കുന്നു' : 'Loading assets'}</span>
            <span>{clamped}%</span>
          </div>
        </div>
      </div>
    </div>
  );
};
