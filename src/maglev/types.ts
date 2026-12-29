import type { AllTrainsUpgrades, TimeOfDayPreset, WeatherPreset } from './upgrades';

export type TrainId =
  | 'starter'
  | 'nyc_1'
  | 'nyc_2'
  | 'nyc_3'
  | 'nyc_4'
  | 'nyc_5'
  | 'nyc_6'
  | 'nyc_7'
  | 'nyc_a'
  | 'nyc_c'
  | 'nyc_e'
  | 'nyc_b'
  | 'nyc_d'
  | 'nyc_f'
  | 'nyc_n'
  | 'nyc_q'
  | 'express'
  | 'velocity'
  | 'apex'
  | 'hyperion'
  | 'titan'
  | 'link_line_1'
  | 'link_line_2'
  | 'link_line_3'
  | 'link_line_4'
  | 'trimet_blue'
  | 'trimet_red'
  | 'trimet_green'
  | 'trimet_yellow'
  | 'trimet_orange'
  | 'trimet_type6'
  | 'trimet_type5'
  | 'trimet_wes'
  | 'trimet_streetcar'
  | 'trimet_fx_express'
  // 30 Brand-New Global High-Speed, Metro & Maglev Trains
  | 'shinkansen_n700s'
  | 'shinkansen_e5'
  | 'shinkansen_e6'
  | 'shinkansen_e7'
  | 'shinkansen_doctor_yellow'
  | 'jr_l0_maglev'
  | 'tgv_duplex'
  | 'tgv_m_avelia'
  | 'ice_3neo'
  | 'ice_4'
  | 'eurostar_e320'
  | 'frecciarossa_1000'
  | 'shanghai_transrapid'
  | 'fuxing_cr400af'
  | 'fuxing_cr400bf'
  | 'ktx_sancheon'
  | 'thsr_700t'
  | 'amtrak_acela'
  | 'amtrak_avelia_liberty'
  | 'brightline_florida'
  | 'bart_fotf'
  | 'chicago_l_7000'
  | 'caltrain_kiss'
  | 'toronto_up_express'
  | 'elizabeth_line_345'
  | 'london_tube_2024'
  | 'paris_metro_mp14'
  | 'tokyo_yamanote_e235'
  | 'dubai_metro_red'
  | 'hypertube_quantum_x900';

export type RegionId =
  | 'metropolis'
  | 'coastline'
  | 'mountain'
  | 'financial'
  | 'countryside'
  | 'seattle_link';

export type JourneyId =
  | 'seattle_link_line_2_full'
  | 'seattle_link_line_2_eastside'
  | 'seattle_link_line_1_ballard'
  | 'seattle_link_line_3_everett'
  | 'seattle_link_line_4_issaquah'
  | 'metropolis_express'
  | 'coastline_run'
  | 'mountain_express'
  | 'financial_district'
  | 'countryside_express'
  | 'seattle_link_line_2_infinite'
  | 'roller_coaster_ride';

export type CameraMode =
  | 'cockpit'
  | 'front'
  | 'chase'
  | 'side'
  | 'free'
  | 'roof'
  | 'bogie'
  | 'aerial';

export type PlayMode = 'driver' | 'passenger';

export type TrackBranch = 'left' | 'right';

export type GraphicsQuality = 'low' | 'medium' | 'high';

export type ReverserMode = 'F' | 'N' | 'R';

export type HeadlightMode = 'off' | 'low' | 'high';

export type WiperMode = 'off' | 'int' | 'fast';

export type TiltMode = 'off' | 'comfort' | 'sport';

export interface TrainSpec {
  id: TrainId;
  code: string;
  name: string;
  subtitle: string;
  maxSpeedKmh: number;
  accelRating: number;
  brakeRating: number;
  comfortRating: number;
  maxAccelMps2: number;
  serviceBrakeMps2: number;
  emergencyBrakeMps2: number;
  dragCoeff: number;
  carCount: number;
  noseLength: number;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  cockpitTrimColor: string;
  interiorPalette: {
    floor: string;
    wall: string;
    seat: string;
    seatAccent: string;
    ceilingLight: string;
  };
  cockpitStyle: 'basic' | 'modern' | 'advanced' | 'premium' | 'luxury' | 'futuristic';
  isSpecialEdition?: boolean;
  usesCatenary?: boolean;
  price: number; // cost in points ($) to purchase train (0 = free starter)
  unlockLevel: number;
  unlockXp: number;
  unlockJourneys: number;
  unlockSummary: string;
  description: string;
}

export interface GeoWaypoint {
  lat: number;
  lng: number;
  elevM?: number; // elevation above ground/viaduct in meters (default ~10m elevated guideway, negative = tunnel)
  stationName?: string;
  stationCode?: string;
  isTunnel?: boolean;
  isBridge?: boolean;
  isViaduct?: boolean;
  speedLimitKmh?: number;
}

export interface StationDef {
  id: string;
  name: string;
  distanceM: number;
  platformLengthM: number;
  isTerminal?: boolean;
  isStart?: boolean;
  branch?: TrackBranch;
  lat?: number;
  lng?: number;
  lineBadge?: string;
}

export interface TrackSplitDef {
  id: string;
  splitStartM: number;
  fullDivergeM: number;
  mergeStartM: number;
  mergeEndM: number;
  lateralOffsetM: number;
  leftLabel: string;
  leftStationName: string;
  rightLabel: string;
  rightStationName: string;
}

export interface SpeedLimitZone {
  startM: number;
  endM: number;
  limitKmh: number;
  label: string;
}

export interface TrackSegmentFeature {
  startM: number;
  endM: number;
  type: 'tunnel' | 'bridge' | 'viaduct';
  label?: string;
}

