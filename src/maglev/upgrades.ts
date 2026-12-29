import { TrainId, TrainSpec } from './types';

export type UpgradeKey =
  | 'lim_motor'
  | 'cryo_coils'
  | 'mag_suspension'
  | 'regen_brakes'
  | 'aero_fairing'
  | 'supercap_regen'
  | 'pantograph_bus'
  | 'cabin_luxury'
  | 'acoustic_shield'
  | 'ato_radar'
  | 'slipstream_core'
  | 'fare_multiplier';

export interface UpgradeSubsystemDef {
  key: UpgradeKey;
  name: string;
  category: 'Propulsion' | 'Braking & Handling' | 'Aero & Power' | 'Passenger & Revenue';
  maxLevel: number; // 100 tiers each x 12 subsystems = 1,200 tiers per train (8,400 total!)
  baseCost: number;
  costStep: number;
  unitLabel: string;
  perLevelBonus: number;
  description: string;
}

export const UPGRADE_SUBSYSTEMS: UpgradeSubsystemDef[] = [
  {
    key: 'lim_motor',
    name: 'Linear Induction Motor',
    category: 'Propulsion',
    maxLevel: 100,
    baseCost: 15,
    costStep: 8,
    unitLabel: '% Accel',
    perLevelBonus: 1.4,
    description: 'Boosts traction torque and 0–500 km/h launch acceleration.',
  },
  {
    key: 'cryo_coils',
    name: 'Superconducting Cryo-Coils',
    category: 'Propulsion',
    maxLevel: 100,
    baseCost: 20,
    costStep: 10,
    unitLabel: '% Top Trim',
    perLevelBonus: 0.25,
    description: 'Optimizes magnetic flux efficiency for higher sustained cruise velocity.',
  },
  {
    key: 'slipstream_core',
    name: 'Hyper-Velocity Flux Core',
    category: 'Propulsion',
    maxLevel: 100,
    baseCost: 25,
    costStep: 12,
    unitLabel: '% High-Spd Pull',
    perLevelBonus: 1.2,
    description: 'Sustains thrust curve past 250 km/h for explosive highway & bridge sprints.',
  },
  {
    key: 'regen_brakes',
    name: 'Eddy-Current Regen Brakes',
    category: 'Braking & Handling',
    maxLevel: 100,
    baseCost: 15,
    costStep: 8,
    unitLabel: '% Brake Power',
    perLevelBonus: 1.5,
    description: 'Stronger smooth service and emergency stopping power in rain & snow.',
  },
  {
    key: 'mag_suspension',
    name: 'Active Tilt Suspension',
    category: 'Braking & Handling',
    maxLevel: 100,
    baseCost: 18,
    costStep: 9,
    unitLabel: '% Comfort',
    perLevelBonus: 0.9,
    description: 'Reduces lateral G-force on tight Seattle viaduct & mountain curves.',
  },
  {
    key: 'ato_radar',
    name: 'ATO Precision Stop Radar',
    category: 'Braking & Handling',
    maxLevel: 100,
    baseCost: 18,
    costStep: 9,
    unitLabel: 'm Stop Window',
    perLevelBonus: 0.35,
    description: 'Expands Perfect Stop platform alignment window and sharpens ATO braking.',
  },
  {
    key: 'aero_fairing',
    name: 'Aero Nose & Skirt Fairing',
    category: 'Aero & Power',
    maxLevel: 100,
    baseCost: 16,
    costStep: 8,
    unitLabel: '% Drag Cut',
    perLevelBonus: 0.55,
    description: 'Cuts aerodynamic resistance for longer coasting and faster acceleration.',
  },
  {
    key: 'pantograph_bus',
    name: '25kV Pantograph & Stator Bus',
    category: 'Aero & Power',
    maxLevel: 100,
    baseCost: 20,
    costStep: 10,
    unitLabel: '% Power Cap',
    perLevelBonus: 1.0,
    description: 'Stabilizes high-voltage draw on steep bridges and underground tunnels.',
  },
  {
    key: 'supercap_regen',
    name: 'Supercapacitor Recovery',
    category: 'Aero & Power',
    maxLevel: 100,
    baseCost: 22,
    costStep: 11,
    unitLabel: '+$ Regen',
    perLevelBonus: 0.4,
    description: 'Converts regenerative braking energy into extra $ points on every stop.',
  },
  {
    key: 'cabin_luxury',
    name: 'Panoramic Cabin & Seating',
    category: 'Passenger & Revenue',
    maxLevel: 100,
    baseCost: 18,
    costStep: 9,
    unitLabel: '% Fare Bonus',
    perLevelBonus: 1.5,
    description: 'Upgrades commuter comfort for larger station boarding cash bonuses.',
  },
  {
    key: 'acoustic_shield',
    name: 'Acoustic Ride Dampening',
    category: 'Passenger & Revenue',
    maxLevel: 100,
    baseCost: 15,
    costStep: 7,
    unitLabel: '% Ride Quiet',
    perLevelBonus: 1.0,
    description: 'Eliminates chassis vibration and boosts passenger satisfaction ratings.',
  },
  {
    key: 'fare_multiplier',
    name: 'ORCA Express Fare Yield',
    category: 'Passenger & Revenue',
    maxLevel: 100,
    baseCost: 30,
    costStep: 15,
    unitLabel: '% Earnings',
    perLevelBonus: 2.0,
    description: 'Multiplies per-second, station stop, and run completion point payouts.',
  },
];

