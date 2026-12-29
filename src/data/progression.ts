import {
  AchievementDef,
  AircraftCustomization,
  AircraftId,
  DailyChallengeDef,
  FlightContract,
  FlightHistoryItem,
  LandingGrade,
  PilotProgressionState,
  PilotRankTitle,
  ProgressionMissionDef,
} from '../types/flight';
import { AIRCRAFT_FLEET, AIRCRAFT_PROGRESSION_ORDER } from './worldData';
import { getExtraAircraftMeta } from './extraAircraft';
import { DlcRewardsState, loadDlcRewardsState } from './dlcRewards';

// ============================================================
// 50-LEVEL INDEPENDENT PILOT XP & RANK SYSTEM (EXACT TABLE)
// ============================================================

export interface LevelThreshold {
  level: number;
  xpRequired: number;
  rank: PilotRankTitle;
}

const RAW_LEVEL_XP: number[] = [
  // Student Pilot (1-5)
  0, 100, 250, 450, 700,
  // Private Pilot (6-15)
  1000, 1350, 1750, 2200, 2700, 3300, 4000, 4800, 5700, 6700,
  // Commercial Pilot (16-25)
  7800, 9000, 10300, 11700, 13200, 14800, 16500, 18300, 20200, 22200,
  // First Officer (26-30)
  24300, 26500, 28800, 31200, 33700,
  // Captain (31-35)
  36300, 39000, 41800, 44700, 47700,
  // Senior Captain (36-40)
  50800, 54000, 57300, 60700, 64200,
  // Aviation Expert (41-45)
  68000, 72000, 76500, 81000, 86000,
  // Aviation Legend (46-50)
  92000, 100000, 110000, 125000, 145000,
];

export function getRankForLevel(level: number): PilotRankTitle {
  if (level <= 5) return 'Student Pilot';
  if (level <= 15) return 'Private Pilot';
  if (level <= 25) return 'Commercial Pilot';
  if (level <= 30) return 'First Officer';
  if (level <= 35) return 'Captain';
  if (level <= 40) return 'Senior Captain';
  if (level <= 45) return 'Aviation Expert';
  return 'Aviation Legend';
}

export const LEVEL_TABLE: LevelThreshold[] = RAW_LEVEL_XP.map((xpRequired, idx) => ({
  level: idx + 1,
  xpRequired,
  rank: getRankForLevel(idx + 1),
}));

export function getLevelInfoForXp(xp: number): {
  level: number;
  rank: PilotRankTitle;
  currentLevelXp: number;
  nextLevelXp: number | null;
  xpIntoLevel: number;
  xpNeededForNext: number;
  progressFraction: number;
} {
  const safeXp = Math.max(0, Math.floor(xp));
  if (safeXp >= 1_000_000_000) {
    return {
      level: 1_000_000,
      rank: 'Aviation Legend',
      currentLevelXp: 1_000_000_000,
      nextLevelXp: null,
      xpIntoLevel: safeXp - 1_000_000_000,
      xpNeededForNext: 0,
      progressFraction: 1,
    };
  }
  let idx = 0;
  for (let i = LEVEL_TABLE.length - 1; i >= 0; i--) {
    if (safeXp >= LEVEL_TABLE[i].xpRequired) {
      idx = i;
      break;
    }
  }
  const current = LEVEL_TABLE[idx];
  const next = LEVEL_TABLE[idx + 1] || null;
  if (!next) {
    return {
      level: current.level,
      rank: current.rank,
      currentLevelXp: current.xpRequired,
      nextLevelXp: null,
      xpIntoLevel: safeXp - current.xpRequired,
      xpNeededForNext: 0,
      progressFraction: 1,
    };
  }
  const span = Math.max(1, next.xpRequired - current.xpRequired);
  const into = safeXp - current.xpRequired;
  return {
    level: current.level,
    rank: current.rank,
    currentLevelXp: current.xpRequired,
    nextLevelXp: next.xpRequired,
    xpIntoLevel: into,
    xpNeededForNext: next.xpRequired - safeXp,
    progressFraction: Math.min(1, Math.max(0, into / span)),
  };
}

// ============================================================
// EXACT LANDING SCORING GRADES (0 - 100)
// ============================================================

export function getLandingGrade(score: number): LandingGrade {
  const s = Math.max(0, Math.min(100, Math.round(score)));
  if (s >= 95) return 'Perfect';
  if (s >= 85) return 'Excellent';
  if (s >= 70) return 'Very Good';
  if (s >= 49) return 'Good';
  if (s >= 20) return 'Needs Improvement';
  return 'Poor';
}

