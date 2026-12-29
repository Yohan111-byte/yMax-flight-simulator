export type CoreAircraftId =
  | 'c172'
  | 'atr72'
  | 'es30'
  | 'kingair350'
  | 'learjet45'
  | 'a320'
  | 'b737_700'
  | 'b738'
  | 'b737_max8'
  | 'b787_9'
  | 'a380'
  | 'concorde'
  | 'cyberfly';

export type ExtraAircraftId =
  // General Aviation & Props (10)
  | 'c152'
  | 'c182'
  | 'c208_caravan'
  | 'pa28_cherokee'
  | 'sr22t'
  | 'bonanza_g36'
  | 'da40_ng'
  | 'da62_twin'
  | 'pc12_ngx'
  | 'dhc2_beaver'
  // Regional Turboprops (8)
  | 'dash8_q400'
  | 'saab_340b'
  | 'beech_1900d'
  | 'emb_120'
  | 'fokker_50'
  | 'atr42_600'
  | 'dornier_328'
  | 'piaggio_avanti'
  // Business Jets (8)
  | 'citation_longitude'
  | 'citation_cj4'
  | 'gulfstream_g650er'
  | 'gulfstream_g700'
  | 'global_7500'
  | 'challenger_350'
  | 'falcon_8x'
  | 'phenom_300e'
  // Narrowbody & Regional Airliners (10)
  | 'a220_300'
  | 'a319neo'
  | 'a321neo'
  | 'a321xlr'
  | 'b737_900er'
  | 'b737_max10'
  | 'b757_200'
  | 'b717_200'
  | 'e195_e2'
  | 'comac_c919'
  // Widebody & Heavy Airliners (8)
  | 'b747_8i'
  | 'b747_400'
  | 'b767_300er'
  | 'b777_300er'
  | 'b777x'
  | 'a330_900neo'
  | 'a350_900'
  | 'a350_1000'
  // Supersonic, Fighter & Heavy Cargo (6)
  | 'boom_overture'
  | 'tu_144'
  | 'sr71_blackbird'
  | 'f22_raptor'
  | 'fa18_hornet'
  | 'an225_mriya';

export type AircraftId = CoreAircraftId | ExtraAircraftId;

export type CameraMode =
  | 'chase'
  | 'cockpit'
  | 'pilot-eye'
  | 'cabin'
  | 'wing'
  | 'flyby'
  | 'nose'
  | 'gear'
  | 'rear'
  | 'tower'
  | 'free';

export type AutobrakeMode = 'off' | 'rto' | '1' | '2' | '3' | 'max';

export interface WeightBalanceConfig {
  passengers: number;
  cargoKg: number;
}

export interface FlightLogEntry {
  id: string;
  dateIso: string;
  aircraftId: AircraftId;
  departureIcao: string;
  arrivalIcao: string;
  distanceNm: number;
  durationSec: number;
  landingScore: number;
  landingRating: LandingReport['rating'];
  touchdownFpm: number;
}

export type SpawnType = 'runway' | 'gate' | 'parking' | 'air' | 'landmark';

export type WeatherPreset =
  | 'clear'
  | 'scattered'
  | 'overcast'
  | 'rain'
  | 'thunderstorm'
  | 'snow'
  | 'fog';

export type TerrainProvider = 'esri' | 'google-earth' | 'osm' | 'topo' | 'procedural';

export type LiveryId =
  | 'southeast-air'
  | 'sperit'
  | 'flydxb'
  | 'alaskaa'
  | 'indiaair'
  | 'emiratz'
  | 'deltaah'
  | 'aurorahawaiyaan'
  | '67air'
  | 'wfs-house'
  | 'unitted'
  | 'amerikanair'
  | 'britisshair'
  | 'lufthanxa'
  | 'airfrancc'
  | 'qatarrair'
  | 'singaporrair'
  | 'jettbloo'
  | 'ryannair'
  | 'klmm'
  | 'turkisshair'
  | 'qantass';

export type FlapDetent = 0 | 1 | 5 | 15 | 30 | 40;

export interface RunwayData {
  ident: string;
  headingDeg: number; // True heading
  lengthFt: number;
  widthFt: number;
  surface: 'Asphalt' | 'Concrete';
  thresholdLat: number;
  thresholdLon: number;
  thresholdElevationFt?: number;
}

