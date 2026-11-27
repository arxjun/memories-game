import React, { useState } from 'react';

interface HowToPlayModalProps {
  onClose: () => void;
}

type GuideTab = 'CONTROLS' | 'STEALTH' | 'MAPS';

export const HowToPlayModal: React.FC<HowToPlayModalProps> = ({ onClose }) => {
  const [tab, setTab] = useState<GuideTab>('CONTROLS');

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="guide-modal-title"
    >
      <div className="w-full max-w-2xl max-h-[90dvh] flex flex-col rounded-xl bg-[#211913] border border-amber-200/20 text-[#F6EFE4] shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 px-5 py-4 border-b border-white/10 shrink-0">
          <div>
            <div className="text-[11px] font-semibold tracking-[0.16em] uppercase text-[#F5B041]">
              Kalikkalam Field Guide
            </div>
            <h2 id="guide-modal-title" className="font-display text-xl sm:text-2xl font-bold mt-0.5">
              How to Play &amp; Controls
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close guide"
            className="min-w-[44px] min-h-[44px] px-3.5 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-semibold text-[#F6EFE4] cursor-pointer shrink-0"
          >
            Close
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="px-5 pt-3 pb-2 border-b border-white/10 flex flex-wrap gap-2 shrink-0 bg-[#1B140E]">
          <button
            type="button"
            onClick={() => setTab('CONTROLS')}
            className={`min-h-[44px] px-4 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap transition-colors ${
              tab === 'CONTROLS'
                ? 'bg-[#E09F3E] text-[#140F0B]'
                : 'bg-[#261D15] text-[#D6C7B2] hover:text-[#F6EFE4]'
            }`}
          >
            Mobile &amp; Desktop Controls
          </button>
          <button
            type="button"
            onClick={() => setTab('STEALTH')}
            className={`min-h-[44px] px-4 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap transition-colors ${
              tab === 'STEALTH'
                ? 'bg-[#E09F3E] text-[#140F0B]'
                : 'bg-[#261D15] text-[#D6C7B2] hover:text-[#F6EFE4]'
            }`}
          >
            Interactive Cover &amp; Stealth
          </button>
          <button
            type="button"
            onClick={() => setTab('MAPS')}
            className={`min-h-[44px] px-4 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap transition-colors ${
              tab === 'MAPS'
                ? 'bg-[#E09F3E] text-[#140F0B]'
                : 'bg-[#261D15] text-[#D6C7B2] hover:text-[#F6EFE4]'
            }`}
          >
            3 Maps &amp; Win Rules
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs sm:text-sm text-[#DED2C0]">
          {tab === 'CONTROLS' && (
            <div className="space-y-4">
              <div className="rounded-xl bg-[#1A130E] border border-amber-200/15 p-4 space-y-2.5">
                <h3 className="font-display text-base font-semibold text-[#F5B041]">
                  Mobile Touch Controls
                </h3>
                <ul className="space-y-2 text-xs leading-relaxed">
                  <li>
                    <strong className="text-[#F6EFE4]">Left Thumb Joystick:</strong> Drag anywhere inside the lower-left dial to walk or steer smoothly in 360°.
                  </li>
                  <li>
                    <strong className="text-[#F6EFE4]">Contextual Action Button (Bottom-Right):</strong> Automatically adapts to nearby objects —{' '}
                    <span className="text-emerald-300 font-medium">Hide Behind Pillar</span>,{' '}
                    <span className="text-emerald-300 font-medium">Hide in Chest</span>,{' '}
                    <span className="text-indigo-300 font-medium">Extinguish / Flash Vilakku</span>,{' '}
                    <span className="text-sky-300 font-medium">Unfreeze Ally!</span>, or{' '}
                    <span className="text-amber-300 font-medium">Ring Brass Bell</span>. You can also tap the prompt banner directly!
                  </li>
                  <li>
                    <strong className="text-[#F6EFE4]">Tap 3D Objects or Ground:</strong> Tap directly on a nearby glowing Nalukettu pillar, storage chest, brass Vilakku lamp, bell, or frozen teammate to interact; tap open courtyard ground while unhidden to throw a distracting pebble there.
                  </li>
                  <li>
                    <strong className="text-[#F6EFE4]">Sneak Toggle &amp; Pebble Button:</strong> Toggle{' '}
                    <span className="text-emerald-300 font-medium">Sneak ON</span> above the main button to walk silently across dry fronds and monsoon puddles without alerting Seekers.
                  </li>
                </ul>
              </div>

              <div className="rounded-xl bg-[#1A130E] border border-amber-200/15 p-4 space-y-2.5">
                <h3 className="font-display text-base font-semibold text-[#F5B041]">
                  Desktop Keyboard &amp; Mouse
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                  <div className="p-2.5 rounded-lg bg-[#241B14] border border-white/5">
                    <span className="font-mono text-[#F5B041] font-semibold">WASD / Arrows</span>
                    <p className="mt-0.5 text-[#CBBBA6]">Move across courtyards, bridges &amp; lanes</p>
                  </div>
                  <div className="p-2.5 rounded-lg bg-[#241B14] border border-white/5">
                    <span className="font-mono text-[#F5B041] font-semibold">Hold Shift</span>
                    <p className="mt-0.5 text-[#CBBBA6]">Sneak quietly past roosters &amp; dry fronds</p>
                  </div>
                  <div className="p-2.5 rounded-lg bg-[#241B14] border border-white/5">
                    <span className="font-mono text-[#F5B041] font-semibold">Space / E</span>
                    <p className="mt-0.5 text-[#CBBBA6]">Enter/exit cover, ring bell, rescue ally, or seeker tag</p>
                  </div>
                  <div className="p-2.5 rounded-lg bg-[#241B14] border border-white/5">
                    <span className="font-mono text-[#F5B041] font-semibold">Left Click / F</span>
                    <p className="mt-0.5 text-[#CBBBA6]">Toss pebble lure at cursor (or click nearby cover)</p>
                  </div>
                </div>
                <p className="text-xs text-[#A89F8F]">
                  Press <span className="font-mono text-[#F6EFE4]">Esc</span> or <span className="font-mono text-[#F6EFE4]">P</span> anytime to open the Pause &amp; Guide menu.
                </p>
              </div>
            </div>
          )}

          {tab === 'STEALTH' && (
            <div className="space-y-3.5">
              <div className="rounded-xl bg-[#1A130E] border border-emerald-400/25 p-4 space-y-2">
                <h3 className="font-display text-base font-semibold text-emerald-300">
                  Interactive Hiding Objects &amp; Improved Stealth Status
                </h3>
                <p className="text-xs leading-relaxed">
                  Walk next to any glowing hiding object and activate it to trigger an animated cover response, shield yourself from Seeker sight cones, cut existing suspicion, and earn <strong className="text-[#F6EFE4]">Shadow Grace</strong> when stepping out:
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1 text-xs">
                  <div className="p-3 rounded-lg bg-[#241B14] border border-emerald-500/20">
                    <div className="font-semibold text-emerald-300">Nalukettu Carved Pillars</div>
                    <p className="mt-1 text-[#CBBBA6]">
                      Slip into deep pillar shadows. Suppresses seeker alert immediately and grants <strong className="text-[#F6EFE4]">1.8s Shadow Grace</strong> (silent steps &amp; 55% slower detection) upon stepping out.
                    </p>
                  </div>
                  <div className="p-3 rounded-lg bg-[#241B14] border border-amber-500/20">
                    <div className="font-semibold text-amber-300">Teak Storage Chests</div>
                    <p className="mt-1 text-[#CBBBA6]">
                      Hinged lid swings ajar as you approach and latches shut inside for <strong className="text-[#F6EFE4]">Deep Cover</strong> — fastest alert decay (<strong className="text-[#F6EFE4]">2.2x</strong>) and 1.6s Shadow Grace on exit.
                    </p>
                  </div>
                  <div className="p-3 rounded-lg bg-[#241B14] border border-white/10">
                    <div className="font-semibold text-[#F6EFE4]">Kettuvallam Canopies &amp; Wells</div>
                    <p className="mt-1 text-[#CBBBA6]">
                      Blocks twilight lamps &amp; vision cones while accelerating alert cooldown across wide canals.
                    </p>
                  </div>
                  <div className="p-3 rounded-lg bg-[#241B14] border border-white/10">
                    <div className="font-semibold text-[#F6EFE4]">Bharani Jars, Grooves &amp; Haystacks</div>
                    <p className="mt-1 text-[#CBBBA6]">
                      Conceals your silhouette unless a Seeker steps right beside the spot and inspects it.
                    </p>
                  </div>
                </div>
              </div>

              <div className="rounded-xl bg-[#1A130E] border border-amber-400/25 p-4 space-y-2 text-xs">
                <h4 className="font-display text-sm font-semibold text-amber-300">
                  Traditional Kerala Lamps (Vilakku) &amp; Light-Shadow Tactics
                </h4>
                <ul className="space-y-1.5 leading-relaxed">
                  <li>
                    <strong className="text-[#F6EFE4]">Extinguish to Create Shadow Zones:</strong> Press <span className="font-mono text-indigo-300">Space / E</span> beside a lit pedestal Vilakku to snuff its flame, carving a dark indigo <strong className="text-indigo-200">Shadow Zone</strong> that cuts Seeker sight range by 35% and slows suspicion buildup.
                  </li>
                  <li>
                    <strong className="text-[#F6EFE4]">Relight &amp; Flash-Blind Seekers:</strong> Toggle a snuffed Vilakku back on to burst a bright golden flare (14s cooldown per lamp) — any Seeker within range is <strong className="text-yellow-300">Blinded for 4.2 seconds</strong>, dropping pursuit immediately!
                  </li>
                </ul>
              </div>

              <div className="rounded-xl bg-[#1A130E] border border-amber-200/15 p-4 space-y-2 text-xs">
                <h4 className="font-display text-sm font-semibold text-[#F5B041]">
                  Terrain Sound, Monsoon Puddles &amp; Gear
                </h4>
                <ul className="space-y-1.5 leading-relaxed">
                  <li>
                    <strong className="text-[#F6EFE4]">Surface Footsteps &amp; Nighttime Cicadas:</strong> Hear crisp granite courtyards vs muddy lanes, plus ambient nighttime cicada chirps growing louder as you approach dense palms and banyan foliage.
                  </li>
                  <li>
                    <strong className="text-[#F6EFE4]">Monsoon Puddles &amp; Ripple Alerts:</strong> Stepping quickly through rainwater puddles sends expanding water ripples and splash alerts that reveal your position to nearby Seekers — hold <strong className="text-[#F6EFE4]">Sneak</strong> to cross puddles silently!
                  </li>
                  <li>
                    <strong className="text-[#F6EFE4]">Dry Fronds &amp; Roosters:</strong> Running across dry coconut fronds or beside village roosters sends orange noise rings that pull Seekers straight toward you.
                  </li>
                  <li>
                    <strong className="text-[#F6EFE4]">Elaneer &amp; Brass Bells:</strong> Drink tender coconut (<span className="text-emerald-300">Elaneer</span>) for a speed burst, or ring a compound <span className="text-amber-300">Brass Bell</span> to bait Seekers across the courtyard.
                  </li>
                </ul>
              </div>
            </div>
          )}

          {tab === 'MAPS' && (
            <div className="space-y-3 text-xs">
              <div className="rounded-xl bg-[#1A130E] border border-sky-400/20 p-4 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-display text-base font-semibold text-[#F6EFE4]">
                    01. Thangamudi (Kollam Port &amp; Ashtamudi)
                  </h3>
                  <span className="font-mono text-sky-300 font-semibold">Survival · 2:45</span>
                </div>
                <p className="text-[#CBBBA6] leading-relaxed">
                  No brass lamps to light here. Use Tangasseri Lighthouse shadows, granite port pillars, and Ashtamudi boat canopies to survive 2:45 — or bolt through the North-East KSWTD Escape Jetty once it opens at 65 seconds.
                </p>
              </div>

              <div className="rounded-xl bg-[#1A130E] border border-sky-400/20 p-4 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-display text-base font-semibold text-[#F6EFE4]">
                    02. Venice of the East (Alappuzha Canals)
                  </h3>
                  <span className="font-mono text-sky-300 font-semibold">Freeze Tag · 4:00</span>
                </div>
                <p className="text-[#CBBBA6] leading-relaxed">
                  4-minute Freeze Tag across Alappuzha Chundan Vallam snake boats, houseboats, lotus lagoons, and arched bridges. On your 1st or 2nd freeze, stay frozen until an active teammate touches you — on your <strong className="text-[#F6EFE4]">3rd freeze</strong>, you are permanently eliminated! Seekers win when all Hiders are frozen or eliminated inside 4 minutes.
                </p>
              </div>

              <div className="rounded-xl bg-[#1A130E] border border-rose-400/20 p-4 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-display text-base font-semibold text-[#F6EFE4]">
                    03. Trivandrum (Napier &amp; East Fort)
                  </h3>
                  <span className="font-mono text-rose-300 font-semibold">Flag Hoist · 4:00</span>
                </div>
                <p className="text-[#CBBBA6] leading-relaxed">
                  Collect the ceremonial Trivandrum Flag from the Kowdiar Heritage Flag Stand and carry it past Napier Museum galleries, old KSRTC bus shelter, Chalai Chaya Kada, Anchal post boxes, and Palayam cycle stands to hoist atop the central Napier Grounds Flagpole within 4 minutes. Watch for <strong className="text-sky-200">Monsoon Lightning Strikes</strong> that briefly illuminate dark shadow zones, and <strong className="text-sky-300">rainwater puddles</strong> that ripple loudly unless you sneak. Seekers can catch the flag from a carrying Hider up to <strong className="text-[#F6EFE4]">2 times per match</strong>.
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-white/10 bg-[#1B140E] flex items-center justify-between gap-3 shrink-0">
          <span className="text-[11px] text-[#A89F8F]">
            Tip: Unlimited (∞) Hiders &amp; Seekers supported in Solo &amp; Multiplayer Rooms
          </span>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-5 rounded-lg bg-[#E09F3E] hover:bg-[#F59E0B] text-[#140F0B] text-xs font-bold cursor-pointer whitespace-nowrap"
          >
            Back to Game
          </button>
        </div>
      </div>
    </div>
  );
};
