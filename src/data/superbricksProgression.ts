import {
  ChallengeModifier,
  DailyMissionState,
  GameplayRunResult,
  HitEffectId,
  StageThemeId,
  SuperBricksGameMode,
  SuperBricksProfile,
  TileSkinId,
  TrailStyleId,
} from '../types/superbricks';

const STORAGE_KEY = 'superbricks_profile_v2_real';

export interface GameModeDef {
  id: SuperBricksGameMode;
  name: string;
  tagline: string;
  accent: string;
  category: 'Core' | 'Challenge' | 'Competitive' | 'Campaign';
}

export const SUPERBRICKS_GAME_MODES: GameModeDef[] = [
  { id: 'classic', name: 'Classic', tagline: 'Pure falling brick rhythm synced to real song beats', accent: '#ff2a85', category: 'Core' },
  { id: 'arcade', name: 'Arcade', tagline: 'Escalating tempo waves & combo fireworks', accent: '#00e5ff', category: 'Core' },
  { id: 'endless', name: 'Endless', tagline: 'Non-stop marathon while the real track loops seamlessly', accent: '#a855f7', category: 'Core' },
  { id: 'zen', name: 'Zen', tagline: 'Relaxed no-fail flow — enjoy the music stress-free', accent: '#00f5d4', category: 'Core' },
  { id: 'hardcore', name: 'Hardcore', tagline: 'Tight judgment windows & 3-miss shield defeat', accent: '#f43f5e', category: 'Challenge' },
  { id: 'survival', name: 'Survival', tagline: 'Drain shield bar on misses, recover on Perfect streaks', accent: '#fb923c', category: 'Challenge' },
  { id: 'time_attack', name: 'Time Attack', tagline: '45-second blitz for maximum raw score', accent: '#facc15', category: 'Challenge' },
  { id: 'speed_challenge', name: 'Speed Challenge', tagline: 'High-velocity turbo lanes with 1.5x score bonus', accent: '#38bdf8', category: 'Challenge' },
  { id: 'boss_battle', name: 'Boss Battle', tagline: 'Multi-stage musical boss encounters with HP bar', accent: '#ef4444', category: 'Campaign' },
  { id: 'daily_challenge', name: 'Daily Challenge', tagline: 'Curated daily real hit & modifier for bonus gems', accent: '#ec4899', category: 'Challenge' },
  { id: 'weekly_tournament', name: 'Weekly Tournament', tagline: 'Climb the seasonal bracket & claim championship trophies', accent: '#eab308', category: 'Competitive' },
  { id: 'multiplayer_race', name: 'Multiplayer Race', tagline: 'Live rival ghost race to the finish line', accent: '#22d3ee', category: 'Competitive' },
  { id: 'two_player', name: 'Two Player', tagline: 'Split-screen head-to-head on 1 keyboard or touchscreen', accent: '#f472b6', category: 'Competitive' },
  { id: 'practice', name: 'Practice', tagline: 'Slower training with live timing offset feedback', accent: '#34d399', category: 'Core' },
  { id: 'story', name: 'Story', tagline: '5 neon chapters starring your Top 10 hits', accent: '#c084fc', category: 'Campaign' },
  { id: 'world_tour', name: 'World Tour', tagline: 'Unlock 5 futuristic musical worlds as you level up', accent: '#60a5fa', category: 'Campaign' },
  { id: 'rhythm_puzzle', name: 'Rhythm Puzzle', tagline: 'Symmetrical pattern mastery challenge', accent: '#fb7185', category: 'Challenge' },
  { id: 'championship', name: 'Championship', tagline: 'SUPERBRICKS Grand Championship gauntlet', accent: '#fbbf24', category: 'Competitive' },
  { id: 'custom_song', name: 'Custom Song Mode', tagline: 'Play your custom charts & imported MP3 files', accent: '#a78bfa', category: 'Core' },
];

export const CHALLENGE_MODIFIERS: { id: ChallengeModifier; name: string; desc: string; scoreMult: number }[] = [
  { id: 'none', name: 'Standard', desc: 'Balanced classic gameplay', scoreMult: 1.0 },
  { id: 'bpm_surge', name: 'BPM Challenge', desc: '+12% faster beat tempo', scoreMult: 1.2 },
  { id: 'accuracy_95', name: 'Accuracy 95%+', desc: 'Stay above 95% accuracy to win', scoreMult: 1.25 },
  { id: 'no_miss', name: 'No-Miss Challenge', desc: 'Single miss ends the run instantly', scoreMult: 1.45 },
  { id: 'one_hand', name: 'One-Hand Mode', desc: 'Compact 3-lane ergonomic patterns (V, B, N)', scoreMult: 1.1 },
  { id: 'reverse', name: 'Reverse Upside-Down', desc: 'Bricks rise upward to top hit zone', scoreMult: 1.3 },
  { id: 'invisible', name: 'Invisible Tiles', desc: 'Tiles fade out right before the hit line', scoreMult: 1.5 },
  { id: 'sudden_speed', name: 'Sudden Speed', desc: 'Dynamic mid-song speed waves', scoreMult: 1.3 },
  { id: 'slow_motion', name: 'Slow-Mo Practice', desc: '0.82x relaxed speed for practicing', scoreMult: 0.75 },
  { id: 'rhythm_memory', name: 'Rhythm Memory', desc: 'Periodic flash-and-fade memory bars', scoreMult: 1.35 },
  { id: 'adaptive', name: 'Adaptive Difficulty', desc: 'Speed scales smoothly with your live combo', scoreMult: 1.15 },
  { id: 'double_score', name: 'Double-Score Event', desc: '2x Score surge event bonus', scoreMult: 2.0 },
];

