export type CarId =
  | 'tesla_model_3'
  | 'tesla_model_y'
  | 'tesla_cybercab'
  | 'tesla_model_s'
  | 'tesla_model_x'
  | 'tesla_cybertruck'
  | 'tesla_semi'
  | 'tesla_roadster'
  | 'cyberfly'
  | 'tesla_model_3_track'
  | 'tesla_model_s_apex'
  | 'rivian_r1t_quad'
  | 'rivian_r1s_quad'
  | 'lucid_air_sapphire'
  | 'lucid_gravity'
  | 'porsche_taycan_turbo_gt'
  | 'porsche_911_gt3_rs'
  | 'bmw_m4_cs'
  | 'bmw_m5_cs'
  | 'audi_rs_etron_gt'
  | 'audi_r8_v10'
  | 'mercedes_amg_gt'
  | 'nissan_gtr_nismo'
  | 'toyota_gr_supra'
  | 'ford_mustang_gt500'
  | 'chevrolet_corvette_z06'
  | 'dodge_challenger_hellcat'
  | 'lamborghini_urus'
  | 'lamborghini_huracan_sto'
  | 'lamborghini_revuelto'
  | 'ferrari_sf90'
  | 'ferrari_laferrari'
  | 'mclaren_765lt'
  | 'rimac_nevera'
  | 'bugatti_chiron_ss';

export type CarBodyStyle =
  | 'sedan'
  | 'suv'
  | 'hypercar'
  | 'supercar'
  | 'muscle'
  | 'pickup'
  | 'cybertruck'
  | 'cyberfly'
  | 'semi';

export type CarCameraMode =
  | 'chase'
  | 'cockpit'
  | 'passenger'
  | 'cabin'
  | 'hood'
  | 'wheel'
  | 'wing'
  | 'drone'
  | 'orbit';

export type CarPlayerMode = 'driving' | 'on_foot' | 'bot_passenger';

export type CarGameMode =
  | 'free_drive'
  | 'checkpoint_rush'
  | 'street_race'
  | 'speed_trap'
  | 'police_escape'
  | 'drift_king'
  | 'coin_rush';

export type CarDriveMode = 'eco' | 'sport' | 'drift' | 'track';
export type CarUnderglowColor =
  | 'off'
  | 'cyan'
  | 'orange'
  | 'emerald'
  | 'purple'
  | 'rose'
  | 'gold'
  | 'white'
  | 'rainbow';
export type CarSuspensionMode = 'low' | 'stock' | 'lifted';
export type CarRadioStation = 'off' | 'seattle_chill' | 'cyber_drift' | 'ktm_rock';
export type CarTrafficDensity = 'low' | 'normal' | 'rush_hour';
export type TrafficLightColor = 'green' | 'yellow' | 'red';

export interface GpsRouteWaypoint {
  x: number;
  z: number;
  instruction?: string;
  streetName?: string;
}

export type CarWeatherPreset = 'clear' | 'rain' | 'snow' | 'fog' | 'ice';
export type CarSeason = 'spring' | 'summer' | 'autumn' | 'winter';
export type CarGear = 'P' | 'R' | 'N' | 'D' | 'FLY';
export type CarWheelStyle = 'aero' | 'sport' | 'turbine' | 'cyber' | 'forged';
export type CarInteriorTrim = 'obsidian' | 'pearl-white' | 'cyber-slate' | 'saddle-tan';

export interface CarSpec {
  id: CarId;
  name: string;
  shortName: string;
  brand: string;
  trimName: string;
  bodyStyle: CarBodyStyle;
  category:
    | 'Electric Sedan'
    | 'Electric SUV'
    | 'Performance EV'
    | 'Electric Truck'
    | 'Hypercar EV'
    | 'Heavy Electric Truck'
    | 'Autonomous EV'
    | 'Limited Edition Hybrid Aero'
    | 'Supercar'
    | 'Hypercar'
    | 'Sports Coupe'
    | 'Muscle & JDM'
    | 'Performance SUV';
  price: number;
  requiredLevel: number;
  isLimitedEdition?: boolean;
  canFly?: boolean;
  hasFalconDoors?: boolean;
  hasRearWing?: boolean;
  // Dimensions (meters)
  lengthM: number;
  widthM: number;
  heightM: number;
  wheelbaseM: number;
  groundClearanceM: number;
  wheelRadiusM: number;
  // Performance specs
  topSpeedMph: number;
  turboTopSpeedMph: number;
  zeroTo60Sec: number;
  horsepower: number;
  massKg: number;
  batteryKwh: number;
  rangeMi: number;
  dragCoeff: number;
  gripLevel: number;
  brakingPower: number;
  // Visual defaults
  defaultColor: string;
  accentColor: string;
  metalness: number;
  roughness: number;
  seats: number;
  description: string;
}