export type TrainUpgradeLevels = Partial<Record<UpgradeKey, number>>;
export type AllTrainsUpgrades = Partial<Record<TrainId, TrainUpgradeLevels>>;

export function getUpgradeCost(def: UpgradeSubsystemDef, currentLevel: number): number {
  return Math.round(def.baseCost + currentLevel * def.costStep + Math.floor(currentLevel * currentLevel * 0.18));
}

export function getMultiUpgradeCost(def: UpgradeSubsystemDef, currentLevel: number, count: number): {
  actualCount: number;
  totalCost: number;
} {
  const actualCount = Math.min(count, Math.max(0, def.maxLevel - currentLevel));
  let totalCost = 0;
  for (let i = 0; i < actualCount; i++) {
    totalCost += getUpgradeCost(def, currentLevel + i);
  }
  return { actualCount, totalCost };
}

export function getTotalUpgradeLevels(upgrades?: AllTrainsUpgrades): number {
  if (!upgrades) return 0;
  let sum = 0;
  for (const trainMap of Object.values(upgrades)) {
    if (!trainMap) continue;
    for (const lvl of Object.values(trainMap)) {
      sum += Math.max(0, Number(lvl) || 0);
    }
  }
  return sum;
}

export interface ComputedTrainPerformance {
  effectiveMaxSpeedKmh: number;
  effectiveAccelMps2: number;
  effectiveServiceBrakeMps2: number;
  effectiveEmergencyBrakeMps2: number;
  effectiveDragCoeff: number;
  perfectStopWindowM: number;
  earningsMultiplier: number;
  regenStopBonusPoints: number;
  comfortBonusPct: number;
}

export function computeUpgradedTrainPerformance(
  train: TrainSpec,
  levels?: TrainUpgradeLevels
): ComputedTrainPerformance {
  const lv = (k: UpgradeKey) => Math.max(0, Math.min(100, levels?.[k] || 0));

  const accelBoost = 1 + lv('lim_motor') * 0.014 + lv('slipstream_core') * 0.006;
  const maxAllowedSpeed = Math.round(train.maxSpeedKmh * 1.12);
  const rawSpeed = train.maxSpeedKmh * (1 + lv('cryo_coils') * 0.0025 + lv('pantograph_bus') * 0.001);
  const effectiveMaxSpeedKmh = Math.min(maxAllowedSpeed, Math.round(rawSpeed));

  const brakeBoost = 1 + lv('regen_brakes') * 0.015;
  const dragScale = Math.max(0.42, 1 - lv('aero_fairing') * 0.0055);
  const perfectStopWindowM = 28 + lv('ato_radar') * 0.35;
  const earningsMultiplier = 1 + lv('fare_multiplier') * 0.02 + lv('cabin_luxury') * 0.008;
  const regenStopBonusPoints = Math.round(lv('supercap_regen') * 0.45);
  const comfortBonusPct = Math.round(lv('mag_suspension') * 0.5 + lv('acoustic_shield') * 0.5);

  return {
    effectiveMaxSpeedKmh,
    effectiveAccelMps2: train.maxAccelMps2 * accelBoost,
    effectiveServiceBrakeMps2: train.serviceBrakeMps2 * brakeBoost,
    effectiveEmergencyBrakeMps2: train.emergencyBrakeMps2 * brakeBoost,
    effectiveDragCoeff: train.dragCoeff * dragScale,
    perfectStopWindowM,
    earningsMultiplier,
    regenStopBonusPoints,
    comfortBonusPct,
  };
}

export type WeatherPreset = 'clear' | 'rain' | 'fog' | 'snow' | 'storm';
export type TimeOfDayPreset = 'dawn' | 'day' | 'sunset' | 'night';

export interface TransitMissionDef {
  id: string;
  title: string;
  description: string;
  rewardPoints: number;
  rewardXp: number;
  targetType: 'distance_km' | 'stations' | 'perfect_stops' | 'speed_kmh' | 'upgrades' | 'journeys';
  targetValue: number;
}

