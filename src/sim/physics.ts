import * as THREE from 'three';
import {
  AircraftId,
  AirportData,
  AutopilotState,
  ControlInputs,
  CoreAircraftId,
  CrashReport,
  FlapDetent,
  FlightPlan,
  FlightState,
  LandingReport,
  OverheadSystemsState,
  SpawnType,
  WeatherState,
} from '../types/flight';
import { EXTRA_AIRCRAFT_LIST, resolveCoreAircraftId } from '../data/extraAircraft';
import {
  FEET_TO_METERS,
  KNOTS_TO_MS,
  METERS_TO_FEET,
  MS_TO_KNOTS,
  destinationPoint,
  findNearestAirport,
  haversineNm,
  initialBearingDeg,
  localMetersToLatLon,
} from '../data/airports';
import {
  computeLandingGearPhysics,
  evaluateRunwayCollision,
} from './LandingGearPhysics';
import { estimateMagneticVariationDeg } from './GPSSystem';
import { getLandingGrade } from '../data/progression';

export const FLAP_DETENTS: FlapDetent[] = [0, 1, 5, 15, 30, 40];

export interface AircraftPhysicsSpec {
  id: AircraftId;
  emptyMassKg: number;
  maxFuelKg: number;
  payloadKg: number;
  refMassKg: number;
  wingAreaM2: number;
  wingSpanM: number;
  aspectRatio: number;
  oswaldEfficiency: number;
  maxThrustN: number;
  idleThrustN: number;
  reverseThrustFactor: number;
  spoolUpRate: number; // % N1 per sec
  spoolDownRate: number;
  gearHeightM: number;
  bellyHeightM: number;
  wheelRadiusM: number;
  v1BaseKt: number;
  vRotateBaseKt: number;
  v2BaseKt: number;
  vMaxKt: number;
  mMax: number;
  maxFuelBurnKgPerSec: number;
  // Handling & Fly-By-Wire characteristics
  fbwNormalLaw: boolean;
  bankProtectDeg: number;
  maxBankDeg: number;
  maxPitchUpRad: number;
  maxPitchDownRad: number;
  groundMaxRotateRad: number;
  rotateStartKt: number;
  pitchAuthority: number;
  pitchDamping: number;
  rollAuthority: number;
  rollDamping: number;
  rudderAuthority: number;
  nwsAuthority: number;
  cl0Base: number;
  clFlapBonus: number;
  cd0Base: number;
  groundEffectSpanM: number;
  groundEffectStrength: number;
}

const CORE_AIRCRAFT_PHYSICS_SPECS: Record<CoreAircraftId, AircraftPhysicsSpec> = {
  c172: {
    id: 'c172',
    emptyMassKg: 767,
    maxFuelKg: 152,
    payloadKg: 210,
    refMassKg: 1080,
    wingAreaM2: 16.8,
    wingSpanM: 11.0,
    aspectRatio: 7.47,
    oswaldEfficiency: 0.84,
    maxThrustN: 4900,
    idleThrustN: 240,
    reverseThrustFactor: 0.0,
    spoolUpRate: 78.0,
    spoolDownRate: 72.0,
    gearHeightM: 1.32,
    bellyHeightM: 0.68,
    wheelRadiusM: 0.22,
    v1BaseKt: 42,
    vRotateBaseKt: 48,
    v2BaseKt: 58,
    vMaxKt: 138,
    mMax: 0.24,
    maxFuelBurnKgPerSec: 0.012,
    fbwNormalLaw: false,
    bankProtectDeg: 65,
    maxBankDeg: 70,
    maxPitchUpRad: 0.40,
    maxPitchDownRad: -0.40,
    groundMaxRotateRad: 0.18,
    rotateStartKt: 26,
    pitchAuthority: 1.25,
    pitchDamping: 4.2,
    rollAuthority: 1.42,
    rollDamping: 4.2,
    rudderAuthority: 0.58,
    nwsAuthority: 0.85,
    cl0Base: 0.56,
    clFlapBonus: 1.06,
    cd0Base: 0.025,
    groundEffectSpanM: 12,
    groundEffectStrength: 0.18,
  },
  kingair350: {
    id: 'kingair350',
    emptyMassKg: 4513,
    maxFuelKg: 1638,
    payloadKg: 920,
    refMassKg: 6500,
    wingAreaM2: 30.2,
    wingSpanM: 17.65,
    aspectRatio: 10.8,
    oswaldEfficiency: 0.86,
    maxThrustN: 36000,
    idleThrustN: 1400,
    reverseThrustFactor: 0.54,
    spoolUpRate: 42.0,
    spoolDownRate: 42.0,
    gearHeightM: 1.82,
    bellyHeightM: 1.02,
    wheelRadiusM: 0.34,
    v1BaseKt: 82,
    vRotateBaseKt: 90,
    v2BaseKt: 102,
    vMaxKt: 312,
    mMax: 0.56,
    maxFuelBurnKgPerSec: 0.14,
    fbwNormalLaw: false,
    bankProtectDeg: 75,
    maxBankDeg: 78,
    maxPitchUpRad: 0.48,
    maxPitchDownRad: -0.44,
    groundMaxRotateRad: 0.19,
    rotateStartKt: 50,
    pitchAuthority: 1.18,
    pitchDamping: 3.7,
    rollAuthority: 1.48,
    rollDamping: 3.7,
    rudderAuthority: 0.48,
    nwsAuthority: 0.68,
    cl0Base: 0.48,
    clFlapBonus: 1.18,
    cd0Base: 0.0205,
    groundEffectSpanM: 18,
    groundEffectStrength: 0.16,
  },
  learjet45: {
    id: 'learjet45',
    emptyMassKg: 6212,
    maxFuelKg: 2750,
    payloadKg: 750,
    refMassKg: 9000,
    wingAreaM2: 30.5,
    wingSpanM: 14.57,
    aspectRatio: 7.5,
    oswaldEfficiency: 0.85,
    maxThrustN: 46500,
    idleThrustN: 1800,
    reverseThrustFactor: 0.46,
    spoolUpRate: 34.0,
    spoolDownRate: 34.0,
    gearHeightM: 1.68,
    bellyHeightM: 0.96,
    wheelRadiusM: 0.32,
    v1BaseKt: 102,
    vRotateBaseKt: 112,
    v2BaseKt: 124,
    vMaxKt: 350,
    mMax: 0.81,
    maxFuelBurnKgPerSec: 0.24,
    fbwNormalLaw: false,
    bankProtectDeg: 85,
    maxBankDeg: 85,
    maxPitchUpRad: Math.PI * 0.34,
    maxPitchDownRad: -Math.PI * 0.36,
    groundMaxRotateRad: 0.20,
    rotateStartKt: 62,
    pitchAuthority: 1.28,
    pitchDamping: 3.5,
    rollAuthority: 1.68,
    rollDamping: 3.6,
    rudderAuthority: 0.46,
    nwsAuthority: 0.66,
    cl0Base: 0.40,
    clFlapBonus: 1.12,
    cd0Base: 0.0155,
    groundEffectSpanM: 15,
    groundEffectStrength: 0.15,
  },
  b737_700: {
    id: 'b737_700',
    emptyMassKg: 37648,
    maxFuelKg: 20894,
    payloadKg: 10800,
    refMassKg: 62500,
    wingAreaM2: 124.6,
    wingSpanM: 35.8,
    aspectRatio: 9.45,
    oswaldEfficiency: 0.83,
    maxThrustN: 244000,
    idleThrustN: 11200,
    reverseThrustFactor: 0.45,
    spoolUpRate: 23.5,
    spoolDownRate: 26.0,
    gearHeightM: 2.95,
    bellyHeightM: 1.82,
    wheelRadiusM: 0.56,
    v1BaseKt: 124,
    vRotateBaseKt: 132,
    v2BaseKt: 140,
    vMaxKt: 340,
    mMax: 0.82,
    maxFuelBurnKgPerSec: 1.28,
    fbwNormalLaw: false,
    bankProtectDeg: 85,
    maxBankDeg: 85,
    maxPitchUpRad: Math.PI * 0.35,
    maxPitchDownRad: -Math.PI * 0.38,
    groundMaxRotateRad: 0.23,
    rotateStartKt: 74,
    pitchAuthority: 1.12,
    pitchDamping: 3.2,
    rollAuthority: 1.48,
    rollDamping: 3.4,
    rudderAuthority: 0.38,
    nwsAuthority: 0.58,
    cl0Base: 0.35,
    clFlapBonus: 1.07,
    cd0Base: 0.0172,
    groundEffectSpanM: 32,
    groundEffectStrength: 0.14,
  },
  b737_max8: {
    id: 'b737_max8',
    emptyMassKg: 45070,
    maxFuelKg: 20730,
    payloadKg: 13200,
    refMassKg: 72000,
    wingAreaM2: 127.0,
    wingSpanM: 35.9,
    aspectRatio: 10.15,
    oswaldEfficiency: 0.86,
    maxThrustN: 274000,
    idleThrustN: 11800,
    reverseThrustFactor: 0.45,
    spoolUpRate: 21.0,
    spoolDownRate: 24.0,
    gearHeightM: 3.12,
    bellyHeightM: 1.92,
    wheelRadiusM: 0.58,
    v1BaseKt: 132,
    vRotateBaseKt: 140,
    v2BaseKt: 148,
    vMaxKt: 350,
    mMax: 0.82,
    maxFuelBurnKgPerSec: 1.18,
    fbwNormalLaw: true,
    bankProtectDeg: 40,
    maxBankDeg: 72,
    maxPitchUpRad: 0.50,
    maxPitchDownRad: -0.32,
    groundMaxRotateRad: 0.215,
    rotateStartKt: 80,
    pitchAuthority: 1.02,
    pitchDamping: 3.5,
    rollAuthority: 1.32,
    rollDamping: 3.6,
    rudderAuthority: 0.35,
    nwsAuthority: 0.55,
    cl0Base: 0.36,
    clFlapBonus: 1.08,
    cd0Base: 0.0160,
    groundEffectSpanM: 34,
    groundEffectStrength: 0.15,
  },
  b787_9: {
    id: 'b787_9',
    emptyMassKg: 128850,
    maxFuelKg: 101456,
    payloadKg: 34000,
    refMassKg: 218000,
    wingAreaM2: 377.0,
    wingSpanM: 60.1,
    aspectRatio: 9.58,
    oswaldEfficiency: 0.89,
    maxThrustN: 680000,
    idleThrustN: 34000,
    reverseThrustFactor: 0.42,
    spoolUpRate: 19.5,
    spoolDownRate: 21.5,
    gearHeightM: 4.18,
    bellyHeightM: 2.55,
    wheelRadiusM: 0.68,
    v1BaseKt: 138,
    vRotateBaseKt: 148,
    v2BaseKt: 158,
    vMaxKt: 360,
    mMax: 0.88,
    maxFuelBurnKgPerSec: 2.65,
    fbwNormalLaw: true,
    bankProtectDeg: 35,
    maxBankDeg: 65,
    maxPitchUpRad: 0.46,
    maxPitchDownRad: -0.26,
    groundMaxRotateRad: 0.20,
    rotateStartKt: 88,
    pitchAuthority: 0.82,
    pitchDamping: 3.85,
    rollAuthority: 0.94,
    rollDamping: 3.9,
    rudderAuthority: 0.29,
    nwsAuthority: 0.44,
    cl0Base: 0.37,
    clFlapBonus: 1.12,
    cd0Base: 0.0152,
    groundEffectSpanM: 54,
    groundEffectStrength: 0.18,
  },
  b738: {
    id: 'b738',
    emptyMassKg: 41413,
    maxFuelKg: 20894,
    payloadKg: 12500,
    refMassKg: 68000,
    wingAreaM2: 124.6,
    wingSpanM: 35.8,
    aspectRatio: 9.45,
    oswaldEfficiency: 0.82,
    maxThrustN: 258000, // 2 x CFM56-7B27E takeoff thrust
    idleThrustN: 12000,
    reverseThrustFactor: 0.44,
    spoolUpRate: 22.0,
    spoolDownRate: 25.0,
    gearHeightM: 3.0,
    bellyHeightM: 1.85,
    wheelRadiusM: 0.56,
    v1BaseKt: 130,
    vRotateBaseKt: 138,
    v2BaseKt: 146,
    vMaxKt: 345,
    mMax: 0.82,
    maxFuelBurnKgPerSec: 1.38,
    fbwNormalLaw: false,
    bankProtectDeg: 85,
    maxBankDeg: 85,
    maxPitchUpRad: Math.PI * 0.35,
    maxPitchDownRad: -Math.PI * 0.38,
    groundMaxRotateRad: 0.22, // ~12.5 deg tailstrike clearance
    rotateStartKt: 78,
    pitchAuthority: 1.05,
    pitchDamping: 3.2,
    rollAuthority: 1.42,
    rollDamping: 3.4,
    rudderAuthority: 0.36,
    nwsAuthority: 0.56,
    cl0Base: 0.34,
    clFlapBonus: 1.05,
    cd0Base: 0.0175,
    groundEffectSpanM: 32,
    groundEffectStrength: 0.14,
  },
  a320: {
    id: 'a320',
    emptyMassKg: 42600,
    maxFuelKg: 19150,
    payloadKg: 11800,
    refMassKg: 67000,
    wingAreaM2: 122.6,
    wingSpanM: 35.8,
    aspectRatio: 9.5,
    oswaldEfficiency: 0.84,
    maxThrustN: 252000, // 2 x CFM56-5B4 / V2527 takeoff thrust
    idleThrustN: 11400,
    reverseThrustFactor: 0.42,
    spoolUpRate: 19.0,
    spoolDownRate: 22.0,
    gearHeightM: 3.0,
    bellyHeightM: 1.9,
    wheelRadiusM: 0.58,
    v1BaseKt: 126,
    vRotateBaseKt: 134,
    v2BaseKt: 142,
    vMaxKt: 350,
    mMax: 0.82,
    maxFuelBurnKgPerSec: 1.28,
    fbwNormalLaw: true,
    bankProtectDeg: 33,
    maxBankDeg: 67,
    maxPitchUpRad: 0.48, // Airbus Normal Law +27.5° pitch limit
    maxPitchDownRad: -0.26, // -15° nose down limit
    groundMaxRotateRad: 0.22,
    rotateStartKt: 76,
    pitchAuthority: 0.94,
    pitchDamping: 3.6,
    rollAuthority: 1.16,
    rollDamping: 3.7,
    rudderAuthority: 0.32,
    nwsAuthority: 0.52,
    cl0Base: 0.35,
    clFlapBonus: 1.08,
    cd0Base: 0.0168,
    groundEffectSpanM: 34,
    groundEffectStrength: 0.15,
  },
  a380: {
    id: 'a380',
    emptyMassKg: 277000,
    maxFuelKg: 253983,
    payloadKg: 65000,
    refMassKg: 495000,
    wingAreaM2: 845.0,
    wingSpanM: 79.8,
    aspectRatio: 7.53,
    oswaldEfficiency: 0.86,
    maxThrustN: 1520000, // 4 x high-thrust Trent 972 / GP7270
    idleThrustN: 82000,
    reverseThrustFactor: 0.36, // Only inboard engines 2 & 3 have thrust reversers on A380!
    spoolUpRate: 17.0, // Heavier high-bypass quad-jet spool compared to 737/A320
    spoolDownRate: 18.5,
    gearHeightM: 5.17,
    bellyHeightM: 3.4,
    wheelRadiusM: 0.78,
    v1BaseKt: 144,
    vRotateBaseKt: 156,
    v2BaseKt: 166,
    vMaxKt: 340,
    mMax: 0.89,
    maxFuelBurnKgPerSec: 5.9,
    fbwNormalLaw: true,
    bankProtectDeg: 33,
    maxBankDeg: 58,
    maxPitchUpRad: 0.42, // Heavy superjumbo pitch envelope (+24°)
    maxPitchDownRad: -0.24,
    groundMaxRotateRad: 0.195, // ~11.2° long fuselage tailstrike limit
    rotateStartKt: 96,
    pitchAuthority: 0.64, // Heavy, majestic widebody pitch inertia
    pitchDamping: 4.1,
    rollAuthority: 0.66, // Massive 80m wingspan roll inertia
    rollDamping: 4.2,
    rudderAuthority: 0.24,
    nwsAuthority: 0.34, // Wide turning radius on taxiways
    cl0Base: 0.38,
    clFlapBonus: 1.15,
    cd0Base: 0.0165,
    groundEffectSpanM: 68, // Huge double-deck wing ground effect cushion on landing flare
    groundEffectStrength: 0.20,
  },
  concorde: {
    id: 'concorde',
    emptyMassKg: 78700,
    maxFuelKg: 95680,
    payloadKg: 11200,
    refMassKg: 135000,
    wingAreaM2: 358.25, // Huge ogival delta wing area!
    wingSpanM: 25.6,
    aspectRatio: 1.83,
    oswaldEfficiency: 0.78,
    maxThrustN: 780000, // 4 × Olympus 593 w/ Reheat Afterburners
    idleThrustN: 24000,
    reverseThrustFactor: 0.48,
    spoolUpRate: 34.0, // Snappy turbojet + afterburner spool
    spoolDownRate: 30.0,
    gearHeightM: 4.05, // Exact tall Concorde tire contact height
    bellyHeightM: 2.15,
    wheelRadiusM: 0.62,
    v1BaseKt: 158,
    vRotateBaseKt: 184,
    v2BaseKt: 206,
    vMaxKt: 1350, // Authentic Mach 2.25 supersonic speed (~4x faster than subsonic jets, stays inside map!)
    mMax: 2.28,
    maxFuelBurnKgPerSec: 2.85,
    fbwNormalLaw: true,
    bankProtectDeg: 45,
    maxBankDeg: 78,
    maxPitchUpRad: 0.56,
    maxPitchDownRad: -0.42,
    groundMaxRotateRad: 0.24, // Classic high-alpha Concorde delta rotation (~13.8°)
    rotateStartKt: 105,
    pitchAuthority: 1.24,
    pitchDamping: 3.9,
    rollAuthority: 1.62, // Crisp delta-wing roll authority
    rollDamping: 3.8,
    rudderAuthority: 0.38,
    nwsAuthority: 0.54,
    cl0Base: 0.26,
    clFlapBonus: 0.72,
    cd0Base: 0.0135,
    groundEffectSpanM: 28,
    groundEffectStrength: 0.22, // Strong delta-wing ground-effect cushion on flare!
  },
  atr72: {
    id: 'atr72',
    emptyMassKg: 13500,
    maxFuelKg: 5000,
    payloadKg: 5400,
    refMassKg: 21500,
    wingAreaM2: 74.0,
    wingSpanM: 27.05,
    aspectRatio: 12.0,
    oswaldEfficiency: 0.86,
    maxThrustN: 92000, // 2 × PW127XT-M turboprops with high static propeller thrust
    idleThrustN: 3400,
    reverseThrustFactor: 0.52, // Strong beta/reverse prop braking on short runways
    spoolUpRate: 38.0,
    spoolDownRate: 38.0,
    gearHeightM: 2.28, // Matches ATR 72 high-wing sponson main gear tire bottom
    bellyHeightM: 1.4,
    wheelRadiusM: 0.42,
    v1BaseKt: 82,
    vRotateBaseKt: 90,
    v2BaseKt: 102,
    vMaxKt: 275,
    mMax: 0.50,
    maxFuelBurnKgPerSec: 0.28,
    fbwNormalLaw: false,
    bankProtectDeg: 75,
    maxBankDeg: 75,
    maxPitchUpRad: Math.PI * 0.3,
    maxPitchDownRad: -Math.PI * 0.32,
    groundMaxRotateRad: 0.185,
    rotateStartKt: 52,
    pitchAuthority: 1.15,
    pitchDamping: 3.6,
    rollAuthority: 1.48,
    rollDamping: 3.6,
    rudderAuthority: 0.44,
    nwsAuthority: 0.64,
    cl0Base: 0.48,
    clFlapBonus: 1.22,
    cd0Base: 0.0225,
    groundEffectSpanM: 24,
    groundEffectStrength: 0.16,
  },
  es30: {
    id: 'es30',
    emptyMassKg: 6800,
    maxFuelKg: 2400, // Battery reserve equivalent energy mass
    payloadKg: 2400,
    refMassKg: 10500,
    wingAreaM2: 52.0,
    wingSpanM: 22.8,
    aspectRatio: 12.4,
    oswaldEfficiency: 0.89,
    maxThrustN: 54000, // 4 × instant-torque electric propulsors
    idleThrustN: 1250,
    reverseThrustFactor: 0.48,
    spoolUpRate: 96.0, // Near-instant electric motor torque response!
    spoolDownRate: 94.0,
    gearHeightM: 1.72, // Compact ES-30 undercarriage tire bottom
    bellyHeightM: 1.05,
    wheelRadiusM: 0.34,
    v1BaseKt: 68,
    vRotateBaseKt: 76,
    v2BaseKt: 86,
    vMaxKt: 215,
    mMax: 0.40,
    maxFuelBurnKgPerSec: 0.12,
    fbwNormalLaw: true,
    bankProtectDeg: 35,
    maxBankDeg: 62,
    maxPitchUpRad: 0.44,
    maxPitchDownRad: -0.26,
    groundMaxRotateRad: 0.18,
    rotateStartKt: 42,
    pitchAuthority: 1.22,
    pitchDamping: 3.8,
    rollAuthority: 1.56,
    rollDamping: 3.8,
    rudderAuthority: 0.48,
    nwsAuthority: 0.72,
    cl0Base: 0.50,
    clFlapBonus: 1.26,
    cd0Base: 0.0205,
    groundEffectSpanM: 20,
    groundEffectStrength: 0.17,
  },
  cyberfly: {
    id: 'cyberfly',
    emptyMassKg: 2950,
    maxFuelKg: 1100,
    payloadKg: 420,
    refMassKg: 3500,
    wingAreaM2: 30.0,
    wingSpanM: 13.4,
    aspectRatio: 6.8,
    oswaldEfficiency: 0.88,
    maxThrustN: 34000,
    idleThrustN: 950,
    reverseThrustFactor: 0.62,
    spoolUpRate: 120.0,
    spoolDownRate: 115.0,
    gearHeightM: 1.48,
    bellyHeightM: 0.72,
    wheelRadiusM: 0.45,
    v1BaseKt: 42,
    vRotateBaseKt: 48,
    v2BaseKt: 62,
    vMaxKt: 380,
    mMax: 0.68,
    maxFuelBurnKgPerSec: 0.06,
    fbwNormalLaw: true,
    bankProtectDeg: 65,
    maxBankDeg: 85,
    maxPitchUpRad: 0.56,
    maxPitchDownRad: -0.42,
    groundMaxRotateRad: 0.13,
    rotateStartKt: 34,
    pitchAuthority: 1.32,
    pitchDamping: 4.5,
    rollAuthority: 1.65,
    rollDamping: 4.1,
    rudderAuthority: 0.62,
    nwsAuthority: 0.88,
    cl0Base: 0.82,
    clFlapBonus: 1.35,
    cd0Base: 0.0185,
    groundEffectSpanM: 18,
    groundEffectStrength: 0.28,
  },
};