export interface StoreItem {
  id: string;
  kind: 'skin' | 'theme' | 'effect' | 'trail' | 'frame' | 'card_pack';
  value: string;
  name: string;
  description: string;
  rarity: 'Common' | 'Rare' | 'Epic' | 'Legendary';
  priceCoins: number;
  priceGems?: number;
  previewColor: string;
}

export const STORE_CATALOG: StoreItem[] = [
  { id: 'sk_holo', kind: 'skin', value: 'holographic', name: 'Holographic Tiles', description: 'Iridescent prism shift reacting to song time', rarity: 'Epic', priceCoins: 450, previewColor: '#f0abfc' },
  { id: 'sk_glass', kind: 'skin', value: 'transparent_glass', name: 'Transparent Glass', description: 'Crystal clear neon-rimmed translucent bricks', rarity: 'Rare', priceCoins: 300, previewColor: '#38bdf8' },
  { id: 'sk_rainbow', kind: 'skin', value: 'rainbow_prism', name: 'Rainbow Spectrum', description: 'Full-spectrum animated chromatic tiles', rarity: 'Legendary', priceCoins: 900, priceGems: 15, previewColor: '#ec4899' },
  { id: 'sk_gold', kind: 'skin', value: 'golden_crown', name: 'Golden Crown', description: 'Polished championship gold bricks', rarity: 'Legendary', priceCoins: 1100, priceGems: 20, previewColor: '#fbbf24' },
  { id: 'sk_anim', kind: 'skin', value: 'animated_gradient', name: 'Animated Gradient', description: 'Pulsing hot-pink to electric-cyan waves', rarity: 'Epic', priceCoins: 550, previewColor: '#ff2a85' },
  { id: 'sk_cyber', kind: 'skin', value: 'cyber_cyan', name: 'Cyber Cyan', description: 'Electric sapphire & cyan arcade finish', rarity: 'Common', priceCoins: 200, previewColor: '#22d3ee' },
  { id: 'sk_void', kind: 'skin', value: 'void_amethyst', name: 'Void Amethyst', description: 'Deep ultraviolet crystal bricks', rarity: 'Rare', priceCoins: 350, previewColor: '#a855f7' },
  { id: 'sk_solar', kind: 'skin', value: 'solar_flare', name: 'Solar Flare', description: 'Molten orange & crimson ember tiles', rarity: 'Epic', priceCoins: 500, previewColor: '#fb923c' },
  { id: 'sk_frost', kind: 'skin', value: 'frost_crystal', name: 'Frost Crystal', description: 'Arctic glacier ice-cut tiles', rarity: 'Rare', priceCoins: 350, previewColor: '#bae6fd' },
  { id: 'th_galaxy', kind: 'theme', value: 'galaxy', name: 'Galaxy Nebula Stage', description: 'Deep cosmos starfield with nebula pulse', rarity: 'Rare', priceCoins: 300, previewColor: '#7c3aed' },
  { id: 'th_underwater', kind: 'theme', value: 'underwater', name: 'Underwater Abyss', description: 'Rising glowing bubbles & deep ocean glow', rarity: 'Rare', priceCoins: 300, previewColor: '#06b6d4' },
  { id: 'th_fire', kind: 'theme', value: 'fire', name: 'Inferno Fire Stage', description: 'Rising embers & scorching crimson stage', rarity: 'Epic', priceCoins: 450, previewColor: '#ef4444' },
  { id: 'th_ice', kind: 'theme', value: 'ice', name: 'Frozen Glacier Stage', description: 'Snowflakes & crystalline aurora lights', rarity: 'Epic', priceCoins: 450, previewColor: '#38bdf8' },
  { id: 'th_storm', kind: 'theme', value: 'weather_storm', name: 'Dynamic Storm Weather', description: 'Live neon rainstorm & reactive atmosphere', rarity: 'Epic', priceCoins: 500, previewColor: '#60a5fa' },
  { id: 'th_snow', kind: 'theme', value: 'weather_snow', name: 'Dynamic Snowfall', description: 'Drifting midnight neon snow', rarity: 'Rare', priceCoins: 350, previewColor: '#e0f2fe' },
  { id: 'th_holiday', kind: 'theme', value: 'holiday_festive', name: 'Holiday Winter Lights', description: 'Seasonal festive shimmer backdrop', rarity: 'Legendary', priceCoins: 650, previewColor: '#f472b6' },
  { id: 'fx_fireworks', kind: 'effect', value: 'fireworks', name: 'Combo Fireworks', description: 'Explosive multi-color spark bursts on hits', rarity: 'Legendary', priceCoins: 700, previewColor: '#ff2a85' },
  { id: 'fx_shock', kind: 'effect', value: 'shockwave', name: 'Sonic Shockwave', description: 'Expanding neon impact rings on hit line', rarity: 'Rare', priceCoins: 350, previewColor: '#00e5ff' },
  { id: 'fx_plasma', kind: 'effect', value: 'plasma_arc', name: 'Plasma Arc', description: 'Electric spark rays on every Perfect', rarity: 'Epic', priceCoins: 550, previewColor: '#a855f7' },
  { id: 'tr_prism', kind: 'trail', value: 'prism', name: 'Prism Light Trail', description: 'Crystalline cyan wake behind falling bricks', rarity: 'Rare', priceCoins: 300, previewColor: '#00e5ff' },
  { id: 'tr_laser', kind: 'trail', value: 'laser', name: 'Laser Hot-Pink Trail', description: 'High-energy magenta neon trails', rarity: 'Epic', priceCoins: 480, previewColor: '#ff2a85' },
  { id: 'fr_prism', kind: 'frame', value: 'frame_prism', name: 'Prism Champion Frame', description: 'Luminous neon pink-cyan avatar frame', rarity: 'Epic', priceCoins: 400, previewColor: '#ff2a85' },
  { id: 'fr_gold', kind: 'frame', value: 'frame_gold', name: 'Grandmaster Gold Frame', description: 'Championship golden avatar border', rarity: 'Legendary', priceCoins: 850, previewColor: '#fbbf24' },
];

