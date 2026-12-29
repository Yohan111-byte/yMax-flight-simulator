import {
  DifficultyTier,
  SuperBricksGenre,
  SuperBricksSong,
} from '../types/superbricks';
import { REAL_SONG_RAW_LIST } from './realSongCatalogRaw';

export const SUPERBRICKS_GENRES: SuperBricksGenre[] = [
  'Pop',
  'Phonk',
  'Sad',
  'Happy',
  'TikTok Viral',
  'Cinematic',
  'Popular',
  'Nostalgic',
  'Chill',
  'Energetic',
  'Romantic',
  'EDM',
  'K-Pop',
  'Soundtracks',
  'Indie',
  'Throwbacks',
  'Disney & Family',
  'Extra Mix',
];

const GENRE_STYLE: Record<
  SuperBricksGenre,
  {
    grad: [string, string, string];
    accent: string;
    scale: SuperBricksSong['scale'];
    bpmRange: [number, number];
    rootMidi: number;
    mood: string;
  }
> = {
  Pop: {
    grad: ['#2a0728', '#c026d3', '#ff2a85'],
    accent: '#ff4fa3',
    scale: 'major',
    bpmRange: [95, 126],
    rootMidi: 60,
    mood: 'Pop · Catchy',
  },
  Phonk: {
    grad: ['#1a041c', '#880e4f', '#ff1e7a'],
    accent: '#ff2a85',
    scale: 'phrygian',
    bpmRange: [122, 158],
    rootMidi: 50,
    mood: 'Bass Boosted · Phonk',
  },
  Sad: {
    grad: ['#090f29', '#1e3a8a', '#60a5fa'],
    accent: '#60a5fa',
    scale: 'minor',
    bpmRange: [68, 96],
    rootMidi: 57,
    mood: 'Emotional · Late Night',
  },
  Happy: {
    grad: ['#260a2e', '#d946ef', '#00f5d4'],
    accent: '#00f5d4',
    scale: 'major',
    bpmRange: [110, 136],
    rootMidi: 62,
    mood: 'Upbeat · Feel-Good',
  },
  Popular: {
    grad: ['#12082a', '#7c3aed', '#38bdf8'],
    accent: '#a78bfa',
    scale: 'minor',
    bpmRange: [98, 134],
    rootMidi: 60,
    mood: 'Chart Hit',
  },
  Cinematic: {
    grad: ['#0a0b24', '#312e81', '#ec4899'],
    accent: '#c084fc',
    scale: 'minor',
    bpmRange: [88, 128],
    rootMidi: 55,
    mood: 'Epic · Edit Vibes',
  },
  'TikTok Viral': {
    grad: ['#240529', '#ec4899', '#00e5ff'],
    accent: '#ff3cac',
    scale: 'major',
    bpmRange: [104, 138],
    rootMidi: 61,
    mood: 'Trending · Viral',
  },
  Nostalgic: {
    grad: ['#0b1633', '#0284c7', '#a855f7'],
    accent: '#38bdf8',
    scale: 'minor',
    bpmRange: [96, 130],
    rootMidi: 58,
    mood: 'Classic Favorite',
  },
  Chill: {
    grad: ['#140d29', '#4c1d95', '#38bdf8'],
    accent: '#93c5fd',
    scale: 'dorian',
    bpmRange: [76, 106],
    rootMidi: 57,
    mood: 'Aesthetic · Relaxing',
  },
  Energetic: {
    grad: ['#290719', '#e11d48', '#fb923c'],
    accent: '#fb7185',
    scale: 'major',
    bpmRange: [118, 146],
    rootMidi: 60,
    mood: 'Workout · High Energy',
  },
  Romantic: {
    grad: ['#2a0721', '#be185d', '#f472b6'],
    accent: '#f472b6',
    scale: 'major',
    bpmRange: [74, 108],
    rootMidi: 60,
    mood: 'Romantic · Love',
  },
  EDM: {
    grad: ['#041731', '#0284c7', '#00e5ff'],
    accent: '#00e5ff',
    scale: 'minor',
    bpmRange: [122, 136],
    rootMidi: 57,
    mood: 'Festival · Dance',
  },
  'K-Pop': {
    grad: ['#2c072f', '#ec4899', '#a855f7'],
    accent: '#f0abfc',
    scale: 'major',
    bpmRange: [112, 140],
    rootMidi: 62,
    mood: 'K-Pop · Dance Pop',
  },
  Soundtracks: {
    grad: ['#0f132e', '#4338ca', '#22d3ee'],
    accent: '#67e8f9',
    scale: 'minor',
    bpmRange: [84, 134],
    rootMidi: 57,
    mood: 'Movie & Game OST',
  },
  Indie: {
    grad: ['#1c112b', '#7e22ce', '#f59e0b'],
    accent: '#fbbf24',
    scale: 'major',
    bpmRange: [94, 126],
    rootMidi: 59,
    mood: 'Indie · Alternative',
  },
  Throwbacks: {
    grad: ['#23082e', '#9333ea', '#ff2a85'],
    accent: '#e879f9',
    scale: 'major',
    bpmRange: [114, 134],
    rootMidi: 60,
    mood: '2000s / 2010s Hit',
  },
  'Disney & Family': {
    grad: ['#0b1938', '#2563eb', '#f472b6'],
    accent: '#60a5fa',
    scale: 'major',
    bpmRange: [88, 128],
    rootMidi: 60,
    mood: 'Animated Classic',
  },
  'Extra Mix': {
    grad: ['#17092b', '#6d28d9', '#00f5d4'],
    accent: '#34d399',
    scale: 'minor',
    bpmRange: [98, 134],
    rootMidi: 58,
    mood: 'Underrated Gem',
  },
};