export interface AirportFrequencies {
  clearance: string;
  ground: string;
  tower: string;
  departure: string;
  approach: string;
  center: string;
}

export interface AirportData {
  icao: string;
  iata: string;
  faaId?: string;
  name: string;
  city: string;
  state?: string;
  country: string;
  region:
    | 'North America'
    | 'Europe'
    | 'Asia-Pacific'
    | 'Middle East'
    | 'South America'
    | 'Caribbean'
    | 'Africa'
    | 'Oceania';
  category?: 'International' | 'Domestic' | 'Regional' | 'Municipal / GA' | 'Military';
  lat: number;
  lon: number;
  elevationFt: number;
  magneticVariationDeg?: number;
  frequencies?: AirportFrequencies;
  runways: RunwayData[];
  gates: string[];
  parkingStands: string[];
}

export interface WorldLandmark {
  id: string;
  name: string;
  category: 'Landmark' | 'Mountain' | 'Canyon / Valley' | 'City' | 'Bridge' | 'Island';
  country: string;
  lat: number;
  lon: number;
  elevationFt: number;
  recommendedSpawnAltFt: number;
  headingDeg: number;
  description: string;
}

export type AircraftCategory =
  | 'General Aviation'
  | 'Regional Turboprop'
  | 'Electric Regional'
  | 'Twin Turboprop'
  | 'Business Jet'
  | 'Regional Jet'
  | 'Narrowbody Airliner'
  | 'Widebody Airliner'
  | 'Superjumbo'
  | 'Heavy Freighter'
  | 'Supersonic'
  | 'Tactical Jet'
  | 'Hybrid Aero-EV';

export interface AircraftSpec {
  id: AircraftId;
  name: string;
  shortName: string;
  manufacturer: string;
  model: string;
  category: AircraftCategory;
  price: number;
  requiredLevel: number;
  cockpitStyle: 'boeing' | 'airbus';
  engineCount: 1 | 2 | 4;
  propulsion?: 'piston' | 'jet' | 'turboprop' | 'electric';
  requiresUnlock?: boolean;
  isLimitedEdition?: boolean;
  flightLaw: string;
  engines: string;
  cruiseMach: number;
  cruiseSpeedKt: number;
  vmoKt: number;
  rangeNm: number;
  passengers: number;
  maxPassengers: number;
  serviceCeilingFt: number;
  wingspanM: number;
  lengthM: number;
  emptyMassKg: number;
  maxFuelKg: number;
  maxThrustN: number;
  description: string;
}

export interface LiveryConfig {
  id: LiveryId;
  name: string;
  airline: string;
  registration: string;
  fuselageTop: string;
  fuselageBottom: string;
  accentStripe: string;
  tailPrimary: string;
  tailSecondary?: string;
  tailAccent: string;
  engineCowling: string;
  wingletColor: string;
  titleColor?: string;
  titleOutline?: string;
  tailTextColor?: string;
  fullColorBody?: boolean;
  tagline?: string;
}

export interface WeatherState {
  preset: WeatherPreset;
  timeOfDayHours: number; // 0 - 24
  windDirectionDeg: number; // 0 - 360 (direction wind blows FROM)
  windSpeedKt: number;
  turbulence: number; // 0 - 1
  airGusts?: number; // 0 - 1 configurable air instability & takeoff gusts
  visibilityKm: number;
  cloudCoverage: number; // 0 - 1
  precipitation: 'none' | 'rain' | 'snow';
  lightning: boolean;
  qnhHpa: number; // e.g., 1013
  temperatureC: number; // sea level OAT
}

export interface AutopilotState {
  engaged: boolean;
  flightDirector: boolean;
  headingHold: boolean;
  targetHeadingDeg: number;
  altitudeHold: boolean;
  targetAltitudeFt: number;
  speedHold: boolean;
  targetSpeedKt: number;
  vsHold: boolean;
  targetVsFpm: number;
  lnav: boolean;
}

export interface FlightWaypoint {
  id: string;
  label: string;
  lat: number;
  lon: number;
  altitudeFt: number;
}

