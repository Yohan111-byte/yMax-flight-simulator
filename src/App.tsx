import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AIAircraftState,
  ATCMessage,
  ActiveWarning,
  AircraftCustomization,
  AircraftId,
  AirportData,
  AirportZoneId,
  AutobrakeMode,
  AutopilotState,
  CameraMode,
  ChatMessageItem,
  ControlInputs,
  CrashReport,
  FlightHistoryItem,
  FlightLogEntry,
  FlightPlan,
  FlightReplayFrame,
  FlightState,
  GroundOpsState,
  HudLayoutConfig,
  LandingGrade,
  LandingReport,
  LiveFlightPhase,
  LiveryId,
  MissionDefinition,
  MultiplayerRoom,
  NearbyGateInfo,
  OverheadSystemsState,
  PilotFlightMode,
  PilotProfileData,
  PilotProgressionState,
  PlayerRole,
  RemotePilotState,
  SharedFlightRecord,
  SimSettings,
  SpawnType,
  StaffJob,
  TerrainProvider,
  TopBarActionId,
  WeatherState,
  WeightBalanceConfig,
} from './types/flight';
import {
  WORLD_AIRPORTS,
  findAirportByIcao,
  findNearestAirport,
  haversineNm,
} from './data/airports';
import { LIVERIES, WEATHER_PRESETS } from './data/liveries';
import { AIRCRAFT_FLEET, AIRCRAFT_PROGRESSION_ORDER } from './data/worldData';
import { getExtraAircraftMeta } from './data/extraAircraft';
import {
  buildAll35TerminalGates,
  CarryOnBagItem,
  pickWeightedPassengerAircraftId,
  TerminalGateConfig,
  TerminalShopItem,
} from './data/terminalGates';
import { createInitialFlightState } from './sim/physics';
import { DEFAULT_KEY_BINDINGS, DEFAULT_OVERHEAD_SYSTEMS } from './sim/AircraftController';
import { ATCSystem } from './sim/ATCSystem';
import { generateRouteWaypoints } from './sim/GPSSystem';
import { AirportLifeAudio } from './sim/airportAudio';
import {
  TerminalFlightBoardRow,
  TerminalInteractionPrompt,
} from './sim/airportTerminalScene';
import { CabinLayoutMeta, CabinLightingMode } from './sim/aircraftCabin';
import {
  PassengerAutoCaptainUpdate,
  PassengerFlightStage,
} from './sim/passengerAutoCaptain';
import { FlightViewport, FlightViewportHandle } from './components/FlightViewport';
import {
  AirportTerminalViewport,
  AirportTerminalViewportHandle,
} from './components/AirportTerminalViewport';
import {
  AirportTerminalHUD,
  TerminalPaAnnouncement,
} from './components/AirportTerminalHUD';
import { PassengerCabinHUD } from './components/PassengerCabinHUD';
import { GlassHUD, MenuTabId } from './components/GlassHUD';
import {
  ATCPanelModal,
  CrashModal,
  GPSAndChatFloating,
  OverheadPanelModal,
  ReplayControlBar,
} from './components/CockpitPanels';
import { MainMenuOverlay } from './components/MainMenuOverlay';
import { HomeScreen } from './components/HomeScreen';
import { AdminPanelModal, LocalGiftPayload } from './components/AdminPanelModal';
import { WipGateScreen } from './components/WipGateScreen';
import { AppTourModal, TourStep } from './components/AppTourModal';
import { TouchscreenOverlay } from './components/TouchscreenOverlay';
import { FlightToolTab, FlightToolsPanel } from './components/FlightToolsPanel';
import { SimClippyBot } from './components/SimClippyBot';
import { TeamRewardsModal } from './components/TeamRewardsModal';
import {
  ProgressionHubModal,
  ProgressionHubTab,
} from './components/ProgressionHubModal';
import {
  DlcRewardsState,
  isAircraftUnlocked,
  loadDlcRewardsState,
  redeemDlcCode,
  unlockAllOwnerAccess,
} from './data/dlcRewards';
import {
  ACHIEVEMENTS_CATALOG,
  calculateLandingRewards,
  canPurchaseAircraft,
  DAILY_LOGIN_REWARDS,
  DAILY_WEEKLY_CHALLENGES,
  evaluateAchievementsAndMissions,
  FLIGHT_CONTRACTS,
  getLevelInfoForXp,
  getTodayIsoDate,
  loadProgressionState,
  PROGRESSION_MISSIONS,
  saveProgressionState,
} from './data/progression';
import {
  SimLaunchLoadingConfig,
  SimLaunchLoadingOverlay,
} from './components/SimLaunchLoadingOverlay';
import type { User } from 'firebase/auth';
import {
  loadCloudFlightSave,
  loadCloudMaglevSave,
  PORTAL_RESET_EPOCH,
  saveCloudFlightSave,
  saveCloudMaglevSave,
  signOutFirebase,
  subscribeToAuth,
  wipeClientPortalSessionAndStorage,
} from './firebase';
import { FirebaseAuthModal } from './components/FirebaseAuthModal';
import {
  FlightTrainingDifficulty,
  FlightTrainingStepEvents,
  FlightTrainingTelemetry,
} from './sim/flightTrainingCourse';
import { PortalSplitHome } from './components/PortalSplitHome';
import { MaglevApp } from './components/maglev/MaglevApp';
import {
  computeLevelFromXp as computeMaglevLevelFromXp,
  createDefaultMaglevSave,
  evaluateUnlockedTrains,
  JOURNEYS as MAGLEV_JOURNEYS,
  loadMaglevSave,
  saveMaglevSave,
  TRAINS as MAGLEV_TRAINS,
} from './maglev/data';
import type { JourneyId as MaglevJourneyId, MaglevSaveData, TrainId as MaglevTrainId } from './maglev/types';
import { recordFlightLandingEngagement, resetEngagementState } from './utils/platformEngagement';
import {
  applyGraphicsTierDomClass,
  applyThemeModeDomClass,
  GraphicsTier,
  loadGraphicsTier,
  loadThemeMode,
  saveGraphicsTier,
  saveThemeMode,
  ThemeMode,
} from './utils/fastMode';

const INITIAL_AIRPORT = WORLD_AIRPORTS[0]; // KSEA - Seattle-Tacoma International Airport
const INITIAL_RUNWAY = INITIAL_AIRPORT.runways[0].ident; // 16L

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

const DEFAULT_HUD_LAYOUT: HudLayoutConfig = {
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

const DEFAULT_SETTINGS: SimSettings = {
  terrainProvider: 'google-earth',
  graphicsQuality: 'high',
  unitSystem: 'aviation',
  audioEnabled: true,
  audioVolume: 0.55,
  warningsEnabled: true,
  crashDetectionEnabled: true,
  buildingCollisionsEnabled: true,
  aircraftCollisionsEnabled: true,
  showTouchControls: false,
  showAvionics: true,
  showGpsPanel: false,
  showAtcPanel: false,
  showOverheadPanel: false,
  showChatPanel: false,
  aiTrafficEnabled: true,
  showMultiplayerLabels: true,
  voiceCalloutsEnabled: true,
  baroStd: false,
  controlSensitivity: 1.0,
  rudderSensitivity: 1.0,
  cloudDensity: 1.0,
  buildingDensity: 'normal',
  cameraDistance: 46,
  cameraHeight: 7.5,
  cameraFovOffset: 0,
  uiStyle: 'new',
  liquidGlassUi: false,
  hudLayout: DEFAULT_HUD_LAYOUT,
  keyBindings: { ...DEFAULT_KEY_BINDINGS },
};

const DEFAULT_PILOT_PROFILE: PilotProfileData = {
  username: 'Commander',
  callsign: `YMAX${Math.floor(100 + Math.random() * 899)}`,
  airlineName: 'yMaxAir',
  airlineCode: 'YMX',
  flightHours: 18.4,
  totalDistanceNm: 6420,
  xp: 2450,
  level: 4,
  rankTitle: 'Senior First Officer',
  successfulLandings: 14,
  bestLandingScore: 96,
  airportsVisited: ['KSEA', 'KSFO', 'KLAX', 'KJFK', 'EGLL'],
  completedMissions: [],
  friends: [],
  airlineRoutes: [
    { id: 'KSEA-KSFO', fromIcao: 'KSEA', toIcao: 'KSFO', aircraftId: 'b738', dailyFlights: 4 },
    { id: 'KJFK-EGLL', fromIcao: 'KJFK', toIcao: 'EGLL', aircraftId: 'a320', dailyFlights: 2 },
  ],
};

const FALLBACK_ROOMS: MultiplayerRoom[] = [
  {
    id: 'global-1',
    name: 'Global Operations #1 (Real-Time ATC)',
    region: 'Worldwide',
    maxPlayers: 64,
    onlinePlayers: 4,
    weatherPreset: 'Scattered Clouds',
    timeOfDay: 'Live UTC',
    description: 'Primary worldwide commercial aviation server.',
    isPrivate: false,
  },
  {
    id: 'na-west',
    name: 'North America West (KSEA / KSFO / KLAX)',
    region: 'North America',
    maxPlayers: 48,
    onlinePlayers: 3,
    weatherPreset: 'Clear Skies',
    timeOfDay: '14:30 Local',
    description: 'US West Coast & Rocky Mountain corridors.',
    isPrivate: false,
  },
  {
    id: 'na-east',
    name: 'North America East (KJFK / KATL / KMIA)',
    region: 'North America',
    maxPlayers: 48,
    onlinePlayers: 2,
    weatherPreset: 'Scattered Clouds',
    timeOfDay: '16:00 Local',
    description: 'Eastern Seaboard & Transatlantic departures.',
    isPrivate: false,
  },
  {
    id: 'eu-central',
    name: 'Europe Central (EGLL / LFPG / EDDF / LOWI)',
    region: 'Europe',
    maxPlayers: 48,
    onlinePlayers: 5,
    weatherPreset: 'Overcast',
    timeOfDay: '13:00 CET',
    description: 'European capitals and Alpine approaches.',
    isPrivate: false,
  },
];

interface SignedInUser {
  id: string;
  username: string;
  callsign: string;
  signedIn: boolean;
}

function playCabinChime(enabled: boolean, volume: number) {
  if (!enabled || volume <= 0.01) return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const playTone = (freq: number, start: number, dur: number) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(Math.min(0.18, volume * 0.24), start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + dur + 0.05);
    };
    playTone(880, now, 0.35);
    playTone(659.25, now + 0.28, 0.55);
    window.setTimeout(() => {
      ctx.close().catch(() => {});
    }, 1200);
  } catch {
    // ignore audio block
  }
}

function buildLocalDefaultFlights(depIcao: string): SharedFlightRecord[] {
  const cleanDep = depIcao.toUpperCase();
  const dests =
    cleanDep === 'KSEA'
      ? ['KSFO', 'KJFK', 'OMDB']
      : cleanDep === 'KSFO'
      ? ['KSEA', 'KLAX', 'RJTT']
      : cleanDep === 'KJFK'
      ? ['EGLL', 'KSEA', 'KMIA']
      : ['KSEA', 'KSFO', 'EGLL'];
  const now = Date.now();
  return [
    {
      id: `ai-${cleanDep.toLowerCase()}-sea`,
      flightNumber: 'SE 402',
      airlineId: 'southeast-air',
      aircraftId: 'b738',
      departureIcao: cleanDep,
      destinationIcao: dests[0],
      gate: 'A1',
      scheduledTime: '14:45',
      phase: 'BOARDING',
      isHumanPilot: false,
      pilotId: null,
      pilotCallsign: 'CAPT-AI',
      jetwayConnected: true,
      cabinDoorOpen: true,
      seatbeltSign: true,
      cabinLightsMode: 'bright',
      baggageLoaded: true,
      fueled: true,
      checkedInCount: 38,
      boardedCount: 22,
      maxSeats: 72,
      occupiedSeats: {
        '2A': 'Elena M.',
        '2F': 'Marcus R.',
        '4C': 'Kenji T.',
        '5A': 'Priya S.',
        '7D': 'Liam K.',
      },
      flightProgress: 0,
      altitudeFt: 0,
      iasKt: 0,
      pitchDeg: 0,
      rollDeg: 0,
      headingDeg: 164,
      lat: 47.449,
      lon: -122.3093,
      updatedAt: now,
    },
    {
      id: `ai-${cleanDep.toLowerCase()}-spr`,
      flightNumber: 'SP 819',
      airlineId: 'sperit',
      aircraftId: 'a320',
      departureIcao: cleanDep,
      destinationIcao: dests[1],
      gate: 'A2',
      scheduledTime: '15:20',
      phase: 'CHECK_IN',
      isHumanPilot: false,
      pilotId: null,
      pilotCallsign: 'CAPT-AI',
      jetwayConnected: true,
      cabinDoorOpen: true,
      seatbeltSign: true,
      cabinLightsMode: 'bright',
      baggageLoaded: false,
      fueled: true,
      checkedInCount: 19,
      boardedCount: 0,
      maxSeats: 72,
      occupiedSeats: { '3B': 'Noah W.', '6F': 'Sofia L.' },
      flightProgress: 0,
      altitudeFt: 0,
      iasKt: 0,
      pitchDeg: 0,
      rollDeg: 0,
      headingDeg: 164,
      lat: 47.449,
      lon: -122.3093,
      updatedAt: now,
    },
    {
      id: `ai-${cleanDep.toLowerCase()}-dxb`,
      flightNumber: 'DX 204',
      airlineId: 'flydxb',
      aircraftId: pickWeightedPassengerAircraftId(),
      departureIcao: cleanDep,
      destinationIcao: dests[2],
      gate: 'A3',
      scheduledTime: '16:05',
      phase: 'BOARDING',
      isHumanPilot: false,
      pilotId: null,
      pilotCallsign: 'CAPT-AI',
      jetwayConnected: true,
      cabinDoorOpen: true,
      seatbeltSign: true,
      cabinLightsMode: 'bright',
      baggageLoaded: true,
      fueled: true,
      checkedInCount: 54,
      boardedCount: 31,
      maxSeats: 72,
      occupiedSeats: { '1A': 'Amina H.', '4F': 'Omar Z.', '8C': 'Chloe B.' },
      flightProgress: 0,
      altitudeFt: 0,
      iasKt: 0,
      pitchDeg: 0,
      rollDeg: 0,
      headingDeg: 164,
      lat: 47.449,
      lon: -122.3093,
      updatedAt: now,
    },
  ];
}

