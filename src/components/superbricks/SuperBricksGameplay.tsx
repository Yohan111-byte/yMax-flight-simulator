import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  Keyboard,
  Loader2,
  Music2,
  Palette,
  Pause,
  Play,
  RotateCcw,
  Shield,
  Smartphone,
  Sparkles,
  Swords,
  Trophy,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  BeatPace,
  ChallengeModifier,
  ChartNote,
  GameplayRunResult,
  JudgmentType,
  ReplayEvent,
  SavedReplay,
  StageThemeId,
  SuperBricksGameMode,
  SuperBricksGenre,
  SuperBricksProfile,
  SuperBricksSong,
} from '../../types/superbricks';
import {
  LoadedRealAudio,
  buildChartFromRealAudioAnalysis,
  superBricksAudio,
} from '../../sim/superbricksAudio';
import {
  ActiveParticle,
  JudgmentPopup,
  drawStageBackground,
  drawTileShape,
  generateSongChart,
  getEffectiveChartBpm,
  getLaptopLaneKeys,
  mapKeyToLane,
  resolveSkinColors,
  spawnHitParticles,
} from '../../sim/superbricksEngine';
import bossArenaImg from '../../assets/images/superbricks_boss_arena_1796344403640.jpg';
import heroStageImg from '../../assets/images/superbricks_hero_stage_1796344402168.jpg';

interface SuperBricksGameplayProps {
  song: SuperBricksSong;
  mode: SuperBricksGameMode;
  modifier: ChallengeModifier;
  profile: SuperBricksProfile;
  replayData?: SavedReplay | null;
  isTutorial?: boolean;
  onUpdateControlMode: (mode: 'laptop' | 'touch' | 'hybrid') => void;
  onUpdateBeatPace: (pace: BeatPace) => void;
  onUpdateTheme: (theme: StageThemeId, dynamicBg: boolean) => void;
  onFinish: (result: GameplayRunResult) => void;
  onExit: () => void;
}

interface LiveNote extends ChartNote {
  state: 'pending' | 'holding' | 'hit' | 'missed';
  holdProgress: number;
  slideLaneCurrent: number;
  playerSide?: 1 | 2;
}

const STAGE_THEMES_CYCLE: { id: StageThemeId; label: string }[] = [
  { id: 'neon_stage', label: 'Neon Stage' },
  { id: 'galaxy', label: 'Galaxy Nebula' },
  { id: 'underwater', label: 'Underwater' },
  { id: 'fire', label: 'Inferno Fire' },
  { id: 'ice', label: 'Frozen Ice' },
  { id: 'weather_storm', label: 'Storm Rain' },
  { id: 'weather_snow', label: 'Snowfall' },
  { id: 'holiday_festive', label: 'Starlight' },
  { id: 'boss_arena', label: 'Boss Arena' },
];

/** Auto-match stage background atmosphere to each real song's genre & vibe! */
function getAutoThemeForSong(genre: SuperBricksGenre, seed: number): StageThemeId {
  switch (genre) {
    case 'Phonk':
      return seed % 2 === 0 ? 'fire' : 'boss_arena';
    case 'Sad':
      return seed % 2 === 0 ? 'weather_storm' : 'ice';
    case 'Happy':
    case 'K-Pop':
      return seed % 2 === 0 ? 'holiday_festive' : 'neon_stage';
    case 'Cinematic':
    case 'Soundtracks':
      return 'galaxy';
    case 'Chill':
    case 'Indie':
      return seed % 2 === 0 ? 'underwater' : 'weather_snow';
    case 'EDM':
    case 'Energetic':
      return seed % 2 === 0 ? 'neon_stage' : 'fire';
    case 'Romantic':
    case 'Disney & Family':
      return 'galaxy';
    default:
      return STAGE_THEMES_CYCLE[seed % STAGE_THEMES_CYCLE.length].id;
  }
}