export interface AchievementDef {
  id: string;
  name: string;
  description: string;
  rewardCoins: number;
  rewardGems: number;
  secret?: boolean;
}

export const ACHIEVEMENTS_LIST: AchievementDef[] = [
  { id: 'ach_first_clear', name: 'First Encore', description: 'Complete your very first real song in SuperBricks', rewardCoins: 200, rewardGems: 5 },
  { id: 'ach_level_3', name: 'Rising Rhythm Star', description: 'Reach Player Level 3 to unlock Normal & Pop tiers', rewardCoins: 300, rewardGems: 10 },
  { id: 'ach_level_10', name: 'Chart Climber', description: 'Reach Player Level 10 to unlock Expert hits', rewardCoins: 650, rewardGems: 20 },
  { id: 'ach_combo_50', name: 'Neon Flow', description: 'Reach a 50+ combo in a single run', rewardCoins: 250, rewardGems: 8 },
  { id: 'ach_combo_150', name: 'Unstoppable Pulse', description: 'Reach a 150+ combo in a single run', rewardCoins: 500, rewardGems: 15 },
  { id: 'ach_s_rank', name: 'Precision Virtuoso', description: 'Earn an S or S+ rank with 94%+ accuracy', rewardCoins: 400, rewardGems: 12 },
  { id: 'ach_phonk_fan', name: 'Phonk Drift King', description: 'Clear any Phonk / Brazilian Funk track', rewardCoins: 250, rewardGems: 8 },
  { id: 'ach_boss_slayer', name: 'Boss Breaker', description: 'Defeat a musical Boss in Boss Battle mode', rewardCoins: 600, rewardGems: 20 },
  { id: 'ach_custom_maker', name: 'Chart Architect', description: 'Import an MP3, create a custom chart, or request a song', rewardCoins: 250, rewardGems: 10 },
  { id: 'ach_secret_dev', name: 'Secret Dev Challenge', description: 'Clear a song with Invisible or Reverse modifier active', rewardCoins: 900, rewardGems: 35, secret: true },
  { id: 'ach_secret_no_miss', name: 'Flawless Legend', description: 'Finish a song with 0 misses', rewardCoins: 800, rewardGems: 30, secret: true },
];