export interface FlightPlan {
  departureIcao: string;
  departureRunway: string;
  destinationIcao: string;
  destinationRunway: string;
  cruiseAltitudeFt: number;
  distanceNm: number;
  estimatedMinutes: number;
  activeWaypointIndex: number;
  waypoints: FlightWaypoint[];
}

export interface OverheadSystemsState {
  batteryMaster: boolean;
  gen1: boolean;
  gen2: boolean;
  apuMaster: boolean;
  apuBleed: boolean;
  fuelPumpLeft: boolean;
  fuelPumpRight: boolean;
  fuelPumpCenter: boolean;
  hydElecA: boolean;
  hydElecB: boolean;
  wingAntiIce: boolean;
  engAntiIce: boolean;
  seatbeltSigns: boolean;
  beaconLight: boolean;
  navLight: boolean;
  taxiLight: boolean;
  engine1Running: boolean;
  engine2Running: boolean;
  // Emergency / Failure simulation toggles
  simEngine1Fire: boolean;
  simHydraulicLeak: boolean;
  simGearJam: boolean;
}

export interface GroundOpsState {
  pushbackActive: boolean;
  pushbackTurnDir: -1 | 0 | 1;
  fuelTruckConnected: boolean;
  baggageLoaderConnected: boolean;
  cateringTruckConnected: boolean;
  groundPowerConnected: boolean;
  jetwayConnected: boolean;
}

export interface NearbyGateInfo {
  airportIcao: string;
  gateName: string;
  distanceM: number;
  canAttach: boolean;
  attached: boolean;
  gateLat: number;
  gateLon: number;
  gateHeadingDeg: number;
}

export interface ControlInputs {
  pitch: number; // -1 (nose down) to +1 (nose up)
  roll: number; // -1 (bank left) to +1 (bank right)
  yaw: number; // -1 (left rudder) to +1 (right rudder)
  throttle: number; // 0 to 1
  reverseThrust: boolean;
  flapsIndex: number; // 0..5 -> [0, 1, 5, 15, 30, 40]
  spoilers: boolean;
  gearDown: boolean;
  brakes: number; // 0 to 1
  parkingBrake: boolean;
  landingLights: boolean;
  strobeLights: boolean;
  concordeTurbo?: boolean; // Exclusive Concorde SHIFT Turbo Mode (target 1,000,000 KT)
  kingAirTurbo?: boolean; // Secret Ctrl+Alt+\ + SHIFT +100 KT Turbo exclusively on King Air 350
}

export type LandingGrade =
  | 'Poor'
  | 'Needs Improvement'
  | 'Good'
  | 'Very Good'
  | 'Excellent'
  | 'Perfect';

export interface LandingReport {
  timestamp: number;
  touchdownFpm: number;
  touchdownSpeedKt: number;
  gForce: number;
  alignmentDeg: number;
  onRunway: boolean;
  airportIcao: string | null;
  landingSiteType?: 'runway' | 'airport' | 'local_airport' | 'emergency_road';
  landingSiteLabel?: string;
  rating: 'Butter' | 'Smooth' | 'Firm' | 'Hard' | 'Rough';
  grade?: LandingGrade;
  score: number; // 0 - 100
  aircraftId?: AircraftId;
  flightDurationSec?: number;
  moneyEarned?: number;
  xpEarned?: number;
  moneyBreakdown?: Array<{ label: string; amount: number }>;
  xpBreakdown?: Array<{ label: string; amount: number }>;
  leveledUpTo?: number | null;
}

export interface CrashReport {
  crashed: boolean;
  timestamp: number;
  cause: string;
  details: string;
  airspeedKt: number;
  groundSpeedKt: number;
  verticalSpeedFpm: number;
  altitudeFt: number;
  aglFt: number;
  pitchDeg: number;
  rollDeg: number;
  gForce: number;
  lat: number;
  lon: number;
  nearestAirportIcao: string | null;
}

export type WarningCode =
  | 'PULL UP'
  | 'TERRAIN'
  | 'TOO LOW TERRAIN'
  | 'SINK RATE'
  | 'DONT SINK'
  | 'STALL'
  | 'OVERSPEED'
  | 'TAKEOFF CONFIG'
  | 'TOO LOW GEAR'
  | 'LOW FUEL'
  | 'ENGINE FAILURE'
  | 'ENGINE FIRE'
  | 'HYDRAULIC LOW'
  | 'WINDSHEAR'
  | 'AP DISCONNECT';

