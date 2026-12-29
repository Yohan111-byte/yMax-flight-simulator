import {
  BeatPace,
  ChallengeModifier,
  ChartNote,
  CustomBackgroundDesign,
  CustomTileDesign,
  HitEffectId,
  JudgmentType,
  StageThemeId,
  SuperBricksGameMode,
  SuperBricksSong,
  TileShapeId,
  TileSkinId,
  TrailStyleId,
} from '../types/superbricks';

const SCALE_NOTES: Record<SuperBricksSong['scale'], number[]> = {
  minor: [0, 2, 3, 5, 7, 8, 10, 12, 14, 15],
  major: [0, 2, 4, 5, 7, 9, 11, 12, 14, 16],
  phrygian: [0, 1, 3, 5, 7, 8, 10, 12, 13, 15],
  dorian: [0, 2, 3, 5, 7, 9, 10, 12, 14, 15],
  pentatonic: [0, 2, 4, 7, 9, 12, 14, 16, 19, 21],
  harmonic_minor: [0, 2, 3, 5, 7, 8, 11, 12, 14, 15],
};

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Laptop Mode primary key bindings — V, B, N are always at the heart of Laptop Mode! */
export function getLaptopLaneKeys(lanes: number): string[] {
  if (lanes === 3) return ['V', 'B', 'N'];
  if (lanes === 4) return ['V', 'B', 'N', 'M'];
  if (lanes === 5) return ['C', 'V', 'B', 'N', 'M'];
  return ['X', 'C', 'V', 'B', 'N', 'M'];
}

/** Alternate desktop keys (D F J K etc.) that also work seamlessly alongside Laptop Mode V, B, N! */
export function getAlternateLaneKeys(lanes: number): string[] {
  if (lanes === 3) return ['A', 'S', 'D'];
  if (lanes === 4) return ['D', 'F', 'J', 'K'];
  if (lanes === 5) return ['D', 'F', 'G', 'J', 'K'];
  return ['S', 'D', 'F', 'J', 'K', 'L'];
}

export function mapKeyToLane(keyUpper: string, lanes: number, isTwoPlayer = false): { player: 1 | 2; lane: number } | null {
  if (isTwoPlayer) {
    const p1 = ['A', 'S', 'D'];
    const p2 = ['V', 'B', 'N'];
    const p2Alt = ['J', 'K', 'L'];
    const i1 = p1.indexOf(keyUpper);
    if (i1 >= 0 && i1 < lanes) return { player: 1, lane: i1 };
    const i2 = p2.indexOf(keyUpper);
    if (i2 >= 0 && i2 < lanes) return { player: 2, lane: i2 };
    const i2Alt = p2Alt.indexOf(keyUpper);
    if (i2Alt >= 0 && i2Alt < lanes) return { player: 2, lane: i2Alt };
    return null;
  }

  const primary = getLaptopLaneKeys(lanes);
  const pIdx = primary.indexOf(keyUpper);
  if (pIdx >= 0) return { player: 1, lane: pIdx };

  const alt = getAlternateLaneKeys(lanes);
  const aIdx = alt.indexOf(keyUpper);
  if (aIdx >= 0) return { player: 1, lane: aIdx };

  if (lanes === 3) {
    if (keyUpper === 'ARROWLEFT') return { player: 1, lane: 0 };
    if (keyUpper === 'ARROWDOWN' || keyUpper === 'SPACE') return { player: 1, lane: 1 };
    if (keyUpper === 'ARROWRIGHT') return { player: 1, lane: 2 };
  }
  return null;
}

/** Compute effective BPM matching the synth beat clock so chart & audio share the exact same tempo */
export function getEffectiveChartBpm(
  song: SuperBricksSong,
  mode: SuperBricksGameMode,
  modifier: ChallengeModifier
): number {
  if (mode === 'speed_challenge') return Math.min(200, song.bpm * 1.15);
  if (modifier === 'slow_motion' || mode === 'practice') return song.bpm * 0.8;
  if (modifier === 'bpm_surge') return song.bpm * 1.12;
  return song.bpm;
}