export function getLandingGradeColor(grade: LandingGrade): string {
  switch (grade) {
    case 'Perfect':
      return 'text-amber-300';
    case 'Excellent':
      return 'text-emerald-300';
    case 'Very Good':
      return 'text-sky-300';
    case 'Good':
      return 'text-cyan-300';
    case 'Needs Improvement':
      return 'text-orange-300';
    default:
      return 'text-rose-400';
  }
}

// ============================================================
// REBALANCED ECONOMY & XP REWARD CALCULATORS
// ============================================================

export const DAILY_LOGIN_REWARDS: Array<{ day: number; money: number; xp: number; label: string }> = [
  { day: 1, money: 50, xp: 30, label: 'Day 1' },
  { day: 2, money: 75, xp: 45, label: 'Day 2' },
  { day: 3, money: 100, xp: 60, label: 'Day 3' },
  { day: 4, money: 125, xp: 80, label: 'Day 4' },
  { day: 5, money: 200, xp: 110, label: 'Day 5' },
  { day: 6, money: 250, xp: 150, label: 'Day 6' },
  { day: 7, money: 500, xp: 250, label: 'Day 7 Bonus' },
];

export interface LandingRewardCalculation {
  totalMoney: number;
  totalXp: number;
  moneyBreakdown: Array<{ label: string; amount: number }>;
  xpBreakdown: Array<{ label: string; amount: number }>;
  grade: LandingGrade;
  isFirstFlightOfDay: boolean;
}

/**
 * Calculates exact flight landing money & XP rewards:
 * - Flight minutes already rewarded incrementally ($1/min, 2 XP/min), or included in report summary.
 * - Completed landing: $30 + 25 XP
 * - Stacking landing quality bonuses:
 *   * Good (49+): +$40, +15 XP
 *   * Excellent (85+): +$20 extra, +15 XP extra (+30 XP bonus total)
 *   * Perfect (95+): +$30 extra, +20 XP extra (+50 XP bonus total)
 * - First flight of the day: +$100
 * - Long-distance flight bonus (50+ NM): +$40..$180 & +30..120 XP
 */
export function calculateLandingRewards(params: {
  score: number;
  flightMinutesPaidAlready: number;
  distanceNm: number;
  isFirstFlightOfDay: boolean;
}): LandingRewardCalculation {
  const { score, flightMinutesPaidAlready, distanceNm, isFirstFlightOfDay } = params;
  const grade = getLandingGrade(score);

  const moneyBreakdown: Array<{ label: string; amount: number }> = [];
  const xpBreakdown: Array<{ label: string; amount: number }> = [];

  if (flightMinutesPaidAlready > 0) {
    moneyBreakdown.push({
      label: `Flight Time (${flightMinutesPaidAlready} min × $1 — credited in flight)`,
      amount: flightMinutesPaidAlready,
    });
    xpBreakdown.push({
      label: `Airborne XP (${flightMinutesPaidAlready} min × 2 XP — credited in flight)`,
      amount: flightMinutesPaidAlready * 2,
    });
  }

  let landingMoney = 30;
  let landingXp = 25;
  moneyBreakdown.push({ label: 'Completed Landing', amount: 30 });
  xpBreakdown.push({ label: 'Completed Landing', amount: 25 });

  if (score >= 49) {
    landingMoney += 40;
    landingXp += 15;
    moneyBreakdown.push({ label: 'Good Landing Bonus (49+)', amount: 40 });
    xpBreakdown.push({ label: 'Good Landing Bonus (49+)', amount: 15 });
  }
  if (score >= 85) {
    landingMoney += 20;
    landingXp += 15; // Total +30 XP landing quality bonus at 85+
    moneyBreakdown.push({ label: 'Excellent Landing Stack (85+)', amount: 20 });
    xpBreakdown.push({ label: 'Excellent Landing Stack (85+)', amount: 15 });
  }
  if (score >= 95) {
    landingMoney += 30;
    landingXp += 20; // Total +50 XP landing quality bonus at 95+
    moneyBreakdown.push({ label: 'Perfect Landing Stack (95+)', amount: 30 });
    xpBreakdown.push({ label: 'Perfect Landing Stack (95+)', amount: 20 });
  }

  if (isFirstFlightOfDay) {
    landingMoney += 100;
    landingXp += 40;
    moneyBreakdown.push({ label: 'First Flight of the Day', amount: 100 });
    xpBreakdown.push({ label: 'First Flight of the Day', amount: 40 });
  }

  if (distanceNm >= 50) {
    const distMoney = Math.min(200, Math.round(distanceNm * 0.45));
    const distXp = Math.min(180, Math.round(distanceNm * 0.4));
    landingMoney += distMoney;
    landingXp += distXp;
    moneyBreakdown.push({
      label: `Long-Distance Bonus (${Math.round(distanceNm)} NM)`,
      amount: distMoney,
    });
    xpBreakdown.push({
      label: `Long-Distance XP (${Math.round(distanceNm)} NM)`,
      amount: distXp,
    });
  }

  return {
    totalMoney: landingMoney,
    totalXp: landingXp,
    moneyBreakdown,
    xpBreakdown,
    grade,
    isFirstFlightOfDay,
  };
}

