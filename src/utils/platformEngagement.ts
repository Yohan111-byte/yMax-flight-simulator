// Unified YMAX Platform Retention & Engagement Engine (MAGLEV + yMax flight)
// Tracks real Daily Challenges, Daily Return Streaks, Weekly/All-Time Leaderboards,
// and voluntary Shareable YMAX Cards — zero fake completions, 100% backed by real gameplay.

export type EngagementGame = 'maglev' | 'flight';

export interface DailyChallenge {
  id: string;
  game: EngagementGame;
  title: string;
  description: string;
  target: number;
  progress: number;
  rewardXp: number;
  rewardPoints: number;
  claimed: boolean;
  unit: string;
}

export interface LeaderboardEntry {
  id: string;
  runKey: string;
  playerName: string;
  game: EngagementGame;
  label: string;
  score: number;
  metricDisplay: string;
  timestamp: number;
}

export interface PlatformEngagementState {
  dayKey: string;
  streakDays: number;
  lastVisitDayKey: string;
  dailyChallenges: DailyChallenge[];
  leaderboard: LeaderboardEntry[];
  totalChallengesCompleted: number;
}

const STORAGE_KEY = 'ymax_platform_engagement_v3';

function getTodayKey(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getYesterdayKey(date = new Date()): string {
  const prev = new Date(date);
  prev.setDate(prev.getDate() - 1);
  return getTodayKey(prev);
}

function getWeekStartMs(now = Date.now()): number {
  const d = new Date(now);
  const day = d.getDay();
  const diff = d.getDate() - day;
  d.setDate(diff);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

function generateDailyChallengesForDay(dayKey: string): DailyChallenge[] {
  let hash = 0;
  for (let i = 0; i < dayKey.length; i++) {
    hash = (hash * 31 + dayKey.charCodeAt(i)) >>> 0;
  }

  const maglevPool: Array<Omit<DailyChallenge, 'id' | 'progress' | 'claimed'>> = [
    {
      game: 'maglev',
      title: 'Corridor Express Run',
      description: 'Complete 1 full journey in MAGLEV.',
      target: 1,
      rewardXp: 250,
      rewardPoints: 120,
      unit: 'run',
    },
    {
      game: 'maglev',
      title: 'Precision Station Stop',
      description: 'Achieve a clean stop within 28m of the terminal platform.',
      target: 1,
      rewardXp: 300,
      rewardPoints: 150,
      unit: 'stop',
    },
    {
      game: 'maglev',
      title: 'High-Speed Commuter',
      description: 'Reach 250+ km/h during any MAGLEV journey.',
      target: 250,
      rewardXp: 220,
      rewardPoints: 100,
      unit: 'km/h',
    },
  ];

  const flightPool: Array<Omit<DailyChallenge, 'id' | 'progress' | 'claimed'>> = [
    {
      game: 'flight',
      title: 'Smooth Touchdown',
      description: 'Complete 1 landing in yMax flight.',
      target: 1,
      rewardXp: 240,
      rewardPoints: 120,
      unit: 'landing',
    },
    {
      game: 'flight',
      title: 'Captain Departure',
      description: 'Complete 2 clean landings in yMax flight.',
      target: 2,
      rewardXp: 340,
      rewardPoints: 180,
      unit: 'landing',
    },
  ];

  const pickM1 = maglevPool[hash % maglevPool.length];
  const pickM2 = maglevPool[(hash + 1) % maglevPool.length];
  const pickF1 = flightPool[hash % flightPool.length];

  return [
    { ...pickM1, id: `dc_m1_${dayKey}`, progress: 0, claimed: false },
    { ...pickM2, id: `dc_m2_${dayKey}`, progress: 0, claimed: false },
    { ...pickF1, id: `dc_f1_${dayKey}`, progress: 0, claimed: false },
  ];
}

export function resetEngagementState(): PlatformEngagementState {
  const today = getTodayKey();
  const fresh: PlatformEngagementState = {
    dayKey: today,
    streakDays: 1,
    lastVisitDayKey: today,
    dailyChallenges: generateDailyChallengesForDay(today),
    leaderboard: [],
    totalChallengesCompleted: 0,
  };
  try {
    localStorage.removeItem('ymax_platform_engagement_v2');
    localStorage.setItem(STORAGE_KEY, JSON.stringify(fresh));
  } catch {
    // ignore
  }
  return fresh;
}

export function loadEngagementState(): PlatformEngagementState {
  const today = getTodayKey();
  const yesterday = getYesterdayKey();

  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as PlatformEngagementState;
      let streakDays = Math.max(1, Number(parsed.streakDays || 1));
      if (parsed.lastVisitDayKey !== today) {
        streakDays = parsed.lastVisitDayKey === yesterday ? streakDays + 1 : 1;
      }
      const needsResetChallenges =
        parsed.dayKey !== today ||
        !Array.isArray(parsed.dailyChallenges) ||
        parsed.dailyChallenges.some((c) => c.game !== 'maglev' && c.game !== 'flight');
      const next: PlatformEngagementState = {
        dayKey: today,
        streakDays,
        lastVisitDayKey: today,
        dailyChallenges: needsResetChallenges
          ? generateDailyChallengesForDay(today)
          : parsed.dailyChallenges,
        leaderboard: Array.isArray(parsed.leaderboard)
          ? parsed.leaderboard
              .filter((e) => e.game === 'maglev' || e.game === 'flight')
              .slice(0, 120)
          : [],
        totalChallengesCompleted: Number(parsed.totalChallengesCompleted || 0),
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      return next;
    }
  } catch {
    // ignore storage errors
  }

  return resetEngagementState();
}

function saveEngagementState(state: PlatformEngagementState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore
  }
}