/** Generate a 100% beat-grid-locked fallback chart using integer eighth-note steps (ZERO drift!) */
export function generateSongChart(
  song: SuperBricksSong,
  lanes: number,
  mode: SuperBricksGameMode,
  modifier: ChallengeModifier,
  beatPace: BeatPace = 'medium'
): ChartNote[] {
  if (song.customNotes && song.customNotes.length > 0) {
    return song.customNotes.map((n, i) => ({
      ...n,
      id: i + 1,
      lane: Math.max(0, Math.min(lanes - 1, n.lane)),
      endLane: n.endLane !== undefined ? Math.max(0, Math.min(lanes - 1, n.endLane)) : undefined,
    }));
  }

  const rng = mulberry32(song.seed + lanes * 131 + (mode === 'rhythm_puzzle' ? 999 : 0));
  const scale = SCALE_NOTES[song.scale] || SCALE_NOTES.minor;
  const effectiveBpm = getEffectiveChartBpm(song, mode, modifier);

  const beatSec = 60 / effectiveBpm;
  const eighthSec = beatSec * 0.5; // Fundamental 1/8th-note grid unit (matches synth beatStep!)
  const duration =
    mode === 'time_attack'
      ? 45
      : mode === 'endless'
        ? 180
        : song.durationSec;

  // Integer eighth-note stride per pace:
  // Slow = 4 eighths (half-note / every 2 beats, strictly on downbeats/backbeats!)
  // Medium = 2 eighths (every exact quarter-note beat!)
  // Fast = 1 eighth (quarter-notes + musical eighth-note syncopations!)
  const stepEighths = beatPace === 'slow' ? 4 : beatPace === 'medium' ? 2 : 1;

  const motif: number[] = [];
  for (let m = 0; m < 8; m++) {
    motif.push(Math.floor(rng() * scale.length));
  }

  const notes: ChartNote[] = [];
  let noteId = 1;
  let lastLane = Math.floor(lanes / 2);

  // Start on an exact measure downbeat (multiple of 8 eighths, or first quarter-note beat >= 1.4s)
  const firstQuarterBeat = Math.ceil(1.4 / beatSec);
  let gridEighth = firstQuarterBeat * 2;
  const maxGridEighth = Math.floor((duration - 1.2) / eighthSec);

  while (gridEighth < maxGridEighth) {
    const t = gridEighth * eighthSec;
    const beatInBar = gridEighth % 8; // 0 = Beat 1 (downbeat), 2 = Beat 2, 4 = Beat 3, 6 = Beat 4
    const isDownbeat = beatInBar === 0;
    const isQuarterBeat = gridEighth % 2 === 0;
    const musicalIdx = Math.floor(gridEighth / 2);

    const densityChance =
      beatPace === 'slow'
        ? isDownbeat
          ? 0.94
          : 0.72
        : beatPace === 'medium'
          ? isDownbeat
            ? 0.98
            : 0.84
          : isQuarterBeat
            ? 0.96
            : 0.58;

    if (rng() < densityChance) {
      let lane: number;
      if (modifier === 'one_hand') {
        lane = Math.min(lanes - 1, Math.floor(rng() * Math.min(3, lanes)));
      } else if (mode === 'rhythm_puzzle') {
        const span = Math.max(1, lanes * 2 - 2);
        lane = musicalIdx % span;
        if (lane >= lanes) lane = span - lane;
      } else {
        const motifDeg = motif[musicalIdx % motif.length];
        lane = motifDeg % lanes;
        if (lane === lastLane && rng() < 0.74) {
          const delta = lane === 0 ? 1 : lane === lanes - 1 ? -1 : rng() < 0.5 ? -1 : 1;
          lane = Math.max(0, Math.min(lanes - 1, lane + delta));
        }
      }

      const roll = rng();
      let kind: ChartNote['kind'] = 'tap';
      let durationEighths = 0;
      let endLane: number | undefined;

      if (roll < 0.15 && isQuarterBeat && gridEighth + 4 < maxGridEighth) {
        kind = 'hold';
        // Hold duration is an EXACT integer number of eighth-notes (2 = 1 beat, 3 = 1.5 beats)
        durationEighths = beatPace === 'slow' ? 2 : 2;
      } else if (
        beatPace === 'fast' &&
        roll >= 0.15 &&
        roll < 0.22 &&
        lanes >= 3 &&
        isQuarterBeat &&
        gridEighth + 3 < maxGridEighth
      ) {
        kind = 'slide';
        durationEighths = 2;
        const shift = lane === 0 ? 1 : lane === lanes - 1 ? -1 : rng() < 0.5 ? -1 : 1;
        endLane = Math.max(0, Math.min(lanes - 1, lane + shift));
      }

      const durationSec = durationEighths > 0 ? Number((durationEighths * eighthSec).toFixed(4)) : 0;
      const midiOffset = scale[(motif[musicalIdx % motif.length] + lane) % scale.length];
      const midiNote = song.rootMidi + midiOffset;

      notes.push({
        id: noteId++,
        timeSec: Number(t.toFixed(4)),
        durationSec,
        lane,
        endLane,
        kind,
        midiNote,
        accent: isDownbeat,
        bossAttack: mode === 'boss_battle' && isDownbeat && Math.floor(gridEighth / 8) % 2 === 0,
      });

      if (
        beatPace === 'fast' &&
        kind === 'tap' &&
        isDownbeat &&
        modifier !== 'one_hand' &&
        rng() < 0.18
      ) {
        const chordLane = (lane + Math.max(1, Math.floor(lanes / 2))) % lanes;
        notes.push({
          id: noteId++,
          timeSec: Number(t.toFixed(4)),
          durationSec: 0,
          lane: chordLane,
          kind: 'tap',
          midiNote: midiNote + 4,
          accent: true,
        });
      }

      lastLane = endLane !== undefined ? endLane : lane;
      if (durationEighths > 0) {
        // Advance strictly by an exact integer grid step so subsequent notes NEVER leave the beat!
        const advanceEighths = Math.max(stepEighths, durationEighths + stepEighths);
        gridEighth += advanceEighths;
        continue;
      }
    }

    gridEighth += stepEighths;
  }

  return notes;
}

