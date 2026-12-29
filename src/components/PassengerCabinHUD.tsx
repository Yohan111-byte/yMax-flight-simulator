import React, { useMemo, useState } from 'react';
import {
  Armchair,
  Building2,
  Camera,
  ChevronDown,
  ChevronUp,
  Footprints,
  Home,
  Layers,
  Plane,
  PlaneLanding,
  Sun,
  Volume2,
  X,
} from 'lucide-react';
import { CameraMode, FlightState } from '../types/flight';
import { CabinLayoutMeta, CabinLightingMode, CabinSeatAnchor } from '../sim/aircraftCabin';
import { PassengerFlightStage } from '../sim/passengerAutoCaptain';
import { METERS_TO_FEET } from '../data/airports';
import { ClipWingMascot } from './SimClippyBot';

interface PassengerCabinHUDProps {
  flightNumber: string;
  airlineName: string;
  departureIcao: string;
  destinationIcao: string;
  destinationCity: string;
  flightState: FlightState;
  stage: PassengerFlightStage;
  stageLabel: string;
  seatbeltSignOn: boolean;
  seatedSeatId: string | null;
  preferredSeatId: string;
  cabinLighting: CabinLightingMode;
  cabinLayout?: CabinLayoutMeta | null;
  activeCabinDeck?: 1 | 2;
  cameraMode: CameraMode;
  paToast: { title: string; text: string } | null;
  showClippy: boolean;
  onSitInSeat: (seatId: string) => void;
  onStandUp: () => void;
  onChangeCabinDeck?: (deck: 1 | 2) => void;
  onChangeLighting: (mode: CabinLightingMode) => void;
  onChangeCamera: (mode: CameraMode) => void;
  onTriggerDescent: () => void;
  onTakeControlsAsPilot: () => void;
  onReturnToTerminal: () => void;
  onToggleClippy: () => void;
  onOpenHome: () => void;
}