export interface ActiveWarning {
  code: WarningCode;
  label: string;
  severity: 'critical' | 'caution';
  auralCallout: string;
}

export type ATCControllerRole =
  | 'CLEARANCE'
  | 'GROUND'
  | 'TOWER'
  | 'DEPARTURE'
  | 'CENTER'
  | 'APPROACH';

export interface ATCMessage {
  id: string;
  timestamp: string;
  sender: 'ATC' | 'PILOT';
  station: string;
  frequency: string;
  text: string;
}

export interface KeyBindings {
  pitchUp: string; // Default: KeyW
  pitchDown: string; // Default: KeyS
  rollLeft: string; // Default: KeyA
  rollRight: string; // Default: KeyD
  throttleDown: string; // Default: KeyQ
  throttleUp: string; // Default: KeyE
  rudderLeft: string; // Default: ArrowLeft
  rudderRight: string; // Default: ArrowRight
  toggleGear: string; // Default: KeyG
  flapsExtend: string; // Default: KeyF (Shift+F retracts)
  wheelBrakes: string; // Default: KeyB
  parkingBrake: string; // Default: Space
  cycleCamera: string; // Default: KeyV
  cockpitCamera: string; // Default: KeyC
  pauseSim: string; // Default: KeyP
  resetAircraft: string; // Default: KeyR
}

export interface FlightState {
  // Real-world geographic position
  lat: number;
  lon: number;
  altitudeMeters: number; // MSL
  groundElevationMeters: number; // Ground or runway elevation under aircraft
  aglMeters: number; // Above ground level

  // Local ENU velocity (m/s): x = East, y = Up, z = South (Three.js: +X East, +Y Up, -Z North)
  vx: number;
  vy: number;
  vz: number;

  // Attitude (radians)
  pitchRad: number; // positive = nose up
  rollRad: number; // positive = right wing down
  headingRad: number; // 0 = North, PI/2 = East

  // Angular rates (rad/s)
  pitchRate: number;
  rollRate: number;
  yawRate: number;

  // Derived flight instruments
  iasKt: number;
  tasKt: number;
  groundSpeedKt: number;
  mach: number;
  verticalSpeedFpm: number;
  aoaDeg: number;
  sideslipDeg: number;
  gLoad: number;
  magneticHeadingDeg: number;
  trueHeadingDeg: number;

  // Takeoff & Runway Reference Data
  v1Kt: number;
  vRotateKt: number;
  v2Kt: number;
  runwayRemainingMeters: number | null;
  activeRunwayIdent: string | null;

  // Flight Director command bars (degrees)
  fdPitchDeg: number;
  fdRollDeg: number;

  // Engine & Systems
  n1Left: number; // 0 - 105%
  n1Right: number;
  egtC: number;
  fuelKg: number;
  maxFuelKg: number;
  totalMassKg: number;
  cgPercentMac: number;
  hydPressurePsiA: number;
  hydPressurePsiB: number;
  busVoltageDc: number;
  cabinAltitudeFt: number;
  cabinDiffPsi: number;

  // Mechanical Actuators
  gearDeploy: number; // 0 (up) to 1 (down)
  gearCompression: number; // 0 to 1 oleo compression
  noseGearCompression: number;
  leftGearCompression: number;
  rightGearCompression: number;
  wheelSpinRad: number;
  flapsDeg: number; // smooth actual degrees 0..40
  targetFlapsDeg: FlapDetent;
  spoilersDeploy: number; // 0 to 1
  reverserDeploy: number; // 0 to 1

  // Flight status & surface classification
  onGround: boolean;
  onRunway: boolean;
  onTaxiwayOrApron: boolean;
  overWater: boolean;
  stalling: boolean;
  overspeed: boolean;
  takeoffConfigWarning: boolean;
  landingLocked: boolean;
  concordeTurboActive?: boolean;
  kingAirTurboActive?: boolean;
  kingAirTurboUnlocked?: boolean;
  takeoffClimbActive?: boolean;
  takeoffClimbSec?: number;
  takeoffShakeIntensity?: number;
  flightTimeSec: number;
  phase:
    | 'PARKED'
    | 'TAXI'
    | 'TAKEOFF'
    | 'CLIMB'
    | 'CRUISE'
    | 'DESCENT'
    | 'APPROACH'
    | 'LANDED';

