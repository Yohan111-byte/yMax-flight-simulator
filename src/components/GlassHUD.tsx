import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  ChevronDown,
  ChevronUp,
  Cloud,
  CloudLightning,
  CloudRain,
  Coins,
  Compass,
  FastForward,
  Flame,
  Gauge,
  Globe,
  History,
  Home,
  Image as ImageIcon,
  Layers,
  Lock,
  Map as MapIcon,
  Megaphone,
  Menu,
  MessageSquare,
  Moon,
  Plane,
  PlaneLanding,
  Power,
  Radio,
  RotateCcw,
  Route,
  Settings,
  ShoppingBag,
  SlidersHorizontal,
  Snowflake,
  Sparkles,
  Sun,
  Sunrise,
  Sunset,
  Volume2,
  VolumeX,
  Wind,
  Wrench,
} from 'lucide-react';
import {
  ActiveWarning,
  AircraftId,
  AirportData,
  AutopilotState,
  CameraMode,
  ControlInputs,
  FlightPlan,
  FlightState,
  LandingGrade,
  LandingReport,
  NearbyGateInfo,
  OverheadSystemsState,
  PilotFlightMode,
  PilotProgressionState,
  SharedFlightRecord,
  SimSettings,
  TerrainProvider,
  WeatherState,
} from '../types/flight';
import { FLAP_DETENTS } from '../sim/physics';
import { METERS_TO_FEET, WORLD_AIRPORTS, haversineNm, initialBearingDeg } from '../data/airports';
import { AIRCRAFT_FLEET, AIRCRAFT_PROGRESSION_ORDER } from '../data/worldData';
import { AvionicsDisplay } from './AvionicsDisplay';
import { FlightToolTab } from './FlightToolsPanel';
import { ClipWingMascot } from './SimClippyBot';
import { DlcRewardsState, isAircraftUnlocked } from '../data/dlcRewards';
import { getLandingGrade, getLandingGradeColor, getLevelInfoForXp } from '../data/progression';
import { ProgressionHubTab } from './ProgressionHubModal';
import { CabinLayoutMeta } from '../sim/aircraftCabin';

export type MenuTabId =
  | 'home'
  | 'airports'
  | 'aircraft'
  | 'map'
  | 'planner'
  | 'career'
  | 'weather'
  | 'missions'
  | 'multiplayer'
  | 'settings';

interface GlassHUDProps {
  aircraftId: AircraftId;
  state: FlightState;
  inputs: ControlInputs;
  autopilot: AutopilotState;
  flightPlan: FlightPlan | null;
  overhead: OverheadSystemsState;
  weather: WeatherState;
  settings: SimSettings;
  warnings: ActiveWarning[];
  fps: number;
  cameraMode: CameraMode;
  dockCollapsed: boolean;
  showOverhead: boolean;
  showAtc: boolean;
  showGps: boolean;
  showChat: boolean;
  showClippy: boolean;
  replayActive: boolean;
  simRate: 1 | 2 | 4;
  smokeEnabled: boolean;
  onlinePilotsCount: number;
  landingReport: LandingReport | null;
  crashBreakupActive: boolean;
  cabinPaToast: { title: string; text: string } | null;
  sonicBoomBanner?: boolean;
  dlcState: DlcRewardsState;
  progression?: PilotProgressionState;
  landingRewardSummary?: {
    moneyEarned: number;
    xpEarned: number;
    grade: LandingGrade;
    moneyBreakdown: Array<{ label: string; amount: number }>;
    xpBreakdown: Array<{ label: string; amount: number }>;
    leveledUpTo?: number | null;
  } | null;
  cabinLayout?: CabinLayoutMeta | null;
  activeCabinDeck?: 1 | 2;
  photoModeActive: boolean;
  onDismissLandingReport: () => void;
  onAircraftChange: (id: AircraftId) => void;
  onOpenProgressionHub?: (tab: ProgressionHubTab) => void;
  onConcordeTurboChange?: (active: boolean) => void;
  onTerrainProviderChange: (provider: TerrainProvider) => void;
  onChangeCabinDeck?: (deck: 1 | 2) => void;
  onCycleTimeOfDay: () => void;
  onCycleWeather: () => void;
  onJumpFinalApproach: () => void;
  onQuickCityJump: (icao: string) => void;
  onEngageToga: () => void;
  onCycleSimRate: () => void;
  onToggleSmoke: () => void;
  onLevelWings: () => void;
  onToggleDock: () => void;
  onToggleOverhead: () => void;
  onToggleAtc: () => void;
  onToggleGps: () => void;
  onToggleChat: () => void;
  onToggleClippy: () => void;
  onToggleReplay: () => void;
  onResetAircraft: () => void;
  onOpenMenu: (tab?: MenuTabId) => void;
  onCameraModeChange: (mode: CameraMode) => void;
  onThrottleChange: (val: number) => void;
  onFlapsChange: (idx: number) => void;
  onToggleGear: () => void;
  onToggleReverse: () => void;
  onToggleParkingBrake: () => void;
  onToggleAudio: () => void;
  onToggleAvionics: () => void;
  onToggleBaroStd: () => void;
  onToggleVoiceCallouts: () => void;
  onToggleLiquidGlass: () => void;
  onToggleUiStyle: () => void;
  onAdjustPitchTrim: (delta: number) => void;
  onResetPitchTrim: () => void;
  onSelectGpsDestination: (airport: AirportData | null) => void;
  onOpenToolsTab: (tab: FlightToolTab) => void;
  onTogglePhotoMode: () => void;
  onCaptureScreenshot: () => void;
  onOpenHomeScreen: () => void;
  onOpenTour: () => void;
  onUpdateAutopilot: (patch: Partial<AutopilotState>) => void;
  pilotFlightMode?: PilotFlightMode;
  activeSharedFlight?: SharedFlightRecord | null;
  nearbyGateInfo?: NearbyGateInfo | null;
  pushbackActive?: boolean;
  onToggleCabinDoor?: () => void;
  onToggleJetway?: () => void;
  onParkAtGate?: () => void;
  onToggleSeatbelt?: () => void;
  onCycleCabinLights?: () => void;
  onCallBoardingPa?: () => void;
  onTriggerPushback?: () => void;
  onWalkCabinTerminal?: () => void;
}

const QUICK_CITIES: Array<{ icao: string; label: string }> = [
  { icao: 'KSEA', label: 'Seattle' },
  { icao: 'KSFO', label: 'San Francisco' },
  { icao: 'KJFK', label: 'New York' },
  { icao: 'EGLL', label: 'London' },
  { icao: 'LFPG', label: 'Paris' },
  { icao: 'RJTT', label: 'Tokyo' },
  { icao: 'OMDB', label: 'Dubai' },
  { icao: 'YSSY', label: 'Sydney' },
];

const CAMERA_LABELS: Record<CameraMode, string> = {
  chase: 'Chase',
  cockpit: 'Cockpit',
  'pilot-eye': 'Pilot',
  cabin: 'Cabin',
  wing: 'Wing',
  flyby: 'Flyby',
  nose: 'Nose',
  gear: 'Gear',
  rear: 'Rear',
  tower: 'Tower',
  free: 'Free Orbit',
};

const PRIMARY_CAMERAS: CameraMode[] = ['chase', 'cockpit', 'pilot-eye', 'cabin', 'wing'];
const EXTRA_CAMERAS: CameraMode[] = ['flyby', 'nose', 'gear', 'rear', 'tower', 'free'];

const FOCUS_RING =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 focus-visible:ring-offset-1 focus-visible:ring-offset-slate-950';