export const STORY_CHAPTERS = [
  { chapter: 1, title: 'Chapter 1: First Beat', worldId: 'neon_metropolis', songTitle: 'The Nights', rewardCoins: 300, desc: 'Kick off your rhythm journey with The Nights — Avicii.' },
  { chapter: 2, title: 'Chapter 2: Pop Horizon', worldId: 'cyber_highway', songTitle: 'Sapphire', rewardCoins: 450, desc: 'Ride glowing neon highways to Sapphire — Ed Sheeran.' },
  { chapter: 3, title: 'Chapter 3: Phonk Arena', worldId: 'astral_citadel', songTitle: 'PASSO BEM SOLTO', rewardCoins: 700, desc: 'Conquer bass-boosted Brazilian Phonk in PASSO BEM SOLTO.' },
  { chapter: 4, title: 'Chapter 4: Golden Horizon', worldId: 'prism_ocean', songTitle: 'Golden Hour', rewardCoins: 850, desc: 'Master sweeping piano arpeggios in Golden Hour — JVKE.' },
  { chapter: 5, title: 'Chapter 5: Starlight Finale', worldId: 'omega_core', songTitle: 'A Sky Full of Stars', rewardCoins: 1500, desc: 'Close the World Tour under a glowing galaxy of beats.' },
];

export const COLLECTIBLE_CARDS = [
  { id: 'card_phonk_01', name: 'Phonk 808 Relic', genre: 'Phonk', rarity: 'Epic', accent: '#ff2a85' },
  { id: 'card_sad_01', name: 'Midnight Raindrop', genre: 'Sad', rarity: 'Rare', accent: '#60a5fa' },
  { id: 'card_happy_01', name: 'Sunroof Gold', genre: 'Happy', rarity: 'Rare', accent: '#00f5d4' },
  { id: 'card_pop_01', name: 'Sapphire Prism', genre: 'Pop', rarity: 'Epic', accent: '#f472b6' },
  { id: 'card_edm_01', name: 'Avicii Starlight', genre: 'EDM', rarity: 'Legendary', accent: '#38bdf8' },
  { id: 'card_kpop_01', name: 'Neon Idol Crown', genre: 'K-Pop', rarity: 'Legendary', accent: '#fbbf24' },
];

export const ANNOUNCEMENTS = [
  { id: 'ann_1', title: 'SuperBricks — 100% Hardware Audio-Clock Sync!', date: 'Dec 2026', body: 'Complete rhythm & physics overhaul: 100% hardware-clock audio sync with scrolling beat barlines, spring-damper receptor pads, and a live Early / Perfect / Late timing gauge.' },
  { id: 'ann_2', title: 'Star Level Progression (10 ★ = +1 Level)', date: 'Season 1', body: 'Earn 3 Stars for Perfect, 2 Stars for Mid, and 1 Star for completing any song. Every 10 Stars levels you up and unlocks new song tiers!' },
  { id: 'ann_3', title: 'Dynamic Song Backgrounds Enabled', date: 'New Feature', body: 'Every song shifts its stage background to match its vibe, or swap among 10 live backgrounds right from Gameplay or Settings!' },
];

export const PLAYER_TITLES = [
  'Rhythm Rookie',
  'Neon Striker',
  'Phonk Drifter',
  'Combo Virtuoso',
  'Chart Legend',
  'SuperBricks Champion',
];