// ============================================================
// PROGRESSION MISSIONS (14 OFFICIAL MISSIONS)
// ============================================================

export const PROGRESSION_MISSIONS: ProgressionMissionDef[] = [
  // Beginner
  {
    id: 'm_first_flight',
    tier: 'Beginner',
    title: 'First Flight',
    description: 'Take off and complete your first flight in any aircraft.',
    rewardMoney: 60,
    rewardXp: 75,
    targetCount: 1,
  },
  {
    id: 'm_5min_flight',
    tier: 'Beginner',
    title: '5-Minute Flight',
    description: 'Accumulate at least 5 minutes of airborne flight time.',
    rewardMoney: 75,
    rewardXp: 90,
    targetCount: 5,
  },
  {
    id: 'm_first_landing',
    tier: 'Beginner',
    title: 'First Successful Landing',
    description: 'Land safely on a runway and bring the aircraft to a stop.',
    rewardMoney: 90,
    rewardXp: 110,
    targetCount: 1,
  },
  {
    id: 'm_score_49',
    tier: 'Beginner',
    title: 'Good Touchdown (49+)',
    description: 'Achieve a landing score of 49 or higher.',
    rewardMoney: 100,
    rewardXp: 125,
    targetCount: 1,
  },
  // Intermediate
  {
    id: 'm_buy_turboprop',
    tier: 'Intermediate',
    title: 'Turboprop Rating',
    description: 'Own a turboprop aircraft (ATR 72 or Beechcraft King Air 350).',
    rewardMoney: 150,
    rewardXp: 200,
    targetCount: 1,
  },
  {
    id: 'm_5_landings',
    tier: 'Intermediate',
    title: '5 Safe Landings',
    description: 'Complete 5 successful runway landings.',
    rewardMoney: 180,
    rewardXp: 260,
    targetCount: 5,
  },
  {
    id: 'm_fly_a320',
    tier: 'Intermediate',
    title: 'Airbus A320 Captain',
    description: 'Complete a flight in the Airbus A320.',
    rewardMoney: 220,
    rewardXp: 320,
    targetCount: 1,
  },
  {
    id: 'm_fly_b738',
    tier: 'Intermediate',
    title: 'Boeing 737-800ER Captain',
    description: 'Complete a flight in the Boeing 737-800ER.',
    rewardMoney: 260,
    rewardXp: 380,
    targetCount: 1,
  },
  {
    id: 'm_20min_flight',
    tier: 'Intermediate',
    title: '20-Minute Pilot',
    description: 'Accumulate 20 minutes of total airborne flight time.',
    rewardMoney: 240,
    rewardXp: 340,
    targetCount: 20,
  },
  // Advanced
  {
    id: 'm_buy_widebody',
    tier: 'Advanced',
    title: 'Widebody Commander',
    description: 'Own a widebody airliner (Boeing 787-9 Dreamliner or Airbus A380).',
    rewardMoney: 380,
    rewardXp: 650,
    targetCount: 1,
  },
  {
    id: 'm_long_distance',
    tier: 'Advanced',
    title: 'Long-Distance Navigator',
    description: 'Fly at least 150 nautical miles total distance.',
    rewardMoney: 350,
    rewardXp: 600,
    targetCount: 150,
  },
  {
    id: 'm_5_excellent',
    tier: 'Advanced',
    title: 'Precision Ace (5 Excellent Landings)',
    description: 'Score 85 or higher on 5 separate landings.',
    rewardMoney: 420,
    rewardXp: 750,
    targetCount: 5,
  },
  {
    id: 'm_60min_flight',
    tier: 'Advanced',
    title: '60-Minute Aviator',
    description: 'Log 60 total airborne minutes across your career.',
    rewardMoney: 450,
    rewardXp: 850,
    targetCount: 60,
  },
  {
    id: 'm_unlock_concorde',
    tier: 'Advanced',
    title: 'Mach 2 Legend',
    description: 'Unlock and own the supersonic Concorde.',
    rewardMoney: 500,
    rewardXp: 1200,
    targetCount: 1,
  },
];

