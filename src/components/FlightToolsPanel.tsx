import React, { useEffect, useState } from 'react';
import {
  BookOpen,
  CheckSquare,
  CloudSun,
  Megaphone,
  Scale,
  Square,
  Volume2,
  X,
} from 'lucide-react';
import {
  AircraftId,
  AirportData,
  ControlInputs,
  FlightLogEntry,
  FlightReplayFrame,
  FlightState,
  OverheadSystemsState,
  WeatherState,
  WeightBalanceConfig,
} from '../types/flight';
import { AIRCRAFT_FLEET } from '../data/worldData';
import { getExtraAircraftMeta } from '../data/extraAircraft';
import { getAircraftPhysicsSpec } from '../sim/physics';
import { METERS_TO_FEET } from '../data/airports';

export type FlightToolTab = 'checklists' | 'weight' | 'metar' | 'logbook' | 'cabinpa';

interface FlightToolsPanelProps {
  open: boolean;
  initialTab?: FlightToolTab;
  aircraftId: AircraftId;
  state: FlightState;
  inputs: ControlInputs;
  overhead: OverheadSystemsState;
  weather: WeatherState;
  airport: AirportData;
  weightBalance: WeightBalanceConfig;
  logbook: FlightLogEntry[];
  replayFrames: FlightReplayFrame[];
  voiceCalloutsEnabled: boolean;
  onUpdateWeightBalance: (cfg: WeightBalanceConfig) => void;
  onRefuelPercent: (pct: number) => void;
  onToggleVoiceCallouts: () => void;
  onPlayCabinPa: (title: string, message: string) => void;
  onClose: () => void;
}

const PA_SCRIPTS = [
  {
    id: 'boarding',
    label: 'Welcome Boarding',
    text: 'Ladies and gentlemen, welcome aboard yMaxAir. Please stow carry-on bags and fasten your seatbelts for departure.',
  },
  {
    id: 'takeoff',
    label: 'Cabin Crew Prepare for Takeoff',
    text: 'Flight attendants, prepare the cabin for departure. Doors armed and crosscheck complete.',
  },
  {
    id: 'cruise',
    label: 'Cruising Altitude Reached',
    text: 'From the flight deck, we have reached our cruising altitude. Enjoy smooth skies with yMaxAir.',
  },
  {
    id: 'descent',
    label: 'Initial Descent',
    text: 'Cabin crew, we have begun our initial descent. Please return seats upright and tray tables stowed.',
  },
  {
    id: 'landed',
    label: 'Welcome on Arrival',
    text: 'Welcome to your destination. Thank you for flying yMaxAir — please remain seated until parked at the gate.',
  },
];