export function getTodayDateStr(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function xpForLevel(level: number): number {
  return Math.round(180 * Math.pow(level, 1.28));
}

export function computeLevelFromStars(totalStars: number): {
  level: number;
  totalStars: number;
  starsInLevel: number;
  starsPerLevel: number;
  starsToNext: number;
  pct: number;
} {
  const safeStars = Math.max(0, Math.floor(Number.isFinite(totalStars) ? totalStars : 0));
  const starsPerLevel = 10;
  const level = 1 + Math.floor(safeStars / starsPerLevel);
  const starsInLevel = safeStars % starsPerLevel;
  const starsToNext = starsPerLevel - starsInLevel;
  const pct = Math.round((starsInLevel / starsPerLevel) * 100);
  return { level, totalStars: safeStars, starsInLevel, starsPerLevel, starsToNext, pct };
}

export function computeLevelFromXp(xp: number): { level: number; currentXp: number; nextLevelXp: number; pct: number } {
  let lvl = 1;
  let rem = Math.max(0, Math.floor(xp));
  while (rem >= xpForLevel(lvl) && lvl < 999) {
    rem -= xpForLevel(lvl);
    lvl++;
  }
  const next = xpForLevel(lvl);
  return { level: lvl, currentXp: rem, nextLevelXp: next, pct: Math.min(100, Math.round((rem / next) * 100)) };
}

function createInitialMissions(): DailyMissionState[] {
  return [
    { id: 'm_play_2', title: 'Warm Up Set', description: 'Complete 2 real songs in any mode', target: 2, progress: 0, rewardCoins: 250, rewardGems: 6, claimed: false },
    { id: 'm_perfect_40', title: 'On-Beat Precision', description: 'Hit 40 Perfect notes total', target: 40, progress: 0, rewardCoins: 300, rewardGems: 8, claimed: false },
    { id: 'm_combo_35', title: 'Combo Climber', description: 'Reach a 35+ combo streak', target: 35, progress: 0, rewardCoins: 350, rewardGems: 10, claimed: false },
    { id: 'm_mystery', title: 'Genre Explorer', description: 'Clear a Phonk, Sad, Pop, or Happy track with 80%+ accuracy', target: 1, progress: 0, rewardCoins: 450, rewardGems: 15, claimed: false, isMystery: true },
  ];
}

export function createDefaultProfile(): SuperBricksProfile {
  const today = getTodayDateStr();
  return {
    playerName: 'NeonPlayer',
    title: 'Rhythm Rookie',
    isGuest: true,
    xp: 0,
    level: 1,
    totalStars: 0,
    coins: 1200,
    gems: 45,
    streakDays: 1,
    lastLoginDate: today,
    claimedStreakDays: [],
    claimedWeeklyDays: [],
    lastSpinDate: '',
    luckyChestsOpened: 0,
    totalNotesHit: 0,
    totalPerfects: 0,
    totalGamesPlayed: 0,
    bestGlobalCombo: 0,
    unlockedSongIds: [],
    favoriteSongIds: [],
    recentSongIds: [],
    playlists: [],
    songRecords: {},
    unlockedSkins: ['neon_pink', 'cyber_cyan', 'custom_editor'],
    unlockedThemes: ['neon_stage', 'galaxy', 'underwater', 'fire', 'ice', 'weather_storm', 'weather_snow', 'holiday_festive', 'boss_arena', 'custom_bg'],
    unlockedEffects: ['neon_burst', 'starlight', 'fireworks'],
    unlockedTrails: ['aurora', 'stardust', 'laser', 'none'],
    unlockedFrames: ['frame_default'],
    unlockedBadges: ['badge_founder'],
    unlockedAchievements: [],
    collectibleCardIds: ['card_pop_01'],
    completedStoryChapters: [],
    unlockedWorlds: ['neon_metropolis'],
    equippedSkin: 'neon_pink',
    equippedShape: 'bevel',
    equippedTheme: 'neon_stage',
    equippedEffect: 'neon_burst',
    equippedTrail: 'aurora',
    equippedSfx: 'synth_crystal',
    equippedBadge: 'badge_founder',
    customTileDesign: {
      primaryColor: '#ff2a85',
      secondaryColor: '#7c3aed',
      borderColor: '#ffffff',
      glowIntensity: 0.85,
      opacity: 0.96,
    },
    customBackgroundDesign: {
      topColor: '#090314',
      midColor: '#250a3d',
      bottomColor: '#05020c',
      gridColor: '#ff2a85',
      particleColor: '#00e5ff',
    },
    avatar: {
      bgColor: '#ff2a85',
      accentColor: '#00e5ff',
      symbol: 'SB',
      frameId: 'frame_default',
    },
    settings: {
      controlMode: 'hybrid',
      beatPace: 'medium', // Slow (less beats) | Medium (med beats) | Fast (more beats)
      lanes: 3, // Default 3 lanes = Laptop Mode V, B, N shown at start of all games!
      tileSpeed: 0.88, // A little slower & super smooth!
      tileSize: 'large', // Medium rectangle tiles default
      extraTouchMode: false, // Extra Touch Mode (XL tiles) — OFF by default
      dynamicSongBackground: true, // Auto-changes background per song vibe!
      audioOffsetMs: 0,
      masterVolume: 0.85,
      musicVolume: 0.92,
      sfxVolume: 0.72,
      menuMusicEnabled: false,
      hapticsEnabled: true,
      colorblindMode: 'none',
      highContrast: false,
      reducedMotion: false,
      orientationLock: 'auto',
      showKeyHints: true,
      showVisualizer: true,
      colorSyncBeat: true,
      adaptiveDifficulty: false,
    },
    missions: createInitialMissions(),
    replays: [],
    customSongs: [],
    songRequests: [],
    weeklyHistory: [
      { day: 'Mon', games: 1, avgAcc: 92, score: 12400 },
      { day: 'Tue', games: 2, avgAcc: 94, score: 22900 },
      { day: 'Wed', games: 1, avgAcc: 91, score: 14200 },
      { day: 'Thu', games: 3, avgAcc: 95, score: 38500 },
      { day: 'Fri', games: 2, avgAcc: 94, score: 24100 },
      { day: 'Sat', games: 4, avgAcc: 96, score: 48200 },
      { day: 'Sun', games: 2, avgAcc: 95, score: 29800 },
    ],
    tutorialCompleted: false,
  };
}

export function loadSuperBricksProfile(): SuperBricksProfile {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createDefaultProfile();
    const parsed = JSON.parse(raw) as Partial<SuperBricksProfile>;
    const def = createDefaultProfile();
    const mergedRecords = parsed.songRecords || {};
    const inferredStars =
      typeof parsed.totalStars === 'number' && Number.isFinite(parsed.totalStars)
        ? parsed.totalStars
        : Object.values(mergedRecords).reduce((sum, r) => sum + (r.stars || 0), 0);
    const starLvl = computeLevelFromStars(inferredStars).level;
    return {
      ...def,
      ...parsed,
      totalStars: inferredStars,
      level: starLvl,
      settings: { ...def.settings, ...(parsed.settings || {}) },
      avatar: { ...def.avatar, ...(parsed.avatar || {}) },
      customTileDesign: { ...def.customTileDesign, ...(parsed.customTileDesign || {}) },
      customBackgroundDesign: { ...def.customBackgroundDesign, ...(parsed.customBackgroundDesign || {}) },
    };
  } catch {
    return createDefaultProfile();
  }
}