export const AIRCRAFT_PHYSICS_SPECS: Record<AircraftId, AircraftPhysicsSpec> = {
  ...CORE_AIRCRAFT_PHYSICS_SPECS,
  ...EXTRA_AIRCRAFT_LIST.reduce((acc, item) => {
    const base = CORE_AIRCRAFT_PHYSICS_SPECS[item.archetype];
    const sp = item.spec;
    const massRatio = Math.max(0.45, Math.min(2.2, sp.emptyMassKg / Math.max(1, base.emptyMassKg)));
    const wingRatio = Math.max(0.5, Math.min(2.0, sp.wingspanM / Math.max(1, base.wingSpanM)));
    const isTactical = sp.category === 'Tactical Jet' || sp.id === 'sr71_blackbird';
    acc[sp.id] = {
      ...base,
      id: sp.id,
      emptyMassKg: sp.emptyMassKg,
      maxFuelKg: sp.maxFuelKg,
      payloadKg: Math.max(120, Math.round(sp.passengers * 76 + item.defaultCargoKg)),
      refMassKg: Math.round(sp.emptyMassKg + sp.maxFuelKg * 0.45 + sp.passengers * 65),
      wingAreaM2: Math.round(base.wingAreaM2 * wingRatio * wingRatio * 10) / 10,
      wingSpanM: sp.wingspanM,
      maxThrustN: Math.max(sp.maxThrustN, Math.round(base.maxThrustN * massRatio * 0.95)),
      idleThrustN: Math.max(180, Math.round(sp.maxThrustN * 0.045)),
      vMaxKt: sp.vmoKt,
      mMax: Math.max(sp.cruiseMach + 0.06, base.mMax),
      v1BaseKt: Math.round(base.v1BaseKt * Math.sqrt(Math.max(0.65, Math.min(1.45, massRatio / (wingRatio * wingRatio))))),
      vRotateBaseKt: Math.round(base.vRotateBaseKt * Math.sqrt(Math.max(0.65, Math.min(1.45, massRatio / (wingRatio * wingRatio))))),
      v2BaseKt: Math.round(base.v2BaseKt * Math.sqrt(Math.max(0.65, Math.min(1.45, massRatio / (wingRatio * wingRatio))))),
      pitchAuthority: isTactical ? base.pitchAuthority * 1.48 : base.pitchAuthority,
      rollAuthority: isTactical ? base.rollAuthority * 1.55 : base.rollAuthority,
      maxPitchUpRad: Math.PI,
      maxPitchDownRad: -Math.PI,
      maxBankDeg: 180,
      bankProtectDeg: 180,
    };
    return acc;
  }, {} as Record<string, AircraftPhysicsSpec>),
} as Record<AircraftId, AircraftPhysicsSpec>;

export function getAircraftPhysicsSpec(aircraftId: AircraftId): AircraftPhysicsSpec {
  return AIRCRAFT_PHYSICS_SPECS[aircraftId] || AIRCRAFT_PHYSICS_SPECS.b738;
}

export const B737_SPECS = AIRCRAFT_PHYSICS_SPECS.b738;

// Pre-allocated math helpers (zero per-step GC)
const _euler = new THREE.Euler(0, 0, 0, 'YXZ');
const _quat = new THREE.Quaternion();
const _invQuat = new THREE.Quaternion();
const _velWorld = new THREE.Vector3();
const _windWorld = new THREE.Vector3();
const _airVelWorld = new THREE.Vector3();
const _airVelBody = new THREE.Vector3();
const _forceBody = new THREE.Vector3();
const _forceWorld = new THREE.Vector3();
const _forwardWorld = new THREE.Vector3();
const _upWorld = new THREE.Vector3();
const _rightWorld = new THREE.Vector3();