export const FlightToolsPanel: React.FC<FlightToolsPanelProps> = ({
  open,
  initialTab = 'checklists',
  aircraftId,
  state,
  inputs,
  overhead,
  weather,
  airport,
  weightBalance,
  logbook,
  replayFrames,
  voiceCalloutsEnabled,
  onUpdateWeightBalance,
  onRefuelPercent,
  onToggleVoiceCallouts,
  onPlayCabinPa,
  onClose,
}) => {
  const [tab, setTab] = useState<FlightToolTab>(initialTab);
  const [manualChecks, setManualChecks] = useState<Record<string, boolean>>({});

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  if (!open) return null;

  const spec = getAircraftPhysicsSpec(aircraftId);
  const extraMeta = getExtraAircraftMeta(aircraftId);
  const fleetSpec = AIRCRAFT_FLEET[aircraftId];
  const coreMaxCargo: Partial<Record<AircraftId, number>> = {
    c172: 120,
    atr72: 2200,
    es30: 950,
    kingair350: 750,
    learjet45: 650,
    a320: 6500,
    b737_700: 5600,
    b738: 6500,
    b737_max8: 6800,
    b787_9: 18500,
    a380: 28000,
    concorde: 5500,
    cyberfly: 350,
  };
  const maxPax = fleetSpec?.maxPassengers ?? 180;
  const maxCargo = extraMeta?.maxCargoKg ?? coreMaxCargo[aircraftId] ?? 6500;
  const fuelPct = Math.round((state.fuelKg / Math.max(1, state.maxFuelKg)) * 100);

  // Compute Runway Headwind / Crosswind components
  const rwy = airport.runways[0];
  const angleDiffRad = ((weather.windDirectionDeg - rwy.headingDeg) * Math.PI) / 180;
  const headwindKt = Math.round(weather.windSpeedKt * Math.cos(angleDiffRad));
  const crosswindKt = Math.round(weather.windSpeedKt * Math.sin(angleDiffRad));

  const metarCloud =
    weather.cloudCoverage < 0.15
      ? 'SKC'
      : weather.cloudCoverage < 0.45
      ? 'SCT045'
      : weather.cloudCoverage < 0.78
      ? 'BKN028'
      : 'OVC015';
  const metarPrecip =
    weather.preset === 'thunderstorm'
      ? 'TSRA '
      : weather.preset === 'rain'
      ? '-RA '
      : weather.preset === 'snow'
      ? '-SN '
      : weather.preset === 'fog'
      ? 'FG '
      : '';
  const metarString = `${airport.icao} ${new Date()
    .toISOString()
    .slice(8, 10)}${new Date().toISOString().slice(11, 13)}50Z ${weather.windDirectionDeg
    .toString()
    .padStart(3, '0')}${weather.windSpeedKt.toString().padStart(2, '0')}KT ${Math.min(
    10,
    Math.round(weather.visibilityKm * 0.62)
  )}SM ${metarPrecip}${metarCloud} ${Math.round(weather.temperatureC)
    .toString()
    .padStart(2, '0')}/${Math.round(weather.temperatureC - 4)
    .toString()
    .padStart(2, '0')} Q${Math.round(weather.qnhHpa)}`;

  // Live auto-evaluated checklists
  const checklistItems = [
    { id: 'batt', section: 'Pre-Flight', label: 'Battery & Generators ON', auto: overhead.batteryMaster && overhead.gen1 },
    { id: 'fuel', section: 'Pre-Flight', label: 'Fuel Pumps Active (>15% Fuel)', auto: overhead.fuelPumpLeft && fuelPct > 15 },
    { id: 'belts', section: 'Pre-Flight', label: 'Seatbelt Sign ON', auto: overhead.seatbeltSigns },
    { id: 'flaps', section: 'Takeoff', label: 'Takeoff Flaps Set (5° or 15°)', auto: state.flapsDeg >= 4 && state.flapsDeg <= 16 },
    { id: 'pkb', section: 'Takeoff', label: 'Parking Brake Released', auto: !inputs.parkingBrake },
    { id: 'eng', section: 'Takeoff', label: 'Engines Running & Stabilized', auto: overhead.engine1Running && overhead.engine2Running },
    { id: 'gear', section: 'Landing', label: 'Landing Gear Down (3 Green)', auto: state.gearDeploy > 0.95 },
    { id: 'lflaps', section: 'Landing', label: 'Landing Flaps Extended (15°–40°)', auto: state.flapsDeg >= 15 },
  ];

  // Live Altitude & Speed SVG profile chart from replayFrames
  const recentFrames = replayFrames.slice(-90);
  const maxAlt = Math.max(2000, ...recentFrames.map((f) => f.altitudeMeters * METERS_TO_FEET));
  const altPoints = recentFrames
    .map((f, idx) => {
      const x = recentFrames.length > 1 ? (idx / (recentFrames.length - 1)) * 340 : 0;
      const y = 78 - ((f.altitudeMeters * METERS_TO_FEET) / maxAlt) * 68;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <div
      data-tour="tools-panel"
      className="pointer-events-auto fixed left-1/2 top-16 -translate-x-1/2 z-30 w-[520px] max-w-[calc(100vw-1.5rem)] rounded-2xl border border-slate-700 bg-slate-950/96 shadow-2xl overflow-hidden"
    >
      <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
        <span className="font-display text-sm font-bold tracking-wider text-white uppercase">
          Flight Deck Utility Suite
        </span>
        <button
          onClick={onClose}
          className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Sub-Tabs */}
      <div
        data-tour="tools-tabs"
        className="flex border-b border-slate-800 bg-slate-900/80 px-2 pt-2 gap-1 overflow-x-auto"
      >
        {(
          [
            ['checklists', 'Checklists', CheckSquare],
            ['weight', 'Weight & CG', Scale],
            ['metar', 'METAR & Wind', CloudSun],
            ['logbook', 'Logbook', BookOpen],
            ['cabinpa', 'Cabin PA', Megaphone],
          ] as Array<[FlightToolTab, string, React.ElementType]>
        ).map(([id, label, Icon]) => (
          <button
            key={id}
            onClick={() => setTab(id)}
            className={`flex items-center gap-1.5 rounded-t-lg px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
              tab === id
                ? 'bg-slate-950 text-sky-400 border-t border-x border-slate-700'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <Icon className="w-3.5 h-3.5" />
            <span>{label}</span>
          </button>
        ))}
      </div>

      <div className="p-4 max-h-[65vh] overflow-y-auto">
        {tab === 'checklists' && (
          <div className="space-y-2">
            <div className="text-[11px] text-slate-400 mb-2">
              Live sensors auto-verify switches and flight configuration. Click any item to mark manually.
            </div>
            {checklistItems.map((item) => {
              const checked = item.auto || Boolean(manualChecks[item.id]);
              return (
                <button
                  key={item.id}
                  onClick={() =>
                    setManualChecks((prev) => ({ ...prev, [item.id]: !prev[item.id] }))
                  }
                  className={`w-full flex items-center justify-between rounded-lg border px-3 py-2 text-left text-xs transition-colors ${
                    checked
                      ? 'border-emerald-500/40 bg-emerald-950/25 text-emerald-200'
                      : 'border-slate-800 bg-slate-900/70 text-slate-300'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    {checked ? (
                      <CheckSquare className="w-4 h-4 text-emerald-400 shrink-0" />
                    ) : (
                      <Square className="w-4 h-4 text-slate-500 shrink-0" />
                    )}
                    <span>{item.label}</span>
                  </div>
                  <span className="font-mono-num text-[10px] text-slate-400">
                    {item.section}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {tab === 'weight' && (
          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-2 font-mono-num text-xs">
              <div className="rounded-lg bg-slate-900 p-2.5 border border-slate-800">
                <div className="text-[10px] text-slate-400">GROSS WEIGHT</div>
                <div className="text-sm font-bold text-white mt-0.5">
                  {Math.round(state.totalMassKg).toLocaleString()} kg
                </div>
              </div>
              <div className="rounded-lg bg-slate-900 p-2.5 border border-slate-800">
                <div className="text-[10px] text-slate-400">CG (% MAC)</div>
                <div className="text-sm font-bold text-sky-300 mt-0.5">
                  {state.cgPercentMac.toFixed(1)}%
                </div>
              </div>
              <div className="rounded-lg bg-slate-900 p-2.5 border border-slate-800">
                <div className="text-[10px] text-slate-400">V1 / VR / V2</div>
                <div className="text-sm font-bold text-emerald-400 mt-0.5">
                  {state.v1Kt}/{state.vRotateKt}/{state.v2Kt}
                </div>
              </div>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <div className="flex justify-between mb-1">
                  <span className="text-slate-300">Passengers (84 kg avg)</span>
                  <span className="font-mono-num text-sky-300 font-semibold">
                    {weightBalance.passengers} / {maxPax}
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={maxPax}
                  value={Math.min(maxPax, weightBalance.passengers)}
                  onChange={(e) =>
                    onUpdateWeightBalance({
                      ...weightBalance,
                      passengers: Number(e.target.value),
                    })
                  }
                  className="sim-slider w-full"
                />
              </div>

              <div>
                <div className="flex justify-between mb-1">
                  <span className="text-slate-300">Belly Cargo Payload</span>
                  <span className="font-mono-num text-sky-300 font-semibold">
                    {weightBalance.cargoKg.toLocaleString()} kg
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={maxCargo}
                  step={250}
                  value={Math.min(maxCargo, weightBalance.cargoKg)}
                  onChange={(e) =>
                    onUpdateWeightBalance({
                      ...weightBalance,
                      cargoKg: Number(e.target.value),
                    })
                  }
                  className="sim-slider w-full"
                />
              </div>

              <div>
                <div className="flex justify-between mb-1">
                  <span className="text-slate-300">
                    Fuel On Board (Max {spec.maxFuelKg.toLocaleString()} kg)
                  </span>
                  <span className="font-mono-num text-amber-300 font-semibold">
                    {fuelPct}% ({Math.round(state.fuelKg).toLocaleString()} kg)
                  </span>
                </div>
                <div className="flex gap-1.5 mt-1">
                  {[25, 50, 75, 100].map((pct) => (
                    <button
                      key={pct}
                      onClick={() => onRefuelPercent(pct)}
                      className="flex-1 rounded-lg border border-slate-700 bg-slate-900 py-1.5 font-mono-num text-xs font-semibold text-slate-200 hover:border-amber-400 hover:text-amber-300"
                    >
                      {pct}%
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {tab === 'metar' && (
          <div className="space-y-3">
            <div className="rounded-xl border border-sky-500/40 bg-slate-900 p-3 font-mono-num text-xs text-sky-300 leading-relaxed">
              <div className="text-[10px] text-slate-400 mb-1">LIVE ICAO METAR</div>
              {metarString}
            </div>

            <div className="grid grid-cols-3 gap-2 font-mono-num text-xs">
              <div className="rounded-lg bg-slate-900 p-2.5 border border-slate-800">
                <div className="text-[10px] text-slate-400">RWY {rwy.ident}</div>
                <div className="text-sm font-bold text-white mt-0.5">
                  {rwy.headingDeg.toString().padStart(3, '0')}°
                </div>
              </div>
              <div className="rounded-lg bg-slate-900 p-2.5 border border-slate-800">
                <div className="text-[10px] text-slate-400">
                  {headwindKt >= 0 ? 'HEADWIND' : 'TAILWIND'}
                </div>
                <div
                  className={`text-sm font-bold mt-0.5 ${
                    headwindKt >= 0 ? 'text-emerald-400' : 'text-amber-400'
                  }`}
                >
                  {Math.abs(headwindKt)} KT
                </div>
              </div>
              <div className="rounded-lg bg-slate-900 p-2.5 border border-slate-800">
                <div className="text-[10px] text-slate-400">CROSSWIND</div>
                <div
                  className={`text-sm font-bold mt-0.5 ${
                    Math.abs(crosswindKt) > 15 ? 'text-red-400' : 'text-sky-300'
                  }`}
                >
                  {Math.abs(crosswindKt)} KT {crosswindKt >= 0 ? 'R' : 'L'}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="rounded-lg bg-slate-900/70 p-2.5 border border-slate-800">
                <span className="text-slate-400">Altimeter QNH: </span>
                <span className="font-mono-num font-semibold text-white">
                  {Math.round(weather.qnhHpa)} hPa
                </span>
              </div>
              <div className="rounded-lg bg-slate-900/70 p-2.5 border border-slate-800">
                <span className="text-slate-400">Outside Air Temp: </span>
                <span className="font-mono-num font-semibold text-white">
                  {Math.round(weather.temperatureC)}°C
                </span>
              </div>
            </div>
          </div>
        )}

        {tab === 'logbook' && (
          <div className="space-y-3">
            {/* Live Altitude Profile Sparkline */}
            <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-3">
              <div className="flex items-center justify-between text-[10px] font-mono-num text-slate-400 mb-1.5">
                <span>LIVE FLIGHT ALTITUDE PROFILE</span>
                <span className="text-sky-300">
                  MAX {Math.round(maxAlt).toLocaleString()} FT
                </span>
              </div>
              <svg width="100%" height="84" viewBox="0 0 340 84" className="block">
                <line x1="0" y1="78" x2="340" y2="78" stroke="#334155" strokeWidth="1" />
                {recentFrames.length > 1 ? (
                  <polyline
                    fill="none"
                    stroke="#38bdf8"
                    strokeWidth="2.2"
                    points={altPoints}
                  />
                ) : (
                  <text x="170" y="46" textAnchor="middle" fill="#64748b" fontSize="11">
                    Take off to record live altitude profile
                  </text>
                )}
              </svg>
            </div>

            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Completed Landings ({logbook.length})
            </div>
            {logbook.length === 0 ? (
              <div className="rounded-lg border border-slate-800 bg-slate-900/50 p-4 text-center text-xs text-slate-400">
                Complete a landing at any airport to log your flight here.
              </div>
            ) : (
              <div className="space-y-1.5">
                {logbook.slice(0, 10).map((entry) => (
                  <div
                    key={entry.id}
                    className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-900/80 px-3 py-2 text-xs"
                  >
                    <div>
                      <div className="font-mono-num font-bold text-white">
                        {entry.departureIcao} → {entry.arrivalIcao}
                        <span className="ml-2 text-sky-400 font-normal">
                          {entry.aircraftId.toUpperCase()}
                        </span>
                      </div>
                      <div className="text-[10px] text-slate-400">
                        -{entry.touchdownFpm} fpm · {entry.landingRating}
                      </div>
                    </div>
                    <div className="font-mono-num text-sm font-bold text-emerald-400">
                      {entry.landingScore}/100
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {tab === 'cabinpa' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-900/80 p-3">
              <div>
                <div className="text-xs font-semibold text-white flex items-center gap-1.5">
                  <Volume2 className="w-4 h-4 text-sky-400" />
                  V-Speed & GPWS Voice Callouts
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5">
                  Speaks 80 knots, V1, Rotate, Positive Rate & 500→10 ft callouts
                </div>
              </div>
              <button
                onClick={onToggleVoiceCallouts}
                className={`rounded-lg px-3 py-1.5 font-mono-num text-xs font-bold ${
                  voiceCalloutsEnabled
                    ? 'bg-emerald-500 text-slate-950'
                    : 'bg-slate-800 text-slate-400'
                }`}
              >
                {voiceCalloutsEnabled ? 'ON' : 'OFF'}
              </button>
            </div>

            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Cabin Public Address (PA) Announcements
            </div>
            <div className="space-y-1.5">
              {PA_SCRIPTS.map((pa) => (
                <button
                  key={pa.id}
                  onClick={() => onPlayCabinPa(pa.label, pa.text)}
                  className="w-full rounded-lg border border-slate-800 bg-slate-900/80 p-2.5 text-left hover:border-sky-400 transition-colors"
                >
                  <div className="text-xs font-semibold text-sky-300">{pa.label}</div>
                  <div className="text-[11px] text-slate-400 mt-0.5 line-clamp-2">{pa.text}</div>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