export interface ActiveParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  alpha: number;
  life: number;
  maxLife: number;
  shape: 'circle' | 'spark' | 'ring';
}

export interface JudgmentPopup {
  text: JudgmentType;
  subtext: string;
  x: number;
  y: number;
  color: string;
  age: number;
  maxAge: number;
}

export interface SkinColors {
  fillStart: string;
  fillEnd: string;
  border: string;
  glow: string;
  opacity: number;
}

export function resolveSkinColors(
  skin: TileSkinId,
  lane: number,
  timeSec: number,
  custom: CustomTileDesign,
  colorblindMode: 'none' | 'deuteranopia' | 'protanopia' | 'tritanopia',
  highContrast: boolean
): SkinColors {
  if (highContrast) {
    const palette = ['#ffffff', '#ffeb3b', '#00e5ff', '#ff4081', '#76ff03', '#ff9100'];
    const c = palette[lane % palette.length];
    return { fillStart: c, fillEnd: c, border: '#000000', glow: c, opacity: 1 };
  }

  if (colorblindMode !== 'none') {
    const cb =
      colorblindMode === 'tritanopia'
        ? ['#ff4d6d', '#00b4d8', '#ffd166', '#ef476f', '#118ab2', '#f78c6b']
        : ['#0072b2', '#e69f00', '#56b4e9', '#f0e442', '#cc79a7', '#009e73'];
    const c = cb[lane % cb.length];
    return { fillStart: c, fillEnd: '#111827', border: '#ffffff', glow: c, opacity: 0.96 };
  }

  if (skin === 'custom_editor') {
    return {
      fillStart: custom.primaryColor,
      fillEnd: custom.secondaryColor,
      border: custom.borderColor,
      glow: custom.primaryColor,
      opacity: custom.opacity,
    };
  }

  if (skin === 'rainbow_prism') {
    const hue = Math.round((timeSec * 120 + lane * 65) % 360);
    return {
      fillStart: `hsl(${hue}, 95%, 62%)`,
      fillEnd: `hsl(${(hue + 55) % 360}, 90%, 42%)`,
      border: '#ffffff',
      glow: `hsl(${hue}, 100%, 65%)`,
      opacity: 0.96,
    };
  }

  if (skin === 'holographic') {
    const hue = Math.round((280 + Math.sin(timeSec * 3 + lane) * 75) % 360);
    return {
      fillStart: `hsla(${hue}, 95%, 72%, 0.85)`,
      fillEnd: `hsla(${(hue + 80) % 360}, 92%, 52%, 0.72)`,
      border: '#f0abfc',
      glow: '#38bdf8',
      opacity: 0.9,
    };
  }

  if (skin === 'transparent_glass') {
    const accents = ['#ff2e97', '#38bdf8', '#a855f7', '#00f5d4', '#f472b6', '#60a5fa'];
    const a = accents[lane % accents.length];
    return {
      fillStart: 'rgba(255,255,255,0.22)',
      fillEnd: 'rgba(15,23,42,0.35)',
      border: a,
      glow: a,
      opacity: 0.72,
    };
  }

  if (skin === 'golden_crown') {
    return {
      fillStart: '#fef08a',
      fillEnd: '#d97706',
      border: '#fffbeb',
      glow: '#fbbf24',
      opacity: 0.98,
    };
  }

  if (skin === 'animated_gradient') {
    const shift = Math.sin(timeSec * 4 + lane * 0.9) * 0.5 + 0.5;
    return {
      fillStart: shift > 0.5 ? '#ff2a85' : '#00e5ff',
      fillEnd: shift > 0.5 ? '#7c3aed' : '#ec4899',
      border: '#ffffff',
      glow: '#f472b6',
      opacity: 0.95,
    };
  }

  if (skin === 'cyber_cyan') {
    return {
      fillStart: '#22d3ee',
      fillEnd: '#1d4ed8',
      border: '#cffafe',
      glow: '#06b6d4',
      opacity: 0.95,
    };
  }

  if (skin === 'void_amethyst') {
    return {
      fillStart: '#c084fc',
      fillEnd: '#3b0764',
      border: '#f3e8ff',
      glow: '#a855f7',
      opacity: 0.96,
    };
  }

  if (skin === 'solar_flare') {
    return {
      fillStart: '#fb923c',
      fillEnd: '#be123c',
      border: '#ffedd5',
      glow: '#f97316',
      opacity: 0.96,
    };
  }

  if (skin === 'frost_crystal') {
    return {
      fillStart: '#bae6fd',
      fillEnd: '#0284c7',
      border: '#f0f9ff',
      glow: '#38bdf8',
      opacity: 0.92,
    };
  }

  // Default: Signature SuperBricks Neon Pink + Electric Cyan + Violet rhythm lanes!
  const laneStarts = ['#ff2a85', '#a855f7', '#00e5ff', '#3b82f6', '#f43f5e', '#00f5d4'];
  const laneEnds = ['#9d174d', '#4c1d95', '#0369a1', '#1e3a8a', '#881337', '#0f766e'];
  return {
    fillStart: laneStarts[lane % laneStarts.length],
    fillEnd: laneEnds[lane % laneEnds.length],
    border: '#fdf2f8',
    glow: laneStarts[lane % laneStarts.length],
    opacity: 0.96,
  };
}