export function saveSuperBricksProfile(profile: SuperBricksProfile): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(profile));
  } catch {
    // ignore storage quota errors
  }
}

export function isSongUnlocked(
  song: { id: string; requiredLevel: number; isCustom?: boolean; isRequested?: boolean },
  profile: SuperBricksProfile
): boolean {
  if (song.isCustom || song.isRequested) return true;
  if (song.requiredLevel <= 1) return true;
  const starLevel = computeLevelFromStars(profile.totalStars || 0).level;
  if (Math.max(profile.level, starLevel) >= song.requiredLevel) return true;
  if (profile.unlockedSongIds.includes(song.id)) return true;
  return false;
}

export function applyRunResultToProfile(
  prev: SuperBricksProfile,
  res: GameplayRunResult
): SuperBricksProfile {
  const newXp = prev.xp + res.xpEarned;
  const earnedStars = Math.max(1, Math.min(3, Math.round(res.stars || 1)));
  const newTotalStars = (prev.totalStars || 0) + earnedStars;
  const lvl = computeLevelFromStars(newTotalStars).level;

  const oldRec = prev.songRecords[res.song.id];
  const updatedRec = {
    songId: res.song.id,
    bestScore: Math.max(oldRec?.bestScore || 0, res.score),
    bestAccuracy: Math.max(oldRec?.bestAccuracy || 0, res.accuracy),
    bestCombo: Math.max(oldRec?.bestCombo || 0, res.maxCombo),
    stars: Math.max(oldRec?.stars || 0, res.stars),
    grade: !oldRec || res.score >= oldRec.bestScore ? res.grade : oldRec.grade,
    plays: (oldRec?.plays || 0) + 1,
    lastPlayedAt: Date.now(),
  };

  const recentSongIds = [
    res.song.id,
    ...prev.recentSongIds.filter((id) => id !== res.song.id),
  ].slice(0, 30);

  const missions = prev.missions.map((m) => {
    if (m.claimed) return m;
    let p = m.progress;
    if (m.id === 'm_play_2') p = Math.min(m.target, p + 1);
    if (m.id === 'm_perfect_40') p = Math.min(m.target, p + res.perfectCount);
    if (m.id === 'm_combo_35') p = Math.min(m.target, Math.max(p, res.maxCombo));
    if (
      m.id === 'm_mystery' &&
      res.accuracy >= 80 &&
      (res.song.genre === 'Phonk' ||
        res.song.genre === 'Sad' ||
        res.song.genre === 'Happy' ||
        res.song.genre === 'Pop')
    ) {
      p = 1;
    }
    return { ...m, progress: p };
  });

  const ach = new Set(prev.unlockedAchievements);
  let bonusCoins = 0;
  let bonusGems = 0;
  const unlockAch = (id: string) => {
    if (!ach.has(id)) {
      ach.add(id);
      const found = ACHIEVEMENTS_LIST.find((a) => a.id === id);
      if (found) {
        bonusCoins += found.rewardCoins;
        bonusGems += found.rewardGems;
      }
    }
  };

  if (res.victory) unlockAch('ach_first_clear');
  if (lvl >= 3) unlockAch('ach_level_3');
  if (lvl >= 10) unlockAch('ach_level_10');
  if (res.maxCombo >= 50) unlockAch('ach_combo_50');
  if (res.maxCombo >= 150) unlockAch('ach_combo_150');
  if (res.grade === 'S' || res.grade === 'S+') unlockAch('ach_s_rank');
  if (res.victory && res.song.genre === 'Phonk') unlockAch('ach_phonk_fan');
  if (res.bossDefeated) unlockAch('ach_boss_slayer');
  if (res.victory && (res.modifier === 'invisible' || res.modifier === 'reverse')) unlockAch('ach_secret_dev');
  if (res.victory && res.missCount === 0) unlockAch('ach_secret_no_miss');

  const completedStoryChapters = [...prev.completedStoryChapters];
  const unlockedWorlds = [...prev.unlockedWorlds];
  if (res.victory && res.song.storyChapter && !completedStoryChapters.includes(res.song.storyChapter)) {
    completedStoryChapters.push(res.song.storyChapter);
    const nextChap = STORY_CHAPTERS.find((c) => c.chapter === res.song.storyChapter! + 1);
    if (nextChap && !unlockedWorlds.includes(nextChap.worldId)) {
      unlockedWorlds.push(nextChap.worldId);
    }
  }

  const collectibleCardIds = [...prev.collectibleCardIds];
  if (res.victory && res.stars >= 2) {
    const matchingCard = COLLECTIBLE_CARDS.find((c) => c.genre === res.song.genre);
    if (matchingCard && !collectibleCardIds.includes(matchingCard.id)) {
      collectibleCardIds.push(matchingCard.id);
    }
  }

  const replays = [
    {
      id: `rep_${Date.now()}`,
      songId: res.song.id,
      songTitle: res.song.title,
      mode: res.mode,
      score: res.score,
      accuracy: res.accuracy,
      maxCombo: res.maxCombo,
      grade: res.grade,
      createdAt: Date.now(),
      events: res.replayEvents.slice(0, 600),
    },
    ...prev.replays,
  ].slice(0, 12);

  const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const todayName = dayNames[new Date().getDay()];
  const weeklyHistory = prev.weeklyHistory.map((row) =>
    row.day === todayName
      ? {
          ...row,
          games: row.games + 1,
          avgAcc: Math.round((row.avgAcc * row.games + res.accuracy) / (row.games + 1)),
          score: row.score + res.score,
        }
      : row
  );

  return {
    ...prev,
    xp: newXp,
    level: lvl,
    totalStars: newTotalStars,
    coins: prev.coins + res.coinsEarned + bonusCoins,
    gems: prev.gems + res.gemsEarned + bonusGems,
    totalNotesHit: prev.totalNotesHit + res.perfectCount + res.greatCount + res.goodCount,
    totalPerfects: prev.totalPerfects + res.perfectCount,
    totalGamesPlayed: prev.totalGamesPlayed + 1,
    bestGlobalCombo: Math.max(prev.bestGlobalCombo, res.maxCombo),
    recentSongIds,
    songRecords: { ...prev.songRecords, [res.song.id]: updatedRec },
    missions,
    unlockedAchievements: Array.from(ach),
    completedStoryChapters,
    unlockedWorlds,
    collectibleCardIds,
    replays,
    weeklyHistory,
  };
}