/** Exact real-world BPMs for iconic songs (real audio beat-sync refines dynamically on load too!) */
const KNOWN_BPMS: Record<string, number> = {
  'the nights': 126,
  sapphire: 118,
  'passo bem solto': 130,
  'golden hour': 94,
  sunroof: 131,
  faded: 90,
  'another love': 123,
  'blinding lights': 171,
  'a sky full of stars': 125,
  ghost: 154,
  perfect: 95,
  photograph: 108,
  'shape of you': 96,
  shivers: 141,
  'love yourself': 100,
  'let her go': 75,
  'someone you loved': 110,
  'the night we met': 87,
  lovely: 115,
  happy: 160,
  believer: 125,
  'counting stars': 122,
  sunflower: 90,
  'as it was': 174,
  'heat waves': 81,
  espresso: 104,
  'birds of a feather': 105,
  'die with a smile': 158,
  'beautiful things': 105,
  'wake me up': 124,
  'viva la vida': 138,
  'murder in my mind': 120,
  metamorphosis: 175,
  'close eyes': 104,
  rave: 130,
  'montagem tomada': 130,
  'montagem coral': 132,
  'funk universo': 132,
  'no batidão': 135,
  dynamite: 114,
  'shake it off': 160,
  thunder: 168,
  megalovania: 120,
  'sweater weather': 124,
  yellow: 87,
};

/** User's exact ⭐ My Top 10 playlist — featured first on Home Screen & Top 10 filter! */
export const USER_TOP_10_KEYS: Array<{ title: string; artistContains: string }> = [
  { title: 'The Nights', artistContains: 'avicii' },
  { title: 'Sapphire', artistContains: 'ed sheeran' },
  { title: 'PASSO BEM SOLTO', artistContains: 'atlxs' },
  { title: 'Golden Hour', artistContains: 'jvke' },
  { title: 'Sunroof', artistContains: 'nicky youre' },
  { title: 'Faded', artistContains: 'alan walker' },
  { title: 'Another Love', artistContains: 'tom odell' },
  { title: 'Blinding Lights', artistContains: 'the weeknd' },
  { title: 'A Sky Full of Stars', artistContains: 'coldplay' },
  { title: 'Ghost', artistContains: 'justin bieber' },
];

