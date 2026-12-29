import { MaglevSettings } from './types';

/**
 * Pure procedural Web Audio API engine for MAGLEV.
 * Never autoplays before explicit user interaction via unlock().
 */
export class MaglevAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private motorBus: GainNode | null = null;
  private ambienceBus: GainNode | null = null;
  private uiBus: GainNode | null = null;

  private humOsc1: OscillatorNode | null = null;
  private humOsc2: OscillatorNode | null = null;
  private humGain: GainNode | null = null;
  private brakeOsc: OscillatorNode | null = null;
  private brakeGain: GainNode | null = null;

  private windFilter: BiquadFilterNode | null = null;
  private windGain: GainNode | null = null;
  private tunnelFilter: BiquadFilterNode | null = null;
  private tunnelGain: GainNode | null = null;

  private settings: MaglevSettings;
  private initialized = false;
  private lastOverspeedBeepAt = 0;

  constructor(settings: MaglevSettings) {
    this.settings = { ...settings };
  }

  public updateSettings(settings: MaglevSettings): void {
    this.settings = { ...settings };
    if (!this.ctx || !this.masterGain || !this.motorBus || !this.ambienceBus || !this.uiBus) {
      return;
    }
    const now = this.ctx.currentTime;
    this.masterGain.gain.setTargetAtTime(settings.masterVolume, now, 0.05);
    this.motorBus.gain.setTargetAtTime(settings.motorVolume, now, 0.05);
    this.ambienceBus.gain.setTargetAtTime(settings.ambienceVolume, now, 0.05);
    this.uiBus.gain.setTargetAtTime(settings.uiVolume, now, 0.05);
  }

  public unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.initialized) {
      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return;
        const ctx = new AudioCtx();
        this.ctx = ctx;

        const master = ctx.createGain();
        master.gain.value = this.settings.masterVolume;
        master.connect(ctx.destination);
        this.masterGain = master;

        const motorBus = ctx.createGain();
        motorBus.gain.value = this.settings.motorVolume;
        motorBus.connect(master);
        this.motorBus = motorBus;

        const ambienceBus = ctx.createGain();
        ambienceBus.gain.value = this.settings.ambienceVolume;
        ambienceBus.connect(master);
        this.ambienceBus = ambienceBus;

        const uiBus = ctx.createGain();
        uiBus.gain.value = this.settings.uiVolume;
        uiBus.connect(master);
        this.uiBus = uiBus;

        // Magnetic propulsion harmonic oscillators
        const humGain = ctx.createGain();
        humGain.gain.value = 0.0001;
        humGain.connect(motorBus);
        this.humGain = humGain;

        const humFilter = ctx.createBiquadFilter();
        humFilter.type = 'lowpass';
        humFilter.frequency.value = 900;
        humFilter.connect(humGain);

        const osc1 = ctx.createOscillator();
        osc1.type = 'triangle';
        osc1.frequency.value = 55;
        osc1.connect(humFilter);
        osc1.start();
        this.humOsc1 = osc1;

        const osc2 = ctx.createOscillator();
        osc2.type = 'sine';
        osc2.frequency.value = 110;
        const osc2Gain = ctx.createGain();
        osc2Gain.gain.value = 0.45;
        osc2.connect(osc2Gain);
        osc2Gain.connect(humFilter);
        osc2.start();
        this.humOsc2 = osc2;

        // Regenerative / emergency magnetic brake whine
        const brakeGain = ctx.createGain();
        brakeGain.gain.value = 0.0001;
        brakeGain.connect(motorBus);
        this.brakeGain = brakeGain;

        const brakeOsc = ctx.createOscillator();
        brakeOsc.type = 'sawtooth';
        brakeOsc.frequency.value = 260;
        const brakeFilter = ctx.createBiquadFilter();
        brakeFilter.type = 'bandpass';
        brakeFilter.frequency.value = 340;
        brakeFilter.Q.value = 2.4;
        brakeOsc.connect(brakeFilter);
        brakeFilter.connect(brakeGain);
        brakeOsc.start();
        this.brakeOsc = brakeOsc;

        // Procedural pink/white noise buffer for aerodynamic wind & tunnel resonance
        const sampleRate = ctx.sampleRate;
        const bufferLen = sampleRate * 2;
        const noiseBuffer = ctx.createBuffer(1, bufferLen, sampleRate);
        const data = noiseBuffer.getChannelData(0);
        let b0 = 0;
        let b1 = 0;
        let b2 = 0;
        for (let i = 0; i < bufferLen; i++) {
          const white = Math.random() * 2 - 1;
          b0 = 0.997 * b0 + white * 0.029;
          b1 = 0.985 * b1 + white * 0.032;
          b2 = 0.95 * b2 + white * 0.048;
          data[i] = (b0 + b1 + b2 + white * 0.04) * 1.4;
        }

        // Wind rush
        const windSrc = ctx.createBufferSource();
        windSrc.buffer = noiseBuffer;
        windSrc.loop = true;
        const windFilter = ctx.createBiquadFilter();
        windFilter.type = 'bandpass';
        windFilter.frequency.value = 300;
        windFilter.Q.value = 0.85;
        const windGain = ctx.createGain();
        windGain.gain.value = 0.0001;
        windSrc.connect(windFilter);
        windFilter.connect(windGain);
        windGain.connect(ambienceBus);
        windSrc.start();
        this.windFilter = windFilter;
        this.windGain = windGain;

        // Tunnel deep low-pass boom
        const tunnelSrc = ctx.createBufferSource();
        tunnelSrc.buffer = noiseBuffer;
        tunnelSrc.loop = true;
        const tunnelFilter = ctx.createBiquadFilter();
        tunnelFilter.type = 'lowpass';
        tunnelFilter.frequency.value = 180;
        const tunnelGain = ctx.createGain();
        tunnelGain.gain.value = 0.0001;
        tunnelSrc.connect(tunnelFilter);
        tunnelFilter.connect(tunnelGain);
        tunnelGain.connect(ambienceBus);
        tunnelSrc.start();
        this.tunnelFilter = tunnelFilter;
        this.tunnelGain = tunnelGain;

        this.initialized = true;
      } catch {
        // AudioContext unavailable
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  public updateDriving(
    speedKmh: number,
    maxSpeedKmh: number,
    throttle: number,
    brake: number,
    emergencyBrake: boolean,
    inTunnel: boolean,
    overspeed: boolean,
    paused: boolean
  ): void {
    if (!this.ctx || !this.initialized) return;
    const now = this.ctx.currentTime;

    if (paused) {
      this.humGain?.gain.setTargetAtTime(0.0001, now, 0.08);
      this.brakeGain?.gain.setTargetAtTime(0.0001, now, 0.08);
      this.windGain?.gain.setTargetAtTime(0.0001, now, 0.08);
      this.tunnelGain?.gain.setTargetAtTime(0.0001, now, 0.08);
      return;
    }

    const safeSpeed = Math.min(1250, Math.max(0, speedKmh));
    const speedRatio =
      maxSpeedKmh > 10000
        ? Math.min(1, Math.log10(Math.max(1, speedKmh)) / Math.log10(maxSpeedKmh))
        : Math.min(1, Math.max(0, speedKmh / Math.max(250, maxSpeedKmh)));
    const absSpeedNorm = Math.min(1.25, safeSpeed / 500);

    // Maglev stator hum frequency climbs smoothly with speed & throttle load
    const baseFreq = 58 + safeSpeed * 0.72 + throttle * 26;
    this.humOsc1?.frequency.setTargetAtTime(baseFreq, now, 0.06);
    this.humOsc2?.frequency.setTargetAtTime(baseFreq * 2.004, now, 0.06);
    const targetHumGain = 0.028 + throttle * 0.085 + speedRatio * 0.055;
    this.humGain?.gain.setTargetAtTime(targetHumGain, now, 0.08);

    // Magnetic eddy-current brake hum when slowing
    const brakeIntensity = emergencyBrake ? 1 : brake;
    const targetBrakeGain = speedKmh > 4 ? brakeIntensity * 0.085 : 0.0001;
    const brakeFreq = 110 + safeSpeed * 0.95;
    this.brakeOsc?.frequency.setTargetAtTime(brakeFreq, now, 0.05);
    this.brakeGain?.gain.setTargetAtTime(targetBrakeGain, now, 0.06);

    // Aerodynamic slipstream wind rush (scales dramatically above 200 km/h)
    const windLevel = Math.min(0.32, Math.pow(absSpeedNorm, 1.45) * 0.28);
    this.windFilter?.frequency.setTargetAtTime(220 + safeSpeed * 2.6, now, 0.08);
    this.windGain?.gain.setTargetAtTime(Math.max(0.0001, windLevel), now, 0.08);

    // Tunnel resonance
    const tunnelLevel = inTunnel ? 0.06 + Math.min(1, absSpeedNorm) * 0.34 : 0.0001;
    this.tunnelFilter?.frequency.setTargetAtTime(140 + safeSpeed * 0.65, now, 0.08);
    this.tunnelGain?.gain.setTargetAtTime(tunnelLevel, now, 0.1);

    // Subtle overspeed warning ping every 1.4s
    if (overspeed && performance.now() - this.lastOverspeedBeepAt > 1400) {
      this.lastOverspeedBeepAt = performance.now();
      this.playWarningBeep();
    }
  }

  public playUiClick(): void {
    if (!this.ctx || !this.uiBus) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(740, now);
    osc.frequency.exponentialRampToValueAtTime(1040, now + 0.05);
    g.gain.setValueAtTime(0.09, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.07);
    osc.connect(g);
    g.connect(this.uiBus);
    osc.start(now);
    osc.stop(now + 0.08);
  }

  public playWarningBeep(): void {
    if (!this.ctx || !this.uiBus) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(880, now);
    g.gain.setValueAtTime(0.08, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
    osc.connect(g);
    g.connect(this.uiBus);
    osc.start(now);
    osc.stop(now + 0.15);
  }

  public playStationChime(announcementText?: string): void {
    if (this.ctx && this.uiBus) {
      const now = this.ctx.currentTime;
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((freq, idx) => {
        if (!this.ctx || !this.uiBus) return;
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sine';
        const start = now + idx * 0.12;
        osc.frequency.setValueAtTime(freq, start);
        g.gain.setValueAtTime(0.0001, start);
        g.gain.linearRampToValueAtTime(0.11, start + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, start + 0.45);
        osc.connect(g);
        g.connect(this.uiBus);
        osc.start(start);
        osc.stop(start + 0.5);
      });
    }
    if (
      announcementText &&
      this.settings.voiceAnnouncements &&
      this.settings.masterVolume > 0.05 &&
      typeof window !== 'undefined' &&
      'speechSynthesis' in window
    ) {
      try {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(announcementText);
        utter.rate = 1.02;
        utter.pitch = 1.0;
        utter.volume = Math.min(1, this.settings.masterVolume * this.settings.uiVolume);
        window.speechSynthesis.speak(utter);
      } catch {
        // ignore speech synthesis restrictions
      }
    }
  }

  public dispose(): void {
    try {
      this.humOsc1?.stop();
      this.humOsc2?.stop();
      this.brakeOsc?.stop();
      this.ctx?.close().catch(() => {});
    } catch {
      // ignore
    }
    this.ctx = null;
    this.initialized = false;
  }
}