export const TRANSIT_MISSIONS: TransitMissionDef[] = [
  {
    id: 'm_first_run',
    title: 'First Revenue Service',
    description: 'Complete your first transit run on any Google Earth 3D corridor.',
    rewardPoints: 120,
    rewardXp: 250,
    targetType: 'journeys',
    targetValue: 1,
  },
  {
    id: 'm_upgrade_10',
    title: 'Depot Mechanic',
    description: 'Install 10 engineering upgrade tiers across your fleet.',
    rewardPoints: 180,
    rewardXp: 300,
    targetType: 'upgrades',
    targetValue: 10,
  },
  {
    id: 'm_speed_250',
    title: 'High-Speed Certification',
    description: 'Reach 250 km/h on any elevated rail corridor.',
    rewardPoints: 250,
    rewardXp: 400,
    targetType: 'speed_kmh',
    targetValue: 250,
  },
  {
    id: 'm_perfect_3',
    title: 'Precision Platform Operator',
    description: 'Score 3 Perfect Station Stops within tolerance.',
    rewardPoints: 350,
    rewardXp: 500,
    targetType: 'perfect_stops',
    targetValue: 3,
  },
  {
    id: 'm_dist_50',
    title: 'Puget Sound Commuter Veteran',
    description: 'Log 50 total km across real-world Google Earth 3D corridors.',
    rewardPoints: 500,
    rewardXp: 700,
    targetType: 'distance_km',
    targetValue: 50,
  },
  {
    id: 'm_upgrade_50',
    title: 'Master Transit Engineer',
    description: 'Install 50 engineering upgrade tiers across your fleet.',
    rewardPoints: 750,
    rewardXp: 900,
    targetType: 'upgrades',
    targetValue: 50,
  },
  {
    id: 'm_speed_500',
    title: 'Link Line 2 — 500 km/h Sound Barrier',
    description: 'Hit the full 500 km/h top velocity in Link Line 2 Special Edition!',
    rewardPoints: 1500,
    rewardXp: 2000,
    targetType: 'speed_kmh',
    targetValue: 495,
  },
  {
    id: 'm_upgrade_250',
    title: 'Chief Systems Architect',
    description: 'Install 250 engineering upgrade tiers across your fleet.',
    rewardPoints: 2500,
    rewardXp: 3000,
    targetType: 'upgrades',
    targetValue: 250,
  },
];

export interface AchievementDef {
  id: string;
  title: string;
  badge: string;
  description: string;
  check: (stats: {
    completedJourneysCount: number;
    totalDistanceKm: number;
    perfectStops: number;
    maxSpeedReachedKmh: number;
    unlockedTrainsCount: number;
    totalUpgrades: number;
  }) => boolean;
}

export const TRANSIT_ACHIEVEMENTS: AchievementDef[] = [
  {
    id: 'ach_rookie',
    title: 'ORCA Card Validated',
    badge: 'CARD',
    description: 'Complete your very first run.',
    check: (s) => s.completedJourneysCount >= 1,
  },
  {
    id: 'ach_collector',
    title: 'Fleet Expanding',
    badge: 'FLEET',
    description: 'Own at least 3 trains in your depot.',
    check: (s) => s.unlockedTrainsCount >= 3,
  },
  {
    id: 'ach_full_fleet',
    title: 'Sound Transit Mogul',
    badge: 'ALL 7',
    description: 'Own all 7 trains including Link Line 2 Special Edition.',
    check: (s) => s.unlockedTrainsCount >= 7,
  },
  {
    id: 'ach_500',
    title: '500 km/h Lightning',
    badge: '500K',
    description: 'Reach 500 km/h in Link Line 2 Special Edition.',
    check: (s) => s.maxSpeedReachedKmh >= 495,
  },
  {
    id: 'ach_tuner',
    title: '100+ Engineering Upgrades',
    badge: 'ENG',
    description: 'Install 100 or more engineering upgrade tiers.',
    check: (s) => s.totalUpgrades >= 100,
  },
  {
    id: 'ach_mega_tuner',
    title: '500+ Engineering Upgrades',
    badge: 'PRO',
    description: 'Install 500 or more engineering upgrade tiers.',
    check: (s) => s.totalUpgrades >= 500,
  },
  {
    id: 'ach_globetrotter',
    title: '250 km World Runner',
    badge: '250KM',
    description: 'Travel 250 km across Google Earth 3D corridors.',
    check: (s) => s.totalDistanceKm >= 250,
  },
  {
    id: 'ach_precision',
    title: 'Pinpoint Master',
    badge: 'STOP',
    description: 'Achieve 10 Perfect Station Stops.',
    check: (s) => s.perfectStops >= 10,
  },
];