function airDensityAtAltitude(altMeters: number, tempOffsetC = 0): number {
  const h = Math.max(0, Math.min(20000, altMeters));
  const isaRho = 1.225 * Math.pow(1 - 2.25577e-5 * h, 4.25588);
  const tempFactor = 288.15 / Math.max(210, 288.15 + tempOffsetC);
  return isaRho * tempFactor;
}

function speedOfSoundAtAltitude(altMeters: number, tempOffsetC = 0): number {
  const h = Math.max(0, Math.min(11000, altMeters));
  const tempK = Math.max(210, 288.15 - 0.0065 * h + tempOffsetC);
  return Math.sqrt(1.4 * 287.05 * tempK);
}

function normalizeAngleDiff(targetRad: number, currentRad: number): number {
  let diff = (targetRad - currentRad) % (Math.PI * 2);
  if (diff > Math.PI) diff -= Math.PI * 2;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

export function getAircraftQuaternion(
  headingRad: number,
  pitchRad: number,
  rollRad: number,
  out = new THREE.Quaternion()
): THREE.Quaternion {
  _euler.set(pitchRad, -headingRad, -rollRad, 'YXZ');
  return out.setFromEuler(_euler);
}

export function syncFlightStateForAircraft(
  state: FlightState,
  aircraftId: AircraftId
): void {
  const spec = getAircraftPhysicsSpec(aircraftId);
  const fuelRatio = state.maxFuelKg > 0 ? state.fuelKg / state.maxFuelKg : 0.65;
  state.maxFuelKg = spec.maxFuelKg;
  state.fuelKg = spec.maxFuelKg * THREE.MathUtils.clamp(fuelRatio, 0.15, 1.0);
  state.totalMassKg = spec.emptyMassKg + spec.payloadKg + state.fuelKg;

  const massRatio = state.totalMassKg / spec.refMassKg;
  const flapSpeedReduction = Math.min(14, state.flapsDeg * 0.45);
  state.v1Kt = Math.round(spec.v1BaseKt * Math.sqrt(massRatio) - flapSpeedReduction);
  state.vRotateKt = Math.round(spec.vRotateBaseKt * Math.sqrt(massRatio) - flapSpeedReduction);
  state.v2Kt = Math.round(spec.v2BaseKt * Math.sqrt(massRatio) - flapSpeedReduction);

  if (state.onGround) {
    const wheelClearanceM = state.gearDeploy > 0.5 ? spec.gearHeightM : spec.bellyHeightM;
    state.altitudeMeters = state.groundElevationMeters + wheelClearanceM;
    state.aglMeters = 0;
  }
}

export function createInitialFlightState(
  airport: AirportData,
  runwayIdent: string,
  spawnType: SpawnType,
  fuelPercent = 65,
  aircraftId: AircraftId = 'b738'
): FlightState {
  const spec = getAircraftPhysicsSpec(aircraftId);
  const runway =
    airport.runways.find((r) => r.ident === runwayIdent) || airport.runways[0];
  const groundElevM = (runway.thresholdElevationFt ?? airport.elevationFt) * FEET_TO_METERS;
  let headingRad = (runway.headingDeg * Math.PI) / 180;

  let lat = runway.thresholdLat;
  let lon = runway.thresholdLon;
  let altitudeMeters = groundElevM + spec.gearHeightM;
  let speedMs = 0;
  let onGround = true;
  let onRunway = true;
  let onTaxiwayOrApron = false;
  let gearDeploy = 1;
  let flapsDeg = 5;
  let targetFlapsDeg: FlapDetent = 5;
  let n1 = 21.5;
  let phase: FlightState['phase'] = 'PARKED';

  if (spawnType === 'runway') {
    const pos = destinationPoint(
      runway.thresholdLat,
      runway.thresholdLon,
      runway.headingDeg,
      aircraftId === 'a380' ? 115 : 85
    );
    lat = pos.lat;
    lon = pos.lon;
    phase = 'TAKEOFF';
  } else if (spawnType === 'gate') {
    const lengthM = runway.lengthFt * FEET_TO_METERS;
    const widthM = runway.widthFt * FEET_TO_METERS;
    // Matches Gate A1 in WorldEngine (rwyGroup local z = lengthM*0.12 - 210 => alongFromThreshold = lengthM*0.38 + 210)
    const alongFromThreshold = lengthM * 0.38 + 210;
    const mid = destinationPoint(
      runway.thresholdLat,
      runway.thresholdLon,
      runway.headingDeg,
      Math.max(240, alongFromThreshold)
    );
    const gatePos = destinationPoint(
      mid.lat,
      mid.lon,
      (runway.headingDeg + 90) % 360,
      widthM * 0.5 + 296
    );
    lat = gatePos.lat;
    lon = gatePos.lon;
    headingRad = (((runway.headingDeg + 90) % 360) * Math.PI) / 180;
    onRunway = false;
    onTaxiwayOrApron = true;
    flapsDeg = 0;
    targetFlapsDeg = 0;
    phase = 'PARKED';
  } else if (spawnType === 'parking') {
    const mid = destinationPoint(
      runway.thresholdLat,
      runway.thresholdLon,
      runway.headingDeg,
      1050
    );
    const parkPos = destinationPoint(
      mid.lat,
      mid.lon,
      (runway.headingDeg + 90) % 360,
      235
    );
    lat = parkPos.lat;
    lon = parkPos.lon;
    onRunway = false;
    onTaxiwayOrApron = true;
    flapsDeg = 0;
    targetFlapsDeg = 0;
    phase = 'PARKED';
  } else if (spawnType === 'air') {
    const approachPos = destinationPoint(
      runway.thresholdLat,
      runway.thresholdLon,
      (runway.headingDeg + 180) % 360,
      7800
    );
    lat = approachPos.lat;
    lon = approachPos.lon;
    altitudeMeters = groundElevM + 560; // ~1,840 ft AGL
    speedMs =
      (aircraftId === 'concorde'
        ? 192
        : aircraftId === 'a380'
        ? 174
        : aircraftId === 'b787_9'
        ? 168
        : aircraftId === 'atr72' || aircraftId === 'kingair350'
        ? 132
        : aircraftId === 'learjet45'
        ? 148
        : aircraftId === 'es30'
        ? 116
        : aircraftId === 'c172'
        ? 78
        : 165) * KNOTS_TO_MS;
    onGround = false;
    onRunway = false;
    gearDeploy = 1;
    flapsDeg = 15;
    targetFlapsDeg = 15;
    n1 = 62;
    phase = 'APPROACH';
  }

  const vx = Math.sin(headingRad) * speedMs;
  const vz = -Math.cos(headingRad) * speedMs;
  const fuelKg = spec.maxFuelKg * (fuelPercent / 100);
  const totalMassKg = spec.emptyMassKg + spec.payloadKg + fuelKg;
  const massRatio = totalMassKg / spec.refMassKg;
  const v1Kt = Math.round(spec.v1BaseKt * Math.sqrt(massRatio));
  const vRotateKt = Math.round(spec.vRotateBaseKt * Math.sqrt(massRatio));
  const v2Kt = Math.round(spec.v2BaseKt * Math.sqrt(massRatio));
  const trueHdg = Math.round(((headingRad * 180) / Math.PI + 360) % 360);
  const magVar = estimateMagneticVariationDeg(lat, lon);

  return {
    lat,
    lon,
    altitudeMeters,
    groundElevationMeters: groundElevM,
    aglMeters: Math.max(0, altitudeMeters - groundElevM - spec.gearHeightM),
    vx,
    vy: 0,
    vz,
    pitchRad: spawnType === 'air' ? 0.032 : 0,
    rollRad: 0,
    headingRad,
    pitchRate: 0,
    rollRate: 0,
    yawRate: 0,
    iasKt: speedMs * MS_TO_KNOTS,
    tasKt: speedMs * MS_TO_KNOTS,
    groundSpeedKt: speedMs * MS_TO_KNOTS,
    mach: speedMs / 340,
    verticalSpeedFpm: 0,
    aoaDeg: spawnType === 'air' ? 3.2 : 0,
    sideslipDeg: 0,
    gLoad: 1.0,
    trueHeadingDeg: trueHdg,
    magneticHeadingDeg: (trueHdg - magVar + 360) % 360,
    v1Kt,
    vRotateKt,
    v2Kt,
    runwayRemainingMeters:
      spawnType === 'runway'
        ? runway.lengthFt * FEET_TO_METERS - (aircraftId === 'a380' ? 115 : 85)
        : null,
    activeRunwayIdent: runway.ident,
    fdPitchDeg: 8.5,
    fdRollDeg: 0,
    n1Left: n1,
    n1Right: n1,
    egtC: 410 + n1 * 4.1,
    fuelKg,
    maxFuelKg: spec.maxFuelKg,
    totalMassKg,
    cgPercentMac: aircraftId === 'a380' ? 31.2 : aircraftId === 'concorde' ? 53.5 : 22.4,
    hydPressurePsiA: aircraftId === 'a380' ? 5000 : aircraftId === 'concorde' ? 4000 : 3000,
    hydPressurePsiB: aircraftId === 'a380' ? 5000 : aircraftId === 'concorde' ? 4000 : 3000,
    busVoltageDc: 28.2,
    cabinAltitudeFt: airport.elevationFt,
    cabinDiffPsi: 0,
    gearDeploy,
    gearCompression: onGround ? 0.35 : 0,
    noseGearCompression: onGround ? 0.35 : 0,
    leftGearCompression: onGround ? 0.35 : 0,
    rightGearCompression: onGround ? 0.35 : 0,
    wheelSpinRad: 0,
    flapsDeg,
    targetFlapsDeg,
    spoilersDeploy: 0,
    reverserDeploy: 0,
    onGround,
    onRunway,
    onTaxiwayOrApron,
    overWater: false,
    stalling: false,
    overspeed: false,
    takeoffConfigWarning: false,
    landingLocked: false,
    flightTimeSec: 0,
    phase,
    elevatorDeflect: 0,
    aileronDeflect: 0,
    rudderDeflect: 0,
    pitchTrimDeg: 4.2,
    nearestAirportIcao: airport.icao,
    nearestAirportDistNm: spawnType === 'air' ? 4.2 : 0,
  };
}

export interface PhysicsStepResult {
  touchdownEvent: LandingReport | null;
  crashEvent: CrashReport | null;
  gearMoving: boolean;
  flapsMoving: boolean;
}

export class FlightPhysicsEngine {
  private wasAirborneSec = 0;
  private prevVy = 0;
  private turbulenceTime = 0;
  private accumDt = 0;
  private fbwHeldPitchRad = 0;
  private concordeTurboKt = 0;
  private kingAirTurboKt = 0;
  private takeoffClimbTimer = -1;
  private hadTakeoffRoll = false;
  private recentTerrainElevs: number[] = [];
  private recentHeadingsRad: number[] = [];
  private terrainSampleTimer = 0;
  private readonly fixedDt = 1 / 120; // 120 Hz fixed aerodynamic integrator independent of FPS

  public resetTracking(onGround: boolean) {
    this.wasAirborneSec = onGround ? 0 : 12;
    this.prevVy = 0;
    this.accumDt = 0;
    this.fbwHeldPitchRad = 0.03;
    this.concordeTurboKt = 0;
    this.kingAirTurboKt = 0;
    this.takeoffClimbTimer = -1;
    this.hadTakeoffRoll = onGround;
    this.recentTerrainElevs = [];
    this.recentHeadingsRad = [];
    this.terrainSampleTimer = 0;
  }

  public step(
    state: FlightState,
    inputs: ControlInputs,
    autopilot: AutopilotState,
    overhead: OverheadSystemsState,
    weather: WeatherState,
    flightPlan: FlightPlan | null,
    sampledTerrainElevationM: number,
    isOverWater: boolean,
    crashDetectionEnabled: boolean,
    dtFrame: number,
    aircraftId: AircraftId = 'b738',
    payloadKgOverride?: number,
    fastMode = false
  ): PhysicsStepResult {
    const clampedFrameDt = Math.min(Math.max(dtFrame, 0.001), 0.08);
    const spec = getAircraftPhysicsSpec(aircraftId);

    // Fast Mode: lightweight single physics integration step per frame (less CPU overhead)
    if (fastMode) {
      this.accumDt = 0;
      return this.integrateFixedStep(
        state,
        inputs,
        autopilot,
        overhead,
        weather,
        flightPlan,
        sampledTerrainElevationM,
        isOverWater,
        crashDetectionEnabled,
        Math.min(clampedFrameDt, 1 / 30),
        spec,
        payloadKgOverride,
        true
      );
    }

    this.accumDt += clampedFrameDt;

    let touchdownEvent: LandingReport | null = null;
    let crashEvent: CrashReport | null = null;
    let gearMoving = false;
    let flapsMoving = false;

    let steps = 0;
    while (this.accumDt >= this.fixedDt && steps < 8) {
      this.accumDt -= this.fixedDt;
      steps++;
      const res = this.integrateFixedStep(
        state,
        inputs,
        autopilot,
        overhead,
        weather,
        flightPlan,
        sampledTerrainElevationM,
        isOverWater,
        crashDetectionEnabled,
        this.fixedDt,
        spec,
        payloadKgOverride,
        false
      );
      if (res.touchdownEvent) touchdownEvent = res.touchdownEvent;
      if (res.crashEvent) {
        crashEvent = res.crashEvent;
        break;
      }
      if (res.gearMoving) gearMoving = true;
      if (res.flapsMoving) flapsMoving = true;
    }

    return {
      touchdownEvent,
      crashEvent,
      gearMoving,
      flapsMoving,
    };
  }

  private integrateFixedStep(
    state: FlightState,
    inputs: ControlInputs,
    autopilot: AutopilotState,
    overhead: OverheadSystemsState,
    weather: WeatherState,
    flightPlan: FlightPlan | null,
    sampledTerrainElevationM: number,
    isOverWater: boolean,
    crashDetectionEnabled: boolean,
    dt: number,
    spec: AircraftPhysicsSpec,
    payloadKgOverride?: number,
    fastMode = false
  ): PhysicsStepResult {
    this.turbulenceTime += dt;
    state.overWater = isOverWater;

    // 1. Update aircraft systems (A380 uses 5000 PSI hydraulics; 737/A320 use 3000 PSI)
    const eng1Active = overhead.engine1Running && overhead.fuelPumpLeft && state.fuelKg > 1;
    const eng2Active = overhead.engine2Running && overhead.fuelPumpRight && state.fuelKg > 1;

    const nomHydPsi = spec.id === 'a380' ? 5000 : spec.id === 'concorde' ? 4000 : 3000;
    const targetHydA = overhead.hydElecA || eng1Active ? nomHydPsi : 120;
    const targetHydB = overhead.hydElecB || eng2Active ? nomHydPsi : 120;
    state.hydPressurePsiA = THREE.MathUtils.damp(state.hydPressurePsiA, targetHydA, 3, dt);
    state.hydPressurePsiB = THREE.MathUtils.damp(state.hydPressurePsiB, targetHydB, 3, dt);
    const hydFactor = THREE.MathUtils.clamp(
      Math.max(state.hydPressurePsiA, state.hydPressurePsiB) / nomHydPsi,
      0.22,
      1.0
    );

    state.busVoltageDc =
      (overhead.gen1 && eng1Active) || (overhead.gen2 && eng2Active) || overhead.apuMaster
        ? 28.2
        : overhead.batteryMaster
        ? 24.4
        : 0;

    const altFt = state.altitudeMeters * METERS_TO_FEET;
    state.cabinAltitudeFt = THREE.MathUtils.damp(
      state.cabinAltitudeFt,
      Math.min(spec.id === 'a380' ? 6000 : 7800, altFt * 0.2),
      1.2,
      dt
    );
    state.cabinDiffPsi = THREE.MathUtils.clamp(
      (altFt - state.cabinAltitudeFt) * 0.00024,
      0,
      8.65
    );

    // Post-landing rollout & ground-lock automation:
    // Once landed, rapidly cut thrust to 0, extend flaps to MAX (40°), apply full braking, and prevent takeoff
    if (state.landingLocked) {
      inputs.throttle = Math.max(0, inputs.throttle - dt * 1.45);
      inputs.flapsIndex = FLAP_DETENTS.length - 1;
      inputs.gearDown = true;
      inputs.reverseThrust = false;
      inputs.brakes = 1.0;
      if (Math.hypot(state.vx, state.vz) * MS_TO_KNOTS < 1.8) {
        inputs.parkingBrake = true;
      }
    }

    // 2. Mechanical Actuators (Gear, Flaps, Spoilers, Reversers)
    const targetGear = inputs.gearDown ? 1 : 0;
    const prevGear = state.gearDeploy;
    if (state.onGround && targetGear === 0) {
      state.gearDeploy = 1;
    } else {
      const gearRate = (spec.id === 'a380' ? 0.13 : 0.22) * hydFactor;
      if (state.gearDeploy < targetGear)
        state.gearDeploy = Math.min(targetGear, state.gearDeploy + gearRate * dt);
      else if (state.gearDeploy > targetGear)
        state.gearDeploy = Math.max(targetGear, state.gearDeploy - gearRate * dt);
    }
    const gearMoving = Math.abs(state.gearDeploy - prevGear) > 0.0001;

    const targetFlap =
      FLAP_DETENTS[Math.max(0, Math.min(FLAP_DETENTS.length - 1, inputs.flapsIndex))];
    state.targetFlapsDeg = targetFlap;
    const prevFlap = state.flapsDeg;
    const flapRate = (state.landingLocked ? 24.0 : spec.id === 'a380' ? 3.8 : 5.5) * hydFactor;
    if (state.flapsDeg < targetFlap)
      state.flapsDeg = Math.min(targetFlap, state.flapsDeg + flapRate * dt);
    else if (state.flapsDeg > targetFlap)
      state.flapsDeg = Math.max(targetFlap, state.flapsDeg - flapRate * dt);
    const flapsMoving = Math.abs(state.flapsDeg - prevFlap) > 0.0005;

    // Spoilers removed per user request
    state.spoilersDeploy = 0;

    const canReverse =
      !state.landingLocked && state.onGround && inputs.reverseThrust && (eng1Active || eng2Active);
    state.reverserDeploy = THREE.MathUtils.damp(state.reverserDeploy, canReverse ? 1 : 0, 4.5, dt);

    // 3. Flight Director & Autopilot Guidance (with manual pitch trim offset)
    const trimBias = THREE.MathUtils.clamp((state.pitchTrimDeg - 4.2) * 0.045, -0.35, 0.35);
    let pitchCmd = state.landingLocked
      ? 0
      : THREE.MathUtils.clamp(inputs.pitch + (autopilot.engaged ? 0 : trimBias), -1, 1);
    let rollCmd = state.landingLocked ? 0 : inputs.roll;
    const yawCmd = state.landingLocked && Math.hypot(state.vx, state.vz) < 2.0 ? 0 : inputs.yaw;
    let throttleCmd = state.landingLocked ? inputs.throttle : inputs.throttle;

    let desiredHdgDeg = autopilot.targetHeadingDeg;
    if (flightPlan && flightPlan.waypoints.length > 0) {
      const idx = Math.min(flightPlan.activeWaypointIndex, flightPlan.waypoints.length - 1);
      const wpt = flightPlan.waypoints[idx];
      const dNm = haversineNm(state.lat, state.lon, wpt.lat, wpt.lon);
      if (dNm < 2.5 && idx < flightPlan.waypoints.length - 1) {
        flightPlan.activeWaypointIndex = idx + 1;
      }
      const activeWpt =
        flightPlan.waypoints[
          Math.min(flightPlan.activeWaypointIndex, flightPlan.waypoints.length - 1)
        ];
      if (autopilot.lnav) {
        desiredHdgDeg = initialBearingDeg(state.lat, state.lon, activeWpt.lat, activeWpt.lon);
      }
    }

    const hdgErrRad = normalizeAngleDiff((desiredHdgDeg * Math.PI) / 180, state.headingRad);
    const maxApBank = spec.id === 'a380' ? 0.36 : 0.44;
    const targetBankRad = THREE.MathUtils.clamp(hdgErrRad * 1.45, -maxApBank, maxApBank);
    state.fdRollDeg = THREE.MathUtils.radToDeg(targetBankRad);

    const altErrFt = autopilot.targetAltitudeFt - altFt;
    const maxApClimbFpm =
      spec.id === 'c172'
        ? 680
        : spec.id === 'es30'
        ? 1150
        : spec.id === 'atr72'
        ? 1350
        : spec.id === 'kingair350'
        ? 1650
        : 2400;
    const maxApDescFpm = spec.id === 'c172' ? -900 : spec.id === 'es30' ? -1400 : -2200;
    const desiredVsFpm = autopilot.vsHold
      ? THREE.MathUtils.clamp(autopilot.targetVsFpm, maxApDescFpm, maxApClimbFpm)
      : THREE.MathUtils.clamp(altErrFt * 1.9, maxApDescFpm, maxApClimbFpm);
    const vsErrFpm = desiredVsFpm - state.verticalSpeedFpm;
    const maxApPitchUp =
      spec.id === 'c172'
        ? 0.135
        : spec.id === 'es30' || spec.id === 'atr72' || spec.id === 'kingair350'
        ? 0.17
        : 0.24;
    const targetPitchRad = state.onGround
      ? spec.id === 'c172'
        ? 0.11
        : 0.14
      : THREE.MathUtils.clamp(0.032 + vsErrFpm * 0.00008, -0.14, maxApPitchUp);
    state.fdPitchDeg = THREE.MathUtils.radToDeg(targetPitchRad);

    if (autopilot.engaged && !state.onGround) {
      if (autopilot.headingHold || autopilot.lnav) {
        const bankErr = targetBankRad - state.rollRad;
        rollCmd = THREE.MathUtils.clamp(bankErr * 2.4 - state.rollRate * 0.55, -1, 1);
      }
      if (autopilot.altitudeHold || autopilot.vsHold) {
        const pitchErr = targetPitchRad - state.pitchRad;
        pitchCmd = THREE.MathUtils.clamp(pitchErr * 3.1 - state.pitchRate * 0.65, -1, 1);
      }
      if (autopilot.speedHold) {
        const spdErr = autopilot.targetSpeedKt - state.iasKt;
        throttleCmd = THREE.MathUtils.clamp(
          inputs.throttle + spdErr * 0.012 * dt * 60,
          0.04,
          1.0
        );
        inputs.throttle = throttleCmd;
      }
    }

    // Actuator response speed (A380 massive control surfaces move with slightly heavier hydraulic lag)
    const actuatorSpeed = spec.id === 'a380' ? 7.5 : 12.0;
    state.elevatorDeflect = THREE.MathUtils.damp(
      state.elevatorDeflect,
      pitchCmd * hydFactor,
      actuatorSpeed,
      dt
    );
    state.aileronDeflect = THREE.MathUtils.damp(
      state.aileronDeflect,
      rollCmd * hydFactor,
      actuatorSpeed,
      dt
    );
    state.rudderDeflect = THREE.MathUtils.damp(
      state.rudderDeflect,
      yawCmd * hydFactor,
      actuatorSpeed,
      dt
    );

    // 4. Turbofan Spool Inertia & Fuel Consumption (Per-Aircraft Engine Spool!)
    const effectiveThrottle = canReverse ? Math.max(0.68, throttleCmd) : throttleCmd;
    const idleN1Base = state.landingLocked ? 14.0 : 20.5;
    const targetN1Left = eng1Active ? idleN1Base + effectiveThrottle * (100 - idleN1Base) : 0;
    const targetN1Right = eng2Active ? idleN1Base + effectiveThrottle * (100 - idleN1Base) : 0;

    const downRate = state.landingLocked ? spec.spoolDownRate * 3.4 : spec.spoolDownRate;
    const spoolRateL = targetN1Left > state.n1Left ? spec.spoolUpRate : downRate;
    const spoolRateR =
      targetN1Right > state.n1Right ? spec.spoolUpRate * 0.98 : downRate * 0.98;
    state.n1Left +=
      Math.sign(targetN1Left - state.n1Left) *
      Math.min(Math.abs(targetN1Left - state.n1Left), spoolRateL * dt);
    state.n1Right +=
      Math.sign(targetN1Right - state.n1Right) *
      Math.min(Math.abs(targetN1Right - state.n1Right), spoolRateR * dt);

    const n1FracL = Math.max(0, state.n1Left - 20) / 80;
    const n1FracR = Math.max(0, state.n1Right - 20) / 80;
    const avgN1Frac = (n1FracL + n1FracR) * 0.5;

    state.egtC = THREE.MathUtils.damp(
      state.egtC,
      (eng1Active || eng2Active ? 395 : 45) + avgN1Frac * (spec.id === 'a380' ? 465 : 495),
      1.6,
      dt
    );

    if (eng1Active || eng2Active) {
      const activeCount = (eng1Active ? 0.5 : 0) + (eng2Active ? 0.5 : 0);
      const idleBurnFloor = Math.max(0.002, spec.maxFuelBurnKgPerSec * 0.1);
      const burnRate =
        (idleBurnFloor + avgN1Frac * avgN1Frac * spec.maxFuelBurnKgPerSec) * activeCount;
      state.fuelKg = Math.max(0, state.fuelKg - burnRate * dt);
    }

    state.maxFuelKg = spec.maxFuelKg;
    // Clamp payload strictly to the active aircraft's physical payload envelope so a heavy airliner's
    // passenger/cargo load can NEVER overload a Cessna 172, ES-30, King Air, Learjet, or ATR 72!
    const maxAllowedPayloadKg = Math.max(80, spec.payloadKg * 1.35);
    const activePayloadKg =
      typeof payloadKgOverride === 'number' && Number.isFinite(payloadKgOverride)
        ? THREE.MathUtils.clamp(payloadKgOverride, 0, maxAllowedPayloadKg)
        : spec.payloadKg;
    state.totalMassKg = spec.emptyMassKg + activePayloadKg + state.fuelKg;
    state.cgPercentMac =
      (spec.id === 'a380' ? 28.5 : 19.5) +
      (state.fuelKg / spec.maxFuelKg) * 4.2 +
      (activePayloadKg / Math.max(1, spec.payloadKg)) * 1.4;

    // Takeoff V-speeds dynamically scaled for current aircraft & gross weight
    const massRatio = state.totalMassKg / spec.refMassKg;
    const flapSpeedReduction = Math.min(14, state.flapsDeg * 0.45);
    state.v1Kt = Math.round(spec.v1BaseKt * Math.sqrt(massRatio) - flapSpeedReduction);
    state.vRotateKt = Math.round(spec.vRotateBaseKt * Math.sqrt(massRatio) - flapSpeedReduction);
    state.v2Kt = Math.round(spec.v2BaseKt * Math.sqrt(massRatio) - flapSpeedReduction);

    state.takeoffConfigWarning =
      state.onGround &&
      inputs.throttle > 0.58 &&
      (state.flapsDeg < 0.8 || state.spoilersDeploy > 0.2 || inputs.parkingBrake);

    // 5. Atmosphere, Wind, Crosswind & Turbulence (Heavy A380 is much less buffeted by turbulence!)
    const tempOffsetC = weather.temperatureC - 15;
    const rho = airDensityAtAltitude(state.altitudeMeters, tempOffsetC);
    const rhoRatio = rho / 1.225;
    const speedOfSound = speedOfSoundAtAltitude(state.altitudeMeters, tempOffsetC);

    const windFlowRad = ((weather.windDirectionDeg + 180) * Math.PI) / 180;
    const windMs = weather.windSpeedKt * KNOTS_TO_MS * (state.onGround ? 0.65 : 1.0);
    // Weight-dependent air instability: light aircraft (C172, CyberFly, King Air, Learjet) buffet much more than heavy jets (787, A380)!
    const refMass = spec.refMassKg;
    const weightInstability =
      refMass <= 2000
        ? 1.55
        : refMass <= 10000
        ? 1.18
        : refMass <= 25000
        ? 0.86
        : refMass <= 85000
        ? 0.54
        : refMass <= 250000
        ? 0.34
        : 0.24;
    const airGustLevel = weather.airGusts ?? 0.45;
    const turbMassScale = weightInstability;

    // Takeoff-only 20-second climb window tracking
    if (state.onGround) {
      if (inputs.throttle > 0.52 && state.groundSpeedKt > 18) {
        this.hadTakeoffRoll = true;
      }
      this.takeoffClimbTimer = -1;
    } else if (this.hadTakeoffRoll && this.takeoffClimbTimer < 0) {
      // Just lifted off on takeoff! Start the 20-second takeoff climb timer.
      this.takeoffClimbTimer = 0;
      this.hadTakeoffRoll = false;
    } else if (this.takeoffClimbTimer >= 0 && this.takeoffClimbTimer < 20) {
      this.takeoffClimbTimer += dt;
      if (this.takeoffClimbTimer >= 20) {
        this.takeoffClimbTimer = 20;
      }
    }

    const isTakeoffRollNow = state.onGround && inputs.throttle > 0.58 && state.groundSpeedKt > 22;
    const isClimbingNow = !state.onGround && (state.vy > 0.5 || state.pitchRad > 0.035 || this.takeoffClimbTimer < 3.0);
    const inFirst20sTakeoffClimb =
      this.takeoffClimbTimer >= 0 && this.takeoffClimbTimer < 20 && isClimbingNow;
    const takeoffEnvelope = isTakeoffRollNow
      ? THREE.MathUtils.clamp((state.groundSpeedKt - 22) / Math.max(25, spec.vRotateBaseKt - 22), 0.15, 0.9)
      : inFirst20sTakeoffClimb
      ? 1 - Math.pow(this.takeoffClimbTimer / 20, 1.8)
      : 0;

    // Effective air instability gust factor (active during takeoff climb & general flight when airGusts > 0, zeroed in Fast Mode)
    const effectiveGust = fastMode ? 0 : airGustLevel * (inFirst20sTakeoffClimb ? 1.45 : 0.45);
    const turbAmp =
      (weather.turbulence * (state.onGround ? 0.35 : 4.8) + effectiveGust * (state.onGround ? 0.25 : 4.2)) *
      turbMassScale;
    const turbX = fastMode
      ? 0
      : Math.sin(this.turbulenceTime * 2.1) * Math.cos(this.turbulenceTime * 0.95) * turbAmp;
    const turbY = fastMode
      ? 0
      : (Math.sin(this.turbulenceTime * 3.1 + 1.1) + 0.45 * Math.sin(this.turbulenceTime * 7.4)) * turbAmp * 0.55;
    const turbZ = fastMode ? 0 : Math.cos(this.turbulenceTime * 1.65 + 2.4) * turbAmp;

    _windWorld.set(
      Math.sin(windFlowRad) * windMs + turbX,
      turbY,
      -Math.cos(windFlowRad) * windMs + turbZ
    );

    getAircraftQuaternion(state.headingRad, state.pitchRad, state.rollRad, _quat);
    _invQuat.copy(_quat).invert();

    _forwardWorld.set(0, 0, -1).applyQuaternion(_quat);
    _upWorld.set(0, 1, 0).applyQuaternion(_quat);
    _rightWorld.set(1, 0, 0).applyQuaternion(_quat);

    _velWorld.set(state.vx, state.vy, state.vz);
    _airVelWorld.copy(_velWorld).sub(_windWorld);
    _airVelBody.copy(_airVelWorld).applyQuaternion(_invQuat);

    const forwardAirMs = -_airVelBody.z;
    const totalAirSpeedMs = _airVelBody.length();
    const groundSpeedMs = Math.hypot(state.vx, state.vz);

    const alphaRad =
      totalAirSpeedMs > 6
        ? Math.atan2(-_airVelBody.y, Math.max(6, Math.abs(forwardAirMs)))
        : 0;
    const betaRad =
      totalAirSpeedMs > 6
        ? Math.atan2(_airVelBody.x, Math.max(6, Math.abs(forwardAirMs)))
        : 0;

    const aoaDeg = THREE.MathUtils.radToDeg(alphaRad);
    const sideslipDeg = THREE.MathUtils.radToDeg(betaRad);

    // 6. Aerodynamic Lift, Induced Drag, Parasite Drag & Side Force
    // Real jet airliners deploy leading-edge slats + Fowler slotted flaps (non-linear lift gain at 5°/15°)
    const flapFrac = THREE.MathUtils.clamp(state.flapsDeg / 40, 0, 1);
    const flapLiftCurve = flapFrac > 0 ? Math.pow(flapFrac, 0.52) : 0;
    const qDyn = 0.5 * rho * totalAirSpeedMs * totalAirSpeedMs;

    const iasKt = Math.max(0, forwardAirMs * Math.sqrt(rhoRatio) * MS_TO_KNOTS);
    const mach = totalAirSpeedMs / speedOfSound;

    const isConcorde = spec.id === 'concorde';
    // Realistic dynamic stall speed (clean vs flaps, scaled by gross weight)
    const baseCleanStallKt =
      spec.id === 'concorde'
        ? 142
        : spec.id === 'a380'
        ? 148
        : spec.id === 'b787_9'
        ? 142
        : spec.id === 'a320'
        ? 134
        : spec.id === 'b737_700'
        ? 130
        : spec.id === 'b737_max8'
        ? 139
        : spec.id === 'learjet45'
        ? 92
        : spec.id === 'kingair350'
        ? 70
        : spec.id === 'atr72'
        ? 70
        : spec.id === 'es30'
        ? 58
        : spec.id === 'c172'
        ? 36
        : 138;
    const vStallKt =
      (baseCleanStallKt - flapLiftCurve * (spec.id === 'c172' ? 8 : spec.id === 'es30' ? 14 : 24)) *
      Math.sqrt(Math.max(0.75, massRatio));

    // Low-thrust (< 40%) insufficient energy condition when airborne
    const lowThrustDeficit =
      !state.onGround && inputs.throttle < 0.4
        ? THREE.MathUtils.clamp((0.4 - inputs.throttle) / 0.4, 0, 1)
        : 0;

    const stallAngleDeg = (isConcorde ? 22.5 : spec.id === 'a380' ? 18.0 : 17.5) - flapFrac * 2.0;
    const cl0 = spec.cl0Base + flapLiftCurve * spec.clFlapBonus;
    const clAlphaPerDeg =
      isConcorde
        ? 0.088
        : spec.id === 'a380'
        ? 0.108
        : spec.id === 'a320'
        ? 0.106
        : spec.id === 'atr72' || spec.id === 'es30'
        ? 0.112
        : 0.105;
    const clMax = cl0 + stallAngleDeg * clAlphaPerDeg;
    let cl = cl0 + aoaDeg * clAlphaPerDeg;

    // Trigger genuine aerodynamic stall on:
    //  1) High AoA exceeding critical stall angle
    //  2) Low indicated airspeed below aircraft's stall speed (vStallKt)
    //  3) Thrust lowered below 40% while airborne above 150 ft AGL without diving to hold airspeed
    const highAoaStall = !state.onGround && totalAirSpeedMs > 18 && aoaDeg > stallAngleDeg;
    const lowSpeedStall = !state.onGround && totalAirSpeedMs > 12 && iasKt < vStallKt;
    const lowThrustStall =
      !state.onGround &&
      state.aglMeters > 45 &&
      lowThrustDeficit > 0 &&
      iasKt < vStallKt + 18 * lowThrustDeficit + 6 &&
      state.pitchRad > -0.075;

    let stalling = false;
    let stallSeverity = 0;
    if (highAoaStall || lowSpeedStall || lowThrustStall) {
      stalling = true;
      const aoaSev = highAoaStall ? THREE.MathUtils.clamp((aoaDeg - stallAngleDeg) / 10, 0.25, 1) : 0;
      const spdSev = lowSpeedStall
        ? THREE.MathUtils.clamp((vStallKt - iasKt) / 28, 0.3, 1)
        : 0;
      const thrSev = lowThrustStall ? THREE.MathUtils.clamp(lowThrustDeficit * 0.85, 0.3, 0.9) : 0;
      stallSeverity = Math.max(aoaSev, spdSev, thrSev);

      // Post-stall wing flow separation causes real lift loss & sink rate
      if (highAoaStall) {
        const excessDeg = aoaDeg - stallAngleDeg;
        cl = Math.max(0.38, clMax * Math.exp(-excessDeg * 0.068));
      } else {
        cl *= 1 - THREE.MathUtils.clamp(0.32 + stallSeverity * 0.32, 0.32, 0.64);
      }
    } else if (aoaDeg < -12) {
      cl = -0.65;
    }

    cl *= 1 - state.spoilersDeploy * 0.38;

    // Ground effect scales directly with each aircraft's true wingspan (35.8m vs 79.8m A380!)
    const groundEffect =
      state.aglMeters < spec.groundEffectSpanM
        ? 1 +
          spec.groundEffectStrength *
            Math.pow(1 - state.aglMeters / spec.groundEffectSpanM, 1.5)
        : 1.0;

    // Cap aerodynamic dynamic pressure used for lift/side-force on Concorde at hypersonic speeds
    // so flying at 10,000–100,000 KT remains rock-solid and smoothly controllable!
    const qLift = isConcorde ? Math.min(qDyn, 26000) : qDyn;
    const liftN = state.landingLocked ? 0 : qLift * spec.wingAreaM2 * cl * groundEffect;

    // Realistic drag + low-thrust (<40%) speed bleed drag + post-stall separation drag
    const cd0 =
      spec.cd0Base +
      flapFrac * flapFrac * 0.055 +
      state.gearDeploy * 0.019 +
      state.spoilersDeploy * 0.055 +
      Math.abs(betaRad) * 0.09 +
      (stalling ? 0.045 * stallSeverity : 0);
    const inducedDrag =
      (cl * cl) / (Math.PI * spec.aspectRatio * spec.oswaldEfficiency);
    const coreIdForAero = resolveCoreAircraftId(spec.id);
    const critMach =
      isConcorde || spec.mMax >= 1.5
        ? Math.max(2.25, spec.mMax)
        : coreIdForAero === 'a380'
        ? 0.84
        : coreIdForAero === 'atr72'
        ? 0.54
        : coreIdForAero === 'es30'
        ? 0.42
        : Math.max(0.78, spec.mMax - 0.04);
    const waveDrag = mach > critMach ? Math.pow(mach - critMach, 2) * 0.45 : 0;
    const cd = cd0 + inducedDrag + waveDrag;

    // When throttle is pulled below 40% in flight, windmilling fan drag + insufficient thrust
    // steadily bleeds off airspeed so the jet loses speed and approaches a stall (scaled gently for small props!)
    const isLightProp =
      coreIdForAero === 'c172' ||
      coreIdForAero === 'es30' ||
      coreIdForAero === 'atr72' ||
      coreIdForAero === 'kingair350';
    const bleedScale = coreIdForAero === 'c172' ? 0.25 : isLightProp ? 0.45 : 1.0;
    const bleedMinSpeedMs = Math.max(18, vStallKt * KNOTS_TO_MS * 0.92);
    const lowThrustBleedAccelMs2 =
      lowThrustDeficit > 0 && forwardAirMs > bleedMinSpeedMs
        ? (1.15 + lowThrustDeficit * 2.45) *
          bleedScale *
          THREE.MathUtils.clamp((forwardAirMs - bleedMinSpeedMs * 0.85) / 55, 0.3, 1.3)
        : 0;
    const lowThrustBleedDragN = state.totalMassKg * lowThrustBleedAccelMs2;

    // Natural cruise speed ceiling drag for light prop/turboprop/electric aircraft so they have strong
    // takeoff & climb thrust while still cruising realistically slow near their rated cruise/VMO speeds!
    const propSpeedCeilingDragN =
      isLightProp && iasKt > spec.vMaxKt * 0.82
        ? state.totalMassKg *
          Math.pow((iasKt - spec.vMaxKt * 0.82) / Math.max(12, spec.vMaxKt * 0.18), 2) *
          2.8
        : 0;

    let dragN =
      (isConcorde ? Math.min(qDyn, 28000) : qDyn) * spec.wingAreaM2 * cd +
      lowThrustBleedDragN +
      propSpeedCeilingDragN;

    // Strong aerodynamic side-force damping prevents lateral skidding in crosswinds and turns
    const cyBeta = -1.18 * betaRad + 0.16 * state.rudderDeflect;
    const sideForceN = qLift * spec.wingAreaM2 * cyBeta;

    // Engine Thrust (Propeller low-speed static thrust boost for C172/ES30/ATR72/KingAir350 so takeoff
    // roll & climb are brisk and crisp, tapering smoothly at cruise so small planes stay realistically slow!)
    const altitudeThrustFactor = isConcorde
      ? Math.max(0.55, Math.pow(rhoRatio, 0.35))
      : Math.pow(rhoRatio, 0.72);
    const halfMaxN = spec.maxThrustN * 0.5;
    const halfIdleN = spec.idleThrustN * 0.5;
    const thrustExpL = isLightProp ? 1.05 : n1FracL < 0.4 ? 1.55 : 1.25;
    const thrustExpR = isLightProp ? 1.05 : n1FracR < 0.4 ? 1.55 : 1.25;

    const propStaticBoost = isLightProp
      ? 1.0 +
        (spec.id === 'c172' ? 0.55 : 0.36) *
          THREE.MathUtils.clamp(1 - iasKt / Math.max(60, spec.vMaxKt * 0.78), 0, 1)
      : 1.0;

    const thrustLeftN = eng1Active
      ? (halfIdleN * (state.onGround ? 1 : 0.45) +
          Math.pow(n1FracL, thrustExpL) * (halfMaxN - halfIdleN)) *
        altitudeThrustFactor *
        propStaticBoost
      : 0;
    const thrustRightN = eng2Active
      ? (halfIdleN * (state.onGround ? 1 : 0.45) +
          Math.pow(n1FracR, thrustExpR) * (halfMaxN - halfIdleN)) *
        altitudeThrustFactor *
        propStaticBoost
      : 0;

    let totalThrustN = thrustLeftN + thrustRightN;

    // Concorde Supersonic Olympus 593 Afterburner (smoothly accelerates up to Mach 2.25 / 1,350 KT!)
    // Faster than every other airliner (~4x speed) while keeping 3D terrain & Google Earth streaming razor-sharp.
    if (isConcorde && !state.onGround && !state.landingLocked && (eng1Active || eng2Active)) {
      const avgThr = Math.max(throttleCmd, (n1FracL + n1FracR) * 0.5);
      if (avgThr > 0.66 && state.aglMeters > 12 && !autopilot.speedHold) {
        const reheatFrac = THREE.MathUtils.clamp((avgThr - 0.66) / 0.34, 0, 1);
        const targetSuperKt = 380 + 970 * Math.pow(reheatFrac, 1.15); // 380 KT → 1,350 KT (Mach 2.25)
        const targetSuperMs = targetSuperKt * KNOTS_TO_MS;
        const speedDeficitMs = targetSuperMs - forwardAirMs;
        if (speedDeficitMs > 0) {
          const desiredAccel = THREE.MathUtils.clamp(
            14 + reheatFrac * 24 + speedDeficitMs * 0.14,
            10,
            Math.min(48, speedDeficitMs * 0.9)
          );
          totalThrustN += state.totalMassKg * desiredAccel;
        } else {
          dragN += state.totalMassKg * Math.min(28, -speedDeficitMs * 0.35);
        }
      } else if (forwardAirMs > 220) {
        // Smooth supersonic aero-braking when pulling throttle back for subsonic approach & landing
        const brakeRate = THREE.MathUtils.clamp(
          (forwardAirMs - 195) * (0.12 + (1 - Math.min(1, avgThr)) * 0.24),
          6,
          44
        );
        dragN += state.totalMassKg * brakeRate;
      }
    } else if (isConcorde && state.onGround && !state.landingLocked && throttleCmd > 0.75) {
      // Punchy Olympus Reheat takeoff roll acceleration on runway
      totalThrustN *= 1.38;
    }

    if (state.landingLocked) {
      // Thrust rapidly drops to zero with throttle cut (zero idle forward creep!)
      totalThrustN = inputs.throttle > 0.01 ? totalThrustN * Math.pow(inputs.throttle, 1.8) : 0;
    } else if (state.onGround && inputs.brakes >= 0.95 && inputs.throttle < 0.12) {
      // Prevent idle engine creep from fighting Spacebar hard braking
      totalThrustN *= 0.15;
    } else if (state.reverserDeploy > 0.25 && state.onGround) {
      totalThrustN = -totalThrustN * spec.reverseThrustFactor * state.reverserDeploy;
    }

    const sinA = Math.sin(alphaRad);
    const cosA = Math.cos(alphaRad);
    const fxBody = sideForceN;
    const fyBody = liftN * cosA + dragN * sinA;
    const fzBody = -totalThrustN + dragN * cosA - liftN * sinA;

    _forceBody.set(fxBody, fyBody, fzBody);
    _forceWorld.copy(_forceBody).applyQuaternion(_quat);

    const weightN = state.totalMassKg * 9.80665;
    _forceWorld.y -= weightN;

    // 7. Runway Collision, Airport Elevation Datum & Multi-Strut Landing Gear Physics
    const contact = evaluateRunwayCollision(
      state.lat,
      state.lon,
      state.headingRad,
      sampledTerrainElevationM
    );

    state.onRunway = contact.onRunway;
    state.onTaxiwayOrApron = contact.onTaxiwayOrApron;
    state.groundElevationMeters = contact.surfaceElevationMeters;
    state.runwayRemainingMeters = contact.runwayRemainingMeters;
    state.activeRunwayIdent = contact.activeRunwayIdent;

    // Sample terrain flatness & straight heading over the last ~1.5s to distinguish flat clear roads
    // and uncharted local airports from steep hills, cliffs, or buildings.
    this.terrainSampleTimer += dt;
    if (this.terrainSampleTimer >= 0.12) {
      this.terrainSampleTimer = 0;
      this.recentTerrainElevs.push(sampledTerrainElevationM);
      if (this.recentTerrainElevs.length > 14) this.recentTerrainElevs.shift();
      this.recentHeadingsRad.push(state.headingRad);
      if (this.recentHeadingsRad.length > 14) this.recentHeadingsRad.shift();
    }

    let elevSpanM = 0;
    let maxStepJumpM = 0;
    if (this.recentTerrainElevs.length >= 2) {
      let minE = this.recentTerrainElevs[0];
      let maxE = this.recentTerrainElevs[0];
      for (let i = 1; i < this.recentTerrainElevs.length; i++) {
        const e = this.recentTerrainElevs[i];
        if (e < minE) minE = e;
        if (e > maxE) maxE = e;
        const jump = Math.abs(e - this.recentTerrainElevs[i - 1]);
        if (jump > maxStepJumpM) maxStepJumpM = jump;
      }
      elevSpanM = maxE - minE;
    }

    let headingDriftDeg = 0;
    if (this.recentHeadingsRad.length >= 2) {
      const firstH = this.recentHeadingsRad[0];
      for (let i = 1; i < this.recentHeadingsRad.length; i++) {
        const d = Math.abs(THREE.MathUtils.radToDeg(normalizeAngleDiff(this.recentHeadingsRad[i], firstH)));
        if (d > headingDriftDeg) headingDriftDeg = d;
      }
    }

    // Straight unobstructed road or uncharted local runway has flat smooth elevation (< 7.5m span, no abrupt > 4.2m building/cliff spike)
    // and straight heading track (< 16 deg drift over final approach/rollout).
    const terrainFlatAndClear = elevSpanM <= 7.5 && maxStepJumpM <= 4.2;
    const straightTrackHeld = headingDriftDeg <= 16.0;

    const wasOnGround = state.onGround;
    const gearResult = computeLandingGearPhysics(
      state,
      contact,
      spec.gearHeightM,
      spec.bellyHeightM,
      inputs.brakes,
      inputs.parkingBrake,
      _rightWorld,
      _forceWorld,
      this.wasAirborneSec,
      this.prevVy,
      dt,
      terrainFlatAndClear,
      straightTrackHeld
    );

    state.onGround = gearResult.onGround;
    state.gearCompression = gearResult.gearCompression;
    state.noseGearCompression = gearResult.noseGearCompression;
    state.leftGearCompression = gearResult.leftGearCompression;
    state.rightGearCompression = gearResult.rightGearCompression;

    let touchdownEvent: LandingReport | null = null;
    let crashEvent: CrashReport | null = null;

    if (gearResult.onGround) {
      _forceWorld.x += gearResult.dragFrictionForceX;
      _forceWorld.z += gearResult.dragFrictionForceZ;

      if (crashDetectionEnabled && gearResult.exceededStructuralLimit && gearResult.crashReason) {
        crashEvent = {
          crashed: true,
          timestamp: Date.now(),
          cause: gearResult.crashReason,
          details: contact.onRunway
            ? `Hard impact on Runway ${contact.activeRunwayIdent || ''} at ${contact.airport?.icao || ''}`
            : state.overWater
            ? 'Impact with open water surface outside airport runway'
            : `Terrain collision ${contact.airport ? `near ${contact.airport.icao}` : 'in open terrain'}`,
          airspeedKt: Math.round(iasKt),
          groundSpeedKt: Math.round(groundSpeedMs * MS_TO_KNOTS),
          verticalSpeedFpm: -Math.round(gearResult.hardImpactFpm),
          altitudeFt: Math.round(state.altitudeMeters * METERS_TO_FEET),
          aglFt: 0,
          pitchDeg: Number(THREE.MathUtils.radToDeg(state.pitchRad).toFixed(1)),
          rollDeg: Number(THREE.MathUtils.radToDeg(state.rollRad).toFixed(1)),
          gForce: Number((1 + gearResult.hardImpactFpm / 340).toFixed(2)),
          lat: state.lat,
          lon: state.lon,
          nearestAirportIcao: state.nearestAirportIcao,
        };
        return {
          touchdownEvent: null,
          crashEvent,
          gearMoving,
          flapsMoving,
        };
      }

      if (!wasOnGround && this.wasAirborneSec >= 1.8) {
        const tdFpm = Math.round(gearResult.hardImpactFpm);
        const gForce = Number((1 + Math.min(3.5, tdFpm / 450)).toFixed(2));
        const alignDeg = Number(
          (contact.inAirportPerimeter ? contact.alignmentDeg : Math.min(headingDriftDeg, 12)).toFixed(1)
        );
        const tdSpd = Math.round(iasKt);
        const bankAbsDeg = Math.abs(THREE.MathUtils.radToDeg(state.rollRad));
        const pitchDeg = THREE.MathUtils.radToDeg(state.pitchRad);

        // Classify landing site: known runway, known airport apron, uncharted local airport, or straight emergency road!
        const isOffDatabaseAccepted = !contact.inAirportPerimeter && !state.overWater && terrainFlatAndClear;
        const isUltraFlatLocalStrip = isOffDatabaseAccepted && elevSpanM <= 2.2 && state.gearDeploy > 0.7;
        const landingSiteType: LandingReport['landingSiteType'] = contact.onRunway
          ? 'runway'
          : contact.inAirportPerimeter
          ? 'airport'
          : isUltraFlatLocalStrip
          ? 'local_airport'
          : 'emergency_road';
        const landingSiteLabel =
          landingSiteType === 'runway'
            ? `${contact.airport?.icao || 'AIRPORT'} RWY ${contact.activeRunwayIdent || ''}`.trim()
            : landingSiteType === 'airport'
            ? `${contact.airport?.icao || 'AIRPORT'} Apron / Taxiway`
            : landingSiteType === 'local_airport'
            ? 'Local Uncharted Airstrip / Runway (Accepted)'
            : 'Straight Clear Road — Emergency Landing Accepted';

        // Multi-factor 0-100 Landing Score:
        // 1) Touchdown vertical speed (up to 45 pts)
        let fpmPts = 45;
        if (tdFpm <= 110) fpmPts = 45;
        else if (tdFpm <= 220) fpmPts = 45 - (tdFpm - 110) * 0.06;
        else if (tdFpm <= 400) fpmPts = 38.4 - (tdFpm - 220) * 0.075;
        else if (tdFpm <= 750) fpmPts = 24.9 - (tdFpm - 400) * 0.045;
        else fpmPts = Math.max(2, 9 - (tdFpm - 750) * 0.01);

        // 2) Runway / straight-track alignment (up to 20 pts)
        const alignPts = Math.max(0, 20 - alignDeg * 0.9);

        // 3) Touchdown speed vs target Vref (up to 15 pts)
        const targetVrefKt = Math.max(55, spec.vRotateBaseKt * 0.96);
        const spdDiff = Math.abs(tdSpd - targetVrefKt);
        const speedPts = Math.max(0, 15 - Math.max(0, spdDiff - 8) * 0.4);

        // 4) Stability — wings level & gentle nose-up flare (up to 10 pts)
        const bankPenalty = Math.max(0, bankAbsDeg - 1.5) * 1.4;
        const pitchPenalty = pitchDeg < -1.0 ? Math.abs(pitchDeg) * 2.2 : Math.max(0, pitchDeg - 12) * 1.2;
        const stabilityPts = Math.max(0, 10 - bankPenalty - pitchPenalty);

        // 5) Touchdown zone (up to 10 pts — uncharted local airstrips & clean emergency road landings earn 9/8 pts!)
        const zonePts = contact.onRunway
          ? 10
          : landingSiteType === 'local_airport'
          ? 9
          : landingSiteType === 'emergency_road'
          ? 8
          : contact.inAirportPerimeter
          ? 7
          : 4;

        let score = Math.round(fpmPts + alignPts + speedPts + stabilityPts + zonePts);
        if (!contact.inAirportPerimeter && !isOffDatabaseAccepted) score = Math.min(score, 52);
        score = Math.max(5, Math.min(100, score));

        const grade = getLandingGrade(score);
        let rating: LandingReport['rating'] = 'Smooth';
        if (score >= 95) rating = 'Butter';
        else if (score >= 80) rating = 'Smooth';
        else if (score >= 55) rating = 'Firm';
        else if (score >= 30) rating = 'Hard';
        else rating = 'Rough';

        touchdownEvent = {
          timestamp: Date.now(),
          touchdownFpm: tdFpm,
          touchdownSpeedKt: tdSpd,
          gForce,
          alignmentDeg: alignDeg,
          onRunway: contact.onRunway || contact.inAirportPerimeter || isOffDatabaseAccepted,
          airportIcao: contact.airport?.icao || (isUltraFlatLocalStrip ? 'LOCAL' : 'ROAD'),
          landingSiteType,
          landingSiteLabel,
          rating,
          grade,
          score,
          aircraftId: spec.id,
          flightDurationSec: Math.round(state.flightTimeSec),
        };

        // Activate post-landing rollout lock: rapidly drop thrust, deploy MAX flaps, stop aircraft, prevent takeoff
        state.landingLocked = true;
        inputs.flapsIndex = FLAP_DETENTS.length - 1;
        inputs.reverseThrust = false;
        inputs.gearDown = true;
        inputs.brakes = 1.0;
      }

      const wheelClearanceM = state.gearDeploy > 0.5 ? spec.gearHeightM : spec.bellyHeightM;
      // Only lock altitude to runway surface when weight rests on the gear (_forceWorld.y <= 0),
      // OR unconditionally when landingLocked is active so the plane physically cannot lift off.
      if (state.landingLocked || _forceWorld.y <= 0) {
        if (state.landingLocked || state.vy < 0) state.vy = 0;
        state.altitudeMeters = contact.surfaceElevationMeters + wheelClearanceM;
      }

      if (
        (state.landingLocked && groundSpeedMs < 0.85) ||
        (inputs.parkingBrake && groundSpeedMs < 1.2) ||
        (groundSpeedMs < 0.15 && inputs.throttle < 0.05)
      ) {
        state.vx = 0;
        state.vz = 0;
        if (state.landingLocked) {
          inputs.parkingBrake = true;
        }
      }

      state.wheelSpinRad =
        (state.wheelSpinRad + (groundSpeedMs / spec.wheelRadiusM) * dt) % (Math.PI * 2);
      this.fbwHeldPitchRad = Math.max(0.11, state.pitchRad);
    } else {
      if (wasOnGround) {
        // Fresh liftoff: capture current climb pitch cleanly for Airbus FBW
        this.fbwHeldPitchRad = THREE.MathUtils.clamp(Math.max(state.pitchRad, 0.12), 0.06, 0.24);
      }
      this.wasAirborneSec += dt;
      if (state.gearDeploy > 0.5) {
        state.wheelSpinRad = (state.wheelSpinRad + 2.0 * dt) % (Math.PI * 2);
      }
    }

    // 8. Linear Velocity & Geodesic Integration
    const ax = _forceWorld.x / state.totalMassKg;
    const ay = _forceWorld.y / state.totalMassKg;
    const az = _forceWorld.z / state.totalMassKg;

    state.vx += ax * dt;
    state.vy += ay * dt;
    state.vz += az * dt;

    if (state.onGround && state.reverserDeploy > 0.2) {
      const fwdDot = state.vx * _forwardWorld.x + state.vz * _forwardWorld.z;
      if (fwdDot < 0) {
        state.vx = 0;
        state.vz = 0;
      }
    }

    const dx = state.vx * dt;
    const dy = state.vy * dt;
    const dz = state.vz * dt;

    const nextGeo = localMetersToLatLon(dx, dz, state.lat, state.lon);
    state.lat = THREE.MathUtils.clamp(nextGeo.lat, -84.5, 84.5);
    state.lon = ((nextGeo.lon + 540) % 360) - 180;
    const wheelClearanceM = state.gearDeploy > 0.5 ? spec.gearHeightM : spec.bellyHeightM;
    state.altitudeMeters = Math.max(
      contact.surfaceElevationMeters + wheelClearanceM,
      state.altitudeMeters + dy
    );

    // 9. Distinct Per-Aircraft Rotational Dynamics (scaled to each aircraft's real operating dynamic pressure!)
    const qRef = Math.max(
      360,
      0.5 * 1.225 * Math.pow(spec.vRotateBaseKt * KNOTS_TO_MS, 2) * 1.1
    );
    const qControl = THREE.MathUtils.clamp(qDyn / qRef, 0.0, 1.35);

    if (state.onGround) {
      if (state.landingLocked) {
        // Settle nose wheel smoothly onto the runway; rotation for takeoff is physically locked out
        state.pitchRate = 0;
        state.pitchRad = THREE.MathUtils.damp(state.pitchRad, 0, 5.5, dt);
        state.vy = 0;
      } else {
        const rotateSpanKt = Math.max(16, (spec.vRotateBaseKt - spec.rotateStartKt) * 1.15);
        const rotateAuthority = THREE.MathUtils.clamp(
          (iasKt - spec.rotateStartKt) / rotateSpanKt,
          0,
          1
        );
        const pitchMomentAccel =
          state.elevatorDeflect * spec.pitchAuthority * 0.72 * rotateAuthority -
          state.pitchRad * 3.2 * (1 - rotateAuthority * 0.65) -
          state.pitchRate * (spec.pitchDamping + 1.2);
        state.pitchRate += pitchMomentAccel * dt;
        state.pitchRad = THREE.MathUtils.clamp(
          state.pitchRad + state.pitchRate * dt,
          -0.015,
          spec.groundMaxRotateRad
        );
      }

      state.rollRate = THREE.MathUtils.damp(state.rollRate, 0, 12, dt);
      state.rollRad = THREE.MathUtils.damp(state.rollRad, 0, 10, dt);

      const nwsEffectiveness =
        THREE.MathUtils.clamp(groundSpeedMs / 2.2, 0, 1) *
        (1 - THREE.MathUtils.clamp((groundSpeedMs - 22) / 58, 0, 0.78));
      const aeroRudderGround =
        THREE.MathUtils.clamp(groundSpeedMs / 54, 0, 1) * spec.rudderAuthority * 0.78;
      const desiredYawRate =
        state.rudderDeflect * (spec.nwsAuthority * nwsEffectiveness + aeroRudderGround);

      const asymYaw = ((thrustLeftN - thrustRightN) / spec.maxThrustN) * 0.14;
      state.yawRate = THREE.MathUtils.damp(
        state.yawRate,
        desiredYawRate + asymYaw,
        spec.id === 'a380' ? 5.6 : 9.2,
        dt
      );
      state.headingRad = (state.headingRad + state.yawRate * dt + Math.PI * 2) % (Math.PI * 2);

      // Realistic rubber tire lateral grip keeps the plane tracking dead-straight down the runway centerline
      if (groundSpeedMs > 0.15) {
        const fwdX = Math.sin(state.headingRad);
        const fwdZ = -Math.cos(state.headingRad);
        const fwdSpeed = state.vx * fwdX + state.vz * fwdZ;
        const targetVx = fwdX * fwdSpeed;
        const targetVz = fwdZ * fwdSpeed;
        const gripAlpha = 1 - Math.exp(-11.5 * dt);
        state.vx = THREE.MathUtils.lerp(state.vx, targetVx, gripAlpha);
        state.vz = THREE.MathUtils.lerp(state.vz, targetVz, gripAlpha);
      }
    } else {
      const gustShakeFactor = fastMode
        ? 0
        : (weather.turbulence + airGustLevel * (inFirst20sTakeoffClimb ? 1.35 : 0.35)) * turbMassScale;
      const turbPitch =
        (Math.sin(this.turbulenceTime * 4.2) + 0.5 * Math.sin(this.turbulenceTime * 11.3)) *
        gustShakeFactor *
        0.028;
      const turbRoll =
        (Math.cos(this.turbulenceTime * 3.7) + 0.55 * Math.cos(this.turbulenceTime * 9.8)) *
        gustShakeFactor *
        0.052;

      // Exact 1G equilibrium AoA for current airspeed, air density, flaps & bank angle
      const cosBank = Math.max(0.45, Math.cos(state.rollRad));
      const requiredCl = THREE.MathUtils.clamp(
        weightN / Math.max(weightN * 0.25, qLift * spec.wingAreaM2 * cosBank * groundEffect),
        -0.2,
        clMax * 0.88
      );
      const eqAoaDeg = THREE.MathUtils.clamp(
        (requiredCl - cl0) / clAlphaPerDeg,
        -2.5,
        stallAngleDeg - 3.2
      );
      const flightPathRad =
        totalAirSpeedMs > 18
          ? Math.atan2(state.vy, Math.max(12, Math.hypot(state.vx, state.vz)))
          : 0;

      // UNRESTRICTED AEROBATIC & NOSEDIVE PITCH DYNAMICS (NO UP/DOWN BARRIER!)
      // Planes can pitch straight up (+90°), dive straight down (-90° vertical nosedive), or perform full 360° loops freely!
      let pitchRestore = 0;
      const bankCompRad = THREE.MathUtils.clamp((1 / cosBank - 1) * 0.12, 0, 0.065);
      const isSteepManeuver = Math.abs(state.pitchRad) > 0.38 || Math.abs(state.rollRad) > 0.85;

      if (Math.abs(state.elevatorDeflect) > 0.03) {
        // Pilot actively pitching up or down: ZERO artificial barrier or FBW wall fighting the stick!
        this.fbwHeldPitchRad = state.pitchRad;
      } else if (!isSteepManeuver) {
        // Gentle cruise trim stabilization ONLY when wings are near level and stick is released
        const levelTrimPitch = THREE.MathUtils.degToRad(eqAoaDeg);
        if (Math.abs(this.fbwHeldPitchRad) < 0.08 && Math.abs(flightPathRad) < 0.08) {
          this.fbwHeldPitchRad = THREE.MathUtils.damp(
            this.fbwHeldPitchRad,
            levelTrimPitch,
            0.85,
            dt
          );
        }
        const targetTrimPitch = this.fbwHeldPitchRad + bankCompRad * 0.65;
        pitchRestore = (targetTrimPitch - state.pitchRad) * (spec.fbwNormalLaw ? 2.4 : 1.75);
      }
      // Note: When in a steep dive or vertical climb (>22°), releasing the stick holds your attitude smoothly with NO snap-back!

      const stallBuffetPitch =
        stalling && !isSteepManeuver
          ? Math.sin(this.turbulenceTime * 23.0) * 0.12 * stallSeverity
          : 0;
      const stallBuffetRoll =
        stalling && !isSteepManeuver
          ? (Math.sin(this.turbulenceTime * 19.5) * 0.14 + 0.09 * Math.sin(this.turbulenceTime * 2.1)) *
            stallSeverity
          : 0;
      const stallNoseDrop =
        stalling && state.pitchRad > 0.15
          ? (spec.id === 'a380' ? -0.32 : -0.45) * (0.5 + stallSeverity * 0.45)
          : 0;
      const effectivePitchRestore = stalling ? pitchRestore * 0.25 : pitchRestore;
      const elevatorPitchAccel =
        state.elevatorDeflect *
        spec.pitchAuthority *
        1.75 *
        Math.max(0.62, Math.min(1.45, qControl));
      const pitchDamping = -state.pitchRate * Math.max(2.2, spec.pitchDamping * 0.85);

      const pitchAngularAccel =
        elevatorPitchAccel +
        effectivePitchRestore +
        stallNoseDrop +
        stallBuffetPitch +
        pitchDamping +
        turbPitch;
      state.pitchRate = THREE.MathUtils.clamp(
        state.pitchRate + pitchAngularAccel * dt,
        -2.35,
        2.35
      );
      // Wrap pitch cleanly across [-PI, +PI] with ZERO up/down clamp so vertical climbs, nosedives (-90°), and full 360° loops work effortlessly!
      let nextPitch = state.pitchRad + state.pitchRate * dt;
      if (nextPitch > Math.PI) nextPitch -= Math.PI * 2;
      if (nextPitch < -Math.PI) nextPitch += Math.PI * 2;
      state.pitchRad = nextPitch;

      // UNRESTRICTED ROLL DYNAMICS (supports full 360° barrel rolls while keeping gentle auto-level near 0° when stick is centered)
      let rollRestore = 0;
      if (Math.abs(state.aileronDeflect) < 0.035 && Math.abs(state.rollRad) < 0.22) {
        rollRestore = -state.rollRad * (spec.fbwNormalLaw ? 2.2 : 1.5);
      }

      const aileronRollAccel =
        state.aileronDeflect * spec.rollAuthority * 1.45 * Math.max(0.55, Math.min(1.35, qControl));
      const rollDamping = -state.rollRate * Math.max(2.2, spec.rollDamping * 0.85);

      const rollAngularAccel =
        aileronRollAccel + rollRestore + stallBuffetRoll + rollDamping + turbRoll;
      state.rollRate = THREE.MathUtils.clamp(
        state.rollRate + rollAngularAccel * dt,
        -2.45,
        2.45
      );
      let nextRoll = state.rollRad + state.rollRate * dt;
      if (nextRoll > Math.PI) nextRoll -= Math.PI * 2;
      if (nextRoll < -Math.PI) nextRoll += Math.PI * 2;
      state.rollRad = nextRoll;

      // Yaw moment: natural coordinated banked turn + non-springing rudder authority!
      // Turning with rudder smoothly turns both nose and flight path so heading STAYS where you turned it
      // (no artificial rubber-band spring-back after releasing Left/Right Arrow).
      const liftRatio = THREE.MathUtils.clamp(liftN / Math.max(1, weightN), 0.25, 1.15);
      const coordinatedTurnRate =
        (9.80665 * Math.tan(THREE.MathUtils.clamp(state.rollRad, -1.05, 1.05)) * liftRatio) /
        Math.max(45, totalAirSpeedMs);
      const rudderDirectRate =
        state.rudderDeflect * spec.rudderAuthority * 1.18 * Math.max(0.38, Math.min(1.15, qControl));
      const asymEngineYaw = ((thrustLeftN - thrustRightN) / spec.maxThrustN) * 0.18;

      const targetYawRate = THREE.MathUtils.clamp(
        coordinatedTurnRate + rudderDirectRate + asymEngineYaw,
        -0.52,
        0.52
      );
      state.yawRate = THREE.MathUtils.damp(
        state.yawRate,
        targetYawRate,
        spec.id === 'a380' ? 4.2 : 6.2,
        dt
      );
      state.headingRad = (state.headingRad + state.yawRate * dt + Math.PI * 2) % (Math.PI * 2);

      // Smoothly align horizontal airspeed vector toward the aircraft nose heading so rudder turns
      // genuinely steer the flight path and never spring back to the previous heading
      const horizSpd = Math.hypot(state.vx, state.vz);
      if (horizSpd > 8) {
        const desiredVx = Math.sin(state.headingRad) * horizSpd;
        const desiredVz = -Math.cos(state.headingRad) * horizSpd;
        const trackAlign = Math.min(
          1,
          dt * (isConcorde && horizSpd > 320 ? 8.5 : Math.abs(state.rudderDeflect) > 0.02 ? 4.8 : 3.2)
        );
        state.vx += (desiredVx - state.vx) * trackAlign;
        state.vz += (desiredVz - state.vz) * trackAlign;
      }
      // Keep Concorde's vertical climb/descent aligned smoothly with nose pitch at hyper-supersonic speeds
      if (isConcorde && horizSpd > 380) {
        const maxVy = Math.min(2800, horizSpd * 0.28);
        const targetVy = THREE.MathUtils.clamp(Math.sin(state.pitchRad) * horizSpd * 0.55, -maxVy, maxVy);
        state.vy = THREE.MathUtils.damp(state.vy, targetVy, 3.8, dt);
      }
    }

    // =========================================================================
    // CONCORDE EXCLUSIVE SHIFT TURBO MODE (TARGET 1,000,000 KNOTS!)
    // Works ONLY on Concorde when airborne and holding SHIFT (or mobile TURBO).
    // Uses smooth hyper-speed arcade flight envelope & clamped geodesic wrap
    // so the camera, Google Earth 3D tiles, and physics NEVER glitch or NaN!
    // =========================================================================
    const concordeTurboRequested =
      isConcorde &&
      Boolean(inputs.concordeTurbo) &&
      !state.onGround &&
      !state.landingLocked &&
      state.aglMeters > 10 &&
      (eng1Active || eng2Active);

    const SUPERSONIC_MACH2_IDS = new Set<string>([
      'boom_overture',
      'tu_144',
      'sr71_blackbird',
      'f22_raptor',
      'fa18_hornet',
    ]);
    const FAST_BIZ_MACH12_IDS = new Set<string>([
      'gulfstream_g650er',
      'gulfstream_g700',
      'global_7500',
      'falcon_8x',
      'cyberfly',
    ]);
    const jetBoostMaxMach =
      !isConcorde && spec.mMax >= 0.65
        ? SUPERSONIC_MACH2_IDS.has(spec.id)
          ? 2.0
          : FAST_BIZ_MACH12_IDS.has(spec.id)
          ? 1.2
          : 1.0
        : 0;
    const jetShiftBoostRequested =
      jetBoostMaxMach > 0 &&
      Boolean(inputs.concordeTurbo) &&
      !state.landingLocked &&
      (eng1Active || eng2Active);

    if (concordeTurboRequested) {
      // Smooth exponential hyper-ramp up to 1,000,000 KT over ~4.2 seconds!
      const baseSpd = Math.max(1350, this.concordeTurboKt || Math.max(1350, totalAirSpeedMs * MS_TO_KNOTS));
      const nextTurboKt = Math.min(1000000, baseSpd + (1000000 - baseSpd) * (1 - Math.exp(-0.92 * dt)) + 42000 * dt);
      this.concordeTurboKt = nextTurboKt;
      state.concordeTurboActive = true;

      // Advance world coordinates smoothly at hyper-cruise velocity
      const turboFraction = THREE.MathUtils.clamp((this.concordeTurboKt - 1350) / 998650, 0, 1);
      const extraGeoSpeedMs = turboFraction * 32000;
      const turboDx = Math.sin(state.headingRad) * extraGeoSpeedMs * dt;
      const turboDz = -Math.cos(state.headingRad) * extraGeoSpeedMs * dt;
      const turboGeo = localMetersToLatLon(turboDx, turboDz, state.lat, state.lon);
      state.lat = THREE.MathUtils.clamp(turboGeo.lat, -82.0, 82.0);
      state.lon = ((turboGeo.lon + 540) % 360) - 180;
    } else if (jetShiftBoostRequested) {
      // Real physical afterburner sprint capped strictly at Mach 1.0–2.0 max!
      const maxBoostSpeedMs = jetBoostMaxMach * speedOfSound;
      const curSpdMs = Math.hypot(state.vx, state.vy, state.vz);
      const accelRate = jetBoostMaxMach >= 1.8 ? 95.0 : 52.0;
      const desiredSpdMs = Math.min(maxBoostSpeedMs, Math.max(curSpdMs + accelRate * dt, curSpdMs));
      const dirX = Math.sin(state.headingRad) * Math.cos(state.pitchRad);
      const dirY = state.onGround ? 0 : Math.sin(state.pitchRad);
      const dirZ = -Math.cos(state.headingRad) * Math.cos(state.pitchRad);
      const blend = 1 - Math.exp(-4.2 * dt);
      state.vx = THREE.MathUtils.lerp(state.vx, dirX * desiredSpdMs, blend);
      if (!state.onGround) {
        state.vy = THREE.MathUtils.lerp(state.vy, dirY * desiredSpdMs, blend * 0.65);
      }
      state.vz = THREE.MathUtils.lerp(state.vz, dirZ * desiredSpdMs, blend);
      // Hard cap so fighters/fast jets never exceed their Mach 1.0–2.0 ceiling!
      const newSpd = Math.hypot(state.vx, state.vy, state.vz);
      if (newSpd > maxBoostSpeedMs) {
        const k = maxBoostSpeedMs / newSpd;
        state.vx *= k;
        state.vy *= k;
        state.vz *= k;
      }
      this.concordeTurboKt = 0;
      state.concordeTurboActive = true;
    } else if (isConcorde && this.concordeTurboKt > 0) {
      this.concordeTurboKt = THREE.MathUtils.damp(this.concordeTurboKt, 0, 1.85, dt);
      if (this.concordeTurboKt < 1400) {
        this.concordeTurboKt = 0;
      }
      state.concordeTurboActive = this.concordeTurboKt > 1800;
    } else {
      this.concordeTurboKt = 0;
      state.concordeTurboActive = false;
    }

    // =========================================================================
    // KING AIR 350 SECRET TURBO MODE (Unlocked with Ctrl+Alt+\, activated with SHIFT ONLY on King Air!)
    // Increases King Air speed smoothly by +100 KNOTS with roaring turboprop boost & plasma exhaust!
    // =========================================================================
    const isKingAir = spec.id === 'kingair350';
    const kingAirTurboRequested =
      isKingAir &&
      Boolean(inputs.kingAirTurbo) &&
      !state.landingLocked &&
      (eng1Active || eng2Active);

    if (kingAirTurboRequested) {
      this.kingAirTurboKt = THREE.MathUtils.damp(this.kingAirTurboKt, 100, 3.2, dt);
      state.kingAirTurboActive = true;
      const extraMs = 51.44 * (this.kingAirTurboKt / 100);
      const horizNow = Math.hypot(state.vx, state.vz);
      const targetSpdMs = Math.min((spec.vMaxKt + 100) * KNOTS_TO_MS, Math.max(horizNow + 18 * dt, horizNow) + 0);
      const boostAccelMs2 = 24.5;
      if (horizNow < (spec.vMaxKt + 100) * KNOTS_TO_MS) {
        const addV = Math.min(boostAccelMs2 * dt, (spec.vMaxKt + 100) * KNOTS_TO_MS - horizNow);
        state.vx += Math.sin(state.headingRad) * addV;
        state.vz += -Math.cos(state.headingRad) * addV;
      }
      void extraMs;
      void targetSpdMs;
    } else if (isKingAir && this.kingAirTurboKt > 0.5) {
      this.kingAirTurboKt = THREE.MathUtils.damp(this.kingAirTurboKt, 0, 2.2, dt);
      state.kingAirTurboActive = this.kingAirTurboKt > 6;
    } else {
      this.kingAirTurboKt = 0;
      state.kingAirTurboActive = false;
    }

    // Takeoff-only 20-second climb noise & shake telemetry (weight-aware + Air Gusts scaled!)
    state.takeoffClimbActive = inFirst20sTakeoffClimb || isTakeoffRollNow;
    state.takeoffClimbSec = this.takeoffClimbTimer >= 0 ? this.takeoffClimbTimer : 0;
    const baseShake = takeoffEnvelope * (0.28 + airGustLevel * 0.95) * weightInstability;
    const cruiseGustShake = !state.onGround ? airGustLevel * 0.22 * weightInstability : 0;
    state.takeoffShakeIntensity = fastMode
      ? 0
      : THREE.MathUtils.clamp(Math.max(baseShake, cruiseGustShake), 0, 1.5);

    // 10. Update derived telemetry & state
    this.prevVy = state.vy;
    state.aglMeters = Math.max(
      0,
      state.altitudeMeters - contact.surfaceElevationMeters - wheelClearanceM
    );
    const updatedAirSpdMs = Math.hypot(state.vx, state.vy, state.vz);
    const updatedMach = updatedAirSpdMs / speedOfSound;
    const turboDisplayKt = isConcorde && this.concordeTurboKt > 1400 ? this.concordeTurboKt : 0;
    const kingAirBonusKt = isKingAir && state.kingAirTurboActive ? this.kingAirTurboKt * 0.22 : 0;
    state.tasKt = Math.max(turboDisplayKt, Math.max(0, updatedAirSpdMs * MS_TO_KNOTS) + kingAirBonusKt);
    state.iasKt =
      turboDisplayKt > 0
        ? Math.min(1000000, turboDisplayKt)
        : isConcorde && state.tasKt > 420
        ? Math.min(1420, state.tasKt)
        : jetShiftBoostRequested
        ? Math.min(1360, state.tasKt)
        : iasKt + kingAirBonusKt;
    state.groundSpeedKt =
      turboDisplayKt > 0
        ? Math.min(1000000, turboDisplayKt)
        : Math.min(isConcorde ? 1480 : 1360, Math.hypot(state.vx, state.vz) * MS_TO_KNOTS + kingAirBonusKt);
    state.mach =
      turboDisplayKt > 0
        ? (turboDisplayKt * KNOTS_TO_MS) / speedOfSound
        : jetShiftBoostRequested
        ? Math.min(jetBoostMaxMach, updatedMach)
        : mach;
    state.verticalSpeedFpm = state.vy * METERS_TO_FEET * 60;
    state.aoaDeg = aoaDeg;
    state.sideslipDeg = sideslipDeg;
    state.gLoad = THREE.MathUtils.clamp(
      (liftN / weightN) * Math.cos(state.rollRad),
      -1.5,
      4.5
    );
    state.stalling = stalling && !state.concordeTurboActive && !state.kingAirTurboActive;
    state.overspeed =
      !state.concordeTurboActive &&
      !state.kingAirTurboActive &&
      (state.iasKt > spec.vMaxKt || state.mach > spec.mMax);

    const trueHdg = Math.round(((state.headingRad * 180) / Math.PI + 360) % 360);
    const magVar = estimateMagneticVariationDeg(state.lat, state.lon);
    state.trueHeadingDeg = trueHdg;
    state.magneticHeadingDeg = (trueHdg - magVar + 360) % 360;

    if (!state.onGround || state.groundSpeedKt > 3) {
      state.flightTimeSec += dt;
    }

    const nearest = findNearestAirport(state.lat, state.lon);
    state.nearestAirportIcao = nearest.airport.icao;
    state.nearestAirportDistNm = nearest.distanceNm;

    if (state.onGround) {
      if (state.landingLocked) state.phase = 'LANDED';
      else if (state.groundSpeedKt < 2.5) state.phase = 'PARKED';
      else if (inputs.throttle > 0.6 && state.onRunway) state.phase = 'TAKEOFF';
      else if (this.wasAirborneSec > 3) state.phase = 'LANDED';
      else state.phase = 'TAXI';
    } else {
      if (state.aglMeters < 850 && state.verticalSpeedFpm < -220) state.phase = 'APPROACH';
      else if (state.verticalSpeedFpm > 350) state.phase = 'CLIMB';
      else if (state.verticalSpeedFpm < -350) state.phase = 'DESCENT';
      else state.phase = 'CRUISE';
    }

    return {
      touchdownEvent,
      crashEvent,
      gearMoving,
      flapsMoving,
    };
  }
}
