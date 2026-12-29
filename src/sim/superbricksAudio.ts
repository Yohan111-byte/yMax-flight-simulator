import {
  BeatPace,
  ChartNote,
  HitSfxId,
  SuperBricksGenre,
  SuperBricksSong,
} from '../types/superbricks';

function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

const SCALE_INTERVALS: Record<SuperBricksSong['scale'], number[]> = {
  minor: [0, 2, 3, 5, 7, 8, 10],
  major: [0, 2, 4, 5, 7, 9, 11],
  phrygian: [0, 1, 3, 5, 7, 8, 10],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  pentatonic: [0, 2, 4, 7, 9, 12, 14],
  harmonic_minor: [0, 2, 3, 5, 7, 8, 11],
};

export interface LoadedRealAudio {
  buffer: AudioBuffer;
  trimStartSec: number;
  loopDurationSec: number;
  estimatedBpm: number;
  beatPeriodSec: number;
  beatPhaseSec: number;
  artworkUrl: string;
  matchedTitle: string;
  matchedArtist: string;
  source: 'itunes' | 'deezer' | 'local';
}

interface RealAudioAnalysis {
  trimStartSec: number;
  loopDurationSec: number;
  estimatedBpm: number;
  beatPeriodSec: number;
  beatPhaseSec: number;
  hopSec: number;
  flux: Float32Array;
  rms: Float32Array;
  brightness: Float32Array;
  peaks: Array<{
    timeSec: number;
    strength: number;
    brightness: number; // 0..1 (low bass vs bright vocal/snare)
    sustainSec: number;
  }>;
}