  // Control surface deflections for 3D visual animation (-1..1)
  elevatorDeflect: number;
  aileronDeflect: number;
  rudderDeflect: number;
  pitchTrimDeg: number;

  // Current airport context
  nearestAirportIcao: string | null;
  nearestAirportDistNm: number;
}

export type TopBarActionId =
  | 'avionics'
  | 'systems'
  | 'atc'
  | 'satmap'
  | 'time'
  | 'weather'
  | 'approach'
  | 'cities'
  | 'smoke'
  | 'level'
  | 'simrate'
  | 'chat'
  | 'replay';

export interface HudLayoutConfig {
  avionicsPosition: 'left' | 'center' | 'right';
  hudScale: 'compact' | 'standard' | 'large';
  topBarOrder: TopBarActionId[];
  hiddenTopBarActions: TopBarActionId[];
  showTelemetryIas: boolean;
  showTelemetryGs: boolean;
  showTelemetryAlt: boolean;
  showTelemetryHdg: boolean;
  showTelemetryVs: boolean;
  showTelemetryThr: boolean;
  showTelemetryFuel: boolean;
  showTelemetryFps: boolean;
}

export interface SimSettings {
  terrainProvider: TerrainProvider;
  uiStyle: 'new' | 'old';
  liquidGlassUi: boolean;
  graphicsQuality: 'low' | 'medium' | 'high' | 'ultra';
  unitSystem: 'aviation' | 'metric';
  audioEnabled: boolean;
  audioVolume: number; // 0 - 1
  warningsEnabled: boolean;
  crashDetectionEnabled: boolean;
  buildingCollisionsEnabled: boolean;
  aircraftCollisionsEnabled: boolean;
  showTouchControls: boolean;
  showAvionics: boolean;
  showGpsPanel: boolean;
  showAtcPanel: boolean;
  showOverheadPanel: boolean;
  showChatPanel: boolean;
  aiTrafficEnabled: boolean;
  showMultiplayerLabels: boolean;
  voiceCalloutsEnabled: boolean;
  baroStd: boolean;
  controlSensitivity: number; // 0.5 - 1.6
  rudderSensitivity: number; // 0.5 - 1.6
  cloudDensity: number; // 0 - 1.5
  buildingDensity: 'low' | 'normal' | 'high';
  cameraDistance: number;
  cameraHeight: number;
  cameraFovOffset: number; // -10 to +16
  hudLayout: HudLayoutConfig;
  keyBindings: KeyBindings;
}

export interface AIAircraftState {
  id: string;
  callsign: string;
  flightNumber: string;
  aircraftType: string;
  departureIcao: string;
  destinationIcao: string;
  lat: number;
  lon: number;
  altitudeMeters: number;
  headingRad: number;
  speedMs: number;
  orbitRadiusM: number;
  orbitAngle: number;
  centerLat: number;
  centerLon: number;
  liveryColor: string;
}

export interface RemotePilotState {
  id: string;
  username: string;
  callsign: string;
  serverId: string;
  aircraftId: AircraftId;
  liveryId: string;
  lat: number;
  lon: number;
  altitudeMeters: number;
  pitchRad: number;
  rollRad: number;
  headingRad: number;
  groundSpeedKt: number;
  phase: string;
}

export interface MultiplayerRoom {
  id: string;
  name: string;
  region: 'Worldwide' | 'North America' | 'South America' | 'Europe' | 'Asia' | 'Oceania';
  maxPlayers: number;
  onlinePlayers?: number;
  weatherPreset: string;
  timeOfDay: string;
  description: string;
  isPrivate: boolean;
}

export interface ChatMessageItem {
  id: string;
  timestamp: string;
  channel: 'GLOBAL' | 'SERVER' | 'NEARBY' | 'ATC' | 'SYSTEM';
  serverId: string;
  username: string;
  callsign: string;
  text: string;
}