export interface JourneyDef {
  id: JourneyId;
  name: string;
  lineCode?: string; // e.g., '2', '1', '3', '4', 'MLV'
  lineColorHex?: string;
  regionId: RegionId;
  regionName: string;
  startStation: string;
  endStation: string;
  distanceKm: number;
  totalLengthM: number;
  isInfinite?: boolean;
  isRollerCoaster?: boolean;
  price?: number;
  recommendedSpeedKmh: number;
  maxTrackLimitKmh: number;
  xpReward: number;
  difficulty: 'Standard' | 'Scenic' | 'Technical' | 'High-Speed' | 'Ultra-Express' | 'Real Transit' | 'Roller Coaster';
  description: string;
  highlights: string[];
  skyTopHex: string;
  skyHorizonHex: string;
  fogHex: string;
  sunColorHex: string;
  originLat: number;
  originLng: number;
  geoWaypoints: GeoWaypoint[];
  stations: StationDef[];
  trackSplit: TrackSplitDef;
  speedZones: SpeedLimitZone[];
  features: TrackSegmentFeature[];
}

export interface MaglevSettings {
  graphicsQuality: GraphicsQuality;
  touchscreenMode: boolean; // OFF by default
  masterVolume: number;
  motorVolume: number;
  ambienceVolume: number;
  uiVolume: number;
  speedEffectsEnabled: boolean;
  cameraSensitivity: number;
  voiceAnnouncements: boolean;
  weather: WeatherPreset;
  timeOfDay: TimeOfDayPreset;
  atcSpeedGuard: boolean;
  tiltMode: TiltMode;
  googleEarth3DEnabled: boolean;
  customHeadsign: string;
  customAccentColor: string;
  customCarCount: number; // 0 = train default, 2..6 custom consist length
  theme?: 'dark' | 'light';
}

export interface CompletedJourneyRecord {
  journeyId: JourneyId;
  completions: number;
  bestTimeSec: number;
  bestStopAccuracyM: number;
  lastPlayedAt: number;
}

export interface MaglevSaveData {
  xp: number;
  points: number;
  level: number;
  unlockedTrains: TrainId[];
  unlockedJourneys?: JourneyId[];
  selectedTrainId: TrainId;
  selectedJourneyId: JourneyId;
  completedJourneysCount: number;
  journeyRecords: Partial<Record<JourneyId, CompletedJourneyRecord>>;
  totalDistanceKm: number;
  perfectStops: number;
  maxSpeedReachedKmh: number;
  settings: MaglevSettings;
  hasPlayedBefore: boolean;
  economyV2?: boolean;
  adminUnlockedAll?: boolean;
  upgrades?: AllTrainsUpgrades;
  claimedMissions?: string[];
}

export type PassengerPhase = 'platform_start' | 'onboard_walking' | 'onboard_seated' | 'platform_arrived';

export interface TelemetrySnapshot {
  speedKmh: number;
  maxTrainSpeedKmh: number;
  speedLimitKmh: number;
  overspeed: boolean;
  atMaxSpeedZone: boolean;
  throttle: number;
  brake: number;
  emergencyBrake: boolean;
  distanceTraveledM: number;
  cumulativeDistanceM: number;
  totalDistanceM: number;
  isInfiniteRoute: boolean;
  infiniteLaps: number;
  progressPct: number;
  currentRegionLabel: string;
  nextStationName: string;
  distanceToNextStationM: number;
  inStationZone: boolean;
  stationStopState: 'driving' | 'approaching' | 'boarding' | 'depart_ready' | 'completed';
  boardingCountdownSec: number;
  inTunnel: boolean;
  onBridge: boolean;
  elapsedSec: number;
  cameraMode: CameraMode;
  playMode: PlayMode;
  passengerPhase: PassengerPhase;
  canBoardOrExit: boolean;
  selectedBranch: TrackBranch;
  approachingSplit: boolean;
  distanceToSplitM: number;
  inSplitSection: boolean;
  splitLeftLabel: string;
  splitRightLabel: string;
  tiltDeg: number;
  fps: number;
  stoppedStationsCount: number;
  totalStopsCount: number;
  overspeedPenaltySec: number;
  doorsOpen: boolean;
  seatedSeatId: string | null;
  earthSectorName: string;
  // Extended real-world transit systems telemetry
  lat?: number;
  lng?: number;
  elevationM?: number;
  gradePct?: number;
  headingDeg?: number;
  reverser?: ReverserMode;
  headlights?: HeadlightMode;
  wipersOn?: boolean;
  pantographUp?: boolean;
  cruiseControlOn?: boolean;
  wipers?: WiperMode;
  pantographRaised?: boolean;
  atoEnabled?: boolean;
  cruiseTargetKmh?: number | null;
  sandingActive?: boolean;
  cabLightOn?: boolean;
  longitudinalG?: number;
  lateralG?: number;
  passengerComfortPct?: number;
  scheduleDeltaSec?: number; // negative = ahead of schedule, positive = late
  orcaValidated?: boolean;
  googleEarthActive?: boolean;
  currentStationIndex?: number;
  derailed?: boolean;
}

export interface JourneyCompletionReport {
  journeyId: JourneyId;
  journeyName: string;
  trainId: TrainId;
  trainName: string;
  playMode: PlayMode;
  branchTaken: TrackBranch;
  elapsedSec: number;
  maxSpeedKmh: number;
  stopAccuracyM: number;
  perfectStop: boolean;
  baseXp: number;
  stopBonusXp: number;
  safetyBonusXp: number;
  totalXpEarned: number;
  pointsEarned: number;
  previousLevel: number;
  newLevel: number;
  newlyUnlockedTrains: TrainId[];
}
