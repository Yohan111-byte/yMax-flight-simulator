export type SuperBricksGenre =
  | 'Pop'
  | 'Phonk'
  | 'Sad'
  | 'Happy'
  | 'Popular'
  | 'Cinematic'
  | 'TikTok Viral'
  | 'Nostalgic'
  | 'Chill'
  | 'Energetic'
  | 'Romantic'
  | 'EDM'
  | 'K-Pop'
  | 'Soundtracks'
  | 'Indie'
  | 'Throwbacks'
  | 'Disney & Family'
  | 'Extra Mix';

export type BeatPace = 'slow' | 'medium' | 'fast';

export type DifficultyTier = 'Easy' | 'Normal' | 'Hard' | 'Expert' | 'Insane';

export type SuperBricksGameMode =
  | 'classic'
  | 'arcade'
  | 'endless'
  | 'zen'
  | 'hardcore'
  | 'survival'
  | 'time_attack'
  | 'speed_challenge'
  | 'boss_battle'
  | 'daily_challenge'
  | 'weekly_tournament'
  | 'multiplayer_race'
  | 'two_player'
  | 'practice'
  | 'story'
  | 'world_tour'
  | 'rhythm_puzzle'
  | 'championship'
  | 'custom_song';

export type ChallengeModifier =
  | 'none'
  | 'bpm_surge'
  | 'accuracy_95'
  | 'no_miss'
  | 'one_hand'
  | 'reverse'
  | 'invisible'
  | 'sudden_speed'
  | 'slow_motion'
  | 'rhythm_memory'
  | 'adaptive'
  | 'double_score';

export type NoteKind = 'tap' | 'hold' | 'slide';

export interface ChartNote {
  id: number;
  timeSec: number;
  durationSec: number; // > 0 for hold or slide
  lane: number;
  endLane?: number; // for slide notes
  kind: NoteKind;
  midiNote: number; // synthesized pitch when hit (used only in synth fallback)
  accent?: boolean;
  bossAttack?: boolean;
}

export interface SuperBricksSong {
  id: string;
  index: number;
  title: string;
  artist: string;
  genre: SuperBricksGenre;
  mood: string;
  bpm: number;
  durationSec: number;
  difficulty: number; // 1 to 10
  difficultyTier: DifficultyTier;
  scale: 'minor' | 'major' | 'phrygian' | 'dorian' | 'pentatonic' | 'harmonic_minor';
  rootMidi: number;
  seed: number;
  coverGradient: [string, string, string];
  coverAccent: string;
  featured?: boolean;
  isTop10?: boolean;
  requiredLevel: number; // Progression unlock level (Level 1 starts with Easy & starter hits!)
  artworkUrl?: string;
  previewUrl?: string;
  unlockCostCoins?: number;
  hiddenBonus?: boolean;
  bossName?: string;
  storyChapter?: number;
  worldId?: string;
  isCustom?: boolean;
  isRequested?: boolean;
  customNotes?: ChartNote[];
  customAudioUrl?: string;
}

export type JudgmentType = 'PERFECT' | 'GREAT' | 'GOOD' | 'MISS';

export type TileSkinId =
  | 'neon_pink'
  | 'holographic'
  | 'transparent_glass'
  | 'rainbow_prism'
  | 'golden_crown'
  | 'animated_gradient'
  | 'cyber_cyan'
  | 'void_amethyst'
  | 'solar_flare'
  | 'frost_crystal'
  | 'custom_editor';

export type TileShapeId = 'brick' | 'bevel' | 'crystal' | 'capsule_cut' | 'diamond_cap';

export type StageThemeId =
  | 'neon_stage'
  | 'galaxy'
  | 'underwater'
  | 'fire'
  | 'ice'
  | 'weather_storm'
  | 'weather_snow'
  | 'holiday_festive'
  | 'boss_arena'
  | 'custom_bg';

export type HitEffectId = 'neon_burst' | 'fireworks' | 'shockwave' | 'starlight' | 'plasma_arc';
export type TrailStyleId = 'aurora' | 'laser' | 'stardust' | 'prism' | 'none';
export type HitSfxId = 'synth_crystal' | 'grand_piano' | 'phonk_perc' | 'laser_pop' | 'arcade_chime';

export interface CustomTileDesign {
  primaryColor: string;
  secondaryColor: string;
  borderColor: string;
  glowIntensity: number; // 0 to 1
  opacity: number; // 0.35 to 1
}

export interface CustomBackgroundDesign {
  topColor: string;
  midColor: string;
  bottomColor: string;
  gridColor: string;
  particleColor: string;
}

export interface AvatarConfig {
  bgColor: string;
  accentColor: string;
  symbol: string;
  frameId: string;
}

