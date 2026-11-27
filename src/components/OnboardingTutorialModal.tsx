import React, { useEffect, useState } from 'react';
import { getCopy } from '../game/i18n';
import type { AppLanguage } from '../game/settings';

interface OnboardingTutorialModalProps {
  language: AppLanguage;
  onFinish: () => void;
}

const TOTAL_SECONDS = 30;
const STEP_COUNT = 3;

export const OnboardingTutorialModal: React.FC<OnboardingTutorialModalProps> = ({
  language,
  onFinish,
}) => {
  const [step, setStep] = useState(0);
  const [secondsElapsed, setSecondsElapsed] = useState(0);
  const copy = getCopy(language);
  const isMl = language === 'ml';

  useEffect(() => {
    const timer = window.setInterval(() => {
      setSecondsElapsed((prev) => Math.min(TOTAL_SECONDS, prev + 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const steps = isMl
    ? [
        {
          badge: 'ഘട്ടം 1 / 3 · ~10സെ',
          title: 'നീക്കവും നിശ്ശബ്ദതയും (Controls)',
          points: [
            'കീബോർഡിൽ WASD അല്ലെങ്കിൽ Arrow കീകൾ ഉപയോഗിച്ച് നടക്കാം (മൊബൈലിൽ ഇടത് ജോയ്സ്റ്റിക്ക്).',
            'Shift (അല്ലെങ്കിൽ Sneak ബട്ടൺ) അമർത്തിയാൽ ഉണങ്ങിയ ഓലകളിലും മഴവെള്ളത്തിലും ശബ്ദമില്ലാതെ നടക്കാം.',
            'Space / E അമർത്തി തൂണുകൾക്ക് പിന്നിലോ പെട്ടിയിലോ ഒളിക്കാം, അല്ലെങ്കിൽ വിളക്കുകൾ അണയ്ക്കാം/കത്തിക്കാം.',
            'Click / F ഉപയോഗിച്ച് ചെറുകല്ല് എറിഞ്ഞ് തിരയുന്നവരുടെ ശ്രദ്ധ തിരിക്കാം.',
          ],
        },
        {
          badge: 'ഘട്ടം 2 / 3 · ~10സെ',
          title: 'വേഷങ്ങളും സ്റ്റെൽത്ത് മീറ്ററും (Roles & Stealth)',
          points: [
            'ഒളിക്കുന്നയാൾ (Hider): മുകളിലുള്ള സ്റ്റെൽത്ത് മീറ്റർ നോക്കുക — തൂണുകളും ഇരുണ്ട മൂലകളും അണച്ച വിളക്കുകളും മീറ്റർ കൂട്ടും.',
            'വിളക്ക് (Vilakku) വീണ്ടും കത്തിച്ചാൽ അടുത്തുള്ള AI തിരയലുകാർ 4.2 സെക്കൻഡ് കാഴ്ച മങ്ങി നിൽക്കും!',
            'തിരയുന്നയാൾ (Seeker): 1 പ്ലെയർ മോഡിൽ AI സുഹൃത്തുക്കൾ കോമ്പൗണ്ട് വഴികളിലൂടെ ബുദ്ധിപൂർവ്വം തിരയും.',
          ],
        },
        {
          badge: 'ഘട്ടം 3 / 3 · ~10സെ',
          title: '3 മാപ്പുകളും വിജയ നിബന്ധനകളും',
          points: [
            '01. തങ്കശ്ശേരി (കൊല്ലം · 2:45): 65 സെക്കൻഡിൽ തുറക്കുന്ന അഷ്ടമുടി ജെട്ടിയിലൂടെ രക്ഷപ്പെടുകയോ 2:45 അതിജീവിക്കുകയോ ചെയ്യുക.',
            '02. ആലപ്പുഴ (ഫ്രീസ് ടാഗ് · 4:00): മരവിച്ച കൂട്ടുകാരെ തൊട്ട് രക്ഷിക്കുക; 3 തവണ മരവിച്ചാൽ പുറത്താകും.',
            '03. തിരുവനന്തപുരം (ഫ്ലാഗ് ഹോയിസ്റ്റ് · 4:00): കവടിയാർ കൊടി എടുത്ത് നേപ്പിയർ കൊടിമരത്തിൽ ഉയർത്തുക!',
          ],
        },
      ]
    : [
        {
          badge: 'Step 1 / 3 · ~10s',
          title: 'Movement, Sneaking & Actions',
          points: [
            'Move with WASD or Arrow keys (or drag the left Virtual Joystick on mobile).',
            'Hold Shift (or tap Sneak) to cross dry palm fronds & monsoon puddles quietly without alert ripples.',
            'Press Space / E near Nalukettu pillars or teak chests to hide, or toggle Vilakku lamps for shadow cover.',
            'Left-click or press F to toss a pebble lure and pull Seekers away from your path.',
          ],
        },
        {
          badge: 'Step 2 / 3 · ~10s',
          title: 'Roles, Stealth Meter & Smart AI',
          points: [
            'Hider: Watch the top-right Stealth Meter — pillars, banyan corners, and snuffed lamps raise concealment.',
            'Relight an extinguished Vilakku to flash-blind nearby Seekers for 4.2 seconds and break pursuit!',
            'Seeker (Solo & Co-op): AI Seekers and Hiders use obstacle-aware pathfinding around water and bridges.',
          ],
        },
        {
          badge: 'Step 3 / 3 · ~10s',
          title: '3 Kerala Compounds & Win Conditions',
          points: [
            '01. Thangamudi (Kollam · 2:45): Survive 2:45 or slip out the North-East Escape Jetty after it opens at 65s.',
            '02. Venice of the East (Freeze Tag · 4:00): Touch frozen teammates to rescue them; 3rd freeze eliminates.',
            '03. Trivandrum (Flag Hoist · 4:00): Grab the Kowdiar Flag and hoist it at Napier Mast within 4 minutes.',
          ],
        },
      ];

  const current = steps[step];
  const progressPct = Math.round(((step + 1) / STEP_COUNT) * 100);
  const remainingSec = Math.max(0, TOTAL_SECONDS - secondsElapsed);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/82 p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="onboarding-title"
    >
      <div className="w-full max-w-xl rounded-xl bg-[#211913] border border-amber-200/25 text-[#F6EFE4] shadow-2xl overflow-hidden flex flex-col">
        <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between gap-3">
          <div>
            <div className="text-[11px] font-semibold tracking-[0.14em] uppercase text-[#F5B041] tabular-nums">
              {copy.tutorialHeading} · {remainingSec}s
            </div>
            <h2 id="onboarding-title" className="font-display text-xl sm:text-2xl font-bold mt-0.5">
              {current.title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onFinish}
            className="min-h-[40px] px-3.5 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-semibold text-[#D6C7B2] cursor-pointer whitespace-nowrap"
          >
            {copy.tutorialSkip}
          </button>
        </div>

        {/* 30s Progress Bar */}
        <div className="px-5 pt-3">
          <div className="h-1.5 w-full rounded-sm bg-black/50 overflow-hidden">
            <div
              style={{ transform: `scaleX(${progressPct / 100})` }}
              className="h-full w-full origin-left bg-[#E09F3E] transition-transform duration-300 ease-out"
            />
          </div>
          <div className="mt-2 flex items-center justify-between text-[11px] text-[#B8A895] tabular-nums">
            <span className="font-semibold text-[#F5B041]">{current.badge}</span>
            <span>
              {step + 1} / {STEP_COUNT}
            </span>
          </div>
        </div>

        <div className="p-5 space-y-2.5 text-xs sm:text-sm text-[#E7DFD0]">
          {current.points.map((pt, i) => (
            <div
              key={i}
              className="flex items-start gap-3 p-3 rounded-lg bg-[#1A130E] border border-white/8 leading-relaxed"
            >
              <span className="w-6 h-6 rounded-md bg-[#E09F3E]/20 border border-[#F5B041]/40 text-[#F5B041] font-mono font-bold text-xs flex items-center justify-center shrink-0 tabular-nums">
                {i + 1}
              </span>
              <span>{pt}</span>
            </div>
          ))}
        </div>

        <div className="px-5 py-3.5 border-t border-white/10 bg-[#1B140E] flex items-center justify-between gap-3">
          <button
            type="button"
            disabled={step === 0}
            onClick={() => setStep((s) => Math.max(0, s - 1))}
            className="min-h-[44px] px-4 rounded-lg bg-white/10 hover:bg-white/15 disabled:opacity-35 text-xs font-semibold cursor-pointer whitespace-nowrap"
          >
            {isMl ? 'പിന്നിലേക്ക്' : 'Back'}
          </button>

          <div className="flex items-center gap-1.5" aria-hidden="true">
            {steps.map((_, idx) => (
              <span
                key={idx}
                className={`h-2 rounded-sm transition-all ${
                  idx === step ? 'w-6 bg-[#E09F3E]' : 'w-2 bg-white/20'
                }`}
              />
            ))}
          </div>

          {step < STEP_COUNT - 1 ? (
            <button
              type="button"
              onClick={() => setStep((s) => Math.min(STEP_COUNT - 1, s + 1))}
              className="min-h-[44px] px-5 rounded-lg bg-[#E09F3E] hover:bg-[#F59E0B] text-[#140F0B] text-xs font-bold cursor-pointer whitespace-nowrap"
            >
              {copy.tutorialNext}
            </button>
          ) : (
            <button
              type="button"
              onClick={onFinish}
              className="min-h-[44px] px-5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-[#0B1410] text-xs font-bold cursor-pointer whitespace-nowrap"
            >
              {copy.tutorialFinish}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
