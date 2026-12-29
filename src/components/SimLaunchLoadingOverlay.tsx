import React, { useEffect, useState } from 'react';
import { CheckCircle2, Compass, Gauge, Plane, Sparkles } from 'lucide-react';

export interface SimLaunchLoadingConfig {
  mode: 'flight';
  title: string;
  subtitle: string;
  vehicleLabel: string;
  locationLabel: string;
  durationMs?: number;
}

interface SimLaunchLoadingOverlayProps {
  config: SimLaunchLoadingConfig | null;
  onComplete: () => void;
}

const FLIGHT_STEPS = [
  { atPct: 0, text: 'Initializing Flight Dynamics & Aerodynamic Surfaces...' },
  { atPct: 22, text: 'Streaming Real-World Google Earth 3D Terrain & Airports...' },
  { atPct: 48, text: 'Calibrating Cockpit Avionics, PFD & Autopilot Systems...' },
  { atPct: 74, text: 'Synchronizing ATC Traffic, Weather & Runway Lighting...' },
  { atPct: 92, text: 'Cleared for Departure — Entering Flight Deck...' },
];

export const SimLaunchLoadingOverlay: React.FC<SimLaunchLoadingOverlayProps> = ({
  config,
  onComplete,
}) => {
  const [progressPct, setProgressPct] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState(10);

  useEffect(() => {
    if (!config) return;
    const durationMs = config.durationMs ?? 10000;
    const startTime = performance.now();
    setProgressPct(0);
    setSecondsLeft(Math.ceil(durationMs / 1000));

    let rafId = 0;
    let completed = false;

    const tick = (now: number) => {
      const elapsed = now - startTime;
      const frac = Math.min(1, elapsed / durationMs);
      setProgressPct(frac * 100);
      setSecondsLeft(Math.max(0, Math.ceil((durationMs - elapsed) / 1000)));

      if (frac >= 1) {
        if (!completed) {
          completed = true;
          onComplete();
        }
        return;
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [config, onComplete]);

  if (!config) return null;

  const steps = FLIGHT_STEPS;
  let activeStepIndex = 0;
  for (let i = 0; i < steps.length; i++) {
    if (progressPct >= steps[i].atPct) activeStepIndex = i;
  }
  const activeStepText = steps[activeStepIndex].text;

  return (
    <div
      className="fixed inset-0 z-[150] flex items-center justify-center bg-[#040914] text-white p-5 select-none"
      role="status"
      aria-live="polite"
      aria-label={`Loading ${config.title}`}
    >
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 50% 30%, rgba(56, 189, 248, 0.18), rgba(4, 9, 20, 0.98) 65%)',
        }}
      />

      <div className="relative w-full max-w-xl rounded-2xl border border-slate-700/80 bg-[#081121] p-6 sm:p-8 shadow-2xl">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-sky-400/50 bg-sky-500/15 text-sky-300">
              <Plane className="w-5 h-5" />
            </div>
            <div>
              <div className="font-mono-num text-[10px] font-extrabold uppercase tracking-[0.2em] text-sky-400">
                ymAx FLIGHT SIMULATOR 2.0
              </div>
              <h2 className="font-display text-lg sm:text-xl font-black tracking-tight text-white">
                {config.title}
              </h2>
            </div>
          </div>

          <div className="rounded-xl border border-slate-700 bg-slate-900 px-3 py-1.5 text-right font-mono-num">
            <div className="text-[9px] uppercase tracking-wider text-slate-400">Launching In</div>
            <div className="text-lg font-black tabular-nums leading-tight text-sky-300">
              {secondsLeft}s
            </div>
          </div>
        </div>

        <p className="mt-4 text-xs sm:text-sm text-slate-300 leading-relaxed">
          {config.subtitle}
        </p>

        <div className="mt-4 grid grid-cols-2 gap-2.5 rounded-xl border border-slate-800 bg-slate-950/90 p-3 text-xs">
          <div className="flex items-center gap-2 min-w-0">
            <Gauge className="w-4 h-4 shrink-0 text-sky-400" />
            <div className="min-w-0">
              <div className="text-[10px] uppercase tracking-wider text-slate-500">Aircraft</div>
              <div className="font-bold text-white truncate">{config.vehicleLabel}</div>
            </div>
          </div>
          <div className="flex items-center gap-2 min-w-0">
            <Compass className="w-4 h-4 shrink-0 text-emerald-400" />
            <div className="min-w-0">
              <div className="text-[10px] uppercase tracking-wider text-slate-500">Location</div>
              <div className="font-bold text-white truncate">{config.locationLabel}</div>
            </div>
          </div>
        </div>

        <div className="mt-5">
          <div className="flex items-center justify-between text-xs font-mono-num mb-2">
            <span className="font-semibold text-slate-200 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-sky-400" />
              <span>{activeStepText}</span>
            </span>
            <span className="font-black tabular-nums text-sky-300">
              {Math.round(progressPct)}%
            </span>
          </div>

          <div className="h-3.5 w-full overflow-hidden rounded-full border border-slate-700/80 bg-slate-900 p-0.5">
            <div
              className="h-full rounded-full transition-[width] duration-100 ease-linear bg-gradient-to-r from-sky-500 via-blue-400 to-cyan-300"
              style={{ width: `${Math.min(100, Math.max(2, progressPct))}%` }}
            />
          </div>
        </div>

        {/* Sequential Initialization Steps */}
        <div className="mt-4 space-y-1.5">
          {steps.map((st, idx) => {
            const done = idx < activeStepIndex || progressPct >= 99.5;
            const current = idx === activeStepIndex && !done;
            return (
              <div
                key={st.text}
                className={`flex items-center gap-2 text-[11px] font-mono-num transition-colors ${
                  done
                    ? 'text-emerald-300'
                    : current
                      ? 'text-white font-semibold'
                      : 'text-slate-500'
                }`}
              >
                <CheckCircle2
                  className={`w-3.5 h-3.5 shrink-0 ${
                    done
                      ? 'text-emerald-400'
                      : current
                        ? 'text-sky-400'
                        : 'text-slate-700'
                  }`}
                />
                <span className="truncate">{st.text}</span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
