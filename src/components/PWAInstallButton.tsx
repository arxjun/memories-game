import React, { useState } from 'react';
import { getCopy } from '../game/i18n';
import type { AppLanguage } from '../game/settings';
import { useOnlineStatus, usePWAInstall } from '../game/usePWAInstall';

interface PWAInstallButtonProps {
  language?: AppLanguage;
  compact?: boolean;
  className?: string;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  language = 'en',
  compact = false,
  className = '',
}) => {
  const { canPromptInstall, isInstalled, isIOS, promptInstall } = usePWAInstall();
  const [showIOSHelp, setShowIOSHelp] = useState(false);
  const copy = getCopy(language);

  if (isInstalled) return null;
  if (!canPromptInstall && !isIOS) return null;

  if (canPromptInstall) {
    return (
      <button
        type="button"
        onClick={() => {
          void promptInstall();
        }}
        className={`inline-flex items-center gap-1.5 min-h-[44px] px-3.5 py-2 rounded-lg bg-emerald-500/18 border border-emerald-400/50 hover:border-emerald-300 text-xs font-semibold text-emerald-200 cursor-pointer whitespace-nowrap shrink-0 ${className}`}
      >
        <svg viewBox="0 0 16 16" className="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.7">
          <path d="M8 2v7.5m0 0l-2.8-2.8M8 9.5l2.8-2.8M3 13h10" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        <span>{compact ? copy.installApp : `${copy.installApp} (Offline Ready)`}</span>
      </button>
    );
  }

  return (
    <div className="relative inline-flex items-center">
      <button
        type="button"
        onClick={() => setShowIOSHelp((v) => !v)}
        className={`inline-flex items-center gap-1.5 min-h-[44px] px-3.5 py-2 rounded-lg bg-emerald-500/18 border border-emerald-400/50 hover:border-emerald-300 text-xs font-semibold text-emerald-200 cursor-pointer whitespace-nowrap shrink-0 ${className}`}
      >
        <span>{copy.installIOS}</span>
      </button>
      {showIOSHelp && (
        <div className="absolute bottom-full left-0 mb-2 z-50 w-64 rounded-xl bg-[#211913] border border-amber-200/25 p-3 text-xs text-[#E7DFD0] shadow-2xl">
          <p className="leading-relaxed">
            In Safari, tap the <strong>Share</strong> icon and choose{' '}
            <strong>Add to Home Screen</strong> to install Kalikkalam for offline solo play.
          </p>
          <button
            type="button"
            onClick={() => setShowIOSHelp(false)}
            className="mt-2 px-2.5 py-1 rounded bg-white/10 text-[11px] font-semibold cursor-pointer"
          >
            OK
          </button>
        </div>
      )}
    </div>
  );
};

export const OfflineIndicator: React.FC<{ language?: AppLanguage }> = ({ language = 'en' }) => {
  const online = useOnlineStatus();
  if (online) return null;
  return (
    <div
      role="status"
      className="fixed bottom-3 left-1/2 -translate-x-1/2 z-50 px-3.5 py-1.5 rounded-lg bg-[#241A12] border border-amber-400/45 text-xs font-medium text-amber-200 shadow-lg whitespace-nowrap"
    >
      {language === 'ml'
        ? 'ഓഫ്‌ലൈൻ മോഡ് · സിംഗിൾ പ്ലെയർ ലഭ്യമാണ്'
        : 'Offline Mode · Single-player ready'}
    </div>
  );
};