// ============================================================
// FLIGHT CONTRACTS
// ============================================================

export const FLIGHT_CONTRACTS: FlightContract[] = [
  {
    id: 'c_ksea_kpdx',
    title: 'Pacific Northwest Hop',
    type: 'PASSENGER TRANSPORT',
    departureIcao: 'KSEA',
    departureName: 'Seattle-Tacoma',
    destinationIcao: 'KPDX',
    destinationName: 'Portland',
    distanceNm: 112,
    rewardMoney: 160,
    rewardXp: 120,
    accepted: false,
    completed: false,
  },
  {
    id: 'c_ksfo_klax',
    title: 'California Coast Shuttle',
    type: 'PASSENGER TRANSPORT',
    departureIcao: 'KSFO',
    departureName: 'San Francisco',
    destinationIcao: 'KLAX',
    destinationName: 'Los Angeles',
    distanceNm: 293,
    rewardMoney: 250,
    rewardXp: 180,
    accepted: false,
    completed: false,
  },
  {
    id: 'c_egll_lfpg',
    title: 'Channel Express Charter',
    type: 'EXECUTIVE CHARTER',
    departureIcao: 'EGLL',
    departureName: 'London Heathrow',
    destinationIcao: 'LFPG',
    destinationName: 'Paris CDG',
    distanceNm: 188,
    rewardMoney: 240,
    rewardXp: 165,
    accepted: false,
    completed: false,
  },
  {
    id: 'c_kjfk_kbos',
    title: 'Northeast Corridor Run',
    type: 'CARGO EXPRESS',
    departureIcao: 'KJFK',
    departureName: 'New York JFK',
    destinationIcao: 'KBOS',
    destinationName: 'Boston Logan',
    distanceNm: 162,
    rewardMoney: 210,
    rewardXp: 150,
    accepted: false,
    completed: false,
  },
  {
    id: 'c_klax_klas',
    title: 'Desert Executive Sprint',
    type: 'EXECUTIVE CHARTER',
    departureIcao: 'KLAX',
    departureName: 'Los Angeles',
    destinationIcao: 'KLAS',
    destinationName: 'Las Vegas',
    distanceNm: 205,
    rewardMoney: 230,
    rewardXp: 160,
    accepted: false,
    completed: false,
  },
  {
    id: 'c_egll_kjfk',
    title: 'Transatlantic Flagship Service',
    type: 'LONG-HAUL SERVICE',
    departureIcao: 'EGLL',
    departureName: 'London Heathrow',
    destinationIcao: 'KJFK',
    destinationName: 'New York JFK',
    distanceNm: 2995,
    rewardMoney: 500,
    rewardXp: 450,
    accepted: false,
    completed: false,
  },
];

// ============================================================
// DAILY & WEEKLY CHALLENGES
// ============================================================

export const DAILY_WEEKLY_CHALLENGES: DailyChallengeDef[] = [
  {
    id: 'dc_2_landings',
    period: 'daily',
    title: 'Daily Touchdowns',
    description: 'Complete 2 safe landings today.',
    rewardMoney: 120,
    rewardXp: 100,
    targetCount: 2,
  },
  {
    id: 'dc_good_landing',
    period: 'daily',
    title: 'Smooth Operator Today',
    description: 'Score 70+ (Very Good or better) on a landing today.',
    rewardMoney: 150,
    rewardXp: 130,
    targetCount: 1,
  },
  {
    id: 'dc_10min_air',
    period: 'daily',
    title: 'Daily Sky Patrol',
    description: 'Fly for 10 airborne minutes today.',
    rewardMoney: 180,
    rewardXp: 150,
    targetCount: 10,
  },
  {
    id: 'wc_5_landings',
    period: 'weekly',
    title: 'Weekly Airline Roster',
    description: 'Complete 5 successful landings this week.',
    rewardMoney: 250,
    rewardXp: 320,
    targetCount: 5,
  },
  {
    id: 'wc_excellent',
    period: 'weekly',
    title: 'Weekly Precision Master',
    description: 'Score 85+ (Excellent or Perfect) twice this week.',
    rewardMoney: 250,
    rewardXp: 380,
    targetCount: 2,
  },
];

// ============================================================
// 12 ACHIEVEMENTS
// ============================================================