export const PassengerCabinHUD: React.FC<PassengerCabinHUDProps> = ({
  flightNumber,
  airlineName,
  departureIcao,
  destinationIcao,
  destinationCity,
  flightState,
  stage,
  stageLabel,
  seatbeltSignOn,
  seatedSeatId,
  preferredSeatId,
  cabinLighting,
  cabinLayout,
  activeCabinDeck = 1,
  cameraMode,
  paToast,
  showClippy,
  onSitInSeat,
  onStandUp,
  onChangeCabinDeck,
  onChangeLighting,
  onChangeCamera,
  onTriggerDescent,
  onTakeControlsAsPilot,
  onReturnToTerminal,
  onToggleClippy,
  onOpenHome,
}) => {
  const [seatMapOpen, setSeatMapOpen] = useState(false);
  const [seatPickerDeck, setSeatPickerDeck] = useState<1 | 2>(activeCabinDeck);
  const [dockCollapsed, setDockCollapsed] = useState(false);

  const altFt = Math.max(0, Math.round(flightState.altitudeMeters * METERS_TO_FEET));
  const iasKt = Math.max(0, Math.round(flightState.iasKt));

  const hasTwoFloors = Boolean(cabinLayout?.hasTwoFloors);
  const effectivePreferredSeat = useMemo(() => {
    const seats = cabinLayout?.seats || [];
    if (seats.some((s) => s.id === preferredSeatId)) return preferredSeatId;
    const deckWindow = seats.find((s) => s.deck === activeCabinDeck && s.isWindow);
    return deckWindow?.id || seats[0]?.id || preferredSeatId;
  }, [cabinLayout, preferredSeatId, activeCabinDeck]);

  // Group seats by row for the currently viewed deck inside the Seat Picker Modal
  const groupedSeatRows = useMemo(() => {
    const seats = (cabinLayout?.seats || []).filter((s) =>
      hasTwoFloors ? s.deck === seatPickerDeck : true
    );
    const byRow = new Map<number, CabinSeatAnchor[]>();
    for (const s of seats) {
      const arr = byRow.get(s.row) || [];
      arr.push(s);
      byRow.set(s.row, arr);
    }
    return Array.from(byRow.entries())
      .sort((a, b) => a[0] - b[0])
      .map(([row, rowSeats]) => {
        const port = rowSeats.filter((s) => s.side === -1).sort((a, b) => a.x - b.x);
        const center = rowSeats.filter((s) => s.side === 0).sort((a, b) => a.x - b.x);
        const stbd = rowSeats.filter((s) => s.side === 1).sort((a, b) => a.x - b.x);
        return { row, port, center, stbd };
      });
  }, [cabinLayout, hasTwoFloors, seatPickerDeck]);

  const activeDeckLabel =
    cabinLayout?.decks.find((d) => d.deck === activeCabinDeck)?.label ||
    (activeCabinDeck === 2 ? 'Floor 2 · Upper Deck' : 'Floor 1 · Main Deck');

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-3 sm:p-4 select-none">
      {/* TOP BAR: Sleek Aerospace Passenger Flight Strip */}
      <header
        role="banner"
        aria-label="Passenger flight status and actions"
        className="cockpit-panel pointer-events-auto mx-auto flex w-full max-w-5xl items-center justify-between gap-3 rounded-2xl px-3.5 py-2"
      >
        <div className="flex flex-wrap items-center gap-3 min-w-0">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-sky-500/15 border border-sky-400/40 shrink-0">
              <Plane className="w-4 h-4 text-sky-300" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono-num text-xs font-bold text-white">{flightNumber}</span>
                <span className="text-xs text-slate-300 truncate">{airlineName}</span>
                <span className="font-mono-num text-xs font-bold text-sky-300 whitespace-nowrap">
                  {departureIcao} → {destinationIcao}
                </span>
                {cabinLayout && (
                  <span className="rounded bg-slate-800/90 border border-slate-700 px-1.5 py-0.5 font-mono-num text-[10px] font-semibold text-amber-300">
                    {cabinLayout.title}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2 text-[11px] text-slate-300">
                <span className="font-semibold text-emerald-300">{stageLabel}</span>
                <span className="text-slate-600" aria-hidden="true">·</span>
                <span className="font-mono-num text-white font-medium">{altFt.toLocaleString()} FT</span>
                <span className="text-slate-600" aria-hidden="true">·</span>
                <span className="font-mono-num text-white font-medium">
                  {iasKt.toLocaleString()} KT
                </span>
                {flightState.mach >= 1.0 && (
                  <>
                    <span className="text-slate-600" aria-hidden="true">·</span>
                    <span className="font-mono-num text-cyan-300 font-bold">
                      MACH {flightState.mach.toFixed(1)}
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>

          <div
            role="status"
            className={`border-l border-slate-700/70 pl-3 font-mono-num text-[11px] font-bold tracking-wider whitespace-nowrap ${
              seatbeltSignOn ? 'text-amber-300' : 'text-emerald-300'
            }`}
          >
            {seatbeltSignOn ? 'SEATBELT: ON' : 'SEATBELT: OFF'}
          </div>
        </div>

        {/* Top Right Actions */}
        <nav aria-label="Passenger top actions" className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onTakeControlsAsPilot}
            className="flex min-h-[38px] items-center gap-1.5 rounded-xl border border-amber-400/60 bg-amber-500/15 px-3 py-2 text-xs font-bold text-amber-100 hover:bg-amber-400 hover:text-slate-950 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 whitespace-nowrap"
            title="Take Control (Hijack) — switch into the Flight Deck and fly this aircraft manually"
          >
            <Plane className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Take Control (Hijack)</span>
          </button>

          <button
            type="button"
            onClick={onToggleClippy}
            aria-pressed={showClippy}
            aria-label="Toggle ClipWing Sim AI helper"
            className={`flex min-h-[38px] items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${
              showClippy
                ? 'border-amber-300 bg-amber-400 text-slate-950'
                : 'border-amber-400/50 bg-amber-500/10 text-amber-100 hover:bg-amber-500/20'
            }`}
            title="Ask ClipWing — yMax Sim Helper"
          >
            <ClipWingMascot size={18} />
          </button>

          <button
            type="button"
            onClick={onOpenHome}
            aria-label="Return to Home Screen"
            className="flex h-[38px] w-[38px] items-center justify-center rounded-xl border border-slate-700/80 bg-slate-900/80 text-slate-100 hover:border-slate-500 hover:bg-slate-800 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
            title="Home Screen"
          >
            <Home className="w-4 h-4" aria-hidden="true" />
          </button>
        </nav>
      </header>

      {/* CENTER-TOP: CAPTAIN / CABIN CREW PA TOAST */}
      <div className="flex flex-col items-center gap-2">
        {paToast && (
          <div
            role="status"
            aria-live="polite"
            className="cockpit-panel pointer-events-auto max-w-xl rounded-2xl border-sky-400/55 px-5 py-3.5"
          >
            <div className="flex items-center gap-2 font-mono-num text-[11px] font-bold tracking-wider text-sky-300">
              <Volume2 className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>CABIN PA · {paToast.title}</span>
            </div>
            <p className="mt-1 text-xs sm:text-sm text-slate-100 leading-relaxed">
              &ldquo;{paToast.text}&rdquo;
            </p>
          </div>
        )}
      </div>

      {/* BOTTOM: REAL AIRCRAFT CABIN CONTROLS DOCK */}
      <div className="flex flex-col items-center gap-2">
        {!dockCollapsed && cameraMode === 'cabin' && (
          <div className="cockpit-panel rounded-xl px-3.5 py-1.5 text-[11px] text-slate-200">
            {seatedSeatId
              ? `Seated in ${seatedSeatId} (${activeDeckLabel}) · Drag mouse to look out windows · Press [E] to stand up`
              : hasTwoFloors
              ? `Walking A380 ${activeDeckLabel} · W/A/S/D Walk Aisles & Grand Stairs · [U] Switch Floor 1/2 · [E] Sit in ${effectivePreferredSeat}`
              : `Walking ${cabinLayout?.title || 'Cabin'} · W/S Walk Aisle · Drag to Look · [E] Sit in ${effectivePreferredSeat}`}
          </div>
        )}

        <div className="pointer-events-auto flex flex-col items-center w-full max-w-5xl">
          <button
            type="button"
            onClick={() => setDockCollapsed((c) => !c)}
            aria-expanded={!dockCollapsed}
            className="cockpit-panel flex items-center gap-1.5 rounded-t-xl border-b-0 px-4 py-1 text-[11px] font-medium text-slate-200 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
          >
            {dockCollapsed ? (
              <>
                <ChevronUp className="w-3.5 h-3.5 text-sky-400" aria-hidden="true" />
                <span>Show Cabin Controls</span>
              </>
            ) : (
              <>
                <ChevronDown className="w-3.5 h-3.5 text-sky-400" aria-hidden="true" />
                <span>Hide Cabin Controls</span>
              </>
            )}
          </button>

          {!dockCollapsed && (
            <div
              role="region"
              aria-label="Cabin controls"
              className="cockpit-panel w-full flex flex-wrap items-center justify-between gap-2.5 rounded-2xl px-4 py-2.5"
            >
              {/* Seat & Aisle Walking Controls */}
              <div className="flex flex-wrap items-center gap-1.5">
                {seatedSeatId ? (
                  <button
                    type="button"
                    onClick={onStandUp}
                    className="flex min-h-[36px] items-center gap-1.5 rounded-xl bg-sky-400 px-3.5 py-1.5 text-xs font-bold text-slate-950 hover:bg-sky-300 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
                  >
                    <Footprints className="w-4 h-4" aria-hidden="true" />
                    <span>Stand Up ({seatedSeatId})</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => onSitInSeat(effectivePreferredSeat)}
                    className="flex min-h-[36px] items-center gap-1.5 rounded-xl bg-emerald-400 px-3.5 py-1.5 text-xs font-bold text-slate-950 hover:bg-emerald-300 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
                  >
                    <Armchair className="w-4 h-4" aria-hidden="true" />
                    <span>Sit in {effectivePreferredSeat}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setSeatPickerDeck(activeCabinDeck);
                    setSeatMapOpen((v) => !v);
                  }}
                  aria-expanded={seatMapOpen}
                  className={`flex min-h-[36px] items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${
                    seatMapOpen
                      ? 'border-sky-400 bg-sky-500/25 text-white'
                      : 'border-slate-700 bg-slate-900/80 text-slate-100 hover:border-sky-400'
                  }`}
                >
                  <Armchair className="w-4 h-4 text-sky-400" aria-hidden="true" />
                  <span>Choose Seat</span>
                </button>

                {/* A380 DOUBLE-DECK FLOOR SWITCHER (Floor 1 Main Deck / Floor 2 Upper Deck!) */}
                {hasTwoFloors && onChangeCabinDeck && (
                  <div
                    role="group"
                    aria-label="A380 Deck Selector"
                    className="cockpit-bezel flex items-center gap-0.5 rounded-xl p-1 border border-amber-400/40"
                  >
                    <Layers className="w-3.5 h-3.5 text-amber-300 ml-1.5 mr-1" aria-hidden="true" />
                    <button
                      type="button"
                      onClick={() => onChangeCabinDeck(1)}
                      aria-pressed={activeCabinDeck === 1}
                      className={`min-h-[28px] rounded-lg px-2.5 py-1 text-[11px] font-bold transition-colors ${
                        activeCabinDeck === 1
                          ? 'bg-amber-400 text-slate-950'
                          : 'text-amber-100 hover:bg-white/10'
                      }`}
                    >
                      Floor 1 · Main
                    </button>
                    <button
                      type="button"
                      onClick={() => onChangeCabinDeck(2)}
                      aria-pressed={activeCabinDeck === 2}
                      className={`min-h-[28px] rounded-lg px-2.5 py-1 text-[11px] font-bold transition-colors ${
                        activeCabinDeck === 2
                          ? 'bg-amber-400 text-slate-950'
                          : 'text-amber-100 hover:bg-white/10'
                      }`}
                    >
                      Floor 2 · Upper
                    </button>
                  </div>
                )}
              </div>

              {/* Cabin Mood Lighting */}
              <div
                role="group"
                aria-label="Cabin mood lighting"
                className="cockpit-bezel flex items-center gap-0.5 rounded-xl p-1"
              >
                <Sun className="w-3.5 h-3.5 text-sky-400 ml-1.5 mr-1" aria-hidden="true" />
                {(
                  [
                    ['sky', 'Sky'],
                    ['warm', 'Warm'],
                    ['night', 'Night'],
                  ] as Array<[CabinLightingMode, string]>
                ).map(([mode, label]) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => onChangeLighting(mode)}
                    aria-pressed={cabinLighting === mode}
                    className={`min-h-[28px] rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${
                      cabinLighting === mode
                        ? 'bg-sky-400 text-slate-950 font-bold'
                        : 'text-slate-300 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {/* Camera Selector */}
              <div
                role="group"
                aria-label="Cabin camera views"
                className="cockpit-bezel flex items-center gap-0.5 rounded-xl p-1"
              >
                <Camera className="w-3.5 h-3.5 text-slate-400 ml-1.5 mr-1" aria-hidden="true" />
                {(
                  [
                    ['cabin', 'Cabin'],
                    ['wing', 'Wing'],
                    ['chase', 'Exterior'],
                  ] as Array<[CameraMode, string]>
                ).map(([mode, label]) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => onChangeCamera(mode)}
                    aria-pressed={cameraMode === mode}
                    className={`min-h-[28px] rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${
                      cameraMode === mode
                        ? 'bg-sky-400 text-slate-950 font-bold'
                        : 'text-slate-300 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {/* Flight Stage Actions */}
              <div className="flex items-center gap-1.5">
                {stage !== 'DESCENT' && stage !== 'LANDING_ROLL' && stage !== 'ARRIVED' && (
                  <button
                    type="button"
                    onClick={onTriggerDescent}
                    className="flex min-h-[36px] items-center gap-1.5 rounded-xl bg-amber-400 px-3.5 py-1.5 text-xs font-bold text-slate-950 hover:bg-amber-300 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 whitespace-nowrap"
                    title={`Teleport to final approach and perform a real runway landing at ${destinationIcao}`}
                  >
                    <PlaneLanding className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>Land at {destinationIcao}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={onReturnToTerminal}
                  className={`flex min-h-[36px] items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 whitespace-nowrap ${
                    stage === 'ARRIVED'
                      ? 'bg-emerald-400 text-slate-950 hover:bg-emerald-300'
                      : 'border border-slate-700 bg-slate-900/80 text-slate-100 hover:border-slate-500 hover:text-white'
                  }`}
                >
                  <Building2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>
                    {stage === 'ARRIVED'
                      ? `Exit to ${destinationCity} Terminal`
                      : 'Return to Terminal'}
                  </span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* DYNAMIC PER-AIRCRAFT SEAT PICKER MODAL (Supports 2-Floor A380, 3-3, 2-2, and 1-2 layouts!) */}
      {seatMapOpen && (
        <div className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-slate-950/75 p-4">
          <div className="w-full max-w-lg rounded-2xl border border-slate-700 bg-[#080f1d] shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-800 bg-slate-900 px-4 py-3">
              <div>
                <div className="font-mono-num text-[10px] font-bold uppercase tracking-widest text-sky-400">
                  {cabinLayout?.title || 'REAL AIRCRAFT CABIN'} · {cabinLayout?.seatConfigLabel || ''}
                </div>
                <h3 className="font-display text-base font-bold text-white">
                  Select Your Cabin Seat
                </h3>
              </div>
              <button
                onClick={() => setSeatMapOpen(false)}
                className="rounded-lg border border-slate-700 bg-slate-800 p-1.5 text-slate-300 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {hasTwoFloors && (
              <div className="flex items-center gap-2 border-b border-slate-800 bg-slate-950 px-4 py-2.5">
                <button
                  type="button"
                  onClick={() => setSeatPickerDeck(1)}
                  className={`flex-1 rounded-xl border px-3 py-2 text-xs font-bold transition-colors ${
                    seatPickerDeck === 1
                      ? 'border-sky-400 bg-sky-500/20 text-white'
                      : 'border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-500'
                  }`}
                >
                  Floor 1 · Main Deck (2-4-2)
                </button>
                <button
                  type="button"
                  onClick={() => setSeatPickerDeck(2)}
                  className={`flex-1 rounded-xl border px-3 py-2 text-xs font-bold transition-colors ${
                    seatPickerDeck === 2
                      ? 'border-amber-400 bg-amber-500/20 text-amber-100'
                      : 'border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-500'
                  }`}
                >
                  Floor 2 · Upper Deck Suites (1-2-1)
                </button>
              </div>
            )}

            <div className="p-4 space-y-2 max-h-[64vh] overflow-y-auto">
              <div className="flex items-center justify-between text-[11px] text-slate-400 pb-1">
                <span>Blue outline = Window Seats (Live Exterior View)</span>
                <span className="text-sky-400 font-semibold">
                  {cabinLayout?.subtitle || 'Custom Interior'}
                </span>
              </div>

              <div className="space-y-1.5">
                {groupedSeatRows.map(({ row, port, center, stbd }) => (
                  <div
                    key={row}
                    className="flex items-center justify-between gap-2 rounded-lg bg-slate-900/50 px-2 py-1"
                  >
                    {/* Port bank */}
                    <div className="flex items-center gap-1">
                      {port.map((s) => {
                        const active = seatedSeatId === s.id;
                        return (
                          <button
                            key={s.id}
                            onClick={() => {
                              onSitInSeat(s.id);
                              setSeatMapOpen(false);
                            }}
                            className={`h-7 min-w-[34px] px-1.5 rounded text-[11px] font-mono-num font-bold transition-colors ${
                              active
                                ? 'bg-emerald-400 text-slate-950'
                                : s.isWindow
                                ? 'border border-sky-500/50 bg-slate-900 text-sky-200 hover:bg-sky-500 hover:text-slate-950'
                                : 'border border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-700 hover:text-white'
                            }`}
                          >
                            {s.id}
                          </button>
                        );
                      })}
                    </div>

                    {/* Center block (for A380 twin-aisle) OR Row Number */}
                    {center.length > 0 ? (
                      <div className="flex items-center gap-1 border-x border-slate-800 px-2">
                        {center.map((s) => {
                          const active = seatedSeatId === s.id;
                          return (
                            <button
                              key={s.id}
                              onClick={() => {
                                onSitInSeat(s.id);
                                setSeatMapOpen(false);
                              }}
                              className={`h-7 min-w-[34px] px-1.5 rounded text-[11px] font-mono-num font-bold transition-colors ${
                                active
                                  ? 'bg-emerald-400 text-slate-950'
                                  : 'border border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-700 hover:text-white'
                              }`}
                            >
                              {s.id}
                            </button>
                          );
                        })}
                      </div>
                    ) : (
                      <span className="font-mono-num text-[10px] text-slate-500 w-8 text-center">
                        R{row}
                      </span>
                    )}

                    {/* Starboard bank */}
                    <div className="flex items-center gap-1">
                      {stbd.map((s) => {
                        const active = seatedSeatId === s.id;
                        return (
                          <button
                            key={s.id}
                            onClick={() => {
                              onSitInSeat(s.id);
                              setSeatMapOpen(false);
                            }}
                            className={`h-7 min-w-[34px] px-1.5 rounded text-[11px] font-mono-num font-bold transition-colors ${
                              active
                                ? 'bg-emerald-400 text-slate-950'
                                : s.isWindow
                                ? 'border border-sky-500/50 bg-slate-900 text-sky-200 hover:bg-sky-500 hover:text-slate-950'
                                : 'border border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-700 hover:text-white'
                            }`}
                          >
                            {s.id}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