export const GlassHUD: React.FC<GlassHUDProps> = ({
  aircraftId,
  state,
  inputs,
  autopilot,
  flightPlan,
  overhead,
  weather,
  settings,
  warnings,
  fps,
  cameraMode,
  dockCollapsed,
  showOverhead,
  showAtc,
  showGps,
  showChat,
  showClippy,
  replayActive,
  simRate,
  smokeEnabled,
  onlinePilotsCount,
  landingReport,
  crashBreakupActive,
  cabinPaToast,
  sonicBoomBanner = false,
  dlcState,
  progression,
  landingRewardSummary = null,
  cabinLayout = null,
  activeCabinDeck = 1,
  photoModeActive,
  onDismissLandingReport,
  onAircraftChange,
  onOpenProgressionHub,
  onConcordeTurboChange,
  onTerrainProviderChange: _onTerrainProviderChange,
  onChangeCabinDeck,
  onCycleTimeOfDay,
  onCycleWeather,
  onJumpFinalApproach,
  onQuickCityJump,
  onEngageToga,
  onCycleSimRate,
  onToggleSmoke,
  onLevelWings,
  onToggleDock,
  onToggleOverhead,
  onToggleAtc,
  onToggleGps,
  onToggleChat,
  onToggleClippy,
  onToggleReplay,
  onResetAircraft,
  onOpenMenu,
  onCameraModeChange,
  onThrottleChange,
  onFlapsChange,
  onToggleGear,
  onToggleReverse,
  onToggleParkingBrake,
  onToggleAudio,
  onToggleAvionics,
  onToggleBaroStd,
  onToggleVoiceCallouts,
  onToggleLiquidGlass,
  onToggleUiStyle,
  onAdjustPitchTrim,
  onResetPitchTrim,
  onSelectGpsDestination,
  onOpenToolsTab,
  onTogglePhotoMode,
  onCaptureScreenshot,
  onOpenHomeScreen,
  onOpenTour,
  onUpdateAutopilot,
  pilotFlightMode = 'free',
  activeSharedFlight = null,
  nearbyGateInfo = null,
  pushbackActive = false,
  onToggleJetway,
  onParkAtGate,
  onToggleSeatbelt,
  onCycleCabinLights,
  onCallBoardingPa,
  onTriggerPushback,
  onWalkCabinTerminal,
}) => {
  const [flightMenuOpen, setFlightMenuOpen] = useState(false);
  const [featuresMenuOpen, setFeaturesMenuOpen] = useState(false);
  const [cameraMenuOpen, setCameraMenuOpen] = useState(false);

  const headerRef = useRef<HTMLElement | null>(null);
  const cameraMenuRef = useRef<HTMLDivElement | null>(null);
  const flightBtnRef = useRef<HTMLButtonElement | null>(null);
  const toolsBtnRef = useRef<HTMLButtonElement | null>(null);

  // Close popovers cleanly on Escape or click outside for full keyboard & pointer accessibility
  useEffect(() => {
    if (!flightMenuOpen && !featuresMenuOpen && !cameraMenuOpen) return;

    const handlePointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (headerRef.current && !headerRef.current.contains(target)) {
        setFlightMenuOpen(false);
        setFeaturesMenuOpen(false);
      }
      if (cameraMenuRef.current && !cameraMenuRef.current.contains(target)) {
        setCameraMenuOpen(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (flightMenuOpen) {
          setFlightMenuOpen(false);
          flightBtnRef.current?.focus();
        }
        if (featuresMenuOpen) {
          setFeaturesMenuOpen(false);
          toolsBtnRef.current?.focus();
        }
        if (cameraMenuOpen) {
          setCameraMenuOpen(false);
        }
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [flightMenuOpen, featuresMenuOpen, cameraMenuOpen]);

  // Clean Photo Mode: hides all HUD overlays except a tiny corner capture/exit bar
  if (photoModeActive) {
    return (
      <div className="pointer-events-none fixed inset-0 z-20 flex items-end justify-end p-4">
        <div className="cockpit-panel pointer-events-auto flex items-center gap-2 rounded-xl px-3 py-2 text-xs">
          <button
            onClick={onCaptureScreenshot}
            className={`flex items-center gap-1.5 rounded-lg bg-sky-400 px-3.5 py-2 font-semibold text-slate-950 hover:bg-sky-300 transition-colors ${FOCUS_RING}`}
          >
            <ImageIcon className="w-4 h-4" aria-hidden="true" />
            Save PNG Snapshot
          </button>
          <button
            onClick={onTogglePhotoMode}
            className={`rounded-lg border border-slate-600 bg-slate-900 px-3.5 py-2 font-semibold text-slate-100 hover:bg-slate-800 transition-colors ${FOCUS_RING}`}
          >
            Exit Photo Mode
          </button>
        </div>
      </div>
    );
  }

  const altFt = Math.round(state.altitudeMeters * METERS_TO_FEET);
  const hdgDeg = Math.round(((state.headingRad * 180) / Math.PI + 360) % 360);
  const fuelPct = Math.round((state.fuelKg / state.maxFuelKg) * 100);
  const throttlePct = Math.round(inputs.throttle * 100);
  const layout = settings.hudLayout;

  const isMetric = settings.unitSystem === 'metric';
  const speedDisplay = isMetric ? Math.round(state.iasKt * 1.852) : Math.round(state.iasKt);
  const speedUnit = isMetric ? 'KMH' : 'KT';
  const altDisplay = isMetric ? Math.round(state.altitudeMeters) : altFt;
  const altUnit = isMetric ? 'M' : 'FT';

  // Destination Runway Approach Localizer & PAPI Glide Guidance Bar (< 12 NM)
  const destAirport = flightPlan
    ? WORLD_AIRPORTS.find((a) => a.icao === flightPlan.destinationIcao) || null
    : null;
  const destDistNm = destAirport
    ? haversineNm(state.lat, state.lon, destAirport.lat, destAirport.lon)
    : null;
  const destBearing = destAirport
    ? initialBearingDeg(state.lat, state.lon, destAirport.lat, destAirport.lon)
    : null;
  const showApproachGuide =
    !state.onGround && destAirport && destDistNm !== null && destDistNm <= 12 && destBearing !== null;
  const locErrDeg =
    destBearing !== null ? ((destBearing - hdgDeg + 540) % 360) - 180 : 0;
  const idealGlideAltFt =
    destAirport && destDistNm !== null
      ? destAirport.elevationFt + destDistNm * 318
      : altFt;
  const glideErrFt = altFt - idealGlideAltFt;
  const papiText =
    glideErrFt > 140 ? 'HIGH' : glideErrFt < -140 ? 'LOW' : 'ON GLIDE';

  const hour = weather.timeOfDayHours;
  const timeLabel =
    hour >= 8 && hour < 16.8
      ? 'Day'
      : hour >= 16.8 && hour < 20.2
      ? 'Sunset'
      : hour >= 20.2 || hour < 5.2
      ? 'Night'
      : 'Dawn';

  const weatherLabel =
    weather.preset === 'clear'
      ? 'Clear'
      : weather.preset === 'scattered'
      ? 'Clouds'
      : weather.preset === 'rain'
      ? 'Rain'
      : weather.preset === 'thunderstorm'
      ? 'Storm'
      : weather.preset === 'snow'
      ? 'Snow'
      : 'Fog';

  const activeFlightSubControls =
    (showAtc ? 1 : 0) +
    (showChat ? 1 : 0) +
    (smokeEnabled ? 1 : 0) +
    (replayActive ? 1 : 0) +
    (simRate > 1 ? 1 : 0);

  const isExtraCameraActive = EXTRA_CAMERAS.includes(cameraMode);

  const scaleClass =
    layout.hudScale === 'compact'
      ? 'scale-[0.94] origin-top'
      : layout.hudScale === 'large'
      ? 'scale-[1.04] origin-top'
      : '';

  const avionicsJustify =
    layout.avionicsPosition === 'center'
      ? 'justify-center'
      : layout.avionicsPosition === 'right'
      ? 'justify-end'
      : 'justify-start';

  const renderTimeIcon = (className = 'w-4 h-4') =>
    timeLabel === 'Day' ? (
      <Sun className={`${className} text-amber-300`} aria-hidden="true" />
    ) : timeLabel === 'Sunset' ? (
      <Sunset className={`${className} text-orange-400`} aria-hidden="true" />
    ) : timeLabel === 'Night' ? (
      <Moon className={`${className} text-sky-300`} aria-hidden="true" />
    ) : (
      <Sunrise className={`${className} text-amber-300`} aria-hidden="true" />
    );

  const renderWeatherIcon = (className = 'w-4 h-4') =>
    weather.preset === 'thunderstorm' ? (
      <CloudLightning className={`${className} text-amber-400`} aria-hidden="true" />
    ) : weather.preset === 'rain' ? (
      <CloudRain className={`${className} text-sky-400`} aria-hidden="true" />
    ) : weather.preset === 'snow' ? (
      <Snowflake className={`${className} text-cyan-200`} aria-hidden="true" />
    ) : (
      <Cloud className={`${className} text-sky-300`} aria-hidden="true" />
    );

  return (
    <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between p-2.5 sm:p-3.5">
      {/* REDESIGNED SINGLE-ROW ACCESSIBLE FLIGHT DECK TOP BAR */}
      <header
        ref={headerRef}
        role="banner"
        aria-label="Flight deck telemetry and controls"
        className={`cockpit-panel pointer-events-auto relative mx-auto flex w-full max-w-[1460px] items-center justify-between gap-3 rounded-lg px-3 py-2 ${scaleClass}`}
      >
        {/* ZONE 1: Brand Wordmark + Tactile Fleet Switcher */}
        <div
          data-tour="hud-brand-fleet"
          className="flex items-center gap-2.5 shrink-0"
        >
          <button
            type="button"
            onClick={onOpenHomeScreen}
            className={`group flex items-center gap-2 rounded-md px-2 py-1.5 text-left transition-colors hover:bg-white/10 whitespace-nowrap shrink-0 cursor-pointer ${FOCUS_RING}`}
            title="Return to yMax flight Home Screen"
            aria-label="yMax flight — Return to Home Screen"
          >
            <span className="flex h-7 w-7 items-center justify-center rounded-md bg-[#3b82b6] text-white transition-colors group-hover:bg-[#4e93c9]">
              <Plane className="w-4 h-4" aria-hidden="true" />
            </span>
            <span className="font-display text-sm font-bold tracking-tight text-white">
              yMax flight
            </span>
          </button>

          <div className="cockpit-bezel flex items-center gap-1.5 rounded-md px-1.5 py-1 shrink-0">
            <select
              aria-label="Select aircraft model"
              value={aircraftId}
              onChange={(e) => onAircraftChange(e.target.value as AircraftId)}
              className="rounded-sm bg-[#0f161f] border border-[#2f3c4b] px-2 py-1 font-mono-num text-[11px] font-bold text-[#9bc9ef] focus:border-[#5fa4dc] focus:outline-none cursor-pointer"
            >
              {AIRCRAFT_PROGRESSION_ORDER.map((id) => {
                const spec = AIRCRAFT_FLEET[id];
                const owned =
                  (progression?.ownedAircraft.includes(id) ?? false) ||
                  isAircraftUnlocked(id, dlcState);
                return (
                  <option key={id} value={id}>
                    {owned ? spec.shortName : `🔒 ${spec.shortName} ($${spec.price.toLocaleString()})`}
                  </option>
                );
              })}
            </select>

            {progression && onOpenProgressionHub && (
              <>
                <button
                  type="button"
                  onClick={() => onOpenProgressionHub('shop')}
                  title="Open Aircraft Shop & Hangar"
                  className="hidden sm:inline-flex items-center gap-1 rounded-sm bg-[#16202b] border border-[#303d4d] px-2 py-1 font-mono-num text-[10px] font-bold text-emerald-300 hover:border-emerald-400/60 cursor-pointer tabular-nums"
                >
                  <Coins className="w-3 h-3 text-emerald-400" />
                  <span>${progression.money.toLocaleString()}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onOpenProgressionHub('level')}
                  title={`Pilot Level ${getLevelInfoForXp(progression.xp).level} (${getLevelInfoForXp(progression.xp).rank})`}
                  className="hidden lg:inline-flex items-center gap-1 rounded-sm bg-[#16202b] border border-[#303d4d] px-2 py-1 font-mono-num text-[10px] font-bold text-[#9bc9ef] hover:border-[#5fa4dc] cursor-pointer"
                >
                  <span>LVL {getLevelInfoForXp(progression.xp).level}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onOpenProgressionHub('shop')}
                  title="Open Shop, Hangar, Missions & Leaderboards"
                  className="inline-flex items-center gap-1 rounded-sm bg-[#1d2836] border border-[#354456] px-2 py-1 font-mono-num text-[10px] font-bold text-[#d8e1ea] hover:border-[#5fa4dc] hover:text-white cursor-pointer"
                >
                  <ShoppingBag className="w-3 h-3 text-[#7fb8e8]" />
                  <span className="hidden xl:inline">SHOP</span>
                </button>
              </>
            )}

            {aircraftId === 'concorde' && (
              <button
                type="button"
                onPointerDown={() => onConcordeTurboChange?.(true)}
                onPointerUp={() => onConcordeTurboChange?.(false)}
                onPointerLeave={() => onConcordeTurboChange?.(false)}
                onPointerCancel={() => onConcordeTurboChange?.(false)}
                title="Hold SHIFT or hold this button for Concorde Turbo Mode!"
                className={`inline-flex items-center gap-1 rounded-sm px-2 py-1 font-mono-num text-[10px] font-bold tracking-wider transition-colors cursor-pointer select-none border ${
                  state.concordeTurboActive
                    ? 'border-[#5fa4dc] bg-[#3b82b6] text-white'
                    : 'border-[#3a4a5c] bg-[#1a2533] text-[#9bc9ef] hover:border-[#5fa4dc] hover:text-white'
                }`}
              >
                <Flame className="w-3 h-3" />
                <span>SHIFT TURBO</span>
              </button>
            )}
          </div>
        </div>

        {/* ZONE 2: Precision Glass Telemetry Ribbon (Unboxed, Tabular, High Contrast) */}
        <div
          data-tour="hud-telemetry"
          aria-label={`Flight telemetry: ${speedDisplay} ${speedUnit}, altitude ${altDisplay} ${altUnit}, heading ${hdgDeg} degrees, throttle ${throttlePct} percent`}
          className="hidden md:flex items-center divide-x divide-slate-700/60 font-mono-num min-w-0"
        >
          {layout.showTelemetryIas && (
            <div className="px-3 first:pl-1">
              <div className="text-[10px] leading-none font-medium tracking-wider text-slate-400">
                {state.mach >= 1.0
                  ? `M ${state.mach >= 10 ? state.mach.toFixed(1) : state.mach.toFixed(2)}`
                  : 'IAS'}
                {state.overspeed ? ' · OVR' : ''}
              </div>
              <div className="mt-0.5 flex items-baseline gap-1">
                <span
                  className={`text-sm font-bold leading-none ${
                    state.overspeed
                      ? 'text-red-400'
                      : state.mach >= 1.0
                      ? 'text-cyan-300'
                      : 'text-white'
                  }`}
                >
                  {speedDisplay.toLocaleString()}
                </span>
                <span className="text-[10px] text-slate-400">{speedUnit}</span>
              </div>
            </div>
          )}

          {layout.showTelemetryAlt && (
            <div className="px-3">
              <div className="text-[10px] leading-none font-medium tracking-wider text-slate-400">
                ALT
              </div>
              <div className="mt-0.5 flex items-baseline gap-1">
                <span className="text-sm font-bold leading-none text-white">
                  {altDisplay.toLocaleString()}
                </span>
                <span className="text-[10px] text-slate-400">{altUnit}</span>
              </div>
            </div>
          )}

          {layout.showTelemetryHdg && (
            <div className="px-3">
              <div className="text-[10px] leading-none font-medium tracking-wider text-slate-400">
                HDG
              </div>
              <div className="mt-0.5 text-sm font-bold leading-none text-sky-300">
                {hdgDeg.toString().padStart(3, '0')}°
              </div>
            </div>
          )}

          {layout.showTelemetryThr && (
            <div className="px-3">
              <div className="flex items-center justify-between gap-2 text-[10px] leading-none font-medium tracking-wider text-slate-400">
                <span>THR</span>
                <span className="font-bold text-emerald-300">{throttlePct}%</span>
              </div>
              <div
                className="mt-1.5 h-1.5 w-14 overflow-hidden rounded-sm bg-slate-800"
                aria-hidden="true"
              >
                <div
                  className={`h-full rounded-sm transition-all duration-100 ${
                    throttlePct >= 95
                      ? 'bg-amber-400'
                      : throttlePct >= 40
                      ? 'bg-[#3b82b6]'
                      : 'bg-sky-300'
                  }`}
                  style={{ width: `${Math.max(2, throttlePct)}%` }}
                />
              </div>
            </div>
          )}

          {layout.showTelemetryFuel && (
            <div className="hidden xl:block px-3">
              <div className="text-[10px] leading-none font-medium tracking-wider text-slate-400">
                FUEL {fuelPct < 15 ? '· LOW' : ''}
              </div>
              <div
                className={`mt-0.5 text-sm font-bold leading-none ${
                  fuelPct < 15 ? 'text-red-400' : 'text-amber-300'
                }`}
              >
                {fuelPct}%
              </div>
            </div>
          )}

          {layout.showTelemetryFps && (
            <div className="hidden 2xl:flex items-center gap-2 pl-3 text-[11px] text-slate-300 whitespace-nowrap">
              <span className="font-semibold text-sky-300">{state.phase}</span>
              <span aria-hidden="true" className="text-slate-600">
                ·
              </span>
              <span className="text-slate-400">{fps} FPS</span>
            </div>
          )}
        </div>

        {/* ZONE 3: Clean, Grouped, Accessible Flight Controls */}
        <nav aria-label="Flight deck controls" className="flex items-center gap-1.5 shrink-0">
          <div data-tour="hud-top-actions" className="flex items-center gap-1.5">
            {!layout.hiddenTopBarActions.includes('satmap') && (
              <button
                type="button"
                onClick={() => {
                  setFlightMenuOpen(false);
                  setFeaturesMenuOpen(false);
                  onToggleGps();
                }}
                aria-pressed={showGps}
                className={`flex min-h-[36px] items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${FOCUS_RING} ${
                  showGps
                    ? 'border-[#5fa4dc] bg-[#3b82b6] text-white'
                    : 'border-[#303d4d] bg-[#16202b] text-[#d8e1ea] hover:border-[#4c6075] hover:bg-[#1e2a38]'
                }`}
                title="Live Satellite Moving Map & FMS (Shortcut: M)"
              >
                <MapIcon className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span className="hidden sm:inline">Map</span>
              </button>
            )}

            {!layout.hiddenTopBarActions.includes('systems') && (
              <button
                type="button"
                onClick={() => {
                  setFlightMenuOpen(false);
                  setFeaturesMenuOpen(false);
                  onToggleOverhead();
                }}
                aria-pressed={showOverhead}
                className={`flex min-h-[36px] items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${FOCUS_RING} ${
                  showOverhead
                    ? 'border-[#5fa4dc] bg-[#3b82b6] text-white'
                    : 'border-[#303d4d] bg-[#16202b] text-[#d8e1ea] hover:border-[#4c6075] hover:bg-[#1e2a38]'
                }`}
                title="Systems, Ground Ops & Touchscreen Mode"
              >
                <Power className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span className="hidden lg:inline">Systems</span>
              </button>
            )}

            {/* Organized Flight & World Control Drawer */}
            <div className="relative">
              <button
                ref={flightBtnRef}
                type="button"
                onClick={() => {
                  setFeaturesMenuOpen(false);
                  setFlightMenuOpen((v) => !v);
                }}
                aria-haspopup="menu"
                aria-expanded={flightMenuOpen}
                aria-controls="hud-flight-menu"
                className={`flex min-h-[36px] items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${FOCUS_RING} ${
                  flightMenuOpen
                    ? 'border-[#5fa4dc] bg-[#3b82b6] text-white'
                    : activeFlightSubControls > 0
                    ? 'border-[#4b86b4] bg-[#1c2d3f] text-white hover:bg-[#23384e]'
                    : 'border-[#303d4d] bg-[#16202b] text-[#d8e1ea] hover:border-[#4c6075] hover:bg-[#1e2a38]'
                }`}
                title="Flight, Radio, Smoke, Weather, Terrain & 3D Cities"
              >
                <SlidersHorizontal className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Flight</span>
                {activeFlightSubControls > 0 && !flightMenuOpen && (
                  <span className="font-mono-num text-[11px] font-bold text-[#9bc9ef]">
                    ({activeFlightSubControls})
                  </span>
                )}
                <ChevronDown
                  className={`w-3.5 h-3.5 transition-transform ${flightMenuOpen ? 'rotate-180' : ''}`}
                  aria-hidden="true"
                />
              </button>

              {flightMenuOpen && (
                <div
                  id="hud-flight-menu"
                  role="menu"
                  aria-label="Flight operations and world controls"
                  className="cockpit-popover absolute right-0 mt-2 z-40 w-[336px] max-w-[calc(100vw-24px)] rounded-lg p-3.5 space-y-3.5 text-xs"
                >
                  {/* Section 1: Cockpit & Comms */}
                  <div>
                    <div className="mb-2 flex items-center justify-between px-1">
                      <span className="font-display text-[11px] font-bold tracking-wider text-sky-300">
                        Cockpit &amp; Radio
                      </span>
                      <span className="text-[11px] text-slate-400">1-Click Panels</span>
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        role="menuitemcheckbox"
                        aria-checked={settings.showAvionics}
                        onClick={onToggleAvionics}
                        className={`flex min-h-[38px] items-center justify-between rounded-xl border px-3 py-2 text-left font-medium transition-colors ${FOCUS_RING} ${
                          settings.showAvionics
                            ? 'border-sky-400/60 bg-sky-500/20 text-white'
                            : 'border-slate-800 bg-slate-900/75 text-slate-200 hover:bg-slate-800'
                        }`}
                      >
                        <span className="flex items-center gap-2">
                          <Gauge className="w-4 h-4 text-sky-400 shrink-0" aria-hidden="true" />
                          <span>Avionics</span>
                        </span>
                        <span className="font-mono-num text-[10px] font-bold text-sky-300">
                          {settings.showAvionics ? 'ON' : 'OFF'}
                        </span>
                      </button>

                      <button
                        type="button"
                        role="menuitemcheckbox"
                        aria-checked={showAtc}
                        onClick={() => {
                          setFlightMenuOpen(false);
                          onToggleAtc();
                        }}
                        className={`flex min-h-[38px] items-center justify-between rounded-xl border px-3 py-2 text-left font-medium transition-colors ${FOCUS_RING} ${
                          showAtc
                            ? 'border-emerald-400/60 bg-emerald-500/20 text-white'
                            : 'border-slate-800 bg-slate-900/75 text-slate-200 hover:bg-slate-800'
                        }`}
                      >
                        <span className="flex items-center gap-2">
                          <Radio className="w-4 h-4 text-emerald-400 shrink-0" aria-hidden="true" />
                          <span>ATC Radio</span>
                        </span>
                        <span className="font-mono-num text-[10px] font-bold text-emerald-300">
                          {showAtc ? 'ON' : 'OFF'}
                        </span>
                      </button>

                      <button
                        type="button"
                        role="menuitemcheckbox"
                        aria-checked={showChat}
                        onClick={() => {
                          setFlightMenuOpen(false);
                          onToggleChat();
                        }}
                        className={`flex min-h-[38px] items-center justify-between rounded-xl border px-3 py-2 text-left font-medium transition-colors ${FOCUS_RING} ${
                          showChat
                            ? 'border-sky-400/60 bg-sky-500/20 text-white'
                            : 'border-slate-800 bg-slate-900/75 text-slate-200 hover:bg-slate-800'
                        }`}
                      >
                        <span className="flex items-center gap-2">
                          <MessageSquare className="w-4 h-4 text-sky-300 shrink-0" aria-hidden="true" />
                          <span>Pilot Chat</span>
                        </span>
                        <span className="font-mono-num text-[10px] font-bold text-slate-300">
                          {onlinePilotsCount}
                        </span>
                      </button>

                      <button
                        type="button"
                        role="menuitemcheckbox"
                        aria-checked={replayActive}
                        onClick={() => {
                          setFlightMenuOpen(false);
                          onToggleReplay();
                        }}
                        className={`flex min-h-[38px] items-center justify-between rounded-xl border px-3 py-2 text-left font-medium transition-colors ${FOCUS_RING} ${
                          replayActive
                            ? 'border-amber-400 bg-amber-500/25 text-amber-100'
                            : 'border-slate-800 bg-slate-900/75 text-slate-200 hover:bg-slate-800'
                        }`}
                      >
                        <span className="flex items-center gap-2">
                          <History className="w-4 h-4 text-amber-300 shrink-0" aria-hidden="true" />
                          <span>Replay</span>
                        </span>
                        <span className="font-mono-num text-[10px] font-bold text-amber-300">
                          {replayActive ? 'LIVE' : 'OFF'}
                        </span>
                      </button>
                    </div>
                  </div>

                  {/* Section 2: Flight Assists & Effects */}
                  <div className="border-t border-slate-800/90 pt-3">
                    <div className="mb-2 flex items-center justify-between px-1">
                      <span className="font-display text-[11px] font-bold tracking-wider text-emerald-300">
                        Flight Assists &amp; Smoke
                      </span>
                      <span className="text-[11px] text-slate-400">Shortcuts</span>
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        role="menuitemcheckbox"
                        aria-checked={smokeEnabled}
                        onClick={onToggleSmoke}
                        className={`flex min-h-[38px] items-center justify-between rounded-xl border px-3 py-2 text-left font-semibold transition-colors ${FOCUS_RING} ${
                          smokeEnabled
                            ? 'border-cyan-400 bg-cyan-400 text-slate-950'
                            : 'border-slate-800 bg-slate-900/75 text-slate-100 hover:bg-slate-800'
                        }`}
                      >
                        <span className="flex items-center gap-2">
                          <Wind className="w-4 h-4 shrink-0" aria-hidden="true" />
                          <span>Smoke</span>
                        </span>
                        <kbd
                          className={`font-mono-num text-[10px] font-bold ${
                            smokeEnabled ? 'text-slate-950' : 'text-slate-400'
                          }`}
                        >
                          {smokeEnabled ? 'ON · X' : 'X'}
                        </kbd>
                      </button>

                      <button
                        type="button"
                        role="menuitem"
                        onClick={onLevelWings}
                        className={`flex min-h-[38px] items-center justify-between rounded-xl border border-slate-800 bg-slate-900/75 px-3 py-2 text-left font-medium text-slate-100 hover:bg-slate-800 transition-colors ${FOCUS_RING}`}
                      >
                        <span className="flex items-center gap-2">
                          <Compass className="w-4 h-4 text-emerald-400 shrink-0" aria-hidden="true" />
                          <span>Level Wings</span>
                        </span>
                        <kbd className="font-mono-num text-[10px] text-slate-400">U</kbd>
                      </button>

                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setFlightMenuOpen(false);
                          onJumpFinalApproach();
                        }}
                        className={`flex min-h-[38px] items-center gap-2 rounded-xl border border-slate-800 bg-slate-900/75 px-3 py-2 text-left font-medium text-emerald-200 hover:bg-slate-800 transition-colors ${FOCUS_RING}`}
                      >
                        <PlaneLanding className="w-4 h-4 text-emerald-400 shrink-0" aria-hidden="true" />
                        <span>5 NM Approach</span>
                      </button>

                      <button
                        type="button"
                        role="menuitem"
                        onClick={onCycleSimRate}
                        className={`flex min-h-[38px] items-center justify-between rounded-xl border px-3 py-2 text-left font-semibold transition-colors ${FOCUS_RING} ${
                          simRate > 1
                            ? 'border-amber-400 bg-amber-400 text-slate-950'
                            : 'border-slate-800 bg-slate-900/75 text-slate-100 hover:bg-slate-800'
                        }`}
                      >
                        <span className="flex items-center gap-2">
                          <FastForward className="w-4 h-4 shrink-0" aria-hidden="true" />
                          <span>Sim Speed</span>
                        </span>
                        <span className="font-mono-num text-[11px] font-bold">{simRate}×</span>
                      </button>
                    </div>

                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setFlightMenuOpen(false);
                        onResetAircraft();
                      }}
                      className={`mt-1.5 flex min-h-[36px] w-full items-center justify-between rounded-xl border border-amber-500/35 bg-amber-500/10 px-3 py-1.5 text-left font-semibold text-amber-200 hover:bg-amber-500/20 transition-colors ${FOCUS_RING}`}
                    >
                      <span className="flex items-center gap-2">
                        <RotateCcw className="w-4 h-4 text-amber-400 shrink-0" aria-hidden="true" />
                        <span>Reset Aircraft to Runway</span>
                      </span>
                      <kbd className="font-mono-num text-[10px] text-amber-300">R</kbd>
                    </button>
                  </div>

                  {/* Section 3: Environment, Terrain & 3D World Cities */}
                  <div className="border-t border-slate-800/90 pt-3 space-y-2.5">
                    <div className="flex items-center justify-between px-1">
                      <span className="font-display text-[11px] font-bold tracking-wider text-amber-300">
                        World &amp; Environment
                      </span>
                      <span className="rounded-md border border-emerald-500/40 bg-emerald-500/15 px-2 py-0.5 font-mono-num text-[10px] font-bold text-emerald-300">
                        GOOGLE EARTH 3D
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        role="menuitem"
                        onClick={onCycleTimeOfDay}
                        className={`flex min-h-[38px] items-center justify-between rounded-xl border border-slate-800 bg-slate-900/75 px-3 py-2 text-left font-medium text-slate-100 hover:bg-slate-800 transition-colors ${FOCUS_RING}`}
                      >
                        <span className="flex items-center gap-2">
                          {renderTimeIcon('w-4 h-4 shrink-0')}
                          <span>Time</span>
                        </span>
                        <span className="font-mono-num text-[11px] font-semibold text-amber-300">
                          {timeLabel}
                        </span>
                      </button>

                      <button
                        type="button"
                        role="menuitem"
                        onClick={onCycleWeather}
                        className={`flex min-h-[38px] items-center justify-between rounded-xl border border-slate-800 bg-slate-900/75 px-3 py-2 text-left font-medium text-slate-100 hover:bg-slate-800 transition-colors ${FOCUS_RING}`}
                      >
                        <span className="flex items-center gap-2">
                          {renderWeatherIcon('w-4 h-4 shrink-0')}
                          <span>Weather</span>
                        </span>
                        <span className="font-mono-num text-[11px] font-semibold text-sky-300">
                          {weatherLabel}
                        </span>
                      </button>
                    </div>

                    <div>
                      <div className="mb-1.5 flex items-center gap-1.5 px-1 text-[11px] text-slate-400">
                        <Globe className="w-3.5 h-3.5 text-sky-400" aria-hidden="true" />
                        <span>1-Click 3D City Flyover</span>
                      </div>
                      <div className="grid grid-cols-2 gap-1">
                        {QUICK_CITIES.map((c) => (
                          <button
                            key={c.icao}
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setFlightMenuOpen(false);
                              onQuickCityJump(c.icao);
                            }}
                            className={`flex min-h-[32px] items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-[11px] text-slate-200 hover:bg-sky-400 hover:text-slate-950 transition-colors ${FOCUS_RING}`}
                          >
                            <span className="font-medium truncate">{c.label}</span>
                            <span className="font-mono-num text-[10px] opacity-75">{c.icao}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* ClipWing Sim AI Assistant */}
          <button
            type="button"
            data-tour="hud-clippy-bot"
            onClick={() => {
              setFlightMenuOpen(false);
              setFeaturesMenuOpen(false);
              onToggleClippy();
            }}
            aria-pressed={showClippy}
            className={`flex min-h-[36px] items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${FOCUS_RING} ${
              showClippy
                ? 'border-[#5fa4dc] bg-[#3b82b6] text-white'
                : 'border-[#303d4d] bg-[#16202b] text-[#d8e1ea] hover:border-[#4c6075] hover:bg-[#1e2a38]'
            }`}
            title="Ask ClipWing — yMax Flight Sim AI Helper"
          >
            <ClipWingMascot size={18} />
            <span className="hidden sm:inline">Sim AI</span>
          </button>

          {/* Tools & Settings Dropdown */}
          <div data-tour="hud-features-menu" className="relative">
            <button
              ref={toolsBtnRef}
              type="button"
              onClick={() => {
                setFlightMenuOpen(false);
                setFeaturesMenuOpen((v) => !v);
              }}
              aria-haspopup="menu"
              aria-expanded={featuresMenuOpen}
              aria-controls="hud-tools-menu"
              className={`flex min-h-[36px] items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${FOCUS_RING} ${
                featuresMenuOpen
                  ? 'border-[#5fa4dc] bg-[#3b82b6] text-white'
                  : 'border-[#303d4d] bg-[#16202b] text-[#d8e1ea] hover:border-[#4c6075] hover:bg-[#1e2a38]'
              }`}
              title="Flight Tools, Airlines (22), Trim, Audio & Settings"
            >
              <Layers className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="hidden md:inline">Tools</span>
              <ChevronDown
                className={`w-3.5 h-3.5 transition-transform ${featuresMenuOpen ? 'rotate-180' : ''}`}
                aria-hidden="true"
              />
            </button>

            {featuresMenuOpen && (
              <div
                id="hud-tools-menu"
                role="menu"
                aria-label="Flight tools and simulator settings"
                className="cockpit-popover absolute right-0 mt-2 z-40 w-68 max-w-[calc(100vw-24px)] rounded-lg p-2.5 space-y-1 text-xs"
              >
                <div className="px-2.5 py-1.5 font-display text-[11px] font-bold tracking-wider text-sky-300 border-b border-slate-800/90">
                  Flight Tools &amp; Settings
                </div>

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setFeaturesMenuOpen(false);
                    onOpenMenu('settings');
                  }}
                  className={`flex min-h-[38px] w-full items-center gap-2.5 rounded-xl bg-sky-500/15 border border-sky-400/35 px-3 py-2 text-left font-semibold text-sky-100 hover:bg-sky-500/25 hover:text-white transition-colors ${FOCUS_RING}`}
                >
                  <Settings className="w-4 h-4 text-sky-400 shrink-0" aria-hidden="true" />
                  <span>Airlines (22) &amp; All Settings</span>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setFeaturesMenuOpen(false);
                    onOpenToolsTab('checklists');
                  }}
                  className={`flex min-h-[36px] w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-slate-100 hover:bg-white/10 transition-colors ${FOCUS_RING}`}
                >
                  <Wrench className="w-4 h-4 text-sky-400 shrink-0" aria-hidden="true" />
                  <span>Checklists, Weight &amp; METAR</span>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setFeaturesMenuOpen(false);
                    onOpenToolsTab('logbook');
                  }}
                  className={`flex min-h-[36px] w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-slate-100 hover:bg-white/10 transition-colors ${FOCUS_RING}`}
                >
                  <History className="w-4 h-4 text-emerald-400 shrink-0" aria-hidden="true" />
                  <span>Flight Logbook &amp; Altitude Graph</span>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setFeaturesMenuOpen(false);
                    onOpenToolsTab('cabinpa');
                  }}
                  className={`flex min-h-[36px] w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-slate-100 hover:bg-white/10 transition-colors ${FOCUS_RING}`}
                >
                  <Megaphone className="w-4 h-4 text-amber-400 shrink-0" aria-hidden="true" />
                  <span>Cabin PA &amp; Voice Callouts</span>
                </button>

                {/* Manual Pitch Trim Control */}
                <div className="cockpit-bezel flex items-center justify-between rounded-xl px-3 py-2">
                  <span className="font-medium text-slate-200">Pitch Trim</span>
                  <div className="flex items-center gap-1 font-mono-num">
                    <button
                      type="button"
                      onClick={() => onAdjustPitchTrim(-0.5)}
                      aria-label="Decrease pitch trim"
                      className={`h-7 w-7 rounded-lg bg-slate-800 text-slate-100 font-bold hover:bg-sky-400 hover:text-slate-950 transition-colors ${FOCUS_RING}`}
                    >
                      −
                    </button>
                    <button
                      type="button"
                      onClick={onResetPitchTrim}
                      className={`min-w-[48px] rounded-lg px-1.5 py-1 text-center text-[11px] font-bold text-amber-300 hover:bg-slate-800 ${FOCUS_RING}`}
                      title="Click to reset trim to 0.0°"
                    >
                      {state.pitchTrimDeg.toFixed(1)}°
                    </button>
                    <button
                      type="button"
                      onClick={() => onAdjustPitchTrim(0.5)}
                      aria-label="Increase pitch trim"
                      className={`h-7 w-7 rounded-lg bg-slate-800 text-slate-100 font-bold hover:bg-sky-400 hover:text-slate-950 transition-colors ${FOCUS_RING}`}
                    >
                      +
                    </button>
                  </div>
                </div>

                {/* Quick Cockpit Toggles */}
                <button
                  type="button"
                  role="menuitemcheckbox"
                  aria-checked={settings.voiceCalloutsEnabled}
                  onClick={onToggleVoiceCallouts}
                  className={`flex min-h-[36px] w-full items-center justify-between rounded-xl px-3 py-2 text-left text-slate-100 hover:bg-white/10 transition-colors ${FOCUS_RING}`}
                >
                  <span>V-Speed / GPWS Voice</span>
                  <span
                    className={`font-mono-num text-[11px] font-bold ${
                      settings.voiceCalloutsEnabled ? 'text-emerald-400' : 'text-slate-400'
                    }`}
                  >
                    {settings.voiceCalloutsEnabled ? 'ON' : 'OFF'}
                  </span>
                </button>

                <button
                  type="button"
                  role="menuitemcheckbox"
                  aria-checked={settings.baroStd}
                  onClick={onToggleBaroStd}
                  className={`flex min-h-[36px] w-full items-center justify-between rounded-xl px-3 py-2 text-left text-slate-100 hover:bg-white/10 transition-colors ${FOCUS_RING}`}
                >
                  <span>Barometer STD 1013</span>
                  <span
                    className={`font-mono-num text-[11px] font-bold ${
                      settings.baroStd ? 'text-amber-300' : 'text-slate-300'
                    }`}
                  >
                    {settings.baroStd ? 'STD' : 'QNH'}
                  </span>
                </button>

                <button
                  type="button"
                  role="menuitemcheckbox"
                  aria-checked={settings.uiStyle === 'old'}
                  onClick={onToggleUiStyle}
                  className={`flex min-h-[36px] w-full items-center justify-between rounded-xl px-3 py-2 text-left text-slate-100 hover:bg-white/10 transition-colors ${FOCUS_RING}`}
                >
                  <span>Interface Style</span>
                  <span
                    className={`font-mono-num text-[11px] font-bold ${
                      settings.uiStyle === 'old' ? 'text-amber-300' : 'text-sky-300'
                    }`}
                  >
                    {settings.uiStyle === 'old' ? 'OLD UI' : 'NEW UI'}
                  </span>
                </button>

                <button
                  type="button"
                  role="menuitemcheckbox"
                  aria-checked={settings.uiStyle !== 'old' && settings.liquidGlassUi}
                  onClick={onToggleLiquidGlass}
                  className={`flex min-h-[36px] w-full items-center justify-between rounded-xl px-3 py-2 text-left text-slate-100 hover:bg-white/10 transition-colors ${FOCUS_RING}`}
                >
                  <span className="flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-cyan-300 shrink-0" aria-hidden="true" />
                    <span>Liquid Glass UI</span>
                  </span>
                  <span
                    className={`font-mono-num text-[11px] font-bold ${
                      settings.uiStyle !== 'old' && settings.liquidGlassUi
                        ? 'text-cyan-300'
                        : 'text-slate-400'
                    }`}
                  >
                    {settings.uiStyle !== 'old' && settings.liquidGlassUi ? 'ON' : 'OFF'}
                  </span>
                </button>

                <div className="border-t border-slate-800/90 pt-1.5 space-y-1">
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setFeaturesMenuOpen(false);
                      onTogglePhotoMode();
                    }}
                    className={`flex min-h-[36px] w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sky-200 hover:bg-sky-500/20 transition-colors ${FOCUS_RING}`}
                  >
                    <ImageIcon className="w-4 h-4 text-sky-400 shrink-0" aria-hidden="true" />
                    <span>Photo Mode &amp; Screenshot</span>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setFeaturesMenuOpen(false);
                      onOpenTour();
                    }}
                    className={`flex min-h-[36px] w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-emerald-200 hover:bg-emerald-500/20 transition-colors ${FOCUS_RING}`}
                  >
                    <Sparkles className="w-4 h-4 text-emerald-400 shrink-0" aria-hidden="true" />
                    <span>Take Guided App Tour</span>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setFeaturesMenuOpen(false);
                      onOpenHomeScreen();
                    }}
                    className={`flex min-h-[36px] w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-slate-100 hover:bg-white/10 transition-colors ${FOCUS_RING}`}
                  >
                    <Home className="w-4 h-4 text-sky-400 shrink-0" aria-hidden="true" />
                    <span>Return to Home Screen</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* 1-Click Audio Toggle */}
          <button
            type="button"
            onClick={onToggleAudio}
            aria-pressed={settings.audioEnabled}
            aria-label={settings.audioEnabled ? 'Mute simulator audio' : 'Unmute simulator audio'}
            title={settings.audioEnabled ? 'Mute Engine Audio' : 'Enable Engine Audio'}
            className={`flex h-[36px] w-[36px] items-center justify-center rounded-md border transition-colors shrink-0 cursor-pointer ${FOCUS_RING} ${
              settings.audioEnabled
                ? 'border-[#303d4d] bg-[#16202b] text-[#9bc9ef] hover:border-[#4c6075] hover:bg-[#1e2a38]'
                : 'border-[#25303d] bg-[#0f161f] text-[#6d7c8d] hover:text-white'
            }`}
          >
            {settings.audioEnabled ? (
              <Volume2 className="w-4 h-4" aria-hidden="true" />
            ) : (
              <VolumeX className="w-4 h-4" aria-hidden="true" />
            )}
          </button>

          {/* Primary CTA: Hub Menu */}
          <button
            type="button"
            onClick={() => {
              setFlightMenuOpen(false);
              setFeaturesMenuOpen(false);
              onOpenMenu('home');
            }}
            className={`flex min-h-[36px] items-center gap-1.5 rounded-md border border-[#5fa4dc] bg-[#3b82b6] px-3.5 py-1.5 font-display text-xs font-bold tracking-wide text-white hover:bg-[#4e93c9] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${FOCUS_RING}`}
          >
            <Menu className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Hub Menu</span>
          </button>
        </nav>
      </header>

      {/* CENTER-TOP ALERTS: Supersonic Mach Banner, Approach Localizer/PAPI Guide, Cabin PA Toast, Takeoff V-Speeds, Warnings, Landing Score */}
      <div className="pointer-events-none flex flex-col items-center gap-2 my-auto">
        {!state.onGround && state.mach >= 0.98 && (
          <div className="cockpit-panel rounded-xl border-cyan-400/55 px-4 py-1.5 font-mono-num text-xs text-cyan-100 flex items-center gap-3">
            <span className="font-bold tracking-wider text-cyan-300">
              {state.mach >= 1.85 ? 'SUPERCRUISE' : state.mach >= 1.05 ? 'SUPERSONIC' : 'TRANSONIC'}
            </span>
            <span className="text-white font-bold">MACH {state.mach.toFixed(2)}</span>
            <span className="text-slate-300">
              {Math.round(state.tasKt).toLocaleString()} KT TAS
            </span>
          </div>
        )}
        {showApproachGuide && destAirport && destDistNm !== null && (
          <div className="cockpit-panel rounded-xl border-sky-400/45 px-4 py-2 font-mono-num text-xs text-slate-100 flex flex-wrap items-center justify-center gap-4">
            <span className="text-sky-300 font-bold">
              GPS APPR {destAirport.icao} · {destDistNm.toFixed(1)} NM
            </span>
            <span className={Math.abs(locErrDeg) < 6 ? 'text-emerald-300 font-semibold' : 'text-amber-300 font-semibold'}>
              LOC {locErrDeg > 2 ? `TURN R ${Math.round(locErrDeg)}°` : locErrDeg < -2 ? `TURN L ${Math.round(Math.abs(locErrDeg))}°` : 'ALIGNED'}
            </span>
            <span className="flex items-center gap-1.5">
              <span className="text-slate-400">PAPI</span>
              {[0, 1, 2, 3].map((i) => {
                const isWhite =
                  glideErrFt > 350
                    ? true
                    : glideErrFt > 120
                    ? i < 3
                    : glideErrFt > -120
                    ? i < 2
                    : glideErrFt > -320
                    ? i < 1
                    : false;
                return (
                  <span
                    key={i}
                    aria-hidden="true"
                    className={`inline-block h-2.5 w-2.5 rounded-full ${
                      isWhite ? 'bg-white shadow-[0_0_6px_rgba(255,255,255,0.8)]' : 'bg-red-500 shadow-[0_0_6px_rgba(239,68,68,0.8)]'
                    }`}
                  />
                );
              })}
              <span className="text-[11px] font-bold text-slate-200 ml-0.5">{papiText}</span>
            </span>
          </div>
        )}

        {sonicBoomBanner && (
          <div
            role="status"
            aria-live="assertive"
            className="cockpit-panel rounded-lg border-[#5fa4dc] px-6 py-3 text-center shadow-2xl"
          >
            <div className="font-mono-num text-[11px] font-bold uppercase tracking-[0.26em] text-[#9bc9ef]">
              CONCORDE SUPERSONIC BREAK
            </div>
            <div className="mt-0.5 font-display text-lg font-bold tracking-tight text-white">
              MACH 2.0 · SONIC BOOM
            </div>
          </div>
        )}

        {cameraMode === 'cabin' && cabinLayout && (
          <div className="pointer-events-auto cockpit-panel flex flex-wrap items-center justify-center gap-2.5 rounded-lg border-[#3b82b6]/50 px-4 py-2 text-xs text-slate-100">
            <span className="font-mono-num font-bold text-sky-300">{cabinLayout.title}</span>
            <span className="text-slate-500">·</span>
            <span className="text-slate-300">{cabinLayout.seatConfigLabel}</span>
            {cabinLayout.hasTwoFloors && onChangeCabinDeck && (
              <div className="flex items-center gap-1 rounded-xl border border-amber-400/45 bg-slate-950/80 p-0.5 ml-1">
                <button
                  type="button"
                  onClick={() => onChangeCabinDeck(1)}
                  className={`rounded-lg px-2.5 py-1 font-mono-num text-[11px] font-bold transition-colors ${
                    activeCabinDeck === 1
                      ? 'bg-amber-400 text-slate-950'
                      : 'text-amber-100 hover:bg-white/10'
                  }`}
                >
                  Floor 1 · Main Deck
                </button>
                <button
                  type="button"
                  onClick={() => onChangeCabinDeck(2)}
                  className={`rounded-lg px-2.5 py-1 font-mono-num text-[11px] font-bold transition-colors ${
                    activeCabinDeck === 2
                      ? 'bg-amber-400 text-slate-950'
                      : 'text-amber-100 hover:bg-white/10'
                  }`}
                >
                  Floor 2 · Upper Deck
                </button>
              </div>
            )}
          </div>
        )}

        {cabinPaToast && (
          <div
            role="status"
            aria-live="polite"
            className="cockpit-panel max-w-lg rounded-lg border-[#3b82b6]/55 px-5 py-3 text-center"
          >
            <div className="font-mono-num text-[11px] font-semibold tracking-wider text-sky-300">
              yMaxAir Cabin PA · {cabinPaToast.title}
            </div>
            <div className="mt-1 text-xs text-slate-100 leading-relaxed">{cabinPaToast.text}</div>
          </div>
        )}

        {state.onGround && state.onRunway && state.groundSpeedKt > 12 && (
          <div className="cockpit-panel rounded-xl border-sky-400/50 px-4 py-2 font-mono-num text-xs text-slate-100 flex flex-wrap items-center justify-center gap-4">
            <span className="text-sky-300 font-bold">
              RWY {state.activeRunwayIdent || 'ACTIVE'}
            </span>
            {state.runwayRemainingMeters !== null && (
              <span>
                REM {Math.round(state.runwayRemainingMeters)}M (
                {Math.round(state.runwayRemainingMeters * METERS_TO_FEET)}FT)
              </span>
            )}
            <span className={state.iasKt >= state.v1Kt ? 'text-emerald-300 font-bold' : ''}>
              V1 {state.v1Kt}KT
            </span>
            <span className={state.iasKt >= state.vRotateKt ? 'text-amber-300 font-bold' : ''}>
              {state.iasKt >= state.vRotateKt
                ? `ROTATE NOW (PRESS W) · VR ${state.vRotateKt}KT`
                : `VR ${state.vRotateKt}KT`}
            </span>
          </div>
        )}

        {state.concordeTurboActive && (
          <div
            role="status"
            aria-live="polite"
            className="rounded-lg border border-amber-400/80 bg-[#2a1a07]/95 px-6 py-2.5 text-center"
          >
            <div className="flex items-center justify-center gap-2 font-display text-sm sm:text-base font-bold tracking-[0.16em] text-amber-300">
              <Flame className="w-4 h-4 text-orange-400" />
              <span>
                {aircraftId === 'concorde' ? 'TURBO ACTIVATED' : 'SHIFT AFTERBURNER BOOST'}
              </span>
              <Flame className="w-4 h-4 text-orange-400" />
            </div>
            <div className="font-mono-num text-lg sm:text-2xl font-bold text-white tabular-nums mt-0.5">
              {Math.round(state.iasKt).toLocaleString()} KT{' '}
              <span className="text-xs text-amber-300 font-bold">
                (MACH {state.mach >= 10 ? Math.round(state.mach).toLocaleString() : state.mach.toFixed(2)})
              </span>
            </div>
          </div>
        )}

        {aircraftId === 'kingair350' && state.kingAirTurboActive && (
          <div
            role="status"
            aria-live="polite"
            className="rounded-lg border border-[#5fa4dc] bg-[#102436]/95 px-6 py-2.5 text-center"
          >
            <div className="flex items-center justify-center gap-2 font-display text-sm sm:text-base font-black tracking-[0.18em] text-cyan-300">
              <Flame className="w-4 h-4 text-sky-300" />
              <span>KING AIR TURBO · +100 KTS</span>
              <Flame className="w-4 h-4 text-sky-300" />
            </div>
            <div className="font-mono-num text-lg sm:text-2xl font-black text-white tabular-nums mt-0.5">
              {Math.round(state.iasKt).toLocaleString()} KT
            </div>
          </div>
        )}

        {warnings.slice(0, 2).map((w) => (
          <div
            key={w.code}
            role="alert"
            aria-live="assertive"
            className={`rounded-xl border px-4 py-2 font-display text-xs sm:text-sm font-bold tracking-wider shadow-2xl ${
              w.severity === 'critical'
                ? 'border-red-400 bg-red-950/95 text-red-50'
                : 'border-amber-400 bg-amber-950/95 text-amber-100'
            }`}
          >
            {w.severity === 'critical' ? 'MASTER WARNING: ' : 'MASTER CAUTION: '}
            {w.label}
          </div>
        ))}

        {crashBreakupActive && (
          <div
            role="alert"
            className="pointer-events-auto flex items-center gap-3 rounded-lg border border-red-400 bg-red-950/95 px-4 py-2.5 text-xs font-bold text-red-50 shadow-2xl"
          >
            <Flame className="w-4 h-4 text-amber-400 shrink-0" aria-hidden="true" />
            <span className="font-display tracking-wider">
              AIRCRAFT IMPACT — AIRFRAME BREAKUP &amp; FIRE
            </span>
            <button
              type="button"
              onClick={onResetAircraft}
              className={`rounded-lg bg-emerald-400 px-3 py-1.5 text-xs font-bold text-slate-950 hover:bg-emerald-300 transition-colors ${FOCUS_RING}`}
            >
              Respawn (R)
            </button>
          </div>
        )}

        {state.onGround && !state.landingLocked && inputs.parkingBrake && inputs.throttle > 0.15 && (
          <div
            role="status"
            className="cockpit-panel rounded-xl border-amber-400/70 px-4 py-1.5 text-xs font-semibold text-amber-200"
          >
            Parking Brake Set — Press SPACE to release before takeoff
          </div>
        )}

        {state.landingLocked && (
          <div
            role="status"
            className="cockpit-panel pointer-events-auto flex flex-wrap items-center justify-center gap-2.5 rounded-xl border-emerald-400/60 px-4 py-2 text-xs font-mono-num text-emerald-200"
          >
            <span>
              {state.groundSpeedKt >= 2
                ? `LANDING ROLLOUT · THRUST IDLE · FLAPS MAX (40°) · STOPPING (${Math.round(state.groundSpeedKt)} KT)`
                : 'AIRCRAFT STOPPED · FLAPS MAX (40°) · GROUND LOCKED'}
            </span>
            {pilotFlightMode === 'passenger' && onParkAtGate && (
              <button
                type="button"
                onClick={onParkAtGate}
                className={`rounded-lg bg-emerald-400 px-3 py-1 font-sans text-xs font-bold text-slate-950 hover:bg-emerald-300 transition-colors ${FOCUS_RING}`}
              >
                Park at Gate (Jetway)
              </button>
            )}
            <button
              type="button"
              onClick={onResetAircraft}
              className={`rounded-lg bg-sky-400 px-3 py-1 font-sans text-xs font-bold text-slate-950 hover:bg-sky-300 transition-colors ${FOCUS_RING}`}
            >
              New Flight (R)
            </button>
          </div>
        )}

        {landingReport && (
          <div className="cockpit-popover pointer-events-auto rounded-lg border-[#5fa4dc]/55 px-5 py-4 text-center w-full max-w-lg max-h-[75vh] overflow-y-auto">
            {/* Landing Site Acceptance Badge */}
            <div className="flex flex-wrap items-center justify-center gap-2 text-xs text-slate-300 font-medium">
              <span>
                Flight Report · {AIRCRAFT_FLEET[aircraftId]?.shortName || aircraftId.toUpperCase()}
              </span>
              {landingReport.landingSiteType === 'emergency_road' ? (
                <span className="inline-flex items-center gap-1 rounded-md border border-cyan-400/50 bg-cyan-500/20 px-2 py-0.5 font-mono-num text-[10px] font-bold text-cyan-200">
                  <Route className="w-3 h-3" />
                  EMERGENCY STRAIGHT ROAD ACCEPTED
                </span>
              ) : landingReport.landingSiteType === 'local_airport' ? (
                <span className="inline-flex items-center gap-1 rounded-md border border-emerald-400/50 bg-emerald-500/20 px-2 py-0.5 font-mono-num text-[10px] font-bold text-emerald-200">
                  <PlaneLanding className="w-3 h-3" />
                  LOCAL UNCHARTED AIRSTRIP ACCEPTED
                </span>
              ) : (
                <span className="font-mono-num text-sky-300 font-bold">
                  {landingReport.landingSiteLabel || landingReport.airportIcao || 'Runway'}
                </span>
              )}
            </div>

            {/* Score & Official Grade */}
            {(() => {
              const grade = landingReport.grade || getLandingGrade(landingReport.score);
              return (
                <div className="mt-1">
                  <div className="font-display text-2xl font-black text-white tabular-nums">
                    {landingReport.score}/100{' '}
                    <span className={getLandingGradeColor(grade)}>· {grade}</span>
                  </div>
                </div>
              );
            })()}

            <div className="mt-3 grid grid-cols-4 gap-2 border-t border-slate-800 pt-3 font-mono-num text-xs">
              <div>
                <div className="text-slate-400 text-[10px]">RATE</div>
                <div className="text-emerald-300 font-semibold">-{landingReport.touchdownFpm} fpm</div>
              </div>
              <div>
                <div className="text-slate-400 text-[10px]">SPEED</div>
                <div className="text-white font-semibold">{landingReport.touchdownSpeedKt} kt</div>
              </div>
              <div>
                <div className="text-slate-400 text-[10px]">ALIGN</div>
                <div className="text-sky-300 font-semibold">{landingReport.alignmentDeg}°</div>
              </div>
              <div>
                <div className="text-slate-400 text-[10px]">G-LOAD</div>
                <div className="text-amber-300 font-semibold">{landingReport.gForce}G</div>
              </div>
            </div>

            {/* Money & XP Rewards Breakdown */}
            {landingRewardSummary && (
              <div className="mt-3 rounded-xl border border-emerald-500/35 bg-emerald-950/25 p-3 text-left space-y-2">
                {landingRewardSummary.leveledUpTo && (
                  <div className="rounded-lg bg-amber-400/20 border border-amber-400/50 px-3 py-1.5 text-center font-display text-xs font-black text-amber-300">
                    LEVEL UP! YOU REACHED PILOT LEVEL {landingRewardSummary.leveledUpTo}!
                  </div>
                )}
                <div className="flex items-center justify-between font-mono-num text-xs">
                  <span className="font-bold text-emerald-300">
                    MONEY EARNED: +${landingRewardSummary.moneyEarned.toLocaleString()}
                  </span>
                  <span className="font-bold text-sky-300">
                    XP EARNED: +{landingRewardSummary.xpEarned.toLocaleString()} XP
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1 text-[10px] font-mono-num text-slate-300 border-t border-emerald-500/20 pt-2">
                  {landingRewardSummary.moneyBreakdown.map((item) => (
                    <div key={item.label} className="flex justify-between gap-2">
                      <span className="truncate text-slate-400">{item.label}</span>
                      <span className="text-emerald-300 font-bold shrink-0">+${item.amount}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={onResetAircraft}
                className={`rounded-xl bg-sky-400 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-sky-300 transition-colors ${FOCUS_RING}`}
              >
                New Flight (R)
              </button>
              {onOpenProgressionHub && (
                <button
                  type="button"
                  onClick={() => {
                    onDismissLandingReport();
                    onOpenProgressionHub('shop');
                  }}
                  className={`rounded-xl border border-emerald-400/50 bg-emerald-500/15 px-4 py-2 text-xs font-bold text-emerald-200 hover:bg-emerald-500/25 transition-colors ${FOCUS_RING}`}
                >
                  Open Shop / Hangar
                </button>
              )}
              <button
                type="button"
                onClick={onDismissLandingReport}
                className={`rounded-xl border border-slate-700 bg-slate-900 px-4 py-2 text-xs font-semibold text-slate-100 hover:bg-slate-800 transition-colors ${FOCUS_RING}`}
              >
                Dismiss
              </button>
            </div>
          </div>
        )}
      </div>

      {/* BOTTOM AREA: Rearrangeable Avionics + Airline Gate Strip + Sleek Aerospace Control Dock */}
      <div className="flex flex-col items-center gap-2">
        <div className={`w-full flex items-end ${avionicsJustify} gap-3`}>
          {settings.showAvionics && !dockCollapsed && (
            <AvionicsDisplay
              aircraftId={aircraftId}
              state={state}
              inputs={inputs}
              autopilot={autopilot}
              flightPlan={flightPlan}
              overhead={overhead}
              qnhHpa={weather.qnhHpa}
              baroStd={settings.baroStd}
              onToggleBaroStd={onToggleBaroStd}
              onSelectGpsDestination={onSelectGpsDestination}
              onUpdateAutopilot={onUpdateAutopilot}
            />
          )}
        </div>

        {/* Pilot Airline Service Airport Gate, 3D Jetway & Cabin Ops Strip */}
        {(pilotFlightMode === 'passenger' || cameraMode === 'cabin') && activeSharedFlight && (
          <div
            role="region"
            aria-label="Airline service gate and cabin operations"
            className="cockpit-panel pointer-events-auto flex flex-wrap items-center justify-center gap-1.5 rounded-lg border-[#3b82b6]/45 px-3.5 py-2 text-xs"
          >
            <span className="font-mono-num font-bold text-sky-300 pr-2 border-r border-slate-700/80">
              {activeSharedFlight.flightNumber} · {activeSharedFlight.departureIcao}→{activeSharedFlight.destinationIcao}
            </span>
            {pilotFlightMode === 'passenger' && onParkAtGate && (
              <button
                type="button"
                onClick={onParkAtGate}
                className={`min-h-[32px] rounded-lg bg-sky-500/20 border border-sky-400/50 px-2.5 py-1 font-semibold text-sky-100 hover:bg-sky-400 hover:text-slate-950 transition-colors ${FOCUS_RING}`}
                title="Position aircraft nose-in at the nearest airport terminal gate"
              >
                {nearbyGateInfo
                  ? `Park at ${nearbyGateInfo.airportIcao} ${nearbyGateInfo.gateName}`
                  : 'Go to Airport Gate'}
              </button>
            )}
            {pilotFlightMode === 'passenger' && onToggleJetway && (
              <button
                type="button"
                onClick={onToggleJetway}
                aria-pressed={Boolean(nearbyGateInfo?.attached || activeSharedFlight.jetwayConnected)}
                className={`min-h-[32px] rounded-lg px-3 py-1 font-bold transition-colors ${FOCUS_RING} ${
                  nearbyGateInfo?.attached || activeSharedFlight.jetwayConnected
                    ? 'bg-emerald-400 text-slate-950 hover:bg-emerald-300'
                    : nearbyGateInfo?.canAttach
                    ? 'bg-amber-400 text-slate-950 hover:bg-amber-300'
                    : 'bg-slate-800/90 text-slate-200 hover:bg-slate-700'
                }`}
                title="Attach or detach the 3D airport jetway at your gate (Shortcut: J)"
              >
                {nearbyGateInfo?.attached || activeSharedFlight.jetwayConnected
                  ? `Detach Jetway · ${nearbyGateInfo?.gateName || activeSharedFlight.gate} (J)`
                  : nearbyGateInfo?.canAttach
                  ? `Attach Jetway · ${nearbyGateInfo.gateName} (J)`
                  : nearbyGateInfo
                  ? `Jetway ${nearbyGateInfo.gateName} (${nearbyGateInfo.distanceM}m)`
                  : 'Attach Jetway (J)'}
              </button>
            )}
            {pilotFlightMode === 'passenger' && onTriggerPushback && state.onGround && (
              <button
                type="button"
                onClick={onTriggerPushback}
                disabled={Boolean(nearbyGateInfo?.attached || activeSharedFlight.jetwayConnected)}
                aria-pressed={pushbackActive}
                className={`min-h-[32px] rounded-lg px-2.5 py-1 font-semibold transition-colors disabled:opacity-40 disabled:cursor-not-allowed ${FOCUS_RING} ${
                  pushbackActive
                    ? 'bg-orange-400 text-slate-950'
                    : 'bg-slate-800/90 text-slate-100 hover:bg-slate-700'
                }`}
                title="Push back from gate (detach jetway first)"
              >
                {pushbackActive ? 'Stop Pushback' : 'Pushback'}
              </button>
            )}
            {onToggleSeatbelt && (
              <button
                type="button"
                onClick={onToggleSeatbelt}
                aria-pressed={activeSharedFlight.seatbeltSign}
                className={`min-h-[32px] rounded-lg px-2.5 py-1 font-semibold transition-colors ${FOCUS_RING} ${
                  activeSharedFlight.seatbeltSign
                    ? 'bg-amber-400 text-slate-950'
                    : 'bg-slate-800/90 text-slate-100 hover:bg-slate-700'
                }`}
              >
                Seatbelt: {activeSharedFlight.seatbeltSign ? 'ON' : 'OFF'}
              </button>
            )}
            {onCycleCabinLights && (
              <button
                type="button"
                onClick={onCycleCabinLights}
                className={`min-h-[32px] rounded-lg bg-slate-800/90 px-2.5 py-1 font-semibold text-slate-100 hover:bg-slate-700 transition-colors ${FOCUS_RING}`}
              >
                Lights: {activeSharedFlight.cabinLightsMode.toUpperCase()}
              </button>
            )}
            {onCallBoardingPa && state.onGround && (
              <button
                type="button"
                onClick={onCallBoardingPa}
                className={`min-h-[32px] rounded-lg bg-sky-500/20 border border-sky-400/45 px-2.5 py-1 font-semibold text-sky-100 hover:bg-sky-500/35 transition-colors ${FOCUS_RING}`}
              >
                Cabin PA
              </button>
            )}
            {onWalkCabinTerminal && (
              <button
                type="button"
                onClick={onWalkCabinTerminal}
                className={`min-h-[32px] rounded-lg border border-emerald-400/60 bg-emerald-500/15 px-3 py-1 font-bold text-emerald-200 hover:bg-emerald-400 hover:text-slate-950 transition-colors ${FOCUS_RING}`}
              >
                Visit Terminal
              </button>
            )}
          </div>
        )}

        {/* Collapsible Aerospace Flight Deck Dock */}
        <div className="pointer-events-auto flex flex-col items-center w-full max-w-[1160px]">
          <button
            type="button"
            onClick={onToggleDock}
            aria-expanded={!dockCollapsed}
            className={`cockpit-panel flex items-center gap-2 rounded-t-md border-b-0 px-4 py-1 text-[11px] font-medium text-[#c5d0dc] hover:text-white transition-colors cursor-pointer ${FOCUS_RING}`}
          >
            {dockCollapsed ? (
              <>
                <ChevronUp className="w-3.5 h-3.5 text-[#7fb8e8]" aria-hidden="true" />
                <span>Show Flight Deck (H) · W/S Pitch · A/D Roll · Q/E Thr · ←/→ Rudder · Space Brake</span>
              </>
            ) : (
              <>
                <ChevronDown className="w-3.5 h-3.5 text-[#7fb8e8]" aria-hidden="true" />
                <span>Hide Dock (H) · W/S Pitch · A/D Roll · Q/E Thr · ←/→ Rudder · Space Hard Brake</span>
              </>
            )}
          </button>

          {!dockCollapsed && (
            <div
              role="region"
              aria-label="Primary flight controls"
              className="cockpit-panel w-full flex flex-wrap items-center justify-between gap-3 rounded-lg px-4 py-2.5"
            >
              {/* Thrust Quadrant */}
              <div
                data-tour="hud-throttle"
                className="flex items-center gap-2.5 min-w-[235px]"
              >
                <div className="flex flex-col">
                  <span className="font-mono-num text-[10px] font-semibold tracking-wider text-[#90a0b2]">
                    THRUST (Q/E)
                  </span>
                  <div className="mt-1 flex items-center gap-2">
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={throttlePct}
                      onChange={(e) => onThrottleChange(Number(e.target.value) / 100)}
                      className="sim-slider w-28"
                      aria-label="Engine Throttle Percentage"
                    />
                    <span className="font-mono-num text-xs font-bold text-[#9bc9ef] w-9 text-right tabular-nums">
                      {throttlePct}%
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={onEngageToga}
                  aria-pressed={inputs.throttle >= 0.98}
                  className={`min-h-[34px] px-3 py-1.5 rounded-md font-mono-num text-[11px] font-bold tracking-wider transition-colors border cursor-pointer ${FOCUS_RING} ${
                    inputs.throttle >= 0.98
                      ? 'border-[#5fa4dc] bg-[#3b82b6] text-white'
                      : 'cockpit-bezel text-[#d8e1ea] hover:border-[#5fa4dc] hover:text-white'
                  }`}
                  title="Engage 100% TO/GA Takeoff & Go-Around Thrust"
                >
                  TOGA
                </button>
              </div>

              {/* Flight Surfaces, Gear & Braking */}
              <div
                data-tour="hud-flaps-gear"
                className="flex flex-wrap items-center gap-2.5 border-l border-[#2c3847] pl-3"
              >
                <div className="flex items-center gap-1.5">
                  <span className="font-mono-num text-[10px] font-semibold tracking-wider text-[#90a0b2]">
                    FLAPS (F)
                  </span>
                  <div
                    role="group"
                    aria-label="Flap detent selector"
                    className="cockpit-bezel flex items-center gap-0.5 p-0.5 rounded-md"
                  >
                    {FLAP_DETENTS.map((deg, idx) => (
                      <button
                        key={deg}
                        type="button"
                        onClick={() => onFlapsChange(idx)}
                        aria-pressed={inputs.flapsIndex === idx}
                        className={`min-h-[28px] px-2 py-1 rounded-sm text-[11px] font-mono-num font-bold transition-colors cursor-pointer ${FOCUS_RING} ${
                          inputs.flapsIndex === idx
                            ? 'bg-[#3b82b6] text-white'
                            : 'text-[#b6c3d0] hover:bg-white/10 hover:text-white'
                        }`}
                      >
                        {deg === 0 ? 'UP' : deg}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center gap-1.5 border-l border-[#2c3847] pl-2.5">
                  <button
                    type="button"
                    onClick={onToggleGear}
                    aria-pressed={inputs.gearDown}
                    className={`min-h-[34px] px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap border cursor-pointer ${FOCUS_RING} ${
                      inputs.gearDown
                        ? 'bg-[#1c3245] border-[#5fa4dc] text-white'
                        : 'border-[#303d4d] bg-[#16202b] text-[#c5d0dc] hover:bg-[#1e2a38]'
                    }`}
                  >
                    Gear {inputs.gearDown ? 'DN' : 'UP'} (G)
                  </button>

                  <button
                    type="button"
                    onClick={onToggleReverse}
                    aria-pressed={inputs.reverseThrust}
                    className={`min-h-[34px] px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap border cursor-pointer ${FOCUS_RING} ${
                      inputs.reverseThrust
                        ? 'border-amber-400 bg-amber-600 text-white font-bold'
                        : 'border-[#303d4d] bg-[#16202b] text-[#c5d0dc] hover:bg-[#1e2a38]'
                    }`}
                  >
                    Rev
                  </button>

                  <button
                    type="button"
                    onClick={onToggleParkingBrake}
                    aria-pressed={inputs.parkingBrake || (inputs.brakes >= 0.85 && state.groundSpeedKt > 1)}
                    className={`min-h-[34px] px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap border cursor-pointer ${FOCUS_RING} ${
                      inputs.brakes >= 0.85 && state.groundSpeedKt > 1
                        ? 'border-amber-400 bg-amber-600 text-white font-bold'
                        : inputs.parkingBrake
                        ? 'border-rose-500 bg-rose-700 text-white font-bold'
                        : 'border-[#303d4d] bg-[#16202b] text-[#c5d0dc] hover:bg-[#1e2a38]'
                    }`}
                    title="Hold SPACE for instant hard braking (30→10 kt in ~4s) · Tap when stopped for Parking Brake"
                  >
                    {inputs.brakes >= 0.85 && state.groundSpeedKt > 1
                      ? 'HARD BRK'
                      : inputs.parkingBrake
                      ? 'P.Brk ON'
                      : 'Brake (Space)'}
                  </button>
                </div>
              </div>

              {/* Uncrowded Camera Deck: 5 Primary Views + Accessible More Views Popover */}
              <div
                ref={cameraMenuRef}
                data-tour="hud-cameras"
                className="relative flex items-center gap-1.5 border-l border-[#2c3847] pl-3"
              >
                <Camera className="w-4 h-4 text-[#7fb8e8] shrink-0" aria-hidden="true" />
                <div
                  role="group"
                  aria-label="Primary camera views"
                  className="cockpit-bezel flex items-center gap-0.5 p-0.5 rounded-md"
                >
                  {PRIMARY_CAMERAS.map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => {
                        setCameraMenuOpen(false);
                        onCameraModeChange(m);
                      }}
                      aria-pressed={cameraMode === m}
                      className={`min-h-[28px] px-2 py-1 rounded-sm text-[11px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${FOCUS_RING} ${
                        cameraMode === m
                          ? 'bg-[#3b82b6] text-white'
                          : 'text-[#b6c3d0] hover:bg-white/10 hover:text-white'
                      }`}
                    >
                      {CAMERA_LABELS[m]}
                    </button>
                  ))}

                  <button
                    type="button"
                    onClick={() => setCameraMenuOpen((v) => !v)}
                    aria-haspopup="menu"
                    aria-expanded={cameraMenuOpen}
                    aria-controls="hud-extra-cameras"
                    className={`flex min-h-[28px] items-center gap-1 px-2 py-1 rounded-sm text-[11px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${FOCUS_RING} ${
                      isExtraCameraActive || cameraMenuOpen
                        ? 'bg-[#3b82b6] text-white'
                        : 'text-[#b6c3d0] hover:bg-white/10 hover:text-white'
                    }`}
                    title="More camera angles (Shortcut: V)"
                  >
                    <span>{isExtraCameraActive ? CAMERA_LABELS[cameraMode] : 'More'}</span>
                    <ChevronUp
                      className={`w-3 h-3 transition-transform ${cameraMenuOpen ? 'rotate-180' : ''}`}
                      aria-hidden="true"
                    />
                  </button>
                </div>

                {cameraMenuOpen && (
                  <div
                    id="hud-extra-cameras"
                    role="menu"
                    aria-label="Additional camera angles"
                    className="cockpit-popover absolute bottom-full right-0 mb-2 z-40 w-44 rounded-lg p-1.5 grid grid-cols-2 gap-1"
                  >
                    {EXTRA_CAMERAS.map((m) => (
                      <button
                        key={m}
                        type="button"
                        role="menuitemradio"
                        aria-checked={cameraMode === m}
                        onClick={() => {
                          setCameraMenuOpen(false);
                          onCameraModeChange(m);
                        }}
                        className={`min-h-[34px] rounded-sm px-2.5 py-1.5 text-left text-xs font-semibold transition-colors cursor-pointer ${FOCUS_RING} ${
                          cameraMode === m
                            ? 'bg-[#3b82b6] text-white'
                            : 'text-[#d8e1ea] hover:bg-white/10 hover:text-white'
                        }`}
                      >
                        {CAMERA_LABELS[m]}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
