import React, { useRef, useState } from 'react';
import { Camera, Compass, Flame, RotateCcw, Wind } from 'lucide-react';
import { AircraftId, ControlInputs, FlightState } from '../types/flight';
import { FLAP_DETENTS } from '../sim/physics';

interface TouchscreenOverlayProps {
  aircraftId: AircraftId;
  state: FlightState;
  inputs: ControlInputs;
  smokeEnabled: boolean;
  onTouchAxes: (pitch: number, roll: number, yaw: number) => void;
  onThrottleChange: (val: number) => void;
  onEngageToga: () => void;
  onFlapsChange: (idx: number) => void;
  onToggleGear: () => void;
  onToggleReverse: () => void;
  onToggleParkingBrake: () => void;
  onHoldBrakes: (active: boolean) => void;
  onConcordeTurboChange?: (active: boolean) => void;
  onCycleCamera: () => void;
  onLevelWings: () => void;
  onToggleSmoke: () => void;
  onAdjustTrim: (delta: number) => void;
  onResetAircraft: () => void;
}

export const TouchscreenOverlay: React.FC<TouchscreenOverlayProps> = ({
  aircraftId,
  state,
  inputs,
  smokeEnabled,
  onTouchAxes,
  onThrottleChange,
  onEngageToga,
  onFlapsChange,
  onToggleGear,
  onToggleReverse,
  onToggleParkingBrake,
  onHoldBrakes,
  onConcordeTurboChange,
  onCycleCamera,
  onLevelWings,
  onToggleSmoke,
  onAdjustTrim,
  onResetAircraft,
}) => {
  const padRef = useRef<HTMLDivElement | null>(null);
  const axesRef = useRef({ pitch: 0, roll: 0, yaw: 0 });
  const [knobPos, setKnobPos] = useState({ x: 0, y: 0 });

  const emitAxes = () => {
    onTouchAxes(axesRef.current.pitch, axesRef.current.roll, axesRef.current.yaw);
  };

  const updateYokeFromPointer = (clientX: number, clientY: number) => {
    const el = padRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width * 0.5;
    const cy = rect.top + rect.height * 0.5;
    const maxR = rect.width * 0.42;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }
    setKnobPos({ x: dx, y: dy });
    // Roll: right (+1), left (-1); Pitch: pull down = nose up (+1), push up = nose down (-1)
    axesRef.current.roll = Math.max(-1, Math.min(1, dx / maxR));
    axesRef.current.pitch = Math.max(-1, Math.min(1, dy / maxR));
    emitAxes();
  };

  const resetYoke = () => {
    setKnobPos({ x: 0, y: 0 });
    axesRef.current.pitch = 0;
    axesRef.current.roll = 0;
    emitAxes();
  };

  const setRudder = (yaw: number) => {
    axesRef.current.yaw = yaw;
    emitAxes();
  };

  return (
    <div className="pointer-events-none fixed inset-x-3 bottom-24 z-20 flex items-end justify-between gap-3 select-none">
      {/* LEFT CLUSTER: Draggable Virtual Yoke + Rudder Pedals + Pitch Trim */}
      <div
        data-tour="touch-yoke"
        className="pointer-events-auto flex flex-col items-center gap-2 rounded-2xl border border-sky-500/50 bg-slate-950/90 p-3 shadow-2xl"
      >
        <div className="font-mono-num text-[10px] uppercase tracking-wider text-sky-400">
          TOUCH YOKE · DRAG TO STEER
        </div>
        <div
          ref={padRef}
          onPointerDown={(e) => {
            (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
            updateYokeFromPointer(e.clientX, e.clientY);
          }}
          onPointerMove={(e) => {
            if (e.buttons > 0 || e.pressure > 0) {
              updateYokeFromPointer(e.clientX, e.clientY);
            }
          }}
          onPointerUp={resetYoke}
          onPointerCancel={resetYoke}
          className="relative h-40 w-40 rounded-full border-2 border-slate-700 bg-slate-900/95 touch-none flex items-center justify-center"
        >
          {/* Crosshair guide */}
          <div className="pointer-events-none absolute inset-x-4 top-1/2 h-px bg-slate-700/80" />
          <div className="pointer-events-none absolute inset-y-4 left-1/2 w-px bg-slate-700/80" />
          <span className="pointer-events-none absolute top-1.5 text-[9px] font-mono-num text-slate-400">
            NOSE DN
          </span>
          <span className="pointer-events-none absolute bottom-1.5 text-[9px] font-mono-num text-slate-400">
            NOSE UP
          </span>
          <span className="pointer-events-none absolute left-2 text-[9px] font-mono-num text-slate-400">
            L
          </span>
          <span className="pointer-events-none absolute right-2 text-[9px] font-mono-num text-slate-400">
            R
          </span>

          {/* Thumbstick Handle */}
          <div
            style={{ transform: `translate(${knobPos.x}px, ${knobPos.y}px)` }}
            className="pointer-events-none h-12 w-12 rounded-full border-2 border-sky-300 bg-sky-500/85 shadow-lg shadow-sky-500/30 flex items-center justify-center font-mono-num text-[10px] font-bold text-slate-950"
          >
            YOKE
          </div>
        </div>

        {/* Rudder Touch Pedals */}
        <div className="grid grid-cols-2 gap-1.5 w-full">
          <button
            onPointerDown={() => setRudder(-0.85)}
            onPointerUp={() => setRudder(0)}
            onPointerLeave={() => setRudder(0)}
            onPointerCancel={() => setRudder(0)}
            className="min-h-[44px] rounded-xl bg-slate-800 border border-slate-700 text-xs font-bold text-white active:bg-sky-500 active:text-slate-950 touch-none"
          >
            ← RUDDER L
          </button>
          <button
            onPointerDown={() => setRudder(0.85)}
            onPointerUp={() => setRudder(0)}
            onPointerLeave={() => setRudder(0)}
            onPointerCancel={() => setRudder(0)}
            className="min-h-[44px] rounded-xl bg-slate-800 border border-slate-700 text-xs font-bold text-white active:bg-sky-500 active:text-slate-950 touch-none"
          >
            RUDDER R →
          </button>
        </div>

        {/* Pitch Trim Strip */}
        <div className="flex items-center justify-between gap-1.5 w-full">
          <button
            onClick={() => onAdjustTrim(-0.5)}
            className="min-h-[40px] flex-1 rounded-lg bg-slate-800 text-xs font-bold text-slate-200 active:bg-sky-500 active:text-slate-950"
          >
            TRIM -
          </button>
          <span className="font-mono-num text-[11px] text-amber-300 px-1">
            {state.pitchTrimDeg.toFixed(1)}°
          </span>
          <button
            onClick={() => onAdjustTrim(0.5)}
            className="min-h-[40px] flex-1 rounded-lg bg-slate-800 text-xs font-bold text-slate-200 active:bg-sky-500 active:text-slate-950"
          >
            TRIM +
          </button>
        </div>
      </div>

      {/* RIGHT CLUSTER: Vertical Touch Throttle + Complete Flight Deck Touch Buttons */}
      <div className="pointer-events-auto flex items-end gap-2.5 rounded-2xl border border-sky-500/50 bg-slate-950/90 p-3 shadow-2xl">
        {/* Flight Action Touch Grid */}
        <div className="grid grid-cols-2 gap-1.5 w-44">
          <button
            onClick={onToggleGear}
            className={`min-h-[44px] rounded-xl text-xs font-bold ${
              inputs.gearDown
                ? 'bg-emerald-600 text-white'
                : 'bg-slate-800 text-slate-200'
            }`}
          >
            GEAR {inputs.gearDown ? 'DN' : 'UP'}
          </button>
          <button
            onClick={onToggleParkingBrake}
            className={`min-h-[44px] rounded-xl text-xs font-bold ${
              inputs.parkingBrake
                ? 'bg-red-600 text-white'
                : 'bg-slate-800 text-slate-200'
            }`}
          >
            PARK BRK
          </button>
          <button
            onClick={() => onFlapsChange(Math.max(0, inputs.flapsIndex - 1))}
            className="min-h-[44px] rounded-xl bg-slate-800 text-xs font-bold text-sky-300 active:bg-sky-500 active:text-slate-950"
          >
            FLAPS -
          </button>
          <button
            onClick={() =>
              onFlapsChange(Math.min(FLAP_DETENTS.length - 1, inputs.flapsIndex + 1))
            }
            className="min-h-[44px] rounded-xl bg-slate-800 text-xs font-bold text-sky-300 active:bg-sky-500 active:text-slate-950"
          >
            FLAPS + ({Math.round(state.flapsDeg)}°)
          </button>
          <button
            onPointerDown={() => onHoldBrakes(true)}
            onPointerUp={() => onHoldBrakes(false)}
            onPointerLeave={() => onHoldBrakes(false)}
            onPointerCancel={() => onHoldBrakes(false)}
            className="min-h-[44px] rounded-xl bg-amber-600 text-xs font-bold text-white active:bg-amber-400 active:text-slate-950 touch-none"
          >
            HOLD BRAKE
          </button>
          <button
            onClick={onToggleReverse}
            className={`min-h-[44px] rounded-xl text-xs font-bold ${
              inputs.reverseThrust
                ? 'bg-orange-500 text-slate-950'
                : 'bg-slate-800 text-slate-200'
            }`}
          >
            REV THR
          </button>
          <button
            onClick={onLevelWings}
            className="min-h-[44px] flex items-center justify-center gap-1 rounded-xl bg-slate-800 text-xs font-bold text-emerald-300 active:bg-emerald-500 active:text-slate-950"
          >
            <Compass className="w-3.5 h-3.5" /> LEVEL
          </button>
          <button
            onClick={onCycleCamera}
            className="min-h-[44px] flex items-center justify-center gap-1 rounded-xl bg-slate-800 text-xs font-bold text-sky-300 active:bg-sky-500 active:text-slate-950"
          >
            <Camera className="w-3.5 h-3.5" /> CAM
          </button>
          <button
            onClick={onToggleSmoke}
            className={`min-h-[44px] flex items-center justify-center gap-1 rounded-xl text-xs font-bold ${
              smokeEnabled
                ? 'bg-cyan-400 text-slate-950'
                : 'bg-slate-800 text-slate-200'
            }`}
          >
            <Wind className="w-3.5 h-3.5" /> SMOKE
          </button>
          <button
            onClick={onResetAircraft}
            className="min-h-[44px] flex items-center justify-center gap-1 rounded-xl bg-slate-800 text-xs font-bold text-amber-300 active:bg-amber-500 active:text-slate-950"
          >
            <RotateCcw className="w-3.5 h-3.5" /> RESET
          </button>
        </div>

        {/* Vertical Touch Throttle Column */}
        <div className="flex flex-col items-center gap-1.5 border-l border-slate-800 pl-2.5">
          {aircraftId === 'concorde' && onConcordeTurboChange && (
            <button
              type="button"
              onPointerDown={() => onConcordeTurboChange(true)}
              onPointerUp={() => onConcordeTurboChange(false)}
              onPointerLeave={() => onConcordeTurboChange(false)}
              onPointerCancel={() => onConcordeTurboChange(false)}
              className={`min-h-[42px] w-16 rounded-lg font-mono-num text-[10px] font-black tracking-wider flex flex-col items-center justify-center touch-none ${
                state.concordeTurboActive
                  ? 'bg-amber-400 text-slate-950 shadow-lg shadow-amber-500/40'
                  : 'bg-gradient-to-b from-orange-500 to-amber-500 text-slate-950'
              }`}
            >
              <Flame className="w-3.5 h-3.5" />
              <span>TURBO</span>
            </button>
          )}
          <button
            onClick={onEngageToga}
            className="min-h-[40px] w-16 rounded-lg bg-emerald-500 text-[11px] font-mono-num font-bold text-slate-950 active:bg-emerald-400"
          >
            TOGA
          </button>
          <div className="relative flex h-36 w-14 items-center justify-center rounded-xl border border-slate-700 bg-slate-900">
            <input
              type="range"
              min={0}
              max={100}
              value={Math.round(inputs.throttle * 100)}
              onChange={(e) => onThrottleChange(Number(e.target.value) / 100)}
              style={{ transform: 'rotate(-90deg)' }}
              className="w-32 accent-emerald-400 cursor-pointer touch-none"
              aria-label="Touch Throttle Slider"
            />
          </div>
          <div className="font-mono-num text-xs font-bold text-emerald-400">
            {Math.round(inputs.throttle * 100)}%
          </div>
          <button
            onClick={() => onThrottleChange(0)}
            className="min-h-[38px] w-16 rounded-lg bg-slate-800 text-[11px] font-mono-num font-bold text-slate-300 active:bg-slate-700"
          >
            IDLE
          </button>
        </div>
      </div>
    </div>
  );
};