export function recordMaglevRunEngagement(params: {
  playerName: string;
  journeyName: string;
  trainName: string;
  maxSpeedKmh: number;
  perfectStop: boolean;
  xpEarned: number;
  elapsedSec: number;
}): PlatformEngagementState {
  const state = loadEngagementState();

  state.dailyChallenges = state.dailyChallenges.map((c) => {
    if (c.game !== 'maglev') return c;
    if (c.unit === 'run') {
      return { ...c, progress: Math.min(c.target, c.progress + 1) };
    }
    if (c.unit === 'stop' && params.perfectStop) {
      return { ...c, progress: Math.min(c.target, c.progress + 1) };
    }
    if (c.unit === 'km/h') {
      return { ...c, progress: Math.min(c.target, Math.max(c.progress, Math.round(params.maxSpeedKmh))) };
    }
    return c;
  });

  const runKey = `maglev_${params.journeyName}_${Math.round(params.elapsedSec)}_${Math.round(params.maxSpeedKmh)}_${Math.floor(Date.now() / 4000)}`;
  if (!state.leaderboard.some((e) => e.runKey === runKey)) {
    const score = Math.round(params.xpEarned + Math.min(2000, params.maxSpeedKmh * 1.4));
    state.leaderboard.unshift({
      id: `lb_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      runKey,
      playerName: params.playerName || 'Pilot',
      game: 'maglev',
      label: `${params.journeyName} · ${params.trainName}`,
      score,
      metricDisplay: `${score.toLocaleString()} pts`,
      timestamp: Date.now(),
    });
    state.leaderboard = state.leaderboard.sort((a, b) => b.score - a.score).slice(0, 120);
  }

  saveEngagementState(state);
  return state;
}

export function recordFlightLandingEngagement(params: {
  playerName: string;
  airportCode: string;
  grade: string;
  score: number;
}): PlatformEngagementState {
  const state = loadEngagementState();
  state.dailyChallenges = state.dailyChallenges.map((c) => {
    if (c.game !== 'flight') return c;
    return { ...c, progress: Math.min(c.target, c.progress + 1) };
  });

  const runKey = `fl_${params.airportCode}_${Math.round(params.score)}_${Math.floor(Date.now() / 4000)}`;
  if (!state.leaderboard.some((e) => e.runKey === runKey)) {
    state.leaderboard.unshift({
      id: `lb_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      runKey,
      playerName: params.playerName || 'Captain',
      game: 'flight',
      label: `${params.airportCode} · Grade ${params.grade}`,
      score: Math.round(params.score),
      metricDisplay: `${Math.round(params.score).toLocaleString()} pts`,
      timestamp: Date.now(),
    });
    state.leaderboard = state.leaderboard.sort((a, b) => b.score - a.score).slice(0, 120);
  }

  saveEngagementState(state);
  return state;
}

