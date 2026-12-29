import * as THREE from 'three';
import { AircraftId, FlightState, WeatherState } from '../types/flight';

interface SmokePuff {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  maxAge: number;
  startSize: number;
  endSize: number;
  rotation: number;
  rotSpeed: number;
  baseAlpha: number;
  swirlPhase: number;
  swirlAmp: number;
  shadeBias: number;
}

const MAX_SMOKE_PUFFS = 1500;

/**
 * Generates a high-resolution procedural multi-lobe volumetric smoke puff texture
 * (no external assets, zero hard disk edges, authentic turbulent cloud silhouette).
 */
function createVolumetricSmokeTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  // Deterministic pseudo-random helper so puff morphology is rich & balanced
  let seed = 133742;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  const cx = size * 0.5;
  const cy = size * 0.5;

  // Base soft turbulent core
  const coreGrad = ctx.createRadialGradient(cx, cy, size * 0.02, cx, cy, size * 0.44);
  coreGrad.addColorStop(0.0, 'rgba(255, 255, 255, 0.52)');
  coreGrad.addColorStop(0.35, 'rgba(246, 250, 255, 0.34)');
  coreGrad.addColorStop(0.7, 'rgba(232, 240, 250, 0.11)');
  coreGrad.addColorStop(1.0, 'rgba(225, 235, 248, 0.0)');
  ctx.fillStyle = coreGrad;
  ctx.fillRect(0, 0, size, size);

  // Layer 22 off-center soft billowing cloud lobes for authentic irregular edges
  for (let i = 0; i < 22; i++) {
    const angle = (i / 22) * Math.PI * 2 + (rand() - 0.5) * 0.65;
    const dist = (0.06 + rand() * 0.21) * size;
    const lx = cx + Math.cos(angle) * dist;
    const ly = cy + Math.sin(angle) * dist;
    const r = (0.14 + rand() * 0.16) * size;
    const alpha = 0.14 + rand() * 0.18;

    const g = ctx.createRadialGradient(lx, ly, r * 0.06, lx, ly, r);
    g.addColorStop(0.0, `rgba(255, 255, 255, ${alpha.toFixed(3)})`);
    g.addColorStop(0.45, `rgba(244, 248, 254, ${(alpha * 0.52).toFixed(3)})`);
    g.addColorStop(0.78, `rgba(230, 238, 248, ${(alpha * 0.14).toFixed(3)})`);
    g.addColorStop(1.0, 'rgba(220, 230, 244, 0.0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(lx, ly, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Subtle internal wispy highlights for volumetric depth
  for (let i = 0; i < 12; i++) {
    const angle = rand() * Math.PI * 2;
    const dist = rand() * 0.14 * size;
    const lx = cx + Math.cos(angle) * dist - size * 0.02;
    const ly = cy + Math.sin(angle) * dist - size * 0.03;
    const r = (0.08 + rand() * 0.09) * size;
    const g = ctx.createRadialGradient(lx, ly, 1, lx, ly, r);
    g.addColorStop(0.0, 'rgba(255, 255, 255, 0.22)');
    g.addColorStop(0.6, 'rgba(255, 255, 255, 0.06)');
    g.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(lx, ly, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Smooth circular edge mask so zero pixel ever clips the square quad boundary
  ctx.globalCompositeOperation = 'destination-in';
  const mask = ctx.createRadialGradient(cx, cy, size * 0.24, cx, cy, size * 0.49);
  mask.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
  mask.addColorStop(0.72, 'rgba(255, 255, 255, 0.85)');
  mask.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
  ctx.fillStyle = mask;
  ctx.fillRect(0, 0, size, size);
  ctx.globalCompositeOperation = 'source-over';

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

interface NozzleSpec {
  offset: THREE.Vector3;
  isWingtip: boolean;
  vortexDir: -1 | 1;
}

const NARROW_NOZZLES: NozzleSpec[] = [
  { offset: new THREE.Vector3(-5.55, -1.65, 1.4), isWingtip: false, vortexDir: -1 },
  { offset: new THREE.Vector3(5.55, -1.65, 1.4), isWingtip: false, vortexDir: 1 },
  { offset: new THREE.Vector3(-17.4, 0.55, 4.3), isWingtip: true, vortexDir: -1 },
  { offset: new THREE.Vector3(17.4, 0.55, 4.3), isWingtip: true, vortexDir: 1 },
];

const A380_NOZZLES: NozzleSpec[] = [
  { offset: new THREE.Vector3(-12.6, -2.55, -0.2), isWingtip: false, vortexDir: -1 },
  { offset: new THREE.Vector3(-23.2, -1.55, 4.4), isWingtip: false, vortexDir: -1 },
  { offset: new THREE.Vector3(12.6, -2.55, -0.2), isWingtip: false, vortexDir: 1 },
  { offset: new THREE.Vector3(23.2, -1.55, 4.4), isWingtip: false, vortexDir: 1 },
  { offset: new THREE.Vector3(-38.8, 1.35, 11.4), isWingtip: true, vortexDir: -1 },
  { offset: new THREE.Vector3(38.8, 1.35, 11.4), isWingtip: true, vortexDir: 1 },
];

const CONCORDE_NOZZLES: NozzleSpec[] = [
  { offset: new THREE.Vector3(-4.8, -1.26, 20.1), isWingtip: false, vortexDir: -1 },
  { offset: new THREE.Vector3(-6.1, -1.26, 20.1), isWingtip: false, vortexDir: -1 },
  { offset: new THREE.Vector3(4.8, -1.26, 20.1), isWingtip: false, vortexDir: 1 },
  { offset: new THREE.Vector3(6.1, -1.26, 20.1), isWingtip: false, vortexDir: 1 },
  { offset: new THREE.Vector3(-12.8, -0.75, 18.0), isWingtip: true, vortexDir: -1 },
  { offset: new THREE.Vector3(12.8, -0.75, 18.0), isWingtip: true, vortexDir: 1 },
];

const _nozzleWorld = new THREE.Vector3();
const _rearDir = new THREE.Vector3();
const _rightDir = new THREE.Vector3();
const _upDir = new THREE.Vector3();
const _interpPos = new THREE.Vector3();

/**
 * Realistic World-Space Volumetric Airshow Smoke & Wake-Vortex Particle System.
 * Emits continuous, turbulent, sun-lit billowing smoke plumes that hang and expand
 * organically along the aircraft's actual 3D flight path (curves, banks, loops).
 */
export class AirshowSmokeSystem {
  public readonly points: THREE.Points;

  private readonly puffs: SmokePuff[] = [];
  private readonly geometry: THREE.BufferGeometry;
  private readonly material: THREE.ShaderMaterial;
  private readonly smokeTex: THREE.CanvasTexture;

  private readonly posArray = new Float32Array(MAX_SMOKE_PUFFS * 3);
  private readonly sizeArray = new Float32Array(MAX_SMOKE_PUFFS);
  private readonly alphaArray = new Float32Array(MAX_SMOKE_PUFFS);
  private readonly rotArray = new Float32Array(MAX_SMOKE_PUFFS);
  private readonly shadeArray = new Float32Array(MAX_SMOKE_PUFFS);

  private readonly posAttr: THREE.BufferAttribute;
  private readonly sizeAttr: THREE.BufferAttribute;
  private readonly alphaAttr: THREE.BufferAttribute;
  private readonly rotAttr: THREE.BufferAttribute;
  private readonly shadeAttr: THREE.BufferAttribute;

  private cursor = 0;
  private prevNozzlePositions: THREE.Vector3[] = [];
  private prevAircraftId: AircraftId | null = null;
  private wasEmitting = false;
  private idleEmitAccum = 0;
  private simTime = 0;

  constructor() {
    this.smokeTex = createVolumetricSmokeTexture();

    for (let i = 0; i < MAX_SMOKE_PUFFS; i++) {
      this.puffs.push({
        active: false,
        x: 0,
        y: -9999,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        age: 0,
        maxAge: 1,
        startSize: 2,
        endSize: 16,
        rotation: 0,
        rotSpeed: 0,
        baseAlpha: 0,
        swirlPhase: 0,
        swirlAmp: 0,
        shadeBias: 0,
      });
      this.posArray[i * 3 + 1] = -9999;
    }

    this.geometry = new THREE.BufferGeometry();
    this.posAttr = new THREE.BufferAttribute(this.posArray, 3);
    this.sizeAttr = new THREE.BufferAttribute(this.sizeArray, 1);
    this.alphaAttr = new THREE.BufferAttribute(this.alphaArray, 1);
    this.rotAttr = new THREE.BufferAttribute(this.rotArray, 1);
    this.shadeAttr = new THREE.BufferAttribute(this.shadeArray, 1);

    this.posAttr.setUsage(THREE.DynamicDrawUsage);
    this.sizeAttr.setUsage(THREE.DynamicDrawUsage);
    this.alphaAttr.setUsage(THREE.DynamicDrawUsage);
    this.rotAttr.setUsage(THREE.DynamicDrawUsage);
    this.shadeAttr.setUsage(THREE.DynamicDrawUsage);

    this.geometry.setAttribute('position', this.posAttr);
    this.geometry.setAttribute('aSize', this.sizeAttr);
    this.geometry.setAttribute('aAlpha', this.alphaAttr);
    this.geometry.setAttribute('aRotation', this.rotAttr);
    this.geometry.setAttribute('aShade', this.shadeAttr);

    this.material = new THREE.ShaderMaterial({
      uniforms: {
        uSmokeTex: { value: this.smokeTex },
        uScaleFactor: { value: 640.0 },
        uSunColor: { value: new THREE.Color(0xffffff) },
        uShadowColor: { value: new THREE.Color(0xb8c9dc) },
      },
      vertexShader: `
        #include <common>
        #include <logdepthbuf_pars_vertex>

        attribute float aSize;
        attribute float aAlpha;
        attribute float aRotation;
        attribute float aShade;

        uniform float uScaleFactor;

        varying float vAlpha;
        varying float vRotation;
        varying float vShade;
        varying float vDistFade;

        void main() {
          vAlpha = aAlpha;
          vRotation = aRotation;
          vShade = aShade;

          vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
          float dist = max(1.0, -mvPosition.z);

          // Fade gracefully at extreme distance so smoke melts into atmospheric horizon
          vDistFade = 1.0 - smoothstep(2600.0, 6200.0, dist);

          gl_Position = projectionMatrix * mvPosition;
          gl_PointSize = clamp((aSize * uScaleFactor) / dist, 1.0, 210.0);

          #include <logdepthbuf_vertex>
        }
      `,
      fragmentShader: `
        #include <common>
        #include <logdepthbuf_pars_fragment>

        uniform sampler2D uSmokeTex;
        uniform vec3 uSunColor;
        uniform vec3 uShadowColor;

        varying float vAlpha;
        varying float vRotation;
        varying float vShade;
        varying float vDistFade;

        void main() {
          #include <logdepthbuf_fragment>

          if (vAlpha <= 0.004 || vDistFade <= 0.004) discard;

          vec2 centered = gl_PointCoord - vec2(0.5);
          float c = cos(vRotation);
          float s = sin(vRotation);
          vec2 rotUv = vec2(
            centered.x * c - centered.y * s,
            centered.x * s + centered.y * c
          ) + vec2(0.5);

          vec4 tex = texture2D(uSmokeTex, rotUv);
          float alpha = tex.a * vAlpha * vDistFade;
          if (alpha < 0.006) discard;

          // Volumetric directional lighting: sunlit top-right crown, cool ambient shadow base
          float crownLight = clamp(0.58 - centered.y * 0.72 + centered.x * 0.25 + vShade, 0.0, 1.0);
          vec3 smokeColor = mix(uShadowColor, uSunColor, smoothstep(0.12, 0.88, crownLight));

          // Slight bright core scatter where smoke is densest
          smokeColor += vec3(0.04) * tex.a;

          gl_FragColor = vec4(smokeColor, clamp(alpha, 0.0, 0.86));
        }
      `,
      transparent: true,
      depthWrite: false,
      depthTest: true,
      blending: THREE.NormalBlending,
    });

    this.points = new THREE.Points(this.geometry, this.material);
    this.points.frustumCulled = false;
    this.points.renderOrder = 6;
  }

  public clear(): void {
    for (let i = 0; i < MAX_SMOKE_PUFFS; i++) {
      this.puffs[i].active = false;
      this.alphaArray[i] = 0;
      this.sizeArray[i] = 0;
      this.posArray[i * 3 + 1] = -9999;
    }
    this.prevNozzlePositions = [];
    this.wasEmitting = false;
    this.idleEmitAccum = 0;
    this.posAttr.needsUpdate = true;
    this.sizeAttr.needsUpdate = true;
    this.alphaAttr.needsUpdate = true;
  }

  public shiftOrigin(dx: number, dz: number): void {
    for (let i = 0; i < MAX_SMOKE_PUFFS; i++) {
      const p = this.puffs[i];
      if (!p.active) continue;
      p.x += dx;
      p.z += dz;
    }
    for (let i = 0; i < this.prevNozzlePositions.length; i++) {
      this.prevNozzlePositions[i].x += dx;
      this.prevNozzlePositions[i].z += dz;
    }
  }

  private spawnPuff(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    startSize: number,
    endSize: number,
    maxAge: number,
    baseAlpha: number,
    swirlAmp: number
  ): void {
    const p = this.puffs[this.cursor];
    this.cursor = (this.cursor + 1) % MAX_SMOKE_PUFFS;

    p.active = true;
    p.x = x;
    p.y = y;
    p.z = z;
    p.vx = vx;
    p.vy = vy;
    p.vz = vz;
    p.age = 0;
    p.maxAge = maxAge;
    p.startSize = startSize;
    p.endSize = endSize;
    p.rotation = Math.random() * Math.PI * 2;
    p.rotSpeed = (Math.random() - 0.5) * 1.15;
    p.baseAlpha = baseAlpha;
    p.swirlPhase = Math.random() * Math.PI * 2;
    p.swirlAmp = swirlAmp;
    p.shadeBias = (Math.random() - 0.5) * 0.18;
  }

  public update(
    dt: number,
    aircraftPos: THREE.Vector3,
    aircraftQuat: THREE.Quaternion,
    aircraftId: AircraftId,
    state: FlightState,
    smokeEnabled: boolean,
    weather: WeatherState,
    hideInsideCockpit: boolean,
    viewportHeightPx: number
  ): void {
    this.points.visible = !hideInsideCockpit;

    // Perspective scale calibration for gl_PointSize across viewport sizes
    this.material.uniforms.uScaleFactor.value = Math.max(380, viewportHeightPx * 0.88);

    // Sync smoke sun/shadow color with real time-of-day sky lighting
    const h = weather.timeOfDayHours;
    if (h >= 20.2 || h < 5.2) {
      // Night: cool moonlit silver-blue smoke
      this.material.uniforms.uSunColor.value.setHex(0x94a9c4);
      this.material.uniforms.uShadowColor.value.setHex(0x3a4a63);
    } else if ((h >= 16.8 && h < 20.2) || (h >= 5.2 && h < 8.0)) {
      // Sunset / Dawn: warm golden-apricot sunlit plume with lavender-slate undersides
      this.material.uniforms.uSunColor.value.setHex(0xffe1c2);
      this.material.uniforms.uShadowColor.value.setHex(0x8e7c96);
    } else if (weather.preset === 'thunderstorm' || weather.preset === 'rain') {
      // Overcast storm: muted misty slate-white
      this.material.uniforms.uSunColor.value.setHex(0xdce6f2);
      this.material.uniforms.uShadowColor.value.setHex(0x8496ad);
    } else {
      // Clear / Scattered day: crisp sunlit cumulus white with atmospheric sky-blue shadow
      this.material.uniforms.uSunColor.value.setHex(0xffffff);
      this.material.uniforms.uShadowColor.value.setHex(0xb4c8de);
    }

    if (dt <= 0) return;
    const stepDt = Math.min(dt, 0.08);
    this.simTime += stepDt;

    const nozzles =
      aircraftId === 'a380'
        ? A380_NOZZLES
        : aircraftId === 'concorde'
        ? CONCORDE_NOZZLES
        : NARROW_NOZZLES;
    if (this.prevAircraftId !== aircraftId || this.prevNozzlePositions.length !== nozzles.length) {
      this.prevAircraftId = aircraftId;
      this.prevNozzlePositions = nozzles.map(() => new THREE.Vector3());
      this.wasEmitting = false;
    }

    // Aircraft world axes (+Z is aft in aircraft737.ts local space)
    _rearDir.set(0, 0, 1).applyQuaternion(aircraftQuat).normalize();
    _rightDir.set(1, 0, 0).applyQuaternion(aircraftQuat).normalize();
    _upDir.set(0, 1, 0).applyQuaternion(aircraftQuat).normalize();

    // Emit realistic smoke when Airshow Smoke (X) is toggled ON
    if (smokeEnabled) {
      const isA380 = aircraftId === 'a380';
      const speedMs = Math.hypot(state.vx, state.vy, state.vz);
      const isFast = speedMs > 18;
      this.idleEmitAccum += stepDt;
      const emitIdleTick = this.idleEmitAccum >= 0.045;
      if (emitIdleTick) this.idleEmitAccum = 0;

      // Jetwash exhaust speed scales with throttle so parked/taxi smoke billows naturally backward
      const jetSpeed = 10 + ((state.n1Left + state.n1Right) * 0.5 / 100) * 26;

      for (let i = 0; i < nozzles.length; i++) {
        const spec = nozzles[i];
        // Wingtip smoke wisps only appear once rolling/flying (> 35 kt)
        if (spec.isWingtip && speedMs < 18) {
          _nozzleWorld.copy(spec.offset).applyQuaternion(aircraftQuat).add(aircraftPos);
          this.prevNozzlePositions[i].copy(_nozzleWorld);
          continue;
        }

        _nozzleWorld.copy(spec.offset).applyQuaternion(aircraftQuat).add(aircraftPos);
        const prev = this.prevNozzlePositions[i];

        if (!this.wasEmitting) {
          prev.copy(_nozzleWorld);
        }

        const segDist = prev.distanceTo(_nozzleWorld);
        // Guard against teleports (> 240m in one frame)
        const spacing = spec.isWingtip ? (isA380 ? 4.8 : 3.6) : (isA380 ? 3.2 : 2.3);
        let spawnCount = 0;

        if (segDist > 0.3 && segDist < 240) {
          spawnCount = Math.min(6, Math.max(1, Math.floor(segDist / spacing)));
        } else if (!isFast && emitIdleTick && !spec.isWingtip) {
          spawnCount = 1;
        }

        for (let s = 0; s < spawnCount; s++) {
          const t = spawnCount === 1 ? 1.0 : (s + 0.5) / spawnCount;
          _interpPos.lerpVectors(prev, _nozzleWorld, t);

          const jitterR = spec.isWingtip ? 0.35 : (isA380 ? 0.75 : 0.48);
          const jx = (Math.random() - 0.5) * jitterR;
          const jy = (Math.random() - 0.5) * jitterR;
          const jz = (Math.random() - 0.5) * jitterR;

          // Rearward jetwash + gentle wingtip vortex outward/upward curl
          const vortexKick = spec.isWingtip ? 2.4 * spec.vortexDir : 0.75 * spec.vortexDir;
          const turbX = (Math.random() - 0.5) * 3.4;
          const turbY = (Math.random() - 0.5) * 2.6 + (spec.isWingtip ? 0.4 : 0.8);
          const turbZ = (Math.random() - 0.5) * 3.4;

          const exhaustPush = spec.isWingtip ? 4.0 : jetSpeed;
          const vx = _rearDir.x * exhaustPush + _rightDir.x * vortexKick + turbX;
          const vy = _rearDir.y * exhaustPush + _upDir.y * 0.65 + turbY;
          const vz = _rearDir.z * exhaustPush + _rightDir.z * vortexKick + turbZ;

          const startSize = spec.isWingtip
            ? isA380 ? 1.6 : 1.1
            : isA380 ? 3.4 : 2.2;
          const endSize = spec.isWingtip
            ? (isA380 ? 14.5 : 10.5) * (0.85 + Math.random() * 0.35)
            : (isA380 ? 25.0 : 18.0) * (0.82 + Math.random() * 0.4);
          const maxAge = spec.isWingtip
            ? 4.8 + Math.random() * 2.0
            : 7.5 + Math.random() * 3.2;
          const baseAlpha = spec.isWingtip ? 0.28 : 0.56;
          const swirlAmp = spec.isWingtip ? 2.6 : 1.9;

          this.spawnPuff(
            _interpPos.x + jx,
            _interpPos.y + jy,
            _interpPos.z + jz,
            vx,
            vy,
            vz,
            startSize,
            endSize,
            maxAge,
            baseAlpha,
            swirlAmp
          );
        }

        prev.copy(_nozzleWorld);
      }
      this.wasEmitting = true;
    } else {
      this.wasEmitting = false;
    }

    // Wind vector from weather settings
    const windRad = (weather.windDirectionDeg * Math.PI) / 180;
    const windSpeedMs = weather.windSpeedKt * 0.514444 * 0.35;
    const windVx = Math.sin(windRad) * windSpeedMs;
    const windVz = -Math.cos(windRad) * windSpeedMs;

    // Step all active smoke puffs (billowing expansion, drag, vortex curl, organic dissipation)
    const dragFactor = Math.exp(-2.65 * stepDt);
    let anyActive = false;

    for (let i = 0; i < MAX_SMOKE_PUFFS; i++) {
      const p = this.puffs[i];
      if (!p.active) {
        this.alphaArray[i] = 0;
        continue;
      }

      p.age += stepDt;
      if (p.age >= p.maxAge) {
        p.active = false;
        this.alphaArray[i] = 0;
        this.sizeArray[i] = 0;
        this.posArray[i * 3 + 1] = -9999;
        continue;
      }

      anyActive = true;
      const life = p.age / p.maxAge;

      // Rapid air drag slows jetwash so smoke lingers realistically in the sky
      p.vx *= dragFactor;
      p.vy *= dragFactor;
      p.vz *= dragFactor;

      // Gentle atmospheric swirl + thermal buoyancy + ambient wind drift
      const swirl = Math.sin(this.simTime * 1.4 + p.swirlPhase + life * 4.0) * p.swirlAmp;
      const swirlZ = Math.cos(this.simTime * 1.15 + p.swirlPhase + life * 3.2) * p.swirlAmp;

      p.x += (p.vx + windVx + swirl * life) * stepDt;
      p.y += (p.vy + 0.55 + Math.sin(life * Math.PI) * 0.55) * stepDt;
      p.z += (p.vz + windVz + swirlZ * life) * stepDt;
      p.rotation += p.rotSpeed * stepDt * (1.0 - life * 0.45);

      // Non-linear volumetric expansion (fast initial billow, steady diffusion)
      const growthCurve = Math.pow(life, 0.62);
      const currentSize = p.startSize + (p.endSize - p.startSize) * growthCurve;

      // Realistic density envelope: rapid puff-in (0..0.06), thick core, soft wispy fade-out
      const fadeIn = Math.min(1.0, life / 0.055);
      const fadeOut = Math.pow(1.0 - life, 1.45);
      const alpha = p.baseAlpha * fadeIn * fadeOut;

      const idx3 = i * 3;
      this.posArray[idx3] = p.x;
      this.posArray[idx3 + 1] = p.y;
      this.posArray[idx3 + 2] = p.z;
      this.sizeArray[i] = currentSize;
      this.alphaArray[i] = alpha;
      this.rotArray[i] = p.rotation;
      this.shadeArray[i] = p.shadeBias;
    }

    if (anyActive || smokeEnabled) {
      this.posAttr.needsUpdate = true;
      this.sizeAttr.needsUpdate = true;
      this.alphaAttr.needsUpdate = true;
      this.rotAttr.needsUpdate = true;
      this.shadeAttr.needsUpdate = true;
    }
  }

  public dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
    this.smokeTex.dispose();
  }
}