export const SuperBricksGameplay: React.FC<SuperBricksGameplayProps> = ({
  song,
  mode,
  modifier,
  profile,
  replayData,
  isTutorial = false,
  onUpdateControlMode,
  onUpdateBeatPace,
  onUpdateTheme,
  onFinish,
  onExit,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const isTwoPlayer = mode === 'two_player';
  const lanes = isTwoPlayer ? 3 : modifier === 'one_hand' ? 3 : profile.settings.lanes;
  const laptopKeys = getLaptopLaneKeys(lanes);
  const isReverse = modifier === 'reverse';
  const isInvisible = modifier === 'invisible';
  const isBoss = mode === 'boss_battle' || Boolean(song.bossName);
  const beatPace = profile.settings.beatPace || 'medium';

  const [loadingAudio, setLoadingAudio] = useState(true);
  const [loadCountdownSec, setLoadCountdownSec] = useState(10);
  const [audioStatusLabel, setAudioStatusLabel] = useState<string>('Buffering full song & syncing beats...');
  const [artworkUrl, setArtworkUrl] = useState<string>(song.artworkUrl || '');
  const [detectedBpm, setDetectedBpm] = useState<number>(song.bpm);
  const [realAudioSynced, setRealAudioSynced] = useState(false);

  const [paused, setPaused] = useState(false);
  const [muted, setMuted] = useState(false);
  const [startBannerVisible, setStartBannerVisible] = useState(true);
  const [screenshotToast, setScreenshotToast] = useState<string | null>(null);
  const [activeThemeOverride, setActiveThemeOverride] = useState<StageThemeId | null>(null);

  const [hudState, setHudState] = useState({
    score: 0,
    p2Score: 0,
    combo: 0,
    maxCombo: 0,
    multiplier: 1,
    accuracy: 100,
    progressPct: 0,
    shield: 100,
    bossHp: 100,
    bossPhase: 1,
    ghostScore: 0,
    rivalScore: 0,
    lastTimingMs: 0,
    recentTimingsMs: [] as number[],
    speedFactor: 1,
  });

  const notesRef = useRef<LiveNote[]>([]);
  const particlesRef = useRef<ActiveParticle[]>([]);
  const popupsRef = useRef<JudgmentPopup[]>([]);
  const laneFlashRef = useRef<number[]>(new Array(8).fill(0));
  const lanePressedRef = useRef<boolean[]>(new Array(8).fill(false));
  // 2nd-order spring-damper receptor physics per lane
  const padOffsetRef = useRef<number[]>(new Array(8).fill(0));
  const padVelRef = useRef<number[]>(new Array(8).fill(0));
  const padHitRingRef = useRef<number[]>(new Array(8).fill(0));
  const activePointerLaneRef = useRef<Map<number, { player: 1 | 2; lane: number; noteId?: number }>>(new Map());
  const bgImageRef = useRef<HTMLImageElement | null>(null);
  const artImageRef = useRef<HTMLImageElement | null>(null);
  const loadedRealRef = useRef<LoadedRealAudio | null>(null);
  const sessionTokenRef = useRef(0);

  const stateRef = useRef({
    elapsedSec: 0,
    lastFrameMs: 0,
    lastBeatIdx: -1,
    beatPeriodSec: 60 / Math.max(60, song.bpm),
    beatPhaseSec: 0,
    boardKickY: 0,
    boardKickVel: 0,
    paused: false,
    loading: true,
    finished: false,
    useRealAudio: false,
    score: 0,
    p2Score: 0,
    combo: 0,
    maxCombo: 0,
    perfectCount: 0,
    greatCount: 0,
    goodCount: 0,
    missCount: 0,
    shield: 100,
    bossHp: 100,
    bossPhase: 1,
    beatPulse: 0,
    speedFactor: 1,
    timingHistoryMs: [] as number[],
    replayEvents: [] as ReplayEvent[],
    replayIdx: 0,
    durationSec: mode === 'time_attack' ? 45 : mode === 'endless' ? 180 : song.durationSec,
    lastHudSyncMs: 0,
  });

  // Compute active visual stage background (supports Auto Per-Song Change + Instant Manual Override!)
  const resolvedStageTheme: StageThemeId =
    activeThemeOverride ??
    (isBoss
      ? 'boss_arena'
      : profile.settings.dynamicSongBackground
        ? getAutoThemeForSong(song.genre, song.seed)
        : profile.equippedTheme);

  // Load stage hero/boss artwork lazily
  useEffect(() => {
    const img = new Image();
    img.src = isBoss || resolvedStageTheme === 'boss_arena' ? bossArenaImg : heroStageImg;
    img.onload = () => {
      bgImageRef.current = img;
    };
  }, [isBoss, resolvedStageTheme]);

  // Load real album cover art when resolved for subtle glowing backdrop & HUD thumbnail
  useEffect(() => {
    if (!artworkUrl) {
      artImageRef.current = null;
      return;
    }
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.referrerPolicy = 'no-referrer';
    img.src = artworkUrl;
    img.onload = () => {
      artImageRef.current = img;
    };
  }, [artworkUrl]);

  const initSession = useCallback(
    async (paceOverride?: BeatPace) => {
      const token = ++sessionTokenRef.current;
      const activePace = paceOverride || beatPace;

      superBricksAudio.stopMenuMusic();
      superBricksAudio.stopRealSongPlayback();
      superBricksAudio.stopSynthClock();
      superBricksAudio.ensureContext();
      superBricksAudio.setVolumes(
        muted ? 0 : profile.settings.masterVolume,
        profile.settings.musicVolume,
        profile.settings.sfxVolume
      );

      setLoadingAudio(true);
      setLoadCountdownSec(10);
      setAudioStatusLabel(`Loading entire song & locking ${activePace} beats...`);
      stateRef.current.loading = true;
      stateRef.current.paused = false;
      stateRef.current.finished = false;
      setPaused(false);

      const loadStartMs = performance.now();
      const MIN_SONG_LOAD_MS = 10000;
      const countdownTimer = window.setInterval(() => {
        if (token !== sessionTokenRef.current) {
          window.clearInterval(countdownTimer);
          return;
        }
        const left = Math.max(0, (MIN_SONG_LOAD_MS - (performance.now() - loadStartMs)) / 1000);
        setLoadCountdownSec(left);
        if (left <= 0) window.clearInterval(countdownTimer);
      }, 100);

      const targetDuration =
        mode === 'time_attack' ? 45 : mode === 'endless' ? 180 : song.durationSec;

      // Load, decode, and beat-analyze the ENTIRE song while running the full 10-second preload buffer!
      const [realBundle] = await Promise.all([
        superBricksAudio.loadAndAnalyzeRealSong(song),
        new Promise<void>((resolve) => window.setTimeout(resolve, MIN_SONG_LOAD_MS)),
      ]);
      window.clearInterval(countdownTimer);
      if (token !== sessionTokenRef.current) return; // stale async load
      setLoadCountdownSec(0);

      let baseChart: ChartNote[];
      let usingReal = false;
      let resolvedBeatPeriodSec = 60 / Math.max(60, song.bpm);
      let resolvedBeatPhaseSec = 0;
      const effectiveSynthBpm = getEffectiveChartBpm(song, mode, modifier);

      if (realBundle) {
        usingReal = true;
        loadedRealRef.current = realBundle.loaded;
        setRealAudioSynced(true);
        setDetectedBpm(realBundle.loaded.estimatedBpm);
        resolvedBeatPeriodSec = realBundle.loaded.beatPeriodSec || 60 / Math.max(60, realBundle.loaded.estimatedBpm);
        resolvedBeatPhaseSec = realBundle.loaded.beatPhaseSec || 0;
        if (realBundle.loaded.artworkUrl) {
          setArtworkUrl(realBundle.loaded.artworkUrl);
        }
        setAudioStatusLabel(
          `100% Audio Clock Lock (${realBundle.loaded.source === 'local' ? 'MP3' : 'Live Track'}) · ${activePace.toUpperCase()}`
        );

        if (song.customNotes && song.customNotes.length > 0 && !song.customAudioUrl) {
          baseChart = song.customNotes;
        } else {
          baseChart = buildChartFromRealAudioAnalysis(
            realBundle.analysis,
            activePace,
            lanes,
            targetDuration,
            song.rootMidi,
            song.seed,
            isBoss,
            modifier === 'one_hand'
          );
        }
      } else {
        loadedRealRef.current = null;
        setRealAudioSynced(false);
        setDetectedBpm(Math.round(effectiveSynthBpm));
        resolvedBeatPeriodSec = 60 / effectiveSynthBpm;
        resolvedBeatPhaseSec = 0;
        setAudioStatusLabel(`100% Hardware Synth Lock · ${Math.round(effectiveSynthBpm)} BPM`);
        baseChart = generateSongChart(song, lanes, mode, modifier, activePace);
      }

      const liveNotes: LiveNote[] = [];
      if (isTwoPlayer) {
        for (const n of baseChart) {
          liveNotes.push({ ...n, state: 'pending', holdProgress: 0, slideLaneCurrent: n.lane, playerSide: 1 });
          liveNotes.push({
            ...n,
            id: n.id + 100000,
            state: 'pending',
            holdProgress: 0,
            slideLaneCurrent: n.lane,
            playerSide: 2,
          });
        }
      } else {
        for (const n of baseChart) {
          liveNotes.push({ ...n, state: 'pending', holdProgress: 0, slideLaneCurrent: n.lane, playerSide: 1 });
        }
      }

      notesRef.current = liveNotes;
      particlesRef.current = [];
      popupsRef.current = [];
      laneFlashRef.current = new Array(8).fill(0);
      lanePressedRef.current = new Array(8).fill(false);
      padOffsetRef.current = new Array(8).fill(0);
      padVelRef.current = new Array(8).fill(0);
      padHitRingRef.current = new Array(8).fill(0);
      activePointerLaneRef.current.clear();

      stateRef.current = {
        elapsedSec: 0,
        lastFrameMs: performance.now(),
        lastBeatIdx: -1,
        beatPeriodSec: resolvedBeatPeriodSec,
        beatPhaseSec: resolvedBeatPhaseSec,
        boardKickY: 0,
        boardKickVel: 0,
        paused: false,
        loading: false,
        finished: false,
        useRealAudio: usingReal,
        score: 0,
        p2Score: 0,
        combo: 0,
        maxCombo: 0,
        perfectCount: 0,
        greatCount: 0,
        goodCount: 0,
        missCount: 0,
        shield: 100,
        bossHp: 100,
        bossPhase: 1,
        beatPulse: 0,
        speedFactor: 1,
        timingHistoryMs: [],
        replayEvents: [],
        replayIdx: 0,
        durationSec: targetDuration,
        lastHudSyncMs: 0,
      };

      // Start 100% hardware-clock audio playback (Real Song OR Lookahead Synth Clock!)
      if (usingReal && realBundle) {
        const rate = modifier === 'slow_motion' ? 0.88 : 1.0;
        await superBricksAudio.startRealSongPlayback(realBundle.loaded, 0, rate);
      } else {
        await superBricksAudio.startSynthClock(song, effectiveSynthBpm, 0, 1.0);
      }

      if (token !== sessionTokenRef.current) return;
      stateRef.current.lastFrameMs = performance.now();

      setLoadingAudio(false);
      setStartBannerVisible(true);
      setHudState({
        score: 0,
        p2Score: 0,
        combo: 0,
        maxCombo: 0,
        multiplier: 1,
        accuracy: 100,
        progressPct: 0,
        shield: 100,
        bossHp: 100,
        bossPhase: 1,
        ghostScore: 0,
        rivalScore: 0,
        lastTimingMs: 0,
        recentTimingsMs: [],
        speedFactor: 1,
      });
    },
    [song, lanes, mode, modifier, isTwoPlayer, isBoss, muted, beatPace, profile.settings.masterVolume, profile.settings.musicVolume, profile.settings.sfxVolume]
  );

  useEffect(() => {
    void initSession();
    return () => {
      sessionTokenRef.current++;
      superBricksAudio.stopRealSongPlayback();
      superBricksAudio.stopSynthClock();
    };
  }, [initSession]);

  // Hide the compact start prompt smoothly after 2.3s once loaded
  useEffect(() => {
    if (!startBannerVisible || loadingAudio) return;
    const t = window.setTimeout(() => setStartBannerVisible(false), 2300);
    return () => window.clearTimeout(t);
  }, [startBannerVisible, loadingAudio]);

  const completeRun = useCallback(
    (victory: boolean) => {
      const st = stateRef.current;
      if (st.finished) return;
      st.finished = true;
      superBricksAudio.stopRealSongPlayback();
      superBricksAudio.stopSynthClock();
      superBricksAudio.playFanfare(victory);

      const totalJudged = st.perfectCount + st.greatCount + st.goodCount + st.missCount;
      const weighted =
        st.perfectCount * 1.0 + st.greatCount * 0.78 + st.goodCount * 0.45;
      const accuracy =
        totalJudged > 0 ? Number(((weighted / totalJudged) * 100).toFixed(1)) : 100;

      let finalVictory = victory;
      if (modifier === 'accuracy_95' && accuracy < 95) finalVictory = false;
      if (isBoss && st.bossHp > 25 && !victory) finalVictory = false;

      // Star Rating Rule: Perfect = 3 ★, Mid = 2 ★, Bad / Clear = 1 ★ (10 ★ = +1 Level!)
      let stars = 1;
      if (accuracy >= 85) stars = 3;
      else if (accuracy >= 60) stars = 2;
      else stars = 1;

      let grade: GameplayRunResult['grade'] = 'D';
      if (accuracy >= 96 && st.missCount === 0) grade = 'S+';
      else if (accuracy >= 90) grade = 'S';
      else if (accuracy >= 80) grade = 'A';
      else if (accuracy >= 65) grade = 'B';
      else if (accuracy >= 50) grade = 'C';

      const prevBest = profile.songRecords[song.id]?.bestScore || 0;
      const xpEarned = Math.round(
        (finalVictory ? 150 : 60) + st.score * 0.009 + stars * 55 + (isBoss ? 90 : 0)
      );
      const coinsEarned = Math.round(
        (finalVictory ? 110 : 35) + st.score * 0.005 + stars * 40 + (mode === 'daily_challenge' ? 120 : 0)
      );
      const gemsEarned =
        (finalVictory && stars === 3 ? 6 : finalVictory ? 2 : 0) +
        (mode === 'daily_challenge' || mode === 'boss_battle' ? 6 : 0);

      const rivalScore = Math.round(st.score * 0.92 + 1200);
      const racePlacement =
        mode === 'multiplayer_race'
          ? st.score >= rivalScore
            ? 1
            : st.score >= rivalScore * 0.85
              ? 2
              : 3
          : undefined;

      onFinish({
        song: { ...song, bpm: detectedBpm, artworkUrl: artworkUrl || song.artworkUrl },
        mode,
        modifier,
        victory: finalVictory,
        score: Math.round(st.score),
        accuracy,
        maxCombo: st.maxCombo,
        perfectCount: st.perfectCount,
        greatCount: st.greatCount,
        goodCount: st.goodCount,
        missCount: st.missCount,
        stars,
        grade,
        xpEarned,
        coinsEarned,
        gemsEarned,
        isNewHighScore: st.score > prevBest && st.score > 0,
        previousBestScore: prevBest,
        timingHistoryMs: st.timingHistoryMs,
        replayEvents: st.replayEvents,
        p2Score: isTwoPlayer ? Math.round(st.p2Score) : undefined,
        bossDefeated: isBoss && finalVictory,
        racePlacement,
        durationPlayedSec: Math.round(st.elapsedSec),
      });
    },
    [song, detectedBpm, artworkUrl, mode, modifier, isBoss, isTwoPlayer, profile.songRecords, onFinish]
  );

  // Ergonomic lower-third Hit Receptor Bar + crisp readable approach speed!
  const getLayoutMetrics = useCallback(
    (w: number, h: number) => {
      const extraTouch = Boolean(profile.settings.extraTouchMode);
      const boardWidth = isTwoPlayer
        ? Math.min(w - 20, 780)
        : extraTouch
          ? Math.min(w - 14, lanes <= 3 ? 460 : lanes === 4 ? 548 : lanes === 5 ? 620 : 684)
          : Math.min(w - 24, lanes <= 3 ? 378 : lanes === 4 ? 468 : lanes === 5 ? 540 : 612);
      const boardLeft = (w - boardWidth) / 2;
      // Ergonomic lower-third receptor line right above the slim progress footer (gives long sightline!)
      const hitLineY = isReverse
        ? Math.max(128, Math.min(180, h * 0.22))
        : Math.max(h * 0.68, h - 132);

      // Crisp arcade scroll speed (~1.15s sightline from top to receptor at 1.0x speed)
      const pixelsPerSec =
        h *
        0.58 *
        profile.settings.tileSpeed *
        stateRef.current.speedFactor;

      const sizeScale = extraTouch
        ? 1.38
        : profile.settings.tileSize === 'xl'
          ? 1.28
          : profile.settings.tileSize === 'normal'
            ? 0.85
            : 1.0;
      const baseTileHeight = Math.round(Math.max(48, Math.min(68, h * 0.082)) * sizeScale);

      if (isTwoPlayer) {
        const gap = 24;
        const halfW = (boardWidth - gap) / 2;
        const laneW = halfW / lanes;
        return { boardLeft, boardWidth, hitLineY, pixelsPerSec, laneW, gap, halfW, baseTileHeight };
      }
      const laneW = boardWidth / lanes;
      return { boardLeft, boardWidth, hitLineY, pixelsPerSec, laneW, gap: 0, halfW: boardWidth, baseTileHeight };
    },
    [
      isTwoPlayer,
      lanes,
      isReverse,
      profile.settings.tileSpeed,
      profile.settings.tileSize,
      profile.settings.extraTouchMode,
    ]
  );

  const getLaneX = useCallback(
    (
      metrics: ReturnType<typeof getLayoutMetrics>,
      lane: number,
      playerSide: 1 | 2 = 1
    ) => {
      if (isTwoPlayer) {
        const base =
          playerSide === 1
            ? metrics.boardLeft
            : metrics.boardLeft + metrics.halfW + metrics.gap;
        return base + lane * metrics.laneW;
      }
      return metrics.boardLeft + lane * metrics.laneW;
    },
    [isTwoPlayer]
  );

  const registerJudgment = useCallback(
    (
      judgment: JudgmentType,
      deltaMs: number,
      lane: number,
      playerSide: 1 | 2,
      midiNote: number,
      noteDurationSec: number
    ) => {
      const st = stateRef.current;
      const canvas = canvasRef.current;
      const w = canvas ? canvas.clientWidth : 600;
      const h = canvas ? canvas.clientHeight : 800;
      const m = getLayoutMetrics(w, h);
      const cx = getLaneX(m, lane, playerSide) + m.laneW * 0.5;
      const cy = m.hitLineY;

      const multMod =
        (modifier === 'double_score' ? 2 : 1) *
        (mode === 'speed_challenge' ? 1.5 : 1);

      if (playerSide === 2) {
        if (judgment !== 'MISS') {
          const pts = judgment === 'PERFECT' ? 300 : judgment === 'GREAT' ? 200 : 100;
          st.p2Score += pts * multMod;
          superBricksAudio.playNoteHit(midiNote, song.genre, profile.equippedSfx, judgment === 'PERFECT', noteDurationSec);
        }
      } else {
        st.replayEvents.push({
          timeSec: Number(st.elapsedSec.toFixed(3)),
          lane,
          judgment,
          deltaMs: Math.round(deltaMs),
        });

        if (judgment === 'MISS') {
          st.missCount++;
          st.combo = 0;
          superBricksAudio.playMissSfx();

          // Real song KEEPS PLAYING in Classic / Arcade / Endless / Zen / Practice!
          if (mode === 'hardcore') {
            st.shield = Math.max(0, st.shield - 34);
          } else if (mode === 'survival' || isBoss) {
            st.shield = Math.max(0, st.shield - 12);
          }

          if (modifier === 'no_miss') {
            completeRun(false);
            return;
          }
          if ((mode === 'hardcore' || mode === 'survival' || isBoss) && st.shield <= 0) {
            completeRun(false);
            return;
          }
        } else {
          if (judgment === 'PERFECT') st.perfectCount++;
          else if (judgment === 'GREAT') st.greatCount++;
          else st.goodCount++;

          st.combo++;
          if (st.combo > st.maxCombo) st.maxCombo = st.combo;
          const comboMult = st.combo >= 50 ? 8 : st.combo >= 25 ? 4 : st.combo >= 10 ? 2 : 1;
          const basePts = judgment === 'PERFECT' ? 300 : judgment === 'GREAT' ? 200 : 110;
          st.score += basePts * comboMult * multMod;
          st.timingHistoryMs.push(Math.round(deltaMs));

          if (mode === 'survival' && judgment === 'PERFECT') {
            st.shield = Math.min(100, st.shield + 2);
          }
          if (isBoss) {
            const dmg = judgment === 'PERFECT' ? 1.8 : 1.0;
            st.bossHp = Math.max(0, st.bossHp - dmg);
            st.bossPhase = st.bossHp <= 33 ? 3 : st.bossHp <= 66 ? 2 : 1;
          }

          superBricksAudio.playNoteHit(
            midiNote,
            song.genre,
            profile.equippedSfx,
            judgment === 'PERFECT',
            noteDurationSec
          );

          if (profile.settings.hapticsEnabled && typeof navigator !== 'undefined' && navigator.vibrate) {
            navigator.vibrate(judgment === 'PERFECT' ? 10 : 6);
          }
        }
      }

      const color =
        judgment === 'PERFECT'
          ? '#00f5d4'
          : judgment === 'GREAT'
            ? '#38bdf8'
            : judgment === 'GOOD'
              ? '#facc15'
              : '#fb7185';

      popupsRef.current.push({
        text: judgment,
        subtext:
          judgment === 'MISS'
            ? ''
            : Math.abs(deltaMs) < 22
              ? 'ON BEAT'
              : deltaMs < 0
                ? `${Math.round(deltaMs)}ms EARLY`
                : `+${Math.round(deltaMs)}ms LATE`,
        x: cx,
        y: cy + (isReverse ? 54 : -54),
        color,
        age: 0,
        maxAge: 0.55,
      });

      if (judgment !== 'MISS') {
        const skinCol = resolveSkinColors(
          profile.equippedSkin,
          lane,
          st.elapsedSec,
          profile.customTileDesign,
          profile.settings.colorblindMode,
          profile.settings.highContrast
        );
        spawnHitParticles(
          particlesRef.current,
          cx,
          cy,
          skinCol.glow,
          profile.equippedEffect,
          st.combo,
          profile.settings.reducedMotion
        );
      }
    },
    [
      getLayoutMetrics,
      getLaneX,
      modifier,
      mode,
      isBoss,
      isReverse,
      song.genre,
      profile.equippedSfx,
      profile.equippedSkin,
      profile.equippedEffect,
      profile.customTileDesign,
      profile.settings,
      completeRun,
    ]
  );

  // Crisp rhythm timing windows with spring-damper receptor impulse physics!
  const triggerLaneHit = useCallback(
    (lane: number, playerSide: 1 | 2 = 1, directNoteId?: number) => {
      const st = stateRef.current;
      if (st.paused || st.loading || st.finished || replayData) return;

      const flashIdx = playerSide === 2 ? lane + lanes : lane;
      laneFlashRef.current[flashIdx] = 1;
      lanePressedRef.current[flashIdx] = true;
      // Tactile downward spring kick on the receptor pad
      padVelRef.current[flashIdx] += isReverse ? -210 : 210;

      const tight = mode === 'hardcore' ? 0.78 : 1.0;
      const offsetSec = profile.settings.audioOffsetMs / 1000;
      const activeAudioSec = superBricksAudio.getActiveAudioElapsedSec();
      const clockNow = activeAudioSec !== null ? activeAudioSec : st.elapsedSec;
      const judgeTime = clockNow + offsetSec;

      let candidate: LiveNote | null = null;
      let bestDelta = Infinity;
      const earlyLimit = directNoteId !== undefined ? -0.34 : -0.24;
      const lateLimit = 0.215;

      for (const n of notesRef.current) {
        if (n.state !== 'pending' || (n.playerSide || 1) !== playerSide) continue;
        if (directNoteId !== undefined) {
          if (n.id === directNoteId) {
            const d = judgeTime - n.timeSec;
            if (d >= earlyLimit && d <= lateLimit) {
              candidate = n;
              bestDelta = d;
            }
            break;
          }
          continue;
        }
        if (n.lane !== lane) continue;
        const delta = judgeTime - n.timeSec;
        if (delta >= earlyLimit && delta <= lateLimit) {
          if (!candidate || Math.abs(delta) < Math.abs(bestDelta)) {
            candidate = n;
            bestDelta = delta;
          }
        }
      }

      if (!candidate) return;

      // Authentic tight rhythm grading: PERFECT <= ±68ms, GREAT <= ±130ms, GOOD <= ±195ms
      const absMs = Math.abs(bestDelta * 1000);
      let judgment: JudgmentType = 'GOOD';
      if (absMs <= 68 * tight) judgment = 'PERFECT';
      else if (absMs <= 130 * tight) judgment = 'GREAT';
      else judgment = 'GOOD';

      if (candidate.kind === 'hold' || candidate.kind === 'slide') {
        candidate.state = 'holding';
      } else {
        candidate.state = 'hit';
      }

      // Trigger luminous receptor shockwave & subtle board recoil on crisp hits
      padHitRingRef.current[flashIdx] = judgment === 'PERFECT' ? 1.0 : 0.65;
      if (judgment === 'PERFECT' && !profile.settings.reducedMotion) {
        st.boardKickVel += isReverse ? -58 : 58;
      }

      registerJudgment(
        judgment,
        bestDelta * 1000,
        candidate.lane,
        playerSide,
        candidate.midiNote,
        candidate.durationSec
      );
      return candidate.id;
    },
    [lanes, mode, isReverse, profile.settings.audioOffsetMs, profile.settings.reducedMotion, replayData, registerJudgment]
  );

  const releaseLane = useCallback(
    (lane: number, playerSide: 1 | 2 = 1) => {
      const flashIdx = playerSide === 2 ? lane + lanes : lane;
      lanePressedRef.current[flashIdx] = false;

      const st = stateRef.current;
      const activeAudioSec = superBricksAudio.getActiveAudioElapsedSec();
      const clockNow = activeAudioSec !== null ? activeAudioSec : st.elapsedSec;
      for (const n of notesRef.current) {
        if (n.state === 'holding' && (n.playerSide || 1) === playerSide) {
          const targetLane = n.endLane !== undefined ? n.endLane : n.lane;
          if (n.lane === lane || targetLane === lane) {
            const endTime = n.timeSec + n.durationSec;
            const remaining = endTime - clockNow;
            if (remaining <= 0.16) {
              n.state = 'hit';
              registerJudgment('PERFECT', remaining * 1000, targetLane, playerSide, n.midiNote + 12, 0.14);
            } else {
              n.state = 'hit';
              registerJudgment('GOOD', -remaining * 1000, lane, playerSide, n.midiNote, 0.1);
            }
          }
        }
      }
    },
    [lanes, registerJudgment]
  );

  const handleTogglePause = useCallback(() => {
    if (stateRef.current.loading || stateRef.current.finished) return;
    setPaused((prev) => {
      const next = !prev;
      stateRef.current.paused = next;
      if (stateRef.current.useRealAudio) {
        if (next) {
          superBricksAudio.pauseRealSongPlayback();
        } else {
          superBricksAudio.resumeRealSongPlayback();
        }
      } else {
        if (next) {
          superBricksAudio.pauseSynthClock();
        } else {
          superBricksAudio.resumeSynthClock();
        }
      }
      return next;
    });
  }, []);

  // Keyboard listener (Laptop Mode: V, B, N / V, B, N, M + D, F, J, K + Esc Pause)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      if (e.key === 'Escape') {
        handleTogglePause();
        return;
      }
      const mapped = mapKeyToLane(e.key.toUpperCase(), lanes, isTwoPlayer);
      if (mapped) {
        e.preventDefault();
        triggerLaneHit(mapped.lane, mapped.player);
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const mapped = mapKeyToLane(e.key.toUpperCase(), lanes, isTwoPlayer);
      if (mapped) {
        e.preventDefault();
        releaseLane(mapped.lane, mapped.player);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [lanes, isTwoPlayer, triggerLaneHit, releaseLane, handleTogglePause]);

  // Direct Touchscreen & Mouse Pointer Handler — Touch the BIG falling tiles directly OR tap any lane!
  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.setPointerCapture(e.pointerId);
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const m = getLayoutMetrics(rect.width, rect.height);
    const st = stateRef.current;

    // 1. Direct falling-tile hit-test first — touch ANY visible tile anytime!
    const syncedElapsed = st.elapsedSec + profile.settings.audioOffsetMs / 1000;
    let directTile: LiveNote | null = null;
    for (const n of notesRef.current) {
      if (n.state !== 'pending') continue;
      const side = n.playerSide || 1;
      const laneX = getLaneX(m, n.lane, side);
      const timeUntil = n.timeSec - syncedElapsed;
      const tailTimeUntil = n.timeSec + n.durationSec - syncedElapsed;
      const headY = isReverse
        ? m.hitLineY + timeUntil * m.pixelsPerSec
        : m.hitLineY - timeUntil * m.pixelsPerSec;
      const tailY = isReverse
        ? m.hitLineY + tailTimeUntil * m.pixelsPerSec
        : m.hitLineY - tailTimeUntil * m.pixelsPerSec;
      const tileH =
        n.durationSec > 0
          ? Math.max(m.baseTileHeight, Math.abs(headY - tailY) + m.baseTileHeight)
          : m.baseTileHeight;
      const tileTop =
        n.durationSec > 0
          ? isReverse
            ? headY - m.baseTileHeight * 0.5
            : tailY - m.baseTileHeight * 0.5
          : headY - tileH * 0.5;
      const tileBottom = tileTop + tileH;

      const padX = profile.settings.extraTouchMode ? 24 : 10;
      const padTop = profile.settings.extraTouchMode ? 42 : 22;
      const padBot = profile.settings.extraTouchMode ? 46 : 26;
      if (
        x >= laneX - padX &&
        x <= laneX + m.laneW + padX &&
        y >= tileTop - padTop &&
        y <= tileBottom + padBot
      ) {
        directTile = n;
        break;
      }
    }

    if (directTile) {
      const side = directTile.playerSide || 1;
      const hitId = triggerLaneHit(directTile.lane, side, directTile.id);
      activePointerLaneRef.current.set(e.pointerId, {
        player: side,
        lane: directTile.lane,
        noteId: hitId,
      });
      return;
    }

    // 2. Fallback: map x coordinate to lane!
    let playerSide: 1 | 2 = 1;
    let lane = 0;
    if (isTwoPlayer) {
      const p2Start = m.boardLeft + m.halfW + m.gap;
      if (x >= p2Start) {
        playerSide = 2;
        lane = Math.floor((x - p2Start) / m.laneW);
      } else {
        playerSide = 1;
        lane = Math.floor((x - m.boardLeft) / m.laneW);
      }
    } else {
      lane = Math.floor((x - m.boardLeft) / m.laneW);
    }

    if (lane >= 0 && lane < lanes) {
      const hitId = triggerLaneHit(lane, playerSide);
      activePointerLaneRef.current.set(e.pointerId, {
        player: playerSide,
        lane,
        noteId: hitId,
      });
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const tracked = activePointerLaneRef.current.get(e.pointerId);
    if (!tracked || !canvasRef.current) return;
    const rect = canvasRef.current.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const m = getLayoutMetrics(rect.width, rect.height);
    const base =
      tracked.player === 2
        ? m.boardLeft + m.halfW + m.gap
        : m.boardLeft;
    const newLane = Math.max(0, Math.min(lanes - 1, Math.floor((x - base) / m.laneW)));
    if (newLane !== tracked.lane) {
      const oldFlash = tracked.player === 2 ? tracked.lane + lanes : tracked.lane;
      const newFlash = tracked.player === 2 ? newLane + lanes : newLane;
      lanePressedRef.current[oldFlash] = false;
      lanePressedRef.current[newFlash] = true;
      laneFlashRef.current[newFlash] = 0.85;
      tracked.lane = newLane;
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const tracked = activePointerLaneRef.current.get(e.pointerId);
    if (!tracked) return;
    releaseLane(tracked.lane, tracked.player);
    activePointerLaneRef.current.delete(e.pointerId);
  };

  // Main 60/120fps Canvas Game Loop (Hardware-Audio-Clock Synced!)
  useEffect(() => {
    let rafId = 0;

    const frame = (nowMs: number) => {
      const canvas = canvasRef.current;
      const container = containerRef.current;
      if (!canvas || !container) {
        rafId = requestAnimationFrame(frame);
        return;
      }

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const cw = container.clientWidth;
      const ch = container.clientHeight;
      if (canvas.width !== Math.floor(cw * dpr) || canvas.height !== Math.floor(ch * dpr)) {
        canvas.width = Math.floor(cw * dpr);
        canvas.height = Math.floor(ch * dpr);
      }

      const ctx = canvas.getContext('2d');
      if (!ctx) {
        rafId = requestAnimationFrame(frame);
        return;
      }

      const st = stateRef.current;
      const dt = Math.min(0.05, Math.max(0, (nowMs - st.lastFrameMs) / 1000));
      st.lastFrameMs = nowMs;

      if (!st.paused && !st.loading && !st.finished) {
        if (mode === 'endless' || mode === 'arcade') {
          st.speedFactor = 1 + Math.min(0.42, st.elapsedSec * 0.003);
        } else if (modifier === 'sudden_speed') {
          const wave = Math.floor(st.elapsedSec / 8) % 2;
          st.speedFactor = wave === 1 ? 1.25 : 0.9;
        } else if (modifier === 'adaptive' || profile.settings.adaptiveDifficulty) {
          st.speedFactor = 0.9 + Math.min(0.35, st.combo * 0.006);
        } else {
          st.speedFactor = 1;
        }

        // 100% Hardware Audio-Clock Sync (BOTH Real Song AND Lookahead Synth Mode — ZERO DRIFT!)
        if (!st.useRealAudio) {
          superBricksAudio.pumpSynthScheduler();
        }
        const activeClockSec = superBricksAudio.getActiveAudioElapsedSec();
        if (activeClockSec !== null) {
          st.elapsedSec = activeClockSec;
        } else {
          st.elapsedSec += dt;
        }

        // Exact musical beat phase pulse + live FFT bass boost
        const beatPeriod = Math.max(0.25, st.beatPeriodSec);
        const beatPos = (st.elapsedSec - st.beatPhaseSec) / beatPeriod;
        const beatIdx = Math.floor(beatPos);
        const beatFrac = beatPos - beatIdx;
        const gridPulse = beatPos >= 0 ? Math.exp(-beatFrac * 6.5) : 0;
        if (beatIdx > st.lastBeatIdx && beatIdx >= 0) {
          st.lastBeatIdx = beatIdx;
        }
        const bars = superBricksAudio.getVisualizerBars(12);
        const bassEnergy = (bars[0] + bars[1] + bars[2]) / 3;
        st.beatPulse = Math.max(gridPulse, Math.min(1, bassEnergy * 1.15));

        // 2nd-order Spring-Damper Physics for Receptor Pads & Subtle Playfield Recoil
        const kPad = 580;
        const cPad = 28;
        for (let i = 0; i < padOffsetRef.current.length; i++) {
          const targetOffset = lanePressedRef.current[i] ? (isReverse ? -5 : 5) : 0;
          const acc = -kPad * (padOffsetRef.current[i] - targetOffset) - cPad * padVelRef.current[i];
          padVelRef.current[i] += acc * dt;
          padOffsetRef.current[i] += padVelRef.current[i] * dt;
          padHitRingRef.current[i] = Math.max(0, padHitRingRef.current[i] - dt * 3.8);
        }
        const kickAcc = -420 * st.boardKickY - 26 * st.boardKickVel;
        st.boardKickVel += kickAcc * dt;
        st.boardKickY += st.boardKickVel * dt;

        // Automated Replay playback mode
        if (replayData) {
          while (
            st.replayIdx < replayData.events.length &&
            replayData.events[st.replayIdx].timeSec <= st.elapsedSec
          ) {
            const ev = replayData.events[st.replayIdx++];
            laneFlashRef.current[ev.lane] = 1;
            padVelRef.current[ev.lane] += isReverse ? -190 : 190;
            padHitRingRef.current[ev.lane] = 1;
            const matchNote = notesRef.current.find(
              (n) => n.state === 'pending' && n.lane === ev.lane && Math.abs(n.timeSec - ev.timeSec) < 0.22
            );
            if (matchNote) {
              matchNote.state = 'hit';
              registerJudgment(ev.judgment, ev.deltaMs, ev.lane, 1, matchNote.midiNote, matchNote.durationSec);
            }
          }
        }

        // Evaluate missed notes (+215ms past hit line) & auto-complete hold notes
        const syncedNow = st.elapsedSec + profile.settings.audioOffsetMs / 1000;
        for (const n of notesRef.current) {
          if (n.state === 'pending') {
            if (syncedNow - n.timeSec > 0.215) {
              n.state = 'missed';
              if (mode !== 'zen') {
                registerJudgment('MISS', 215, n.lane, n.playerSide || 1, n.midiNote, 0);
              }
            }
          } else if (n.state === 'holding') {
            const endTime = n.timeSec + n.durationSec;
            n.holdProgress = Math.min(1, (syncedNow - n.timeSec) / Math.max(0.05, n.durationSec));
            if (syncedNow >= endTime) {
              n.state = 'hit';
              const targetLane = n.endLane !== undefined ? n.endLane : n.lane;
              registerJudgment('PERFECT', 0, targetLane, n.playerSide || 1, n.midiNote + 12, 0.14);
            }
          }
        }

        for (let i = particlesRef.current.length - 1; i >= 0; i--) {
          const p = particlesRef.current[i];
          p.life += dt;
          if (p.life >= p.maxLife) {
            particlesRef.current.splice(i, 1);
            continue;
          }
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.vy += 320 * dt;
          p.alpha = 1 - p.life / p.maxLife;
        }

        for (let i = popupsRef.current.length - 1; i >= 0; i--) {
          const pop = popupsRef.current[i];
          pop.age += dt;
          if (pop.age >= pop.maxAge) popupsRef.current.splice(i, 1);
        }

        for (let i = 0; i < laneFlashRef.current.length; i++) {
          laneFlashRef.current[i] = Math.max(0, laneFlashRef.current[i] - dt * 5.2);
        }

        if (st.elapsedSec >= st.durationSec) {
          completeRun(true);
        }
      }

      // ================== RENDER FRAME ==================
      ctx.save();
      ctx.scale(dpr, dpr);

      // Dynamic background shifts smoothly per song AND evolves on big combo streaks!
      const comboThemeShift: StageThemeId =
        profile.settings.dynamicSongBackground && !activeThemeOverride && st.combo >= 40
          ? STAGE_THEMES_CYCLE[(song.seed + Math.floor(st.combo / 40)) % STAGE_THEMES_CYCLE.length].id
          : resolvedStageTheme;

      drawStageBackground(
        ctx,
        cw,
        ch,
        comboThemeShift,
        st.elapsedSec,
        profile.settings.colorSyncBeat ? st.beatPulse : 0,
        profile.customBackgroundDesign,
        profile.settings.reducedMotion
      );

      // Blend real song album art (blurred glow feel) OR stage backdrop art
      const backdropImg = artImageRef.current || bgImageRef.current;
      if (backdropImg && comboThemeShift !== 'custom_bg') {
        ctx.save();
        ctx.globalAlpha = artImageRef.current ? 0.2 : 0.22;
        const scale = Math.max(cw / backdropImg.width, ch / backdropImg.height);
        const iw = backdropImg.width * scale;
        const ih = backdropImg.height * scale;
        ctx.drawImage(backdropImg, (cw - iw) / 2, (ch - ih) / 2, iw, ih);
        ctx.restore();
      }

      // Reactive Real-Audio Equalizer Visualizer behind the lanes
      if (profile.settings.showVisualizer) {
        const bars = superBricksAudio.getVisualizerBars(28);
        const barW = cw / bars.length;
        ctx.save();
        for (let i = 0; i < bars.length; i++) {
          const bh = bars[i] * ch * 0.3;
          const grad = ctx.createLinearGradient(0, ch, 0, ch - bh);
          grad.addColorStop(0, 'rgba(255, 42, 133, 0.28)');
          grad.addColorStop(1, 'rgba(0, 229, 255, 0.08)');
          ctx.fillStyle = grad;
          ctx.fillRect(i * barW + 2, ch - bh, barW - 4, bh);
        }
        ctx.restore();
      }

      const m = getLayoutMetrics(cw, ch);

      const drawPlayfield = (playerSide: 1 | 2) => {
        const fieldLeft =
          isTwoPlayer && playerSide === 2
            ? m.boardLeft + m.halfW + m.gap
            : m.boardLeft;
        const fieldW = m.halfW;
        const hitY = m.hitLineY + st.boardKickY;

        ctx.fillStyle = 'rgba(6, 5, 16, 0.84)';
        ctx.fillRect(fieldLeft, 0, fieldW, ch);

        // Clean vertical side rails with subtle beat pulse
        ctx.strokeStyle =
          playerSide === 2
            ? `rgba(0, 229, 255, ${0.42 + st.beatPulse * 0.3})`
            : `rgba(255, 42, 133, ${0.42 + st.beatPulse * 0.35})`;
        ctx.lineWidth = 2;
        ctx.strokeRect(fieldLeft, 0, fieldW, ch);

        // Lane press glow beams & dividers
        for (let l = 0; l < lanes; l++) {
          const lx = fieldLeft + l * m.laneW;
          const flashIdx = playerSide === 2 ? l + lanes : l;
          const flash = Math.max(
            laneFlashRef.current[flashIdx],
            lanePressedRef.current[flashIdx] ? 0.58 : 0
          );

          if (flash > 0.01) {
            const bg = ctx.createLinearGradient(lx, hitY, lx, isReverse ? ch : 0);
            bg.addColorStop(0, `rgba(0, 245, 212, ${flash * 0.32})`);
            bg.addColorStop(0.35, `rgba(255, 42, 133, ${flash * 0.16})`);
            bg.addColorStop(1, 'rgba(0, 229, 255, 0)');
            ctx.fillStyle = bg;
            ctx.fillRect(lx, 0, m.laneW, ch);
          }

          if (l > 0) {
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.09)';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(lx, 0);
            ctx.lineTo(lx, ch);
            ctx.stroke();
          }
        }

        // 100% Audio-Locked Scrolling Beat & Measure Gridlines (so players literally SEE the rhythm lock!)
        const syncedVisualTime = st.elapsedSec + profile.settings.audioOffsetMs / 1000;
        const beatPeriod = Math.max(0.25, st.beatPeriodSec);
        const maxLookaheadSec = ch / Math.max(120, m.pixelsPerSec) + 0.3;
        const firstBeatN = Math.max(0, Math.floor((syncedVisualTime - 0.35 - st.beatPhaseSec) / beatPeriod));
        const lastBeatN = Math.ceil((syncedVisualTime + maxLookaheadSec - st.beatPhaseSec) / beatPeriod);

        ctx.save();
        for (let b = firstBeatN; b <= lastBeatN; b++) {
          const beatTime = st.beatPhaseSec + b * beatPeriod;
          const timeUntil = beatTime - syncedVisualTime;
          const by = isReverse ? hitY + timeUntil * m.pixelsPerSec : hitY - timeUntil * m.pixelsPerSec;
          if (by < -10 || by > ch + 10) continue;
          const isMeasureLine = b % 4 === 0;
          ctx.strokeStyle = isMeasureLine
            ? 'rgba(0, 245, 212, 0.24)'
            : 'rgba(255, 255, 255, 0.075)';
          ctx.lineWidth = isMeasureLine ? 1.8 : 1;
          ctx.beginPath();
          ctx.moveTo(fieldLeft + 2, by);
          ctx.lineTo(fieldLeft + fieldW - 2, by);
          ctx.stroke();
        }
        ctx.restore();

        // Crisp Ergonomic Hit Receptor Bar (PERFECT ±68ms band + luminous rail)
        const perfectHalfPx = Math.max(18, Math.min(36, 0.068 * m.pixelsPerSec));
        ctx.save();
        const bandGrad = ctx.createLinearGradient(0, hitY - perfectHalfPx, 0, hitY + perfectHalfPx);
        bandGrad.addColorStop(0, 'rgba(0, 245, 212, 0.02)');
        bandGrad.addColorStop(0.5, `rgba(0, 245, 212, ${0.14 + st.beatPulse * 0.1})`);
        bandGrad.addColorStop(1, 'rgba(0, 245, 212, 0.02)');
        ctx.fillStyle = bandGrad;
        ctx.fillRect(fieldLeft, hitY - perfectHalfPx, fieldW, perfectHalfPx * 2);

        const hzGrad = ctx.createLinearGradient(fieldLeft, 0, fieldLeft + fieldW, 0);
        hzGrad.addColorStop(0, '#ff2a85');
        hzGrad.addColorStop(0.5, '#00f5d4');
        hzGrad.addColorStop(1, '#38bdf8');
        ctx.shadowColor = '#00f5d4';
        ctx.shadowBlur = 12 + st.beatPulse * 12;
        ctx.fillStyle = hzGrad;
        ctx.fillRect(fieldLeft, hitY - 2, fieldW, 4);
        ctx.restore();

        // Integrated Spring-Damper Receptor Pads directly ON the Hit Line (V, B, N...)
        const keysForSide = isTwoPlayer
          ? playerSide === 1
            ? ['A', 'S', 'D']
            : ['V', 'B', 'N']
          : laptopKeys;

        for (let l = 0; l < lanes; l++) {
          const lx = fieldLeft + l * m.laneW;
          const cx = lx + m.laneW * 0.5;
          const flashIdx = playerSide === 2 ? l + lanes : l;
          const isPressed = lanePressedRef.current[flashIdx];
          const padDy = padOffsetRef.current[flashIdx];
          const ringVal = padHitRingRef.current[flashIdx];
          const keyLabel = keysForSide[l] || `${l + 1}`;
          const padW = m.laneW - 14;
          const padH = 38;
          const padY = hitY - padH * 0.5 + padDy;

          ctx.save();
          // Expanding shockwave ring on note hit
          if (ringVal > 0.02) {
            const prog = 1 - ringVal;
            const r = 18 + prog * (m.laneW * 0.48);
            ctx.strokeStyle = `rgba(0, 245, 212, ${ringVal * 0.85})`;
            ctx.lineWidth = 2.5;
            ctx.beginPath();
            ctx.arc(cx, hitY, r, 0, Math.PI * 2);
            ctx.stroke();
          }

          ctx.fillStyle = isPressed
            ? 'rgba(0, 245, 212, 0.28)'
            : 'rgba(13, 10, 28, 0.82)';
          ctx.strokeStyle = isPressed
            ? '#00f5d4'
            : `rgba(255, 255, 255, ${0.24 + st.beatPulse * 0.16})`;
          ctx.lineWidth = isPressed ? 2.4 : 1.5;
          ctx.beginPath();
          ctx.roundRect(lx + 7, padY, padW, padH, 9);
          ctx.fill();
          ctx.stroke();

          if (profile.settings.showKeyHints || st.elapsedSec < 4.5) {
            ctx.fillStyle = isPressed ? '#ffffff' : 'rgba(226, 232, 240, 0.88)';
            ctx.font = '700 15px "Chakra Petch", sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(keyLabel, cx, padY + padH * 0.5 + 0.5);
          }
          ctx.restore();
        }

        // Draw Falling Neon Tiles (dead-centered on exact audio beat time!)
        const memoryHidden =
          modifier === 'rhythm_memory' && Math.floor(st.elapsedSec / 4) % 2 === 1;

        for (const n of notesRef.current) {
          if (n.state === 'hit' || n.state === 'missed') continue;
          if ((n.playerSide || 1) !== playerSide) continue;

          const timeUntil = n.timeSec - syncedVisualTime;
          const tailTimeUntil = n.timeSec + n.durationSec - syncedVisualTime;
          if (timeUntil > 2.4 || tailTimeUntil < -0.35) continue;

          const headY = isReverse
            ? hitY + timeUntil * m.pixelsPerSec
            : hitY - timeUntil * m.pixelsPerSec;
          const tailY = isReverse
            ? hitY + tailTimeUntil * m.pixelsPerSec
            : hitY - tailTimeUntil * m.pixelsPerSec;

          const tileH =
            n.durationSec > 0
              ? Math.max(m.baseTileHeight, Math.abs(headY - tailY) + m.baseTileHeight)
              : m.baseTileHeight;
          const drawY =
            n.durationSec > 0
              ? isReverse
                ? headY - m.baseTileHeight * 0.5
                : tailY - m.baseTileHeight * 0.5
              : headY - tileH * 0.5;

          const laneX = fieldLeft + n.lane * m.laneW;
          const skinColors = resolveSkinColors(
            profile.equippedSkin,
            n.lane,
            st.elapsedSec,
            profile.customTileDesign,
            profile.settings.colorblindMode,
            profile.settings.highContrast
          );

          if (isInvisible && timeUntil < 0.55) {
            skinColors.opacity *= Math.max(0.04, timeUntil / 0.55);
          } else if (memoryHidden && timeUntil < 0.7) {
            skinColors.opacity *= 0.14;
          }

          if (n.kind === 'slide' && n.endLane !== undefined) {
            const endX = fieldLeft + n.endLane * m.laneW + m.laneW * 0.5;
            const startX = laneX + m.laneW * 0.5;
            ctx.save();
            ctx.strokeStyle = skinColors.glow;
            ctx.lineWidth = Math.max(16, m.laneW * 0.34);
            ctx.lineCap = 'round';
            ctx.globalAlpha = skinColors.opacity * 0.55;
            ctx.beginPath();
            ctx.moveTo(startX, headY);
            ctx.lineTo(endX, tailY);
            ctx.stroke();
            ctx.restore();
          }

          drawTileShape(
            ctx,
            laneX + 8,
            drawY,
            m.laneW - 16,
            tileH,
            profile.equippedShape,
            skinColors,
            profile.equippedTrail,
            n.kind === 'hold' || n.kind === 'slide',
            Boolean(n.accent || n.bossAttack)
          );

          if (n.kind === 'hold' || n.kind === 'slide') {
            ctx.save();
            ctx.fillStyle = '#ffffff';
            ctx.font = '700 11px "Chakra Petch", sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText(
              n.kind === 'slide'
                ? n.endLane! > n.lane
                  ? 'SLIDE →'
                  : '← SLIDE'
                : 'HOLD',
              laneX + m.laneW * 0.5,
              drawY + tileH * 0.5 + 4
            );
            ctx.restore();
          }
        }
      };

      drawPlayfield(1);
      if (isTwoPlayer) drawPlayfield(2);

      // Draw Hit Particles & Fireworks
      for (const p of particlesRef.current) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, p.alpha);
        if (p.shape === 'ring') {
          const radius = p.size + (p.life / p.maxLife) * 66;
          ctx.strokeStyle = p.color;
          ctx.lineWidth = 3.2;
          ctx.beginPath();
          ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
          ctx.stroke();
        } else if (p.shape === 'spark') {
          ctx.strokeStyle = p.color;
          ctx.lineWidth = 2.6;
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x - p.vx * 0.04, p.y - p.vy * 0.04);
          ctx.stroke();
        } else {
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // Draw Judgment Popups
      for (const pop of popupsRef.current) {
        const t = pop.age / pop.maxAge;
        ctx.save();
        ctx.globalAlpha = 1 - t;
        ctx.fillStyle = pop.color;
        ctx.font = '700 24px "Chakra Petch", sans-serif';
        ctx.textAlign = 'center';
        ctx.shadowColor = pop.color;
        ctx.shadowBlur = 12;
        ctx.fillText(pop.text, pop.x, pop.y - t * 30);
        if (pop.subtext) {
          ctx.shadowBlur = 0;
          ctx.fillStyle = '#e2e8f0';
          ctx.font = '600 11px "JetBrains Mono", monospace';
          ctx.fillText(pop.subtext, pop.x, pop.y - t * 30 + 19);
        }
        ctx.restore();
      }

      ctx.restore();

      // Throttled HUD React sync (15fps)
      if (nowMs - st.lastHudSyncMs > 65) {
        st.lastHudSyncMs = nowMs;
        const total = st.perfectCount + st.greatCount + st.goodCount + st.missCount;
        const acc =
          total > 0
            ? Number(
                (
                  ((st.perfectCount + st.greatCount * 0.78 + st.goodCount * 0.45) / total) *
                  100
                ).toFixed(1)
              )
            : 100;
        const mult = st.combo >= 50 ? 8 : st.combo >= 25 ? 4 : st.combo >= 10 ? 2 : 1;
        const prevBest = profile.songRecords[song.id]?.bestScore || 0;
        const frac = Math.min(1, st.elapsedSec / Math.max(1, st.durationSec));

        setHudState({
          score: Math.round(st.score),
          p2Score: Math.round(st.p2Score),
          combo: st.combo,
          maxCombo: st.maxCombo,
          multiplier: mult,
          accuracy: acc,
          progressPct: Math.round(frac * 100),
          shield: Math.round(st.shield),
          bossHp: Math.round(st.bossHp),
          bossPhase: st.bossPhase,
          ghostScore: Math.round(prevBest * frac),
          rivalScore: Math.round(frac * (song.difficulty * 8500 + 18000)),
          lastTimingMs: st.timingHistoryMs[st.timingHistoryMs.length - 1] || 0,
          recentTimingsMs: st.timingHistoryMs.slice(-6),
          speedFactor: Number(st.speedFactor.toFixed(2)),
        });
      }

      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(rafId);
  }, [
    song,
    detectedBpm,
    mode,
    modifier,
    isBoss,
    isTwoPlayer,
    isReverse,
    isInvisible,
    lanes,
    laptopKeys,
    profile,
    replayData,
    resolvedStageTheme,
    activeThemeOverride,
    getLayoutMetrics,
    registerJudgment,
    completeRun,
  ]);

  const handleToggleMute = () => {
    setMuted((m) => {
      const next = !m;
      superBricksAudio.setVolumes(
        next ? 0 : profile.settings.masterVolume,
        profile.settings.musicVolume,
        profile.settings.sfxVolume
      );
      return next;
    });
  };

  const handleCycleBackground = () => {
    const curIdx = STAGE_THEMES_CYCLE.findIndex((t) => t.id === resolvedStageTheme);
    const nextTheme = STAGE_THEMES_CYCLE[(curIdx + 1) % STAGE_THEMES_CYCLE.length];
    setActiveThemeOverride(nextTheme.id);
    onUpdateTheme(nextTheme.id, false);
    setScreenshotToast(`Background: ${nextTheme.label}`);
    window.setTimeout(() => setScreenshotToast(null), 1800);
  };

  const handleScreenshot = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    try {
      const url = canvas.toDataURL('image/png');
      const a = document.createElement('a');
      a.href = url;
      a.download = `superbricks-${song.title.toLowerCase().replace(/\s+/g, '-')}.png`;
      a.click();
      setScreenshotToast('Screenshot saved!');
      window.setTimeout(() => setScreenshotToast(null), 2200);
    } catch {
      setScreenshotToast('Screenshot captured');
      window.setTimeout(() => setScreenshotToast(null), 2200);
    }
  };

  const handleSwitchPaceInGame = (nextPace: BeatPace) => {
    onUpdateBeatPace(nextPace);
    void initSession(nextPace);
  };

  return (
    <div
      ref={containerRef}
      className="relative w-full h-full overflow-hidden bg-[#06020e] select-none touch-none"
    >
      <canvas
        ref={canvasRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className="block w-full h-full cursor-pointer"
      />

      {/* Top Song Progress Bar */}
      <div className="pointer-events-none fixed top-0 left-0 right-0 h-1.5 bg-white/10 z-30">
        <div
          className="h-full bg-gradient-to-r from-[#ff2a85] via-[#a855f7] to-[#00e5ff] transition-[width] duration-100"
          style={{ width: `${hudState.progressPct}%` }}
        />
      </div>

      {/* Compact Unobtrusive Gameplay HUD Header */}
      <div className="fixed top-3 left-3 right-3 z-30 flex items-start justify-between gap-2 pointer-events-none">
        <div className="pointer-events-auto flex items-center gap-2.5 rounded-xl bg-[#0c051a]/88 border border-white/15 px-3 py-2 backdrop-blur-md">
          <button
            onClick={handleTogglePause}
            className="h-9 w-9 rounded-lg bg-white/10 hover:bg-[#ff2a85] text-white flex items-center justify-center transition-colors cursor-pointer shrink-0"
            aria-label="Pause game"
          >
            {paused ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
          </button>
          {artworkUrl ? (
            <img
              src={artworkUrl}
              alt={song.title}
              referrerPolicy="no-referrer"
              className="h-9 w-9 rounded-lg object-cover border border-white/20 shrink-0 hidden sm:block"
            />
          ) : (
            <div
              className="h-9 w-9 rounded-lg shrink-0 hidden sm:flex items-center justify-center border border-white/20"
              style={{
                background: `linear-gradient(135deg, ${song.coverGradient[0]}, ${song.coverGradient[2]})`,
              }}
            >
              <Music2 className="w-4 h-4 text-white" />
            </div>
          )}
          <div className="min-w-0">
            <div className="font-display text-sm font-bold text-white truncate max-w-[140px] sm:max-w-[220px]">
              {song.title}
            </div>
            <div className="text-[11px] text-slate-300 truncate max-w-[140px] sm:max-w-[220px]">
              {song.artist} · {detectedBpm} BPM · {beatPace.toUpperCase()}
            </div>
          </div>
        </div>

        {/* Center Score, Combo & Live Timing Offset Meter (Early / Perfect / Late) */}
        <div className="flex flex-col items-center">
          <div className="font-mono-num text-2xl sm:text-4xl font-bold text-white tracking-tight drop-shadow-[0_0_16px_rgba(0,245,212,0.45)]">
            {hudState.score.toLocaleString()}
          </div>
          <div className="flex items-center gap-2.5 text-xs font-mono-num text-slate-200 mt-0.5">
            <span className="text-[#00f5d4] font-semibold">{hudState.accuracy}%</span>
            <span className="text-white/30">·</span>
            <span className="text-[#ff5db1] font-bold">{hudState.combo}x</span>
            <span className="text-white/30">·</span>
            <span className="text-[#38bdf8]">{hudState.multiplier}x</span>
          </div>
          {/* Live Hardware-Clock Timing Offset Bar (-180ms Early ... 0ms Perfect ... +180ms Late) */}
          <div className="mt-1.5 flex items-center gap-1.5">
            <span className="text-[9px] font-mono-num text-sky-300/70">EARLY</span>
            <div className="relative w-28 sm:w-36 h-2 rounded-full bg-white/10 border border-white/15 overflow-hidden">
              {/* Center ±68ms PERFECT window highlight */}
              <div
                className="absolute top-0 bottom-0 bg-[#00f5d4]/30"
                style={{ left: '31%', width: '38%' }}
              />
              {/* Exact 0ms beat center tick */}
              <div className="absolute top-0 bottom-0 left-1/2 w-[1.5px] -translate-x-1/2 bg-white/80" />
              {hudState.recentTimingsMs.map((ms, idx) => {
                const clamped = Math.max(-180, Math.min(180, ms));
                const pct = ((clamped + 180) / 360) * 100;
                const isLatest = idx === hudState.recentTimingsMs.length - 1;
                const dotColor =
                  Math.abs(ms) <= 68 ? '#00f5d4' : Math.abs(ms) <= 130 ? '#38bdf8' : '#facc15';
                return (
                  <div
                    key={idx}
                    className="absolute top-0 bottom-0 w-1.5 -translate-x-1/2 rounded-full"
                    style={{
                      left: `${pct}%`,
                      backgroundColor: dotColor,
                      opacity: isLatest ? 1 : 0.35 + idx * 0.1,
                    }}
                  />
                );
              })}
            </div>
            <span className="text-[9px] font-mono-num text-amber-300/70">LATE</span>
          </div>
          {isTwoPlayer && (
            <div className="mt-1 text-xs font-mono-num text-cyan-300">
              P1: {hudState.score.toLocaleString()} vs P2: {hudState.p2Score.toLocaleString()}
            </div>
          )}
        </div>

        {/* Right Controls: Live Background Change + Laptop/Touch + Screenshot + Mute */}
        <div className="pointer-events-auto flex items-center gap-1.5 rounded-xl bg-[#0c051a]/88 border border-white/15 p-1.5 backdrop-blur-md">
          <button
            onClick={handleCycleBackground}
            className="px-2.5 py-2 rounded-lg text-xs font-semibold bg-white/10 hover:bg-[#a855f7] text-white flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
            title="Change Song Background Theme Live"
          >
            <Palette className="w-3.5 h-3.5 text-[#00f5d4]" />
            <span className="hidden md:inline">Change BG</span>
          </button>
          <button
            onClick={() =>
              onUpdateControlMode(
                profile.settings.controlMode === 'touch' ? 'laptop' : 'touch'
              )
            }
            className="px-2.5 py-2 rounded-lg text-xs font-semibold bg-white/10 hover:bg-[#ff2a85] text-white flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
            title="Switch between Laptop Mode (V, B, N) and Touchscreen Tile Mode"
          >
            {profile.settings.controlMode === 'touch' ? (
              <>
                <Smartphone className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Touch Tiles</span>
              </>
            ) : (
              <>
                <Keyboard className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Keys ({laptopKeys.join(' ')})</span>
              </>
            )}
          </button>
          <button
            onClick={handleScreenshot}
            className="h-9 w-9 rounded-lg bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors cursor-pointer"
            title="Save Screenshot"
          >
            <Camera className="w-4 h-4" />
          </button>
          <button
            onClick={handleToggleMute}
            className="h-9 w-9 rounded-lg bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors cursor-pointer"
            title="Mute or Unmute Audio"
          >
            {muted ? <VolumeX className="w-4 h-4 text-rose-400" /> : <Volume2 className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* 10-Second Full-Song Loading & Audio-Clock Sync Overlay */}
      {loadingAudio && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#06020e]/92 backdrop-blur-md p-4">
          <div className="max-w-sm w-full rounded-2xl bg-[#120624] border border-[#00f5d4]/45 p-6 text-center space-y-3.5 shadow-2xl">
            <Loader2 className="w-10 h-10 text-[#00f5d4] animate-spin mx-auto" />
            <div className="text-[11px] font-mono-num uppercase tracking-[0.2em] text-[#00f5d4]">
              SuperBricks
            </div>
            <h2 className="font-display text-xl font-bold text-white">{song.title}</h2>
            <p className="text-xs text-slate-300">{song.artist}</p>
            <div className="w-full h-2.5 rounded-full bg-white/10 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-[#ff2a85] via-[#a855f7] to-[#00f5d4] transition-[width] duration-100"
                style={{ width: `${Math.min(100, Math.round(((10 - loadCountdownSec) / 10) * 100))}%` }}
              />
            </div>
            <div className="flex items-center justify-between text-xs font-mono-num text-slate-300">
              <span className="truncate">{audioStatusLabel}</span>
              <span className="text-[#00f5d4] font-bold ml-2 shrink-0">
                {Math.ceil(loadCountdownSec)}s
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Boss HP / Survival Shield / Ghost Race Strip */}
      {!loadingAudio &&
        (isBoss || mode === 'survival' || mode === 'hardcore' || mode === 'multiplayer_race' || hudState.ghostScore > 0) && (
          <div className="pointer-events-none fixed top-20 left-1/2 -translate-x-1/2 z-20 w-[min(420px,90vw)] space-y-1.5">
            {isBoss && (
              <div className="rounded-lg bg-[#16051c]/90 border border-rose-500/45 px-3 py-1.5">
                <div className="flex items-center justify-between text-[11px] font-semibold text-rose-200 mb-1">
                  <span className="flex items-center gap-1.5">
                    <Swords className="w-3.5 h-3.5 text-rose-400" />
                    {song.bossName || 'Neon Boss'} · Phase {hudState.bossPhase}
                  </span>
                  <span className="font-mono-num">{hudState.bossHp}% HP</span>
                </div>
                <div className="h-2 rounded-full bg-black/60 overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-rose-600 via-pink-500 to-amber-400 transition-[width] duration-150"
                    style={{ width: `${hudState.bossHp}%` }}
                  />
                </div>
              </div>
            )}

            {(mode === 'survival' || mode === 'hardcore' || isBoss) && (
              <div className="rounded-lg bg-[#0d071c]/85 border border-cyan-400/35 px-3 py-1 flex items-center gap-2.5">
                <Shield className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
                <div className="flex-1 h-1.5 rounded-full bg-black/50 overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-cyan-400 to-emerald-400 transition-[width] duration-150"
                    style={{ width: `${hudState.shield}%` }}
                  />
                </div>
                <span className="font-mono-num text-[11px] text-cyan-200">{hudState.shield}%</span>
              </div>
            )}

            {mode === 'multiplayer_race' && (
              <div className="rounded-lg bg-[#0d071c]/85 border border-purple-400/35 px-3 py-1 flex items-center justify-between text-[11px] font-mono-num text-purple-200">
                <span className="flex items-center gap-1">
                  <Trophy className="w-3.5 h-3.5 text-amber-300" />
                  Live Rival Race
                </span>
                <span>
                  You {hudState.score.toLocaleString()} vs Rival {hudState.rivalScore.toLocaleString()}
                </span>
              </div>
            )}

            {mode !== 'multiplayer_race' && hudState.ghostScore > 0 && (
              <div className="text-center text-[11px] font-mono-num text-slate-300">
                Personal Best Ghost: {hudState.ghostScore.toLocaleString()} (
                {hudState.score >= hudState.ghostScore ? '+' : ''}
                {(hudState.score - hudState.ghostScore).toLocaleString()})
              </div>
            )}
          </div>
        )}

      {/* Compact Start Prompt (fades cleanly after 2.3s) */}
      {startBannerVisible && !paused && !loadingAudio && (
        <div className="pointer-events-none fixed inset-x-0 top-28 z-30 flex justify-center px-4">
          <div className="max-w-md w-full rounded-2xl bg-[#090517]/92 border border-[#00f5d4]/45 px-5 py-4 text-center shadow-[0_12px_40px_rgba(0,0,0,0.65)] backdrop-blur-md">
            <div className="text-[11px] font-mono-num font-semibold text-[#00f5d4] tracking-wider mb-1">
              {isTutorial
                ? 'TUTORIAL · SUPERBRICKS'
                : realAudioSynced
                  ? `100% AUDIO CLOCK SYNC · ${detectedBpm} BPM`
                  : `100% HARDWARE SYNTH SYNC · ${detectedBpm} BPM`}
            </div>
            <div className="font-display text-base font-bold text-white truncate">
              {song.title} — {song.artist}
            </div>
            <div className="flex items-center justify-center gap-2.5 my-2.5">
              {laptopKeys.map((k) => (
                <div
                  key={k}
                  className="flex items-center justify-center w-11 h-11 rounded-lg bg-white/10 border border-[#00f5d4]/60 text-white font-display text-xl font-bold"
                >
                  {k}
                </div>
              ))}
            </div>
            <div className="text-xs text-slate-300">
              Hit notes directly on the glowing receptor bar · Keys{' '}
              <span className="text-white font-semibold">{laptopKeys.join(' ')}</span> or tap lanes
            </div>
          </div>
        </div>
      )}

      {/* Sleek Bottom Track Progress Footer */}
      <div className="fixed bottom-0 inset-x-0 z-20 bg-[#080414]/92 border-t border-white/12 backdrop-blur-md px-4 sm:px-6 py-2.5">
        <div className="mx-auto max-w-4xl flex items-center justify-between gap-4">
          <div className="flex items-center gap-2 shrink-0">
            <span className="px-2 py-0.5 rounded-md bg-white/8 border border-white/15 font-mono-num text-[11px] font-semibold text-white">
              {laptopKeys.join(' · ')}
            </span>
            <span className="hidden sm:inline font-mono-num text-[11px] font-semibold text-[#00f5d4]">
              SuperBricks
            </span>
          </div>

          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between text-[11px] font-mono-num text-slate-300 mb-1">
              <span className="truncate font-semibold text-white">{song.title}</span>
              <span className="shrink-0 ml-2 text-[#00f5d4] font-bold">
                {hudState.progressPct}% ·{' '}
                {hudState.accuracy >= 85 ? '★★★' : hudState.accuracy >= 60 ? '★★' : '★'}
              </span>
            </div>
            <div className="h-2 rounded-full bg-white/10 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-[#ff2a85] via-[#a855f7] to-[#00f5d4] transition-[width] duration-150"
                style={{ width: `${hudState.progressPct}%` }}
              />
            </div>
          </div>

          <div className="hidden md:flex items-center gap-2 shrink-0 text-[11px] font-mono-num text-slate-200 font-semibold">
            <span>{beatPace.toUpperCase()}</span>
            <span className="text-white/30">·</span>
            <span className="text-[#00f5d4]">{hudState.accuracy}%</span>
          </div>
        </div>
      </div>

      {screenshotToast && (
        <div className="fixed bottom-20 left-1/2 -translate-x-1/2 z-40 rounded-lg bg-[#0d071c]/95 border border-[#00f5d4]/50 px-4 py-2 text-xs font-semibold text-[#00f5d4]">
          {screenshotToast}
        </div>
      )}

      {/* Pause Overlay with Beat Pace Switcher (Slow / Medium / Fast) & Live Background Picker */}
      {paused && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/80 backdrop-blur-md p-4">
          <div className="w-full max-w-md rounded-2xl bg-[#110722] border border-white/15 p-6 text-center shadow-2xl space-y-4">
            <div>
              <div className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-[#ff2a85]/20 border border-[#ff2a85]/50 mb-2">
                <Sparkles className="w-5 h-5 text-[#ff4da6]" />
              </div>
              <h2 className="font-display text-2xl font-bold text-white">Game Paused</h2>
              <p className="text-xs text-slate-300 mt-0.5">
                {song.title} — {song.artist} · Keys: {laptopKeys.join(', ')}
              </p>
            </div>

            {/* Instant Beat Pace Switcher: Slow (Less Beats) / Medium (Med Beats) / Fast (More Beats) */}
            <div className="rounded-xl bg-white/[0.04] border border-white/10 p-3 text-left space-y-2">
              <div className="text-xs font-semibold text-slate-200">
                Real-Song Beat Pace (Re-Syncs Beats Instantly)
              </div>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: 'slow', label: 'Slow', sub: 'Less Beats' },
                    { id: 'medium', label: 'Medium', sub: 'Med Beats' },
                    { id: 'fast', label: 'Fast', sub: 'More Beats' },
                  ] as const
                ).map((p) => (
                  <button
                    key={p.id}
                    onClick={() => handleSwitchPaceInGame(p.id)}
                    className={`py-2 px-2 rounded-lg border text-center transition cursor-pointer ${
                      beatPace === p.id
                        ? 'bg-[#ff2a85] border-white text-white'
                        : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    <div className="text-xs font-bold">{p.label}</div>
                    <div className="text-[10px] opacity-85">{p.sub}</div>
                  </button>
                ))}
              </div>
            </div>

            {/* Instant Song Background Switcher */}
            <div className="rounded-xl bg-white/[0.04] border border-white/10 p-3 text-left space-y-2">
              <div className="text-xs font-semibold text-slate-200">Song Background Theme</div>
              <div className="flex flex-wrap gap-1.5">
                {STAGE_THEMES_CYCLE.map((t) => (
                  <button
                    key={t.id}
                    onClick={() => {
                      setActiveThemeOverride(t.id);
                      onUpdateTheme(t.id, false);
                    }}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer ${
                      resolvedStageTheme === t.id
                        ? 'bg-[#00e5ff] text-slate-950'
                        : 'bg-white/8 text-slate-300 hover:bg-white/15'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2 pt-1">
              <button
                onClick={handleTogglePause}
                className="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-[#ff2a85] to-[#a855f7] hover:brightness-110 text-white font-bold text-sm flex items-center justify-center gap-2 transition cursor-pointer"
              >
                <Play className="w-4 h-4" />
                Resume Song
              </button>
              <button
                onClick={() => void initSession()}
                className="w-full py-2.5 px-4 rounded-xl bg-white/10 hover:bg-white/15 text-white font-semibold text-sm flex items-center justify-center gap-2 transition cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                Restart Song
              </button>
              <button
                onClick={() => {
                  superBricksAudio.stopRealSongPlayback();
                  superBricksAudio.stopSynthClock();
                  onExit();
                }}
                className="w-full py-2.5 px-4 rounded-xl bg-white/5 hover:bg-rose-500/20 text-slate-200 font-semibold text-sm flex items-center justify-center gap-2 transition cursor-pointer"
              >
                <X className="w-4 h-4" />
                Exit to Song Library
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