export default function App() {
  const viewportRef = useRef<FlightViewportHandle | null>(null);
  const terminalViewportRef = useRef<AirportTerminalViewportHandle | null>(null);
  const airportAudioRef = useRef<AirportLifeAudio | null>(null);
  const atcRef = useRef<ATCSystem>(new ATCSystem());
  const wsRef = useRef<WebSocket | null>(null);

  const [homeScreenOpen, setHomeScreenOpen] = useState(true);
  const [graphicsTier, setGraphicsTier] = useState<GraphicsTier>(() => loadGraphicsTier());
  const [themeMode, setThemeMode] = useState<ThemeMode>(() => loadThemeMode());
  const [portalResetNotice, setPortalResetNotice] = useState<string | null>(null);
  const fastMode = graphicsTier === 'low';

  useEffect(() => {
    applyGraphicsTierDomClass(graphicsTier);
  }, [graphicsTier]);

  useEffect(() => {
    applyThemeModeDomClass(themeMode);
  }, [themeMode]);

  const handleToggleThemeMode = useCallback(() => {
    setThemeMode((prev) => {
      const next: ThemeMode = prev === 'dark' ? 'light' : 'dark';
      saveThemeMode(next);
      return next;
    });
  }, []);

  const [tourOpen, setTourOpen] = useState(false);
  const [tourPreviewTouch, setTourPreviewTouch] = useState(false);
  const [adminOpen, setAdminOpen] = useState(false);
  const [wipUnlocked, setWipUnlocked] = useState(false);
  const [toolsOpen, setToolsOpen] = useState(false);
  const [toolsTab, setToolsTab] = useState<FlightToolTab>('checklists');
  const [photoModeActive, setPhotoModeActive] = useState(false);
  const [cabinPaToast, setCabinPaToast] = useState<{ title: string; text: string } | null>(null);
  const cabinPaTimerRef = useRef<number | null>(null);

  const [menuOpen, setMenuOpen] = useState(false);
  const [isFirstLaunch, setIsFirstLaunch] = useState(false);
  const [menuTab, setMenuTab] = useState<MenuTabId>('home');
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [introSplashStage, setIntroSplashStage] = useState<'visible' | 'fading' | 'hidden'>(
    'hidden'
  );

  // Hidden Admin Panel shortcut (Ctrl+Alt+X with 2-Step Verification)
  // Leaked Ctrl+Alt+3 shortcut removed -> shows message instead
  const [trollShortcutMessage, setTrollShortcutMessage] = useState<string | null>(null);
  const trollTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const onGlobalKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.altKey && (e.code === 'KeyX' || e.key.toLowerCase() === 'x')) {
        e.preventDefault();
        e.stopPropagation();
        setAdminOpen((prev) => !prev);
      } else if (e.ctrlKey && e.altKey && (e.code === 'Digit3' || e.key === '3')) {
        e.preventDefault();
        e.stopPropagation();
        setTrollShortcutMessage("You ain't gettin' anythin kid.");
        if (trollTimerRef.current) window.clearTimeout(trollTimerRef.current);
        trollTimerRef.current = window.setTimeout(() => setTrollShortcutMessage(null), 4200);
      }
    };
    window.addEventListener('keydown', onGlobalKeyDown, true);
    return () => {
      window.removeEventListener('keydown', onGlobalKeyDown, true);
      if (trollTimerRef.current) window.clearTimeout(trollTimerRef.current);
    };
  }, []);

  const [showOverhead, setShowOverhead] = useState(false);
  const [showAtc, setShowAtc] = useState(false);
  const [showGps, setShowGps] = useState(false);
  const [showChat, setShowChat] = useState(false);
  const [showClippy, setShowClippy] = useState(false);

  // --- Rebuilt Airport Terminal, PA Boarding & Real Aircraft Cabin State ---
  const [playerRole, setPlayerRole] = useState<PlayerRole>('pilot');
  const [pilotFlightMode, setPilotFlightMode] = useState<PilotFlightMode>('free');
  const [staffJob, setStaffJob] = useState<StaffJob>('checkin');
  const [worldView, setWorldView] = useState<'flight' | 'airport'>('flight');
  const [sharedFlights, setSharedFlights] = useState<SharedFlightRecord[]>(() =>
    buildLocalDefaultFlights(INITIAL_AIRPORT.icao)
  );
  const [activeFlightId, setActiveFlightId] = useState<string | null>(
    `ai-${INITIAL_AIRPORT.icao.toLowerCase()}-sea`
  );
  const [currentAirportZone, setCurrentAirportZone] = useState<AirportZoneId>('checkin');
  const [playerAirportPos, setPlayerAirportPos] = useState<{ x: number; z: number }>({
    x: 0,
    z: 21,
  });
  const [nearbyTerminalPrompt, setNearbyTerminalPrompt] =
    useState<TerminalInteractionPrompt | null>(null);
  const [boardingReady, setBoardingReady] = useState(false);
  const [selectedCabinSeatId, setSelectedCabinSeatId] = useState<string>('6A');
  const [selectedBoardFlightNumber, setSelectedBoardFlightNumber] = useState<string>('YMX247');
  const [terminalPaAnnouncement, setTerminalPaAnnouncement] =
    useState<TerminalPaAnnouncement | null>(null);
  const [terminalStatusNote, setTerminalStatusNote] = useState<string | null>(null);
  const [showFidsModal, setShowFidsModal] = useState(false);
  const [playerCash, setPlayerCash] = useState<number>(250);
  const [carryOnBag, setCarryOnBag] = useState<CarryOnBagItem[]>([]);
  const [activeShopModal, setActiveShopModal] = useState<'bistro' | 'duty-free' | null>(null);
  const [wsConnected, setWsConnected] = useState<boolean>(false);
  const terminalNoteTimerRef = useRef<number | null>(null);

  // Real Aircraft Cabin Passenger Mode (runs directly inside FlightViewport on the REAL aircraft!)
  const [passengerAutoFly, setPassengerAutoFly] = useState(false);
  const [passengerSessionSeed, setPassengerSessionSeed] = useState<number>(() =>
    Math.floor(Date.now() % 1_000_000)
  );
  const [passengerAssignedAircraftId, setPassengerAssignedAircraftId] = useState<AircraftId>(() =>
    pickWeightedPassengerAircraftId()
  );
  const [passengerDestAirport, setPassengerDestAirport] = useState<AirportData | null>(null);
  const [passengerFlightNumber, setPassengerFlightNumber] = useState<string>('YMX247');
  const [passengerStage, setPassengerStage] = useState<PassengerFlightStage>('PRE_DEPARTURE');
  const [passengerStageLabel, setPassengerStageLabel] = useState<string>('Cleared for Departure');
  const [passengerSeatbeltOn, setPassengerSeatbeltOn] = useState<boolean>(true);
  const [seatedCabinSeatId, setSeatedCabinSeatId] = useState<string | null>(null);
  const [cabinLightingMode, setCabinLightingMode] = useState<CabinLightingMode>('sky');
  const [cabinLayout, setCabinLayout] = useState<CabinLayoutMeta | null>(null);
  const [activeCabinDeck, setActiveCabinDeck] = useState<1 | 2>(1);
  const [dlcState, setDlcState] = useState<DlcRewardsState>(() => loadDlcRewardsState());
  const [progression, setProgression] = useState<PilotProgressionState>(() =>
    loadProgressionState(loadDlcRewardsState(), 'Captain')
  );
  const progressionRef = useRef<PilotProgressionState>(progression);
  progressionRef.current = progression;
  const [progressionHubOpen, setProgressionHubOpen] = useState(false);
  const [progressionHubTab, setProgressionHubTab] = useState<ProgressionHubTab>('shop');
  const [landingRewardSummary, setLandingRewardSummary] = useState<{
    moneyEarned: number;
    xpEarned: number;
    grade: LandingGrade;
    moneyBreakdown: Array<{ label: string; amount: number }>;
    xpBreakdown: Array<{ label: string; amount: number }>;
    leveledUpTo?: number | null;
  } | null>(null);
  const airborneSecAccumRef = useRef<number>(0);
  const airborneMinutesPaidThisFlightRef = useRef<number>(0);

  const [dlcFeedback, setDlcFeedback] = useState<{
    type: 'success' | 'error' | 'info';
    text: string;
  } | null>(null);
  const [rewardsModalOpen, setRewardsModalOpen] = useState<boolean>(true);
  const [sonicBoomBanner, setSonicBoomBanner] = useState<boolean>(false);
  const sonicBoomTimerRef = useRef<number | null>(null);
  const pendingBoardRealRef = useRef<{
    departureAirport: AirportData;
    runwayIdent: string;
    destinationAirport: AirportData | null;
    flightNumber: string;
    seatId: string;
  } | null>(null);

  const [aircraftId, setAircraftId] = useState<AircraftId>(() => {
    const initProg = loadProgressionState(loadDlcRewardsState(), 'Captain');
    return initProg.activeAircraftId || 'c172';
  });
  const [simRate, setSimRate] = useState<1 | 2 | 4>(1);
  const [smokeEnabled, setSmokeEnabled] = useState(false);
  const [cameraMode, setCameraMode] = useState<CameraMode>('chase');
  const [liveryId, setLiveryId] = useState<LiveryId>(() => {
    const keys = Object.keys(LIVERIES) as LiveryId[];
    if (keys.length === 0) return 'southeast-air';
    return keys[Math.floor(Math.random() * keys.length)];
  });
  const handleSelectLivery = useCallback((id: LiveryId) => {
    const safeId: LiveryId = LIVERIES[id] ? id : 'southeast-air';
    setLiveryId(safeId);
  }, []);
  const [flightPlan, setFlightPlan] = useState<FlightPlan | null>(null);
  const [autobrake, setAutobrake] = useState<AutobrakeMode>('off');
  const [weightBalance, setWeightBalance] = useState<WeightBalanceConfig>({
    passengers: 2,
    cargoKg: 35,
  });

  // Automatically keep passenger & cargo weight realistic for the active aircraft (prevents 737 weight crushing C172/small planes!)
  useEffect(() => {
    const extraMeta = getExtraAircraftMeta(aircraftId);
    if (extraMeta) {
      setWeightBalance({ passengers: extraMeta.defaultPax, cargoKg: extraMeta.defaultCargoKg });
      return;
    }
    const defaults: Partial<Record<AircraftId, WeightBalanceConfig>> = {
      c172: { passengers: 2, cargoKg: 35 },
      kingair350: { passengers: 7, cargoKg: 180 },
      learjet45: { passengers: 6, cargoKg: 160 },
      es30: { passengers: 22, cargoKg: 380 },
      atr72: { passengers: 54, cargoKg: 850 },
      b737_700: { passengers: 118, cargoKg: 1400 },
      a320: { passengers: 142, cargoKg: 1800 },
      b738: { passengers: 148, cargoKg: 1900 },
      b737_max8: { passengers: 146, cargoKg: 1900 },
      b787_9: { passengers: 242, cargoKg: 4800 },
      a380: { passengers: 440, cargoKg: 9500 },
      concorde: { passengers: 84, cargoKg: 1200 },
      cyberfly: { passengers: 4, cargoKg: 80 },
    };
    setWeightBalance(defaults[aircraftId] || { passengers: 148, cargoKg: 1900 });
  }, [aircraftId]);

  // Launch Overlay, Firebase Auth & Cloud Progression, and Flight Sim Ring Training
  const [launchLoading, setLaunchLoading] = useState<SimLaunchLoadingConfig | null>(null);
  const handleDismissLaunchLoading = useCallback(() => setLaunchLoading(null), []);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [firebaseAuthOpen, setFirebaseAuthOpen] = useState(false);
  const [firebaseAuthInitialMenu, setFirebaseAuthInitialMenu] = useState<'login' | 'signup'>('login');
  const [authGateNotice, setAuthGateNotice] = useState<string | null>(null);
  const [pendingPortalAfterAuth, setPendingPortalAfterAuth] = useState<'maglev' | 'flight' | null>(null);
  const [guestPlaysUsed, setGuestPlaysUsed] = useState<number>(() => {
    try {
      const raw = Number(localStorage.getItem('ymax_guest_plays_used_v1') || '0');
      return Number.isFinite(raw) && raw > 0 ? Math.floor(raw) : 0;
    } catch {
      return 0;
    }
  });
  const openFirebaseAuthModal = useCallback((menu: 'login' | 'signup' = 'login', notice?: string | null) => {
    setFirebaseAuthInitialMenu(menu);
    setAuthGateNotice(notice ?? null);
    setFirebaseAuthOpen(true);
  }, []);

  useEffect(() => {
    if (firebaseUser && pendingPortalAfterAuth) {
      const target = pendingPortalAfterAuth;
      setPendingPortalAfterAuth(null);
      setAuthGateNotice(null);
      setFirebaseAuthOpen(false);
      if (target === 'maglev') {
        setActivePortal('maglev');
        syncMaglevToServer(loadMaglevSave());
      } else {
        setActivePortal('flight');
        setHomeScreenOpen(true);
      }
    }
  }, [firebaseUser, pendingPortalAfterAuth]);
  const [cloudSyncStatus, setCloudSyncStatus] = useState<'idle' | 'syncing' | 'synced' | 'error'>('idle');
  const [cloudError, setCloudError] = useState<string | null>(null);
  const [cloudHydratedUid, setCloudHydratedUid] = useState<string | null>(null);
  const [trainingStats, setTrainingStats] = useState<{ bestScore: number; completed: number }>({
    bestScore: 0,
    completed: 0,
  });
  const [flightTraining, setFlightTraining] = useState<FlightTrainingTelemetry | null>(null);
  const pendingTrainingDifficultyRef = useRef<FlightTrainingDifficulty | null>(null);

  const [logbook, setLogbook] = useState<FlightLogEntry[]>(() => {
    try {
      const saved = localStorage.getItem('ymax_flight_logbook');
      if (saved) return JSON.parse(saved);
    } catch {
      // ignore
    }
    return [];
  });

  const [landingReport, setLandingReport] = useState<LandingReport | null>(null);
  const [crashReport, setCrashReport] = useState<CrashReport | null>(null);
  const [crashModalVisible, setCrashModalVisible] = useState(false);
  const crashTimerRef = useRef<number | null>(null);
  const [warnings, setWarnings] = useState<ActiveWarning[]>([]);

  const [lastSpawn, setLastSpawn] = useState<{
    airport: AirportData;
    runway: string;
    spawnType: SpawnType;
    fuelPercent: number;
  }>({
    airport: INITIAL_AIRPORT,
    runway: INITIAL_RUNWAY,
    spawnType: 'runway',
    fuelPercent: 65,
  });

  const [activePortal, setActivePortal] = useState<'portal' | 'maglev' | 'flight'>('portal');
  const activePortalRef = useRef(activePortal);
  activePortalRef.current = activePortal;
  const [maglevSaveNonce, setMaglevSaveNonce] = useState(0);
  const [globalBroadcast, setGlobalBroadcast] = useState<{
    text: string;
    level: 'info' | 'event' | 'alert';
    updatedAt: number;
  } | null>(null);
  const [maintenanceBanner, setMaintenanceBanner] = useState(false);

  const maglevSummary = useMemo(() => {
    const m = loadMaglevSave();
    return {
      level: m.level,
      xp: m.xp,
      trainsCount: m.unlockedTrains.length,
    };
  }, [activePortal, maglevSaveNonce]);

  const applyLocalPortalReset = useCallback(async (epoch: string) => {
    const didWipe = await wipeClientPortalSessionAndStorage(epoch);
    if (!didWipe) return;
    resetEngagementState();
    saveMaglevSave(createDefaultMaglevSave());
    setMaglevSaveNonce((n) => n + 1);
    setSignedInUser(null);
    setPilotSessionToken(null);
    setFirebaseUser(null);
    setCloudHydratedUid(null);
    setCloudSyncStatus('idle');
    setProgression(loadProgressionState());
    setActivePortal('portal');
    setHomeScreenOpen(true);
    setPortalResetNotice(
      'All user accounts & logins have been reset. Please sign up or log in using Email or Google.'
    );
    setFirebaseAuthInitialMenu('signup');
    setFirebaseAuthOpen(true);
  }, []);

  useEffect(() => {
    void applyLocalPortalReset(PORTAL_RESET_EPOCH);
  }, [applyLocalPortalReset]);

  useEffect(() => {
    let alive = true;
    const pollPublicState = () => {
      fetch('/api/admin/public-state')
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (!alive || !data) return;
          setGlobalBroadcast(data.broadcastBanner || null);
          setMaintenanceBanner(Boolean(data.maintenanceMode));
          if (typeof data.resetEpoch === 'string' && data.resetEpoch) {
            void applyLocalPortalReset(data.resetEpoch);
          }
        })
        .catch(() => {});
    };
    pollPublicState();
    const id = window.setInterval(pollPublicState, 12000);
    return () => {
      alive = false;
      window.clearInterval(id);
    };
  }, []);

  const [overhead, setOverhead] = useState<OverheadSystemsState>({
    ...DEFAULT_OVERHEAD_SYSTEMS,
  });

  const [groundOps, setGroundOps] = useState<GroundOpsState>({
    pushbackActive: false,
    pushbackTurnDir: 0,
    fuelTruckConnected: false,
    baggageLoaderConnected: false,
    cateringTruckConnected: false,
    groundPowerConnected: false,
    jetwayConnected: false,
  });

  const [nearbyGateInfo, setNearbyGateInfo] = useState<NearbyGateInfo | null>(null);

  const [weather, setWeather] = useState<WeatherState>({
    ...WEATHER_PRESETS.scattered,
    timeOfDayHours: 14.5,
  });

  const [autopilot, setAutopilot] = useState<AutopilotState>({
    engaged: false,
    flightDirector: true,
    headingHold: true,
    targetHeadingDeg: 180,
    altitudeHold: true,
    targetAltitudeFt: 5000,
    speedHold: false,
    targetSpeedKt: 220,
    vsHold: false,
    targetVsFpm: 1500,
    lnav: false,
  });

  const [settings, setSettings] = useState<SimSettings>(() => {
    try {
      const saved = localStorage.getItem('ymax_flight_settings_v2');
      if (saved) {
        const parsed = JSON.parse(saved);
        return {
          ...DEFAULT_SETTINGS,
          ...parsed,
          terrainProvider: 'google-earth', // Permanently locked to Google Earth 3D across the entire simulator
          showTouchControls: false, // Always start OFF by default; toggled in Systems / Ground
          hudLayout: {
            ...DEFAULT_HUD_LAYOUT,
            ...(parsed.hudLayout || {}),
            topBarOrder:
              Array.isArray(parsed.hudLayout?.topBarOrder) &&
              parsed.hudLayout.topBarOrder.length === DEFAULT_TOP_BAR_ORDER.length
                ? parsed.hudLayout.topBarOrder
                : [...DEFAULT_TOP_BAR_ORDER],
            hiddenTopBarActions: Array.isArray(parsed.hudLayout?.hiddenTopBarActions)
              ? parsed.hudLayout.hiddenTopBarActions
              : [],
          },
          keyBindings: {
            ...DEFAULT_KEY_BINDINGS,
            ...(parsed.keyBindings || {}),
          },
        };
      }
    } catch {
      // ignore
    }
    return DEFAULT_SETTINGS;
  });

  const [pilotProfile, setPilotProfile] = useState<PilotProfileData>(() => {
    try {
      const saved = localStorage.getItem('ymax_flight_pilot_profile');
      if (saved) return { ...DEFAULT_PILOT_PROFILE, ...JSON.parse(saved) };
    } catch {
      // ignore
    }
    return DEFAULT_PILOT_PROFILE;
  });

  // Pilot account sign-in state (tracked by server for multiplayer & admin overview)
  const [signedInUser, setSignedInUser] = useState<SignedInUser | null>(null);
  const [pilotSessionToken, setPilotSessionToken] = useState<string | null>(() => {
    try {
      return localStorage.getItem('ymax_pilot_session_token');
    } catch {
      return null;
    }
  });
  const [authError, setAuthError] = useState<string | null>(null);
  const [accountNotice, setAccountNotice] = useState<string | null>(null);

  // Restore pilot session on load if token exists
  useEffect(() => {
    if (!pilotSessionToken) return;
    fetch('/api/auth/session', {
      headers: { Authorization: `Bearer ${pilotSessionToken}` },
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.user && data.user.signedIn) {
          setSignedInUser(data.user);
        } else {
          setPilotSessionToken(null);
          try {
            localStorage.removeItem('ymax_pilot_session_token');
          } catch {
            // ignore
          }
        }
      })
      .catch(() => {});
  }, [pilotSessionToken]);

  const handleUpdatePilotProfile = useCallback((patch: Partial<PilotProfileData>) => {
    setPilotProfile((prev) => {
      const next = { ...prev, ...patch };
      try {
        localStorage.setItem('ymax_flight_pilot_profile', JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const handleSignIn = useCallback(
    async (username: string, callsign: string) => {
      setAuthError(null);
      setAccountNotice(null);
      try {
        const res = await fetch('/api/auth/signin', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ username, callsign }),
        });
        const data = await res.json();
        if (!res.ok) {
          setAuthError(data.error || 'Could not sign in.');
          return;
        }
        setSignedInUser(data.user);
        setPilotSessionToken(data.sessionToken);
        try {
          localStorage.setItem('ymax_pilot_session_token', data.sessionToken);
        } catch {
          // ignore
        }
        handleUpdatePilotProfile({
          username: data.user.username,
          callsign: data.user.callsign,
        });
        // Unified Dual-Portal Sync: hydrate yMax Flight progression for signed-in account too
        const acctPlayerId = `acct_${data.user.username.toLowerCase().replace(/[^a-z0-9_-]/g, '_').slice(0, 32)}`;
        fetch(`/api/progression/${encodeURIComponent(acctPlayerId)}`)
          .then((r) => (r.ok ? r.json() : null))
          .then((progData) => {
            const remote = progData?.profile;
            if (remote && typeof remote === 'object') {
              setProgression((prev) => {
                const mergedXp = Math.max(prev.xp, Number(remote.xp) || 0);
                const mergedMoney = Math.max(prev.money, Number(remote.money) || 0);
                const mergedOwned = Array.from(
                  new Set([...prev.ownedAircraft, ...((remote.ownedAircraft || []) as AircraftId[])])
                );
                const lvlInfo = getLevelInfoForXp(mergedXp);
                const next: PilotProgressionState = {
                  ...prev,
                  playerId: acctPlayerId,
                  username: data.user.username,
                  xp: mergedXp,
                  money: mergedMoney,
                  level: lvlInfo.level,
                  rank: lvlInfo.rank,
                  ownedAircraft: mergedOwned,
                  totalLandings: Math.max(prev.totalLandings, Number(remote.totalLandings) || 0),
                  bestLandingScore: Math.max(prev.bestLandingScore, Number(remote.bestLandingScore) || 0),
                };
                saveProgressionState(next);
                return next;
              });
            } else {
              setProgression((prev) => {
                const next = { ...prev, playerId: acctPlayerId, username: data.user.username };
                saveProgressionState(next);
                return next;
              });
            }
          })
          .catch(() => {});
      } catch {
        setAuthError('Network error signing in.');
      }
    },
    [handleUpdatePilotProfile]
  );

  const handleSignOut = useCallback(async () => {
    const token = pilotSessionToken;
    setSignedInUser(null);
    setPilotSessionToken(null);
    try {
      localStorage.removeItem('ymax_pilot_session_token');
    } catch {
      // ignore
    }
    if (token) {
      fetch('/api/auth/signout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      }).catch(() => {});
    }
  }, [pilotSessionToken]);

  const [atcMessages, setAtcMessages] = useState<ATCMessage[]>(() => {
    atcRef.current.callsign = DEFAULT_PILOT_PROFILE.callsign;
    atcRef.current.resetForSpawn(INITIAL_AIRPORT, INITIAL_RUNWAY, true);
    return [...atcRef.current.messages];
  });

  const [selfPilotId, setSelfPilotId] = useState<string | null>(null);
  const [activeServerId, setActiveServerId] = useState<string>('global-1');
  const [multiplayerRooms, setMultiplayerRooms] = useState<MultiplayerRoom[]>(FALLBACK_ROOMS);
  const [remotePilots, setRemotePilots] = useState<RemotePilotState[]>([]);
  const [chatMessages, setChatMessages] = useState<ChatMessageItem[]>([
    {
      id: 'welcome-radio',
      timestamp: new Date().toISOString(),
      channel: 'GLOBAL',
      serverId: 'global-1',
      username: 'yMaxAir Ops',
      callsign: 'YMX-OPS',
      text: 'Welcome aboard yMaxAir! Global pilot radio frequency is live.',
    },
  ]);
  const [aiTraffic, setAiTraffic] = useState<AIAircraftState[]>([]);

  const replayBufferRef = useRef<FlightReplayFrame[]>([]);
  const lastRecordTimeRef = useRef<number>(0);
  const [replayActive, setReplayActive] = useState(false);
  const [replayPlaying, setReplayPlaying] = useState(false);
  const [replayIndex, setReplayIndex] = useState<number>(0);

  const [flightState, setFlightState] = useState<FlightState>(() =>
    createInitialFlightState(INITIAL_AIRPORT, INITIAL_RUNWAY, 'runway', 65, aircraftId)
  );
  const flightStateLatestRef = useRef<FlightState>(flightState);
  flightStateLatestRef.current = flightState;

  // Refs for stable single WebSocket connection (prevents ghost planes on state updates!)
  const activeServerIdRef = useRef(activeServerId);
  activeServerIdRef.current = activeServerId;
  const aircraftIdRef = useRef(aircraftId);
  aircraftIdRef.current = aircraftId;
  const liveryIdRef = useRef(liveryId);
  liveryIdRef.current = liveryId;
  const pilotProfileRef = useRef(pilotProfile);
  pilotProfileRef.current = pilotProfile;
  const sessionTokenRef = useRef(pilotSessionToken);
  sessionTokenRef.current = pilotSessionToken;
  const homeScreenOpenRef = useRef(homeScreenOpen);
  homeScreenOpenRef.current = homeScreenOpen;
  const crashReportRef = useRef(crashReport);
  crashReportRef.current = crashReport;

  const [controlInputs, setControlInputs] = useState<ControlInputs>({
    pitch: 0,
    roll: 0,
    yaw: 0,
    throttle: 0,
    reverseThrust: false,
    flapsIndex: 2,
    spoilers: false,
    gearDown: true,
    brakes: 0,
    parkingBrake: false,
    landingLights: false,
    strobeLights: false,
  });
  const [fps, setFps] = useState(60);

  // Single stable Multiplayer WebSocket connection (/api/ws)
  useEffect(() => {
    let ws: WebSocket | null = null;
    let reconnectTimer = 0;
    let telemetryTimer = 0;
    let closedByCleanup = false;

    const sendPilotSnapshot = () => {
      if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;
      const st = flightStateLatestRef.current;
      const profile = pilotProfileRef.current;
      const effectivePhase = crashReportRef.current
        ? 'CRASHED'
        : homeScreenOpenRef.current
        ? 'HOME'
        : st.phase;

      wsRef.current.send(
        JSON.stringify({
          type: 'pilot:update',
          serverId: activeServerIdRef.current,
          sessionToken: sessionTokenRef.current || undefined,
          username: profile.username,
          callsign: profile.callsign,
          aircraftId: aircraftIdRef.current,
          liveryId: liveryIdRef.current,
          lat: st.lat,
          lon: st.lon,
          altitudeMeters: st.altitudeMeters,
          headingRad: st.headingRad,
          pitchRad: st.pitchRad,
          rollRad: st.rollRad,
          groundSpeedKt: st.groundSpeedKt,
          phase: effectivePhase,
        })
      );
    };

    const connect = () => {
      if (closedByCleanup) return;
      try {
        const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        ws = new WebSocket(`${proto}//${window.location.host}/api/ws`);
        wsRef.current = ws;

        ws.onopen = () => {
          setWsConnected(true);
          sendPilotSnapshot();
        };

        ws.onmessage = (ev) => {
          try {
            const data = JSON.parse(ev.data);
            if (data.type === 'init') {
              if (data.selfId) setSelfPilotId(data.selfId);
              if (Array.isArray(data.rooms) && data.rooms.length > 0) {
                setMultiplayerRooms(data.rooms);
              }
              if (Array.isArray(data.pilots)) {
                setRemotePilots(data.pilots);
              }
              if (Array.isArray(data.chat) && data.chat.length > 0) {
                setChatMessages(data.chat);
              }
              if (Array.isArray(data.flights) && data.flights.length > 0) {
                setSharedFlights(data.flights);
              }
            } else if (data.type === 'flights:sync' && Array.isArray(data.flights)) {
              setSharedFlights(data.flights);
            } else if (data.type === 'flight:updated' && data.flight) {
              setSharedFlights((prev) => {
                const idx = prev.findIndex((f) => f.id === data.flight.id);
                if (idx === -1) return [data.flight, ...prev];
                const next = prev.slice();
                next[idx] = data.flight;
                return next;
              });
            } else if (data.type === 'flight:removed' && data.flightId) {
              setSharedFlights((prev) => prev.filter((f) => f.id !== data.flightId));
            } else if (data.type === 'pilot:joined' && data.pilot) {
              setRemotePilots((prev) => {
                const filtered = prev.filter((p) => p.id !== data.pilot.id);
                return [...filtered, data.pilot];
              });
            } else if (data.type === 'pilot:updated' && data.pilot) {
              setRemotePilots((prev) => {
                const idx = prev.findIndex((p) => p.id === data.pilot.id);
                if (idx === -1) return [...prev, data.pilot];
                const next = prev.slice();
                next[idx] = data.pilot;
                return next;
              });
            } else if (data.type === 'pilot:left') {
              const leftId = data.id || data.pilotId;
              if (leftId) {
                setRemotePilots((prev) => prev.filter((p) => p.id !== leftId));
              }
            } else if (data.type === 'chat:message' && data.message) {
              setChatMessages((prev) => {
                if (prev.some((m) => m.id === data.message.id)) return prev;
                return [...prev.slice(-79), data.message];
              });
            } else if (data.type === 'account:suspended' || data.type === 'account:deleted') {
              setSignedInUser(null);
              setPilotSessionToken(null);
              try {
                localStorage.removeItem('ymax_pilot_session_token');
              } catch {
                // ignore
              }
              setAccountNotice(
                data.message ||
                  (data.type === 'account:suspended'
                    ? 'Your pilot account has been suspended.'
                    : 'Your pilot account has been removed.')
              );
              setHomeScreenOpen(true);
            }
          } catch {
            // ignore malformed frames
          }
        };

        ws.onclose = () => {
          setWsConnected(false);
          if (!closedByCleanup) {
            reconnectTimer = window.setTimeout(connect, 3000);
          }
        };

        ws.onerror = () => {
          setWsConnected(false);
        };
      } catch {
        setWsConnected(false);
      }
    };

    connect();

    telemetryTimer = window.setInterval(() => {
      // Zero idle telemetry spam when browsing Portal or Home Screen
      if (activePortalRef.current !== 'flight' || homeScreenOpenRef.current) return;
      sendPilotSnapshot();
      if (viewportRef.current) {
        setAiTraffic(viewportRef.current.getAITraffic());
      }
    }, 320);

    return () => {
      closedByCleanup = true;
      setWsConnected(false);
      clearTimeout(reconnectTimer);
      clearInterval(telemetryTimer);
      ws?.close();
    };
  }, []);

  // Reliable REST chat sync when Chat opens or whenever WebSocket is reconnecting
  useEffect(() => {
    if (!showChat && wsConnected) return;
    let cancelled = false;
    const syncChatHistory = async () => {
      try {
        const res = await fetch('/api/multiplayer/chat');
        if (!res.ok || cancelled) return;
        const data = await res.json();
        if (!cancelled && Array.isArray(data.messages) && data.messages.length > 0) {
          setChatMessages((prev) => {
            const byId = new Map<string, ChatMessageItem>();
            for (const m of prev) byId.set(m.id, m);
            for (const m of data.messages as ChatMessageItem[]) byId.set(m.id, m);
            return Array.from(byId.values()).slice(-80);
          });
        }
      } catch {
        // ignore transient fetch errors
      }
    };
    syncChatHistory();
    if (!wsConnected) {
      const pollId = window.setInterval(syncChatHistory, 4000);
      return () => {
        cancelled = true;
        window.clearInterval(pollId);
      };
    }
    return () => {
      cancelled = true;
    };
  }, [showChat, wsConnected]);

  useEffect(() => {
    if (!replayActive || !replayPlaying) return;
    const timer = window.setInterval(() => {
      setReplayIndex((prev) => {
        const len = replayBufferRef.current.length;
        if (len === 0) return 0;
        return (prev + 1) % len;
      });
    }, 100);
    return () => clearInterval(timer);
  }, [replayActive, replayPlaying]);

  const handleTelemetry = useCallback(
    (st: FlightState, inp: ControlInputs, currentFps: number) => {
      setFlightState(st);
      setControlInputs(inp);
      setFps(currentFps);

      const autoAtc = atcRef.current.updateAutomaticCalls(st);
      if (autoAtc) {
        setAtcMessages([...atcRef.current.messages]);
      }

      const now = performance.now();
      if (!replayActive && now - lastRecordTimeRef.current >= 350) {
        lastRecordTimeRef.current = now;
        const buf = replayBufferRef.current;
        buf.push({
          timeSec: now / 1000,
          lat: st.lat,
          lon: st.lon,
          altitudeMeters: st.altitudeMeters,
          headingRad: st.headingRad,
          pitchRad: st.pitchRad,
          rollRad: st.rollRad,
          iasKt: st.iasKt,
          flapsDeg: st.flapsDeg,
          gearDeploy: st.gearDeploy,
        });
        if (buf.length > 600) buf.shift();
      }
    },
    [replayActive]
  );

  const syncProgressionToServer = useCallback((nextState: PilotProgressionState) => {
    saveProgressionState(nextState);
    fetch('/api/progression/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        playerId: nextState.playerId,
        username: nextState.username,
        money: nextState.money,
        xp: nextState.xp,
        ownedAircraft: nextState.ownedAircraft,
        totalFlightTimeSec: nextState.totalFlightTimeSec,
        totalDistanceNm: nextState.totalDistanceNm,
        totalLandings: nextState.totalLandings,
        bestLandingScore: nextState.bestLandingScore,
      }),
    }).catch(() => {
      // Offline fallback: localStorage remains authoritative
    });
  }, []);

  const updateProgression = useCallback(
    (updater: (prev: PilotProgressionState) => PilotProgressionState, syncServer = true) => {
      setProgression((prev) => {
        const rawNext = updater(prev);
        const lvl = getLevelInfoForXp(rawNext.xp);
        const withLevel: PilotProgressionState = {
          ...rawNext,
          level: lvl.level,
          rank: lvl.rank,
          updatedAt: Date.now(),
        };
        const evalRes = evaluateAchievementsAndMissions(withLevel);
        saveProgressionState(evalRes.next);
        if (syncServer) {
          syncProgressionToServer(evalRes.next);
        }
        return evalRes.next;
      });
    },
    [syncProgressionToServer]
  );

  // Airborne flight-time reward ticker: +$1 & +2 XP every genuine airborne minute + peak speed tracking
  useEffect(() => {
    const id = window.setInterval(() => {
      if (homeScreenOpenRef.current || worldView !== 'flight' || passengerAutoFly) return;
      const st = flightStateLatestRef.current;
      if (!st.onGround && st.iasKt > 35 && !crashReportRef.current) {
        airborneSecAccumRef.current += 1;
        // Track peak speed (unlocks Speed Demon achievement on Concorde SHIFT Turbo!)
        if (st.iasKt > progressionRef.current.maxSpeedKt + 250) {
          updateProgression(
            (prev) => ({
              ...prev,
              maxSpeedKt: Math.max(prev.maxSpeedKt, Math.round(st.iasKt)),
            }),
            false
          );
        }
        if (airborneSecAccumRef.current >= 60) {
          airborneSecAccumRef.current -= 60;
          airborneMinutesPaidThisFlightRef.current += 1;
          updateProgression(
            (prev) => ({
              ...prev,
              money: prev.money + 1,
              xp: prev.xp + 2,
              totalEarnings: prev.totalEarnings + 1,
              totalFlightTimeSec: prev.totalFlightTimeSec + 60,
              dailyChallengeProgress: {
                ...prev.dailyChallengeProgress,
                dc_10min_air: (prev.dailyChallengeProgress.dc_10min_air || 0) + 1,
              },
            }),
            true
          );
        }
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [passengerAutoFly, updateProgression, worldView]);

  const handleOpenProgressionHub = useCallback((tab: ProgressionHubTab = 'shop') => {
    setProgressionHubTab(tab);
    setProgressionHubOpen(true);
  }, []);

  const handleBuyAircraft = useCallback(
    async (id: AircraftId): Promise<{ ok: boolean; message: string }> => {
      const cur = progressionRef.current;
      const check = canPurchaseAircraft(id, cur);
      if (!check.ok) {
        return { ok: false, message: check.reason || 'Cannot purchase aircraft.' };
      }
      const spec = AIRCRAFT_FLEET[id];
      try {
        const res = await fetch('/api/progression/purchase', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            playerId: cur.playerId,
            username: cur.username,
            aircraftId: id,
            money: cur.money,
            xp: cur.xp,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          return { ok: false, message: data?.error || 'Purchase validation failed.' };
        }
      } catch {
        // Allow local fallback purchase if offline
      }

      updateProgression(
        (prev) => {
          const ownedSet = new Set<AircraftId>(prev.ownedAircraft);
          ownedSet.add(id);
          return {
            ...prev,
            money: Math.max(0, prev.money - spec.price),
            ownedAircraft: AIRCRAFT_PROGRESSION_ORDER.filter((aid) => ownedSet.has(aid)),
            activeAircraftId: id,
          };
        },
        true
      );
      setAircraftId(id);
      return { ok: true, message: `Purchased ${spec.name}! Added to your Personal Hangar.` };
    },
    [updateProgression]
  );

  const handleSaveCustomization = useCallback(
    (custom: AircraftCustomization) => {
      updateProgression(
        (prev) => ({
          ...prev,
          customizations: {
            ...prev.customizations,
            [custom.aircraftId]: custom,
          },
        }),
        false
      );
      fetch('/api/progression/customize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          playerId: progressionRef.current.playerId,
          customization: custom,
        }),
      }).catch(() => {});
    },
    [updateProgression]
  );

  const handleClaimDailyStreak = useCallback(() => {
    const today = getTodayIsoDate();
    updateProgression((prev) => {
      if (prev.lastDailyLoginClaimDate === today) return prev;
      const nextDay = (prev.dailyStreakDay % 7) + 1;
      const reward = DAILY_LOGIN_REWARDS[nextDay - 1] || DAILY_LOGIN_REWARDS[0];
      return {
        ...prev,
        money: prev.money + reward.money,
        xp: prev.xp + reward.xp,
        totalEarnings: prev.totalEarnings + reward.money,
        dailyStreakDay: nextDay,
        lastDailyLoginClaimDate: today,
      };
    }, true);
  }, [updateProgression]);

  const handleClaimMission = useCallback(
    (missionId: string) => {
      const m = PROGRESSION_MISSIONS.find((item) => item.id === missionId);
      if (!m) return;
      updateProgression((prev) => {
        if (prev.claimedMissionIds.includes(missionId)) return prev;
        return {
          ...prev,
          money: prev.money + m.rewardMoney,
          xp: prev.xp + m.rewardXp,
          totalEarnings: prev.totalEarnings + m.rewardMoney,
          claimedMissionIds: [...prev.claimedMissionIds, missionId],
        };
      }, true);
    },
    [updateProgression]
  );

  const handleClaimAchievement = useCallback(
    (achId: string) => {
      const a = ACHIEVEMENTS_CATALOG.find((item) => item.id === achId);
      if (!a) return;
      updateProgression((prev) => {
        if (prev.claimedAchievementIds.includes(achId)) return prev;
        return {
          ...prev,
          money: prev.money + a.rewardMoney,
          xp: prev.xp + a.rewardXp,
          totalEarnings: prev.totalEarnings + a.rewardMoney,
          claimedAchievementIds: [...prev.claimedAchievementIds, achId],
        };
      }, true);
    },
    [updateProgression]
  );

  const handleClaimChallenge = useCallback(
    (challengeId: string) => {
      const c = DAILY_WEEKLY_CHALLENGES.find((item) => item.id === challengeId);
      if (!c) return;
      updateProgression((prev) => {
        if (prev.claimedChallengeIds.includes(challengeId)) return prev;
        return {
          ...prev,
          money: prev.money + c.rewardMoney,
          xp: prev.xp + c.rewardXp,
          totalEarnings: prev.totalEarnings + c.rewardMoney,
          claimedChallengeIds: [...prev.claimedChallengeIds, challengeId],
        };
      }, true);
    },
    [updateProgression]
  );

  const handleAcceptContract = useCallback(
    (contractId: string) => {
      const c = FLIGHT_CONTRACTS.find((item) => item.id === contractId);
      if (!c) return;
      updateProgression(
        (prev) => ({
          ...prev,
          activeContractId: contractId,
        }),
        false
      );
      const depAp = findAirportByIcao(c.departureIcao);
      const dstAp = findAirportByIcao(c.destinationIcao);
      if (depAp) {
        setLastSpawn((prev) => ({
          ...prev,
          airport: depAp,
          runway: depAp.runways[0].ident,
        }));
      }
      if (dstAp) {
        handleSelectGpsDestination(dstAp);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [updateProgression]
  );

  const handleUpdateProgressionUsername = useCallback(
    (name: string) => {
      const clean = name.trim().replace(/[^\w\s.-]/g, '').slice(0, 24) || 'Captain';
      updateProgression((prev) => ({ ...prev, username: clean }), true);
      handleUpdatePilotProfile({ username: clean });
    },
    [handleUpdatePilotProfile, updateProgression]
  );

  const handleLandingReport = useCallback(
    (report: LandingReport) => {
      setLandingReport(report);
      // Disengage autopilot immediately on touchdown so rollout auto-stop & ground lock take over cleanly
      setAutopilot((prev) => ({ ...prev, engaged: false, speedHold: false }));

      const arrivalIcao =
        report.airportIcao ||
        (report.landingSiteType === 'emergency_road'
          ? 'ROAD'
          : report.landingSiteType === 'local_airport'
          ? 'LOCAL'
          : flightPlan?.destinationIcao || lastSpawn.airport.icao);
      const arrivalAp = report.airportIcao ? findAirportByIcao(report.airportIcao) : undefined;
      const distNm = arrivalAp
        ? Math.max(
            1,
            Math.round(
              haversineNm(lastSpawn.airport.lat, lastSpawn.airport.lon, arrivalAp.lat, arrivalAp.lon)
            )
          )
        : Math.max(
            1,
            Math.round(
              haversineNm(
                lastSpawn.airport.lat,
                lastSpawn.airport.lon,
                flightStateLatestRef.current.lat,
                flightStateLatestRef.current.lon
              )
            )
          );

      const durationSec = Math.max(10, Math.round(flightStateLatestRef.current.flightTimeSec));
      const today = getTodayIsoDate();
      const prevProg = progressionRef.current;
      const isFirstFlightOfDay = prevProg.lastFirstFlightDate !== today;

      const rewardCalc = calculateLandingRewards({
        score: report.score,
        flightMinutesPaidAlready: airborneMinutesPaidThisFlightRef.current,
        distanceNm: distNm,
        isFirstFlightOfDay,
      });

      // Check active flight contract completion
      const activeContract = FLIGHT_CONTRACTS.find((c) => c.id === prevProg.activeContractId);
      let contractBonusMoney = 0;
      let contractBonusXp = 0;
      let contractCompletedNow = false;
      if (
        activeContract &&
        arrivalIcao.toUpperCase() === activeContract.destinationIcao.toUpperCase() &&
        !prevProg.completedContractIds.includes(activeContract.id)
      ) {
        contractBonusMoney = activeContract.rewardMoney;
        contractBonusXp = activeContract.rewardXp;
        contractCompletedNow = true;
        rewardCalc.moneyBreakdown.push({
          label: `Contract: ${activeContract.title}`,
          amount: contractBonusMoney,
        });
        rewardCalc.xpBreakdown.push({
          label: `Contract XP: ${activeContract.title}`,
          amount: contractBonusXp,
        });
      }

      const totalMoneyEarned = rewardCalc.totalMoney + contractBonusMoney;
      const totalXpEarned = rewardCalc.totalXp + contractBonusXp;
      const prevLevel = prevProg.level;
      const newLevelInfo = getLevelInfoForXp(prevProg.xp + totalXpEarned);
      const leveledUpTo = newLevelInfo.level > prevLevel ? newLevelInfo.level : null;

      setLandingRewardSummary({
        moneyEarned: totalMoneyEarned,
        xpEarned: totalXpEarned,
        grade: rewardCalc.grade,
        moneyBreakdown: rewardCalc.moneyBreakdown,
        xpBreakdown: rewardCalc.xpBreakdown,
        leveledUpTo,
      });

      const historyItem: FlightHistoryItem = {
        id: `fh-${Date.now()}`,
        timestamp: Date.now(),
        aircraftId: aircraftIdRef.current,
        departureIcao: lastSpawn.airport.icao,
        arrivalIcao,
        durationSec,
        distanceNm: distNm,
        landingScore: report.score,
        landingGrade: rewardCalc.grade,
        touchdownFpm: report.touchdownFpm,
        moneyEarned: totalMoneyEarned,
        xpEarned: totalXpEarned,
      };

      const flownSet = new Set<AircraftId>(prevProg.flownAircraft);
      flownSet.add(aircraftIdRef.current);

      const remSec = airborneSecAccumRef.current;
      airborneSecAccumRef.current = 0;
      airborneMinutesPaidThisFlightRef.current = 0;

      updateProgression(
        (prev) => ({
          ...prev,
          money: prev.money + totalMoneyEarned,
          xp: prev.xp + totalXpEarned,
          totalEarnings: prev.totalEarnings + totalMoneyEarned,
          totalFlightTimeSec: prev.totalFlightTimeSec + remSec,
          totalDistanceNm: prev.totalDistanceNm + distNm,
          totalLandings: prev.totalLandings + 1,
          goodLandings: prev.goodLandings + (report.score >= 49 ? 1 : 0),
          excellentLandings: prev.excellentLandings + (report.score >= 85 ? 1 : 0),
          perfectLandings: prev.perfectLandings + (report.score >= 95 ? 1 : 0),
          bestLandingScore: Math.max(prev.bestLandingScore, report.score),
          flownAircraft: Array.from(flownSet),
          lastFirstFlightDate: today,
          completedContractIds:
            contractCompletedNow && activeContract
              ? [...prev.completedContractIds, activeContract.id]
              : prev.completedContractIds,
          dailyChallengeProgress: {
            ...prev.dailyChallengeProgress,
            dc_2_landings: (prev.dailyChallengeProgress.dc_2_landings || 0) + 1,
            dc_good_landing:
              (prev.dailyChallengeProgress.dc_good_landing || 0) + (report.score >= 70 ? 1 : 0),
            wc_5_landings: (prev.dailyChallengeProgress.wc_5_landings || 0) + 1,
            wc_excellent:
              (prev.dailyChallengeProgress.wc_excellent || 0) + (report.score >= 85 ? 1 : 0),
          },
          flightHistory: [historyItem, ...prev.flightHistory].slice(0, 40),
        }),
        true
      );

      handleUpdatePilotProfile({
        xp: prevProg.xp + totalXpEarned,
        level: newLevelInfo.level,
        rankTitle: newLevelInfo.rank,
        successfulLandings: pilotProfile.successfulLandings + 1,
        bestLandingScore: Math.max(pilotProfile.bestLandingScore, report.score),
      });

      recordFlightLandingEngagement({
        playerName: pilotProfile.username || 'Captain',
        airportCode: arrivalIcao,
        grade: rewardCalc.grade,
        score: report.score,
      });

      const entry: FlightLogEntry = {
        id: `log-${Date.now()}`,
        dateIso: new Date().toISOString(),
        aircraftId: aircraftIdRef.current,
        departureIcao: lastSpawn.airport.icao,
        arrivalIcao,
        distanceNm: distNm,
        durationSec,
        landingScore: report.score,
        landingRating: report.rating,
        touchdownFpm: Math.round(report.touchdownFpm),
      };
      setLogbook((prev) => {
        const next = [entry, ...prev].slice(0, 40);
        try {
          localStorage.setItem('ymax_flight_logbook', JSON.stringify(next));
        } catch {
          // ignore
        }
        return next;
      });
    },
    [
      flightPlan?.destinationIcao,
      handleUpdatePilotProfile,
      lastSpawn.airport,
      pilotProfile.bestLandingScore,
      pilotProfile.successfulLandings,
      pilotProfile.username,
      updateProgression,
    ]
  );

  const handleCrashReport = useCallback((report: CrashReport) => {
    setCrashReport(report);
    setCrashModalVisible(false);
    if (crashTimerRef.current !== null) {
      window.clearTimeout(crashTimerRef.current);
    }
    // Let the player watch 2.8 seconds of unobstructed 3D explosion, shattered pieces & fire first
    crashTimerRef.current = window.setTimeout(() => {
      setCrashModalVisible(true);
      crashTimerRef.current = null;
    }, 2800);
  }, []);

  const clearCrashState = useCallback(() => {
    if (crashTimerRef.current !== null) {
      window.clearTimeout(crashTimerRef.current);
      crashTimerRef.current = null;
    }
    setCrashReport(null);
    setCrashModalVisible(false);
  }, []);

  const handleOpenMenu = useCallback((tab: MenuTabId = 'home') => {
    setMenuTab(tab);
    setMenuOpen(true);
  }, []);

  const handleTogglePause = useCallback(() => {
    if (homeScreenOpen) return;
    setMenuOpen((prev) => !prev);
    setIsFirstLaunch(false);
  }, [homeScreenOpen]);

  const handleResume = useCallback(() => {
    viewportRef.current?.unlockAudio();
    setMenuOpen(false);
    setIsFirstLaunch(false);
  }, []);

  const handleSelectGpsDestination = useCallback(
    (targetAirport: AirportData | null) => {
      if (!targetAirport) {
        setFlightPlan(null);
        setAutopilot((prev) => ({ ...prev, lnav: false }));
        return;
      }
      const dep = lastSpawn.airport;
      const dist = Math.max(
        1,
        Math.round(haversineNm(flightStateLatestRef.current.lat, flightStateLatestRef.current.lon, targetAirport.lat, targetAirport.lon))
      );
      const cruiseAlt = dist < 40 ? 6000 : dist < 120 ? 14000 : 28000;
      const waypoints = generateRouteWaypoints(dep, targetAirport, cruiseAlt);
      const plan: FlightPlan = {
        departureIcao: dep.icao,
        departureRunway: lastSpawn.runway,
        destinationIcao: targetAirport.icao,
        destinationRunway: targetAirport.runways[0].ident,
        cruiseAltitudeFt: cruiseAlt,
        distanceNm: dist,
        estimatedMinutes: Math.max(3, Math.round((dist / 390) * 60)),
        activeWaypointIndex: waypoints.length - 1,
        waypoints,
      };
      setFlightPlan(plan);
    },
    [lastSpawn.airport, lastSpawn.runway]
  );

  const handleStartFlight = useCallback(
    (
      airport: AirportData,
      runwayIdent: string,
      spawnType: SpawnType,
      plan: FlightPlan | null,
      fuelPercent: number
    ) => {
      viewportRef.current?.unlockAudio();
      setLastSpawn({ airport, runway: runwayIdent, spawnType, fuelPercent });
      setFlightPlan(plan);
      setLandingReport(null);
      clearCrashState();
      setReplayActive(false);
      setOverhead({ ...DEFAULT_OVERHEAD_SYSTEMS });
      setGroundOps((prev) => ({
        ...prev,
        pushbackActive: false,
        fuelTruckConnected: false,
        jetwayConnected: false,
      }));
      setAutopilot((prev) => ({
        ...prev,
        engaged: false,
        lnav: Boolean(plan),
        targetAltitudeFt: plan ? plan.cruiseAltitudeFt : 5000,
      }));
      atcRef.current.callsign = pilotProfile.callsign;
      atcRef.current.resetForSpawn(airport, runwayIdent, spawnType !== 'air');
      setAtcMessages([...atcRef.current.messages]);
      viewportRef.current?.spawnAt(airport, runwayIdent, spawnType, fuelPercent);
      setWorldView('flight');
      setHomeScreenOpen(false);
      setMenuOpen(false);
      setIsFirstLaunch(false);
    },
    [clearCrashState, pilotProfile.callsign]
  );

  const handlePlayCabinPa = useCallback(
    (title: string, text: string) => {
      playCabinChime(settings.audioEnabled, settings.audioVolume);
      setCabinPaToast({ title, text });
      if (cabinPaTimerRef.current !== null) {
        window.clearTimeout(cabinPaTimerRef.current);
      }
      cabinPaTimerRef.current = window.setTimeout(() => {
        setCabinPaToast(null);
        cabinPaTimerRef.current = null;
      }, 6500);
      if (settings.audioEnabled && settings.voiceCalloutsEnabled && 'speechSynthesis' in window) {
        try {
          window.speechSynthesis.cancel();
          const utt = new SpeechSynthesisUtterance(text);
          utt.rate = 0.96;
          utt.volume = Math.min(1, settings.audioVolume * 0.9);
          window.speechSynthesis.speak(utt);
        } catch {
          // ignore
        }
      }
    },
    [settings.audioEnabled, settings.audioVolume, settings.voiceCalloutsEnabled]
  );

  const showBriefTerminalNote = useCallback((note: string) => {
    setTerminalStatusNote(note);
    if (terminalNoteTimerRef.current !== null) {
      window.clearTimeout(terminalNoteTimerRef.current);
    }
    terminalNoteTimerRef.current = window.setTimeout(() => {
      setTerminalStatusNote(null);
      terminalNoteTimerRef.current = null;
    }, 5200);
  }, []);

  // Sync AirportLifeAudio ambience when walking inside the rebuilt terminal
  useEffect(() => {
    if (worldView !== 'airport' || homeScreenOpen) {
      airportAudioRef.current?.setSettings(false, 0);
      return;
    }
    if (!airportAudioRef.current) {
      airportAudioRef.current = new AirportLifeAudio();
    }
    airportAudioRef.current.setSettings(settings.audioEnabled, settings.audioVolume);
    airportAudioRef.current.updateEnvironment(false, 0, false);
  }, [worldView, homeScreenOpen, settings.audioEnabled, settings.audioVolume]);

  useEffect(() => {
    return () => {
      airportAudioRef.current?.dispose();
      if (terminalNoteTimerRef.current !== null) {
        window.clearTimeout(terminalNoteTimerRef.current);
      }
    };
  }, []);

  // Ensure departure airport always has live scheduled flights
  const ensureAirportFlightsAvailable = useCallback((depIcao: string) => {
    const cleanDep = depIcao.toUpperCase();
    setSharedFlights((prev) => {
      if (prev.some((f) => f.departureIcao === cleanDep)) return prev;
      return [...buildLocalDefaultFlights(cleanDep), ...prev];
    });
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(
        JSON.stringify({ type: 'flight:ensureAirport', departureIcao: cleanDep })
      );
    }
  }, []);

  // Derive active shared flight record for current airport
  const activeSharedFlight =
    sharedFlights.find((f) => f.id === activeFlightId) ||
    sharedFlights.find((f) => f.departureIcao === lastSpawn.airport.icao) ||
    sharedFlights[0] ||
    null;

  // Build all 35 unique terminal gates (A1–A12, B1–B12, C1–C11) across different airlines & worldwide destinations!
  const activeAirlineName = (LIVERIES[liveryId] || LIVERIES['southeast-air']).airline;
  const preferredDestForBoard = flightPlan
    ? findAirportByIcao(flightPlan.destinationIcao) || null
    : null;
  const terminalGates = useMemo(
    () =>
      buildAll35TerminalGates(
        lastSpawn.airport,
        liveryId,
        playerRole === 'passenger' || playerRole === 'staff'
          ? passengerAssignedAircraftId
          : aircraftId,
        preferredDestForBoard,
        boardingReady,
        selectedBoardFlightNumber,
        passengerSessionSeed
      ),
    [
      lastSpawn.airport,
      liveryId,
      playerRole,
      passengerAssignedAircraftId,
      aircraftId,
      preferredDestForBoard,
      boardingReady,
      selectedBoardFlightNumber,
      passengerSessionSeed,
    ]
  );
  const terminalDepartures: TerminalFlightBoardRow[] = useMemo(
    () =>
      terminalGates.map((g) => ({
        flightNumber: g.flightNumber,
        airline: g.airline,
        destination: g.destination,
        destinationIcao: g.destinationIcao,
        gate: g.gate,
        time: g.time,
        status: g.status,
        liveryId: g.liveryId,
        aircraftId: g.aircraftId,
        isPlayerFlight: g.isPlayerFlight,
      })),
    [terminalGates]
  );
  const activeTerminalFlight =
    terminalDepartures.find((r) => r.flightNumber === selectedBoardFlightNumber) ||
    terminalDepartures[17] ||
    terminalDepartures[0];

  // Upsert / broadcast Pilot's live flight record (always Runway departure)
  const upsertPilotSharedFlight = useCallback(
    (patch: Partial<SharedFlightRecord>) => {
      const fid = `human-${selfPilotId || 'local'}`;
      const liv = LIVERIES[liveryId] || LIVERIES['southeast-air'];
      const depIcao = lastSpawn.airport.icao;
      const destIcao =
        flightPlan?.destinationIcao || (depIcao === 'KSEA' ? 'EGLL' : 'KSEA');

      setSharedFlights((prev) => {
        const existing = prev.find((f) => f.id === fid);
        const nextRecord: SharedFlightRecord = {
          id: fid,
          flightNumber: existing?.flightNumber || pilotProfile.callsign || 'YMX247',
          airlineId: liv.id,
          aircraftId,
          departureIcao: existing?.departureIcao || depIcao,
          destinationIcao: existing?.destinationIcao || destIcao,
          gate: existing?.gate || 'B12',
          scheduledTime: existing?.scheduledTime || 'NOW',
          phase: existing?.phase || 'BOARDING',
          isHumanPilot: true,
          pilotId: selfPilotId || 'local',
          pilotCallsign: pilotProfile.callsign || 'YMX247',
          jetwayConnected: false,
          cabinDoorOpen: false,
          seatbeltSign: existing?.seatbeltSign ?? true,
          cabinLightsMode: existing?.cabinLightsMode || 'bright',
          baggageLoaded: true,
          fueled: true,
          checkedInCount: existing?.checkedInCount ?? 42,
          boardedCount: existing?.boardedCount ?? 36,
          maxSeats: 72,
          occupiedSeats: existing?.occupiedSeats || {
            '2A': 'Elena M.',
            '3C': 'Marcus R.',
            '5F': 'Kenji T.',
          },
          flightProgress: existing?.flightProgress ?? 0,
          altitudeFt: existing?.altitudeFt ?? 0,
          iasKt: existing?.iasKt ?? 0,
          pitchDeg: existing?.pitchDeg ?? 0,
          rollDeg: existing?.rollDeg ?? 0,
          headingDeg: existing?.headingDeg ?? 164,
          lat: existing?.lat ?? lastSpawn.airport.lat,
          lon: existing?.lon ?? lastSpawn.airport.lon,
          updatedAt: Date.now(),
          ...patch,
        };
        if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
          wsRef.current.send(
            JSON.stringify({
              type: 'flight:upsert',
              flight: nextRecord,
            })
          );
        }
        const idx = prev.findIndex((f) => f.id === fid);
        if (idx === -1) return [nextRecord, ...prev];
        const copy = prev.slice();
        copy[idx] = nextRecord;
        return copy;
      });
      setActiveFlightId(fid);
    },
    [
      aircraftId,
      flightPlan?.destinationIcao,
      lastSpawn.airport.icao,
      lastSpawn.airport.lat,
      lastSpawn.airport.lon,
      liveryId,
      pilotProfile.callsign,
      selfPilotId,
    ]
  );

  // Fire realistic Airport PA Boarding Announcement & mobilize AI passengers toward Boarding Area B12
  const triggerTerminalBoardingCall = useCallback(
    (flightOverride?: TerminalFlightBoardRow) => {
      const f = flightOverride || activeTerminalFlight;
      setBoardingReady(true);
      const message = `Attention passengers. Flight ${f.flightNumber} to ${f.destination} is now ready for boarding. Please proceed to the designated boarding area ${f.gate}.`;
      setTerminalPaAnnouncement({
        flightNumber: f.flightNumber,
        airline: f.airline,
        destination: f.destination,
        destinationIcao: f.destinationIcao,
        gate: f.gate,
        status: 'NOW BOARDING',
        message,
      });
      if (!airportAudioRef.current) {
        airportAudioRef.current = new AirportLifeAudio();
      }
      airportAudioRef.current.setSettings(settings.audioEnabled, settings.audioVolume);
      airportAudioRef.current.announce(message, 'airport', settings.voiceCalloutsEnabled);
    },
    [
      activeTerminalFlight,
      settings.audioEnabled,
      settings.audioVolume,
      settings.voiceCalloutsEnabled,
    ]
  );

  // Automatically play the real Airport PA boarding announcement shortly after entering the terminal
  useEffect(() => {
    if (worldView !== 'airport' || homeScreenOpen || boardingReady) return;
    const timer = window.setTimeout(() => {
      triggerTerminalBoardingCall();
    }, 6500);
    return () => window.clearTimeout(timer);
  }, [worldView, homeScreenOpen, boardingReady, triggerTerminalBoardingCall]);

  // Press [E] BOARD AIRCRAFT at ANY of the 35 gates: seamlessly board that exact airline, aircraft & route on the real runway!
  const handleBoardRealAircraft = useCallback(
    (gateOverride?: TerminalGateConfig) => {
      const targetFlight = gateOverride || activeTerminalFlight;
      const depAirport = lastSpawn.airport;
      const runwayIdent = lastSpawn.runway || depAirport.runways[0].ident;
      const destAp =
        findAirportByIcao(targetFlight.destinationIcao) ||
        WORLD_AIRPORTS.find((a) => a.icao !== depAirport.icao) ||
        null;

      if (gateOverride) {
        setSelectedBoardFlightNumber(gateOverride.flightNumber);
        handleSelectLivery(gateOverride.liveryId);
        // Passenger Mode lets you fly aboard whichever aircraft spawned at the gate (including rare spawns!)
        setAircraftId(gateOverride.aircraftId || 'b738');
      } else if (activeTerminalFlight.liveryId) {
        handleSelectLivery(activeTerminalFlight.liveryId);
        if (activeTerminalFlight.aircraftId) {
          setAircraftId(activeTerminalFlight.aircraftId);
        }
      }

      airportAudioRef.current?.playScanBeep();

      // Build real connected GPS flight plan for the aircraft & AutoCaptain
      let plan: FlightPlan | null = null;
      if (destAp) {
        const dist = Math.max(
          10,
          Math.round(haversineNm(depAirport.lat, depAirport.lon, destAp.lat, destAp.lon))
        );
        const cruiseAlt = Math.max(9500, depAirport.elevationFt + 7500);
        const waypoints = generateRouteWaypoints(depAirport, destAp, cruiseAlt);
        plan = {
          departureIcao: depAirport.icao,
          departureRunway: runwayIdent,
          destinationIcao: destAp.icao,
          destinationRunway: destAp.runways[0].ident,
          cruiseAltitudeFt: cruiseAlt,
          distanceNm: dist,
          estimatedMinutes: Math.max(5, Math.round((dist / 390) * 60)),
          activeWaypointIndex: waypoints.length - 1,
          waypoints,
        };
      }

      setFlightPlan(plan);
      setPassengerDestAirport(destAp);
      setPassengerFlightNumber(targetFlight.flightNumber);
      setPassengerStage('PRE_DEPARTURE');
      setPassengerStageLabel(`Boarding Complete · ${targetFlight.airline} ${targetFlight.flightNumber}`);
      setPassengerSeatbeltOn(true);
      setSeatedCabinSeatId(null);
      setCabinLightingMode('sky');
      setLandingReport(null);
      clearCrashState();
      setReplayActive(false);
      setShowFidsModal(false);
      setActiveShopModal(null);
      setTerminalPaAnnouncement(null);
      setOverhead({ ...DEFAULT_OVERHEAD_SYSTEMS });

      pendingBoardRealRef.current = {
        departureAirport: depAirport,
        runwayIdent,
        destinationAirport: destAp,
        flightNumber: targetFlight.flightNumber,
        seatId: selectedCabinSeatId,
      };

      setCameraMode('cabin');
      setPassengerAutoFly(true);
      setWorldView('flight');
    },
    [
      activeTerminalFlight,
      clearCrashState,
      handleSelectLivery,
      lastSpawn.airport,
      lastSpawn.runway,
      selectedCabinSeatId,
    ]
  );

  // Execute pending boardRealCabin() immediately once FlightViewport mounts in flight view
  useEffect(() => {
    if (worldView !== 'flight' || !passengerAutoFly || !pendingBoardRealRef.current) return;
    const req = pendingBoardRealRef.current;
    pendingBoardRealRef.current = null;
    const rafId = window.requestAnimationFrame(() => {
      viewportRef.current?.unlockAudio();
      viewportRef.current?.boardRealCabin(
        req.departureAirport,
        req.runwayIdent,
        req.destinationAirport,
        req.flightNumber,
        null
      );
      viewportRef.current?.setCabinLighting('sky');
      handlePlayCabinPa(
        `Boarding ${req.flightNumber}`,
        `Welcome aboard ${activeAirlineName} Flight ${req.flightNumber} to ${
          req.destinationAirport?.city || 'our destination'
        }. Walk down the aisle or press E to sit in seat ${req.seatId}.`
      );
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [worldView, passengerAutoFly, activeAirlineName, handlePlayCabinPa]);

  // Handle real-physics PassengerAutoCaptain phase updates & live Captain PA announcements
  const handlePassengerFlightUpdate = useCallback(
    (upd: PassengerAutoCaptainUpdate) => {
      setPassengerStage(upd.stage);
      setPassengerStageLabel(upd.stageLabel);
      setPassengerSeatbeltOn(upd.seatbeltSignOn);
      if (upd.announcement) {
        handlePlayCabinPa(upd.announcement.title, upd.announcement.text);
      }
    },
    [handlePlayCabinPa]
  );

  // Real Cash Purchasing & Carry-On Bag Handlers for AeroRoast Bistro & Duty Free Boutique
  const handleBuyShopItem = useCallback(
    (item: TerminalShopItem) => {
      if (playerCash < item.price) {
        showBriefTerminalNote(`Not enough cash for ${item.name}. Use the Terminal ATM +$100 button!`);
        return;
      }
      setPlayerCash((prev) => Math.max(0, prev - item.price));
      setCarryOnBag((prev) => [
        {
          id: `bag-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          itemId: item.id,
          name: item.name,
          shop: item.shop,
          price: item.price,
          consumable: item.consumable,
          consumeMessage: item.consumeMessage,
          purchasedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        },
        ...prev,
      ]);
      playCabinChime(settings.audioEnabled, settings.audioVolume);
      showBriefTerminalNote(`Purchased ${item.name} ($${item.price.toFixed(2)}) — packed in your Carry-On Bag.`);
    },
    [playerCash, settings.audioEnabled, settings.audioVolume, showBriefTerminalNote]
  );

  const handleWithdrawCash = useCallback(
    (amount: number) => {
      setPlayerCash((prev) => prev + amount);
      airportAudioRef.current?.playScanBeep();
      showBriefTerminalNote(`Terminal ATM dispensed $${amount.toFixed(2)} cash into your wallet.`);
    },
    [showBriefTerminalNote]
  );

  const handleConsumeBagItem = useCallback(
    (bagId: string) => {
      const target = carryOnBag.find((b) => b.id === bagId);
      if (!target) return;
      setCarryOnBag((prev) => prev.filter((b) => b.id !== bagId));
      airportAudioRef.current?.playScanBeep();
      showBriefTerminalNote(target.consumeMessage || `Enjoyed ${target.name}!`);
    },
    [carryOnBag, showBriefTerminalNote]
  );

  // Unified [E] Interact handler inside the 35-gate Airport Terminal
  const handleTerminalInteract = useCallback(
    (prompt: TerminalInteractionPrompt) => {
      switch (prompt.id) {
        case 'board-aircraft':
          handleBoardRealAircraft(prompt.gateConfig);
          break;
        case 'sit-chair':
        case 'stand-chair':
          terminalViewportRef.current?.triggerPromptAction(prompt);
          break;
        case 'fids-board':
          airportAudioRef.current?.playScanBeep();
          setShowFidsModal(true);
          break;
        case 'checkin-desk':
          airportAudioRef.current?.playScanBeep();
          showBriefTerminalNote(
            `Checked in for ${activeTerminalFlight.airline} ${activeTerminalFlight.flightNumber} · Seat ${selectedCabinSeatId} · Gate ${activeTerminalFlight.gate}.`
          );
          setShowFidsModal(true);
          break;
        case 'bistro':
          airportAudioRef.current?.playScanBeep();
          setActiveShopModal('bistro');
          break;
        case 'duty-free':
          airportAudioRef.current?.playScanBeep();
          setActiveShopModal('duty-free');
          break;
        case 'baggage-claim':
          airportAudioRef.current?.playScanBeep();
          showBriefTerminalNote('Baggage Claim Carousel 1 active — arriving flights unloading.');
          break;
        default:
          break;
      }
    },
    [
      activeTerminalFlight.airline,
      activeTerminalFlight.flightNumber,
      activeTerminalFlight.gate,
      handleBoardRealAircraft,
      selectedCabinSeatId,
      showBriefTerminalNote,
    ]
  );

  const handleStartFromHomeScreen = useCallback(() => {
    const dep = lastSpawn.airport;
    ensureAirportFlightsAvailable(dep.icao);

    const acSpec = AIRCRAFT_FLEET[aircraftId];
    setLaunchLoading({
      mode: 'flight',
      title: 'Loading Flight Simulator',
      subtitle:
        playerRole === 'pilot'
          ? `Preparing ${acSpec?.name || aircraftId} on Runway ${lastSpawn.runway} at ${dep.name}. Please wait while terrain, avionics, and physics finish loading.`
          : `Opening ${dep.name} International Terminal and real-time flight operations. Please wait while gates and aircraft load.`,
      vehicleLabel: acSpec?.name || aircraftId.toUpperCase(),
      locationLabel: `${dep.icao} · ${dep.city}`,
      durationMs: 10000,
    });

    if (playerRole === 'passenger' || playerRole === 'staff') {
      const rolledAircraft = pickWeightedPassengerAircraftId();
      const rolledSeed = Math.floor((Date.now() + Math.random() * 1_000_000) % 2_000_000_000);
      setPassengerAssignedAircraftId(rolledAircraft);
      setPassengerSessionSeed(rolledSeed);
      setSelectedBoardFlightNumber('YMX247');
      setPassengerAutoFly(false);
      setBoardingReady(false);
      setTerminalPaAnnouncement(null);
      setNearbyTerminalPrompt(null);
      setShowFidsModal(false);
      setCurrentAirportZone('checkin');
      setWorldView('airport');
      setHomeScreenOpen(false);
      setMenuOpen(false);
      setIsFirstLaunch(false);
      showBriefTerminalNote(
        `Welcome to ${dep.name}. Your assigned flight YMX247 is a ${
          AIRCRAFT_FLEET[rolledAircraft]?.name || rolledAircraft.toUpperCase()
        } at Gate B6 — explore the terminal or check Departures.`
      );
      return;
    }

    // Role === 'pilot': CRITICAL REQUIREMENT — ALWAYS spawn real aircraft on the ACTUAL RUNWAY!
    setPassengerAutoFly(false);
    setWorldView('flight');
    if (pilotFlightMode === 'passenger') {
      let activePlan = flightPlan;
      if (!activePlan) {
        const defaultDest =
          findAirportByIcao(dep.icao === 'KSEA' ? 'KSFO' : 'KSEA') || WORLD_AIRPORTS[1];
        const dist = Math.max(
          10,
          Math.round(haversineNm(dep.lat, dep.lon, defaultDest.lat, defaultDest.lon))
        );
        const cruiseAlt = dist < 120 ? 14000 : 28000;
        const waypoints = generateRouteWaypoints(dep, defaultDest, cruiseAlt);
        activePlan = {
          departureIcao: dep.icao,
          departureRunway: dep.runways[0].ident,
          destinationIcao: defaultDest.icao,
          destinationRunway: defaultDest.runways[0].ident,
          cruiseAltitudeFt: cruiseAlt,
          distanceNm: dist,
          estimatedMinutes: Math.max(5, Math.round((dist / 390) * 60)),
          activeWaypointIndex: waypoints.length - 1,
          waypoints,
        };
      }
      handleStartFlight(dep, lastSpawn.runway, 'runway', activePlan, lastSpawn.fuelPercent);
      upsertPilotSharedFlight({
        departureIcao: dep.icao,
        destinationIcao: activePlan.destinationIcao,
        phase: 'BOARDING',
        jetwayConnected: false,
        cabinDoorOpen: false,
        seatbeltSign: true,
        cabinLightsMode: 'bright',
        flightProgress: 0,
        altitudeFt: 0,
        iasKt: 0,
      });
      handlePlayCabinPa(
        `Runway ${lastSpawn.runway} Ready`,
        `${activeAirlineName} Flight ${pilotProfile.callsign} cleared for departure on Runway ${lastSpawn.runway} to ${activePlan.destinationIcao}. Switch to Cabin view anytime to inspect your real 3D aircraft cabin.`
      );
    } else {
      handleStartFlight(dep, lastSpawn.runway, 'runway', flightPlan, lastSpawn.fuelPercent);
    }
  }, [
    activeAirlineName,
    aircraftId,
    ensureAirportFlightsAvailable,
    flightPlan,
    handlePlayCabinPa,
    handleStartFlight,
    lastSpawn,
    pilotFlightMode,
    pilotProfile.callsign,
    playerRole,
    showBriefTerminalNote,
    upsertPilotSharedFlight,
  ]);

  // Pilot Cabin Controls (connected directly to the real 3D cabin on the real aircraft)
  const handlePilotToggleSeatbelt = useCallback(() => {
    const nextOn = !(activeSharedFlight?.seatbeltSign ?? true);
    upsertPilotSharedFlight({ seatbeltSign: nextOn });
    handlePlayCabinPa(
      'Seatbelt Sign',
      nextOn
        ? 'Fasten Seatbelt sign switched ON. Please return to your seats.'
        : 'Fasten Seatbelt sign switched OFF. You are free to move about the cabin.'
    );
  }, [activeSharedFlight?.seatbeltSign, handlePlayCabinPa, upsertPilotSharedFlight]);

  const handlePilotCycleCabinLights = useCallback(() => {
    setCabinLightingMode((prev) => {
      const next: CabinLightingMode =
        prev === 'sky' ? 'warm' : prev === 'warm' ? 'night' : 'sky';
      viewportRef.current?.setCabinLighting(next);
      upsertPilotSharedFlight({
        cabinLightsMode: next === 'sky' ? 'bright' : next,
      });
      return next;
    });
  }, [upsertPilotSharedFlight]);

  const handlePilotCallBoardingPa = useCallback(() => {
    const dest = activeSharedFlight?.destinationIcao || 'KSFO';
    handlePlayCabinPa(
      'Cabin Welcome PA',
      `Ladies and gentlemen, welcome aboard ${activeAirlineName} Flight ${pilotProfile.callsign} bound for ${dest}. Flight attendants, prepare cabin for departure.`
    );
  }, [activeAirlineName, activeSharedFlight?.destinationIcao, handlePlayCabinPa, pilotProfile.callsign]);

  const handlePilotToggleJetway = useCallback(() => {
    const res = viewportRef.current?.toggleJetwayAttach();
    if (!res) return;
    if (res.reason) {
      handlePlayCabinPa('Jetway Docking', res.reason);
      return;
    }
    setGroundOps((prev) => ({
      ...prev,
      jetwayConnected: res.attached,
      pushbackActive: res.attached ? false : prev.pushbackActive,
    }));
    upsertPilotSharedFlight({
      jetwayConnected: res.attached,
      cabinDoorOpen: res.attached,
      gate: res.gateName || activeSharedFlight?.gate || 'A1',
      phase: res.attached ? 'BOARDING' : activeSharedFlight?.phase || 'BOARDING',
    });
    handlePlayCabinPa(
      res.attached
        ? `Jetway Attached · ${res.airportIcao || ''} Gate ${res.gateName || 'A1'}`
        : `Jetway Detached · Gate ${res.gateName || 'A1'}`,
      res.attached
        ? `3D passenger boarding bridge connected to L1 cabin door at ${res.airportIcao || 'Airport'} Gate ${res.gateName || 'A1'}. Parking brake locked for boarding.`
        : `Jetway retracted clear of the aircraft at Gate ${res.gateName || 'A1'}. Cleared for pushback and taxi.`
    );
  }, [
    activeSharedFlight?.gate,
    activeSharedFlight?.phase,
    handlePlayCabinPa,
    upsertPilotSharedFlight,
  ]);

  const handlePilotParkAtGate = useCallback(() => {
    viewportRef.current?.unlockAudio();
    const nearest = findNearestAirport(flightState.lat, flightState.lon);
    const targetAirport =
      nearest.distanceNm <= 40 ? nearest.airport : lastSpawn.airport;
    const parked = viewportRef.current?.parkAtNearestGate(targetAirport);
    if (!parked) {
      handlePlayCabinPa(
        'Gate Parking',
        'No terminal gate available nearby. Fly closer to an airport and try again.'
      );
      return;
    }
    setLandingReport(null);
    setGroundOps((prev) => ({
      ...prev,
      jetwayConnected: false,
      pushbackActive: false,
    }));
    if (targetAirport.icao !== lastSpawn.airport.icao) {
      setLastSpawn((prev) => ({
        ...prev,
        airport: targetAirport,
        runway: targetAirport.runways[0].ident,
        spawnType: 'gate',
      }));
    }
    upsertPilotSharedFlight({
      gate: parked.gateName,
      jetwayConnected: false,
      cabinDoorOpen: false,
      phase: 'BOARDING',
      altitudeFt: 0,
      iasKt: 0,
    });
    handlePlayCabinPa(
      `Parked at ${parked.airportIcao} · Gate ${parked.gateName}`,
      `Aircraft positioned at ${targetAirport.name} Gate ${parked.gateName}. Press [J] or click Attach Jetway to connect the boarding bridge.`
    );
  }, [
    flightState.lat,
    flightState.lon,
    handlePlayCabinPa,
    lastSpawn.airport,
    upsertPilotSharedFlight,
  ]);

  const handlePilotTogglePushback = useCallback(() => {
    if (groundOps.jetwayConnected || nearbyGateInfo?.attached) {
      handlePlayCabinPa(
        'Pushback Hold',
        'Detach the jetway first ([J] or click Detach Jetway) before starting pushback.'
      );
      return;
    }
    if (!flightState.onGround) {
      handlePlayCabinPa('Pushback Hold', 'Pushback is only available while on the ground.');
      return;
    }
    setGroundOps((prev) => {
      const nextActive = !prev.pushbackActive;
      handlePlayCabinPa(
        nextActive ? 'Pushback Engaged' : 'Pushback Complete',
        nextActive
          ? 'Ground tug pushing aircraft back from the terminal gate. Release parking brake to roll.'
          : 'Pushback tug disconnected. Cleared to taxi.'
      );
      return {
        ...prev,
        pushbackActive: nextActive,
      };
    });
  }, [
    flightState.onGround,
    groundOps.jetwayConnected,
    handlePlayCabinPa,
    nearbyGateInfo?.attached,
  ]);

  const handleVisitTerminal = useCallback(() => {
    setPassengerAutoFly(false);
    setBoardingReady(false);
    setTerminalPaAnnouncement(null);
    setNearbyTerminalPrompt(null);
    setWorldView('airport');
  }, []);

  const handlePassengerTakeControls = useCallback(() => {
    setPassengerAutoFly(false);
    setPlayerRole('pilot');
    setCameraMode('cockpit');
    viewportRef.current?.setCameraMode('cockpit');
    handlePlayCabinPa(
      'Flight Deck Transfer',
      'You now have manual flight deck control of the aircraft.'
    );
  }, [handlePlayCabinPa]);

  const handlePassengerReturnToTerminal = useCallback(() => {
    if (passengerStage === 'ARRIVED' && passengerDestAirport) {
      setLastSpawn((prev) => ({
        ...prev,
        airport: passengerDestAirport,
        runway: passengerDestAirport.runways[0].ident,
      }));
      ensureAirportFlightsAvailable(passengerDestAirport.icao);
    }
    setPassengerAssignedAircraftId(pickWeightedPassengerAircraftId());
    setPassengerSessionSeed(Math.floor((Date.now() + Math.random() * 1_000_000) % 2_000_000_000));
    setSelectedBoardFlightNumber('YMX247');
    setPassengerAutoFly(false);
    setBoardingReady(false);
    setTerminalPaAnnouncement(null);
    setNearbyTerminalPrompt(null);
    setSeatedCabinSeatId(null);
    setWorldView('airport');
  }, [ensureAirportFlightsAvailable, passengerDestAirport, passengerStage]);

  const [houseFlyoverTarget, setHouseFlyoverTarget] = useState<{
    lat: number;
    lon: number;
    label: string;
  } | null>(null);
  const [houseQuickOpen, setHouseQuickOpen] = useState(false);
  const [houseQuickQuery, setHouseQuickQuery] = useState('');
  const [houseQuickLoading, setHouseQuickLoading] = useState(false);
  const [houseQuickError, setHouseQuickError] = useState<string | null>(null);

  const handleSpawnAtCoordinates = useCallback(
    (lat: number, lon: number, altitudeFt: number, headingDeg: number, airspeedKt: number) => {
      viewportRef.current?.unlockAudio();
      setLandingReport(null);
      clearCrashState();
      setReplayActive(false);
      setOverhead({ ...DEFAULT_OVERHEAD_SYSTEMS });
      setAutopilot((prev) => ({
        ...prev,
        engaged: false,
        targetHeadingDeg: headingDeg,
        targetAltitudeFt: altitudeFt,
        targetSpeedKt: airspeedKt,
      }));
      viewportRef.current?.spawnAtCoordinates(lat, lon, altitudeFt, headingDeg, airspeedKt);
      setWorldView('flight');
      setHomeScreenOpen(false);
      setMenuOpen(false);
      setIsFirstLaunch(false);
    },
    [clearCrashState]
  );

  const handleFlyOverAddress = useCallback(
    (lat: number, lon: number, displayName: string) => {
      const ac = AIRCRAFT_FLEET[aircraftId];
      // Spawn ~0.95 km south of the exact house heading due North (000°) at scenic ~950 ft AGL so the house rolls right underneath!
      const spawnLat = Math.max(-85, Math.min(85, lat - 0.0085));
      const spawnSpeedKt = Math.max(95, Math.min(185, Math.round(ac.cruiseSpeedKt * 0.42)));
      const spawnAltFt = 950;
      setPlayerRole('pilot');
      setHouseFlyoverTarget({ lat, lon, label: displayName });
      setHouseQuickOpen(false);
      setHouseQuickError(null);
      handleSpawnAtCoordinates(spawnLat, lon, spawnAltFt, 0, spawnSpeedKt);
    },
    [aircraftId, handleSpawnAtCoordinates]
  );

  const handleQuickHouseSubmit = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      const q = houseQuickQuery.trim();
      if (q.length < 2) {
        setHouseQuickError('Enter a street address, city, or landmark.');
        return;
      }
      setHouseQuickLoading(true);
      setHouseQuickError(null);
      try {
        const res = await fetch(`/api/geocode?q=${encodeURIComponent(q)}`);
        const data = (await res.json()) as {
          found?: boolean;
          lat?: number;
          lon?: number;
          displayName?: string;
          error?: string;
        };
        if (!res.ok || !data.found || typeof data.lat !== 'number' || typeof data.lon !== 'number') {
          setHouseQuickError(data.error || 'Address not found. Add city or ZIP code.');
          return;
        }
        handleFlyOverAddress(data.lat, data.lon, data.displayName || q);
      } catch {
        setHouseQuickError('Could not look up address. Please try again.');
      } finally {
        setHouseQuickLoading(false);
      }
    },
    [handleFlyOverAddress, houseQuickQuery]
  );

  const handleLaunchMission = useCallback(
    (mission: MissionDefinition) => {
      const dep =
        WORLD_AIRPORTS.find((a) => a.icao === mission.airportIcao) || INITIAL_AIRPORT;
      setAircraftId(mission.aircraftId);
      const preset = WEATHER_PRESETS[mission.weatherPreset];
      setWeather((prev) => ({
        ...prev,
        ...preset,
        timeOfDayHours: mission.timeOfDayHours,
        windSpeedKt: mission.windSpeedKt,
        windDirectionDeg: mission.windDirectionDeg,
      }));
      handleStartFlight(dep, mission.runwayIdent, mission.spawnType, null, 60);
      if (mission.category === 'Emergency') {
        setOverhead((prev) => ({ ...prev, simEngine1Fire: true, engine1Running: false }));
      }
      if (!pilotProfile.completedMissions.includes(mission.id)) {
        handleUpdatePilotProfile({
          completedMissions: [...pilotProfile.completedMissions, mission.id],
          xp: pilotProfile.xp + mission.rewardXp,
        });
      }
    },
    [handleStartFlight, handleUpdatePilotProfile, pilotProfile]
  );

  const handleRestartFlight = useCallback(() => {
    viewportRef.current?.unlockAudio();
    setLandingReport(null);
    clearCrashState();
    setReplayActive(false);
    setOverhead({ ...DEFAULT_OVERHEAD_SYSTEMS });
    setAutopilot((prev) => ({ ...prev, engaged: false }));
    viewportRef.current?.spawnAt(
      lastSpawn.airport,
      lastSpawn.runway,
      lastSpawn.spawnType,
      lastSpawn.fuelPercent
    );
    setMenuOpen(false);
  }, [clearCrashState, lastSpawn]);

  const handleCycleTimeOfDay = useCallback(() => {
    viewportRef.current?.playSwitchClick();
    setWeather((prev) => {
      const h = prev.timeOfDayHours;
      const nextHour =
        h >= 8 && h < 16.8
          ? 18.4 // Golden Sunset
          : h >= 16.8 && h < 20.2
          ? 22.8 // City Night Lights
          : h >= 20.2 || h < 5.2
          ? 6.2 // Sunrise Dawn
          : 14.5; // Bright Afternoon Day
      return { ...prev, timeOfDayHours: nextHour };
    });
  }, []);

  const handleCycleWeather = useCallback(() => {
    viewportRef.current?.playSwitchClick();
    const order: Array<keyof typeof WEATHER_PRESETS> = [
      'clear',
      'scattered',
      'rain',
      'thunderstorm',
      'snow',
      'fog',
    ];
    setWeather((prev) => {
      const idx = order.indexOf(prev.preset);
      const nextPreset = order[(idx + 1) % order.length];
      return {
        ...prev,
        ...WEATHER_PRESETS[nextPreset],
      };
    });
  }, []);

  const handleJumpFinalApproach = useCallback(() => {
    viewportRef.current?.playSwitchClick();
    handleStartFlight(
      lastSpawn.airport,
      lastSpawn.runway,
      'air',
      flightPlan,
      lastSpawn.fuelPercent
    );
  }, [flightPlan, handleStartFlight, lastSpawn]);

  const handleEngageToga = useCallback(() => {
    viewportRef.current?.setToga();
  }, []);

  const handleSendAtcAction = useCallback(
    (
      action:
        | 'REQUEST_IFR_CLEARANCE'
        | 'REQUEST_TAXI'
        | 'REQUEST_TAKEOFF'
        | 'REQUEST_VECTORS'
        | 'REQUEST_LANDING'
    ) => {
      viewportRef.current?.playAtcClick();
      atcRef.current.callsign = pilotProfile.callsign;
      if (action === 'REQUEST_IFR_CLEARANCE') {
        atcRef.current.requestIfrClearance(flightState, flightPlan);
      } else if (action === 'REQUEST_TAXI') {
        atcRef.current.requestTaxi(flightState);
      } else if (action === 'REQUEST_TAKEOFF') {
        atcRef.current.requestTakeoffClearance(flightState);
      } else if (action === 'REQUEST_VECTORS') {
        atcRef.current.requestVectorsToDestination(flightState, flightPlan);
      } else if (action === 'REQUEST_LANDING') {
        atcRef.current.requestLandingClearance(flightState);
      }
      setAtcMessages([...atcRef.current.messages]);
    },
    [flightPlan, flightState, pilotProfile.callsign]
  );

  const handleSendChat = useCallback(
    async (text: string, channel: 'GLOBAL' | 'SERVER' | 'ATC') => {
      const trimmed = text.trim();
      if (!trimmed) return;

      const sendViaRest = async () => {
        try {
          const res = await fetch('/api/multiplayer/chat', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              channel,
              text: trimmed,
              serverId: activeServerId,
              username: pilotProfile.username,
              callsign: pilotProfile.callsign,
            }),
          });
          if (res.ok) {
            const data = await res.json();
            if (data.message) {
              setChatMessages((prev) => {
                if (prev.some((m) => m.id === data.message.id)) return prev;
                return [...prev.slice(-79), data.message];
              });
              return;
            }
          }
        } catch {
          // fallback local echo if server unreachable
        }
        setChatMessages((prev) => [
          ...prev.slice(-79),
          {
            id: `local-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            timestamp: new Date().toISOString(),
            channel,
            serverId: activeServerId,
            username: pilotProfile.username,
            callsign: pilotProfile.callsign,
            text: trimmed,
          },
        ]);
      };

      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
        try {
          wsRef.current.send(
            JSON.stringify({
              type: 'chat:send',
              channel,
              text: trimmed,
              serverId: activeServerId,
              username: pilotProfile.username,
              callsign: pilotProfile.callsign,
            })
          );
          return;
        } catch {
          // fall through to REST
        }
      }
      await sendViaRest();
    },
    [activeServerId, pilotProfile.callsign, pilotProfile.username]
  );

  const handleJoinServer = useCallback(
    (serverId: string) => {
      setActiveServerId(serverId);
      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
        const st = flightStateLatestRef.current;
        wsRef.current.send(
          JSON.stringify({
            type: 'pilot:update',
            serverId,
            sessionToken: sessionTokenRef.current || undefined,
            username: pilotProfile.username,
            callsign: pilotProfile.callsign,
            aircraftId,
            liveryId,
            lat: st.lat,
            lon: st.lon,
            altitudeMeters: st.altitudeMeters,
            headingRad: st.headingRad,
            pitchRad: st.pitchRad,
            rollRad: st.rollRad,
            groundSpeedKt: st.groundSpeedKt,
            phase: homeScreenOpen ? 'HOME' : st.phase,
          })
        );
      }
    },
    [aircraftId, homeScreenOpen, liveryId, pilotProfile.callsign, pilotProfile.username]
  );

  const handleCreateServer = useCallback(
    async (name: string, region: string, isPrivate: boolean) => {
      try {
        const res = await fetch('/api/multiplayer/create-server', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name, region, isPrivate }),
        });
        const data = await res.json();
        if (data.room) {
          setMultiplayerRooms((prev) => [...prev, data.room]);
          handleJoinServer(data.room.id);
        }
      } catch {
        // ignore
      }
    },
    [handleJoinServer]
  );

  const handleDirectToAirport = useCallback(
    (targetAirport: AirportData) => {
      handleSelectGpsDestination(targetAirport);
      setAutopilot((prev) => ({ ...prev, lnav: true, headingHold: false }));
    },
    [handleSelectGpsDestination]
  );

  const handleUpdateSettings = useCallback((patch: Partial<SimSettings>) => {
    setSettings((prev) => {
      const next: SimSettings = { ...prev, ...patch, terrainProvider: 'google-earth' };
      try {
        localStorage.setItem('ymax_flight_settings_v2', JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const handleSelectAircraft = useCallback(
    (id: AircraftId) => {
      const owned =
        progressionRef.current.ownedAircraft.includes(id) || isAircraftUnlocked(id, dlcState);
      if (!owned) {
        const spec = AIRCRAFT_FLEET[id];
        const msg = `${spec?.name || id} is locked (Requires LVL ${spec?.requiredLevel} & $${spec?.price.toLocaleString()}). Open the Aircraft Shop or redeem a DLC code!`;
        setDlcFeedback({ type: 'info', text: msg });
        setProgressionHubTab('shop');
        setProgressionHubOpen(true);
        return;
      }
      setAircraftId(id);
      updateProgression((prev) => ({ ...prev, activeAircraftId: id }), false);
    },
    [dlcState, updateProgression]
  );

  const handleRedeemDlcCode = useCallback(
    (rawCode: string) => {
      const res = redeemDlcCode(rawCode, dlcState);
      if (res.ok) {
        setDlcState(res.nextState);
        if (res.unlockedAircraftId) {
          const unlockedId = res.unlockedAircraftId;
          setAircraftId(unlockedId);
          updateProgression(
            (prev) => {
              const ownedSet = new Set<AircraftId>(prev.ownedAircraft);
              ownedSet.add(unlockedId);
              return {
                ...prev,
                ownedAircraft: AIRCRAFT_PROGRESSION_ORDER.filter((aid) => ownedSet.has(aid)),
                activeAircraftId: unlockedId,
              };
            },
            true
          );
        }
        setDlcFeedback({ type: 'success', text: res.message });
      } else {
        setDlcFeedback({
          type: res.duplicate ? 'info' : 'error',
          text: res.message,
        });
      }
    },
    [dlcState, updateProgression]
  );

  const handleChangeGraphicsTier = useCallback((tier: GraphicsTier) => {
    setGraphicsTier(tier);
    saveGraphicsTier(tier);
    setSettings((prev) => ({
      ...prev,
      graphicsQuality: tier,
      cloudDensity: tier === 'high' ? 1 : tier === 'medium' ? 0.45 : 0,
      buildingDensity: tier === 'high' ? 'normal' : 'low',
      aiTrafficEnabled: tier !== 'low',
    }));
  }, []);

  const handleUnlockAllYmaxOnly = useCallback(() => {
    const res = unlockAllOwnerAccess(dlcState);
    setDlcState(res.nextState);
    const allMissionIds = PROGRESSION_MISSIONS.map((m) => m.id);
    const allAchievementIds = ACHIEVEMENTS_CATALOG.map((a) => a.id);
    const allContractIds = FLIGHT_CONTRACTS.map((c) => c.id);
    const allChallengeIds = DAILY_WEEKLY_CHALLENGES.map((c) => c.id);
    updateProgression(
      (prev) => ({
        ...prev,
        money: 999_999_999,
        totalEarnings: Math.max(prev.totalEarnings, 999_999_999),
        xp: Math.max(prev.xp, 1_000_000_000),
        level: 1_000_000,
        rank: 'Aviation Legend',
        ownedAircraft: [...AIRCRAFT_PROGRESSION_ORDER],
        flownAircraft: [...AIRCRAFT_PROGRESSION_ORDER],
        completedMissionIds: Array.from(new Set([...prev.completedMissionIds, ...allMissionIds])),
        claimedMissionIds: Array.from(new Set([...prev.claimedMissionIds, ...allMissionIds])),
        unlockedAchievementIds: Array.from(
          new Set([...prev.unlockedAchievementIds, ...allAchievementIds])
        ),
        claimedAchievementIds: Array.from(
          new Set([...prev.claimedAchievementIds, ...allAchievementIds])
        ),
        completedContractIds: Array.from(
          new Set([...prev.completedContractIds, ...allContractIds])
        ),
        claimedChallengeIds: Array.from(
          new Set([...prev.claimedChallengeIds, ...allChallengeIds])
        ),
        dailyStreakDay: 7,
      }),
      true
    );
  }, [dlcState, updateProgression]);

  const syncMaglevToServer = useCallback(
    (m: MaglevSaveData) => {
      const uname = signedInUser?.username || pilotProfile.username || 'Local Driver';
      fetch('/api/maglev/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: uname,
          xp: m.xp,
          level: m.level,
          unlockedTrains: m.unlockedTrains,
          completedJourneysCount: m.completedJourneysCount,
          totalDistanceKm: m.totalDistanceKm,
          maxSpeedReachedKmh: m.maxSpeedReachedKmh,
        }),
      }).catch(() => {});
    },
    [pilotProfile.username, signedInUser?.username]
  );

  const handleUnlockAllMaglev = useCallback(() => {
    const curMaglev = loadMaglevSave();
    const allTrainIds = MAGLEV_TRAINS.map((t) => t.id);
    const allJourneyIds = MAGLEV_JOURNEYS.map((j) => j.id);
    const nextMaglev: MaglevSaveData = {
      ...curMaglev,
      xp: Math.max(curMaglev.xp, 50000),
      points: Math.max(curMaglev.points || 0, 999_999_999_999),
      level: Math.max(curMaglev.level, 50),
      completedJourneysCount: Math.max(curMaglev.completedJourneysCount, 25),
      unlockedTrains: allTrainIds,
      unlockedJourneys: allJourneyIds,
      selectedTrainId:
        curMaglev.selectedTrainId && allTrainIds.includes(curMaglev.selectedTrainId)
          ? curMaglev.selectedTrainId
          : 'link_line_2',
      economyV2: true,
      adminUnlockedAll: true,
    };
    saveMaglevSave(nextMaglev);
    syncMaglevToServer(nextMaglev);
    setMaglevSaveNonce((n) => n + 1);
  }, [syncMaglevToServer]);

  const handleGiftLocal = useCallback(
    (payload: LocalGiftPayload) => {
      if (payload.maglevXp || payload.maglevUnlockAll) {
        const curM = loadMaglevSave();
        const nextXp = curM.xp + (payload.maglevXp || 0) + (payload.maglevUnlockAll ? 12000 : 0);
        const nextCompleted = Math.max(
          curM.completedJourneysCount,
          payload.maglevUnlockAll ? 12 : 0
        );
        const nextTrains = payload.maglevUnlockAll
          ? MAGLEV_TRAINS.map((t) => t.id)
          : evaluateUnlockedTrains(nextXp, nextCompleted, curM.unlockedTrains);
        const nextM: MaglevSaveData = {
          ...curM,
          xp: nextXp,
          points: (curM.points || 0) + (payload.maglevXp || 0) + (payload.maglevUnlockAll ? 50000 : 0),
          level: Math.max(
            curM.level,
            computeMaglevLevelFromXp(nextXp).level,
            payload.maglevUnlockAll ? 15 : 1
          ),
          completedJourneysCount: nextCompleted,
          unlockedTrains: nextTrains,
          economyV2: true,
          adminUnlockedAll: curM.adminUnlockedAll || Boolean(payload.maglevUnlockAll),
        };
        saveMaglevSave(nextM);
        syncMaglevToServer(nextM);
        setMaglevSaveNonce((n) => n + 1);
      }
      if (payload.ymaxCash || payload.ymaxXp) {
        updateProgression(
          (prev) => ({
            ...prev,
            money: prev.money + (payload.ymaxCash || 0),
            totalEarnings: prev.totalEarnings + (payload.ymaxCash || 0),
            xp: prev.xp + (payload.ymaxXp || 0),
          }),
          true
        );
      }
    },
    [syncMaglevToServer, updateProgression]
  );

  // Kept only for Admin Panel unlocks (no leaked Ctrl+Alt+3 trigger)
  const handleOwnerUnlockAll = useCallback(() => {
    setTrollShortcutMessage("You ain't gettin' anythin kid.");
    if (trollTimerRef.current) window.clearTimeout(trollTimerRef.current);
    trollTimerRef.current = window.setTimeout(() => setTrollShortcutMessage(null), 4200);
  }, []);

  // Prompt unauthenticated users to sign up or sign in right away before playing (once Firebase auth state resolves)
  const initialAuthPromptedRef = useRef(false);

  // Firebase Auth listener + automatic 3-Portal Cloud & Server Sync hydration
  useEffect(() => {
    const unsub = subscribeToAuth((user) => {
      setFirebaseUser(user);
      setCloudError(null);
      if (!user) {
        setCloudHydratedUid(null);
        setCloudSyncStatus('idle');
        if (!initialAuthPromptedRef.current) {
          initialAuthPromptedRef.current = true;
          setFirebaseAuthInitialMenu('signup');
          setFirebaseAuthOpen(true);
        }
        return;
      }
      initialAuthPromptedRef.current = true;
      const fbName = (user.displayName || user.email?.split('@')[0] || 'Player')
        .replace(/[^\w\s.-]/g, '')
        .trim()
        .slice(0, 24) || 'Player';
      const fbCallsign = fbName.replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 8) || 'YMX101';
      void handleSignIn(fbName, fbCallsign);

      setCloudSyncStatus('syncing');
      Promise.all([
        loadCloudFlightSave(user.uid).catch(() => null),
        loadCloudMaglevSave(user.uid).catch(() => null),
      ])
        .then(([flightSave, maglevSave]) => {
          if (flightSave) {
            updateProgression((prev) => {
              const mergedXp = Math.max(prev.xp, flightSave.xp);
              const lvlInfo = getLevelInfoForXp(mergedXp);
              const mergedAircraft = Array.from(
                new Set([...prev.ownedAircraft, ...(flightSave.ownedAircraft as AircraftId[])])
              );
              return {
                ...prev,
                xp: mergedXp,
                level: Math.max(prev.level, flightSave.level, lvlInfo.level),
                rank: lvlInfo.rank,
                money: Math.max(prev.money, flightSave.money),
                totalEarnings: Math.max(prev.totalEarnings, flightSave.totalEarnings),
                totalFlightTimeSec: Math.max(prev.totalFlightTimeSec, flightSave.totalFlightTimeSec),
                totalDistanceNm: Math.max(prev.totalDistanceNm, flightSave.totalDistanceNm),
                totalLandings: Math.max(prev.totalLandings, flightSave.totalLandings),
                bestLandingScore: Math.max(prev.bestLandingScore, flightSave.bestLandingScore),
                ownedAircraft: mergedAircraft,
                activeAircraftId: mergedAircraft.includes(flightSave.activeAircraftId as AircraftId)
                  ? (flightSave.activeAircraftId as AircraftId)
                  : prev.activeAircraftId,
                completedMissionIds: Array.from(
                  new Set([...prev.completedMissionIds, ...flightSave.completedMissionIds])
                ),
                unlockedAchievementIds: Array.from(
                  new Set([...prev.unlockedAchievementIds, ...flightSave.unlockedAchievementIds])
                ),
              };
            }, false);
            setTrainingStats((prev) => ({
              bestScore: Math.max(prev.bestScore, flightSave.trainingBestScore),
              completed: Math.max(prev.completed, flightSave.trainingsCompleted),
            }));
          }
          if (maglevSave) {
            const localM = loadMaglevSave();
            const mergedXp = Math.max(localM.xp, maglevSave.xp);
            const mergedCompleted = Math.max(
              localM.completedJourneysCount,
              maglevSave.completedJourneysCount
            );
            const mergedUnlocked = evaluateUnlockedTrains(
              mergedXp,
              mergedCompleted,
              Array.from(
                new Set([
                  ...localM.unlockedTrains,
                  ...(maglevSave.unlockedTrains as MaglevTrainId[]),
                ])
              )
            );
            const mergedMaglev: MaglevSaveData = {
              ...localM,
              xp: mergedXp,
              points: Math.max(localM.points || 0, maglevSave.points || 0),
              level: Math.max(
                localM.level,
                maglevSave.level,
                computeMaglevLevelFromXp(mergedXp).level
              ),
              unlockedTrains: mergedUnlocked,
              selectedTrainId: mergedUnlocked.includes(maglevSave.selectedTrainId as MaglevTrainId)
                ? (maglevSave.selectedTrainId as MaglevTrainId)
                : localM.selectedTrainId,
              selectedJourneyId:
                (maglevSave.selectedJourneyId as MaglevJourneyId) || localM.selectedJourneyId,
              completedJourneysCount: mergedCompleted,
              totalDistanceKm: Math.max(localM.totalDistanceKm, maglevSave.totalDistanceKm),
              perfectStops: Math.max(localM.perfectStops, maglevSave.perfectStops),
              maxSpeedReachedKmh: Math.max(localM.maxSpeedReachedKmh, maglevSave.maxSpeedReachedKmh),
              hasPlayedBefore: localM.hasPlayedBefore || mergedCompleted > 0 || mergedXp > 0,
            };
            saveMaglevSave(mergedMaglev);
            setMaglevSaveNonce((n) => n + 1);
          }
          setCloudHydratedUid(user.uid);
          setCloudSyncStatus('synced');
        })
        .catch((err) => {
          setCloudSyncStatus('error');
          setCloudError(err instanceof Error ? err.message : 'Cloud load failed.');
        });
    });
    return unsub;
  }, [handleSignIn, updateProgression]);

  // Debounced automatic Firebase Cloud Save whenever Flight Sim or MAGLEV updates
  const performCloudSync = useCallback(async () => {
    if (!firebaseUser) return;
    setCloudSyncStatus('syncing');
    setCloudError(null);
    try {
      const curMaglev = loadMaglevSave();
      await Promise.all([
        saveCloudFlightSave(firebaseUser, {
          level: progression.level,
          xp: progression.xp,
          rank: progression.rank,
          money: progression.money,
          totalEarnings: progression.totalEarnings,
          totalFlightTimeSec: progression.totalFlightTimeSec,
          totalDistanceNm: progression.totalDistanceNm,
          totalLandings: progression.totalLandings,
          bestLandingScore: progression.bestLandingScore,
          ownedAircraft: progression.ownedAircraft,
          activeAircraftId: progression.activeAircraftId,
          completedMissionIds: progression.completedMissionIds,
          unlockedAchievementIds: progression.unlockedAchievementIds,
          trainingBestScore: trainingStats.bestScore,
          trainingsCompleted: trainingStats.completed,
        }),
        saveCloudMaglevSave(firebaseUser, {
          xp: curMaglev.xp,
          points: curMaglev.points || 0,
          level: curMaglev.level,
          unlockedTrains: curMaglev.unlockedTrains,
          selectedTrainId: curMaglev.selectedTrainId,
          selectedJourneyId: curMaglev.selectedJourneyId,
          completedJourneysCount: curMaglev.completedJourneysCount,
          totalDistanceKm: curMaglev.totalDistanceKm,
          perfectStops: curMaglev.perfectStops,
          maxSpeedReachedKmh: curMaglev.maxSpeedReachedKmh,
        }),
      ]);
      setCloudSyncStatus('synced');
    } catch (err) {
      setCloudSyncStatus('error');
      setCloudError(err instanceof Error ? err.message : 'Cloud save failed.');
    }
  }, [firebaseUser, progression, trainingStats]);

  useEffect(() => {
    if (!firebaseUser || cloudHydratedUid !== firebaseUser.uid) return;
    const timer = window.setTimeout(() => {
      void performCloudSync();
    }, 2200);
    return () => window.clearTimeout(timer);
  }, [firebaseUser, cloudHydratedUid, performCloudSync, maglevSaveNonce]);

  // Launch Flight Sim Ring & Obstacle Training
  const handleStartFlightTraining = useCallback(
    (difficulty: FlightTrainingDifficulty = 'rookie') => {
      setPlayerRole('pilot');
      setWorldView('flight');
      setHomeScreenOpen(false);
      setMenuOpen(false);
      setLaunchLoading(null);
      pendingTrainingDifficultyRef.current = difficulty;
      window.setTimeout(() => {
        const diff = pendingTrainingDifficultyRef.current;
        if (diff && viewportRef.current) {
          pendingTrainingDifficultyRef.current = null;
          viewportRef.current.startTrainingCourse(diff);
        }
      }, 280);
    },
    []
  );

  const handleFlightTrainingEvent = useCallback(
    (ev: FlightTrainingStepEvents) => {
      if (ev.ringPassed) {
        const { moneyReward, xpReward } = ev.ringPassed;
        updateProgression(
          (prev) => ({
            ...prev,
            money: prev.money + moneyReward,
            xp: prev.xp + xpReward,
            totalEarnings: prev.totalEarnings + moneyReward,
          }),
          true
        );
      }
      if (ev.completed) {
        const { totalMoney, totalXp, score } = ev.completed;
        updateProgression(
          (prev) => ({
            ...prev,
            money: prev.money + totalMoney,
            xp: prev.xp + totalXp,
            totalEarnings: prev.totalEarnings + totalMoney,
          }),
          true
        );
        setTrainingStats((prev) => ({
          bestScore: Math.max(prev.bestScore, score),
          completed: prev.completed + 1,
        }));
      }
    },
    [updateProgression]
  );



  // (Ctrl+Alt+3 master unlock removed; handled cleanly by global key listener above)

  const handleSonicBoom = useCallback(() => {
    setSonicBoomBanner(true);
    if (sonicBoomTimerRef.current) window.clearTimeout(sonicBoomTimerRef.current);
    sonicBoomTimerRef.current = window.setTimeout(() => {
      setSonicBoomBanner(false);
    }, 3400);
  }, []);

  const handleCabinLayoutChange = useCallback((layout: CabinLayoutMeta, deck: 1 | 2) => {
    setCabinLayout(layout);
    setActiveCabinDeck(deck);
  }, []);

  const handleUpdateAutopilot = useCallback((patch: Partial<AutopilotState>) => {
    setAutopilot((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleCycleSimRate = useCallback(() => {
    setSimRate((prev) => (prev === 1 ? 2 : prev === 2 ? 4 : 1));
  }, []);

  const handleToggleSmoke = useCallback(() => {
    viewportRef.current?.playSwitchClick();
    setSmokeEnabled((prev) => !prev);
  }, []);

  const handleLevelWings = useCallback(() => {
    viewportRef.current?.levelWings();
  }, []);

  const handleCaptureScreenshot = useCallback(() => {
    const dataUrl = viewportRef.current?.captureScreenshot();
    if (!dataUrl) return;
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = `ymaxair-${aircraftId}-${Date.now()}.png`;
    link.click();
  }, [aircraftId]);

  const handleQuickCityJump = useCallback(
    (icao: string) => {
      const ap = findAirportByIcao(icao);
      if (!ap) return;
      viewportRef.current?.playSwitchClick();
      const rwy = ap.runways[0];
      setLastSpawn({
        airport: ap,
        runway: rwy.ident,
        spawnType: 'runway',
        fuelPercent: lastSpawn.fuelPercent,
      });
      handleSpawnAtCoordinates(
        ap.lat,
        ap.lon,
        Math.max(2200, ap.elevationFt + 1800),
        rwy.headingDeg,
        aircraftId === 'concorde' ? 320 : aircraftId === 'a380' ? 230 : 215
      );
    },
    [aircraftId, handleSpawnAtCoordinates, lastSpawn.fuelPercent]
  );

  const currentReplayFrame =
    replayActive && replayBufferRef.current.length > 0
      ? replayBufferRef.current[
          Math.min(replayBufferRef.current.length - 1, Math.max(0, replayIndex))
        ]
      : null;

  const activeServerObj =
    multiplayerRooms.find((r) => r.id === activeServerId) || multiplayerRooms[0];

  const destinationAirport = flightPlan
    ? findAirportByIcao(flightPlan.destinationIcao) || null
    : null;

  const handleTourStepSceneChange = useCallback(
    (step: TourStep) => {
      // Reset transient tour panels first
      setTourPreviewTouch(false);
      setPhotoModeActive(false);

      if (step.scene === 'home') {
        setMenuOpen(false);
        setShowOverhead(false);
        setShowAtc(false);
        setShowGps(false);
        setShowChat(false);
        setToolsOpen(false);
        setHomeScreenOpen(true);
        return;
      }

      // All cockpit/panel/hub steps leave the Home Screen so the live cockpit/panel is visible
      setHomeScreenOpen(false);
      setDockCollapsed(false);
      if (!settings.showAvionics) {
        handleUpdateSettings({ showAvionics: true });
      }

      if (step.scene === 'hud') {
        setMenuOpen(false);
        setShowOverhead(false);
        setShowAtc(false);
        setShowGps(false);
        setShowChat(false);
        setToolsOpen(false);
      } else if (step.scene === 'overhead') {
        setMenuOpen(false);
        setShowAtc(false);
        setShowGps(false);
        setShowChat(false);
        setToolsOpen(false);
        setShowOverhead(true);
      } else if (step.scene === 'touch') {
        setMenuOpen(false);
        setShowOverhead(false);
        setShowAtc(false);
        setShowGps(false);
        setShowChat(false);
        setToolsOpen(false);
        setTourPreviewTouch(true);
      } else if (step.scene === 'atc') {
        setMenuOpen(false);
        setShowOverhead(false);
        setShowGps(false);
        setShowChat(false);
        setToolsOpen(false);
        setShowAtc(true);
      } else if (step.scene === 'gps') {
        setMenuOpen(false);
        setShowOverhead(false);
        setShowAtc(false);
        setShowChat(false);
        setToolsOpen(false);
        setShowGps(true);
      } else if (step.scene === 'chat') {
        setMenuOpen(false);
        setShowOverhead(false);
        setShowAtc(false);
        setShowGps(false);
        setToolsOpen(false);
        setShowChat(true);
      } else if (step.scene.startsWith('tools-')) {
        setMenuOpen(false);
        setShowOverhead(false);
        setShowAtc(false);
        setShowGps(false);
        setShowChat(false);
        const tabMap: Record<string, FlightToolTab> = {
          'tools-checklists': 'checklists',
          'tools-weight': 'weight',
          'tools-metar': 'metar',
          'tools-logbook': 'logbook',
          'tools-cabinpa': 'cabinpa',
        };
        setToolsTab(tabMap[step.scene] || 'checklists');
        setToolsOpen(true);
      } else if (step.scene === 'menu-airports') {
        setShowOverhead(false);
        setShowAtc(false);
        setShowGps(false);
        setShowChat(false);
        setToolsOpen(false);
        setMenuTab('airports');
        setMenuOpen(true);
      } else if (step.scene === 'menu-settings') {
        setShowOverhead(false);
        setShowAtc(false);
        setShowGps(false);
        setShowChat(false);
        setToolsOpen(false);
        setMenuTab('settings');
        setMenuOpen(true);
      }
    },
    [handleUpdateSettings, settings.showAvionics]
  );

  const handleCloseTour = useCallback(() => {
    setTourOpen(false);
    setTourPreviewTouch(false);
    setShowOverhead(false);
    setShowAtc(false);
    setShowGps(false);
    setShowChat(false);
    setToolsOpen(false);
    setMenuOpen(false);
  }, []);

  const [gmpQuotaExceeded, setGmpQuotaExceeded] = useState(false);

  useEffect(() => {
    const onQuota = () => setGmpQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuota);
  }, []);

  useEffect(() => {
    const isOldUi = settings.uiStyle === 'old';
    document.documentElement.dataset.uiStyle = isOldUi ? 'old' : 'new';
    document.documentElement.dataset.uiTheme =
      !isOldUi && settings.liquidGlassUi ? 'liquid-glass' : 'aerospace';
  }, [settings.liquidGlassUi, settings.uiStyle]);

  const extraAcMeta = getExtraAircraftMeta(aircraftId);
  const maxPayloadByAircraft: Partial<Record<AircraftId, number>> = {
    c172: 280,
    kingair350: 1200,
    learjet45: 1000,
    es30: 3200,
    atr72: 7200,
    b737_700: 14500,
    a320: 16500,
    b738: 17500,
    b737_max8: 18000,
    b787_9: 46000,
    a380: 85000,
    concorde: 15000,
    cyberfly: 550,
  };
  const maxPayloadKg = extraAcMeta
    ? extraAcMeta.spec.maxPassengers * 84 + extraAcMeta.maxCargoKg
    : maxPayloadByAircraft[aircraftId] ?? 17500;
  const payloadKg = Math.min(maxPayloadKg, weightBalance.passengers * 84 + weightBalance.cargoKg);
  const simPaused =
    activePortal !== 'flight' ||
    menuOpen ||
    homeScreenOpen ||
    tourOpen ||
    worldView !== 'flight' ||
    Boolean(launchLoading);
  const activePilotsVisible = remotePilots.filter(
    (p) => p.phase !== 'HOME' && p.phase !== 'CRASHED'
  );
  const activeLiveryObj = LIVERIES[liveryId] || LIVERIES['southeast-air'];

  const sharedGlobalOverlays = (
    <>
      {!wipUnlocked && <WipGateScreen />}
      {wipUnlocked && (globalBroadcast || maintenanceBanner) && (
        <div
          className={`fixed top-0 inset-x-0 z-[115] px-4 py-1.5 text-center text-xs font-semibold tracking-wide border-b ${
            maintenanceBanner || globalBroadcast?.level === 'alert'
              ? 'bg-rose-700 border-rose-800 text-white'
              : globalBroadcast?.level === 'event'
              ? 'bg-[#2c6693] border-[#214f73] text-white'
              : 'bg-[#3b82b6] border-[#2f6f9e] text-white'
          }`}
        >
          {maintenanceBanner && !globalBroadcast
            ? 'Maintenance Notice Active — Sign in so your progress is safely saved.'
            : globalBroadcast?.text}
        </div>
      )}
      {trollShortcutMessage && (
        <div className="fixed inset-0 z-[250] flex items-center justify-center pointer-events-none p-4">
          <div className="rounded-xl border border-rose-500 bg-[#131922]/95 px-8 py-5 text-center shadow-2xl">
            <div className="font-display text-xl sm:text-2xl font-bold text-white tracking-tight">
              {trollShortcutMessage}
            </div>
          </div>
        </div>
      )}
      <AdminPanelModal
        open={adminOpen}
        activePortal={activePortal}
        onClose={() => setAdminOpen(false)}
        onAdminUnlocked={() => setWipUnlocked(true)}
        wipGateLocked={!wipUnlocked}
        onToggleWipGate={(locked) => setWipUnlocked(!locked)}
        onUnlockAllYmax={handleUnlockAllYmaxOnly}
        onUnlockAllMaglev={handleUnlockAllMaglev}
        onGiftLocal={handleGiftLocal}
        onAfterGlobalWipe={(newEpoch) => {
          if (newEpoch) void applyLocalPortalReset(newEpoch);
        }}
      />
      <FirebaseAuthModal
        open={wipUnlocked && firebaseAuthOpen}
        initialMenu={firebaseAuthInitialMenu}
        onClose={() => {
          setFirebaseAuthOpen(false);
          setAuthGateNotice(null);
        }}
        user={firebaseUser}
        cloudSyncStatus={cloudSyncStatus}
        cloudError={cloudError}
        level={progression.level}
        xp={progression.xp}
        rank={progression.rank}
        money={progression.money}
        ownedAircraftCount={progression.ownedAircraft.length}
        maglevLevel={maglevSummary.level}
        maglevXp={maglevSummary.xp}
        maglevTrainsCount={maglevSummary.trainsCount}
        requiredNotice={authGateNotice}
        onForceSync={performCloudSync}
      />
    </>
  );

  const handleLaunchWithCloudGate = (target: 'maglev' | 'flight') => {
    if (firebaseUser) {
      if (target === 'maglev') {
        setActivePortal('maglev');
        syncMaglevToServer(loadMaglevSave());
      } else {
        setActivePortal('flight');
        setHomeScreenOpen(true);
      }
      return;
    }

    if (guestPlaysUsed < 1) {
      const nextCount = guestPlaysUsed + 1;
      setGuestPlaysUsed(nextCount);
      try {
        localStorage.setItem('ymax_guest_plays_used_v1', String(nextCount));
      } catch {
        // ignore storage error
      }
      if (target === 'maglev') {
        setActivePortal('maglev');
        syncMaglevToServer(loadMaglevSave());
      } else {
        setActivePortal('flight');
        setHomeScreenOpen(true);
      }
      setPortalResetNotice(
        'Free Guest Play (1 of 1) used — create a free Cloud Account next time to keep playing and save your progress!'
      );
      return;
    }

    setPendingPortalAfterAuth(target);
    openFirebaseAuthModal(
      'signup',
      'Cloud Account required to continue: You have used your 1 free guest play. Sign in or create a free Cloud Account so your progress, planes, trains, money & XP are safely saved!'
    );
  };

  if (!wipUnlocked) {
    return <main className="fixed inset-0 overflow-hidden bg-[#d7dde2]">{sharedGlobalOverlays}</main>;
  }

  if (activePortal === 'portal') {
    return (
      <>
        <PortalSplitHome
          flightLevel={getLevelInfoForXp(progression.xp).level}
          flightAircraftCount={progression.ownedAircraft.length}
          flightMoney={progression.money}
          maglevLevel={maglevSummary.level}
          maglevXp={maglevSummary.xp}
          maglevTrainsCount={maglevSummary.trainsCount}
          signedInUser={signedInUser}
          authError={authError}
          resetNotice={portalResetNotice}
          onDismissResetNotice={() => setPortalResetNotice(null)}
          graphicsTier={graphicsTier}
          onChangeGraphicsTier={handleChangeGraphicsTier}
          themeMode={themeMode}
          onToggleThemeMode={handleToggleThemeMode}
          onOpenAuthModal={(menu) => openFirebaseAuthModal(menu)}
          onSignOut={async () => {
            await handleSignOut();
            await signOutFirebase().catch(() => {});
          }}
          guestPlaysUsed={guestPlaysUsed}
          isCloudSignedIn={Boolean(firebaseUser)}
          onSelectMaglev={() => handleLaunchWithCloudGate('maglev')}
          onSelectYmaxFlight={() => handleLaunchWithCloudGate('flight')}
        />
        {sharedGlobalOverlays}
      </>
    );
  }

  if (activePortal === 'maglev') {
    return (
      <>
        <MaglevApp
          onReturnToPortal={() => setActivePortal('portal')}
          signedInUser={signedInUser}
          cloudSyncStatus={cloudSyncStatus}
          onOpenAuthModal={openFirebaseAuthModal}
          externalSaveNonce={maglevSaveNonce}
          fastMode={fastMode}
          graphicsTier={graphicsTier}
          themeMode={themeMode}
          onToggleThemeMode={handleToggleThemeMode}
          onSaveChanged={(nextMaglev) => {
            syncMaglevToServer(nextMaglev);
            setMaglevSaveNonce((n) => n + 1);
          }}
        />
        {sharedGlobalOverlays}
      </>
    );
  }

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-[#f4f7fb] dark:bg-slate-950">
      {sharedGlobalOverlays}
      {gmpQuotaExceeded && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}
      {/* REAL FLIGHT WORLD VIEWPORT — Only mounts when actually flying (0% GPU usage on Home Screen!) */}
      {!homeScreenOpen && worldView === 'flight' && (
        <FlightViewport
          ref={viewportRef}
          initialAirport={INITIAL_AIRPORT}
          initialRunway={INITIAL_RUNWAY}
          initialSpawnType="runway"
          aircraftId={aircraftId}
          paused={simPaused}
          cameraMode={cameraMode}
          liveryId={liveryId}
          customization={progression.customizations[aircraftId] || null}
          weather={weather}
          autopilot={autopilot}
          flightPlan={flightPlan}
          overhead={overhead}
          groundOps={groundOps}
          autobrake={autobrake}
          payloadKg={payloadKg}
          remotePilots={activePilotsVisible}
          selfPilotId={selfPilotId}
          replayFrame={currentReplayFrame}
          settings={settings}
          simRate={simRate}
          smokeEnabled={smokeEnabled}
          passengerAutoFly={passengerAutoFly}
          passengerDestinationAirport={passengerDestAirport}
          cabinLightingMode={cabinLightingMode}
          pilotFlightMode={pilotFlightMode}
          fastMode={fastMode}
          onTelemetry={handleTelemetry}
          onCameraModeChange={setCameraMode}
          onLandingReport={handleLandingReport}
          onCrashReport={handleCrashReport}
          onWarningsChange={setWarnings}
          onTogglePause={handleTogglePause}
          onToggleHudDock={() => setDockCollapsed((c) => !c)}
          onToggleGps={() => setShowGps((v) => !v)}
          onToggleSmoke={() => setSmokeEnabled((v) => !v)}
          onResetAircraft={handleRestartFlight}
          onPassengerFlightUpdate={handlePassengerFlightUpdate}
          onCabinSeatChange={setSeatedCabinSeatId}
          onTrainingUpdate={setFlightTraining}
          onTrainingEvent={handleFlightTrainingEvent}
          onCabinLayoutChange={handleCabinLayoutChange}
          onNearbyGateChange={setNearbyGateInfo}
          onToggleJetwayShortcut={handlePilotToggleJetway}
          onSonicBoom={handleSonicBoom}
        />
      )}

      {/* MEGA 35-GATE INTERNATIONAL AIRPORT TERMINAL (35 Parked Airliners, Banners, Interactive Chairs, Bistro & Duty Free) */}
      {!homeScreenOpen && worldView === 'airport' && (
        <>
          <AirportTerminalViewport
            ref={terminalViewportRef}
            airport={lastSpawn.airport}
            livery={activeLiveryObj}
            gates={terminalGates}
            departures={terminalDepartures}
            activeFlightNumber={activeTerminalFlight.flightNumber}
            activeAirline={activeTerminalFlight.airline}
            activeDestination={activeTerminalFlight.destination}
            activeGate={activeTerminalFlight.gate}
            boardingReady={boardingReady}
            weather={weather}
            onZoneChange={setCurrentAirportZone}
            onPromptChange={setNearbyTerminalPrompt}
            onInteract={handleTerminalInteract}
            onPositionUpdate={(x, z) => setPlayerAirportPos({ x, z })}
          />

          <AirportTerminalHUD
            airport={lastSpawn.airport}
            currentZone={currentAirportZone}
            playerPos={playerAirportPos}
            nearbyPrompt={nearbyTerminalPrompt}
            gates={terminalGates}
            departures={terminalDepartures}
            activeFlight={activeTerminalFlight}
            selectedSeatId={selectedCabinSeatId}
            boardingReady={boardingReady}
            paAnnouncement={terminalPaAnnouncement}
            statusNote={terminalStatusNote}
            showFidsModal={showFidsModal}
            showClippy={showClippy}
            showChat={showChat}
            touchModeEnabled={settings.showTouchControls}
            playerCash={playerCash}
            carryOnBag={carryOnBag}
            activeShopModal={activeShopModal}
            onSetShowFidsModal={setShowFidsModal}
            onCloseShopModal={() => setActiveShopModal(null)}
            onBuyShopItem={handleBuyShopItem}
            onWithdrawCash={handleWithdrawCash}
            onConsumeBagItem={handleConsumeBagItem}
            onSelectFlight={(row) => {
              setSelectedBoardFlightNumber(row.flightNumber);
              if (row.liveryId) handleSelectLivery(row.liveryId);
              // Passenger & Flight Attendant experience is 100% FREE across all 12 aircraft types!
              if (row.aircraftId) {
                setAircraftId(row.aircraftId);
              }
              showBriefTerminalNote(
                `Selected ${row.airline} ${row.flightNumber} to ${row.destination} (Gate ${row.gate}).`
              );
            }}
            onSelectSeat={(seatId) => {
              setSelectedCabinSeatId(seatId);
              airportAudioRef.current?.playScanBeep();
            }}
            onTriggerBoardingCall={() => triggerTerminalBoardingCall(activeTerminalFlight)}
            onInteract={handleTerminalInteract}
            onBoardAircraftNow={() => handleBoardRealAircraft()}
            onTeleportToZone={(zone) => terminalViewportRef.current?.teleportToZone(zone)}
            onTeleportToGate={(gateName) => terminalViewportRef.current?.teleportToGate(gateName)}
            onDismissPa={() => setTerminalPaAnnouncement(null)}
            onToggleClippy={() => setShowClippy((v) => !v)}
            onToggleChat={() => setShowChat((v) => !v)}
            onOpenHome={() => {
              setActiveShopModal(null);
              setWorldView('flight');
              setHomeScreenOpen(true);
            }}
            onTouchMove={(x, y) => terminalViewportRef.current?.setTouchMove(x, y)}
          />
        </>
      )}

      {/* PASSENGER REAL AIRCRAFT CABIN HUD (Active after pressing [E] BOARD AIRCRAFT) */}
      {!homeScreenOpen && !menuOpen && worldView === 'flight' && passengerAutoFly && (
        <PassengerCabinHUD
          flightNumber={passengerFlightNumber}
          airlineName={activeAirlineName}
          departureIcao={lastSpawn.airport.icao}
          destinationIcao={passengerDestAirport?.icao || activeTerminalFlight.destinationIcao}
          destinationCity={passengerDestAirport?.city || activeTerminalFlight.destination}
          flightState={flightState}
          stage={passengerStage}
          stageLabel={passengerStageLabel}
          seatbeltSignOn={passengerSeatbeltOn}
          seatedSeatId={seatedCabinSeatId}
          preferredSeatId={selectedCabinSeatId}
          cabinLighting={cabinLightingMode}
          cabinLayout={cabinLayout}
          activeCabinDeck={activeCabinDeck}
          cameraMode={cameraMode}
          paToast={cabinPaToast}
          showClippy={showClippy}
          onSitInSeat={(seatId) => {
            setSelectedCabinSeatId(seatId);
            setCameraMode('cabin');
            viewportRef.current?.sitInCabinSeat(seatId);
          }}
          onStandUp={() => {
            setCameraMode('cabin');
            viewportRef.current?.standUpInCabin();
          }}
          onChangeCabinDeck={(deck) => {
            setActiveCabinDeck(deck);
            setCameraMode('cabin');
            viewportRef.current?.setCabinDeck(deck);
          }}
          onChangeLighting={(mode) => {
            setCabinLightingMode(mode);
            viewportRef.current?.setCabinLighting(mode);
          }}
          onChangeCamera={(m) => {
            setCameraMode(m);
            viewportRef.current?.setCameraMode(m);
          }}
          onTriggerDescent={() => viewportRef.current?.triggerPassengerDescent()}
          onTakeControlsAsPilot={handlePassengerTakeControls}
          onReturnToTerminal={handlePassengerReturnToTerminal}
          onToggleClippy={() => setShowClippy((v) => !v)}
          onOpenHome={() => {
            setPassengerAutoFly(false);
            setHomeScreenOpen(true);
          }}
        />
      )}

      {/* MODDED HOME SCREEN (With Role Selection: Pilot Runway Flight, Passenger Terminal & Real Cabin, Airport Staff) */}
      {homeScreenOpen && !menuOpen && (
        <HomeScreen
          role={playerRole}
          pilotFlightMode={pilotFlightMode}
          staffJob={staffJob}
          aircraftId={aircraftId}
          liveryId={liveryId}
          selectedAirport={lastSpawn.airport}
          destinationAirport={destinationAirport}
          onlinePilotsCount={Math.max(1, activePilotsVisible.length)}
          signedInUser={signedInUser}
          authError={authError}
          showClippy={showClippy}
          dlcState={dlcState}
          progression={progression}
          dlcFeedback={dlcFeedback}
          onSelectRole={(nextRole) => {
            setPlayerRole(nextRole);
            if (nextRole === 'pilot' && !progression.ownedAircraft.includes(aircraftId)) {
              setAircraftId(progression.activeAircraftId || 'c172');
            }
          }}
          onSelectPilotFlightMode={setPilotFlightMode}
          onSelectStaffJob={setStaffJob}
          onSelectAircraft={handleSelectAircraft}
          onSelectLivery={handleSelectLivery}
          onSelectAirport={(ap) => {
            setLastSpawn((prev) => ({
              ...prev,
              airport: ap,
              runway: ap.runways[0].ident,
            }));
            ensureAirportFlightsAvailable(ap.icao);
          }}
          onSelectDestination={handleSelectGpsDestination}
          onSignIn={handleSignIn}
          onSignOut={handleSignOut}
          onStartFlying={handleStartFromHomeScreen}
          onOpenTour={() => setTourOpen(true)}
          onOpenRewards={() => setRewardsModalOpen(true)}
          onOpenProgressionHub={handleOpenProgressionHub}
          onRedeemDlcCode={handleRedeemDlcCode}
          onOwnerUnlockAll={handleOwnerUnlockAll}
          onDismissDlcFeedback={() => setDlcFeedback(null)}
          onOpenHub={() => {
            setHomeScreenOpen(false);
            setMenuTab('home');
            setMenuOpen(true);
          }}
          onOpenSettings={() => {
            setHomeScreenOpen(false);
            setMenuTab('settings');
            setMenuOpen(true);
          }}
          onToggleClippy={() => setShowClippy((v) => !v)}
          onStartFlightTraining={() => handleStartFlightTraining('rookie')}
          onFlyOverAddress={handleFlyOverAddress}
          onOpenPortal={() => setActivePortal('portal')}
          onOpenFirebaseAuth={() => setFirebaseAuthOpen(true)}
          firebaseUser={firebaseUser}
          themeMode={themeMode}
          onToggleThemeMode={handleToggleThemeMode}
        />
      )}

      {/* FLIGHT SIM RING & OBSTACLE TRAINING HUD OVERLAY */}
      {!homeScreenOpen && !menuOpen && worldView === 'flight' && !passengerAutoFly && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 z-30 pointer-events-auto">
          {flightTraining?.active ? (
            <div className="rounded-2xl bg-[#070d1d]/92 border border-amber-400/55 px-4 py-2.5 shadow-2xl text-white min-w-[340px]">
              <div className="flex items-center justify-between gap-4">
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded bg-amber-400 text-slate-950 font-black text-[10px] uppercase tracking-wider">
                    RING TRAINING ({flightTraining.difficulty.toUpperCase()})
                  </span>
                  <span className="text-xs font-black text-white">
                    Rings {flightTraining.ringsPassed}/{flightTraining.ringsTotal}
                  </span>
                  <span className="text-xs font-mono font-black text-emerald-300">
                    +${flightTraining.moneyEarned.toLocaleString()}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs font-black text-amber-300">
                    {Math.ceil(flightTraining.timeRemainingSec)}s
                  </span>
                  <button
                    onClick={() => viewportRef.current?.stopTrainingCourse()}
                    className="px-2 py-0.5 rounded bg-white/10 hover:bg-rose-500/30 text-[10px] font-bold text-slate-200"
                  >
                    Exit
                  </button>
                </div>
              </div>
              <div className="mt-1 flex items-center justify-between text-[11px] text-slate-300">
                <span>
                  Next Ring: <strong className="text-sky-300 font-mono">{Math.round(flightTraining.nextRingDistM)}m</strong>
                  {' · '}
                  <strong className={flightTraining.nextRingAltDiffFt > 40 ? 'text-amber-300' : flightTraining.nextRingAltDiffFt < -40 ? 'text-cyan-300' : 'text-emerald-300'}>
                    {flightTraining.nextRingAltDiffFt > 40
                      ? `CLIMB +${Math.round(flightTraining.nextRingAltDiffFt)} ft`
                      : flightTraining.nextRingAltDiffFt < -40
                        ? `DESCEND ${Math.round(flightTraining.nextRingAltDiffFt)} ft`
                        : 'ALTITUDE ON TARGET'}
                  </strong>
                </span>
                <span className="text-rose-300 font-mono text-[10px]">
                  Obstacles Hit: {flightTraining.obstaclesHit} · {flightTraining.combo}x Combo
                </span>
              </div>
              {flightTraining.statusBanner && (
                <div className="mt-1.5 rounded-lg bg-amber-500/20 border border-amber-400/40 px-2.5 py-1 text-center text-[11px] font-black text-amber-200">
                  {flightTraining.statusBanner}
                </div>
              )}
            </div>
          ) : (
            <div className="flex items-center gap-1.5 rounded-xl bg-[#070d1d]/82 border border-white/15 px-2.5 py-1.5 shadow-lg">
              <span className="text-[10px] font-bold uppercase tracking-wider text-amber-300 px-1">
                Training:
              </span>
              {(['rookie', 'pro', 'ace'] as const).map((diff) => (
                <button
                  key={diff}
                  onClick={() => viewportRef.current?.startTrainingCourse(diff)}
                  className="px-2.5 py-1 rounded-lg bg-amber-500/15 hover:bg-amber-400 hover:text-slate-950 border border-amber-400/40 text-[10px] font-black uppercase text-amber-200 transition cursor-pointer"
                >
                  {diff} Rings
                </button>
              ))}
              <button
                onClick={() => setHouseQuickOpen((v) => !v)}
                className="ml-1 px-2.5 py-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-400 hover:text-slate-950 border border-emerald-400/50 text-[10px] font-black text-emerald-200 transition cursor-pointer"
              >
                Fly Over House
              </button>
              <button
                onClick={() => setFirebaseAuthOpen(true)}
                className="ml-1 px-2.5 py-1 rounded-lg bg-sky-500/15 hover:bg-sky-400 hover:text-slate-950 border border-sky-400/40 text-[10px] font-black text-sky-200 transition cursor-pointer"
              >
                {firebaseUser ? `Cloud LVL ${progression.level}` : 'Cloud Save'}
              </button>
            </div>
          )}

          {/* In-flight Fly Over Your House quick search */}
          {houseQuickOpen && (
            <form
              onSubmit={(e) => void handleQuickHouseSubmit(e)}
              className="mt-2 rounded-xl bg-[#071124]/96 border border-emerald-400/60 p-2.5 shadow-2xl w-[340px] sm:w-[400px] mx-auto space-y-1.5"
            >
              <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-emerald-300">
                <span>Fly Over Any Address / Your House</span>
                <button
                  type="button"
                  onClick={() => setHouseQuickOpen(false)}
                  className="text-slate-400 hover:text-white cursor-pointer"
                >
                  ✕
                </button>
              </div>
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={houseQuickQuery}
                  onChange={(e) => {
                    setHouseQuickQuery(e.target.value);
                    if (houseQuickError) setHouseQuickError(null);
                  }}
                  placeholder="Enter street address, city, or landmark..."
                  className="flex-1 min-w-0 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white placeholder:text-slate-500 focus:border-emerald-400 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={houseQuickLoading}
                  className="px-3 py-1.5 rounded-lg bg-emerald-400 hover:bg-emerald-300 disabled:opacity-60 text-slate-950 text-xs font-extrabold cursor-pointer"
                >
                  {houseQuickLoading ? 'Finding...' : 'Fly Now'}
                </button>
              </div>
              {houseQuickError && (
                <div className="text-[11px] text-rose-300">{houseQuickError}</div>
              )}
            </form>
          )}

          {/* Active House Flyover Badge */}
          {houseFlyoverTarget && !houseQuickOpen && !flightTraining?.active && (
            <div className="mt-1.5 flex items-center justify-center gap-2 rounded-xl bg-[#071124]/92 border border-emerald-400/45 px-3 py-1 text-[11px] text-emerald-200 shadow-lg max-w-md mx-auto">
              <span className="truncate font-semibold">
                Flying over: <strong className="text-white">{houseFlyoverTarget.label}</strong>
              </span>
              <button
                type="button"
                onClick={() =>
                  handleFlyOverAddress(
                    houseFlyoverTarget.lat,
                    houseFlyoverTarget.lon,
                    houseFlyoverTarget.label
                  )
                }
                className="shrink-0 px-2 py-0.5 rounded bg-emerald-400/20 hover:bg-emerald-400 hover:text-slate-950 text-[10px] font-bold text-emerald-200 cursor-pointer"
              >
                Re-fly
              </button>
              <button
                type="button"
                onClick={() => setHouseFlyoverTarget(null)}
                className="shrink-0 text-slate-400 hover:text-white cursor-pointer"
              >
                ✕
              </button>
            </div>
          )}
        </div>
      )}

      {/* FirebaseAuthModal is rendered globally via sharedGlobalOverlays across all 3 portals */}

      {/* IN-APP ACCOUNT NOTICE BANNER (SUSPEND/DELETE FEEDBACK) */}
      {accountNotice && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-[75] flex items-center gap-3 rounded-xl border border-rose-500/70 bg-slate-950/95 px-4 py-2.5 text-xs text-rose-200 shadow-2xl">
          <span>{accountNotice}</span>
          <button
            onClick={() => setAccountNotice(null)}
            className="rounded bg-rose-500/20 px-2 py-0.5 text-[11px] font-semibold text-rose-100 hover:bg-rose-500/30"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* PILOT FLIGHT DECK HUD (Shown when flying manually as Pilot) */}
      {!homeScreenOpen && !menuOpen && worldView === 'flight' && !passengerAutoFly && (
        <GlassHUD
          aircraftId={aircraftId}
          state={flightState}
          inputs={controlInputs}
          weather={weather}
          overhead={overhead}
          warnings={warnings}
          fps={fps}
          cameraMode={cameraMode}
          autopilot={autopilot}
          flightPlan={flightPlan}
          settings={settings}
          dockCollapsed={dockCollapsed}
          showOverhead={showOverhead}
          showAtc={showAtc}
          showGps={showGps}
          showChat={showChat}
          showClippy={showClippy}
          replayActive={replayActive}
          simRate={simRate}
          smokeEnabled={smokeEnabled}
          onlinePilotsCount={Math.max(1, activePilotsVisible.length)}
          landingReport={landingReport}
          crashBreakupActive={Boolean(crashReport) && !crashModalVisible}
          cabinPaToast={cabinPaToast}
          sonicBoomBanner={sonicBoomBanner}
          dlcState={dlcState}
          progression={progression}
          landingRewardSummary={landingRewardSummary}
          cabinLayout={cabinLayout}
          activeCabinDeck={activeCabinDeck}
          photoModeActive={photoModeActive}
          onDismissLandingReport={() => {
            setLandingReport(null);
            setLandingRewardSummary(null);
          }}
          onAircraftChange={(id) => {
            viewportRef.current?.playSwitchClick();
            handleSelectAircraft(id);
          }}
          onOpenProgressionHub={handleOpenProgressionHub}
          onConcordeTurboChange={(active) => viewportRef.current?.setConcordeTurbo(active)}
          onTerrainProviderChange={(provider: TerrainProvider) => {
            viewportRef.current?.playSwitchClick();
            handleUpdateSettings({ terrainProvider: provider });
          }}
          onChangeCabinDeck={(deck) => {
            viewportRef.current?.playSwitchClick();
            setActiveCabinDeck(deck);
            viewportRef.current?.setCabinDeck(deck);
          }}
          onCycleTimeOfDay={handleCycleTimeOfDay}
          onCycleWeather={handleCycleWeather}
          onJumpFinalApproach={handleJumpFinalApproach}
          onQuickCityJump={handleQuickCityJump}
          onEngageToga={handleEngageToga}
          onCycleSimRate={handleCycleSimRate}
          onToggleSmoke={handleToggleSmoke}
          onLevelWings={handleLevelWings}
          onToggleDock={() => setDockCollapsed((c) => !c)}
          onToggleOverhead={() => setShowOverhead((v) => !v)}
          onToggleAtc={() => setShowAtc((v) => !v)}
          onToggleGps={() => setShowGps((v) => !v)}
          onToggleChat={() => setShowChat((v) => !v)}
          onToggleClippy={() => setShowClippy((v) => !v)}
          onToggleReplay={() => {
            setReplayActive((prev) => {
              const next = !prev;
              if (next) {
                setReplayIndex(Math.max(0, replayBufferRef.current.length - 1));
                setReplayPlaying(true);
              } else {
                setReplayPlaying(false);
              }
              return next;
            });
          }}
          onResetAircraft={handleRestartFlight}
          onOpenMenu={handleOpenMenu}
          onCameraModeChange={(m) => {
            setCameraMode(m);
            viewportRef.current?.setCameraMode(m);
          }}
          onThrottleChange={(v) => {
            viewportRef.current?.unlockAudio();
            viewportRef.current?.setThrottle(v);
          }}
          onFlapsChange={(idx) => viewportRef.current?.setFlapsIndex(idx)}
          onToggleGear={() => viewportRef.current?.toggleGear()}
          onToggleReverse={() => viewportRef.current?.toggleReverseThrust()}
          onToggleParkingBrake={() => viewportRef.current?.toggleParkingBrake()}
          onToggleAudio={() => {
            viewportRef.current?.unlockAudio();
            handleUpdateSettings({ audioEnabled: !settings.audioEnabled });
          }}
          onToggleAvionics={() => handleUpdateSettings({ showAvionics: !settings.showAvionics })}
          onToggleBaroStd={() => {
            viewportRef.current?.playSwitchClick();
            handleUpdateSettings({ baroStd: !settings.baroStd });
          }}
          onToggleVoiceCallouts={() => {
            viewportRef.current?.playSwitchClick();
            handleUpdateSettings({ voiceCalloutsEnabled: !settings.voiceCalloutsEnabled });
          }}
          onToggleLiquidGlass={() => {
            viewportRef.current?.playSwitchClick();
            handleUpdateSettings({ liquidGlassUi: !settings.liquidGlassUi });
          }}
          onToggleUiStyle={() => {
            viewportRef.current?.playSwitchClick();
            handleUpdateSettings({
              uiStyle: settings.uiStyle === 'old' ? 'new' : 'old',
            });
          }}
          onAdjustPitchTrim={(delta) => viewportRef.current?.adjustPitchTrim(delta)}
          onResetPitchTrim={() => viewportRef.current?.resetPitchTrim()}
          onSelectGpsDestination={handleSelectGpsDestination}
          onOpenToolsTab={(tab) => {
            setToolsTab(tab);
            setToolsOpen(true);
          }}
          onTogglePhotoMode={() => setPhotoModeActive((v) => !v)}
          onCaptureScreenshot={handleCaptureScreenshot}
          onOpenHomeScreen={() => setHomeScreenOpen(true)}
          onOpenTour={() => setTourOpen(true)}
          onUpdateAutopilot={handleUpdateAutopilot}
          pilotFlightMode={pilotFlightMode}
          activeSharedFlight={activeSharedFlight}
          nearbyGateInfo={nearbyGateInfo}
          pushbackActive={groundOps.pushbackActive}
          onToggleJetway={handlePilotToggleJetway}
          onParkAtGate={handlePilotParkAtGate}
          onTriggerPushback={handlePilotTogglePushback}
          onToggleSeatbelt={handlePilotToggleSeatbelt}
          onCycleCabinLights={handlePilotCycleCabinLights}
          onCallBoardingPa={handlePilotCallBoardingPa}
          onWalkCabinTerminal={handleVisitTerminal}
        />
      )}

      {/* FULL TOUCHSCREEN COCKPIT MODE (Activated inside Systems/Ground, default OFF) */}
      {!homeScreenOpen &&
        !menuOpen &&
        worldView === 'flight' &&
        !passengerAutoFly &&
        !photoModeActive &&
        (settings.showTouchControls || tourPreviewTouch) && (
        <TouchscreenOverlay
          aircraftId={aircraftId}
          state={flightState}
          inputs={controlInputs}
          smokeEnabled={smokeEnabled}
          onTouchAxes={(p, r, y) => viewportRef.current?.setTouchAxes(p, r, y)}
          onThrottleChange={(v) => {
            viewportRef.current?.unlockAudio();
            viewportRef.current?.setThrottle(v);
          }}
          onEngageToga={handleEngageToga}
          onFlapsChange={(idx) => viewportRef.current?.setFlapsIndex(idx)}
          onToggleGear={() => viewportRef.current?.toggleGear()}
          onToggleReverse={() => viewportRef.current?.toggleReverseThrust()}
          onToggleParkingBrake={() => viewportRef.current?.toggleParkingBrake()}
          onHoldBrakes={(active) => viewportRef.current?.setBrakes(active ? 1 : 0)}
          onConcordeTurboChange={(active) => viewportRef.current?.setConcordeTurbo(active)}
          onCycleCamera={() => viewportRef.current?.cycleCameraMode()}
          onLevelWings={handleLevelWings}
          onToggleSmoke={handleToggleSmoke}
          onAdjustTrim={(delta) => viewportRef.current?.adjustPitchTrim(delta)}
          onResetAircraft={handleRestartFlight}
        />
      )}

      {/* SYSTEMS & GROUND OPERATIONS MODAL */}
      {!homeScreenOpen && !menuOpen && showOverhead && (
        <OverheadPanelModal
          overhead={overhead}
          groundOps={groundOps}
          onGround={flightState.onGround}
          terrainProvider={settings.terrainProvider}
          touchscreenMode={settings.showTouchControls}
          autobrake={autobrake}
          onChangeTerrainProvider={(provider) => {
            viewportRef.current?.playSwitchClick();
            handleUpdateSettings({ terrainProvider: provider });
          }}
          onToggleTouchscreenMode={() => {
            viewportRef.current?.playSwitchClick();
            handleUpdateSettings({ showTouchControls: !settings.showTouchControls });
          }}
          onChangeAutobrake={(mode) => {
            viewportRef.current?.playSwitchClick();
            setAutobrake(mode);
          }}
          onJettisonFuel={() => {
            viewportRef.current?.playSwitchClick();
            viewportRef.current?.jettisonFuel();
          }}
          onRefuelFull={() => {
            viewportRef.current?.playSwitchClick();
            viewportRef.current?.refuelPercent(100);
          }}
          onUpdateOverhead={(patch) => {
            viewportRef.current?.playSwitchClick();
            setOverhead((prev) => ({ ...prev, ...patch }));
          }}
          onUpdateGroundOps={(patch) => {
            viewportRef.current?.playSwitchClick();
            setGroundOps((prev) => ({ ...prev, ...patch }));
          }}
          onClose={() => setShowOverhead(false)}
        />
      )}

      {/* FLIGHT DECK UTILITY TOOLS (Checklists, Weight & CG, METAR, Logbook, Cabin PA) */}
      {!homeScreenOpen && !menuOpen && toolsOpen && (
        <FlightToolsPanel
          open={toolsOpen}
          initialTab={toolsTab}
          aircraftId={aircraftId}
          state={flightState}
          inputs={controlInputs}
          overhead={overhead}
          weather={weather}
          airport={lastSpawn.airport}
          weightBalance={weightBalance}
          logbook={logbook}
          replayFrames={replayBufferRef.current}
          voiceCalloutsEnabled={settings.voiceCalloutsEnabled}
          onUpdateWeightBalance={setWeightBalance}
          onRefuelPercent={(pct) => viewportRef.current?.refuelPercent(pct)}
          onToggleVoiceCallouts={() =>
            handleUpdateSettings({ voiceCalloutsEnabled: !settings.voiceCalloutsEnabled })
          }
          onPlayCabinPa={handlePlayCabinPa}
          onClose={() => setToolsOpen(false)}
        />
      )}

      {!homeScreenOpen && !menuOpen && showAtc && (
        <ATCPanelModal
          messages={atcMessages}
          departure={lastSpawn.airport}
          onSendAction={handleSendAtcAction}
          onClose={() => setShowAtc(false)}
        />
      )}

      {!homeScreenOpen && !menuOpen && (
        <GPSAndChatFloating
          showGps={showGps}
          showChat={showChat}
          state={flightState}
          flightPlan={flightPlan}
          chatMessages={chatMessages}
          onlineCount={Math.max(1, activePilotsVisible.length)}
          serverName={activeServerObj?.name || 'Global #1'}
          onDirectToAirport={handleDirectToAirport}
          onSendChat={handleSendChat}
          onCloseGps={() => setShowGps(false)}
          onCloseChat={() => setShowChat(false)}
        />
      )}

      {!homeScreenOpen && !menuOpen && replayActive && (
        <ReplayControlBar
          frames={replayBufferRef.current}
          activeIndex={replayIndex}
          isPlaying={replayPlaying}
          onScrub={(idx) => {
            setReplayPlaying(false);
            setReplayIndex(idx);
          }}
          onTogglePlay={() => setReplayPlaying((p) => !p)}
          onExitReplay={() => {
            setReplayActive(false);
            setReplayPlaying(false);
          }}
        />
      )}

      {!homeScreenOpen && crashReport && crashModalVisible && (
        <CrashModal
          report={crashReport}
          airport={lastSpawn.airport}
          onRespawnRunway={() =>
            handleStartFlight(
              lastSpawn.airport,
              lastSpawn.runway,
              'runway',
              flightPlan,
              lastSpawn.fuelPercent
            )
          }
          onRespawnAirborne={() =>
            handleStartFlight(
              lastSpawn.airport,
              lastSpawn.runway,
              'air',
              flightPlan,
              lastSpawn.fuelPercent
            )
          }
          onOpenMenu={() => {
            clearCrashState();
            setMenuOpen(true);
          }}
        />
      )}

      <MainMenuOverlay
        open={menuOpen}
        isFirstLaunch={isFirstLaunch}
        activeTab={menuTab}
        onTabChange={setMenuTab}
        onResume={handleResume}
        onRestartFlight={handleRestartFlight}
        onStartFlight={handleStartFlight}
        onSpawnAtCoordinates={handleSpawnAtCoordinates}
        onLaunchMission={handleLaunchMission}
        aircraftId={aircraftId}
        onAircraftChange={handleSelectAircraft}
        dlcState={dlcState}
        onOpenRewards={() => {
          setMenuOpen(false);
          setRewardsModalOpen(true);
        }}
        flightState={flightState}
        activeFlightPlan={flightPlan}
        liveryId={liveryId}
        onLiveryChange={handleSelectLivery}
        weather={weather}
        onWeatherChange={setWeather}
        settings={settings}
        onSettingsChange={handleUpdateSettings}
        pilotProfile={pilotProfile}
        onUpdatePilotProfile={handleUpdatePilotProfile}
        multiplayerRooms={multiplayerRooms}
        activeServerId={activeServerId}
        remotePilots={activePilotsVisible}
        aiTraffic={aiTraffic}
        onJoinServer={handleJoinServer}
        onCreateServer={handleCreateServer}
        onLoadGlb={(file) => viewportRef.current?.loadCustomGlbFile(file) ?? Promise.resolve()}
        onRestoreProceduralModel={() => viewportRef.current?.restoreProceduralAircraft()}
      />

      {/* CLIPWING SIM-ONLY AI HELPER BOT POPOVER */}
      <SimClippyBot
        open={showClippy && !menuOpen}
        context={{
          aircraftName: AIRCRAFT_FLEET[aircraftId]?.name || aircraftId,
          airlineName: (LIVERIES[liveryId] || LIVERIES['southeast-air']).airline,
          phase: flightState.phase,
          altitudeFt: Math.round(flightState.altitudeMeters * 3.28084),
          iasKt: Math.round(flightState.iasKt),
          cameraMode,
          gpsDestination: flightPlan?.destinationIcao || null,
          terrainProvider: settings.terrainProvider,
          touchscreenMode: settings.showTouchControls,
          onHomeScreen: homeScreenOpen,
        }}
        onClose={() => setShowClippy(false)}
      />

      {/* INTERACTIVE SPOTLIGHT GUIDED TOUR */}
      <AppTourModal
        open={tourOpen}
        onClose={handleCloseTour}
        onStepSceneChange={handleTourStepSceneChange}
        onFinishAndFly={() => {
          handleCloseTour();
          handleStartFromHomeScreen();
        }}
      />

      {/* Admin Panel is rendered globally via sharedGlobalOverlays above so it works in Portal, SuperBricks & yMax Flight */}

      {/* ymAx 2.0 PROGRESSION HUB (SHOP, HANGAR, 3D CUSTOMIZER, 50 LEVELS, MISSIONS, ACHIEVEMENTS, PROFILE, LEADERBOARDS) */}
      <ProgressionHubModal
        open={progressionHubOpen}
        initialTab={progressionHubTab}
        progression={progression}
        activeAircraftId={aircraftId}
        activeLivery={activeLiveryObj}
        onSelectLivery={(id) => handleSelectLivery(id as LiveryId)}
        onSelectAircraftForFlight={(id) => {
          handleSelectAircraft(id);
          setPlayerRole('pilot');
        }}
        onBuyAircraft={handleBuyAircraft}
        onSaveCustomization={handleSaveCustomization}
        onClaimDailyStreak={handleClaimDailyStreak}
        onClaimMission={handleClaimMission}
        onClaimAchievement={handleClaimAchievement}
        onClaimChallenge={handleClaimChallenge}
        onAcceptContract={handleAcceptContract}
        onUpdateUsername={handleUpdateProgressionUsername}
        onClose={() => setProgressionHubOpen(false)}
      />

      {/* FULL-SCREEN STARTUP MESSAGE: yMAX REWARDS + RULES & HOW TO PLAY + APP TOUR */}
      <TeamRewardsModal
        open={rewardsModalOpen}
        dlcState={dlcState}
        onClose={() => setRewardsModalOpen(false)}
        onStartTour={() => {
          setRewardsModalOpen(false);
          setTourOpen(true);
        }}
      />

      {/* 10-SECOND SIMULATOR LAUNCH LOADING OVERLAY WITH PROGRESS BAR */}
      <SimLaunchLoadingOverlay
        config={launchLoading}
        onComplete={handleDismissLaunchLoading}
      />

      {/* 5-SECOND CREATOR SPLASH BANNER */}
      {introSplashStage !== 'hidden' && (
        <div
          className={`pointer-events-none fixed inset-0 z-[90] flex items-center justify-center p-4 transition-opacity duration-300 ${
            introSplashStage === 'fading' ? 'opacity-0' : 'opacity-100'
          }`}
        >
          <div className="max-w-xl rounded-2xl border border-sky-500/60 bg-slate-950/95 px-7 py-5 text-center shadow-2xl">
            <div className="font-mono-num text-[11px] font-semibold uppercase tracking-[0.22em] text-sky-400">
              yMaxfsim
            </div>
            <p className="mt-2 font-display text-base sm:text-lg font-semibold leading-snug text-white">
              yMaxfsim is a flight simulator created with hard work by the creators of Lasarena and Vynq.
            </p>
          </div>
        </div>
      )}
    </main>
  );
}