export interface FlightReplayFrame {
  timeSec: number;
  lat: number;
  lon: number;
  altitudeMeters: number;
  pitchRad: number;
  rollRad: number;
  headingRad: number;
  iasKt: number;
  gearDeploy: number;
  flapsDeg: number;
}

export interface MissionDefinition {
  id: string;
  title: string;
  category:
    | 'Landing Challenge'
    | 'Crosswind'
    | 'Mountain Approach'
    | 'Emergency'
    | 'Low Visibility'
    | 'Night Ops';
  difficulty: 'Cadet' | 'Captain' | 'Check Airman';
  aircraftId: AircraftId;
  airportIcao: string;
  runwayIdent: string;
  spawnType: SpawnType;
  weatherPreset: WeatherPreset;
  timeOfDayHours: number;
  windSpeedKt: number;
  windDirectionDeg: number;
  rewardXp: number;
  description: string;
  objective: string;
}

export interface PilotProfileData {
  username: string;
  callsign: string;
  airlineName: string;
  airlineCode: string;
  flightHours: number;
  totalDistanceNm: number;
  xp: number;
  level: number;
  rankTitle: string;
  successfulLandings: number;
  bestLandingScore: number;
  airportsVisited: string[];
  completedMissions: string[];
  friends: Array<{
    id: string;
    username: string;
    callsign: string;
    status: 'Flying' | 'At Gate' | 'Offline';
    location: string;
  }>;
  airlineRoutes: Array<{
    id: string;
    fromIcao: string;
    toIcao: string;
    aircraftId: AircraftId;
    dailyFlights: number;
  }>;
}

// --- Aviation Life Simulator Types (Roles, Airport, Cabin & Synchronized Flights) ---

export type PlayerRole = 'pilot' | 'passenger' | 'staff';

export type PilotFlightMode = 'free' | 'passenger';

export type StaffJob = 'checkin' | 'gate' | 'baggage' | 'ground';

export type LiveFlightPhase =
  | 'SCHEDULED'
  | 'CHECK_IN'
  | 'BOARDING'
  | 'DOORS_CLOSED'
  | 'PUSHBACK'
  | 'TAXI'
  | 'AIRBORNE'
  | 'APPROACH'
  | 'LANDED'
  | 'DEPLANING';

export type AirportZoneId =
  | 'checkin'
  | 'security'
  | 'concourse'
  | 'shops'
  | 'lounge'
  | 'restrooms'
  | 'baggage'
  | 'gate'
  | 'jetway'
  | 'cabin'
  | 'cockpit'
  | 'apron';

export interface SharedFlightRecord {
  id: string;
  flightNumber: string;
  airlineId: LiveryId;
  aircraftId: AircraftId;
  departureIcao: string;
  destinationIcao: string;
  gate: string;
  scheduledTime: string;
  phase: LiveFlightPhase;
  isHumanPilot: boolean;
  pilotId: string | null;
  pilotCallsign: string;
  jetwayConnected: boolean;
  cabinDoorOpen: boolean;
  seatbeltSign: boolean;
  cabinLightsMode: 'bright' | 'warm' | 'night';
  baggageLoaded: boolean;
  fueled: boolean;
  checkedInCount: number;
  boardedCount: number;
  maxSeats: number;
  occupiedSeats: Record<string, string>;
  flightProgress: number;
  altitudeFt: number;
  iasKt: number;
  pitchDeg: number;
  rollDeg: number;
  headingDeg: number;
  lat: number;
  lon: number;
  updatedAt: number;
}

export interface PassengerJourneyState {
  bookedFlightId: string | null;
  ticketNumber: string | null;
  seatId: string | null;
  checkedIn: boolean;
  securityCleared: boolean;
  boarded: boolean;
  seated: boolean;
  deplaned: boolean;
  baggageClaimed: boolean;
  hasRefreshment: boolean;
}

export interface StaffDutyState {
  job: StaffJob;
  passengersCheckedIn: number;
  passengersBoarded: number;
  bagsLoaded: number;
  planesServiced: number;
  shiftScore: number;
  lastActionNote: string;
}