export function claimDailyChallenge(
  challengeId: string
): { state: PlatformEngagementState; rewardXp: number; rewardPoints: number } | null {
  const state = loadEngagementState();
  const target = state.dailyChallenges.find((c) => c.id === challengeId);
  if (!target || target.claimed || target.progress < target.target) return null;

  target.claimed = true;
  state.totalChallengesCompleted += 1;
  saveEngagementState(state);
  return {
    state,
    rewardXp: target.rewardXp,
    rewardPoints: target.rewardPoints,
  };
}

export function getFilteredLeaderboard(
  state: PlatformEngagementState,
  scope: 'weekly' | 'all_time',
  gameFilter: 'all' | EngagementGame
): LeaderboardEntry[] {
  const weekStart = getWeekStartMs();
  return state.leaderboard
    .filter((entry) => {
      if (scope === 'weekly' && entry.timestamp < weekStart) return false;
      if (gameFilter !== 'all' && entry.game !== gameFilter) return false;
      return true;
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, 20);
}

/** Generate a crisp shareable YMAX Profile / Milestone PNG Card on canvas and trigger download */
export function downloadYmaxShareCard(card: {
  playerName: string;
  headline: string;
  subtitle: string;
  stats: Array<{ label: string; value: string }>;
  streakDays: number;
}): void {
  const canvas = document.createElement('canvas');
  canvas.width = 1200;
  canvas.height = 630;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const bg = ctx.createLinearGradient(0, 0, 1200, 630);
  bg.addColorStop(0, '#0b1220');
  bg.addColorStop(0.55, '#13223e');
  bg.addColorStop(1, '#091426');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 1200, 630);

  ctx.strokeStyle = 'rgba(138, 180, 248, 0.32)';
  ctx.lineWidth = 3;
  ctx.strokeRect(28, 28, 1144, 574);

  ctx.fillStyle = '#8ab4f8';
  ctx.font = '800 26px sans-serif';
  ctx.fillText('YMAX FSIM · MAGLEV · YMAX FLIGHT', 64, 92);

  ctx.fillStyle = '#a5f3fc';
  ctx.font = '700 22px monospace';
  ctx.textAlign = 'right';
  ctx.fillText(`STREAK ${card.streakDays}D`, 1136, 92);
  ctx.textAlign = 'left';

  ctx.fillStyle = '#ffffff';
  ctx.font = '900 58px sans-serif';
  ctx.fillText(card.headline.slice(0, 34), 64, 198);

  ctx.fillStyle = '#cbd5e1';
  ctx.font = '600 28px sans-serif';
  ctx.fillText(`${card.playerName} · ${card.subtitle.slice(0, 48)}`, 64, 248);

  const cols = card.stats.slice(0, 4);
  const cardW = (1072 - (cols.length - 1) * 20) / Math.max(1, cols.length);
  cols.forEach((st, i) => {
    const x = 64 + i * (cardW + 20);
    const y = 310;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.07)';
    ctx.beginPath();
    ctx.roundRect(x, y, cardW, 175, 24);
    ctx.fill();
    ctx.strokeStyle = 'rgba(138, 180, 248, 0.35)';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = '#94a3b8';
    ctx.font = '700 20px sans-serif';
    ctx.fillText(st.label.toUpperCase(), x + 24, y + 52);

    ctx.fillStyle = '#ffffff';
    ctx.font = '900 42px monospace';
    ctx.fillText(st.value.slice(0, 14), x + 24, y + 124);
  });

  ctx.fillStyle = '#8ab4f8';
  ctx.font = '700 22px sans-serif';
  ctx.fillText('PLAY TOGETHER ON YMAX FSIM — CHALLENGE MY SCORE!', 64, 558);

  const link = document.createElement('a');
  link.download = `ymax-card-${Date.now()}.png`;
  link.href = canvas.toDataURL('image/png');
  link.click();
}