/** High-precision 5ms multi-band onset + exact BPM + downbeat phase-lock analyzer for REAL songs! */
export function analyzeRealAudioBuffer(buffer: AudioBuffer): RealAudioAnalysis {
  const sampleRate = buffer.sampleRate;
  const numChannels = buffer.numberOfChannels;
  const len = buffer.length;

  // Mix to mono Float32Array
  const mono = new Float32Array(len);
  for (let ch = 0; ch < numChannels; ch++) {
    const data = buffer.getChannelData(ch);
    const scale = 1 / numChannels;
    for (let i = 0; i < len; i++) mono[i] += data[i] * scale;
  }

  const hopSec = 0.005; // 5ms (200 Hz) for razor-sharp beat phase accuracy!
  const hopSamples = Math.max(64, Math.floor(sampleRate * hopSec));
  const numFrames = Math.floor(len / hopSamples);

  const fullRms = new Float32Array(numFrames);
  const lowRms = new Float32Array(numFrames);
  const midRms = new Float32Array(numFrames);
  const highRms = new Float32Array(numFrames);

  // Two cascaded 1-pole filters separating sub/kick (<170Hz), mid/snare (170..2200Hz), and crisp attack (>2200Hz)
  const dt = 1 / sampleRate;
  const alphaLow = dt / (1 / (2 * Math.PI * 170) + dt);
  const alphaMid = dt / (1 / (2 * Math.PI * 2200) + dt);
  let lpLow = 0;
  let lpMid = 0;

  for (let f = 0; f < numFrames; f++) {
    const start = f * hopSamples;
    const end = Math.min(len, start + hopSamples);
    let sumF = 0;
    let sumL = 0;
    let sumM = 0;
    let sumH = 0;
    for (let i = start; i < end; i++) {
      const s = mono[i];
      lpLow += alphaLow * (s - lpLow);
      lpMid += alphaMid * (s - lpMid);
      const mid = lpMid - lpLow;
      const hi = s - lpMid;
      sumF += s * s;
      sumL += lpLow * lpLow;
      sumM += mid * mid;
      sumH += hi * hi;
    }
    const cnt = Math.max(1, end - start);
    fullRms[f] = Math.sqrt(sumF / cnt);
    lowRms[f] = Math.sqrt(sumL / cnt);
    midRms[f] = Math.sqrt(sumM / cnt);
    highRms[f] = Math.sqrt(sumH / cnt);
  }

  // Locate active audio bounds (skip leading/trailing silence)
  let peakRms = 0.001;
  for (let f = 0; f < numFrames; f++) {
    if (fullRms[f] > peakRms) peakRms = fullRms[f];
  }
  const activeGate = peakRms * 0.06;
  let startFrame = 0;
  while (startFrame < numFrames - 200 && fullRms[startFrame] < activeGate) startFrame++;
  let endFrame = numFrames - 1;
  while (endFrame > startFrame + 200 && fullRms[endFrame] < activeGate) endFrame--;

  const trimStartSec = Math.max(0, startFrame * hopSec);
  const rawActiveDur = Math.max(5, (endFrame - startFrame) * hopSec);

  // Log-compressed multi-band onset strength (sensitive to quiet intros AND loud drops equally!)
  const logCompress = (v: number) => Math.log1p(24 * v);
  const flux = new Float32Array(numFrames);
  const brightness = new Float32Array(numFrames);

  for (let f = 2; f < numFrames; f++) {
    // Compare against 2-frame (10ms) pre-attack floor for crisp transient spike right on the beat!
    const dLow = Math.max(0, logCompress(lowRms[f]) - Math.min(logCompress(lowRms[f - 1]), logCompress(lowRms[f - 2])));
    const dMid = Math.max(0, logCompress(midRms[f]) - Math.min(logCompress(midRms[f - 1]), logCompress(midRms[f - 2])));
    const dHigh = Math.max(0, logCompress(highRms[f]) - Math.min(logCompress(highRms[f - 1]), logCompress(highRms[f - 2])));
    // Kick + Snare dominate beat groove; hi-hats add crisp accent
    flux[f] = dLow * 2.1 + dMid * 1.35 + dHigh * 0.65;
    brightness[f] = (midRms[f] + highRms[f]) / (lowRms[f] + midRms[f] + highRms[f] + 0.0001);
  }

  // 1. Exact Tempo (BPM) detection via onset-flux autocorrelation + sub-frame parabolic interpolation
  const minLag = Math.round(60 / 168 / hopSec); // ~71 frames
  const maxLag = Math.round(60 / 74 / hopSec); // ~162 frames
  const scores = new Float32Array(maxLag + 2);
  let bestLag = Math.round(60 / 120 / hopSec);
  let bestScore = -1;
  const analyzeEnd = Math.min(endFrame, startFrame + 5600); // up to 28s of song

  for (let lag = minLag; lag <= maxLag; lag++) {
    let corr1 = 0;
    let corr2 = 0;
    let count1 = 0;
    let count2 = 0;
    const lag2 = lag * 2;
    for (let f = startFrame; f < analyzeEnd - lag; f++) {
      corr1 += flux[f] * flux[f + lag];
      count1++;
      if (f + lag2 < analyzeEnd) {
        corr2 += flux[f] * flux[f + lag2];
        count2++;
      }
    }
    const norm1 = count1 > 0 ? corr1 / count1 : 0;
    const norm2 = count2 > 0 ? corr2 / count2 : 0;
    const candBpm = 60 / (lag * hopSec);
    // Gentle Gaussian musical prior centered at 118 BPM to avoid octave (half/double-time) errors
    const prior = 1 + 0.18 * Math.exp(-Math.pow((candBpm - 118) / 36, 2));
    const combined = (norm1 + 0.55 * norm2) * prior;
    scores[lag] = combined;
    if (combined > bestScore) {
      bestScore = combined;
      bestLag = lag;
    }
  }

  // Sub-frame parabolic refinement so tempo is accurate to ~0.05 BPM (zero drift!)
  let refinedLag = bestLag;
  if (bestLag > minLag && bestLag < maxLag) {
    const sL = scores[bestLag - 1];
    const sC = scores[bestLag];
    const sR = scores[bestLag + 1];
    const denom = sL - 2 * sC + sR;
    if (Math.abs(denom) > 1e-9) {
      const shift = Math.max(-0.5, Math.min(0.5, (0.5 * (sL - sR)) / denom));
      refinedLag = bestLag + shift;
    }
  }
  const beatPeriodSec = refinedLag * hopSec;
  const estimatedBpm = Math.max(70, Math.min(172, Math.round(60 / beatPeriodSec)));

  // 2. Exact Downbeat Phase Detection: sweep phase across [0, beatPeriodSec) to lock dead onto real kicks/snares!
  const phaseSteps = 48;
  let bestPhase = 0;
  let bestPhaseScore = -1;

  for (let pIdx = 0; pIdx < phaseSteps; pIdx++) {
    const candPhase = (pIdx / phaseSteps) * beatPeriodSec;
    let total = 0;
    let hits = 0;
    for (let t = candPhase; t < rawActiveDur - 0.1; t += beatPeriodSec) {
      const fCenter = Math.round((trimStartSec + t) / hopSec);
      if (fCenter < startFrame + 2 || fCenter >= endFrame - 2) continue;
      // Weighted peak in ±10ms around grid pulse
      const localMax = Math.max(
        flux[fCenter - 2] * 0.7,
        flux[fCenter - 1] * 0.9,
        flux[fCenter],
        flux[fCenter + 1] * 0.9,
        flux[fCenter + 2] * 0.7
      );
      total += localMax;
      hits++;
    }
    const avg = hits > 0 ? total / hits : 0;
    if (avg > bestPhaseScore) {
      bestPhaseScore = avg;
      bestPhase = candPhase;
    }
  }

  // Fine-tune phase in ±25ms at 1-frame (5ms) precision!
  let refinedPhase = bestPhase;
  let bestFineScore = -1;
  for (let df = -5; df <= 5; df++) {
    const candPhase = (bestPhase + df * hopSec + beatPeriodSec) % beatPeriodSec;
    let total = 0;
    for (let t = candPhase; t < rawActiveDur - 0.1; t += beatPeriodSec) {
      const fCenter = Math.round((trimStartSec + t) / hopSec);
      if (fCenter < startFrame || fCenter >= endFrame) continue;
      total += flux[fCenter] + 0.45 * flux[Math.max(startFrame, fCenter - 1)];
    }
    if (total > bestFineScore) {
      bestFineScore = total;
      refinedPhase = candPhase;
    }
  }

  // 3. Snap loopDurationSec to an exact integer number of 4-beat bars (or 2-beat half-bars)
  // so looping NEVER shifts off-beat on loop #2, #3, etc.!
  const barSec = beatPeriodSec * 4;
  let loopDurationSec = rawActiveDur;
  const fullBars = Math.floor(rawActiveDur / barSec);
  if (fullBars >= 4) {
    loopDurationSec = fullBars * barSec;
  } else {
    const fullBeats = Math.floor(rawActiveDur / beatPeriodSec);
    if (fullBeats >= 8) {
      loopDurationSec = fullBeats * beatPeriodSec;
    }
  }

  // 4. Extract local onset peaks (relative to trimStartSec) for transient snapping & Fast-mode offbeats
  const peaks: RealAudioAnalysis['peaks'] = [];
  const win = 60; // ±300ms local normalization window
  const loopEndFrame = Math.min(numFrames - 3, Math.floor((trimStartSec + loopDurationSec) / hopSec));

  for (let f = Math.max(3, startFrame); f < loopEndFrame; f++) {
    const cur = flux[f];
    if (cur <= 0.015) continue;
    if (cur < flux[f - 1] || cur < flux[f + 1] || cur < flux[f - 2] || cur < flux[f + 2]) continue;

    const wStart = Math.max(startFrame, f - win);
    const wEnd = Math.min(loopEndFrame, f + win);
    let sum = 0;
    let sumSq = 0;
    const count = Math.max(1, wEnd - wStart + 1);
    for (let k = wStart; k <= wEnd; k++) {
      const v = flux[k];
      sum += v;
      sumSq += v * v;
    }
    const mean = sum / count;
    const std = Math.sqrt(Math.max(0, sumSq / count - mean * mean));
    const zScore = (cur - mean) / (std + 0.002);

    if (zScore >= 0.25 && fullRms[f] > peakRms * 0.05) {
      let sustainFrames = 0;
      const sustainFloor = fullRms[f] * 0.6;
      for (let k = f + 1; k < Math.min(loopEndFrame, f + 160); k++) {
        if (fullRms[k] >= sustainFloor) sustainFrames++;
        else break;
      }
      // Subtract 5ms so the note triggers right at the leading edge of the drum impact!
      const onsetSec = Math.max(0, (f - startFrame) * hopSec - 0.005);
      peaks.push({
        timeSec: Number(onsetSec.toFixed(3)),
        strength: zScore,
        brightness: Math.max(0, Math.min(1, brightness[f])),
        sustainSec: sustainFrames * hopSec,
      });
    }
  }

  return {
    trimStartSec,
    loopDurationSec,
    estimatedBpm,
    beatPeriodSec,
    beatPhaseSec: refinedPhase,
    hopSec,
    flux,
    rms: fullRms,
    brightness,
    peaks,
  };
}