export const ACHIEVEMENTS_CATALOG: AchievementDef[] = [
  {
    id: 'ach_first_flight',
    title: 'First Flight',
    description: 'Take to the skies for the first time.',
    rewardMoney: 50,
    rewardXp: 50,
    category: 'Flight',
  },
  {
    id: 'ach_first_landing',
    title: 'First Landing',
    description: 'Successfully complete your first runway landing.',
    rewardMoney: 60,
    rewardXp: 75,
    category: 'Landings',
  },
  {
    id: 'ach_smooth_operator',
    title: 'Smooth Operator',
    description: 'Score 85+ (Excellent) on a runway landing.',
    rewardMoney: 120,
    rewardXp: 150,
    category: 'Landings',
  },
  {
    id: 'ach_perfect_landing',
    title: 'Perfect Landing',
    description: 'Achieve a 95–100 Perfect landing score.',
    rewardMoney: 200,
    rewardXp: 250,
    category: 'Landings',
  },
  {
    id: 'ach_first_turboprop',
    title: 'First Turboprop',
    description: 'Add a turboprop aircraft to your personal hangar.',
    rewardMoney: 100,
    rewardXp: 140,
    category: 'Fleet',
  },
  {
    id: 'ach_first_jet',
    title: 'First Jet',
    description: 'Own your first jet-powered aircraft.',
    rewardMoney: 150,
    rewardXp: 220,
    category: 'Fleet',
  },
  {
    id: 'ach_commercial_pilot',
    title: 'Commercial Pilot',
    description: 'Reach Pilot Level 16 (Commercial Pilot rank).',
    rewardMoney: 250,
    rewardXp: 300,
    category: 'Milestone',
  },
  {
    id: 'ach_fleet_owner',
    title: 'Fleet Owner',
    description: 'Own at least 5 different aircraft in your hangar.',
    rewardMoney: 300,
    rewardXp: 400,
    category: 'Fleet',
  },
  {
    id: 'ach_long_distance',
    title: 'Long Distance Pilot',
    description: 'Log 250+ total nautical miles flown.',
    rewardMoney: 250,
    rewardXp: 350,
    category: 'Flight',
  },
  {
    id: 'ach_concorde_legend',
    title: 'Concorde Legend',
    description: 'Unlock and own the supersonic Concorde.',
    rewardMoney: 400,
    rewardXp: 600,
    category: 'Fleet',
  },
  {
    id: 'ach_speed_demon',
    title: 'Speed Demon',
    description: 'Engage Concorde SHIFT Turbo Mode past 50,000 knots!',
    rewardMoney: 350,
    rewardXp: 500,
    category: 'Flight',
  },
  {
    id: 'ach_aviation_legend',
    title: 'Aviation Legend',
    description: 'Reach Pilot Level 46 (Aviation Legend rank).',
    rewardMoney: 500,
    rewardXp: 1000,
    category: 'Milestone',
  },
];

// ============================================================
// PERSISTENCE, MIGRATION & PROGRESS EVALUATION
// ============================================================

const PROGRESSION_STORAGE_KEY = 'ymax_progression_v2';
const PLAYER_ID_STORAGE_KEY = 'ymax_player_uid_v2';

export function getTodayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