export function getLeaderboardEntries(
  scope: 'level' | 'global' | 'regional' | 'friends' | 'seasonal',
  playerName: string,
  playerScore: number,
  playerLevel = 1
): { rank: number; name: string; score: number; level: number; accuracy: number; country: string; isSelf?: boolean }[] {
  const base: Record<typeof scope, { name: string; score: number; level: number; accuracy: number; country: string }[]> = {
    level: [
      { name: 'PrismTitan', score: 312000, level: 42, accuracy: 99.4, country: 'JP' },
      { name: 'NeonValkyrie', score: 221400, level: 34, accuracy: 99.1, country: 'US' },
      { name: 'DriftPhonk808', score: 198500, level: 27, accuracy: 98.4, country: 'BR' },
      { name: 'AetherKeys', score: 174200, level: 21, accuracy: 97.9, country: 'KR' },
      { name: 'LumiBrick', score: 149800, level: 15, accuracy: 97.1, country: 'UK' },
      { name: 'SoraTempo', score: 92400, level: 9, accuracy: 96.4, country: 'CA' },
      { name: 'Maya_Pink', score: 42100, level: 4, accuracy: 94.8, country: 'US' },
    ],
    global: [
      { name: 'KuroPulse', score: 248900, level: 38, accuracy: 99.6, country: 'JP' },
      { name: 'NeonValkyrie', score: 221400, level: 34, accuracy: 99.1, country: 'US' },
      { name: 'DriftPhonk808', score: 198500, level: 27, accuracy: 98.4, country: 'BR' },
      { name: 'AetherKeys', score: 174200, level: 21, accuracy: 97.9, country: 'KR' },
      { name: 'LumiBrick', score: 149800, level: 15, accuracy: 97.1, country: 'UK' },
      { name: 'SoraTempo', score: 121300, level: 11, accuracy: 96.4, country: 'CA' },
    ],
    regional: [
      { name: 'PacificPulse', score: 192400, level: 25, accuracy: 98.7, country: 'US' },
      { name: 'CascadeBeats', score: 164100, level: 19, accuracy: 97.5, country: 'US' },
      { name: 'EmeraldKeys', score: 138900, level: 14, accuracy: 96.8, country: 'US' },
      { name: 'SkylineDrift', score: 112500, level: 10, accuracy: 95.9, country: 'CA' },
    ],
    friends: [
      { name: 'Alex_Rhythm', score: 134000, level: 14, accuracy: 96.2, country: 'US' },
      { name: 'Maya_Pink', score: 98400, level: 8, accuracy: 94.8, country: 'US' },
      { name: 'Devon808', score: 64200, level: 5, accuracy: 91.5, country: 'UK' },
    ],
    seasonal: [
      { name: 'PrismTitan', score: 312000, level: 42, accuracy: 99.8, country: 'JP' },
      { name: 'NovaQueen', score: 279400, level: 36, accuracy: 99.2, country: 'US' },
      { name: 'HyperBrickX', score: 244100, level: 30, accuracy: 98.6, country: 'FR' },
      { name: 'VexxCowbell', score: 203800, level: 24, accuracy: 97.7, country: 'SE' },
    ],
  };

  const merged = [
    ...base[scope].map((r) => ({ ...r, isSelf: false })),
    {
      name: playerName,
      score: Math.max(0, playerScore),
      level: playerLevel,
      accuracy: 95.0,
      country: 'YOU',
      isSelf: true,
    },
  ].sort((a, b) => (scope === 'level' ? b.level - a.level || b.score - a.score : b.score - a.score));

  return merged.map((item, idx) => ({ ...item, rank: idx + 1 }));
}