function hashString(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h >>> 0);
}

function tierForDifficulty(d: number): DifficultyTier {
  if (d <= 2) return 'Easy';
  if (d <= 4) return 'Normal';
  if (d <= 6) return 'Hard';
  if (d <= 8) return 'Expert';
  return 'Insane';
}

function buildRealCatalog(): SuperBricksSong[] {
  const songs: SuperBricksSong[] = [];

  for (let i = 0; i < REAL_SONG_RAW_LIST.length; i++) {
    const [title, artist, genre] = REAL_SONG_RAW_LIST[i];
    const style = GENRE_STYLE[genre] || GENRE_STYLE.Pop;
    const seed = hashString(`${title}::${artist}`);
    const lowerTitle = title.toLowerCase();
    const lowerArtist = artist.toLowerCase();

    const top10Idx = USER_TOP_10_KEYS.findIndex(
      (k) =>
        lowerTitle === k.title.toLowerCase() &&
        lowerArtist.includes(k.artistContains)
    );
    const isTop10 = top10Idx >= 0;

    const knownBpm = KNOWN_BPMS[lowerTitle];
    const bpm =
      knownBpm ??
      style.bpmRange[0] + (seed % Math.max(1, style.bpmRange[1] - style.bpmRange[0] + 1));

    const difficulty =
      genre === 'Sad' || genre === 'Chill' || genre === 'Romantic'
        ? 1 + (seed % 3) // Easy -> Normal (1..3)
        : genre === 'Disney & Family' || genre === 'Indie' || genre === 'Pop'
          ? 1 + (seed % 5) // Easy -> Hard (1..5)
          : genre === 'Happy' || genre === 'Nostalgic' || genre === 'Popular' || genre === 'Throwbacks'
            ? 2 + (seed % 5) // Easy -> Hard (2..6)
            : genre === 'Cinematic' || genre === 'Soundtracks' || genre === 'TikTok Viral' || genre === 'K-Pop'
              ? 3 + (seed % 6) // Normal -> Expert (3..8)
              : genre === 'EDM' || genre === 'Energetic'
                ? 4 + (seed % 6) // Normal -> Insane (4..9)
                : 5 + (seed % 6); // Phonk -> Hard to Insane (5..10)

    const clampedDiff = Math.max(1, Math.min(10, difficulty));

    // Level Progression: Easy songs (diff 1-2) & first 5 of ⭐ My Top 10 are unlocked at Level 1!
    // Higher difficulty songs unlock progressively as you level up (Levels 2 -> 20) OR early-unlock with Coins!
    const requiredLevel =
      isTop10 && top10Idx < 5
        ? 1
        : clampedDiff <= 2
          ? 1
          : clampedDiff === 3
            ? 2
            : clampedDiff === 4
              ? 3
              : clampedDiff === 5
                ? 5
                : clampedDiff === 6
                  ? 7
                  : clampedDiff === 7
                    ? 10
                    : clampedDiff === 8
                      ? 13
                      : clampedDiff === 9
                        ? 16
                        : 20;

    const unlockCostCoins = requiredLevel <= 1 ? 0 : requiredLevel * 45;

    // 60s continuous session (seamlessly loops real audio preview with beat-aligned boundary, or plays full imported MP3!)
    const durationSec = 60;

    const storyChapter = isTop10 && top10Idx < 5 ? top10Idx + 1 : undefined;
    const bossName =
      genre === 'Phonk' && i % 18 === 0
        ? `Phonk Boss · ${artist}`
        : undefined;

    songs.push({
      id: `real-${String(i + 1).padStart(4, '0')}`,
      index: i + 1,
      title,
      artist,
      genre,
      mood: style.mood,
      bpm,
      durationSec,
      difficulty: clampedDiff,
      difficultyTier: tierForDifficulty(clampedDiff),
      scale: style.scale,
      rootMidi: style.rootMidi,
      seed,
      coverGradient: style.grad,
      coverAccent: style.accent,
      featured: isTop10,
      isTop10,
      requiredLevel,
      unlockCostCoins,
      storyChapter,
      bossName,
    });
  }

  // Progression-friendly default order: Easy Level 1 songs first (with ⭐ Top 10 starters at the very front), scaling smoothly up by requiredLevel & difficulty!
  songs.sort((a, b) => {
    if (a.requiredLevel !== b.requiredLevel) return a.requiredLevel - b.requiredLevel;
    const aRank = USER_TOP_10_KEYS.findIndex(
      (k) =>
        a.title.toLowerCase() === k.title.toLowerCase() &&
        a.artist.toLowerCase().includes(k.artistContains)
    );
    const bRank = USER_TOP_10_KEYS.findIndex(
      (k) =>
        b.title.toLowerCase() === k.title.toLowerCase() &&
        b.artist.toLowerCase().includes(k.artistContains)
    );
    if (aRank >= 0 && bRank >= 0) return aRank - bRank;
    if (aRank >= 0) return -1;
    if (bRank >= 0) return 1;
    if (a.difficulty !== b.difficulty) return a.difficulty - b.difficulty;
    return a.index - b.index;
  });

  // Re-index cleanly 1..N in progression order
  return songs.map((s, idx) => ({ ...s, index: idx + 1 }));
}