export function getOrCreateLocalPlayerId(): string {
  try {
    const existing = localStorage.getItem(PLAYER_ID_STORAGE_KEY);
    if (existing && existing.length >= 6) return existing;
    const generated = `plt_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
    localStorage.setItem(PLAYER_ID_STORAGE_KEY, generated);
    return generated;
  } catch {
    return `plt_${Date.now().toString(36)}`;
  }
}

export function getDefaultCustomization(aircraftId: AircraftId): AircraftCustomization {
  const extraMeta = getExtraAircraftMeta(aircraftId);
  const defaultRegs: Partial<Record<AircraftId, string>> = {
    c172: 'N172YM',
    atr72: 'N72ATR',
    es30: 'SE-E30',
    kingair350: 'N350KA',
    learjet45: 'N45LJ',
    a320: 'N320YM',
    b737_700: 'N737YM',
    b738: 'N738YM',
    b737_max8: 'N8MAXY',
    b787_9: 'N789YM',
    a380: 'F-YMAX',
    concorde: 'G-YMAX',
    cyberfly: 'CYBRFLY',
  };
  return {
    aircraftId,
    useCustomPaint: false,
    fuselageTop: '#f8fafc',
    fuselageBottom: '#cbd5e1',
    accentStripe: '#0284c7',
    tailColor: '#1d4ed8',
    engineColor: '#1e293b',
    wingletColor: '#0ea5e9',
    registration: extraMeta?.registration || defaultRegs[aircraftId] || 'N100YM',
    cabinTrimColor: '#1e3a5f',
    cabinLighting: 'warm',
  };
}

export function computeFleetValue(owned: AircraftId[]): number {
  return owned.reduce((acc, id) => acc + (AIRCRAFT_FLEET[id]?.price || 0), 0);
}

export function getMissionProgress(
  missionId: string,
  state: PilotProgressionState
): { current: number; target: number; completed: boolean } {
  const def = PROGRESSION_MISSIONS.find((m) => m.id === missionId);
  const target = def?.targetCount ?? 1;
  let current = 0;
  switch (missionId) {
    case 'm_first_flight':
      current = state.totalFlightTimeSec >= 20 || state.totalLandings >= 1 ? 1 : 0;
      break;
    case 'm_5min_flight':
      current = Math.floor(state.totalFlightTimeSec / 60);
      break;
    case 'm_first_landing':
      current = state.totalLandings;
      break;
    case 'm_score_49':
      current = state.goodLandings >= 1 || state.bestLandingScore >= 49 ? 1 : 0;
      break;
    case 'm_buy_turboprop':
      current =
        state.ownedAircraft.includes('atr72') || state.ownedAircraft.includes('kingair350') ? 1 : 0;
      break;
    case 'm_5_landings':
      current = state.totalLandings;
      break;
    case 'm_fly_a320':
      current = state.flownAircraft.includes('a320') ? 1 : 0;
      break;
    case 'm_fly_b738':
      current = state.flownAircraft.includes('b738') ? 1 : 0;
      break;
    case 'm_20min_flight':
      current = Math.floor(state.totalFlightTimeSec / 60);
      break;
    case 'm_buy_widebody':
      current =
        state.ownedAircraft.includes('b787_9') || state.ownedAircraft.includes('a380') ? 1 : 0;
      break;
    case 'm_long_distance':
      current = Math.round(state.totalDistanceNm);
      break;
    case 'm_5_excellent':
      current = state.excellentLandings;
      break;
    case 'm_60min_flight':
      current = Math.floor(state.totalFlightTimeSec / 60);
      break;
    case 'm_unlock_concorde':
      current = state.ownedAircraft.includes('concorde') ? 1 : 0;
      break;
    default:
      current = 0;
  }
  const completed = current >= target || state.completedMissionIds.includes(missionId);
  return { current: Math.min(target, current), target, completed };
}

export function evaluateAchievementsAndMissions(
  prev: PilotProgressionState
): {
  next: PilotProgressionState;
  newlyCompletedMissions: ProgressionMissionDef[];
  newlyUnlockedAchievements: AchievementDef[];
} {
  const completedMissionSet = new Set(prev.completedMissionIds);
  const newlyCompletedMissions: ProgressionMissionDef[] = [];

  for (const m of PROGRESSION_MISSIONS) {
    if (!completedMissionSet.has(m.id)) {
      const prog = getMissionProgress(m.id, prev);
      if (prog.completed) {
        completedMissionSet.add(m.id);
        newlyCompletedMissions.push(m);
      }
    }
  }

  const achSet = new Set(prev.unlockedAchievementIds);
  const newlyUnlockedAchievements: AchievementDef[] = [];

  const jetIds: AircraftId[] = [
    'learjet45',
    'a320',
    'b737_700',
    'b738',
    'b737_max8',
    'b787_9',
    'a380',
    'concorde',
  ];

  const checks: Record<string, boolean> = {
    ach_first_flight: prev.totalFlightTimeSec >= 15 || prev.totalLandings >= 1,
    ach_first_landing: prev.totalLandings >= 1,
    ach_smooth_operator: prev.bestLandingScore >= 85 || prev.excellentLandings >= 1,
    ach_perfect_landing: prev.bestLandingScore >= 95 || prev.perfectLandings >= 1,
    ach_first_turboprop:
      prev.ownedAircraft.includes('atr72') || prev.ownedAircraft.includes('kingair350'),
    ach_first_jet: prev.ownedAircraft.some((id) => jetIds.includes(id)),
    ach_commercial_pilot: prev.level >= 16,
    ach_fleet_owner: prev.ownedAircraft.length >= 5,
    ach_long_distance: prev.totalDistanceNm >= 250,
    ach_concorde_legend: prev.ownedAircraft.includes('concorde'),
    ach_speed_demon: prev.maxSpeedKt >= 50000,
    ach_aviation_legend: prev.level >= 46,
  };

  for (const ach of ACHIEVEMENTS_CATALOG) {
    if (!achSet.has(ach.id) && checks[ach.id]) {
      achSet.add(ach.id);
      newlyUnlockedAchievements.push(ach);
    }
  }

  const next: PilotProgressionState = {
    ...prev,
    completedMissionIds: Array.from(completedMissionSet),
    unlockedAchievementIds: Array.from(achSet),
  };

  return { next, newlyCompletedMissions, newlyUnlockedAchievements };
}

export function createInitialProgressionState(
  dlcState?: DlcRewardsState,
  username = 'Captain'
): PilotProgressionState {
  const dlc = dlcState || loadDlcRewardsState();
  const ownedSet = new Set<AircraftId>(['c172']);

  // Preserve ANY aircraft unlocked via existing DLC rewards, owner shortcut, or prior legacy session!
  if (dlc.ownerUnlocked) {
    for (const id of AIRCRAFT_PROGRESSION_ORDER) {
      ownedSet.add(id);
    }
  } else {
    // Check if the player already had a saved legacy session before 2.0 (preserve their b738/a320/DLC unlocks!)
    let hadLegacyDlcSave = false;
    try {
      hadLegacyDlcSave = Boolean(localStorage.getItem('ymax_dlc_rewards_v1'));
    } catch {
      hadLegacyDlcSave = false;
    }
    if (hadLegacyDlcSave) {
      for (const id of dlc.unlockedAircraft) {
        if (AIRCRAFT_FLEET[id]) ownedSet.add(id);
      }
    } else {
      // Brand new 2.0 player starts with Cessna 172 Skyhawk (FREE, Level 1) + any explicitly redeemed DLC codes
      for (const id of dlc.unlockedAircraft) {
        if (id !== 'b738' && id !== 'a320' && AIRCRAFT_FLEET[id]) {
          ownedSet.add(id);
        }
      }
    }
  }

  const ownedAircraft = AIRCRAFT_PROGRESSION_ORDER.filter((id) => ownedSet.has(id));
  return {
    playerId: getOrCreateLocalPlayerId(),
    username,
    money: 0,
    xp: 0,
    level: 1,
    rank: 'Student Pilot',
    ownedAircraft,
    activeAircraftId: 'c172',
    customizations: {},
    totalFlightTimeSec: 0,
    totalDistanceNm: 0,
    totalLandings: 0,
    goodLandings: 0,
    excellentLandings: 0,
    perfectLandings: 0,
    bestLandingScore: 0,
    totalEarnings: 0,
    maxSpeedKt: 0,
    flownAircraft: [],
    completedMissionIds: [],
    claimedMissionIds: [],
    unlockedAchievementIds: [],
    claimedAchievementIds: [],
    dailyChallengeProgress: {},
    claimedChallengeIds: [],
    lastDailyResetDate: getTodayIsoDate(),
    lastFirstFlightDate: null,
    dailyStreakDay: 0,
    lastDailyLoginClaimDate: null,
    activeContractId: FLIGHT_CONTRACTS[0].id,
    completedContractIds: [],
    flightHistory: [],
    updatedAt: Date.now(),
  };
}

export function loadProgressionState(
  dlcState?: DlcRewardsState,
  fallbackUsername = 'Captain'
): PilotProgressionState {
  const dlc = dlcState || loadDlcRewardsState();
  try {
    const raw = localStorage.getItem(PROGRESSION_STORAGE_KEY);
    if (!raw) {
      const fresh = createInitialProgressionState(dlc, fallbackUsername);
      saveProgressionState(fresh);
      return fresh;
    }
    const parsed = JSON.parse(raw) as Partial<PilotProgressionState>;
    const ownedSet = new Set<AircraftId>(['c172']);
    if (Array.isArray(parsed.ownedAircraft)) {
      for (const id of parsed.ownedAircraft) {
        if (AIRCRAFT_FLEET[id as AircraftId]) ownedSet.add(id as AircraftId);
      }
    }
    // Always sync DLC unlocks & owner unlock into ownedAircraft
    if (dlc.ownerUnlocked) {
      for (const id of AIRCRAFT_PROGRESSION_ORDER) ownedSet.add(id);
    } else {
      for (const id of dlc.unlockedAircraft) {
        if (id !== 'b738' && id !== 'a320' && AIRCRAFT_FLEET[id]) {
          ownedSet.add(id);
        }
      }
    }

    const safeXp = Math.max(0, Number(parsed.xp) || 0);
    const levelInfo = getLevelInfoForXp(safeXp);
    const today = getTodayIsoDate();
    const needsDailyReset = parsed.lastDailyResetDate !== today;

    const ownedAircraft = AIRCRAFT_PROGRESSION_ORDER.filter((id) => ownedSet.has(id));
    const activeCandidate = parsed.activeAircraftId as AircraftId;
    const activeAircraftId: AircraftId =
      activeCandidate && ownedSet.has(activeCandidate) ? activeCandidate : 'c172';

    const state: PilotProgressionState = {
      playerId:
        typeof parsed.playerId === 'string' && parsed.playerId.length >= 6
          ? parsed.playerId
          : getOrCreateLocalPlayerId(),
      username:
        typeof parsed.username === 'string' && parsed.username.trim()
          ? parsed.username.trim().slice(0, 24)
          : fallbackUsername,
      money: Math.max(0, Math.round(Number(parsed.money) || 0)),
      xp: safeXp,
      level: levelInfo.level,
      rank: levelInfo.rank,
      ownedAircraft,
      activeAircraftId,
      customizations:
        parsed.customizations && typeof parsed.customizations === 'object'
          ? parsed.customizations
          : {},
      totalFlightTimeSec: Math.max(0, Number(parsed.totalFlightTimeSec) || 0),
      totalDistanceNm: Math.max(0, Number(parsed.totalDistanceNm) || 0),
      totalLandings: Math.max(0, Number(parsed.totalLandings) || 0),
      goodLandings: Math.max(0, Number(parsed.goodLandings) || 0),
      excellentLandings: Math.max(0, Number(parsed.excellentLandings) || 0),
      perfectLandings: Math.max(0, Number(parsed.perfectLandings) || 0),
      bestLandingScore: Math.max(0, Math.min(100, Number(parsed.bestLandingScore) || 0)),
      totalEarnings: Math.max(0, Number(parsed.totalEarnings) || 0),
      maxSpeedKt: Math.max(0, Number(parsed.maxSpeedKt) || 0),
      flownAircraft: Array.isArray(parsed.flownAircraft)
        ? parsed.flownAircraft.filter((id): id is AircraftId => Boolean(AIRCRAFT_FLEET[id as AircraftId]))
        : [],
      completedMissionIds: Array.isArray(parsed.completedMissionIds) ? parsed.completedMissionIds : [],
      claimedMissionIds: Array.isArray(parsed.claimedMissionIds) ? parsed.claimedMissionIds : [],
      unlockedAchievementIds: Array.isArray(parsed.unlockedAchievementIds)
        ? parsed.unlockedAchievementIds
        : [],
      claimedAchievementIds: Array.isArray(parsed.claimedAchievementIds)
        ? parsed.claimedAchievementIds
        : [],
      dailyChallengeProgress: needsDailyReset
        ? {}
        : parsed.dailyChallengeProgress && typeof parsed.dailyChallengeProgress === 'object'
        ? parsed.dailyChallengeProgress
        : {},
      claimedChallengeIds: needsDailyReset
        ? (Array.isArray(parsed.claimedChallengeIds) ? parsed.claimedChallengeIds : []).filter((id) =>
            id.startsWith('wc_')
          )
        : Array.isArray(parsed.claimedChallengeIds)
        ? parsed.claimedChallengeIds
        : [],
      lastDailyResetDate: today,
      lastFirstFlightDate:
        typeof parsed.lastFirstFlightDate === 'string' ? parsed.lastFirstFlightDate : null,
      dailyStreakDay: Math.max(0, Math.min(7, Number(parsed.dailyStreakDay) || 0)),
      lastDailyLoginClaimDate:
        typeof parsed.lastDailyLoginClaimDate === 'string' ? parsed.lastDailyLoginClaimDate : null,
      activeContractId:
        typeof parsed.activeContractId === 'string' ? parsed.activeContractId : FLIGHT_CONTRACTS[0].id,
      completedContractIds: Array.isArray(parsed.completedContractIds)
        ? parsed.completedContractIds
        : [],
      flightHistory: Array.isArray(parsed.flightHistory)
        ? (parsed.flightHistory.slice(0, 40) as FlightHistoryItem[])
        : [],
      updatedAt: Number(parsed.updatedAt) || Date.now(),
    };
    return state;
  } catch {
    return createInitialProgressionState(dlc, fallbackUsername);
  }
}

export function saveProgressionState(state: PilotProgressionState): void {
  try {
    localStorage.setItem(PROGRESSION_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore quota errors
  }
}

export function canPurchaseAircraft(
  aircraftId: AircraftId,
  state: PilotProgressionState
): { ok: boolean; reason?: string } {
  const spec = AIRCRAFT_FLEET[aircraftId];
  if (!spec) return { ok: false, reason: 'Aircraft not found.' };
  if (state.ownedAircraft.includes(aircraftId)) {
    return { ok: false, reason: 'Already owned.' };
  }
  if (state.level < spec.requiredLevel) {
    return {
      ok: false,
      reason: `Requires Pilot Level ${spec.requiredLevel} (current: Level ${state.level}).`,
    };
  }
  if (state.money < spec.price) {
    return {
      ok: false,
      reason: `Need $${(spec.price - state.money).toLocaleString()} more.`,
    };
  }
  return { ok: true };
}
