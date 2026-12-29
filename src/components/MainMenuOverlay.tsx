import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  Building2,
  CloudSun,
  Compass,
  Eye,
  EyeOff,
  Globe,
  Keyboard,
  Layout,
  Lock,
  MapPin,
  Maximize,
  Palette,
  Plane,
  Play,
  Plus,
  RotateCcw,
  Search,
  Settings,
  ShieldAlert,
  Sliders,
  Trophy,
  Unlock,
  Upload,
  Users,
  X,
} from 'lucide-react';
import {
  AIAircraftState,
  AircraftId,
  AirportData,
  FlightPlan,
  FlightState,
  HudLayoutConfig,
  KeyBindings,
  LiveryId,
  MissionDefinition,
  MultiplayerRoom,
  PilotProfileData,
  RemotePilotState,
  SimSettings,
  SpawnType,
  TerrainProvider,
  TopBarActionId,
  WeatherPreset,
  WeatherState,
  WorldLandmark,
} from '../types/flight';
import { WORLD_AIRPORTS, haversineNm } from '../data/airports';
import { LIVERIES, LIVERY_LIST, WEATHER_PRESETS } from '../data/liveries';
import {
  AIRCRAFT_FLEET,
  FUTURE_FLEET_ROADMAP,
  SIM_MISSIONS,
  WORLD_LANDMARKS,
} from '../data/worldData';
import { DEFAULT_KEY_BINDINGS, formatKeyCodeLabel } from '../sim/AircraftController';
import { generateRouteWaypoints } from '../sim/GPSSystem';
import { RouteMapCanvas } from './RouteMapCanvas';
import { MenuTabId } from './GlassHUD';
import { DlcRewardsState, isAircraftUnlocked } from '../data/dlcRewards';

interface MainMenuOverlayProps {
  open: boolean;
  isFirstLaunch: boolean;
  activeTab: MenuTabId;
  onTabChange: (tab: MenuTabId) => void;
  onResume: () => void;
  onRestartFlight: () => void;
  onStartFlight: (
    airport: AirportData,
    runwayIdent: string,
    spawnType: SpawnType,
    plan: FlightPlan | null,
    fuelPercent: number
  ) => void;
  onSpawnAtCoordinates: (
    lat: number,
    lon: number,
    altitudeFt: number,
    headingDeg: number,
    airspeedKt: number
  ) => void;
  onLaunchMission: (mission: MissionDefinition) => void;
  aircraftId: AircraftId;
  onAircraftChange: (id: AircraftId) => void;
  flightState: FlightState;
  activeFlightPlan: FlightPlan | null;
  liveryId: LiveryId;
  onLiveryChange: (id: LiveryId) => void;
  weather: WeatherState;
  onWeatherChange: (w: WeatherState) => void;
  settings: SimSettings;
  onSettingsChange: (patch: Partial<SimSettings>) => void;
  pilotProfile: PilotProfileData;
  onUpdatePilotProfile: (patch: Partial<PilotProfileData>) => void;
  multiplayerRooms: MultiplayerRoom[];
  activeServerId: string;
  remotePilots: RemotePilotState[];
  aiTraffic: AIAircraftState[];
  onJoinServer: (serverId: string) => void;
  onCreateServer: (name: string, region: string, isPrivate: boolean) => void;
  onLoadGlb: (file: File) => Promise<void>;
  onRestoreProceduralModel: () => void;
  dlcState: DlcRewardsState;
  onOpenRewards?: () => void;
}

const AIRCRAFT_LIST = Object.values(AIRCRAFT_FLEET);

const DEFAULT_TOP_BAR_ORDER: TopBarActionId[] = [
  'avionics',
  'systems',
  'atc',
  'satmap',
  'time',
  'weather',
  'approach',
  'cities',
  'smoke',
  'level',
  'simrate',
  'chat',
  'replay',
];

const TOP_BAR_ACTION_LABELS: Record<TopBarActionId, string> = {
  avionics: 'Avionics',
  systems: 'Systems',
  atc: 'ATC Radio',
  satmap: 'Sat Map',
  time: 'Time of Day',
  weather: 'Weather',
  approach: 'Final App',
  cities: 'Cities',
  smoke: 'Smoke',
  level: 'Level Wings',
  simrate: 'Sim Rate',
  chat: 'Chat',
  replay: 'Replay',
};

const DEFAULT_HUD_LAYOUT_RESET: HudLayoutConfig = {
  avionicsPosition: 'left',
  hudScale: 'standard',
  topBarOrder: [...DEFAULT_TOP_BAR_ORDER],
  hiddenTopBarActions: [],
  showTelemetryIas: true,
  showTelemetryGs: true,
  showTelemetryAlt: true,
  showTelemetryHdg: true,
  showTelemetryVs: true,
  showTelemetryThr: true,
  showTelemetryFuel: true,
  showTelemetryFps: true,
};