export interface SuperBricksSettings {
  controlMode: 'laptop' | 'touch' | 'hybrid';
  beatPace: BeatPace; // Slow (less beats) | Medium (med beats) | Fast (more beats)
  lanes: 3 | 4 | 5 | 6;
  tileSpeed: number; // 0.55 to 1.8 (default 0.88 — comfortable & readable)
  tileSize: 'normal' | 'large' | 'xl'; // Compact | Medium | XL Tiles
  extraTouchMode: boolean; // OFF by default — Extra Touch Mode with XL tiles & wide touch hitboxes
  dynamicSongBackground: boolean; // Auto-match & evolve background per song
  audioOffsetMs: number; // -150 to +150
  masterVolume: number; // 0 to 1
  musicVolume: number; // 0 to 1
  sfxVolume: number; // 0 to 1
  menuMusicEnabled: boolean;
  hapticsEnabled: boolean;
  colorblindMode: 'none' | 'deuteranopia' | 'protanopia' | 'tritanopia';
  highContrast: boolean;
  reducedMotion: boolean;
  orientationLock: 'auto' | 'portrait' | 'landscape';
  showKeyHints: boolean;
  showVisualizer: boolean;
  colorSyncBeat: boolean;
  adaptiveDifficulty: boolean;
}

export interface SongRecord {
  songId: string;
  bestScore: number;
  bestAccuracy: number;
  bestCombo: number;
  stars: number; // 0 to 3
  grade: 'S+' | 'S' | 'A' | 'B' | 'C' | 'D';
  plays: number;
  lastPlayedAt: number;
}

export interface ReplayEvent {
  timeSec: number;
  lane: number;
  judgment: JudgmentType;
  deltaMs: number;
}

export interface SavedReplay {
  id: string;
  songId: string;
  songTitle: string;
  mode: SuperBricksGameMode;
  score: number;
  accuracy: number;
  maxCombo: number;
  grade: string;
  createdAt: number;
  events: ReplayEvent[];
}

export interface SongRequestItem {
  id: string;
  title: string;
  artist: string;
  genre: SuperBricksGenre;
  mood: string;
  bpm: number;
  notes: string;
  votes: number;
  createdAt: number;
  composedSongId?: string;
}

export interface SuperBricksPlaylist {
  id: string;
  name: string;
  songIds: string[];
  createdAt: number;
}

export interface DailyMissionState {
  id: string;
  title: string;
  description: string;
  target: number;
  progress: number;
  rewardCoins: number;
  rewardGems: number;
  claimed: boolean;
  isMystery?: boolean;
}

export interface GameplayRunResult {
  song: SuperBricksSong;
  mode: SuperBricksGameMode;
  modifier: ChallengeModifier;
  victory: boolean;
  score: number;
  accuracy: number;
  maxCombo: number;
  perfectCount: number;
  greatCount: number;
  goodCount: number;
  missCount: number;
  stars: number;
  grade: 'S+' | 'S' | 'A' | 'B' | 'C' | 'D';
  xpEarned: number;
  coinsEarned: number;
  gemsEarned: number;
  isNewHighScore: boolean;
  previousBestScore: number;
  timingHistoryMs: number[];
  replayEvents: ReplayEvent[];
  p2Score?: number;
  bossDefeated?: boolean;
  racePlacement?: number;
  durationPlayedSec: number;
}

export interface SuperBricksProfile {
  playerName: string;
  title: string;
  isGuest: boolean;
  xp: number;
  level: number;
  totalStars: number;
  coins: number;
  gems: number;
  streakDays: number;
  lastLoginDate: string;
  claimedStreakDays: number[];
  claimedWeeklyDays: number[];
  lastSpinDate: string;
  luckyChestsOpened: number;
  totalNotesHit: number;
  totalPerfects: number;
  totalGamesPlayed: number;
  bestGlobalCombo: number;
  unlockedSongIds: string[];
  favoriteSongIds: string[];
  recentSongIds: string[];
  playlists: SuperBricksPlaylist[];
  songRecords: Record<string, SongRecord>;
  unlockedSkins: TileSkinId[];
  unlockedThemes: StageThemeId[];
  unlockedEffects: HitEffectId[];
  unlockedTrails: TrailStyleId[];
  unlockedFrames: string[];
  unlockedBadges: string[];
  unlockedAchievements: string[];
  collectibleCardIds: string[];
  completedStoryChapters: number[];
  unlockedWorlds: string[];
  equippedSkin: TileSkinId;
  equippedShape: TileShapeId;
  equippedTheme: StageThemeId;
  equippedEffect: HitEffectId;
  equippedTrail: TrailStyleId;
  equippedSfx: HitSfxId;
  equippedBadge: string;
  customTileDesign: CustomTileDesign;
  customBackgroundDesign: CustomBackgroundDesign;
  avatar: AvatarConfig;
  settings: SuperBricksSettings;
  missions: DailyMissionState[];
  replays: SavedReplay[];
  customSongs: SuperBricksSong[];
  songRequests: SongRequestItem[];
  weeklyHistory: { day: string; games: number; avgAcc: number; score: number }[];
  tutorialCompleted: boolean;
  cloudSyncedAt?: number;
}