export const SUPERBRICKS_CATALOG: SuperBricksSong[] = buildRealCatalog();

export function createInstantRequestedSong(
  title: string,
  artist: string,
  genre: SuperBricksGenre,
  mood: string,
  bpm: number
): SuperBricksSong {
  const style = GENRE_STYLE[genre] || GENRE_STYLE.Pop;
  const safeBpm = Math.max(60, Math.min(200, Math.round(bpm || 120)));
  const cleanTitle = title.trim() || 'Requested Track';
  const cleanArtist = artist.trim() || 'Artist';
  const seed = hashString(`${cleanTitle}::${cleanArtist}::${Date.now()}`);
  const difficulty = safeBpm >= 145 ? 6 : safeBpm >= 120 ? 4 : 2;

  return {
    id: `req-${Date.now()}-${Math.floor(Math.random() * 999)}`,
    index: SUPERBRICKS_CATALOG.length + 1,
    title: cleanTitle,
    artist: cleanArtist,
    genre,
    mood: mood.trim() || style.mood,
    bpm: safeBpm,
    durationSec: 60,
    difficulty,
    difficultyTier: tierForDifficulty(difficulty),
    scale: style.scale,
    rootMidi: style.rootMidi,
    seed,
    coverGradient: style.grad,
    coverAccent: style.accent,
    requiredLevel: 1,
    unlockCostCoins: 0,
    isCustom: true,
    isRequested: true,
  };
}

export function getSmartRecommendations(
  allSongs: SuperBricksSong[],
  favoriteIds: string[],
  recentIds: string[],
  limit = 6
): SuperBricksSong[] {
  const favSet = new Set(favoriteIds);
  const recentSet = new Set(recentIds);
  const preferredGenres = new Map<SuperBricksGenre, number>();

  for (const s of allSongs) {
    if (favSet.has(s.id)) {
      preferredGenres.set(s.genre, (preferredGenres.get(s.genre) || 0) + 3);
    }
    if (recentSet.has(s.id)) {
      preferredGenres.set(s.genre, (preferredGenres.get(s.genre) || 0) + 1);
    }
  }

  if (preferredGenres.size === 0) {
    return allSongs.filter((s) => s.isTop10).slice(0, limit);
  }

  return [...allSongs]
    .filter((s) => !recentSet.has(s.id))
    .sort((a, b) => {
      const scoreA = (preferredGenres.get(a.genre) || 0) + (a.isTop10 ? 2 : 0);
      const scoreB = (preferredGenres.get(b.genre) || 0) + (b.isTop10 ? 2 : 0);
      return scoreB - scoreA;
    })
    .slice(0, limit);
}