export interface RemoteAvatarState {
  id: string;
  username: string;
  callsign: string;
  role: PlayerRole;
  staffJob?: StaffJob;
  airportIcao: string;
  zone: AirportZoneId;
  x: number;
  y: number;
  z: number;
  yaw: number;
  flightId: string | null;
  seatId: string | null;
}

// ============================================================
// ymAx Flight Simulator 2.0 — Economy, Progression & Hangar
// ============================================================

export type PilotRankTitle =
  | 'Student Pilot'
  | 'Private Pilot'
  | 'Commercial Pilot'
  | 'First Officer'
  | 'Captain'
  | 'Senior Captain'
  | 'Aviation Expert'
  | 'Aviation Legend';

export interface AircraftCustomization {
  aircraftId: AircraftId;
  liveryId?: LiveryId;
  useCustomPaint: boolean;
  fuselageTop: string;
  fuselageBottom: string;
  accentStripe: string;
  tailColor: string;
  engineColor: string;
  wingletColor: string;
  registration: string;
  cabinTrimColor: string;
  cabinLighting: 'sky' | 'warm' | 'night';
}

export interface FlightContract {
  id: string;
  title: string;
  type: 'PASSENGER TRANSPORT' | 'EXECUTIVE CHARTER' | 'CARGO EXPRESS' | 'LONG-HAUL SERVICE';
  departureIcao: string;
  departureName: string;
  destinationIcao: string;
  destinationName: string;
  distanceNm: number;
  minAircraftCategory?: AircraftCategory;
  rewardMoney: number;
  rewardXp: number;
  accepted: boolean;
  completed: boolean;
}

export interface ProgressionMissionDef {
  id: string;
  tier: 'Beginner' | 'Intermediate' | 'Advanced';
  title: string;
  description: string;
  rewardMoney: number;
  rewardXp: number;
  targetCount: number;
}

export interface DailyChallengeDef {
  id: string;
  period: 'daily' | 'weekly';
  title: string;
  description: string;
  rewardMoney: number;
  rewardXp: number;
  targetCount: number;
}

export interface AchievementDef {
  id: string;
  title: string;
  description: string;
  rewardMoney: number;
  rewardXp: number;
  category: 'Flight' | 'Landings' | 'Fleet' | 'Milestone';
}

export interface FlightHistoryItem {
  id: string;
  timestamp: number;
  aircraftId: AircraftId;
  departureIcao: string;
  arrivalIcao: string;
  durationSec: number;
  distanceNm: number;
  landingScore: number;
  landingGrade: LandingGrade;
  touchdownFpm: number;
  moneyEarned: number;
  xpEarned: number;
}

export interface PilotProgressionState {
  playerId: string;
  username: string;
  money: number;
  xp: number;
  level: number;
  rank: PilotRankTitle;
  ownedAircraft: AircraftId[];
  activeAircraftId: AircraftId;
  customizations: Partial<Record<AircraftId, AircraftCustomization>>;
  totalFlightTimeSec: number;
  totalDistanceNm: number;
  totalLandings: number;
  goodLandings: number;
  excellentLandings: number;
  perfectLandings: number;
  bestLandingScore: number;
  totalEarnings: number;
  maxSpeedKt: number;
  flownAircraft: AircraftId[];
  completedMissionIds: string[];
  claimedMissionIds: string[];
  unlockedAchievementIds: string[];
  claimedAchievementIds: string[];
  dailyChallengeProgress: Record<string, number>;
  claimedChallengeIds: string[];
  lastDailyResetDate: string; // YYYY-MM-DD
  lastFirstFlightDate: string | null; // YYYY-MM-DD
  dailyStreakDay: number; // 0..7
  lastDailyLoginClaimDate: string | null; // YYYY-MM-DD
  activeContractId: string | null;
  completedContractIds: string[];
  flightHistory: FlightHistoryItem[];
  updatedAt: number;
}

export interface LeaderboardEntry {
  playerId: string;
  username: string;
  level: number;
  rank: PilotRankTitle;
  xp: number;
  money: number;
  totalFlightTimeSec: number;
  totalLandings: number;
  bestLandingScore: number;
  ownedAircraftCount: number;
  fleetValue: number;
  updatedAt: number;
}