export function getSkinTypeGuard(v: string): v is TileSkinId {
  return [
    'neon_pink', 'holographic', 'transparent_glass', 'rainbow_prism', 'golden_crown',
    'animated_gradient', 'cyber_cyan', 'void_amethyst', 'solar_flare', 'frost_crystal', 'custom_editor',
  ].includes(v);
}

export function getThemeTypeGuard(v: string): v is StageThemeId {
  return [
    'neon_stage', 'galaxy', 'underwater', 'fire', 'ice', 'weather_storm',
    'weather_snow', 'holiday_festive', 'boss_arena', 'custom_bg',
  ].includes(v);
}

export function getEffectTypeGuard(v: string): v is HitEffectId {
  return ['neon_burst', 'fireworks', 'shockwave', 'starlight', 'plasma_arc'].includes(v);
}

export function getTrailTypeGuard(v: string): v is TrailStyleId {
  return ['aurora', 'laser', 'stardust', 'prism', 'none'].includes(v);
}

export function createUnlockedAllSuperBricksProfile(
  prev: SuperBricksProfile,
  allSongIds: string[]
): SuperBricksProfile {
  const allSkins: TileSkinId[] = [
    'neon_pink',
    'holographic',
    'transparent_glass',
    'rainbow_prism',
    'golden_crown',
    'animated_gradient',
    'cyber_cyan',
    'void_amethyst',
    'solar_flare',
    'frost_crystal',
    'custom_editor',
  ];
  const allThemes: StageThemeId[] = [
    'neon_stage',
    'galaxy',
    'underwater',
    'fire',
    'ice',
    'weather_storm',
    'weather_snow',
    'holiday_festive',
    'boss_arena',
    'custom_bg',
  ];
  const allEffects: HitEffectId[] = ['neon_burst', 'fireworks', 'shockwave', 'starlight', 'plasma_arc'];
  const allTrails: TrailStyleId[] = ['aurora', 'laser', 'stardust', 'prism', 'none'];
  const allFrames = ['frame_default', 'frame_prism', 'frame_gold'];
  const allBadges = ['badge_founder', 'badge_champion', 'badge_vip', 'badge_master'];
  const allWorlds = ['neon_metropolis', 'cyber_highway', 'astral_citadel', 'prism_ocean', 'omega_core'];

  const totalStars = Math.max(prev.totalStars || 0, 990);
  const lvl = computeLevelFromStars(totalStars).level;

  return {
    ...prev,
    title: 'SuperBricks Champion',
    totalStars,
    level: Math.max(lvl, 99),
    xp: Math.max(prev.xp || 0, 500_000),
    coins: Math.max(prev.coins || 0, 250_000),
    gems: Math.max(prev.gems || 0, 5_000),
    unlockedSongIds: Array.from(new Set([...prev.unlockedSongIds, ...allSongIds])),
    unlockedSkins: allSkins,
    unlockedThemes: allThemes,
    unlockedEffects: allEffects,
    unlockedTrails: allTrails,
    unlockedFrames: allFrames,
    unlockedBadges: allBadges,
    unlockedAchievements: ACHIEVEMENTS_LIST.map((a) => a.id),
    collectibleCardIds: COLLECTIBLE_CARDS.map((c) => c.id),
    completedStoryChapters: STORY_CHAPTERS.map((c) => c.chapter),
    unlockedWorlds: allWorlds,
    streakDays: Math.max(prev.streakDays || 1, 7),
  };
}

