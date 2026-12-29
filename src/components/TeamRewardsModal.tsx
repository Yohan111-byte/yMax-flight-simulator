import React, { useEffect, useState } from 'react';
import {
  Award,
  BookOpen,
  Check,
  Clock,
  Compass,
  Copy,
  Flame,
  Gift,
  Mail,
  Plane,
  Route,
  ShieldAlert,
  Sparkles,
  Trophy,
  Users,
  X,
  Youtube,
} from 'lucide-react';
import { DlcRewardsState, SPECIAL_UNLOCKABLE_AIRCRAFT_IDS } from '../data/dlcRewards';

interface TeamRewardsModalProps {
  open: boolean;
  dlcState: DlcRewardsState;
  onClose: () => void;
  onStartTour?: () => void;
}

const OFFICIAL_EMAIL = 'w3rhktris@mozmail.com';

export const TeamRewardsModal: React.FC<TeamRewardsModalProps> = ({
  open,
  dlcState,
  onClose,
  onStartTour,
}) => {
  const [countdown, setCountdown] = useState<number>(10);
  const [copiedEmail, setCopiedEmail] = useState<boolean>(false);

  // Start a 10-second countdown when the dialogue appears.
  // Never auto-closes when countdown finishes — players read at their own pace.
  useEffect(() => {
    if (!open) return;
    setCountdown(10);
    const intervalId = window.setInterval(() => {
      setCountdown((prev) => {
        if (prev <= 1) {
          window.clearInterval(intervalId);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(intervalId);
  }, [open]);

  if (!open) return null;

  const unlockedSpecialCount = SPECIAL_UNLOCKABLE_AIRCRAFT_IDS.filter(
    (id) => dlcState.ownerUnlocked || dlcState.unlockedAircraft.includes(id)
  ).length;

  const handleCopyEmail = () => {
    try {
      navigator.clipboard?.writeText(OFFICIAL_EMAIL);
      setCopiedEmail(true);
      window.setTimeout(() => setCopiedEmail(false), 2400);
    } catch {
      // Ignore clipboard failures
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="ymax-team-message-title"
      className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/92 p-2.5 sm:p-5 overflow-y-auto"
    >
      <div className="relative my-auto flex max-h-[94vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-sky-500/40 bg-gradient-to-b from-slate-900 via-slate-950 to-slate-950 shadow-[0_24px_80px_rgba(2,6,23,0.92)]">
        {/* Top Accent Header Bar */}
        <div className="flex items-center justify-between gap-3 border-b border-slate-800/90 bg-slate-900/95 px-4 sm:px-6 py-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-500/20 border border-sky-400/40 text-sky-300">
              <Award className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="font-mono-num text-[10px] font-bold uppercase tracking-[0.2em] text-sky-400">
                ymAx Flight Simulator 2.0 · Welcome Briefing
              </div>
              <h2
                id="ymax-team-message-title"
                className="font-display text-base sm:text-xl font-bold text-white truncate"
              >
                yMax Team Rewards &amp; How to Play Guide
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div
              className={`hidden sm:flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 font-mono-num text-[11px] font-semibold ${
                countdown > 0
                  ? 'border-sky-500/35 bg-sky-500/10 text-sky-300'
                  : 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300'
              }`}
              title="Reading timer — this dialogue stays open until you close it"
            >
              <Clock className="w-3.5 h-3.5" />
              <span>{countdown > 0 ? `${countdown}s` : 'Ready'}</span>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close Welcome Briefing"
              title="Close immediately"
              className="flex h-9 w-9 items-center justify-center rounded-lg bg-red-600 text-white shadow-lg shadow-red-950/60 transition-colors hover:bg-red-500 active:scale-95 cursor-pointer"
            >
              <X className="w-5 h-5 stroke-[2.5]" />
            </button>
          </div>
        </div>

        {/* Two-Column Body: Left = yMax Rewards & Sponsorship, Right = Simplified Rules & How to Play */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
            {/* LEFT COLUMN: A Message from the yMax Team (Rewards & Sponsorship) */}
            <div className="space-y-4 text-sm leading-relaxed text-slate-200">
              <div className="flex items-center gap-2">
                <Award className="w-4 h-4 text-sky-400" />
                <h3 className="font-display text-base font-bold text-white">
                  A Message from the yMax Team
                </h3>
              </div>

              <div className="rounded-xl border border-sky-500/25 bg-sky-950/20 p-3.5 space-y-2.5 text-xs sm:text-sm text-slate-200">
                <p>
                  The yMax Team is working hard to grow yMax Flight Simulator and make it a
                  well-known flight simulator. However, we need more people to discover, play, and
                  support the game.
                </p>
                <p>
                  Simply telling people about the simulator is not always enough. We want to build
                  an active community where players regularly enjoy the game and help us improve it.
                </p>
                <p className="font-medium text-white">
                  We kindly ask you to support yMax Flight Simulator by sharing it, sponsoring it,
                  or suggesting meaningful improvements.
                </p>
              </div>

              {/* Rewards + Qualification */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="rounded-xl border border-amber-500/30 bg-amber-950/15 p-3.5 space-y-2">
                  <div className="flex items-center gap-1.5 font-display text-xs font-bold uppercase tracking-wider text-amber-300">
                    <Gift className="w-4 h-4 shrink-0" />
                    <span>Rewards May Include</span>
                  </div>
                  <ul className="space-y-1 text-xs text-slate-200">
                    <li className="flex items-start gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 mt-0.5 shrink-0 text-amber-400" />
                      <span>Limited-edition aircraft.</span>
                    </li>
                    <li className="flex items-start gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 mt-0.5 shrink-0 text-amber-400" />
                      <span>Advanced Mode.</span>
                    </li>
                    <li className="flex items-start gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 mt-0.5 shrink-0 text-amber-400" />
                      <span>Exclusive DLC codes.</span>
                    </li>
                    <li className="flex items-start gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 mt-0.5 shrink-0 text-amber-400" />
                      <span>Additional special features.</span>
                    </li>
                  </ul>
                  <div className="pt-2 border-t border-amber-500/20 text-[11px] font-mono-num">
                    <div className="flex justify-between text-slate-300">
                      <span>Special Fleet:</span>
                      <span className="font-bold text-sky-300">
                        {unlockedSpecialCount} / {SPECIAL_UNLOCKABLE_AIRCRAFT_IDS.length}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="rounded-xl border border-emerald-500/30 bg-emerald-950/15 p-3.5 space-y-2">
                  <div className="flex items-center gap-1.5 font-display text-xs font-bold uppercase tracking-wider text-emerald-300">
                    <Users className="w-4 h-4 shrink-0" />
                    <span>How to Qualify</span>
                  </div>
                  <ul className="space-y-1.5 text-[11px] text-slate-200 leading-snug">
                    <li>
                      <strong className="text-white">Invite 10+ friends</strong> who genuinely play
                      for at least one week.
                    </li>
                    <li className="flex items-start gap-1">
                      <Youtube className="w-3.5 h-3.5 mt-0.5 shrink-0 text-red-400" />
                      <span>
                        <strong className="text-white">YouTube promotion</strong> featuring yMax
                        Flight Simulator.
                      </span>
                    </li>
                    <li>
                      <strong className="text-white">Constructive feedback</strong> sent to our
                      official team email.
                    </li>
                  </ul>
                </div>
              </div>

              {/* Official Feedback Email */}
              <div className="rounded-xl border border-sky-500/35 bg-slate-900/90 p-3.5 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-[11px] font-mono-num uppercase tracking-wider text-sky-400 font-bold">
                    <Mail className="w-3.5 h-3.5" />
                    <span>Official Feedback &amp; Sponsorship Email</span>
                  </div>
                  <button
                    type="button"
                    onClick={handleCopyEmail}
                    className="inline-flex items-center gap-1 rounded-lg border border-sky-500/40 bg-sky-500/15 px-2.5 py-1 text-[11px] font-semibold text-sky-200 hover:bg-sky-500/25 transition-colors cursor-pointer"
                  >
                    {copiedEmail ? (
                      <>
                        <Check className="w-3 h-3 text-emerald-400" />
                        <span className="text-emerald-300">Copied!</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3" />
                        <span>Copy</span>
                      </>
                    )}
                  </button>
                </div>
                <div className="rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 font-mono-num text-xs sm:text-sm font-bold text-white select-all">
                  {OFFICIAL_EMAIL}
                </div>
                <p className="text-[11px] text-slate-400 leading-snug">
                  Protected by Mozilla Firefox Relay to filter spam while forwarding your feedback
                  securely to the yMax Team.
                </p>
              </div>

              {/* Important Rules */}
              <div className="rounded-xl border border-rose-500/30 bg-rose-950/15 p-3.5 space-y-1.5">
                <div className="flex items-center gap-1.5 font-display text-xs font-bold uppercase tracking-wider text-rose-300">
                  <ShieldAlert className="w-4 h-4 shrink-0" />
                  <span>Important Program Rules</span>
                </div>
                <ul className="space-y-1 text-[11px] text-slate-300 list-disc pl-4">
                  <li>Rewards are granted only for genuine community contributions.</li>
                  <li>Fake invitations, spam, or low-effort submissions will not qualify.</li>
                  <li>Verified supporters receive exclusive DLC codes, aircraft, or Advanced Mode.</li>
                </ul>
              </div>
            </div>

            {/* RIGHT COLUMN: Simplified Rules & How to Play Guide */}
            <div className="space-y-3.5 text-sm leading-relaxed text-slate-200 lg:border-l lg:border-slate-800/90 lg:pl-5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <BookOpen className="w-4 h-4 text-emerald-400" />
                  <h3 className="font-display text-base font-bold text-white">
                    Rules &amp; How to Play (Quick Guide)
                  </h3>
                </div>
                <span className="rounded border border-emerald-500/40 bg-emerald-500/15 px-2 py-0.5 font-mono-num text-[10px] font-bold text-emerald-300">
                  2.0 EDITION
                </span>
              </div>

              {/* 1. Core Flight Controls */}
              <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-3.5 space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-sky-300 font-mono-num">
                  <Plane className="w-3.5 h-3.5" />
                  <span>1. Simple Flight Controls</span>
                </div>
                <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                  <div className="rounded-lg bg-slate-950/90 px-2.5 py-1.5 border border-slate-800/80">
                    <span className="font-mono-num font-bold text-white">W / S</span>{' '}
                    <span className="text-slate-400">Pitch Nose Up / Down</span>
                  </div>
                  <div className="rounded-lg bg-slate-950/90 px-2.5 py-1.5 border border-slate-800/80">
                    <span className="font-mono-num font-bold text-white">A / D</span>{' '}
                    <span className="text-slate-400">Bank / Roll Left &amp; Right</span>
                  </div>
                  <div className="rounded-lg bg-slate-950/90 px-2.5 py-1.5 border border-slate-800/80">
                    <span className="font-mono-num font-bold text-white">Q / E</span>{' '}
                    <span className="text-slate-400">Throttle Down / Up (or TOGA)</span>
                  </div>
                  <div className="rounded-lg bg-slate-950/90 px-2.5 py-1.5 border border-slate-800/80">
                    <span className="font-mono-num font-bold text-white">← / →</span>{' '}
                    <span className="text-slate-400">Rudder &amp; Runway Steering</span>
                  </div>
                  <div className="rounded-lg bg-slate-950/90 px-2.5 py-1.5 border border-slate-800/80">
                    <span className="font-mono-num font-bold text-white">G / F</span>{' '}
                    <span className="text-slate-400">Landing Gear / Flaps</span>
                  </div>
                  <div className="rounded-lg bg-slate-950/90 px-2.5 py-1.5 border border-slate-800/80">
                    <span className="font-mono-num font-bold text-white">SPACE / V</span>{' '}
                    <span className="text-slate-400">Brakes / Cycle 11 Cameras</span>
                  </div>
                </div>
                <div className="rounded-lg border border-amber-500/35 bg-amber-950/20 px-2.5 py-1.5 text-[11px] text-amber-200 flex items-center gap-2">
                  <Flame className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                  <span>
                    <strong className="text-white">Concorde Exclusive:</strong> Hold{' '}
                    <span className="font-mono-num font-bold text-amber-300">SHIFT</span> (or touch{' '}
                    <span className="font-mono-num font-bold text-amber-300">TURBO</span>) to blast
                    up to <strong>1,000,000 KT</strong>!
                  </span>
                </div>
              </div>

              {/* 2. How to Earn Money & Pilot XP (50 Levels) */}
              <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-3.5 space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-emerald-300 font-mono-num">
                  <Trophy className="w-3.5 h-3.5" />
                  <span>2. How to Earn Money ($) &amp; Pilot XP (50 Levels)</span>
                </div>
                <ul className="space-y-1 text-[11px] text-slate-300">
                  <li>
                    <strong className="text-white">Start Free:</strong> Begin at Level 1 with the{' '}
                    <strong className="text-sky-300">Cessna 172 Skyhawk</strong> and unlock all 12
                    aircraft up to the A380 &amp; Concorde!
                  </li>
                  <li>
                    <strong className="text-white">Fly &amp; Land:</strong> Earn{' '}
                    <span className="text-emerald-300 font-mono-num font-semibold">$1 + 2 XP/min</span>{' '}
                    in the air, <span className="text-emerald-300 font-mono-num font-semibold">$30 + 25 XP</span>{' '}
                    per landing, plus stacking <strong className="text-amber-300">Good (49+)</strong>,{' '}
                    <strong className="text-emerald-300">Excellent (85+)</strong> &amp;{' '}
                    <strong className="text-sky-300">Perfect (95+)</strong> landing bonuses!
                  </li>
                  <li>
                    <strong className="text-white">Daily Streaks, Missions &amp; Contracts:</strong>{' '}
                    Claim +$100 First Flight of the Day, 7-day login rewards, 14 missions, 6 flight
                    contracts, and 12 achievements. Zero pay-to-win, zero maintenance fees.
                  </li>
                </ul>
              </div>

              {/* 3. Emergency Landings & Real-World Rules */}
              <div className="rounded-xl border border-cyan-500/30 bg-cyan-950/15 p-3.5 space-y-1.5">
                <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-cyan-300 font-mono-num">
                  <Route className="w-3.5 h-3.5" />
                  <span>3. Emergency Road &amp; Local Airport Landings</span>
                </div>
                <p className="text-[11px] text-slate-200 leading-snug">
                  Need an emergency landing? Touch down smoothly with wings level and gear down on
                  any <strong className="text-white">straight, flat, empty road</strong> OR any{' '}
                  <strong className="text-white">local uncharted airport</strong> not listed on the
                  map — the simulator accepts it cleanly and awards full landing score, money, and
                  XP!
                </p>
              </div>

              {/* 4. All Features at a Glance */}
              <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-3.5 space-y-1.5">
                <div className="text-xs font-bold uppercase tracking-wider text-indigo-300 font-mono-num">
                  4. Explore Every Mode &amp; Feature
                </div>
                <ul className="space-y-1 text-[11px] text-slate-300">
                  <li>
                    <strong className="text-white">Shop, Hangar &amp; 3D Customization:</strong>{' '}
                    Inspect all 12 aircraft in interactive 3D (Exterior, Cockpit, Cabin), compare
                    stats side-by-side, and paint custom colors &amp; registration numbers.
                  </li>
                  <li>
                    <strong className="text-white">Free Passenger &amp; Flight Attendant Modes:</strong>{' '}
                    Walk through the upgraded 35-gate airport with diverse real aircraft across all
                    12 models, airline emblem tail logos, ATC tower, and smooth arriving flights!
                  </li>
                  <li>
                    <strong className="text-white">Google Earth 3D &amp; DLC Codes:</strong> Fly
                    anywhere on Earth with photorealistic Google Earth 3D. Enter DLC codes anytime
                    in the Home Screen top bar.
                  </li>
                </ul>
              </div>
            </div>
          </div>
        </div>

        {/* Footer Bar with Interactive App Tour CTA */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-800/90 bg-slate-900/95 px-4 sm:px-6 py-3 shrink-0">
          <div className="text-[11px] text-slate-400">
            Have a DLC code? Enter it anytime in the{' '}
            <span className="text-sky-300 font-semibold">Enter DLC Code</span> box on the Home
            Screen top bar.
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            {onStartTour && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onStartTour();
                }}
                className="inline-flex items-center gap-2 rounded-xl border border-emerald-400/50 bg-emerald-500/15 px-4 py-2 font-display text-xs sm:text-sm font-bold text-emerald-200 transition-colors hover:bg-emerald-500/25 cursor-pointer"
              >
                <Compass className="w-4 h-4 text-emerald-300" />
                <span>Start Interactive App Tour</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl bg-sky-500 px-5 py-2 font-display text-xs sm:text-sm font-bold text-slate-950 transition-colors hover:bg-sky-400 cursor-pointer"
            >
              Enter yMax Flight Simulator
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