/** Build a razor-tight phase-locked beat chart from real song PCM according to Slow / Medium / Fast pace! */
export function buildChartFromRealAudioAnalysis(
  analysis: RealAudioAnalysis,
  pace: BeatPace,
  lanes: number,
  targetDurationSec: number,
  rootMidi: number,
  seed: number,
  isBoss = false,
  oneHand = false
): ChartNote[] {
  const beatSec = Math.max(0.32, Math.min(0.92, analysis.beatPeriodSec || 60 / Math.max(70, analysis.estimatedBpm)));
  const loopDur = Math.max(5, analysis.loopDurationSec);
  const startFrame = Math.round(analysis.trimStartSec / analysis.hopSec);

  // Determine exact 4/4 phase-locked grid step matched to the real song's BPM & chosen Beat Pace:
  // - SLOW: exact half-note (every 2 beats) on upbeat tracks or quarter-note on slow ballads <84 BPM (NEVER 1.5x which breaks 4/4!)
  // - MEDIUM: every true quarter-note beat locked dead-on to the song's pulse!
  // - FAST: every true quarter-note beat PLUS strong real 8th-note syncopations / hi-hat drops!
  const primaryStepSec =
    pace === 'slow'
      ? analysis.estimatedBpm >= 84
        ? beatSec * 2
        : beatSec
      : beatSec;

  // Build single loop cycle of phase-locked beats verified against the real song waveform
  const cycleBeats: Array<{
    timeSec: number;
    strength: number;
    brightness: number;
    sustainSec: number;
    isDownbeat: boolean;
  }> = [];

  // Helper: inspect real onset peak within ±34ms of a grid time and snap tightly (±20ms max) to the exact drum attack
  const sampleGridBeat = (gridSec: number) => {
    let bestPeak: RealAudioAnalysis['peaks'][number] | null = null;
    let bestDist = 0.036;
    for (const p of analysis.peaks) {
      const d = Math.abs(p.timeSec - gridSec);
      if (d < bestDist) {
        bestDist = d;
        bestPeak = p;
      }
    }
    const f = Math.min(
      analysis.rms.length - 1,
      Math.max(0, startFrame + Math.round(gridSec / analysis.hopSec))
    );
    const localRms = analysis.rms[f] || 0;
    const localBright = analysis.brightness[f] ?? 0.5;

    if (bestPeak) {
      // Micro-snap toward real drum hit (clamped to ±20ms so live songs feel human yet never drift!)
      const delta = Math.max(-0.02, Math.min(0.02, bestPeak.timeSec - gridSec));
      return {
        timeSec: Number(Math.max(0, gridSec + delta).toFixed(3)),
        strength: bestPeak.strength,
        brightness: bestPeak.brightness,
        sustainSec: bestPeak.sustainSec,
        rms: localRms,
        hasRealTransient: true,
      };
    }

    return {
      timeSec: Number(Math.max(0, gridSec).toFixed(3)),
      strength: 0.75,
      brightness: localBright,
      sustainSec: 0.22,
      rms: localRms,
      hasRealTransient: false,
    };
  };

  // Compute median active RMS so we skip pure silence but keep soft melodic verses on-beat
  let maxRms = 0.001;
  for (let i = 0; i < analysis.rms.length; i++) {
    if (analysis.rms[i] > maxRms) maxRms = analysis.rms[i];
  }
  const quietGate = maxRms * 0.05;

  let beatIdx = 0;
  for (let t = analysis.beatPhaseSec; t < loopDur - 0.08; t += primaryStepSec, beatIdx++) {
    const info = sampleGridBeat(t);
    if (info.rms < quietGate && !info.hasRealTransient) continue;

    cycleBeats.push({
      timeSec: info.timeSec,
      strength: info.strength,
      brightness: info.brightness,
      sustainSec: info.sustainSec,
      isDownbeat: beatIdx % 4 === 0,
    });

    // In FAST mode, add real half-beat (8th-note) hits wherever the real audio has a genuine onset!
    if (pace === 'fast') {
      const halfT = t + beatSec * 0.5;
      if (halfT < loopDur - 0.1) {
        const halfInfo = sampleGridBeat(halfT);
        if (halfInfo.hasRealTransient && halfInfo.strength >= 0.45 && beatSec * 0.5 >= 0.19) {
          cycleBeats.push({
            timeSec: halfInfo.timeSec,
            strength: halfInfo.strength,
            brightness: halfInfo.brightness,
            sustainSec: 0.12,
            isDownbeat: false,
          });
        }
      }
    }
  }

  // Sort & enforce clean minimum separation
  cycleBeats.sort((a, b) => a.timeSec - b.timeSec);
  const minSep = pace === 'slow' ? 0.5 : pace === 'medium' ? 0.26 : 0.17;
  const dedupedBeats: typeof cycleBeats = [];
  for (const b of cycleBeats) {
    const prev = dedupedBeats[dedupedBeats.length - 1];
    if (prev && b.timeSec - prev.timeSec < minSep) {
      if (b.strength > prev.strength) dedupedBeats[dedupedBeats.length - 1] = b;
      continue;
    }
    dedupedBeats.push(b);
  }

  // Tile cleanly across full targetDurationSec (100% locked to AudioBufferSourceNode bar loop!)
  const notes: ChartNote[] = [];
  let id = 1;
  let lastLane = Math.floor(lanes / 2);
  let hashState = (seed || 1337) >>> 0;
  const nextRand = () => {
    hashState = (Math.imul(hashState, 1664525) + 1013904223) >>> 0;
    return hashState / 4294967296;
  };

  // Lead-in: let first tile appear smoothly from the top and reach the hit line right on a real beat!
  const leadInSec = 1.25;
  const loopsNeeded = Math.ceil(targetDurationSec / loopDur) + 1;

  for (let loopIdx = 0; loopIdx < loopsNeeded; loopIdx++) {
    const loopBase = loopIdx * loopDur;
    for (let i = 0; i < dedupedBeats.length; i++) {
      const p = dedupedBeats[i];
      const absTime = Number((loopBase + p.timeSec).toFixed(3));
      if (absTime < leadInSec) continue;
      if (absTime > targetDurationSec - 0.9) break;

      const nextBeat = dedupedBeats[i + 1];
      const gapToNext = nextBeat ? nextBeat.timeSec - p.timeSec : loopDur - p.timeSec;

      const usableLanes = oneHand ? Math.min(3, lanes) : lanes;
      let lane = Math.min(usableLanes - 1, Math.floor(p.brightness * usableLanes));
      if (lane === lastLane && nextRand() < 0.78) {
        const dir = lane === 0 ? 1 : lane === usableLanes - 1 ? -1 : nextRand() < 0.5 ? -1 : 1;
        lane = Math.max(0, Math.min(usableLanes - 1, lane + dir));
      }

      let kind: ChartNote['kind'] = 'tap';
      let durationSec = 0;
      let endLane: number | undefined;

      if (
        p.sustainSec >= 0.42 &&
        gapToNext >= 0.78 &&
        nextRand() < (pace === 'slow' ? 0.28 : pace === 'medium' ? 0.16 : 0.1)
      ) {
        kind = 'hold';
        durationSec = Number(Math.min(1.0, Math.max(0.36, gapToNext * 0.52)).toFixed(3));
      } else if (
        pace === 'fast' &&
        usableLanes >= 3 &&
        gapToNext >= 0.62 &&
        p.strength > 1.5 &&
        nextRand() < 0.1
      ) {
        kind = 'slide';
        durationSec = Number(Math.min(0.6, gapToNext * 0.48)).toFixed(3) as unknown as number;
        durationSec = Number(durationSec);
        const shift = lane === 0 ? 1 : lane === usableLanes - 1 ? -1 : nextRand() < 0.5 ? -1 : 1;
        endLane = Math.max(0, Math.min(usableLanes - 1, lane + shift));
      }

      notes.push({
        id: id++,
        timeSec: absTime,
        durationSec,
        lane,
        endLane,
        kind,
        midiNote: rootMidi + lane * 2,
        accent: p.isDownbeat || p.strength > 1.55,
        bossAttack: isBoss && id % 8 === 0,
      });

      // Occasional 2-tile power chord ONLY in Fast mode on huge downbeat drops
      if (
        pace === 'fast' &&
        kind === 'tap' &&
        !oneHand &&
        p.isDownbeat &&
        p.strength > 2.0 &&
        usableLanes >= 3 &&
        nextRand() < 0.22
      ) {
        const secondLane = (lane + Math.max(1, Math.floor(usableLanes / 2))) % usableLanes;
        notes.push({
          id: id++,
          timeSec: absTime,
          durationSec: 0,
          lane: secondLane,
          kind: 'tap',
          midiNote: rootMidi + secondLane * 2,
          accent: true,
        });
      }

      lastLane = endLane !== undefined ? endLane : lane;
    }
  }

  return notes;
}

class SuperBricksAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private analyser: AnalyserNode | null = null;
  private freqData: Uint8Array<ArrayBuffer> = new Uint8Array(new ArrayBuffer(64));

  private menuTimer: number | null = null;
  private menuStep = 0;

  // Real audio buffer cache (LRU up to 14 songs for instant replay & pace switching!)
  private realAudioCache = new Map<string, { loaded: LoadedRealAudio; analysis: RealAudioAnalysis }>();
  private customBuffersById = new Map<string, AudioBuffer>();
  private lastImportedBuffer: AudioBuffer | null = null;

  // Active continuous real-song playback state (hardware-clock synced!)
  private activeSource: AudioBufferSourceNode | null = null;
  private activeLoaded: LoadedRealAudio | null = null;
  private playbackAnchorCtxTime = 0;
  private playbackRate = 1;
  private pausedAtSongSec = 0;
  private isRealPlaying = false;

  // Hardware-clock lookahead synth beat scheduler (100% zero-drift sync when offline / synth mode!)
  private synthActive = false;
  private synthSong: SuperBricksSong | null = null;
  private synthBpm = 120;
  private synthRate = 1;
  private synthAnchorCtxTime = 0;
  private synthPausedSec = 0;
  private synthNextStep = 0;
  private synthLookaheadTimer: number | null = null;
  private synthNoiseBuffer: AudioBuffer | null = null;

  public ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return null;
      this.ctx = new Ctx({ latencyHint: 'interactive' });
      this.masterGain = this.ctx.createGain();
      this.musicGain = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();
      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 128;
      this.analyser.smoothingTimeConstant = 0.78;
      this.freqData = new Uint8Array(new ArrayBuffer(this.analyser.frequencyBinCount));

      this.musicGain.connect(this.masterGain);
      this.sfxGain.connect(this.masterGain);
      this.masterGain.connect(this.analyser);
      this.analyser.connect(this.ctx.destination);

      this.masterGain.gain.value = 0.82;
      this.musicGain.gain.value = 0.88;
      this.sfxGain.gain.value = 0.75;
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  public setVolumes(master: number, music: number, sfx: number): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || !this.musicGain || !this.sfxGain) return;
    const now = ctx.currentTime;
    this.masterGain.gain.setTargetAtTime(Math.max(0, Math.min(1, master)), now, 0.02);
    this.musicGain.gain.setTargetAtTime(Math.max(0, Math.min(1, music)), now, 0.02);
    this.sfxGain.gain.setTargetAtTime(Math.max(0, Math.min(1, sfx)), now, 0.02);
  }

  public getCurrentTime(): number {
    return this.ctx ? this.ctx.currentTime : performance.now() / 1000;
  }

  public getVisualizerBars(barCount = 24): number[] {
    if (!this.analyser) {
      return new Array(barCount).fill(0.08);
    }
    this.analyser.getByteFrequencyData(this.freqData);
    const out: number[] = [];
    const step = Math.max(1, Math.floor(this.freqData.length / barCount));
    for (let i = 0; i < barCount; i++) {
      const v = this.freqData[Math.min(this.freqData.length - 1, i * step)] / 255;
      out.push(Math.max(0.06, v));
    }
    return out;
  }

  /** Fetch, decode, and beat-analyze the REAL song from Apple iTunes / Deezer or local MP3 import */
  public async loadAndAnalyzeRealSong(
    song: SuperBricksSong
  ): Promise<{ loaded: LoadedRealAudio; analysis: RealAudioAnalysis } | null> {
    const ctx = this.ensureContext();
    if (!ctx) return null;

    // 1. Check user-imported local MP3 buffer first
    const localBuf =
      this.customBuffersById.get(song.id) ||
      (song.customAudioUrl ? this.lastImportedBuffer : null);
    if (localBuf) {
      const analysis = analyzeRealAudioBuffer(localBuf);
      const loaded: LoadedRealAudio = {
        buffer: localBuf,
        trimStartSec: analysis.trimStartSec,
        loopDurationSec: analysis.loopDurationSec,
        estimatedBpm: analysis.estimatedBpm,
        beatPeriodSec: analysis.beatPeriodSec,
        beatPhaseSec: analysis.beatPhaseSec,
        artworkUrl: song.artworkUrl || '',
        matchedTitle: song.title,
        matchedArtist: song.artist,
        source: 'local',
      };
      return { loaded, analysis };
    }

    // 2. Check decoded in-memory cache
    const cacheKey = `${song.title.toLowerCase()}::${song.artist.toLowerCase()}`;
    const cached = this.realAudioCache.get(cacheKey);
    if (cached) return cached;

    // 3. Resolve & stream real audio preview from backend proxy (/api/music/resolve -> /api/music/stream)
    try {
      const resolveResp = await fetch(
        `/api/music/resolve?title=${encodeURIComponent(song.title)}&artist=${encodeURIComponent(song.artist)}`
      );
      if (!resolveResp.ok) return null;
      const meta = (await resolveResp.json()) as {
        found?: boolean;
        streamUrl?: string;
        artworkUrl?: string;
        matchedTitle?: string;
        matchedArtist?: string;
        source?: 'itunes' | 'deezer';
      };
      if (!meta.found || !meta.streamUrl) return null;

      const audioResp = await fetch(meta.streamUrl);
      if (!audioResp.ok) return null;
      const arrBuf = await audioResp.arrayBuffer();
      const decoded = await ctx.decodeAudioData(arrBuf.slice(0));
      const analysis = analyzeRealAudioBuffer(decoded);

      const loaded: LoadedRealAudio = {
        buffer: decoded,
        trimStartSec: analysis.trimStartSec,
        loopDurationSec: analysis.loopDurationSec,
        estimatedBpm: analysis.estimatedBpm,
        beatPeriodSec: analysis.beatPeriodSec,
        beatPhaseSec: analysis.beatPhaseSec,
        artworkUrl: meta.artworkUrl || '',
        matchedTitle: meta.matchedTitle || song.title,
        matchedArtist: meta.matchedArtist || song.artist,
        source: meta.source || 'itunes',
      };

      // Keep LRU cache bounded to 14 decoded songs (~40MB RAM max)
      if (this.realAudioCache.size >= 14) {
        const oldestKey = this.realAudioCache.keys().next().value;
        if (oldestKey) this.realAudioCache.delete(oldestKey);
      }
      const entry = { loaded, analysis };
      this.realAudioCache.set(cacheKey, entry);
      return entry;
    } catch {
      return null;
    }
  }

  /** Start playing the real song continuously (bar-aligned seamless loop locked to the hardware audio clock!) */
  public async startRealSongPlayback(
    loaded: LoadedRealAudio,
    startSongSec = 0,
    playbackRate = 1.0
  ): Promise<void> {
    this.stopRealSongPlayback();
    const ctx = this.ensureContext();
    if (!ctx || !this.musicGain) return;
    if (ctx.state === 'suspended') {
      try {
        await ctx.resume();
      } catch {
        // user gesture may still be pending
      }
    }

    const src = ctx.createBufferSource();
    src.buffer = loaded.buffer;
    src.playbackRate.value = playbackRate;
    src.loop = true;
    src.loopStart = loaded.trimStartSec;
    src.loopEnd = Math.min(
      loaded.buffer.duration,
      loaded.trimStartSec + loaded.loopDurationSec
    );
    src.connect(this.musicGain);

    const loopPos = startSongSec % Math.max(1, loaded.loopDurationSec);
    const bufferOffset = loaded.trimStartSec + loopPos;
    const when = ctx.currentTime + 0.03;

    src.start(when, bufferOffset);

    this.activeSource = src;
    this.activeLoaded = loaded;
    this.playbackRate = playbackRate;
    this.playbackAnchorCtxTime = when - startSongSec / playbackRate;
    this.pausedAtSongSec = startSongSec;
    this.isRealPlaying = true;
  }

  public pauseRealSongPlayback(): number {
    const currentSec = this.getRealSongElapsedSec();
    this.pausedAtSongSec = currentSec;
    if (this.activeSource) {
      try {
        this.activeSource.stop();
      } catch {
        // ignore
      }
      this.activeSource = null;
    }
    this.isRealPlaying = false;
    return currentSec;
  }

  public resumeRealSongPlayback(): void {
    if (!this.activeLoaded || this.isRealPlaying) return;
    void this.startRealSongPlayback(this.activeLoaded, this.pausedAtSongSec, this.playbackRate);
  }

  public stopRealSongPlayback(): void {
    if (this.activeSource) {
      try {
        this.activeSource.stop();
      } catch {
        // already stopped
      }
      this.activeSource = null;
    }
    this.isRealPlaying = false;
  }

  public isRealAudioActive(): boolean {
    return this.isRealPlaying && Boolean(this.activeSource);
  }

  private getHardwareLatencyCompSec(): number {
    if (!this.ctx) return 0;
    const rawLatency =
      (typeof this.ctx.outputLatency === 'number' && Number.isFinite(this.ctx.outputLatency)
        ? this.ctx.outputLatency
        : 0) +
      (typeof this.ctx.baseLatency === 'number' && Number.isFinite(this.ctx.baseLatency)
        ? this.ctx.baseLatency
        : 0);
    return Math.max(0, Math.min(0.18, rawLatency));
  }

  /** Hardware-clock elapsed song seconds compensated for real speaker outputLatency! */
  public getRealSongElapsedSec(): number {
    if (!this.isRealPlaying || !this.ctx) return this.pausedAtSongSec;
    const latencyComp = this.getHardwareLatencyCompSec();
    return Math.max(
      0,
      (this.ctx.currentTime - this.playbackAnchorCtxTime - latencyComp) * this.playbackRate
    );
  }

  /** Start hardware-clock lookahead synth scheduler (100% locked to AudioContext.currentTime!) */
  public async startSynthClock(
    song: SuperBricksSong,
    effectiveBpm: number,
    startSongSec = 0,
    playbackRate = 1.0
  ): Promise<void> {
    this.stopSynthClock();
    const ctx = this.ensureContext();
    if (!ctx || !this.musicGain) return;
    if (ctx.state === 'suspended') {
      try {
        await ctx.resume();
      } catch {
        // user gesture may still be pending
      }
    }

    const eighthSec = 60 / (Math.max(50, effectiveBpm) * 2);
    const startWhen = ctx.currentTime + 0.03;

    this.synthSong = song;
    this.synthBpm = Math.max(50, effectiveBpm);
    this.synthRate = playbackRate;
    this.synthAnchorCtxTime = startWhen - startSongSec / playbackRate;
    this.synthPausedSec = startSongSec;
    this.synthNextStep = Math.max(0, Math.floor(startSongSec / eighthSec));
    this.synthActive = true;

    this.pumpSynthScheduler();
    this.synthLookaheadTimer = window.setInterval(() => {
      this.pumpSynthScheduler();
    }, 25);
  }

  public pauseSynthClock(): number {
    const currentSec = this.getSynthElapsedSec();
    this.synthPausedSec = currentSec;
    this.synthActive = false;
    if (this.synthLookaheadTimer !== null) {
      window.clearInterval(this.synthLookaheadTimer);
      this.synthLookaheadTimer = null;
    }
    return currentSec;
  }

  public resumeSynthClock(): void {
    if (!this.synthSong || this.synthActive) return;
    void this.startSynthClock(this.synthSong, this.synthBpm, this.synthPausedSec, this.synthRate);
  }

  public stopSynthClock(): void {
    this.synthActive = false;
    this.synthSong = null;
    if (this.synthLookaheadTimer !== null) {
      window.clearInterval(this.synthLookaheadTimer);
      this.synthLookaheadTimer = null;
    }
  }

  public isSynthClockActive(): boolean {
    return this.synthActive && Boolean(this.synthSong);
  }

  public getSynthElapsedSec(): number {
    if (!this.synthActive || !this.ctx) return this.synthPausedSec;
    const latencyComp = this.getHardwareLatencyCompSec();
    return Math.max(
      0,
      (this.ctx.currentTime - this.synthAnchorCtxTime - latencyComp) * this.synthRate
    );
  }

  /** Unified hardware audio clock for BOTH real songs and synth fallback (zero frame drift!). */
  public getActiveAudioElapsedSec(): number | null {
    if (this.isRealPlaying && this.activeSource) {
      return this.getRealSongElapsedSec();
    }
    if (this.synthActive && this.synthSong) {
      return this.getSynthElapsedSec();
    }
    return null;
  }

  /** Lookahead scheduler: queues exact eighth-note synth beats up to 140ms ahead on Web Audio clock. */
  public pumpSynthScheduler(): void {
    if (!this.synthActive || !this.synthSong || !this.ctx || this.ctx.state !== 'running') return;
    const eighthSec = 60 / (this.synthBpm * 2);
    const horizonCtxTime = this.ctx.currentTime + 0.14;
    let safety = 0;
    while (safety < 16) {
      const stepSongSec = this.synthNextStep * eighthSec;
      const stepCtxTime = this.synthAnchorCtxTime + stepSongSec / this.synthRate;
      if (stepCtxTime > horizonCtxTime) break;
      if (stepCtxTime >= this.ctx.currentTime - 0.04) {
        this.scheduleBeatStepAt(
          this.synthSong,
          this.synthNextStep,
          Math.max(this.ctx.currentTime + 0.002, stepCtxTime)
        );
      }
      this.synthNextStep++;
      safety++;
    }
  }

  /** Clean subtle tactile click/shimmer when tapping tiles during REAL song playback (never clashes with real vocals!) */
  public playTactileTap(isPerfect: boolean): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(isPerfect ? 1320 : 980, now);
    osc.frequency.exponentialRampToValueAtTime(isPerfect ? 660 : 480, now + 0.035);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(isPerfect ? 0.075 : 0.05, now + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0008, now + 0.042);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.048);
  }

  /** Sample-accurate beat step scheduler for zero-drift synth rhythm playback */
  public scheduleBeatStepAt(song: SuperBricksSong, stepIndex: number, when: number): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.musicGain) return;
    const now = Math.max(ctx.currentTime, when);
    const genre = song.genre;
    const scale = SCALE_INTERVALS[song.scale] || SCALE_INTERVALS.minor;
    const bar = Math.floor(stepIndex / 8);
    const beatInBar = stepIndex % 8;

    const chordProgression =
      genre === 'Happy' || genre === 'Pop'
        ? [0, 4, 5, 3]
        : genre === 'Sad' || genre === 'Chill'
          ? [0, 5, 2, 4]
          : genre === 'Phonk'
            ? [0, 0, 1, 0]
            : [0, 3, 5, 4];

    const degree = chordProgression[bar % chordProgression.length];
    const bassMidi = song.rootMidi - 12 + scale[degree % scale.length];

    const isKick =
      genre === 'Phonk'
        ? beatInBar === 0 || beatInBar === 3 || beatInBar === 6
        : genre === 'Sad'
          ? beatInBar === 0
          : beatInBar === 0 || beatInBar === 4;

    if (isKick) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(genre === 'Phonk' ? 148 : 118, now);
      osc.frequency.exponentialRampToValueAtTime(genre === 'Phonk' ? 38 : 44, now + 0.13);
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(genre === 'Sad' ? 0.18 : 0.34, now + 0.004);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.23);
      osc.connect(g);
      g.connect(this.musicGain);
      osc.start(now);
      osc.stop(now + 0.24);
    }

    // Crisp cached noise hi-hat / snare accent on beats 2 & 4 (substeps 2 and 6)
    if (beatInBar === 2 || beatInBar === 6) {
      if (!this.synthNoiseBuffer || this.synthNoiseBuffer.sampleRate !== ctx.sampleRate) {
        const bufSize = Math.floor(ctx.sampleRate * 0.055);
        const buffer = ctx.createBuffer(1, bufSize, ctx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < bufSize; i++) {
          data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufSize * 0.3));
        }
        this.synthNoiseBuffer = buffer;
      }
      const noise = ctx.createBufferSource();
      noise.buffer = this.synthNoiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'highpass';
      filter.frequency.value = beatInBar === 2 ? 3200 : 4800;
      const g = ctx.createGain();
      g.gain.setValueAtTime(genre === 'Sad' ? 0.04 : 0.085, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.052);
      noise.connect(filter);
      filter.connect(g);
      g.connect(this.musicGain);
      noise.start(now);
    }

    if (beatInBar === 0 || (beatInBar === 4 && genre !== 'Sad')) {
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const g = ctx.createGain();
      osc.type = genre === 'Phonk' ? 'sawtooth' : 'triangle';
      osc.frequency.setValueAtTime(midiToFreq(bassMidi), now);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(genre === 'Phonk' ? 620 : 820, now);
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.13, now + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
      osc.connect(filter);
      filter.connect(g);
      g.connect(this.musicGain);
      osc.start(now);
      osc.stop(now + 0.45);
    }

    if (beatInBar === 0) {
      const chordNotes = [
        song.rootMidi + scale[degree % scale.length],
        song.rootMidi + scale[(degree + 2) % scale.length],
        song.rootMidi + scale[(degree + 4) % scale.length],
      ];
      chordNotes.forEach((m) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(midiToFreq(m), now);
        g.gain.setValueAtTime(0.001, now);
        g.gain.linearRampToValueAtTime(0.045, now + 0.04);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.82);
        osc.connect(g);
        g.connect(this.musicGain!);
        osc.start(now);
        osc.stop(now + 0.85);
      });
    }
  }

  /** Immediate single beat step wrapper (delegates to sample-accurate scheduler) */
  public playBeatStep(song: SuperBricksSong, stepIndex: number): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    this.scheduleBeatStepAt(song, stepIndex, ctx.currentTime);
  }

  /** Plays a melodic note ONLY in synth fallback mode (when real audio isn't active) */
  public playNoteHit(
    midi: number,
    genre: SuperBricksGenre,
    sfxId: HitSfxId,
    isPerfect: boolean,
    durationSec = 0.22
  ): void {
    if (this.isRealPlaying) {
      this.playTactileTap(isPerfect);
      return;
    }

    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;
    const dur = Math.max(0.16, Math.min(1.0, durationSec + 0.18));

    if (genre === 'Phonk' || sfxId === 'phonk_perc') {
      const f1 = midiToFreq(midi + 12);
      const f2 = f1 * 1.48;
      [f1, f2].forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const bp = ctx.createBiquadFilter();
        const g = ctx.createGain();
        osc.type = 'square';
        osc.frequency.setValueAtTime(freq, now);
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(freq * 1.15, now);
        bp.Q.value = 3.2;
        g.gain.setValueAtTime(idx === 0 ? 0.16 : 0.1, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + Math.min(0.26, dur));
        osc.connect(bp);
        bp.connect(g);
        g.connect(this.sfxGain!);
        osc.start(now);
        osc.stop(now + Math.min(0.28, dur));
      });
      return;
    }

    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const g = ctx.createGain();
    osc.type = genre === 'Sad' || sfxId === 'grand_piano' ? 'triangle' : 'sawtooth';
    osc.frequency.setValueAtTime(midiToFreq(midi), now);
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(isPerfect ? 2800 : 1900, now);
    filter.frequency.exponentialRampToValueAtTime(600, now + dur);

    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(isPerfect ? 0.2 : 0.14, now + 0.008);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);

    osc.connect(filter);
    filter.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  public playMissSfx(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(68, now + 0.12);
    // Keep miss buzz gentle so the real song stays front and center!
    g.gain.setValueAtTime(this.isRealPlaying ? 0.065 : 0.12, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.14);
  }

  public playUiClick(pitch = 680): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(pitch, now);
    osc.frequency.exponentialRampToValueAtTime(pitch * 1.25, now + 0.045);
    g.gain.setValueAtTime(0.08, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.06);
  }

  public playFanfare(victory: boolean): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const notes = victory ? [60, 64, 67, 72, 76] : [60, 58, 55, 51];
    notes.forEach((m, idx) => {
      const start = ctx.currentTime + idx * 0.1;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(midiToFreq(m), start);
      g.gain.setValueAtTime(0.001, start);
      g.gain.linearRampToValueAtTime(0.16, start + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, start + 0.4);
      osc.connect(g);
      g.connect(this.sfxGain!);
      osc.start(start);
      osc.stop(start + 0.42);
    });
  }

  public startMenuMusic(enabled: boolean): void {
    this.stopMenuMusic();
    if (!enabled) return;
    const arp = [57, 60, 64, 67, 72, 67, 64, 60, 53, 57, 60, 65, 69, 65, 60, 57];
    this.menuTimer = window.setInterval(() => {
      if (!this.ctx || this.ctx.state !== 'running' || !this.musicGain) return;
      const now = this.ctx.currentTime;
      const midi = arp[this.menuStep % arp.length];
      this.menuStep++;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(midiToFreq(midi), now);
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.04, now + 0.03);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
      osc.connect(g);
      g.connect(this.musicGain);
      osc.start(now);
      osc.stop(now + 0.37);
    }, 260);
  }

  public stopMenuMusic(): void {
    if (this.menuTimer !== null) {
      window.clearInterval(this.menuTimer);
      this.menuTimer = null;
    }
  }

  /** Decode user-imported local audio file (MP3/WAV/OGG) & build beat-synced chart */
  public async decodeImportedAudioToChart(
    file: File,
    lanes: number,
    pace: BeatPace = 'medium',
    songId?: string
  ): Promise<{ buffer: AudioBuffer; durationSec: number; estimatedBpm: number; notes: ChartNote[] }> {
    const ctx = this.ensureContext();
    if (!ctx) throw new Error('Web Audio is unavailable in this browser.');
    const arr = await file.arrayBuffer();
    const buffer = await ctx.decodeAudioData(arr.slice(0));
    const analysis = analyzeRealAudioBuffer(buffer);
    const durationSec = Math.max(15, Math.min(360, Math.round(buffer.duration)));
    const notes = buildChartFromRealAudioAnalysis(
      analysis,
      pace,
      lanes,
      durationSec,
      60,
      Math.floor(buffer.duration * 1000)
    );
    this.lastImportedBuffer = buffer;
    if (songId) {
      this.customBuffersById.set(songId, buffer);
    }
    return {
      buffer,
      durationSec,
      estimatedBpm: analysis.estimatedBpm,
      notes,
    };
  }

  public stopCustomAudioPlayback(): void {
    this.stopRealSongPlayback();
    this.stopSynthClock();
  }
}

export const superBricksAudio = new SuperBricksAudioEngine();
