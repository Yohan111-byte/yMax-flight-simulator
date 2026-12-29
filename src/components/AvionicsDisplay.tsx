import React, { useMemo, useState } from 'react';
import { Navigation, Search, X } from 'lucide-react';
import {
  AircraftId,
  AirportData,
  AutopilotState,
  ControlInputs,
  FlightPlan,
  FlightState,
  OverheadSystemsState,
} from '../types/flight';
import { METERS_TO_FEET, WORLD_AIRPORTS, haversineNm, initialBearingDeg } from '../data/airports';

interface AvionicsDisplayProps {
  aircraftId: AircraftId;
  state: FlightState;
  inputs: ControlInputs;
  autopilot: AutopilotState;
  flightPlan: FlightPlan | null;
  overhead: OverheadSystemsState;
  qnhHpa: number;
  baroStd: boolean;
  onToggleBaroStd: () => void;
  onSelectGpsDestination: (airport: AirportData | null) => void;
  onUpdateAutopilot: (patch: Partial<AutopilotState>) => void;
}

export const AvionicsDisplay: React.FC<AvionicsDisplayProps> = ({
  aircraftId,
  state,
  inputs,
  autopilot,
  flightPlan,
  overhead,
  qnhHpa,
  baroStd,
  onToggleBaroStd,
  onSelectGpsDestination,
  onUpdateAutopilot,
}) => {
  const [gpsPickerOpen, setGpsPickerOpen] = useState(false);
  const [gpsSearch, setGpsSearch] = useState('');

  const isAirbus = aircraftId === 'a320' || aircraftId === 'a380';
  const isA380 = aircraftId === 'a380';
  const isConcorde = aircraftId === 'concorde';
  const altFt = Math.round(state.altitudeMeters * METERS_TO_FEET);
  const aglFt = Math.round(state.aglMeters * METERS_TO_FEET);
  const hdgDeg = Math.round(((state.headingRad * 180) / Math.PI + 360) % 360);
  const pitchDeg = (state.pitchRad * 180) / Math.PI;
  const rollDeg = (state.rollRad * 180) / Math.PI;
  const vsFpm = Math.round(state.verticalSpeedFpm / 50) * 50;
  const fuelPct = Math.round((state.fuelKg / state.maxFuelKg) * 100);
  const avgN1 = (state.n1Left + state.n1Right) * 0.5;

  const destAirport = flightPlan
    ? WORLD_AIRPORTS.find((a) => a.icao === flightPlan.destinationIcao) || null
    : null;
  const destDistNm = destAirport
    ? haversineNm(state.lat, state.lon, destAirport.lat, destAirport.lon)
    : null;
  const destBearing = destAirport
    ? initialBearingDeg(state.lat, state.lon, destAirport.lat, destAirport.lon)
    : null;

  // Signed relative bearing in [-180, +180] degrees
  let relDestDeg = 0;
  if (destBearing !== null) {
    relDestDeg = ((destBearing - hdgDeg + 540) % 360) - 180;
  }
  const relDestRad = (relDestDeg * Math.PI) / 180;
  const isDestInFrontArc = Math.abs(relDestDeg) <= 84;
  // Scale marker distance smoothly inside compass radius (16..56 px)
  const markerRadius =
    destDistNm !== null ? Math.min(56, Math.max(18, (destDistNm / 120) * 56)) : 48;
  const clampedArcRad = Math.max(-1.42, Math.min(1.42, relDestRad));
  const markerX = 84 + Math.sin(clampedArcRad) * (isDestInFrontArc ? markerRadius : 58);
  const markerY = 66 - Math.cos(clampedArcRad) * (isDestInFrontArc ? markerRadius : 58);
  const eteMin =
    destDistNm !== null
      ? Math.max(1, Math.round((destDistNm / Math.max(110, state.groundSpeedKt)) * 60))
      : null;

  const filteredAirports = useMemo(() => {
    const q = gpsSearch.trim().toLowerCase();
    if (!q) return WORLD_AIRPORTS.slice(0, 18);
    return WORLD_AIRPORTS.filter(
      (a) =>
        a.icao.toLowerCase().includes(q) ||
        a.city.toLowerCase().includes(q) ||
        a.name.toLowerCase().includes(q) ||
        a.country.toLowerCase().includes(q)
    ).slice(0, 18);
  }, [gpsSearch]);

  return (
    <div className="pointer-events-auto flex flex-col gap-2 relative">
      {/* Inline GPS Destination Selector Popover anchored directly above the GS/ND gauge */}
      {gpsPickerOpen && (
        <div className="absolute bottom-full left-0 sm:left-48 mb-2 z-30 w-72 rounded-xl border border-fuchsia-500/60 bg-slate-950/96 p-3 shadow-2xl">
          <div className="flex items-center justify-between border-b border-slate-800 pb-2">
            <div className="flex items-center gap-1.5 text-xs font-bold text-fuchsia-300">
              <Navigation className="w-3.5 h-3.5" />
              <span>SET GPS DESTINATION</span>
            </div>
            <button
              onClick={() => setGpsPickerOpen(false)}
              className="rounded p-0.5 text-slate-400 hover:text-white"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="relative mt-2">
            <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-2.5" />
            <input
              type="text"
              value={gpsSearch}
              onChange={(e) => setGpsSearch(e.target.value)}
              placeholder="Search ICAO, city or country..."
              className="w-full rounded-lg border border-slate-700 bg-slate-900 pl-8 pr-2.5 py-1.5 text-xs text-white placeholder-slate-500 focus:border-fuchsia-400 focus:outline-none"
            />
          </div>

          <div className="mt-2 max-h-48 overflow-y-auto space-y-1">
            {destAirport && (
              <button
                onClick={() => {
                  onSelectGpsDestination(null);
                  setGpsPickerOpen(false);
                }}
                className="w-full rounded-md border border-slate-800 bg-slate-900/90 px-2.5 py-1.5 text-left text-[11px] font-semibold text-red-300 hover:bg-red-950/60"
              >
                Clear Active GPS Destination
              </button>
            )}
            {filteredAirports.map((ap) => {
              const dist = haversineNm(state.lat, state.lon, ap.lat, ap.lon);
              const brg = Math.round(initialBearingDeg(state.lat, state.lon, ap.lat, ap.lon));
              const isSelected = destAirport?.icao === ap.icao;
              return (
                <button
                  key={ap.icao}
                  onClick={() => {
                    onSelectGpsDestination(ap);
                    setGpsPickerOpen(false);
                  }}
                  className={`w-full flex items-center justify-between rounded-md px-2.5 py-1.5 text-left text-xs transition-colors ${
                    isSelected
                      ? 'bg-fuchsia-500 text-slate-950 font-bold'
                      : 'bg-slate-900/70 text-slate-200 hover:bg-fuchsia-500/20'
                  }`}
                >
                  <div className="truncate pr-2">
                    <span className="font-mono-num font-bold mr-1.5">{ap.icao}</span>
                    <span className="text-[11px] opacity-85">{ap.city}</span>
                  </div>
                  <div className="font-mono-num text-[10px] shrink-0 opacity-85">
                    {Math.round(dist)}NM · {brg.toString().padStart(3, '0')}°
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Boeing 737 MCP / Airbus A320/A380 FCU Autopilot Strip */}
      <div
        data-tour="hud-autopilot"
        className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-700/80 bg-slate-950/94 px-3 py-1.5 text-xs"
      >
        <span className="text-[10px] font-mono-num uppercase tracking-wider text-slate-400 pr-1 border-r border-slate-800">
          {isConcorde ? 'CONC AFCS' : isA380 ? 'A380 FCU' : isAirbus ? 'A320 FCU' : 'B738 MCP'}
        </span>

        <button
          onClick={() =>
            onUpdateAutopilot({
              engaged: !autopilot.engaged,
              targetHeadingDeg: hdgDeg,
              targetAltitudeFt: Math.max(1000, Math.round(altFt / 500) * 500),
              targetSpeedKt: Math.max(160, Math.round(state.iasKt)),
            })
          }
          className={`px-2.5 py-1 rounded font-display font-semibold tracking-wider transition-colors whitespace-nowrap ${
            autopilot.engaged
              ? 'bg-emerald-500 text-slate-950'
              : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
          }`}
        >
          {isAirbus ? 'AP1' : 'CMD A'} {autopilot.engaged ? 'ON' : 'OFF'}
        </button>

        <button
          onClick={() => onUpdateAutopilot({ flightDirector: !autopilot.flightDirector })}
          className={`px-2 py-1 rounded font-mono-num text-[11px] font-semibold transition-colors ${
            autopilot.flightDirector
              ? 'bg-emerald-600/90 text-white'
              : 'bg-slate-800 text-slate-400 hover:text-white'
          }`}
        >
          FD
        </button>

        {/* HDG Hold */}
        <div className="flex items-center gap-1 border-l border-slate-800 pl-2">
          <button
            onClick={() => onUpdateAutopilot({ headingHold: !autopilot.headingHold, lnav: false })}
            className={`px-1.5 py-0.5 rounded font-mono-num text-[11px] font-semibold ${
              autopilot.headingHold ? 'bg-sky-500 text-slate-950' : 'bg-slate-800 text-slate-400'
            }`}
          >
            HDG
          </button>
          <button
            onClick={() =>
              onUpdateAutopilot({ targetHeadingDeg: (autopilot.targetHeadingDeg + 355) % 360 })
            }
            className="px-1 text-slate-400 hover:text-white"
            aria-label="Decrease heading"
          >
            -
          </button>
          <span className="font-mono-num text-amber-300 w-8 text-center">
            {autopilot.targetHeadingDeg.toString().padStart(3, '0')}
          </span>
          <button
            onClick={() =>
              onUpdateAutopilot({ targetHeadingDeg: (autopilot.targetHeadingDeg + 5) % 360 })
            }
            className="px-1 text-slate-400 hover:text-white"
            aria-label="Increase heading"
          >
            +
          </button>
        </div>

        {/* ALT Hold */}
        <div className="flex items-center gap-1 border-l border-slate-800 pl-2">
          <button
            onClick={() =>
              onUpdateAutopilot({ altitudeHold: !autopilot.altitudeHold, vsHold: false })
            }
            className={`px-1.5 py-0.5 rounded font-mono-num text-[11px] font-semibold ${
              autopilot.altitudeHold && !autopilot.vsHold
                ? 'bg-sky-500 text-slate-950'
                : 'bg-slate-800 text-slate-400'
            }`}
          >
            ALT
          </button>
          <button
            onClick={() =>
              onUpdateAutopilot({ targetAltitudeFt: Math.max(500, autopilot.targetAltitudeFt - 1000) })
            }
            className="px-1 text-slate-400 hover:text-white"
            aria-label="Decrease target altitude"
          >
            -
          </button>
          <span className="font-mono-num text-amber-300 w-12 text-center">
            {autopilot.targetAltitudeFt}
          </span>
          <button
            onClick={() =>
              onUpdateAutopilot({
                targetAltitudeFt: Math.min(isConcorde ? 60000 : 41000, autopilot.targetAltitudeFt + 1000),
              })
            }
            className="px-1 text-slate-400 hover:text-white"
            aria-label="Increase target altitude"
          >
            +
          </button>
        </div>

        {/* V/S Vertical Speed Hold */}
        <div className="hidden md:flex items-center gap-1 border-l border-slate-800 pl-2">
          <button
            onClick={() =>
              onUpdateAutopilot({ vsHold: !autopilot.vsHold, altitudeHold: false })
            }
            className={`px-1.5 py-0.5 rounded font-mono-num text-[11px] font-semibold ${
              autopilot.vsHold ? 'bg-sky-500 text-slate-950' : 'bg-slate-800 text-slate-400'
            }`}
          >
            V/S
          </button>
          <button
            onClick={() =>
              onUpdateAutopilot({
                vsHold: true,
                altitudeHold: false,
                targetVsFpm: Math.max(-3500, autopilot.targetVsFpm - 500),
              })
            }
            className="px-1 text-slate-400 hover:text-white"
            aria-label="Decrease vertical speed"
          >
            -
          </button>
          <span className="font-mono-num text-amber-300 w-11 text-center">
            {autopilot.targetVsFpm >= 0 ? `+${autopilot.targetVsFpm}` : autopilot.targetVsFpm}
          </span>
          <button
            onClick={() =>
              onUpdateAutopilot({
                vsHold: true,
                altitudeHold: false,
                targetVsFpm: Math.min(3500, autopilot.targetVsFpm + 500),
              })
            }
            className="px-1 text-slate-400 hover:text-white"
            aria-label="Increase vertical speed"
          >
            +
          </button>
        </div>

        {/* A/T SPD Hold */}
        <div className="flex items-center gap-1 border-l border-slate-800 pl-2">
          <button
            onClick={() => onUpdateAutopilot({ speedHold: !autopilot.speedHold })}
            className={`px-1.5 py-0.5 rounded font-mono-num text-[11px] font-semibold ${
              autopilot.speedHold ? 'bg-sky-500 text-slate-950' : 'bg-slate-800 text-slate-400'
            }`}
          >
            {isAirbus ? 'A/THR' : 'A/T SPD'}
          </button>
          <button
            onClick={() =>
              onUpdateAutopilot({
                targetSpeedKt: Math.max(
                  130,
                  autopilot.targetSpeedKt - (isConcorde && autopilot.targetSpeedKt > 400 ? 50 : 10)
                ),
              })
            }
            className="px-1 text-slate-400 hover:text-white"
            aria-label="Decrease target speed"
          >
            -
          </button>
          <span className="font-mono-num text-amber-300 min-w-[2.25rem] text-center">
            {autopilot.targetSpeedKt}
          </span>
          <button
            onClick={() =>
              onUpdateAutopilot({
                targetSpeedKt: Math.min(
                  isConcorde ? 1350 : 340,
                  autopilot.targetSpeedKt + (isConcorde && autopilot.targetSpeedKt >= 350 ? 50 : 10)
                ),
              })
            }
            className="px-1 text-slate-400 hover:text-white"
            aria-label="Increase target speed"
          >
            +
          </button>
        </div>

        {/* QNH / STD Barometer Switch */}
        <button
          data-tour="hud-baro"
          onClick={onToggleBaroStd}
          className={`hidden lg:inline-block border-l border-slate-800 pl-2 px-2 py-0.5 rounded font-mono-num text-[10px] font-bold ${
            baroStd ? 'bg-amber-500/20 text-amber-300' : 'text-sky-300 hover:text-white'
          }`}
          title="Toggle Standard Barometer (1013 hPa) vs Local QNH"
        >
          {baroStd ? 'STD 1013' : `QNH ${Math.round(qnhHpa)}`}
        </button>

        {destAirport && (
          <button
            onClick={() =>
              onUpdateAutopilot({
                engaged: true,
                lnav: !autopilot.lnav,
                headingHold: false,
              })
            }
            className={`ml-0.5 px-2 py-0.5 rounded font-mono-num text-[11px] font-semibold ${
              autopilot.lnav ? 'bg-fuchsia-500 text-slate-950' : 'bg-slate-800 text-fuchsia-300'
            }`}
            title="Auto-Steer (LNAV) directly to GPS Destination"
          >
            {isAirbus ? 'GPS NAV' : 'LNAV'}
          </button>
        )}
      </div>

      {/* PFD + Interactive GPS GS/ND Stack */}
      <div className="flex items-stretch gap-2">
        <div
          data-tour="hud-pfd"
          className="rounded-lg border border-slate-700/80 bg-slate-950/94 p-1.5"
        >
          <svg width="188" height="154" viewBox="0 0 188 154" className="block">
            <defs>
              <clipPath id="adi-clip">
                <rect x="44" y="14" width="100" height="94" rx="4" />
              </clipPath>
            </defs>

            <text x="58" y="10" fill="#4ade80" fontSize="6.5" fontWeight="700" fontFamily="monospace">
              {autopilot.speedHold ? 'MCP SPD' : 'MAN THR'}
            </text>
            <text x="94" y="10" textAnchor="middle" fill="#38bdf8" fontSize="6.5" fontWeight="700" fontFamily="monospace">
              {autopilot.lnav ? 'GPS NAV' : autopilot.headingHold ? 'HDG SEL' : isAirbus ? 'NORM LAW' : 'FD'}
            </text>
            <text x="134" y="10" textAnchor="end" fill="#fbbf24" fontSize="6.5" fontWeight="700" fontFamily="monospace">
              {autopilot.vsHold ? 'V/S HOLD' : autopilot.altitudeHold ? 'ALT HOLD' : 'PITCH'}
            </text>

            <g clipPath="url(#adi-clip)">
              <g transform={`translate(94, 61) rotate(${-rollDeg}) translate(0, ${pitchDeg * 2.4})`}>
                <rect x="-130" y="-160" width="260" height="160" fill={isAirbus ? '#0284c7' : '#0369a1'} />
                <rect x="-130" y="0" width="260" height="160" fill={isAirbus ? '#78350f' : '#7c2d12'} />
                <line x1="-130" y1="0" x2="130" y2="0" stroke="#ffffff" strokeWidth="1.5" />
                {[-20, -15, -10, -5, 5, 10, 15, 20].map((deg) => (
                  <g key={deg} transform={`translate(0, ${-deg * 2.4})`}>
                    <line
                      x1={deg % 10 === 0 ? -18 : -10}
                      y1="0"
                      x2={deg % 10 === 0 ? 18 : 10}
                      y2="0"
                      stroke="rgba(255,255,255,0.85)"
                      strokeWidth="1"
                    />
                    {deg % 10 === 0 && (
                      <text x="21" y="3" fill="#ffffff" fontSize="6.5" fontFamily="monospace">
                        {Math.abs(deg)}
                      </text>
                    )}
                  </g>
                ))}
              </g>

              {autopilot.flightDirector && (
                <g>
                  <line
                    x1="56"
                    y1={61 - state.fdPitchDeg * 2.1}
                    x2="132"
                    y2={61 - state.fdPitchDeg * 2.1}
                    stroke={isAirbus ? '#22c55e' : '#e879f9'}
                    strokeWidth="2"
                  />
                  <line
                    x1={94 + state.fdRollDeg * 0.8}
                    y1="25"
                    x2={94 + state.fdRollDeg * 0.8}
                    y2="97"
                    stroke={isAirbus ? '#22c55e' : '#e879f9'}
                    strokeWidth="2"
                  />
                </g>
              )}
            </g>

            <rect x="44" y="14" width="100" height="94" rx="4" fill="none" stroke="#334155" strokeWidth="1.5" />
            <path d="M72 61 H86 V66 M116 61 H102 V66" stroke="#f59e0b" strokeWidth="2.2" fill="none" />
            <circle cx="94" cy="61" r="2" fill="#f59e0b" />

            <g data-tour="hud-airspeed">
              <rect x="4" y="14" width="36" height="94" rx="2" fill="#0f172a" stroke="#334155" />
              <rect x="4" y="51" width="36" height="20" fill="#020617" stroke="#22c55e" strokeWidth="1" />
              <text
                x="22"
                y="65"
                textAnchor="middle"
                fill={state.mach >= 1.0 ? '#22d3ee' : '#4ade80'}
                fontSize={state.iasKt >= 10000 ? '7.5' : state.iasKt >= 1000 ? '9' : '11'}
                fontWeight="700"
                fontFamily="monospace"
              >
                {Math.round(state.iasKt)}
              </text>
              <text x="22" y="25" textAnchor="middle" fill="#94a3b8" fontSize="6.5" fontFamily="monospace">
                IAS KT
              </text>
              <text x="22" y="92" textAnchor="middle" fill="#fbbf24" fontSize="6.5" fontFamily="monospace">
                VR {state.vRotateKt}
              </text>
              <text
                x="22"
                y="103"
                textAnchor="middle"
                fill={state.mach >= 1.0 ? '#22d3ee' : '#38bdf8'}
                fontSize={state.mach >= 100 ? '6.2' : '7'}
                fontFamily="monospace"
              >
                {state.mach >= 1.0
                  ? `M${state.mach.toFixed(1)}`
                  : `M.${Math.round(state.mach * 100).toString().padStart(2, '0')}`}
              </text>
            </g>

            <g data-tour="hud-altimeter">
              <rect x="148" y="14" width="36" height="94" rx="2" fill="#0f172a" stroke="#334155" />
              <rect x="148" y="51" width="36" height="20" fill="#020617" stroke="#38bdf8" strokeWidth="1" />
              <text x="166" y="64" textAnchor="middle" fill="#f8fafc" fontSize="9.5" fontWeight="700" fontFamily="monospace">
                {altFt}
              </text>
              <text x="166" y="25" textAnchor="middle" fill="#94a3b8" fontSize="6.5" fontFamily="monospace">
                ALT FT
              </text>
              <text x="166" y="103" textAnchor="middle" fill="#fbbf24" fontSize="7" fontFamily="monospace">
                {vsFpm >= 0 ? `+${vsFpm}` : vsFpm}
              </text>
            </g>

            <g data-tour="hud-heading-ra">
              <rect x="44" y="114" width="100" height="34" rx="2" fill="#0f172a" stroke="#334155" />
              <text x="94" y="130" textAnchor="middle" fill="#f8fafc" fontSize="12" fontWeight="700" fontFamily="monospace">
                {hdgDeg.toString().padStart(3, '0')}°
              </text>
              <text x="94" y="142" textAnchor="middle" fill="#94a3b8" fontSize="7.5" fontFamily="monospace">
                RA {aglFt}FT · AOA {state.aoaDeg.toFixed(1)}°
              </text>
            </g>
          </svg>
        </div>

        {/* GPS-Powered Navigation Display (GS / ND Gauge with Interactive Destination Marker!) */}
        <div
          data-tour="hud-gs-gps"
          className="hidden sm:flex flex-col justify-between rounded-lg border border-slate-700/80 bg-slate-950/94 p-2 w-56"
        >
          <div className="flex items-center justify-between gap-1 text-[10px] font-mono-num">
            <span className="text-slate-300 font-semibold">
              GS {Math.round(state.groundSpeedKt)}KT
            </span>
            <button
              onClick={() => setGpsPickerOpen((v) => !v)}
              className="flex items-center gap-1 rounded bg-fuchsia-500/20 border border-fuchsia-500/50 px-1.5 py-0.5 text-[10px] font-bold text-fuchsia-300 hover:bg-fuchsia-500 hover:text-slate-950 transition-colors"
              title="Set GPS Destination Airport"
            >
              <Navigation className="w-2.5 h-2.5" />
              <span>
                {destAirport
                  ? `${destAirport.icao} ${destDistNm?.toFixed(0)}NM`
                  : 'SET GPS'}
              </span>
            </button>
          </div>

          <svg width="168" height="76" viewBox="0 0 168 76" className="mx-auto my-0.5">
            {/* Compass Range Arcs */}
            <path d="M 22 66 A 62 62 0 0 1 146 66" fill="none" stroke="#334155" strokeWidth="1.5" />
            <path d="M 54 66 A 30 30 0 0 1 114 66" fill="none" stroke="#1e293b" strokeWidth="1" />
            {/* Aircraft Nose Heading Line */}
            <line x1="84" y1="66" x2="84" y2="6" stroke="#38bdf8" strokeWidth="1" strokeDasharray="3 3" />

            {/* GPS Destination Track Line + Bright Diamond Marker + ICAO Label + Off-Arc Turn Chevron */}
            {destAirport && (
              <g>
                <line
                  x1="84"
                  y1="66"
                  x2={markerX}
                  y2={markerY}
                  stroke="#e879f9"
                  strokeWidth="2"
                  strokeDasharray={isDestInFrontArc ? 'none' : '4 3'}
                />
                {/* Magenta Diamond Airport Pin */}
                <polygon
                  points={`${markerX},${markerY - 6} ${markerX + 6},${markerY} ${markerX},${markerY + 6} ${markerX - 6},${markerY}`}
                  fill="#e879f9"
                  stroke="#ffffff"
                  strokeWidth="1.2"
                />
                {/* Crisp ICAO Label beside marker */}
                <rect
                  x={Math.min(130, Math.max(4, markerX - 17))}
                  y={Math.max(2, markerY - 19)}
                  width="34"
                  height="11"
                  rx="2"
                  fill="rgba(2, 6, 23, 0.9)"
                  stroke="#e879f9"
                  strokeWidth="0.7"
                />
                <text
                  x={Math.min(147, Math.max(21, markerX))}
                  y={Math.max(10, markerY - 11)}
                  textAnchor="middle"
                  fill="#f5d0fe"
                  fontSize="7.5"
                  fontWeight="700"
                  fontFamily="monospace"
                >
                  {destAirport.icao}
                </text>

                {/* Off-arc directional turn arrow if destination is behind aircraft */}
                {!isDestInFrontArc && (
                  <text
                    x={relDestDeg < 0 ? 10 : 158}
                    y="62"
                    textAnchor="middle"
                    fill="#f0abfc"
                    fontSize="11"
                    fontWeight="700"
                  >
                    {relDestDeg < 0 ? '◀' : '▶'}
                  </text>
                )}
              </g>
            )}

            {/* Own Aircraft Delta Symbol */}
            <polygon points="84,56 78,68 90,68" fill="#f8fafc" />
          </svg>

          {destAirport && destBearing !== null && (
            <div className="flex items-center justify-between text-[9px] font-mono-num text-fuchsia-300 bg-fuchsia-950/35 rounded px-1.5 py-0.5 mb-1">
              <span>BRG {Math.round(destBearing).toString().padStart(3, '0')}°</span>
              <span>{destDistNm?.toFixed(1)} NM</span>
              <span>ETE {eteMin}M</span>
            </div>
          )}

          <div
            data-tour="hud-engines"
            className="grid grid-cols-3 gap-1 border-t border-slate-800 pt-1 text-center font-mono-num"
          >
            <div>
              <div className="text-[9px] text-slate-400">
                {isConcorde ? '4×OLY' : isA380 ? '4×N1' : isAirbus ? 'EPR/N1' : 'N1'}
              </div>
              <div className="text-xs font-semibold text-emerald-400">
                {avgN1.toFixed(0)}%
              </div>
            </div>
            <div>
              <div className="text-[9px] text-slate-400">EGT</div>
              <div className="text-xs font-semibold text-amber-300">
                {Math.round(state.egtC)}°
              </div>
            </div>
            <div>
              <div className="text-[9px] text-slate-400">FUEL</div>
              <div className={`text-xs font-semibold ${fuelPct < 15 ? 'text-red-400' : 'text-sky-300'}`}>
                {fuelPct}%
              </div>
            </div>
          </div>

          <div className="mt-1 flex items-center justify-between text-[10px] font-mono-num text-slate-400">
            <span className={state.gearDeploy > 0.9 ? 'text-emerald-400' : 'text-amber-400'}>
              GEAR {state.gearDeploy > 0.9 ? 'DN' : state.gearDeploy < 0.1 ? 'UP' : 'TR'}
            </span>
            <span>FLP {Math.round(state.flapsDeg)}°</span>
            <span
              className={
                overhead.simEngine1Fire
                  ? 'text-red-400 font-bold'
                  : inputs.parkingBrake
                  ? 'text-red-400'
                  : 'text-slate-400'
              }
            >
              {overhead.simEngine1Fire
                ? 'ENG FIRE'
                : inputs.parkingBrake
                ? 'PKB'
                : inputs.reverseThrust
                ? 'REV'
                : 'NORM'}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
