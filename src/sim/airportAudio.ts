/**
 * Procedural Web Audio + Speech engine for Airport Terminal ambience,
 * boarding chimes, security scanner beeps, seatbelt sign dings,
 * jet bridge hum, and in-cabin engine cruise audio (100% procedural, zero external files).
 */

export class AirportLifeAudio {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private ambienceGain: GainNode | null = null;
  private cabinEngineGain: GainNode | null = null;
  private cabinEngineOsc: OscillatorNode | null = null;
  private enabled = true;
  private volume = 0.45;
  private initialized = false;

  public unlock() {
    if (this.initialized) {
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return;
    }
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      this.ctx = ctx;

      const master = ctx.createGain();
      master.gain.value = this.enabled ? this.volume : 0;
      master.connect(ctx.destination);
      this.masterGain = master;

      // Soft filtered brown-ish noise for realistic airport terminal hall murmur
      const bufSize = ctx.sampleRate * 2;
      const noiseBuf = ctx.createBuffer(1, bufSize, ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      let lastOut = 0;
      for (let i = 0; i < bufSize; i++) {
        const white = Math.random() * 2 - 1;
        data[i] = (lastOut + 0.02 * white) / 1.02;
        lastOut = data[i];
        data[i] *= 1.8;
      }
      const noise = ctx.createBufferSource();
      noise.buffer = noiseBuf;
      noise.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 340;
      filter.Q.value = 0.7;

      const ambGain = ctx.createGain();
      ambGain.gain.value = 0.06;
      noise.connect(filter);
      filter.connect(ambGain);
      ambGain.connect(master);
      noise.start();
      this.ambienceGain = ambGain;

      // In-cabin jet engine turbine hum (silent on ground/terminal, swells smoothly in flight)
      const engOsc = ctx.createOscillator();
      engOsc.type = 'sawtooth';
      engOsc.frequency.value = 72;
      const engFilter = ctx.createBiquadFilter();
      engFilter.type = 'lowpass';
      engFilter.frequency.value = 180;
      const engGain = ctx.createGain();
      engGain.gain.value = 0;
      engOsc.connect(engFilter);
      engFilter.connect(engGain);
      engGain.connect(master);
      engOsc.start();
      this.cabinEngineOsc = engOsc;
      this.cabinEngineGain = engGain;

      this.initialized = true;
    } catch {
      // Audio unavailable
    }
  }

  public setSettings(enabled: boolean, volume: number) {
    this.enabled = enabled;
    this.volume = volume;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(enabled ? volume : 0, this.ctx.currentTime, 0.08);
    }
  }

  public updateEnvironment(inCabin: boolean, airspeedKt: number, isAirborne: boolean) {
    if (!this.ctx || !this.ambienceGain || !this.cabinEngineGain || !this.cabinEngineOsc) return;
    const now = this.ctx.currentTime;
    const ambTarget = inCabin ? 0.025 : 0.075;
    this.ambienceGain.gain.setTargetAtTime(ambTarget, now, 0.3);

    const engLevel = inCabin ? (isAirborne ? Math.min(0.24, 0.08 + (airspeedKt / 460) * 0.16) : 0.03) : 0;
    const engPitch = isAirborne ? 76 + Math.min(90, airspeedKt * 0.2) : 56;
    this.cabinEngineGain.gain.setTargetAtTime(engLevel, now, 0.25);
    this.cabinEngineOsc.frequency.setTargetAtTime(engPitch, now, 0.25);
  }

  /** Classic 3-tone airport terminal PA chime */
  public playAirportChime() {
    this.unlock();
    if (!this.ctx || !this.masterGain || !this.enabled) return;
    const now = this.ctx.currentTime;
    const notes = [587.33, 739.99, 880.0]; // D5 - F#5 - A5
    notes.forEach((freq, idx) => {
      const osc = this.ctx!.createOscillator();
      const gain = this.ctx!.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const start = now + idx * 0.2;
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(0.18, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.55);
      osc.connect(gain);
      gain.connect(this.masterGain!);
      osc.start(start);
      osc.stop(start + 0.58);
    });
  }

  /** Iconic aircraft cabin "Bing-Bong" seatbelt / attendant chime */
  public playSeatbeltDing() {
    this.unlock();
    if (!this.ctx || !this.masterGain || !this.enabled) return;
    const now = this.ctx.currentTime;
    [880, 659.25].forEach((freq, idx) => {
      const osc = this.ctx!.createOscillator();
      const gain = this.ctx!.createGain();
      osc.type = 'triangle';
      osc.frequency.value = freq;
      const start = now + idx * 0.22;
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(0.22, start + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.45);
      osc.connect(gain);
      gain.connect(this.masterGain!);
      osc.start(start);
      osc.stop(start + 0.48);
    });
  }

  /** Friendly green-light security gate / boarding pass scan beep */
  public playScanBeep() {
    this.unlock();
    if (!this.ctx || !this.masterGain || !this.enabled) return;
    const now = this.ctx.currentTime;
    [1046.5, 1318.5].forEach((freq, idx) => {
      const osc = this.ctx!.createOscillator();
      const gain = this.ctx!.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const start = now + idx * 0.09;
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(0.16, start + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.14);
      osc.connect(gain);
      gain.connect(this.masterGain!);
      osc.start(start);
      osc.stop(start + 0.16);
    });
  }

  public announce(text: string, kind: 'airport' | 'cabin' = 'airport', voiceEnabled = true) {
    if (kind === 'airport') this.playAirportChime();
    else this.playSeatbeltDing();

    if (!this.enabled || !voiceEnabled || typeof window === 'undefined' || !('speechSynthesis' in window)) {
      return;
    }
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.rate = kind === 'airport' ? 0.94 : 0.98;
      utter.pitch = kind === 'airport' ? 1.04 : 0.95;
      utter.volume = Math.min(1, this.volume * 1.15);
      window.setTimeout(() => {
        try {
          window.speechSynthesis.speak(utter);
        } catch {
          // ignore
        }
      }, 420);
    } catch {
      // ignore
    }
  }

  public dispose() {
    try {
      this.cabinEngineOsc?.stop();
      this.ctx?.close();
    } catch {
      // ignore
    }
    this.ctx = null;
    this.initialized = false;
  }
}
