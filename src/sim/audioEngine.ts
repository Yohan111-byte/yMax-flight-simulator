import { ActiveWarning, AircraftId, FlightState } from '../types/flight';

export class FlightAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private jetNoiseGain: GainNode | null = null;
  private jetFilter: BiquadFilterNode | null = null;
  private turbineOsc: OscillatorNode | null = null;
  private turbineGain: GainNode | null = null;
  private windGain: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private rumbleGain: GainNode | null = null;
  private rumbleFilter: BiquadFilterNode | null = null;
  private initialized = false;
  private enabled = true;
  private crashed = false;
  private volume = 0.55;
  private nextWarnBeepAt = 0;
  private warnBeepStep = 0;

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

      const bufferSize = ctx.sampleRate * 2;
      const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      let b0 = 0,
        b1 = 0,
        b2 = 0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + white * 0.029;
        b1 = 0.985 * b1 + white * 0.032;
        b2 = 0.95 * b2 + white * 0.048;
        data[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + white * 0.06) * 1.4));
      }

      // 1. Jet exhaust rumble
      const jetSrc = ctx.createBufferSource();
      jetSrc.buffer = noiseBuffer;
      jetSrc.loop = true;
      const jetFilter = ctx.createBiquadFilter();
      jetFilter.type = 'lowpass';
      jetFilter.frequency.value = 260;
      const jetGain = ctx.createGain();
      jetGain.gain.value = 0.08;
      jetSrc.connect(jetFilter);
      jetFilter.connect(jetGain);
      jetGain.connect(master);
      jetSrc.start();
      this.jetFilter = jetFilter;
      this.jetNoiseGain = jetGain;

      // 2. CFM56 / V2500 N1 fan whine harmonic
      const turbineOsc = ctx.createOscillator();
      turbineOsc.type = 'triangle';
      turbineOsc.frequency.value = 180;
      const turbineGain = ctx.createGain();
      turbineGain.gain.value = 0.02;
      turbineOsc.connect(turbineGain);
      turbineGain.connect(master);
      turbineOsc.start();
      this.turbineOsc = turbineOsc;
      this.turbineGain = turbineGain;

      // 3. Aerodynamic wind & spoiler/gear airflow noise
      const windSrc = ctx.createBufferSource();
      windSrc.buffer = noiseBuffer;
      windSrc.loop = true;
      const windFilter = ctx.createBiquadFilter();
      windFilter.type = 'bandpass';
      windFilter.frequency.value = 600;
      windFilter.Q.value = 1.2;
      const windGain = ctx.createGain();
      windGain.gain.value = 0;
      windSrc.connect(windFilter);
      windFilter.connect(windGain);
      windGain.connect(master);
      windSrc.start();
      this.windFilter = windFilter;
      this.windGain = windGain;

      // 4. Runway centerline tire roll rumble
      const rumbleSrc = ctx.createBufferSource();
      rumbleSrc.buffer = noiseBuffer;
      rumbleSrc.loop = true;
      const rumbleFilter = ctx.createBiquadFilter();
      rumbleFilter.type = 'lowpass';
      rumbleFilter.frequency.value = 110;
      const rumbleGain = ctx.createGain();
      rumbleGain.gain.value = 0;
      rumbleSrc.connect(rumbleFilter);
      rumbleFilter.connect(rumbleGain);
      rumbleGain.connect(master);
      rumbleSrc.start();
      this.rumbleFilter = rumbleFilter;
      this.rumbleGain = rumbleGain;

      this.initialized = true;
    } catch {
      // Wait for user interaction
    }
  }

  public setSettings(enabled: boolean, volume: number) {
    this.enabled = enabled;
    this.volume = volume;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(enabled ? volume : 0, this.ctx.currentTime, 0.05);
    }
  }

  public setCrashed(crashed: boolean) {
    this.crashed = crashed;
    if (!this.initialized || !this.ctx) return;
    if (crashed) {
      const now = this.ctx.currentTime;
      this.jetNoiseGain?.gain.setTargetAtTime(0, now, 0.04);
      this.turbineGain?.gain.setTargetAtTime(0, now, 0.04);
      this.windGain?.gain.setTargetAtTime(0, now, 0.04);
      this.rumbleGain?.gain.setTargetAtTime(0, now, 0.04);
      this.nextWarnBeepAt = 0;
    }
  }

  public update(
    state: FlightState,
    isCockpit: boolean,
    activeWarnings: ActiveWarning[],
    dt: number,
    aircraftId: AircraftId = 'b738'
  ) {
    if (!this.initialized || !this.ctx || !this.enabled || this.crashed) return;
    const now = this.ctx.currentTime;
    const avgN1 = (state.n1Left + state.n1Right) * 0.5;
    const n1Norm = Math.max(0, Math.min(1, avgN1 / 100));
    const cockpitDamp = isCockpit ? 0.62 : 1.0;

    const isElectric = aircraftId === 'es30';
    const isPiston = aircraftId === 'c172';
    const isTurboprop = aircraftId === 'atr72' || aircraftId === 'kingair350';
    const isBizJet = aircraftId === 'learjet45';
    const isConcordeTurbo = aircraftId === 'concorde' && Boolean(state.concordeTurboActive);
    const isKingAirTurbo = aircraftId === 'kingair350' && Boolean(state.kingAirTurboActive);

    // LOUD REALISTIC TAKEOFF ROAR — ONLY during takeoff & the first 20 seconds of climb!
    const takeoffActive = Boolean(state.takeoffClimbActive) && (state.onGround || state.verticalSpeedFpm > 120 || (state.takeoffClimbSec ?? 0) < 3);
    const takeoffFade = takeoffActive
      ? state.onGround
        ? Math.max(0.25, Math.min(1.0, state.groundSpeedKt / 65))
        : Math.max(0, 1 - Math.pow((state.takeoffClimbSec ?? 0) / 20, 1.6))
      : 0;
    const takeoffRoarMult = 1 + takeoffFade * 0.85; // Much louder engine roar during first 20s of takeoff climb!

    if (this.jetNoiseGain && this.jetFilter) {
      if (isConcordeTurbo) {
        // Concorde SHIFT Turbo Mode: roaring hyper-afterburner surge up to 1,000,000 KT
        const turboBoost = Math.min(1, Math.log10(Math.max(10, state.iasKt)) / 6);
        const targetGain = (0.36 + turboBoost * 0.28) * cockpitDamp;
        const targetFreq = 720 + turboBoost * 1650;
        this.jetNoiseGain.gain.setTargetAtTime(targetGain, now, 0.05);
        this.jetFilter.frequency.setTargetAtTime(targetFreq, now, 0.05);
      } else if (isKingAirTurbo) {
        // King Air 350 Secret +100 KT SHIFT Turbo: roaring twin-PT6A supercharged exhaust rush!
        const targetGain = 0.44 * cockpitDamp;
        const targetFreq = 760 + Math.min(480, state.iasKt * 1.1);
        this.jetNoiseGain.gain.setTargetAtTime(targetGain, now, 0.05);
        this.jetFilter.frequency.setTargetAtTime(targetFreq, now, 0.05);
      } else if (isElectric) {
        const targetGain = (0.004 + Math.pow(n1Norm, 1.5) * 0.028) * takeoffRoarMult * cockpitDamp;
        const targetFreq = 180 + n1Norm * 260 + takeoffFade * 110;
        this.jetNoiseGain.gain.setTargetAtTime(targetGain, now, 0.08);
        this.jetFilter.frequency.setTargetAtTime(targetFreq, now, 0.08);
      } else if (isPiston) {
        // Cessna 172: Loud prop/engine roar on takeoff climb
        const targetGain = Math.min(0.42, (0.018 + Math.pow(n1Norm, 1.25) * 0.14) * takeoffRoarMult * cockpitDamp);
        const targetFreq = 95 + n1Norm * 195 + takeoffFade * 125;
        this.jetNoiseGain.gain.setTargetAtTime(targetGain, now, 0.06);
        this.jetFilter.frequency.setTargetAtTime(targetFreq, now, 0.06);
      } else if (isTurboprop) {
        // ATR 72 & King Air 350: Deep roaring twin-turboprop surge during 20s takeoff climb
        const revBoost = state.reverserDeploy * 0.16;
        const targetGain = Math.min(0.54, (0.025 + Math.pow(n1Norm, 1.4) * 0.2 + revBoost) * takeoffRoarMult * cockpitDamp);
        const targetFreq =
          (aircraftId === 'kingair350' ? 135 : 110) +
          n1Norm * 320 +
          takeoffFade * 210 +
          state.reverserDeploy * 180;
        this.jetNoiseGain.gain.setTargetAtTime(targetGain, now, 0.08);
        this.jetFilter.frequency.setTargetAtTime(targetFreq, now, 0.08);
      } else {
        const revBoost = state.reverserDeploy * 0.25;
        const widebodyDeep = aircraftId === 'b787_9' || aircraftId === 'a380' ? 0.85 : 1.0;
        const targetGain = Math.min(0.68, (0.03 + Math.pow(n1Norm, 1.8) * 0.34 + revBoost) * takeoffRoarMult * cockpitDamp);
        const targetFreq =
          (160 + n1Norm * (isBizJet ? 1150 : 950) + takeoffFade * 360 + state.reverserDeploy * 420) *
          widebodyDeep;
        this.jetNoiseGain.gain.setTargetAtTime(targetGain, now, 0.08);
        this.jetFilter.frequency.setTargetAtTime(targetFreq, now, 0.08);
      }
    }

    if (this.turbineOsc && this.turbineGain) {
      if (isConcordeTurbo) {
        const turboBoost = Math.min(1, Math.log10(Math.max(10, state.iasKt)) / 6);
        this.turbineOsc.frequency.setTargetAtTime(480 + turboBoost * 920, now, 0.05);
        this.turbineGain.gain.setTargetAtTime(0.085 * cockpitDamp, now, 0.05);
      } else if (isKingAirTurbo) {
        this.turbineOsc.frequency.setTargetAtTime(340 + Math.min(280, state.iasKt * 0.65), now, 0.05);
        this.turbineGain.gain.setTargetAtTime(0.115 * cockpitDamp, now, 0.05);
      } else if (isElectric) {
        const targetPitch = 240 + Math.pow(n1Norm, 1.15) * 440 + takeoffFade * 85;
        const targetGain = avgN1 > 3 ? (0.003 + n1Norm * 0.015) * takeoffRoarMult * cockpitDamp : 0;
        this.turbineOsc.frequency.setTargetAtTime(targetPitch, now, 0.05);
        this.turbineGain.gain.setTargetAtTime(targetGain, now, 0.06);
      } else if (isPiston) {
        const targetPitch = 48 + Math.pow(n1Norm, 1.05) * 74 + takeoffFade * 22;
        const targetGain = avgN1 > 5 ? Math.min(0.16, (0.022 + n1Norm * 0.065) * takeoffRoarMult * cockpitDamp) : 0;
        this.turbineOsc.frequency.setTargetAtTime(targetPitch, now, 0.05);
        this.turbineGain.gain.setTargetAtTime(targetGain, now, 0.06);
      } else if (isTurboprop) {
        const targetPitch = (aircraftId === 'kingair350' ? 94 : 78) + Math.pow(n1Norm, 1.1) * 120 + takeoffFade * 36;
        const targetGain = avgN1 > 5 ? Math.min(0.18, (0.018 + n1Norm * 0.075) * takeoffRoarMult * cockpitDamp) : 0;
        this.turbineOsc.frequency.setTargetAtTime(targetPitch, now, 0.06);
        this.turbineGain.gain.setTargetAtTime(targetGain, now, 0.08);
      } else {
        const bizBoost = isBizJet ? 1.25 : aircraftId === 'b787_9' ? 0.88 : 1.0;
        const targetPitch = (140 + Math.pow(n1Norm, 1.35) * 620 + takeoffFade * 110) * bizBoost;
        const targetGain = avgN1 > 5 ? Math.min(0.14, (0.01 + n1Norm * 0.055) * takeoffRoarMult * cockpitDamp) : 0;
        this.turbineOsc.frequency.setTargetAtTime(targetPitch, now, 0.06);
        this.turbineGain.gain.setTargetAtTime(targetGain, now, 0.08);
      }
    }

    if (this.windGain && this.windFilter) {
      const spdNorm = isConcordeTurbo
        ? 1.25
        : isKingAirTurbo
        ? 1.1
        : Math.max(0, Math.min(1, (state.iasKt - 45) / 280));
      const dragBoost = 1 + state.spoilersDeploy * 0.45 + state.gearDeploy * 0.25 + takeoffFade * 0.42;
      const electricQuiet = isElectric ? 0.55 : 1.0;
      this.windGain.gain.setTargetAtTime(
        Math.min(0.36, (spdNorm * spdNorm * 0.14 + takeoffFade * 0.08) * dragBoost * electricQuiet),
        now,
        0.1
      );
      this.windFilter.frequency.setTargetAtTime(340 + Math.min(1.4, spdNorm) * 820, now, 0.1);
    }

    if (this.rumbleGain && this.rumbleFilter) {
      const gsNorm = state.onGround ? Math.min(1, state.groundSpeedKt / 135) : 0;
      // Airframe climb-out vibration & heavy takeoff rumble during the first 20 seconds of takeoff climb!
      const takeoffShakeRumble = takeoffFade * (0.22 + Math.min(0.18, (state.takeoffShakeIntensity ?? 0) * 0.18));
      const turboRumble = isKingAirTurbo ? 0.24 : 0;
      const combinedRumble = Math.min(0.45, Math.max(gsNorm * (isElectric ? 0.12 : 0.22), takeoffShakeRumble, turboRumble));
      this.rumbleGain.gain.setTargetAtTime(combinedRumble, now, 0.06);
      this.rumbleFilter.frequency.setTargetAtTime(65 + Math.max(gsNorm, takeoffFade) * 155, now, 0.06);
    }

    // 5. Clean Aviation Cockpit Beep Alerts (crisp pure sine/triangle beeps — NEVER harsh sawtooth squeaks)
    if (this.masterGain) {
      const critical = activeWarnings.find((w) => w.severity === 'critical') || activeWarnings[0];
      if (critical) {
        if (now >= this.nextWarnBeepAt) {
          this.playCockpitBeep(critical.code, critical.severity === 'critical', now);
        }
      } else {
        this.warnBeepStep = 0;
        this.nextWarnBeepAt = 0;
      }
    }
  }

  private playCockpitBeep(code: string, isCritical: boolean, now: number) {
    if (!this.ctx || !this.masterGain) return;
    const step = this.warnBeepStep++;
    let freq = 760;
    let duration = 0.09;
    let interval = 0.55;
    let level = isCritical ? 0.085 : 0.055;

    if (code === 'PULL UP' || code === 'TERRAIN' || code === 'TOO LOW') {
      // Crisp authoritative aviation double-beep (low-high pair)
      const isSecond = step % 2 === 1;
      freq = isSecond ? 1046 : 820;
      duration = 0.095;
      interval = isSecond ? 0.34 : 0.14;
      level = 0.095;
    } else if (code === 'STALL') {
      // Crisp steady low-mid cockpit stall beep
      freq = 620;
      duration = 0.085;
      interval = 0.19;
      level = 0.088;
    } else if (code === 'OVERSPEED') {
      // Clean crisp high-speed alert beep
      freq = 980;
      duration = 0.07;
      interval = 0.21;
      level = 0.08;
    } else if (code.includes('CONFIG') || code.includes('ENGINE') || code.includes('FIRE')) {
      // Clean alternating master warning dual-tone beep
      freq = step % 2 === 0 ? 840 : 680;
      duration = 0.1;
      interval = 0.28;
      level = 0.085;
    } else {
      // Gentle single-tone cockpit caution chime-beep
      freq = 740;
      duration = 0.105;
      interval = 0.68;
      level = 0.058;
    }

    this.nextWarnBeepAt = now + interval;

    try {
      const ctx = this.ctx;
      const osc = ctx.createOscillator();
      const sub = ctx.createOscillator();
      const gain = ctx.createGain();
      const subGain = ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);

      // Subtle warm octave-below triangle gives real cockpit speaker body without harsh buzz
      sub.type = 'triangle';
      sub.frequency.setValueAtTime(freq * 0.5, now);
      subGain.gain.setValueAtTime(0.18, now);

      // Smooth click-free attack & crisp release envelope
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(level, now + 0.008);
      gain.gain.setValueAtTime(level, now + Math.max(0.015, duration - 0.015));
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

      osc.connect(gain);
      sub.connect(subGain);
      subGain.connect(gain);
      gain.connect(this.masterGain);

      osc.start(now);
      sub.start(now);
      osc.stop(now + duration + 0.015);
      sub.stop(now + duration + 0.015);
    } catch {
      // Ignore transient Web Audio errors
    }
  }

  public triggerTouchdownChirp(intensity = 0.6) {
    if (!this.initialized || !this.ctx || !this.masterGain || !this.enabled) return;
    try {
      const ctx = this.ctx;
      const now = ctx.currentTime;
      const clamped = Math.max(0.2, Math.min(1, intensity));

      // Realistic landing-gear strut thump (warm low-end sine drop — no harsh squeak)
      const thump = ctx.createOscillator();
      const thumpGain = ctx.createGain();
      thump.type = 'sine';
      thump.frequency.setValueAtTime(118, now);
      thump.frequency.exponentialRampToValueAtTime(42, now + 0.16);
      thumpGain.gain.setValueAtTime(0.24 * clamped, now);
      thumpGain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      thump.connect(thumpGain);
      thumpGain.connect(this.masterGain);
      thump.start(now);
      thump.stop(now + 0.2);

      // Brief filtered tire spin-up puff
      const len = Math.floor(ctx.sampleRate * 0.16);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const ch = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        const env = Math.exp(-(i / len) * 6.5);
        ch[i] = (Math.random() * 2 - 1) * env;
      }
      const noise = ctx.createBufferSource();
      noise.buffer = buf;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(720, now);
      filter.Q.value = 1.8;
      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.11 * clamped, now);
      noise.connect(filter);
      filter.connect(nGain);
      nGain.connect(this.masterGain);
      noise.start(now);
    } catch {
      // Ignore
    }
  }

  public triggerAtcRadioClick() {
    if (!this.initialized || !this.ctx || !this.masterGain || !this.enabled) return;
    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(1950, now);
      gain.gain.setValueAtTime(0.045, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.1);
    } catch {
      // Ignore
    }
  }

  public triggerSwitchClick() {
    if (!this.initialized || !this.ctx || !this.masterGain || !this.enabled) return;
    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(920, now);
      gain.gain.setValueAtTime(0.04, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.035);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.04);
    } catch {
      // Ignore
    }
  }

  /**
   * Concorde Mach 2.0 Cinematic Sonic Boom ("VROOOM — BOOM!")
   * Edge-triggered once when Mach 2.0 is crossed.
   */
  public triggerSonicBoom() {
    if (!this.initialized || !this.ctx || !this.masterGain || !this.enabled) return;
    try {
      const ctx = this.ctx;
      const now = ctx.currentTime;

      // 1. Supersonic Doppler Pressure Rush ("VROOOOM" buildup leading into the shockwave)
      const vroomOsc = ctx.createOscillator();
      const vroomFilter = ctx.createBiquadFilter();
      const vroomGain = ctx.createGain();
      vroomOsc.type = 'sawtooth';
      vroomOsc.frequency.setValueAtTime(95, now);
      vroomOsc.frequency.exponentialRampToValueAtTime(310, now + 0.24);
      vroomOsc.frequency.exponentialRampToValueAtTime(52, now + 0.52);

      vroomFilter.type = 'bandpass';
      vroomFilter.frequency.setValueAtTime(240, now);
      vroomFilter.frequency.exponentialRampToValueAtTime(1400, now + 0.24);
      vroomFilter.frequency.exponentialRampToValueAtTime(180, now + 0.56);
      vroomFilter.Q.value = 1.6;

      vroomGain.gain.setValueAtTime(0.001, now);
      vroomGain.gain.exponentialRampToValueAtTime(0.42, now + 0.22);
      vroomGain.gain.exponentialRampToValueAtTime(0.001, now + 0.58);

      vroomOsc.connect(vroomFilter);
      vroomFilter.connect(vroomGain);
      vroomGain.connect(this.masterGain);
      vroomOsc.start(now);
      vroomOsc.stop(now + 0.62);

      // 2. Twin N-Wave Sub-Bass Shockwave Impacts (Nose Shock + Tail Shock "BOOM-BOOM!")
      const boomStart = now + 0.23;
      [0, 0.095].forEach((offset, idx) => {
        const t0 = boomStart + offset;
        const subOsc = ctx.createOscillator();
        const subGain = ctx.createGain();
        subOsc.type = 'sine';
        subOsc.frequency.setValueAtTime(idx === 0 ? 132 : 104, t0);
        subOsc.frequency.exponentialRampToValueAtTime(21, t0 + 0.62);

        subGain.gain.setValueAtTime(0.001, t0);
        subGain.gain.linearRampToValueAtTime(idx === 0 ? 0.95 : 0.78, t0 + 0.015);
        subGain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.75);

        subOsc.connect(subGain);
        subGain.connect(this.masterGain!);
        subOsc.start(t0);
        subOsc.stop(t0 + 0.78);
      });

      // 3. Broadband Mach Cone Crack + Atmospheric Thunder Tail
      const dur = 2.15;
      const len = Math.floor(ctx.sampleRate * dur);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      let lp = 0;
      for (let i = 0; i < len; i++) {
        const t = i / ctx.sampleRate;
        const white = Math.random() * 2 - 1;
        lp = lp * 0.82 + white * 0.18;
        // Rushing air swell before t=0.23, then sharp double crack + rolling sky thunder
        let env = 0;
        if (t < 0.23) {
          env = Math.pow(t / 0.23, 1.8) * 0.45;
        } else {
          const dtBoom = t - 0.23;
          const crack1 = Math.exp(-dtBoom * 14.0) * 1.4;
          const crack2 = dtBoom > 0.095 ? Math.exp(-(dtBoom - 0.095) * 11.0) * 1.05 : 0;
          const thunderTail = Math.exp(-dtBoom * 1.45) * 0.72;
          env = crack1 + crack2 + thunderTail;
        }
        data[i] = Math.max(-1, Math.min(1, (lp * 1.75 + white * 0.28) * env));
      }

      const shockSrc = ctx.createBufferSource();
      shockSrc.buffer = buf;
      const shockFilter = ctx.createBiquadFilter();
      shockFilter.type = 'lowpass';
      shockFilter.frequency.setValueAtTime(900, now);
      shockFilter.frequency.exponentialRampToValueAtTime(3600, boomStart + 0.02);
      shockFilter.frequency.exponentialRampToValueAtTime(220, now + dur);

      const shockGain = ctx.createGain();
      shockGain.gain.setValueAtTime(0.95, now);
      shockGain.gain.exponentialRampToValueAtTime(0.01, now + dur);

      shockSrc.connect(shockFilter);
      shockFilter.connect(shockGain);
      shockGain.connect(this.masterGain);
      shockSrc.start(now);
    } catch {
      // Ignore audio errors
    }
  }

  public triggerCrashExplosion() {
    if (!this.initialized || !this.ctx || !this.masterGain || !this.enabled) return;
    try {
      const ctx = this.ctx;
      const now = ctx.currentTime;

      // 1. Deep sub-bass ground impact thump (125Hz -> 22Hz)
      const subOsc = ctx.createOscillator();
      const subGain = ctx.createGain();
      subOsc.type = 'sine';
      subOsc.frequency.setValueAtTime(125, now);
      subOsc.frequency.exponentialRampToValueAtTime(22, now + 0.85);
      subGain.gain.setValueAtTime(0.95, now);
      subGain.gain.exponentialRampToValueAtTime(0.001, now + 1.05);
      subOsc.connect(subGain);
      subGain.connect(this.masterGain);
      subOsc.start(now);
      subOsc.stop(now + 1.1);

      // 2. Massive broadband explosion blast + 4.5s roaring/crackling fire tail
      const dur = 4.6;
      const len = Math.floor(ctx.sampleRate * dur);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      let lp = 0;
      for (let i = 0; i < len; i++) {
        const t = i / ctx.sampleRate;
        const white = Math.random() * 2 - 1;
        lp = lp * 0.86 + white * 0.14;
        // Sharp detonation burst + sustained crackling fire rumble
        const blastEnv = Math.exp(-t * 2.2);
        const fireEnv = Math.min(1, t * 2.5) * Math.exp(-Math.max(0, t - 0.6) * 0.45);
        const crackle = Math.random() > 0.996 ? (Math.random() * 2 - 1) * 0.95 * fireEnv : 0;
        data[i] = Math.max(-1, Math.min(1, lp * 2.8 * blastEnv + lp * 0.65 * fireEnv + crackle));
      }

      const blastSrc = ctx.createBufferSource();
      blastSrc.buffer = buf;
      const blastFilter = ctx.createBiquadFilter();
      blastFilter.type = 'lowpass';
      blastFilter.frequency.setValueAtTime(2400, now);
      blastFilter.frequency.exponentialRampToValueAtTime(340, now + 1.8);
      const blastGain = ctx.createGain();
      blastGain.gain.setValueAtTime(0.92, now);
      blastGain.gain.exponentialRampToValueAtTime(0.01, now + dur);

      blastSrc.connect(blastFilter);
      blastFilter.connect(blastGain);
      blastGain.connect(this.masterGain);
      blastSrc.start(now);

      // 3. Metallic tearing / airframe breakup crunch
      const metalOsc = ctx.createOscillator();
      const metalGain = ctx.createGain();
      metalOsc.type = 'sawtooth';
      metalOsc.frequency.setValueAtTime(420, now);
      metalOsc.frequency.exponentialRampToValueAtTime(78, now + 0.48);
      metalGain.gain.setValueAtTime(0.28, now);
      metalGain.gain.exponentialRampToValueAtTime(0.001, now + 0.52);
      metalOsc.connect(metalGain);
      metalGain.connect(this.masterGain);
      metalOsc.start(now);
      metalOsc.stop(now + 0.55);
    } catch {
      // Ignore audio errors
    }
  }

  public dispose() {
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
    this.initialized = false;
  }
}