export function spawnHitParticles(
  list: ActiveParticle[],
  x: number,
  y: number,
  color: string,
  effect: HitEffectId,
  combo: number,
  reducedMotion: boolean
): void {
  if (reducedMotion) return;
  const isFirework = effect === 'fireworks' || (combo > 0 && combo % 25 === 0);
  const count = isFirework ? 24 : 12;

  if (effect === 'shockwave' || isFirework) {
    list.push({
      x,
      y,
      vx: 0,
      vy: 0,
      size: 14,
      color,
      alpha: 0.95,
      life: 0,
      maxLife: 0.36,
      shape: 'ring',
    });
  }

  for (let i = 0; i < count; i++) {
    const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
    const speed = (isFirework ? 180 : 120) + Math.random() * 190;
    list.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - (isFirework ? 70 : 40),
      size: 2.5 + Math.random() * 4.5,
      color: isFirework && i % 2 === 0 ? '#00e5ff' : color,
      alpha: 1,
      life: 0,
      maxLife: 0.34 + Math.random() * 0.28,
      shape: effect === 'starlight' || effect === 'plasma_arc' ? 'spark' : 'circle',
    });
  }
}

export function drawStageBackground(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  theme: StageThemeId,
  timeSec: number,
  beatPulse: number,
  customBg: CustomBackgroundDesign,
  reducedMotion: boolean
): void {
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  if (theme === 'custom_bg') {
    grad.addColorStop(0, customBg.topColor);
    grad.addColorStop(0.55, customBg.midColor);
    grad.addColorStop(1, customBg.bottomColor);
  } else if (theme === 'galaxy') {
    grad.addColorStop(0, '#040111');
    grad.addColorStop(0.5, '#19083a');
    grad.addColorStop(1, '#090218');
  } else if (theme === 'underwater') {
    grad.addColorStop(0, '#021526');
    grad.addColorStop(0.55, '#063954');
    grad.addColorStop(1, '#02101d');
  } else if (theme === 'fire') {
    grad.addColorStop(0, '#180406');
    grad.addColorStop(0.55, '#4c0d17');
    grad.addColorStop(1, '#120307');
  } else if (theme === 'ice') {
    grad.addColorStop(0, '#061526');
    grad.addColorStop(0.55, '#0f3654');
    grad.addColorStop(1, '#05101d');
  } else if (theme === 'holiday_festive') {
    grad.addColorStop(0, '#0b1029');
    grad.addColorStop(0.5, '#2b1038');
    grad.addColorStop(1, '#0a1628');
  } else if (theme === 'boss_arena') {
    grad.addColorStop(0, '#120217');
    grad.addColorStop(0.5, '#2c0735');
    grad.addColorStop(1, '#08010e');
  } else {
    grad.addColorStop(0, '#070312');
    grad.addColorStop(0.52, '#140624');
    grad.addColorStop(1, '#05020b');
  }

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Beat-reactive ambient radial glow
  const glowAlpha = reducedMotion ? 0.14 : 0.14 + beatPulse * 0.16;
  const rg = ctx.createRadialGradient(w * 0.5, h * 0.72, 10, w * 0.5, h * 0.72, Math.max(w, h) * 0.65);
  const glowTint =
    theme === 'underwater' || theme === 'ice'
      ? `rgba(0, 229, 255, ${glowAlpha})`
      : theme === 'fire'
        ? `rgba(255, 92, 51, ${glowAlpha})`
        : `rgba(255, 42, 133, ${glowAlpha})`;
  rg.addColorStop(0, glowTint);
  rg.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = rg;
  ctx.fillRect(0, 0, w, h);

  if (reducedMotion) return;

  // Dynamic theme atmosphere particles (stars, bubbles, embers, rain/snow, snowflakes)
  const count = 34;
  ctx.save();
  for (let i = 0; i < count; i++) {
    const seedX = ((i * 197.3) % 100) / 100;
    const speed = 18 + (i % 5) * 14;
    const yBase = ((i * 83.7 + timeSec * speed) % (h + 40)) - 20;
    const x = seedX * w + Math.sin(timeSec + i) * (theme === 'underwater' ? 14 : 5);

    if (theme === 'weather_storm') {
      ctx.strokeStyle = 'rgba(125, 211, 252, 0.28)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(x, yBase);
      ctx.lineTo(x - 6, yBase + 22);
      ctx.stroke();
    } else if (theme === 'weather_snow' || theme === 'ice' || theme === 'holiday_festive') {
      ctx.fillStyle = 'rgba(224, 242, 254, 0.45)';
      ctx.beginPath();
      ctx.arc(x, yBase, 1.5 + (i % 3), 0, Math.PI * 2);
      ctx.fill();
    } else if (theme === 'fire') {
      const emberY = h - yBase;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(251, 146, 60, 0.55)' : 'rgba(244, 63, 94, 0.45)';
      ctx.beginPath();
      ctx.arc(x, emberY, 1.8 + (i % 3), 0, Math.PI * 2);
      ctx.fill();
    } else if (theme === 'underwater') {
      const bubY = h - yBase;
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(x, bubY, 3 + (i % 5), 0, Math.PI * 2);
      ctx.stroke();
    } else {
      ctx.fillStyle =
        theme === 'custom_bg'
          ? customBg.particleColor
          : i % 3 === 0
            ? 'rgba(255, 42, 133, 0.4)'
            : i % 3 === 1
              ? 'rgba(0, 229, 255, 0.38)'
              : 'rgba(192, 132, 252, 0.42)';
      ctx.beginPath();
      ctx.arc(x, yBase, 1.2 + (i % 3) * 0.7, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

export function drawTileShape(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  shape: TileShapeId,
  colors: SkinColors,
  trailStyle: TrailStyleId,
  isHold: boolean,
  isAccent: boolean
): void {
  ctx.save();
  ctx.globalAlpha = colors.opacity;

  // Note trail glow behind tile
  if (trailStyle !== 'none') {
    const trailH = Math.min(72, Math.max(24, h * 0.45));
    const tg = ctx.createLinearGradient(x, y - trailH, x, y);
    tg.addColorStop(0, 'rgba(0,0,0,0)');
    tg.addColorStop(
      1,
      trailStyle === 'prism'
        ? 'rgba(0, 229, 255, 0.34)'
        : trailStyle === 'laser'
          ? 'rgba(255, 42, 133, 0.42)'
          : 'rgba(168, 85, 247, 0.3)'
    );
    ctx.fillStyle = tg;
    ctx.fillRect(x + 4, y - trailH, w - 8, trailH);
  }

  const grad = ctx.createLinearGradient(x, y, x, y + h);
  grad.addColorStop(0, colors.fillStart);
  grad.addColorStop(1, colors.fillEnd);

  ctx.shadowColor = colors.glow;
  ctx.shadowBlur = isAccent ? 20 : 12;
  ctx.fillStyle = grad;
  ctx.strokeStyle = colors.border;
  ctx.lineWidth = isAccent ? 2.4 : 1.6;

  ctx.beginPath();
  const r = shape === 'brick' ? 4 : shape === 'capsule_cut' ? 14 : 8;
  if (shape === 'diamond_cap' && h >= 28) {
    const cut = Math.min(12, w * 0.16);
    ctx.moveTo(x + cut, y);
    ctx.lineTo(x + w - cut, y);
    ctx.lineTo(x + w, y + cut);
    ctx.lineTo(x + w, y + h - cut);
    ctx.lineTo(x + w - cut, y + h);
    ctx.lineTo(x + cut, y + h);
    ctx.lineTo(x, y + h - cut);
    ctx.lineTo(x, y + cut);
    ctx.closePath();
  } else if (shape === 'crystal') {
    const cut = 10;
    ctx.moveTo(x + cut, y);
    ctx.lineTo(x + w - cut, y);
    ctx.lineTo(x + w, y + h * 0.5);
    ctx.lineTo(x + w - cut, y + h);
    ctx.lineTo(x + cut, y + h);
    ctx.lineTo(x, y + h * 0.5);
    ctx.closePath();
  } else {
    ctx.roundRect(x, y, w, h, r);
  }

  ctx.fill();
  ctx.stroke();

  // Glossy specular top bar so every brick looks crystalline & high-contrast
  ctx.shadowBlur = 0;
  ctx.fillStyle = 'rgba(255,255,255,0.28)';
  ctx.fillRect(x + 5, y + 4, Math.max(4, w - 10), Math.min(6, h * 0.16));

  if (isHold) {
    ctx.strokeStyle = 'rgba(255,255,255,0.78)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x + w * 0.5, y + 12);
    ctx.lineTo(x + w * 0.5, y + h - 12);
    ctx.stroke();
  } else {
    // Crisp glowing center-beat target stripe — aligns dead-on with the hit line on the exact beat!
    ctx.fillStyle = 'rgba(255,255,255,0.42)';
    ctx.fillRect(x + 8, y + h * 0.5 - 1.5, Math.max(6, w - 16), 3);
  }

  ctx.restore();
}