export interface CarUpgrades {
  motorLevel: number;
  batteryLevel: number;
  tiresLevel: number;
  suspensionLevel: number;
  turboLevel: number;
}

export interface CarCustomization {
  carId: CarId;
  paintColor: string;
  accentColor: string;
  wheelStyle: CarWheelStyle;
  interiorTrim: CarInteriorTrim;
  windowTint: number;
  plateText: string;
  upgrades: CarUpgrades;
}

export interface ParkingLotLocation {
  id: string;
  name: string;
  city: string;
  country: string;
  region: 'North America' | 'Europe' | 'Asia' | 'Middle East' | 'Oceania';
  lat: number;
  lon: number;
  elevationM: number;
  headingDeg: number;
  speedLimitMph: number;
  hasSupercharger: boolean;
  biome: 'coastal' | 'urban' | 'desert' | 'suburban' | 'alpine';
  description: string;
  /** Exact world X coordinate (meters) inside the infinite 3D Downtown Seattle map */
  spawnX?: number;
  /** Exact world Z coordinate (meters) inside the infinite 3D Downtown Seattle map */
  spawnZ?: number;
}

export interface CarControlInputs {
  throttle: number;
  brake: number;
  steer: number;
  handbrake: boolean;
  turbo: boolean;
  pitch: number;
  roll: number;
  wingsToggleRequested?: boolean;
}

export interface TrafficCarState {
  id: string;
  carId: CarId;
  displayName: string;
  paintColor: string;
  x: number;
  z: number;
  headingRad: number;
  speedMs: number;
  targetSpeedMs: number;
  laneAxis: 'x' | 'z';
  laneDir: 1 | -1;
  laneCoord: number;
  /** Signed distance along the active Street View road axis relative to road origin */
  alongRoadM?: number;
  /** Signed lateral lane offset on the real street (-2.55m right lane / +2.55m oncoming lane) */
  laneOffsetM?: number;
  wheelSpinRad: number;
  brakeLight: boolean;
  isRacer?: boolean;
}

export interface PoliceCarState {
  id: string;
  x: number;
  z: number;
  headingRad: number;
  speedMs: number;
  wheelSpinRad: number;
  sirenPhase: number;
  distanceM: number;
  blocking: boolean;
}

export interface PedestrianState {
  id: string;
  x: number;
  z: number;
  headingRad: number;
  walkPhase: number;
  speedMs: number;
  shirtColor: string;
  pantsColor: string;
  sidewalkSide?: 1 | -1;
  alongRoadM?: number;
}