export const MainMenuOverlay: React.FC<MainMenuOverlayProps> = ({
  open,
  isFirstLaunch,
  activeTab,
  onTabChange,
  onResume,
  onRestartFlight,
  onStartFlight,
  onSpawnAtCoordinates,
  onLaunchMission,
  aircraftId,
  onAircraftChange,
  flightState,
  activeFlightPlan,
  liveryId,
  onLiveryChange,
  weather,
  onWeatherChange,
  settings,
  onSettingsChange,
  pilotProfile,
  onUpdatePilotProfile,
  multiplayerRooms,
  activeServerId,
  remotePilots,
  aiTraffic,
  onJoinServer,
  onCreateServer,
  onLoadGlb,
  onRestoreProceduralModel,
  dlcState,
  onOpenRewards,
}) => {
  const [depIcao, setDepIcao] = useState('KSEA');
  const [depRunway, setDepRunway] = useState('16L');
  const [dstIcao, setDstIcao] = useState('KSFO');
  const [dstRunway, setDstRunway] = useState('28R');
  const [spawnType, setSpawnType] = useState<SpawnType>('runway');
  const [fuelPercent, setFuelPercent] = useState(65);
  const [airportQuery, setAirportQuery] = useState('');
  const [regionFilter, setRegionFilter] = useState<string>('All');
  const [categoryFilter, setCategoryFilter] = useState<string>('All');
  const [glbStatus, setGlbStatus] = useState<string | null>(null);
  const glbInputRef = useRef<HTMLInputElement | null>(null);

  // Fly Anywhere custom coordinates state
  const [customLat, setCustomLat] = useState<number>(36.0544);
  const [customLon, setCustomLon] = useState<number>(-112.1401);
  const [customAltFt, setCustomAltFt] = useState<number>(9800);
  const [customHdg, setCustomHdg] = useState<number>(85);
  const [customSpeedKt, setCustomSpeedKt] = useState<number>(230);

  // Custom multiplayer server form
  const [newServerName, setNewServerName] = useState('');
  const [newServerRegion, setNewServerRegion] = useState('North America');
  const [newServerPrivate] = useState(false);

  // Airline route creation
  const [routeOrigin, setRouteOrigin] = useState('KSEA');
  const [routeDest, setRouteDest] = useState('KSFO');

  // Key binding capture state
  const [listeningBindingKey, setListeningBindingKey] = useState<keyof KeyBindings | null>(null);
  const [settingsSection, setSettingsSection] = useState<
    'all' | 'airlines' | 'world' | 'realism' | 'hud' | 'keybinds'
  >('all');

  useEffect(() => {
    if (!listeningBindingKey) return;
    const onKeyDown = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.code === 'Escape') {
        setListeningBindingKey(null);
        return;
      }
      onSettingsChange({
        keyBindings: {
          ...settings.keyBindings,
          [listeningBindingKey]: e.code,
        },
      });
      setListeningBindingKey(null);
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [listeningBindingKey, onSettingsChange, settings.keyBindings]);

  const depAirport = useMemo(
    () => WORLD_AIRPORTS.find((a) => a.icao === depIcao) || WORLD_AIRPORTS[0],
    [depIcao]
  );
  const dstAirport = useMemo(
    () => WORLD_AIRPORTS.find((a) => a.icao === dstIcao) || WORLD_AIRPORTS[3],
    [dstIcao]
  );

  const plannedDistanceNm = useMemo(
    () => Math.round(haversineNm(depAirport.lat, depAirport.lon, dstAirport.lat, dstAirport.lon)),
    [depAirport, dstAirport]
  );
  const estimatedMinutes = Math.max(12, Math.round((plannedDistanceNm / 445) * 60 + 14));

  const filteredAirports = useMemo(() => {
    const q = airportQuery.trim().toLowerCase();
    return WORLD_AIRPORTS.filter((a) => {
      if (regionFilter !== 'All' && a.region !== regionFilter) return false;
      if (categoryFilter !== 'All' && (a.category || 'International') !== categoryFilter) {
        return false;
      }
      if (!q) return true;
      return (
        a.icao.toLowerCase().includes(q) ||
        a.iata.toLowerCase().includes(q) ||
        a.name.toLowerCase().includes(q) ||
        a.city.toLowerCase().includes(q) ||
        a.country.toLowerCase().includes(q) ||
        (a.state || '').toLowerCase().includes(q)
      );
    });
  }, [airportQuery, regionFilter, categoryFilter]);

  if (!open) return null;

  const handleLaunchPlannedFlight = () => {
    const cruiseAlt = plannedDistanceNm > 350 ? 35000 : 18000;
    const waypoints = generateRouteWaypoints(depAirport, dstAirport, cruiseAlt);
    const plan: FlightPlan = {
      departureIcao: depAirport.icao,
      departureRunway: depRunway,
      destinationIcao: dstAirport.icao,
      destinationRunway: dstRunway,
      cruiseAltitudeFt: cruiseAlt,
      distanceNm: plannedDistanceNm,
      estimatedMinutes,
      activeWaypointIndex: 0,
      waypoints,
    };
    onStartFlight(depAirport, depRunway, spawnType, plan, fuelPercent);
  };

  const handleSelectWeatherPreset = (preset: WeatherPreset) => {
    const p = WEATHER_PRESETS[preset];
    onWeatherChange({
      ...weather,
      preset: p.preset,
      windDirectionDeg: p.windDirectionDeg,
      windSpeedKt: p.windSpeedKt,
      turbulence: p.turbulence,
      visibilityKm: p.visibilityKm,
      cloudCoverage: p.cloudCoverage,
      precipitation: p.precipitation,
      lightning: p.lightning,
      qnhHpa: p.qnhHpa,
      temperatureC: p.temperatureC,
    });
  };

  const handleGlbUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setGlbStatus('Loading GLB model...');
    try {
      await onLoadGlb(file);
      setGlbStatus(`Loaded custom model: ${file.name}`);
    } catch {
      setGlbStatus('Failed to load GLB file. Verify valid binary .glb format.');
    }
  };

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  };

  const tabs: Array<{ id: MenuTabId; label: string; icon: React.ReactNode }> = [
    { id: 'home', label: 'Quick Flight', icon: <Play className="w-3.5 h-3.5" /> },
    { id: 'aircraft', label: 'Aircraft Hangar', icon: <Plane className="w-3.5 h-3.5" /> },
    { id: 'map', label: 'World Map & Landmarks', icon: <MapPin className="w-3.5 h-3.5" /> },
    { id: 'airports', label: `Airports (${WORLD_AIRPORTS.length})`, icon: <Globe className="w-3.5 h-3.5" /> },
    { id: 'planner', label: 'Flight Planner', icon: <Compass className="w-3.5 h-3.5" /> },
    { id: 'multiplayer', label: 'Multiplayer & Traffic', icon: <Users className="w-3.5 h-3.5" /> },
    { id: 'career', label: 'Career & Missions', icon: <Trophy className="w-3.5 h-3.5" /> },
    { id: 'weather', label: 'Weather & Time', icon: <CloudSun className="w-3.5 h-3.5" /> },
    { id: 'settings', label: 'Controls & Settings', icon: <Settings className="w-3.5 h-3.5" /> },
  ];

  const activeSpec = AIRCRAFT_FLEET[aircraftId];

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-slate-950/75 backdrop-blur-sm p-3 sm:p-5">
      <div className="glass-modal-card w-full max-w-6xl max-h-[92vh] flex flex-col rounded-2xl border border-slate-700/90 bg-slate-950/96 shadow-2xl overflow-hidden">
        {/* Top Header */}
        <header
          data-tour="menu-tabs"
          className="flex items-center justify-between gap-4 border-b border-slate-800 px-5 py-3.5"
        >
          <div className="flex items-center gap-3 shrink-0">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-sky-500/20 border border-sky-500/40">
              <Plane className="w-4 h-4 text-sky-400" />
            </div>
            <div>
              <div className="font-display text-lg font-bold tracking-wide text-white leading-none">
                ymAx flight
              </div>
              <div className="text-[10px] font-mono-num uppercase tracking-wider text-sky-400 mt-0.5">
                World Flight Simulator Ultimate
              </div>
            </div>
          </div>

          <nav className="hidden xl:flex items-center gap-1 overflow-x-auto">
            {tabs.map((t) => (
              <button
                key={t.id}
                onClick={() => onTabChange(t.id)}
                className={`flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  activeTab === t.id
                    ? 'bg-sky-500 text-slate-950 font-semibold'
                    : 'text-slate-400 hover:bg-slate-900 hover:text-white'
                }`}
              >
                {t.icon}
                <span>{t.label}</span>
              </button>
            ))}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            {!isFirstLaunch && (
              <button
                onClick={onRestartFlight}
                className="flex items-center gap-1.5 rounded-lg border border-slate-700 px-3 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800 hover:text-white transition-colors whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Restart</span>
              </button>
            )}
            <button
              onClick={onResume}
              className="flex items-center gap-1.5 rounded-lg bg-sky-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-sky-400 transition-colors whitespace-nowrap"
            >
              {isFirstLaunch ? <Play className="w-3.5 h-3.5" /> : <X className="w-3.5 h-3.5" />}
              <span>{isFirstLaunch ? 'Fly Now' : 'Resume Flight'}</span>
            </button>
          </div>
        </header>

        {/* Tablet/Mobile Tab Strip */}
        <div className="flex xl:hidden items-center gap-1 overflow-x-auto border-b border-slate-800 px-4 py-2">
          {tabs.map((t) => (
            <button
              key={t.id}
              onClick={() => onTabChange(t.id)}
              className={`flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 ${
                activeTab === t.id
                  ? 'bg-sky-500 text-slate-950 font-semibold'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {t.icon}
              <span>{t.label}</span>
            </button>
          ))}
        </div>

        {/* Main Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6">
          {/* TAB 1: HOME & QUICK FLIGHT */}
          {activeTab === 'home' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-7 flex flex-col justify-between gap-5">
                <div>
                  <div className="inline-flex items-center gap-2 rounded border border-sky-500/40 bg-sky-500/10 px-2.5 py-1 text-[11px] font-mono-num text-sky-300 mb-2">
                    <span>120 HZ 6-DOF AERODYNAMICS</span>
                    <span>·</span>
                    <span>{WORLD_AIRPORTS.length} VERIFIED AIRPORTS</span>
                    <span>·</span>
                    <span>LIVE MULTIPLAYER</span>
                  </div>
                  <h1 className="font-display text-3xl font-bold text-white tracking-tight">
                    ymAx flight — Worldwide 3D Flight Simulator
                  </h1>
                  <p className="mt-2 text-sm text-slate-300 leading-relaxed">
                    Pilot the Boeing 737-800 NG, Airbus A320-214, double-deck Airbus A380-800
                    Superjumbo, or Mach 2.25 Concorde across Google Earth 3D Satellite View or Esri
                    real-world imagery, surveyed FAA/ICAO runways, a full 3D glass cockpit, HUD
                    combiner, GPWS, VHF ATC, and live multiplayer.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 border-t border-slate-800 pt-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-400 mb-1">
                      Aircraft Type
                    </label>
                    <select
                      value={aircraftId}
                      onChange={(e) => onAircraftChange(e.target.value as AircraftId)}
                      className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white focus:border-sky-500 focus:outline-none"
                    >
                      {AIRCRAFT_LIST.map((ac) => (
                        <option key={ac.id} value={ac.id}>
                          {ac.name} ({ac.model})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-400 mb-1">
                      Departure Airport
                    </label>
                    <select
                      value={depIcao}
                      onChange={(e) => {
                        const ap = WORLD_AIRPORTS.find((a) => a.icao === e.target.value);
                        setDepIcao(e.target.value);
                        if (ap) setDepRunway(ap.runways[0].ident);
                      }}
                      className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white focus:border-sky-500 focus:outline-none"
                    >
                      {WORLD_AIRPORTS.map((ap) => (
                        <option key={ap.icao} value={ap.icao}>
                          {ap.icao} ({ap.iata}) — {ap.city}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-400 mb-1">
                      Active Runway
                    </label>
                    <select
                      value={depRunway}
                      onChange={(e) => setDepRunway(e.target.value)}
                      className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white focus:border-sky-500 focus:outline-none"
                    >
                      {depAirport.runways.map((r) => (
                        <option key={r.ident} value={r.ident}>
                          RWY {r.ident} · {r.lengthFt.toLocaleString()} ft ({r.surface})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-400 mb-2">
                    Starting Position
                  </label>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {(
                      [
                        ['runway', 'Active Runway', 'Aligned & ready'],
                        ['gate', 'Terminal Gate', 'Cold ramp start'],
                        ['parking', 'Parking Stand', 'Apron taxi out'],
                        ['air', 'Final Approach', '4.5 NM · 1,900 ft'],
                      ] as const
                    ).map(([id, title, sub]) => (
                      <button
                        key={id}
                        onClick={() => setSpawnType(id)}
                        className={`rounded-lg border p-2.5 text-left transition-colors ${
                          spawnType === id
                            ? 'border-sky-500 bg-sky-500/15 text-white'
                            : 'border-slate-800 bg-slate-900/80 text-slate-300 hover:border-slate-700'
                        }`}
                      >
                        <div className="text-xs font-semibold">{title}</div>
                        <div className="text-[11px] text-slate-400 mt-0.5">{sub}</div>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 pt-1">
                  <button
                    onClick={() => onStartFlight(depAirport, depRunway, spawnType, null, fuelPercent)}
                    className="flex items-center gap-2 rounded-lg bg-sky-500 px-6 py-2.5 text-sm font-semibold text-slate-950 hover:bg-sky-400 transition-colors"
                  >
                    <Play className="w-4 h-4" />
                    <span>Launch Free Flight</span>
                  </button>
                  <button
                    onClick={() => onTabChange('map')}
                    className="rounded-lg border border-slate-700 bg-slate-900 px-4 py-2.5 text-xs font-semibold text-slate-200 hover:bg-slate-800 transition-colors"
                  >
                    Fly Anywhere Map & Landmarks
                  </button>
                  <button
                    onClick={() => onTabChange('career')}
                    className="rounded-lg border border-slate-700 bg-slate-900 px-4 py-2.5 text-xs font-semibold text-amber-300 hover:bg-slate-800 transition-colors"
                  >
                    Missions & Career
                  </button>
                </div>
              </div>

              {/* Right Column: Pilot Card + Exact Control Guide */}
              <div className="lg:col-span-5 flex flex-col gap-4 border-t lg:border-t-0 lg:border-l border-slate-800 pt-5 lg:pt-0 lg:pl-6">
                <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-3.5">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-[10px] font-mono-num uppercase tracking-wider text-sky-400">
                        {pilotProfile.airlineName} · {pilotProfile.rankTitle}
                      </div>
                      <div className="font-display text-base font-bold text-white">
                        Capt. {pilotProfile.callsign} (LVL {pilotProfile.level})
                      </div>
                    </div>
                    <div className="text-right font-mono-num text-xs">
                      <div className="text-emerald-400 font-semibold">
                        {pilotProfile.flightHours.toFixed(1)} HRS
                      </div>
                      <div className="text-[10px] text-slate-400">
                        {pilotProfile.successfulLandings} Landings · {pilotProfile.xp} XP
                      </div>
                    </div>
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-2">
                    <h2 className="text-xs font-semibold uppercase tracking-wider text-sky-400">
                      Primary Flight Controls
                    </h2>
                    <button
                      onClick={() => onTabChange('settings')}
                      className="text-[11px] text-slate-400 hover:text-white underline"
                    >
                      Customize Keys
                    </button>
                  </div>
                  <div className="space-y-1 text-xs">
                    {[
                      [formatKeyCodeLabel(settings.keyBindings.pitchUp) + ' / ' + formatKeyCodeLabel(settings.keyBindings.pitchDown), 'Pitch Nose Up / Pitch Nose Down'],
                      [formatKeyCodeLabel(settings.keyBindings.rollLeft) + ' / ' + formatKeyCodeLabel(settings.keyBindings.rollRight), 'Roll Left / Roll Right (Bank Only)'],
                      [formatKeyCodeLabel(settings.keyBindings.throttleDown) + ' / ' + formatKeyCodeLabel(settings.keyBindings.throttleUp), 'Decrease / Increase Engine Throttle'],
                      [formatKeyCodeLabel(settings.keyBindings.rudderLeft) + ' / ' + formatKeyCodeLabel(settings.keyBindings.rudderRight), 'Rudder Left / Right (Yaw & Nosewheel)'],
                      [formatKeyCodeLabel(settings.keyBindings.toggleGear) + ' / ' + formatKeyCodeLabel(settings.keyBindings.flapsExtend) + ' / Shift+F', 'Landing Gear / Extend & Retract Flaps'],
                      [formatKeyCodeLabel(settings.keyBindings.wheelBrakes) + ' / ' + formatKeyCodeLabel(settings.keyBindings.parkingBrake), 'Hold Wheel Brakes / Toggle Parking Brake'],
                      [formatKeyCodeLabel(settings.keyBindings.cycleCamera) + ' / ' + formatKeyCodeLabel(settings.keyBindings.cockpitCamera) + ' / ' + formatKeyCodeLabel(settings.keyBindings.resetAircraft), 'Cycle Camera / Cockpit View / Reset Aircraft'],
                    ].map(([key, desc]) => (
                      <div
                        key={key}
                        className="flex items-center justify-between gap-2 py-1 border-b border-slate-800/70"
                      >
                        <span className="font-mono-num text-sky-300 font-semibold">{key}</span>
                        <span className="text-slate-300 text-right">{desc}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="mt-auto rounded-lg border border-slate-800 bg-slate-900/60 p-3 text-xs text-slate-300 leading-relaxed">
                  <div className="font-semibold text-amber-300 mb-0.5">
                    Takeoff Procedure ({activeSpec.model} · {activeSpec.flightLaw})
                  </div>
                  Release parking brake (<span className="font-mono-num text-white">SPACE</span>),
                  set Flaps 5° (<span className="font-mono-num text-white">F</span>), hold{' '}
                  <span className="font-mono-num text-white">E</span> to advance throttle to 100% N1,
                  track centerline with <span className="font-mono-num text-white">← / →</span>, pull
                  up gently at Vr{' '}
                  {aircraftId === 'concorde'
                    ? '184'
                    : aircraftId === 'a380'
                    ? '162'
                    : aircraftId === 'atr72'
                    ? '102'
                    : aircraftId === 'es30'
                    ? '86'
                    : aircraftId === 'a320'
                    ? '136'
                    : '140'}{' '}
                  KT (
                  <span className="font-mono-num text-white">W</span>), and retract gear (
                  <span className="font-mono-num text-white">G</span>).
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: AIRCRAFT HANGAR */}
          {activeTab === 'aircraft' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {AIRCRAFT_LIST.map((ac) => {
                  const unlocked = isAircraftUnlocked(ac.id, dlcState);
                  const selected = ac.id === aircraftId && unlocked;
                  return (
                    <div
                      key={ac.id}
                      onClick={() => onAircraftChange(ac.id)}
                      className={`cursor-pointer rounded-xl border p-4 transition-colors flex flex-col justify-between ${
                        selected
                          ? 'border-sky-500 bg-sky-500/12'
                          : unlocked
                          ? 'border-slate-800 bg-slate-900/75 hover:border-slate-700'
                          : 'border-amber-500/30 bg-slate-950/85 opacity-80 hover:border-amber-400/60'
                      }`}
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="text-[10px] font-mono-num uppercase tracking-wider text-sky-400">
                              {ac.manufacturer} · {ac.engineCount} {ac.propulsion === 'electric' ? 'ELECTRIC MOTORS' : ac.propulsion === 'turboprop' ? 'TURBOPROPS' : 'ENGINES'}
                            </div>
                            <h3 className="font-display text-lg font-bold text-white mt-0.5">
                              {ac.name}
                            </h3>
                          </div>
                          {unlocked ? (
                            <span
                              className={`inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-semibold whitespace-nowrap ${
                                selected
                                  ? 'bg-sky-500 text-slate-950'
                                  : 'bg-slate-800 text-slate-300'
                              }`}
                            >
                              {ac.requiresUnlock && <Unlock className="w-3 h-3 text-emerald-400" />}
                              {selected ? 'Active' : 'Select'}
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded bg-amber-500/20 border border-amber-500/40 px-2 py-1 text-[11px] font-semibold text-amber-300 whitespace-nowrap">
                              <Lock className="w-3 h-3" />
                              Locked (DLC)
                            </span>
                          )}
                        </div>

                        <div className="mt-1.5 inline-block rounded bg-slate-800/90 px-2 py-0.5 font-mono-num text-[10px] text-amber-300">
                          {ac.flightLaw}
                        </div>

                        <p className="mt-2 text-xs text-slate-300 leading-relaxed">
                          {ac.description}
                        </p>
                      </div>

                      <div className="mt-3 grid grid-cols-2 gap-2 border-t border-slate-800 pt-3 font-mono-num text-[11px]">
                        <div>
                          <div className="text-[9px] text-slate-400">ENGINES</div>
                          <div className="text-white font-semibold">{ac.engines}</div>
                        </div>
                        <div>
                          <div className="text-[9px] text-slate-400">WINGSPAN / LENGTH</div>
                          <div className="text-sky-300 font-semibold">
                            {ac.wingspanM}m / {ac.lengthM}m
                          </div>
                        </div>
                        <div>
                          <div className="text-[9px] text-slate-400">EMPTY WEIGHT</div>
                          <div className="text-slate-200 font-semibold">
                            {Math.round(ac.emptyMassKg / 1000)} t
                          </div>
                        </div>
                        <div>
                          <div className="text-[9px] text-slate-400">CRUISE / RANGE</div>
                          <div className="text-emerald-400 font-semibold">
                            M{ac.cruiseMach} · {ac.rangeNm}NM
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 border-t border-slate-800 pt-5">
                <div className="lg:col-span-7 space-y-4">
                  <div>
                    <div className="flex items-center justify-between text-xs mb-1.5">
                      <span className="text-slate-300 font-medium">Starting Fuel Load</span>
                      <span className="font-mono-num text-sky-400">
                        {fuelPercent}% ({Math.round((activeSpec.maxFuelKg * fuelPercent) / 100).toLocaleString()} kg)
                      </span>
                    </div>
                    <input
                      type="range"
                      min={15}
                      max={100}
                      value={fuelPercent}
                      onChange={(e) => setFuelPercent(Number(e.target.value))}
                      className="sim-slider w-full"
                    />
                  </div>

                  <div className="rounded-lg border border-slate-800 bg-slate-900/70 p-3.5 text-xs space-y-2">
                    <div className="font-semibold text-slate-200">
                      3D Aircraft Geometry & Custom .GLB Loader
                    </div>
                    <p className="text-slate-400 leading-relaxed">
                      Every aircraft has its own 3D geometry and flight dynamics: Boeing 737-800 NG
                      (agile twinjet, split-scimitar winglets, dual yokes), Airbus A320-214
                      (sharklets, sidesticks, Fly-By-Wire Normal Law), and Airbus A380-800 Superjumbo
                      (double-deck 4-engine heavy, 79.8 m span, 22-wheel bogie gear, 4-lever quadrant,
                      heavy inertia &amp; widebody ground effect). You can also load a custom binary{' '}
                      <span className="text-slate-200 font-mono-num">.glb</span> model:
                    </p>
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <input
                        ref={glbInputRef}
                        type="file"
                        accept=".glb,.gltf"
                        onChange={handleGlbUpload}
                        className="hidden"
                      />
                      <button
                        onClick={() => glbInputRef.current?.click()}
                        className="flex items-center gap-1.5 rounded bg-slate-800 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-700"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        <span>Load Custom .GLB Model</span>
                      </button>
                      <button
                        onClick={() => {
                          onRestoreProceduralModel();
                          setGlbStatus(`Restored built-in ${activeSpec.name}.`);
                        }}
                        className="rounded border border-slate-700 px-3 py-1.5 text-xs text-slate-300 hover:text-white"
                      >
                        Restore Built-in Aircraft
                      </button>
                      {glbStatus && <span className="text-sky-400">{glbStatus}</span>}
                    </div>
                  </div>

                  <div>
                    <div className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">
                      Future Fleet Expansion Architecture
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      {FUTURE_FLEET_ROADMAP.map((item) => (
                        <div
                          key={item.category}
                          className="rounded-lg border border-slate-800/80 bg-slate-900/50 p-2.5 text-xs"
                        >
                          <div className="font-semibold text-sky-400 mb-1">{item.category}</div>
                          <div className="text-[11px] text-slate-300 space-y-0.5">
                            {item.models.map((m) => (
                              <div key={m}>• {m}</div>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="lg:col-span-5 space-y-2.5 border-t lg:border-t-0 lg:border-l border-slate-800 pt-4 lg:pt-0 lg:pl-6">
                  <h3 className="text-sm font-semibold text-white">Airline Livery</h3>
                  {LIVERY_LIST.map((liv) => (
                    <button
                      key={liv.id}
                      onClick={() => onLiveryChange(liv.id)}
                      className={`w-full flex items-center justify-between gap-3 rounded-lg border p-3 text-left transition-colors ${
                        liveryId === liv.id
                          ? 'border-sky-500 bg-sky-500/15'
                          : 'border-slate-800 bg-slate-900/70 hover:border-slate-700'
                      }`}
                    >
                      <div>
                        <div className="text-xs font-semibold text-white">{liv.name}</div>
                        <div className="text-[11px] text-slate-400">
                          {liv.airline} · Reg {liv.registration}
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <span
                          className="w-4 h-4 rounded-sm border border-white/20"
                          style={{ backgroundColor: liv.fuselageTop }}
                        />
                        <span
                          className="w-4 h-4 rounded-sm border border-white/20"
                          style={{ backgroundColor: liv.tailPrimary }}
                        />
                        <span
                          className="w-4 h-4 rounded-sm border border-white/20"
                          style={{ backgroundColor: liv.accentStripe }}
                        />
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: WORLD MAP, FLY ANYWHERE & WORLD LANDMARKS */}
          {activeTab === 'map' && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-xl font-bold text-white">
                    Interactive World Map & Fly Anywhere Mode
                  </h2>
                  <p className="text-xs text-slate-400">
                    Click any airport dot, amber landmark diamond, or any ocean/continent coordinate
                    on Earth to set your custom airborne spawn point.
                  </p>
                </div>

                <button
                  onClick={() =>
                    onSpawnAtCoordinates(
                      customLat,
                      customLon,
                      customAltFt,
                      customHdg,
                      customSpeedKt
                    )
                  }
                  className="flex items-center gap-2 rounded-lg bg-emerald-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-emerald-400"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>
                    Spawn Airborne at {customLat.toFixed(2)}°, {customLon.toFixed(2)}°
                  </span>
                </button>
              </div>

              <RouteMapCanvas
                flightState={flightState}
                flightPlan={activeFlightPlan}
                departure={depAirport}
                destination={dstAirport}
                remotePilots={remotePilots}
                showLandmarks={true}
                onSelectAirport={(ap) => {
                  setDepIcao(ap.icao);
                  setDepRunway(ap.runways[0].ident);
                  setCustomLat(ap.lat);
                  setCustomLon(ap.lon);
                }}
                onSelectLandmark={(lm) => {
                  setCustomLat(lm.lat);
                  setCustomLon(lm.lon);
                  setCustomAltFt(lm.recommendedSpawnAltFt);
                  setCustomHdg(lm.headingDeg);
                }}
                onSelectCoordinates={(lat, lon) => {
                  setCustomLat(lat);
                  setCustomLon(lon);
                }}
              />

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 rounded-xl border border-slate-800 bg-slate-900/75 p-3.5 text-xs">
                <div>
                  <label className="block text-[10px] text-slate-400 mb-1">LATITUDE (°)</label>
                  <input
                    type="number"
                    step="0.01"
                    value={customLat}
                    onChange={(e) => setCustomLat(Number(e.target.value))}
                    className="w-full rounded border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono-num text-white"
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-slate-400 mb-1">LONGITUDE (°)</label>
                  <input
                    type="number"
                    step="0.01"
                    value={customLon}
                    onChange={(e) => setCustomLon(Number(e.target.value))}
                    className="w-full rounded border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono-num text-white"
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-slate-400 mb-1">ALTITUDE (FT)</label>
                  <input
                    type="number"
                    step="500"
                    value={customAltFt}
                    onChange={(e) => setCustomAltFt(Number(e.target.value))}
                    className="w-full rounded border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono-num text-white"
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-slate-400 mb-1">HEADING (°)</label>
                  <input
                    type="number"
                    min={0}
                    max={359}
                    value={customHdg}
                    onChange={(e) => setCustomHdg(Number(e.target.value))}
                    className="w-full rounded border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono-num text-white"
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-slate-400 mb-1">AIRSPEED (KT)</label>
                  <input
                    type="number"
                    min={140}
                    max={330}
                    value={customSpeedKt}
                    onChange={(e) => setCustomSpeedKt(Number(e.target.value))}
                    className="w-full rounded border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono-num text-white"
                  />
                </div>
              </div>

              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wider text-amber-400 mb-2.5">
                  World Landmarks & Scenic Wonders (1-Click Airborne Discovery)
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {WORLD_LANDMARKS.map((lm: WorldLandmark) => (
                    <div
                      key={lm.id}
                      className="flex flex-col justify-between rounded-xl border border-slate-800 bg-slate-900/75 p-3.5 hover:border-amber-500/60 transition-colors"
                    >
                      <div>
                        <div className="flex items-center justify-between text-[10px] font-mono-num text-amber-300">
                          <span>{lm.category}</span>
                          <span>
                            {lm.lat.toFixed(2)}°, {lm.lon.toFixed(2)}°
                          </span>
                        </div>
                        <div className="font-display text-sm font-bold text-white mt-0.5">
                          {lm.name}
                        </div>
                        <div className="text-[11px] text-slate-400 mt-0.5">
                          {lm.country} · {lm.description}
                        </div>
                      </div>
                      <button
                        onClick={() =>
                          onSpawnAtCoordinates(
                            lm.lat,
                            lm.lon,
                            lm.recommendedSpawnAltFt,
                            lm.headingDeg,
                            220
                          )
                        }
                        className="mt-3 w-full rounded-lg bg-amber-500/20 border border-amber-500/50 py-1.5 text-xs font-semibold text-amber-200 hover:bg-amber-500 hover:text-slate-950 transition-colors"
                      >
                        Fly Over {lm.name} ({lm.recommendedSpawnAltFt.toLocaleString()} ft)
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: AIRPORT DIRECTORY */}
          {activeTab === 'airports' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-3">
                <div className="relative flex-1 min-w-[240px]">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={airportQuery}
                    onChange={(e) => setAirportQuery(e.target.value)}
                    placeholder="Search 55+ US & Global airports by ICAO (KSEA, KJFK, KVNY, KOSH), city, state, or country..."
                    className="w-full rounded-lg border border-slate-700 bg-slate-900 pl-9 pr-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-sky-500 focus:outline-none"
                  />
                </div>

                <div className="flex items-center gap-1 bg-slate-900 p-1 rounded-lg overflow-x-auto">
                  {['All', 'International', 'Regional', 'Municipal / GA', 'Military'].map((cat) => (
                    <button
                      key={cat}
                      onClick={() => setCategoryFilter(cat)}
                      className={`px-2.5 py-1 rounded text-xs font-medium whitespace-nowrap ${
                        categoryFilter === cat
                          ? 'bg-amber-500 text-slate-950 font-semibold'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center gap-1 bg-slate-900 p-1 rounded-lg overflow-x-auto">
                {[
                  'All',
                  'North America',
                  'Europe',
                  'Asia-Pacific',
                  'Middle East',
                  'South America',
                  'Africa',
                  'Caribbean',
                ].map((reg) => (
                  <button
                    key={reg}
                    onClick={() => setRegionFilter(reg)}
                    className={`px-2.5 py-1 rounded text-xs font-medium whitespace-nowrap ${
                      regionFilter === reg
                        ? 'bg-sky-500 text-slate-950 font-semibold'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {reg}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 max-h-[54vh] overflow-y-auto pr-1">
                {filteredAirports.map((ap) => (
                  <div
                    key={ap.icao}
                    className="flex flex-col justify-between gap-2.5 rounded-lg border border-slate-800 bg-slate-900/75 p-3.5 hover:border-slate-700 transition-colors"
                  >
                    <div>
                      <div className="flex items-baseline justify-between gap-2">
                        <div className="font-display text-base font-bold text-white">
                          {ap.icao} · {ap.iata}
                        </div>
                        <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono-num text-[10px] text-sky-300">
                          {ap.category || 'International'} · {ap.elevationFt.toLocaleString()} ft
                        </span>
                      </div>
                      <div className="text-xs font-medium text-slate-200 mt-0.5">{ap.name}</div>
                      <div className="text-[11px] text-slate-400 mt-0.5">
                        {ap.city}
                        {ap.state ? `, ${ap.state}` : ''}, {ap.country} · RWY:{' '}
                        {ap.runways.map((r) => r.ident).join(', ')}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 pt-2 border-t border-slate-800/80">
                      <button
                        onClick={() =>
                          onStartFlight(ap, ap.runways[0].ident, 'runway', null, fuelPercent)
                        }
                        className="flex-1 rounded bg-sky-500 py-1.5 text-xs font-semibold text-slate-950 hover:bg-sky-400 transition-colors"
                      >
                        RWY {ap.runways[0].ident}
                      </button>
                      <button
                        onClick={() =>
                          onStartFlight(ap, ap.runways[0].ident, 'gate', null, fuelPercent)
                        }
                        className="rounded bg-slate-800 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700 transition-colors"
                      >
                        Gate
                      </button>
                      <button
                        onClick={() =>
                          onStartFlight(ap, ap.runways[0].ident, 'air', null, fuelPercent)
                        }
                        className="rounded bg-slate-800 px-2.5 py-1.5 text-xs font-medium text-amber-300 hover:bg-slate-700 transition-colors"
                      >
                        Final
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TAB 5: FLIGHT PLANNER */}
          {activeTab === 'planner' && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Departure Airport</label>
                  <select
                    value={depIcao}
                    onChange={(e) => {
                      const ap = WORLD_AIRPORTS.find((a) => a.icao === e.target.value);
                      setDepIcao(e.target.value);
                      if (ap) setDepRunway(ap.runways[0].ident);
                    }}
                    className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white"
                  >
                    {WORLD_AIRPORTS.map((ap) => (
                      <option key={ap.icao} value={ap.icao}>
                        {ap.icao} — {ap.city}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs text-slate-400 mb-1">Departure Runway</label>
                  <select
                    value={depRunway}
                    onChange={(e) => setDepRunway(e.target.value)}
                    className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white"
                  >
                    {depAirport.runways.map((r) => (
                      <option key={r.ident} value={r.ident}>
                        RWY {r.ident} ({r.lengthFt} ft)
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs text-slate-400 mb-1">Destination Airport</label>
                  <select
                    value={dstIcao}
                    onChange={(e) => {
                      const ap = WORLD_AIRPORTS.find((a) => a.icao === e.target.value);
                      setDstIcao(e.target.value);
                      if (ap) setDstRunway(ap.runways[0].ident);
                    }}
                    className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white"
                  >
                    {WORLD_AIRPORTS.map((ap) => (
                      <option key={ap.icao} value={ap.icao}>
                        {ap.icao} — {ap.city}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs text-slate-400 mb-1">Arrival Runway</label>
                  <select
                    value={dstRunway}
                    onChange={(e) => setDstRunway(e.target.value)}
                    className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white"
                  >
                    {dstAirport.runways.map((r) => (
                      <option key={r.ident} value={r.ident}>
                        RWY {r.ident} ({r.lengthFt} ft)
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <RouteMapCanvas
                flightState={flightState}
                flightPlan={activeFlightPlan}
                departure={depAirport}
                destination={dstAirport}
                remotePilots={remotePilots}
                onSelectAirport={(ap) => {
                  setDstIcao(ap.icao);
                  setDstRunway(ap.runways[0].ident);
                }}
              />

              <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-800 pt-4">
                <div className="flex flex-wrap items-center gap-6 font-mono-num text-xs">
                  <div>
                    <div className="text-slate-400">IFR Route</div>
                    <div className="text-sm font-semibold text-white">
                      {depAirport.icao} → RNAV WPT1/2/3 → {dstAirport.icao}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-400">Great-Circle Distance</div>
                    <div className="text-sm font-semibold text-sky-400">
                      {plannedDistanceNm.toLocaleString()} NM
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-400">Est. Block Time</div>
                    <div className="text-sm font-semibold text-white">
                      {Math.floor(estimatedMinutes / 60)}h {estimatedMinutes % 60}m
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-400">Aircraft</div>
                    <div className="text-sm font-semibold text-emerald-400">{activeSpec.name}</div>
                  </div>
                </div>

                <button
                  onClick={handleLaunchPlannedFlight}
                  className="flex items-center gap-2 rounded-lg bg-sky-500 px-5 py-2.5 text-xs font-semibold text-slate-950 hover:bg-sky-400 transition-colors"
                >
                  <Play className="w-4 h-4" />
                  <span>Activate FMS Flight Plan & Launch</span>
                </button>
              </div>
            </div>
          )}

          {/* TAB 6: MULTIPLAYER SERVER BROWSER & LIVE TRAFFIC */}
          {activeTab === 'multiplayer' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-7 space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="font-display text-lg font-bold text-white">
                      Global Multiplayer Servers
                    </h2>
                    <p className="text-xs text-slate-400">
                      Synchronized WebSocket multiplayer servers with live 3D aircraft & VHF chat
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-slate-400">Callsign:</span>
                    <input
                      type="text"
                      value={pilotProfile.callsign}
                      onChange={(e) =>
                        onUpdatePilotProfile({ callsign: e.target.value.toUpperCase().slice(0, 10) })
                      }
                      className="w-28 rounded border border-slate-700 bg-slate-900 px-2 py-1 font-mono-num text-xs text-sky-300 font-bold"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {multiplayerRooms.map((room) => {
                    const isCurrent = room.id === activeServerId;
                    return (
                      <div
                        key={room.id}
                        className={`rounded-xl border p-3.5 flex flex-col justify-between gap-2 ${
                          isCurrent
                            ? 'border-emerald-500 bg-emerald-950/30'
                            : 'border-slate-800 bg-slate-900/75'
                        }`}
                      >
                        <div>
                          <div className="flex items-center justify-between text-[10px] font-mono-num text-slate-400">
                            <span>{room.region}</span>
                            <span className="text-emerald-400">
                              {room.onlinePlayers ?? 1}/{room.maxPlayers} PILOTS
                            </span>
                          </div>
                          <div className="font-display text-sm font-bold text-white mt-0.5">
                            {room.name}
                          </div>
                          <div className="text-[11px] text-slate-400 mt-0.5">
                            {room.description}
                          </div>
                        </div>

                        <button
                          onClick={() => onJoinServer(room.id)}
                          disabled={isCurrent}
                          className={`rounded-lg py-1.5 text-xs font-semibold transition-colors ${
                            isCurrent
                              ? 'bg-emerald-500 text-slate-950'
                              : 'bg-slate-800 text-slate-200 hover:bg-sky-500 hover:text-slate-950'
                          }`}
                        >
                          {isCurrent ? 'Connected to Server' : 'Join Server Room'}
                        </button>
                      </div>
                    );
                  })}
                </div>

                <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-3.5">
                  <div className="text-xs font-semibold text-white mb-2 flex items-center gap-1.5">
                    <Plus className="w-3.5 h-3.5 text-sky-400" /> Create Custom Multiplayer Server
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                    <input
                      type="text"
                      value={newServerName}
                      onChange={(e) => setNewServerName(e.target.value)}
                      placeholder="Server Room Name..."
                      className="sm:col-span-2 rounded border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
                    />
                    <select
                      value={newServerRegion}
                      onChange={(e) => setNewServerRegion(e.target.value)}
                      className="rounded border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
                    >
                      <option>North America</option>
                      <option>Europe</option>
                      <option>Asia</option>
                      <option>Worldwide</option>
                    </select>
                    <button
                      onClick={() => {
                        if (!newServerName.trim()) return;
                        onCreateServer(newServerName.trim(), newServerRegion, newServerPrivate);
                        setNewServerName('');
                      }}
                      className="rounded bg-sky-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-sky-400"
                    >
                      Host Server
                    </button>
                  </div>
                </div>
              </div>

              <div className="lg:col-span-5 space-y-4 border-t lg:border-t-0 lg:border-l border-slate-800 pt-4 lg:pt-0 lg:pl-6">
                <div>
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-emerald-400 mb-2">
                    Active Multiplayer Pilots in Room ({remotePilots.length})
                  </h3>
                  <div className="max-h-36 overflow-y-auto rounded-lg border border-slate-800 bg-slate-900/80 p-2 space-y-1.5 text-xs">
                    {remotePilots.map((p) => (
                      <div
                        key={p.id}
                        className="flex items-center justify-between rounded bg-slate-950/80 px-2.5 py-1.5 font-mono-num"
                      >
                        <div>
                          <span className="font-bold text-white mr-1.5">{p.callsign}</span>
                          <span className="text-[10px] text-sky-400">
                            {p.aircraftId.toUpperCase()}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-300">
                          {Math.round(p.groundSpeedKt)}KT · {Math.round(p.altitudeMeters * 3.28084)}FT
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div>
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-sky-400 mb-2">
                    Live AI Commercial Airliner Radar ({aiTraffic.length} Aircraft)
                  </h3>
                  <div className="max-h-56 overflow-y-auto rounded-lg border border-slate-800 bg-slate-900/80 p-2 space-y-1.5 text-xs">
                    {aiTraffic.map((ai) => (
                      <div
                        key={ai.id}
                        className="flex items-center justify-between rounded bg-slate-950/80 px-2.5 py-1.5 font-mono-num"
                      >
                        <div>
                          <span className="font-bold text-amber-300 mr-1.5">{ai.callsign}</span>
                          <span className="text-[10px] text-slate-400">
                            {ai.departureIcao} → {ai.destinationIcao}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-300">
                          {ai.aircraftType} · {Math.round(ai.altitudeMeters * 3.28084)}FT
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 7: CAREER, AIRLINE MANAGER & MISSIONS */}
          {activeTab === 'career' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-7 space-y-3">
                <h2 className="font-display text-lg font-bold text-white flex items-center gap-2">
                  <Award className="w-5 h-5 text-amber-400" />
                  <span>Structured Flight Missions & Challenges</span>
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {SIM_MISSIONS.map((m) => {
                    const completed = pilotProfile.completedMissions.includes(m.id);
                    return (
                      <div
                        key={m.id}
                        className="flex flex-col justify-between rounded-xl border border-slate-800 bg-slate-900/80 p-3.5"
                      >
                        <div>
                          <div className="flex items-center justify-between text-[10px] font-mono-num">
                            <span className="text-sky-400">
                              {m.category} · {m.difficulty}
                            </span>
                            <span className="text-amber-300">+{m.rewardXp} XP</span>
                          </div>
                          <div className="font-display text-sm font-bold text-white mt-1">
                            {m.title}
                          </div>
                          <p className="text-[11px] text-slate-400 mt-1 leading-relaxed">
                            {m.description}
                          </p>
                        </div>

                        <div className="mt-3 flex items-center justify-between border-t border-slate-800 pt-2.5">
                          <span className="font-mono-num text-[10px] text-slate-400">
                            {m.airportIcao} RWY {m.runwayIdent} ({m.aircraftId.toUpperCase()})
                          </span>
                          <button
                            onClick={() => onLaunchMission(m)}
                            className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                              completed
                                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                                : 'bg-sky-500 text-slate-950 hover:bg-sky-400'
                            }`}
                          >
                            {completed ? 'Replay Mission' : 'Launch Mission'}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="lg:col-span-5 space-y-4 border-t lg:border-t-0 lg:border-l border-slate-800 pt-4 lg:pt-0 lg:pl-6">
                <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Building2 className="w-4 h-4 text-sky-400" />
                      <h3 className="font-display text-sm font-bold text-white">
                        AIRLINE MANAGEMENT
                      </h3>
                    </div>
                    <span className="font-mono-num text-xs font-bold text-emerald-400">
                      {pilotProfile.airlineCode} · LVL {pilotProfile.level}
                    </span>
                  </div>

                  <div>
                    <label className="block text-[10px] text-slate-400 mb-1">AIRLINE NAME</label>
                    <input
                      type="text"
                      value={pilotProfile.airlineName}
                      onChange={(e) => onUpdatePilotProfile({ airlineName: e.target.value })}
                      className="w-full rounded border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
                    />
                  </div>

                  <div>
                    <div className="text-[10px] text-slate-400 mb-1">
                      ACTIVE SCHEDULED ROUTES ({pilotProfile.airlineRoutes.length})
                    </div>
                    <div className="flex flex-wrap gap-1.5 mb-2">
                      {pilotProfile.airlineRoutes.map((rt) => (
                        <span
                          key={rt.id}
                          className="rounded bg-slate-950 border border-slate-800 px-2 py-0.5 font-mono-num text-[11px] text-sky-300"
                        >
                          {rt.fromIcao}→{rt.toIcao} ({rt.aircraftId.toUpperCase()})
                        </span>
                      ))}
                    </div>

                    <div className="flex items-center gap-1.5">
                      <select
                        value={routeOrigin}
                        onChange={(e) => setRouteOrigin(e.target.value)}
                        className="flex-1 rounded border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-white"
                      >
                        {WORLD_AIRPORTS.map((a) => (
                          <option key={a.icao} value={a.icao}>
                            {a.icao}
                          </option>
                        ))}
                      </select>
                      <span className="text-slate-500">→</span>
                      <select
                        value={routeDest}
                        onChange={(e) => setRouteDest(e.target.value)}
                        className="flex-1 rounded border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-white"
                      >
                        {WORLD_AIRPORTS.map((a) => (
                          <option key={a.icao} value={a.icao}>
                            {a.icao}
                          </option>
                        ))}
                      </select>
                      <button
                        onClick={() => {
                          const id = `${routeOrigin}-${routeDest}`;
                          if (!pilotProfile.airlineRoutes.some((r) => r.id === id)) {
                            onUpdatePilotProfile({
                              airlineRoutes: [
                                ...pilotProfile.airlineRoutes,
                                {
                                  id,
                                  fromIcao: routeOrigin,
                                  toIcao: routeDest,
                                  aircraftId,
                                  dailyFlights: 2,
                                },
                              ],
                            });
                          }
                        }}
                        className="rounded bg-emerald-500 px-2.5 py-1 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
                      >
                        Open Route
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 8: WEATHER & TIME OF DAY */}
          {activeTab === 'weather' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-7 space-y-4">
                <h2 className="text-sm font-semibold text-white">Weather Presets</h2>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {(Object.keys(WEATHER_PRESETS) as WeatherPreset[]).map((key) => {
                    const p = WEATHER_PRESETS[key];
                    return (
                      <button
                        key={key}
                        onClick={() => handleSelectWeatherPreset(key)}
                        className={`rounded-lg border p-3 text-left transition-colors ${
                          weather.preset === key
                            ? 'border-sky-500 bg-sky-500/15 text-white'
                            : 'border-slate-800 bg-slate-900/75 text-slate-300 hover:border-slate-700'
                        }`}
                      >
                        <div className="text-xs font-semibold">{p.label}</div>
                        <div className="text-[11px] text-slate-400 mt-1">{p.description}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="lg:col-span-5 space-y-4 border-t lg:border-t-0 lg:border-l border-slate-800 pt-5 lg:pt-0 lg:pl-6">
                <h2 className="text-sm font-semibold text-white">Atmospheric Conditions</h2>

                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="text-slate-400">Local Time of Day</span>
                    <span className="font-mono-num text-amber-300">
                      {Math.floor(weather.timeOfDayHours).toString().padStart(2, '0')}:
                      {Math.round((weather.timeOfDayHours % 1) * 60)
                        .toString()
                        .padStart(2, '0')}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={23.9}
                    step={0.1}
                    value={weather.timeOfDayHours}
                    onChange={(e) =>
                      onWeatherChange({ ...weather, timeOfDayHours: Number(e.target.value) })
                    }
                    className="sim-slider w-full"
                  />
                  <div className="flex justify-between text-[10px] text-slate-500 mt-1">
                    <button
                      onClick={() => onWeatherChange({ ...weather, timeOfDayHours: 6.4 })}
                      className="hover:text-white"
                    >
                      Dawn
                    </button>
                    <button
                      onClick={() => onWeatherChange({ ...weather, timeOfDayHours: 12.5 })}
                      className="hover:text-white"
                    >
                      Midday
                    </button>
                    <button
                      onClick={() => onWeatherChange({ ...weather, timeOfDayHours: 18.4 })}
                      className="hover:text-white"
                    >
                      Golden Hour
                    </button>
                    <button
                      onClick={() => onWeatherChange({ ...weather, timeOfDayHours: 22.5 })}
                      className="hover:text-white"
                    >
                      Night
                    </button>
                  </div>
                </div>

                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="text-slate-400">Wind Speed</span>
                    <span className="font-mono-num text-sky-300">{weather.windSpeedKt} kt</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={45}
                    value={weather.windSpeedKt}
                    onChange={(e) =>
                      onWeatherChange({ ...weather, windSpeedKt: Number(e.target.value) })
                    }
                    className="sim-slider w-full"
                  />
                </div>

                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="text-slate-400">Wind Direction (From)</span>
                    <span className="font-mono-num text-sky-300">{weather.windDirectionDeg}°</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={359}
                    value={weather.windDirectionDeg}
                    onChange={(e) =>
                      onWeatherChange({ ...weather, windDirectionDeg: Number(e.target.value) })
                    }
                    className="sim-slider w-full"
                  />
                </div>

                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="text-slate-400">Turbulence</span>
                    <span className="font-mono-num text-amber-300">
                      {Math.round(weather.turbulence * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={Math.round(weather.turbulence * 100)}
                    onChange={(e) =>
                      onWeatherChange({ ...weather, turbulence: Number(e.target.value) / 100 })
                    }
                    className="sim-slider w-full"
                  />
                </div>

                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="text-slate-400">Air Gusts (Takeoff &amp; Instability)</span>
                    <span className="font-mono-num text-cyan-300">
                      {Math.round((weather.airGusts ?? 0.45) * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={Math.round((weather.airGusts ?? 0.45) * 100)}
                    onChange={(e) =>
                      onWeatherChange({ ...weather, airGusts: Number(e.target.value) / 100 })
                    }
                    className="sim-slider w-full"
                  />
                  <div className="flex justify-between text-[10px] text-slate-400 mt-1">
                    {[
                      { label: 'Calm', val: 0 },
                      { label: 'Light', val: 0.3 },
                      { label: 'Moderate', val: 0.55 },
                      { label: 'Strong', val: 0.8 },
                      { label: 'Severe', val: 1.0 },
                    ].map((g) => (
                      <button
                        key={g.label}
                        type="button"
                        onClick={() => onWeatherChange({ ...weather, airGusts: g.val })}
                        className={`hover:text-white cursor-pointer ${
                          Math.abs((weather.airGusts ?? 0.45) - g.val) < 0.08
                            ? 'text-cyan-300 font-bold'
                            : ''
                        }`}
                      >
                        {g.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="text-slate-400">Visibility</span>
                    <span className="font-mono-num text-slate-200">{weather.visibilityKm} km</span>
                  </div>
                  <input
                    type="range"
                    min={2}
                    max={50}
                    value={weather.visibilityKm}
                    onChange={(e) =>
                      onWeatherChange({ ...weather, visibilityKm: Number(e.target.value) })
                    }
                    className="sim-slider w-full"
                  />
                </div>
              </div>
            </div>
          )}

          {/* TAB 9: SETTINGS, AIRLINES, HUD REARRANGEMENT, REALISM & KEY BINDINGS */}
          {activeTab === 'settings' && (
            <div className="space-y-5">
              {/* Settings Section Header + Easy-Access Category Jump Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3">
                <div>
                  <h2 className="font-display text-base font-bold text-white flex items-center gap-2">
                    <Settings className="w-4 h-4 text-sky-400" />
                    <span>Airlines, Simulator Settings &amp; HUD Layout Manager</span>
                  </h2>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Fast access to all {LIVERY_LIST.length} airline liveries, map sources, hitboxes, controls, HUD rearrangement, and keybinds.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={toggleFullscreen}
                    className="flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800"
                  >
                    <Maximize className="w-3.5 h-3.5 text-sky-400" />
                    <span>Toggle Fullscreen</span>
                  </button>
                </div>
              </div>

              {/* Easy-Access Settings Category Quick-Filter Bar */}
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    ['all', 'All Settings'],
                    ['airlines', `Airlines (${LIVERY_LIST.length})`],
                    ['world', 'World, Map & Audio'],
                    ['realism', 'Realism & Controls'],
                    ['hud', 'HUD Rearrangement'],
                    ['keybinds', 'Keyboard Keybinds'],
                  ] as const
                ).map(([secId, label]) => (
                  <button
                    key={secId}
                    onClick={() => setSettingsSection(secId)}
                    className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                      settingsSection === secId
                        ? 'border-sky-400 bg-sky-500 text-slate-950'
                        : 'border-slate-800 bg-slate-900/80 text-slate-300 hover:border-slate-600 hover:text-white'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {/* 22-AIRLINE LIVERY SELECTOR (Authentic Real-World-Inspired Liveries, SouthEast Air Default) */}
              {(settingsSection === 'all' || settingsSection === 'airlines') && (
                <div
                  data-tour="settings-airlines"
                  className="rounded-xl border border-slate-800 bg-slate-900/75 p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-xs font-semibold uppercase tracking-wider text-sky-400 flex items-center gap-1.5">
                        <Palette className="w-3.5 h-3.5" />
                        <span>Airline Livery Fleet ({LIVERY_LIST.length} Airlines)</span>
                      </h3>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        Active:{' '}
                        <span className="font-semibold text-white">
                          {(LIVERIES[liveryId] || LIVERIES['southeast-air']).airline}
                        </span>{' '}
                        · Painted live onto both fuselage sides, tail fin, engines &amp; winglets with passenger &amp; cockpit windows.
                      </p>
                    </div>
                    <button
                      onClick={() => onLiveryChange('southeast-air')}
                      className="rounded border border-sky-500/40 bg-sky-500/10 px-2.5 py-1 text-[11px] font-semibold text-sky-300 hover:bg-sky-500/20"
                    >
                      Reset Default (SouthEast Air)
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-4 gap-2 max-h-[300px] overflow-y-auto pr-1">
                    {LIVERY_LIST.map((liv) => {
                      const active = liveryId === liv.id;
                      return (
                        <button
                          key={liv.id}
                          onClick={() => onLiveryChange(liv.id)}
                          className={`flex items-center gap-2.5 rounded-lg border p-2.5 text-left transition-all ${
                            active
                              ? 'border-sky-400 bg-sky-500/15 shadow-lg shadow-sky-950/40'
                              : 'border-slate-800 bg-slate-950/75 hover:border-slate-600 hover:bg-slate-900'
                          }`}
                        >
                          {/* Miniature fuselage + tail livery swatch */}
                          <div className="flex h-9 w-12 shrink-0 overflow-hidden rounded-md border border-slate-700">
                            <div className="flex-1 flex flex-col">
                              <div className="flex-1" style={{ backgroundColor: liv.fuselageTop }} />
                              <div className="h-1.5" style={{ backgroundColor: liv.accentStripe }} />
                              <div className="h-2.5" style={{ backgroundColor: liv.fuselageBottom }} />
                            </div>
                            <div
                              className="w-3.5 flex flex-col"
                              style={{ backgroundColor: liv.tailPrimary }}
                            >
                              <div
                                className="h-2.5 w-full mt-auto"
                                style={{ backgroundColor: liv.tailAccent }}
                              />
                            </div>
                          </div>

                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-1">
                              <span className="text-xs font-bold text-white truncate">
                                {liv.airline}
                              </span>
                              {liv.id === 'southeast-air' && (
                                <span className="rounded bg-blue-500/25 px-1 py-0.5 font-mono-num text-[9px] font-bold text-blue-300 shrink-0">
                                  DEFAULT
                                </span>
                              )}
                            </div>
                            <div className="text-[10px] text-slate-400 truncate">
                              {liv.tagline || liv.name}
                            </div>
                            <div className="font-mono-num text-[9px] text-sky-400/90 mt-0.5">
                              {liv.registration}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {(settingsSection === 'all' ||
                settingsSection === 'world' ||
                settingsSection === 'realism' ||
                settingsSection === 'hud') && (
              <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
                {/* COLUMN 1: WORLD, MAP, GRAPHICS & AUDIO */}
                {(settingsSection === 'all' || settingsSection === 'world') && (
                <div
                  data-tour="settings-world"
                  className={settingsSection === 'world' ? 'xl:col-span-12 space-y-4' : 'xl:col-span-4 space-y-4'}
                >
                  <div className="rounded-xl border border-slate-800 bg-slate-900/75 p-4 space-y-3">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-emerald-400 flex items-center gap-1.5">
                      <Globe className="w-3.5 h-3.5" />
                      <span>3D World Map Engine</span>
                    </h3>
                    <div className="rounded-lg border border-emerald-400/50 bg-emerald-500/15 p-3 text-left text-xs text-white">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold">Google Earth 3D Satellite</span>
                        <span className="rounded bg-emerald-400/20 border border-emerald-400/40 px-1.5 py-0.5 font-mono-num text-[9px] font-bold text-emerald-300">
                          PERMANENT DEFAULT
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-300 mt-1">
                        Photorealistic 3D satellite Earth enabled worldwide across the entire simulator.
                      </div>
                    </div>

                    {onOpenRewards && (
                      <button
                        type="button"
                        onClick={onOpenRewards}
                        className="w-full flex items-center justify-between rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs font-semibold text-amber-200 hover:bg-amber-500/20 transition-colors"
                      >
                        <span className="flex items-center gap-1.5">
                          <Award className="w-3.5 h-3.5 text-amber-400" />
                          <span>yMax Rewards &amp; Sponsorship Program</span>
                        </span>
                        <span className="font-mono-num text-[10px] text-amber-300">
                          {dlcState.advancedModeUnlocked ? 'ADV UNLOCKED' : 'VIEW'}
                        </span>
                      </button>
                    )}

                    <div className="pt-2 border-t border-slate-800 space-y-2.5 text-xs">
                      <div>
                        <div className="flex justify-between mb-1">
                          <span className="text-slate-300">Graphics Quality</span>
                          <span className="font-mono-num uppercase text-sky-400">
                            {settings.graphicsQuality}
                          </span>
                        </div>
                        <div className="grid grid-cols-4 gap-1.5">
                          {(['low', 'medium', 'high', 'ultra'] as const).map((q) => (
                            <button
                              key={q}
                              onClick={() => onSettingsChange({ graphicsQuality: q })}
                              className={`rounded border py-1 text-[11px] font-semibold uppercase ${
                                settings.graphicsQuality === q
                                  ? 'border-sky-500 bg-sky-500 text-slate-950'
                                  : 'border-slate-800 bg-slate-950 text-slate-300 hover:bg-slate-800'
                              }`}
                            >
                              {q}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div>
                        <div className="flex justify-between mb-1">
                          <span className="text-slate-300">Volumetric Cloud Density</span>
                          <span className="font-mono-num text-sky-400">
                            {Math.round(settings.cloudDensity * 100)}%
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={150}
                          value={Math.round(settings.cloudDensity * 100)}
                          onChange={(e) =>
                            onSettingsChange({ cloudDensity: Number(e.target.value) / 100 })
                          }
                          className="sim-slider w-full"
                        />
                      </div>

                      <div>
                        <div className="flex justify-between mb-1">
                          <span className="text-slate-300">3D City Building Density</span>
                          <span className="font-mono-num uppercase text-sky-400">
                            {settings.buildingDensity}
                          </span>
                        </div>
                        <div className="grid grid-cols-3 gap-1.5">
                          {(['low', 'normal', 'high'] as const).map((d) => (
                            <button
                              key={d}
                              onClick={() => onSettingsChange({ buildingDensity: d })}
                              className={`rounded border py-1 text-[11px] font-semibold uppercase ${
                                settings.buildingDensity === d
                                  ? 'border-sky-500 bg-sky-500/20 text-sky-200'
                                  : 'border-slate-800 bg-slate-950 text-slate-400 hover:text-white'
                              }`}
                            >
                              {d}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div>
                        <div className="flex justify-between mb-1">
                          <span className="text-slate-300">Measurement Units</span>
                          <span className="font-mono-num uppercase text-sky-400">
                            {settings.unitSystem}
                          </span>
                        </div>
                        <div className="grid grid-cols-2 gap-1.5">
                          {(
                            [
                              ['aviation', 'Aviation (KT / FT / NM)'],
                              ['metric', 'Metric (KM/H / M)'],
                            ] as const
                          ).map(([u, lbl]) => (
                            <button
                              key={u}
                              onClick={() => onSettingsChange({ unitSystem: u })}
                              className={`rounded border py-1 text-[11px] font-medium ${
                                settings.unitSystem === u
                                  ? 'border-sky-500 bg-sky-500/20 text-white'
                                  : 'border-slate-800 bg-slate-950 text-slate-400'
                              }`}
                            >
                              {lbl}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="pt-1 border-t border-slate-800">
                        <div className="flex justify-between mb-1">
                          <span className="text-slate-300">Engine, GPWS &amp; PA Volume</span>
                          <span className="font-mono-num text-sky-400">
                            {settings.audioEnabled ? `${Math.round(settings.audioVolume * 100)}%` : 'MUTED'}
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={100}
                          value={Math.round(settings.audioVolume * 100)}
                          onChange={(e) =>
                            onSettingsChange({
                              audioVolume: Number(e.target.value) / 100,
                              audioEnabled: Number(e.target.value) > 0,
                            })
                          }
                          className="sim-slider w-full"
                        />
                      </div>
                    </div>
                  </div>
                </div>
                )}

                {/* COLUMN 2: REALISM, COLLISIONS, CONTROLS & CAMERA */}
                {(settingsSection === 'all' || settingsSection === 'realism') && (
                <div
                  data-tour="settings-realism"
                  className={settingsSection === 'realism' ? 'xl:col-span-12 space-y-4' : 'xl:col-span-4 space-y-4'}
                >
                  <div className="rounded-xl border border-slate-800 bg-slate-900/75 p-4 space-y-3 text-xs">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-emerald-400 flex items-center gap-1.5">
                      <ShieldAlert className="w-3.5 h-3.5" />
                      <span>Realism, Hitboxes &amp; Systems</span>
                    </h3>

                    <div className="grid grid-cols-2 gap-2">
                      <button
                        onClick={() =>
                          onSettingsChange({
                            crashDetectionEnabled: !settings.crashDetectionEnabled,
                          })
                        }
                        className={`rounded-lg border px-2.5 py-2 font-medium text-left ${
                          settings.crashDetectionEnabled
                            ? 'border-emerald-500/60 bg-emerald-500/15 text-white'
                            : 'border-slate-800 bg-slate-950 text-slate-400'
                        }`}
                      >
                        <div className="text-[10px] text-slate-400">Crash Physics</div>
                        <div className="font-semibold">
                          {settings.crashDetectionEnabled ? 'Realistic ON' : 'OFF'}
                        </div>
                      </button>

                      <button
                        onClick={() =>
                          onSettingsChange({
                            buildingCollisionsEnabled: !settings.buildingCollisionsEnabled,
                          })
                        }
                        className={`rounded-lg border px-2.5 py-2 font-medium text-left ${
                          settings.buildingCollisionsEnabled
                            ? 'border-emerald-500/60 bg-emerald-500/15 text-white'
                            : 'border-slate-800 bg-slate-950 text-slate-400'
                        }`}
                      >
                        <div className="text-[10px] text-slate-400">3D Building Hitboxes</div>
                        <div className="font-semibold">
                          {settings.buildingCollisionsEnabled ? 'Solid ON' : 'Ghost OFF'}
                        </div>
                      </button>

                      <button
                        onClick={() =>
                          onSettingsChange({
                            aircraftCollisionsEnabled: !settings.aircraftCollisionsEnabled,
                          })
                        }
                        className={`rounded-lg border px-2.5 py-2 font-medium text-left ${
                          settings.aircraftCollisionsEnabled
                            ? 'border-emerald-500/60 bg-emerald-500/15 text-white'
                            : 'border-slate-800 bg-slate-950 text-slate-400'
                        }`}
                      >
                        <div className="text-[10px] text-slate-400">Plane Hitboxes</div>
                        <div className="font-semibold">
                          {settings.aircraftCollisionsEnabled ? 'Solid ON' : 'OFF'}
                        </div>
                      </button>

                      <button
                        onClick={() =>
                          onSettingsChange({
                            showMultiplayerLabels: !settings.showMultiplayerLabels,
                          })
                        }
                        className={`rounded-lg border px-2.5 py-2 font-medium text-left ${
                          settings.showMultiplayerLabels
                            ? 'border-sky-500/60 bg-sky-500/15 text-white'
                            : 'border-slate-800 bg-slate-950 text-slate-400'
                        }`}
                      >
                        <div className="text-[10px] text-slate-400">Pilot Nameplates</div>
                        <div className="font-semibold">
                          {settings.showMultiplayerLabels ? 'Visible' : 'Hidden'}
                        </div>
                      </button>

                      <button
                        onClick={() =>
                          onSettingsChange({
                            voiceCalloutsEnabled: !settings.voiceCalloutsEnabled,
                          })
                        }
                        className={`rounded-lg border px-2.5 py-2 font-medium text-left ${
                          settings.voiceCalloutsEnabled
                            ? 'border-sky-500/60 bg-sky-500/15 text-white'
                            : 'border-slate-800 bg-slate-950 text-slate-400'
                        }`}
                      >
                        <div className="text-[10px] text-slate-400">V-Speed &amp; GPWS Voice</div>
                        <div className="font-semibold">
                          {settings.voiceCalloutsEnabled ? 'Enabled' : 'Muted'}
                        </div>
                      </button>

                      <button
                        onClick={() =>
                          onSettingsChange({ warningsEnabled: !settings.warningsEnabled })
                        }
                        className={`rounded-lg border px-2.5 py-2 font-medium text-left ${
                          settings.warningsEnabled
                            ? 'border-sky-500/60 bg-sky-500/15 text-white'
                            : 'border-slate-800 bg-slate-950 text-slate-400'
                        }`}
                      >
                        <div className="text-[10px] text-slate-400">Cockpit Warnings</div>
                        <div className="font-semibold">
                          {settings.warningsEnabled ? 'Active' : 'Off'}
                        </div>
                      </button>

                      <button
                        onClick={() =>
                          onSettingsChange({ aiTrafficEnabled: !settings.aiTrafficEnabled })
                        }
                        className={`rounded-lg border px-2.5 py-2 font-medium text-left ${
                          settings.aiTrafficEnabled
                            ? 'border-sky-500/60 bg-sky-500/15 text-white'
                            : 'border-slate-800 bg-slate-950 text-slate-400'
                        }`}
                      >
                        <div className="text-[10px] text-slate-400">AI Airliner Traffic</div>
                        <div className="font-semibold">
                          {settings.aiTrafficEnabled ? 'Active' : 'Off'}
                        </div>
                      </button>

                      <button
                        onClick={() =>
                          onSettingsChange({ showTouchControls: !settings.showTouchControls })
                        }
                        className={`rounded-lg border px-2.5 py-2 font-medium text-left ${
                          settings.showTouchControls
                            ? 'border-amber-500/70 bg-amber-500/15 text-amber-200'
                            : 'border-slate-800 bg-slate-950 text-slate-400'
                        }`}
                      >
                        <div className="text-[10px] text-slate-400">Touchscreen Mode</div>
                        <div className="font-semibold">
                          {settings.showTouchControls ? 'ON (Full Touch)' : 'OFF (Default)'}
                        </div>
                      </button>
                    </div>

                    <div className="pt-2 border-t border-slate-800 space-y-2.5">
                      <h4 className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                        <Sliders className="w-3 h-3 text-sky-400" />
                        <span>Flight Feel &amp; Camera Tuning</span>
                      </h4>

                      <div>
                        <div className="flex justify-between mb-0.5">
                          <span className="text-slate-300">Pitch &amp; Roll Sensitivity</span>
                          <span className="font-mono-num text-sky-400">
                            {Math.round(settings.controlSensitivity * 100)}%
                          </span>
                        </div>
                        <input
                          type="range"
                          min={50}
                          max={160}
                          value={Math.round(settings.controlSensitivity * 100)}
                          onChange={(e) =>
                            onSettingsChange({ controlSensitivity: Number(e.target.value) / 100 })
                          }
                          className="sim-slider w-full"
                        />
                      </div>

                      <div>
                        <div className="flex justify-between mb-0.5">
                          <span className="text-slate-300">Rudder Steering Sensitivity</span>
                          <span className="font-mono-num text-sky-400">
                            {Math.round(settings.rudderSensitivity * 100)}%
                          </span>
                        </div>
                        <input
                          type="range"
                          min={50}
                          max={160}
                          value={Math.round(settings.rudderSensitivity * 100)}
                          onChange={(e) =>
                            onSettingsChange({ rudderSensitivity: Number(e.target.value) / 100 })
                          }
                          className="sim-slider w-full"
                        />
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <div className="flex justify-between mb-0.5">
                            <span className="text-slate-300">Chase Dist</span>
                            <span className="font-mono-num text-sky-400">
                              {settings.cameraDistance}m
                            </span>
                          </div>
                          <input
                            type="range"
                            min={24}
                            max={110}
                            value={settings.cameraDistance}
                            onChange={(e) =>
                              onSettingsChange({ cameraDistance: Number(e.target.value) })
                            }
                            className="sim-slider w-full"
                          />
                        </div>
                        <div>
                          <div className="flex justify-between mb-0.5">
                            <span className="text-slate-300">Chase Height</span>
                            <span className="font-mono-num text-sky-400">
                              {settings.cameraHeight.toFixed(1)}m
                            </span>
                          </div>
                          <input
                            type="range"
                            min={2}
                            max={22}
                            step={0.5}
                            value={settings.cameraHeight}
                            onChange={(e) =>
                              onSettingsChange({ cameraHeight: Number(e.target.value) })
                            }
                            className="sim-slider w-full"
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
                )}

                {/* COLUMN 3: HUD REARRANGEMENT SYSTEM */}
                {(settingsSection === 'all' || settingsSection === 'hud') && (
                <div
                  data-tour="settings-hud-layout"
                  className={settingsSection === 'hud' ? 'xl:col-span-12 space-y-4' : 'xl:col-span-4 space-y-4'}
                >
                  <div className="rounded-xl border border-slate-800 bg-slate-900/75 p-4 space-y-3 text-xs">
                    <div className="flex items-center justify-between">
                      <h3 className="text-xs font-semibold uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
                        <Layout className="w-3.5 h-3.5" />
                        <span>HUD Rearrangement System</span>
                      </h3>
                      <button
                        onClick={() =>
                          onSettingsChange({
                            hudLayout: {
                              ...DEFAULT_HUD_LAYOUT_RESET,
                              topBarOrder: [...DEFAULT_TOP_BAR_ORDER],
                              hiddenTopBarActions: [],
                            },
                          })
                        }
                        className="rounded border border-slate-700 px-2 py-0.5 text-[10px] text-slate-300 hover:bg-slate-800"
                      >
                        Reset Layout
                      </button>
                    </div>

                    {/* UI Style Selector: New UI (Default) vs Old UI (Classic) */}
                    <div className="rounded-xl border border-slate-800 bg-slate-950/80 p-3 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <div className="text-xs font-bold text-white">Interface Style</div>
                        <span className="rounded bg-sky-500/20 px-1.5 py-0.5 font-mono-num text-[9px] font-bold text-sky-300">
                          {settings.uiStyle === 'old' ? 'OLD UI' : 'NEW UI'}
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => onSettingsChange({ uiStyle: 'new' })}
                          className={`rounded-lg border p-2 text-left transition-colors ${
                            settings.uiStyle !== 'old'
                              ? 'border-sky-400 bg-sky-500/20 text-white'
                              : 'border-slate-800 bg-slate-900/70 text-slate-300 hover:border-slate-700'
                          }`}
                        >
                          <div className="text-xs font-bold">New UI (Default)</div>
                          <div className="text-[10px] text-slate-400 mt-0.5">
                            Modern glass flight deck &amp; sleek dock
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onSettingsChange({ uiStyle: 'old', liquidGlassUi: false })
                          }
                          className={`rounded-lg border p-2 text-left transition-colors ${
                            settings.uiStyle === 'old'
                              ? 'border-amber-400 bg-amber-500/20 text-white'
                              : 'border-slate-800 bg-slate-900/70 text-slate-300 hover:border-slate-700'
                          }`}
                        >
                          <div className="text-xs font-bold">Old UI (Classic)</div>
                          <div className="text-[10px] text-slate-400 mt-0.5">
                            Solid classic slate panels &amp; crisp borders
                          </div>
                        </button>
                      </div>
                    </div>

                    {/* Liquid Glass UI Theme Toggle */}
                    <button
                      type="button"
                      onClick={() =>
                        onSettingsChange({
                          uiStyle: 'new',
                          liquidGlassUi: !settings.liquidGlassUi,
                        })
                      }
                      className={`w-full flex items-center justify-between gap-3 rounded-xl border p-3 text-left transition-all ${
                        settings.uiStyle !== 'old' && settings.liquidGlassUi
                          ? 'border-cyan-400/75 bg-gradient-to-r from-cyan-500/20 via-sky-500/15 to-indigo-500/20 text-white shadow-[0_0_20px_rgba(56,189,248,0.2)]'
                          : 'border-slate-800 bg-slate-950/80 text-slate-300 hover:border-slate-700'
                      }`}
                    >
                      <div>
                        <div className="text-xs font-bold text-white flex items-center gap-1.5">
                          <span>Liquid Glass UI</span>
                          <span className="rounded bg-cyan-400/20 px-1.5 py-0.5 font-mono-num text-[9px] font-bold text-cyan-300">
                            STYLE
                          </span>
                        </div>
                        <div className="text-[10px] text-slate-400 mt-0.5">
                          Frosted specular glass HUD, menus &amp; luminous refraction
                        </div>
                      </div>
                      <span
                        className={`rounded-md px-2.5 py-1 font-mono-num text-[10px] font-bold shrink-0 ${
                          settings.uiStyle !== 'old' && settings.liquidGlassUi
                            ? 'bg-cyan-400 text-slate-950'
                            : 'bg-slate-800 text-slate-400'
                        }`}
                      >
                        {settings.uiStyle !== 'old' && settings.liquidGlassUi ? 'ON' : 'OFF'}
                      </span>
                    </button>

                    {/* Avionics & GS Corner Position */}
                    <div>
                      <div className="text-[11px] text-slate-400 mb-1">
                        Avionics &amp; GS Compass Position
                      </div>
                      <div className="grid grid-cols-3 gap-1.5">
                        {(['left', 'center', 'right'] as const).map((pos) => (
                          <button
                            key={pos}
                            onClick={() =>
                              onSettingsChange({
                                hudLayout: { ...settings.hudLayout, avionicsPosition: pos },
                              })
                            }
                            className={`rounded border py-1.5 text-[11px] font-semibold capitalize ${
                              settings.hudLayout.avionicsPosition === pos
                                ? 'border-sky-500 bg-sky-500 text-slate-950'
                                : 'border-slate-800 bg-slate-950 text-slate-300 hover:bg-slate-800'
                            }`}
                          >
                            Bottom {pos}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* HUD Scale */}
                    <div>
                      <div className="text-[11px] text-slate-400 mb-1">HUD Scale</div>
                      <div className="grid grid-cols-3 gap-1.5">
                        {(['compact', 'standard', 'large'] as const).map((sc) => (
                          <button
                            key={sc}
                            onClick={() =>
                              onSettingsChange({
                                hudLayout: { ...settings.hudLayout, hudScale: sc },
                              })
                            }
                            className={`rounded border py-1 text-[11px] font-semibold capitalize ${
                              settings.hudLayout.hudScale === sc
                                ? 'border-sky-500 bg-sky-500/20 text-sky-200'
                                : 'border-slate-800 bg-slate-950 text-slate-400'
                            }`}
                          >
                            {sc}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Telemetry Readout Toggles */}
                    <div>
                      <div className="text-[11px] text-slate-400 mb-1">
                        Top Bar Telemetry Fields
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {(
                          [
                            ['showTelemetryIas', 'IAS'],
                            ['showTelemetryGs', 'GS'],
                            ['showTelemetryAlt', 'ALT'],
                            ['showTelemetryHdg', 'HDG'],
                            ['showTelemetryVs', 'VS'],
                            ['showTelemetryThr', 'THR'],
                            ['showTelemetryFuel', 'FUEL'],
                            ['showTelemetryFps', 'FPS'],
                          ] as Array<[keyof HudLayoutConfig, string]>
                        ).map(([key, label]) => {
                          const active = Boolean(settings.hudLayout[key]);
                          return (
                            <button
                              key={key}
                              onClick={() =>
                                onSettingsChange({
                                  hudLayout: { ...settings.hudLayout, [key]: !active },
                                })
                              }
                              className={`rounded border px-2 py-0.5 font-mono-num text-[10px] font-semibold ${
                                active
                                  ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-300'
                                  : 'border-slate-800 bg-slate-950 text-slate-500'
                              }`}
                            >
                              {label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Top Bar Button Reorder & Visibility */}
                    <div>
                      <div className="text-[11px] text-slate-400 mb-1">
                        Rearrange &amp; Toggle Top Bar Buttons (Left → Right)
                      </div>
                      <div className="max-h-44 overflow-y-auto space-y-1 pr-1">
                        {settings.hudLayout.topBarOrder.map((actionId, idx) => {
                          const isHidden = settings.hudLayout.hiddenTopBarActions.includes(actionId);
                          const moveAction = (dir: -1 | 1) => {
                            const nextOrder = [...settings.hudLayout.topBarOrder];
                            const target = idx + dir;
                            if (target < 0 || target >= nextOrder.length) return;
                            [nextOrder[idx], nextOrder[target]] = [
                              nextOrder[target],
                              nextOrder[idx],
                            ];
                            onSettingsChange({
                              hudLayout: { ...settings.hudLayout, topBarOrder: nextOrder },
                            });
                          };
                          const toggleVisible = () => {
                            const nextHidden = isHidden
                              ? settings.hudLayout.hiddenTopBarActions.filter(
                                  (a) => a !== actionId
                                )
                              : [...settings.hudLayout.hiddenTopBarActions, actionId];
                            onSettingsChange({
                              hudLayout: {
                                ...settings.hudLayout,
                                hiddenTopBarActions: nextHidden,
                              },
                            });
                          };
                          return (
                            <div
                              key={actionId}
                              className={`flex items-center justify-between rounded border px-2 py-1 ${
                                isHidden
                                  ? 'border-slate-800/60 bg-slate-950/40 text-slate-500'
                                  : 'border-slate-800 bg-slate-950 text-slate-200'
                              }`}
                            >
                              <span className="font-medium text-[11px]">
                                <span className="font-mono-num text-[10px] text-slate-500 mr-1.5">
                                  {idx + 1}.
                                </span>
                                {TOP_BAR_ACTION_LABELS[actionId]}
                              </span>
                              <div className="flex items-center gap-1">
                                <button
                                  onClick={() => moveAction(-1)}
                                  disabled={idx === 0}
                                  className="rounded bg-slate-800 p-1 text-slate-300 hover:bg-slate-700 disabled:opacity-30"
                                  title="Move Left"
                                >
                                  <ArrowLeft className="w-3 h-3" />
                                </button>
                                <button
                                  onClick={() => moveAction(1)}
                                  disabled={idx === settings.hudLayout.topBarOrder.length - 1}
                                  className="rounded bg-slate-800 p-1 text-slate-300 hover:bg-slate-700 disabled:opacity-30"
                                  title="Move Right"
                                >
                                  <ArrowRight className="w-3 h-3" />
                                </button>
                                <button
                                  onClick={toggleVisible}
                                  className={`rounded p-1 ${
                                    isHidden
                                      ? 'bg-slate-900 text-slate-500 hover:text-white'
                                      : 'bg-sky-500/20 text-sky-300 hover:bg-sky-500/30'
                                  }`}
                                  title={isHidden ? 'Show Button' : 'Hide Button'}
                                >
                                  {isHidden ? (
                                    <EyeOff className="w-3 h-3" />
                                  ) : (
                                    <Eye className="w-3 h-3" />
                                  )}
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                </div>
                )}
              </div>
              )}

              {/* BOTTOM ROW: CONFIGURABLE KEYBOARD CONTROLS */}
              {(settingsSection === 'all' || settingsSection === 'keybinds') && (
              <div
                data-tour="settings-keybinds"
                className="rounded-xl border border-slate-800 bg-slate-900/75 p-4 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-sky-400 flex items-center gap-2">
                    <Keyboard className="w-4 h-4" />
                    <span>Configurable Keyboard Controls</span>
                  </h3>
                  <button
                    onClick={() => onSettingsChange({ keyBindings: { ...DEFAULT_KEY_BINDINGS } })}
                    className="rounded border border-slate-700 px-2.5 py-1 text-[11px] text-slate-300 hover:bg-slate-800"
                  >
                    Reset Keybinds
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 text-xs">
                  {(
                    [
                      ['pitchUp', 'Pitch Nose Up'],
                      ['pitchDown', 'Pitch Nose Down'],
                      ['rollLeft', 'Roll Left (Bank)'],
                      ['rollRight', 'Roll Right (Bank)'],
                      ['throttleDown', 'Decrease Throttle'],
                      ['throttleUp', 'Increase Throttle'],
                      ['rudderLeft', 'Rudder Left (Yaw)'],
                      ['rudderRight', 'Rudder Right (Yaw)'],
                      ['toggleGear', 'Toggle Landing Gear'],
                      ['flapsExtend', 'Extend Flaps (+Shift)'],
                      ['wheelBrakes', 'Hold Wheel Brakes'],
                      ['parkingBrake', 'Parking Brake'],
                      ['cycleCamera', 'Cycle Camera Views'],
                      ['cockpitCamera', 'Cockpit Camera'],
                      ['pauseSim', 'Pause Simulator'],
                      ['resetAircraft', 'Reset Aircraft'],
                    ] as Array<[keyof KeyBindings, string]>
                  ).map(([field, label]) => {
                    const isListening = listeningBindingKey === field;
                    return (
                      <div
                        key={field}
                        className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-950/75 px-3 py-2"
                      >
                        <span className="text-slate-300 truncate mr-2">{label}</span>
                        <button
                          onClick={() => setListeningBindingKey(isListening ? null : field)}
                          className={`rounded px-2.5 py-1 font-mono-num text-xs font-bold shrink-0 ${
                            isListening
                              ? 'bg-amber-500 text-slate-950'
                              : 'bg-slate-800 text-sky-300 hover:bg-slate-700'
                          }`}
                        >
                          {isListening
                            ? 'Press Key...'
                            : formatKeyCodeLabel(settings.keyBindings[field])}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