export interface CarState {
  lat: number;
  lon: number;
  originLat: number;
  originLon: number;
  x: number;
  y: number;
  z: number;
  groundElevM: number;
  altitudeM: number;
  aglM: number;
  vx: number;
  vy: number;
  vz: number;
  speedMs: number;
  mph: number;
  kmh: number;
  headingRad: number;
  pitchRad: number;
  rollRad: number;
  steerAngleRad: number;
  wheelSpinRad: number;
  driftRatio: number;
  suspensionCompression: [number, number, number, number];
  gear: CarGear;
  batteryPct: number;
  rangeMi: number;
  damagePct: number;
  headlightsOn: boolean;
  highBeamsOn: boolean;
  leftIndicator: boolean;
  rightIndicator: boolean;
  hazardLights: boolean;
  brakeLightsOn: boolean;
  landingLightsOn: boolean;
  doorsOpen: boolean;
  windowsDown: boolean;
  canFly: boolean;
  wingsDeployed: boolean;
  wingDeployProgress: number;
  isFlying: boolean;
  verticalSpeedFpm: number;
  turboActive: boolean;
  turboChargePct: number;
  // Street View Real Road Corridor & Hitbox Crash State
  roadHeadingRad: number;
  roadCenterX: number;
  roadCenterZ: number;
  roadHalfWidthM: number;
  lateralOffsetM: number;
  streetName: string;
  isCrashed: boolean;
  crashTimerSec: number;
  crashReason: string | null;
  spawnInvulnSec: number;
  crashCount: number;
  // Player Mode & Passenger / On-Foot / Police Hijack
  playerMode: CarPlayerMode;
  personX: number;
  personZ: number;
  personHeadingRad: number;
  personWalkPhase: number;
  ridingBotId: string | null;
  ridingBotName: string | null;
  isDrivingPoliceCar: boolean;
  policeSirenOn: boolean;
  nearbyPoliceCar: {
    id: string;
    distanceM: number;
  } | null;
  // Active / Stolen Vehicle
  activeCarId: CarId;
  activePaintColor: string;
  isDrivingStolenCar: boolean;
  stolenCarLabel: string | null;
  nearbyStealableCar: {
    id: string;
    carId: CarId;
    displayName: string;
    paintColor: string;
    distanceM: number;
  } | null;
  // Police Chase
  wantedStars: number;
  chaseState: 'clear' | 'pursuit' | 'evading' | 'busted';
  evadeProgressPct: number;
  bustedProgressPct: number;
  nearestPoliceDistM: number | null;
  activePoliceCount: number;
  // Mini-Games inside Car Sim
  gameMode: CarGameMode;
  gameActive: boolean;
  gameScore: number;
  gameCheckpointsHit: number;
  gameCheckpointsTotal: number;
  gameTimerSec: number;
  gameRacePosition: number;
  gameStatusText: string;
  // Navigation & Environment
  speedLimitMph: number;
  nearSupercharger: boolean;
  chargingActive: boolean;
  inParkingBay: boolean;
  odometerMi: number;
  sessionDistanceMi: number;
  topSpeedSessionMph: number;
  gpsTarget: {
    label: string;
    x: number;
    z: number;
    lat: number;
    lon: number;
    distanceM: number;
    bearingDeg: number;
  } | null;
  // --- BRAKE + TURN DRIFTING & PRO DYNAMICS ---
  driftActive: boolean;
  driftSlipRad: number;
  driftAngleDeg: number;
  driftCurrentScore: number;
  driftMultiplier: number;
  driftComboTimerSec: number;
  driftBoostTier: 0 | 1 | 2 | 3;
  driftMiniTurboSec: number;
  driftTotalScore: number;
  driftBestSingleScore: number;
  // --- TELEMETRY, STUNTS & 50+ FEATURES ---
  rpm: number;
  redlineFlash: boolean;
  gForceLat: number;
  gForceLong: number;
  tireTempC: number;
  brakeTempPct: number;
  burnoutActive: boolean;
  launchControlReady: boolean;
  airTimeSec: number;
  lastJumpDistM: number;
  bestJumpDistM: number;
  nearMissCount: number;
  nearMissCombo: number;
  nearMissTimerSec: number;
  oncomingSec: number;
  coinsCollected: number;
  ringsCollected: number;
  // --- TUNING, MODS & ASSISTANCE ---
  driveMode: CarDriveMode;
  tcsEnabled: boolean;
  absEnabled: boolean;
  cruiseControlMph: number | null;
  underglow: CarUnderglowColor;
  suspensionMode: CarSuspensionMode;
  hydraulicHopOffset: number;
  strobeLightbarOn: boolean;
  slowMoActive: boolean;
  hornActive: boolean;
  radioStation: CarRadioStation;
  trafficDensity: CarTrafficDensity;
  // --- TRAFFIC LIGHTS, TURN-BY-TURN GPS NAV & AUTOPILOT SELF-DRIVE ---
  autopilotEnabled: boolean;
  autopilotStatus: string;
  autopilotSpeedMph: number;
  approachingLightColor: TrafficLightColor | null;
  approachingLightDistM: number | null;
  navRouteWaypoints: GpsRouteWaypoint[];
  navNextInstruction: string | null;
  navNextTurnDistM: number | null;
  navEtaSec: number | null;
  navDestinationName: string | null;
}

export type CarMissionType =
  | 'delivery'
  | 'parking'
  | 'street_race'
  | 'cruise'
  | 'exploration'
  | 'police_escape';

export interface CarMissionDef {
  id: string;
  title: string;
  type: CarMissionType;
  difficulty: 'Easy' | 'Medium' | 'Pro' | 'Legend';
  description: string;
  objectiveText: string;
  targetDistanceM?: number;
  targetSpeedMph?: number;
  timeLimitSec?: number;
  rewardMoney: number;
  rewardXp: number;
  requiresCyberFly?: boolean;
}

export interface CarAuctionListing {
  id: string;
  carId: CarId;
  sellerName: string;
  customPaint: string;
  customPlate: string;
  upgradesIncluded: number;
  startingBid: number;
  currentBid: number;
  buyNowPrice: number;
  endsInSec: number;
  isLimitedDrop?: boolean;
}

export interface CarAchievementDef {
  id: string;
  title: string;
  description: string;
  rewardMoney: number;
  rewardXp: number;
}

export interface CarDailyChallengeDef {
  id: string;
  title: string;
  description: string;
  targetValue: number;
  unit: string;
  rewardMoney: number;
  rewardXp: number;
}

export interface CarProgressionState {
  ownedCars: CarId[];
  activeCarId: CarId;
  customizations: Partial<Record<CarId, CarCustomization>>;
  totalMilesDriven: number;
  totalDriveTimeSec: number;
  highestSpeedMph: number;
  missionsCompleted: string[];
  policeEscapesCount: number;
  carsBorrowedCount: number;
  locationsVisited: string[];
  unlockedAchievementIds: string[];
  claimedAchievementIds: string[];
  dailyProgress: Record<string, number>;
  claimedDailyIds: string[];
  lastDailyResetDate: string;
  cyberFlyFlightsCount: number;
}
