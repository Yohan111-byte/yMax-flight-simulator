import * as THREE from 'three';
import { CAR_CATALOG, getDefaultCarCustomization } from '../data/cars';
import { CarCustomization, CarId, CarSpec, CarState } from '../types/car';

export interface CarModelRig {
  root: THREE.Group;
  chassisGroup: THREE.Group;
  wheels: THREE.Group[];
  frontWheelPivots: THREE.Group[];
  steeringWheel: THREE.Group;
  headlightMats: THREE.MeshStandardMaterial[];
  taillightMats: THREE.MeshStandardMaterial[];
  leftIndMats: THREE.MeshStandardMaterial[];
  rightIndMats: THREE.MeshStandardMaterial[];
  landingLightMats: THREE.MeshStandardMaterial[];
  headlightSpotLeft?: THREE.SpotLight;
  headlightSpotRight?: THREE.SpotLight;
  leftDoorGroup?: THREE.Group;
  rightDoorGroup?: THREE.Group;
  leftWingGroup?: THREE.Group;
  rightWingGroup?: THREE.Group;
  leftTailFin?: THREE.Group;
  rightTailFin?: THREE.Group;
  thrusterGlowMats: THREE.MeshStandardMaterial[];
  policeLightRedMat?: THREE.MeshStandardMaterial;
  policeLightBlueMat?: THREE.MeshStandardMaterial;
  cockpitEyePos: THREE.Vector3;
  passengerEyePos: THREE.Vector3;
  cabinEyePos: THREE.Vector3;
  hoodCamPos: THREE.Vector3;
  wheelCamPos: THREE.Vector3;
  wingCamPos: THREE.Vector3;
  updateDash: (state: CarState, spec: CarSpec) => void;
  updateVisuals: (state: CarState, spec: CarSpec, dt: number) => void;
  applyCustomization: (nextCust: CarCustomization) => void;
  dispose: () => void;
}

export interface PoliceCarRig {
  root: THREE.Group;
  wheels: THREE.Group[];
  redBarMat: THREE.MeshStandardMaterial;
  blueBarMat: THREE.MeshStandardMaterial;
  update: (wheelSpin: number, sirenPhase: number) => void;
}

export interface WalkablePersonRig {
  root: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  update: (walkPhase: number, isMoving: boolean) => void;
}

// --- Cached Procedural PBR Textures (Zero 404s, high-res procedural canvas) ---
let cachedCarbonTex: THREE.CanvasTexture | null = null;
let cachedRotorTex: THREE.CanvasTexture | null = null;

function getCarbonTexture(): THREE.CanvasTexture {
  if (cachedCarbonTex) return cachedCarbonTex;
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#11151d';
    ctx.fillRect(0, 0, 64, 64);
    for (let y = 0; y < 64; y += 8) {
      for (let x = 0; x < 64; x += 8) {
        const shift = ((y / 8) % 2) * 4;
        ctx.fillStyle = '#1e2636';
        ctx.fillRect((x + shift) % 64, y, 4, 4);
        ctx.fillStyle = '#0c1017';
        ctx.fillRect((x + shift + 4) % 64, y + 4, 4, 4);
      }
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 8);
  cachedCarbonTex = tex;
  return tex;
}

function getBrakeRotorTexture(): THREE.CanvasTexture {
  if (cachedRotorTex) return cachedRotorTex;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#7c8798';
    ctx.fillRect(0, 0, 256, 256);
    const grad = ctx.createRadialGradient(128, 128, 34, 128, 128, 126);
    grad.addColorStop(0, '#334155');
    grad.addColorStop(0.32, '#94a3b8');
    grad.addColorStop(0.7, '#cbd5e1');
    grad.addColorStop(1, '#64748b');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(128, 128, 124, 0, Math.PI * 2);
    ctx.fill();
    // Cross-drilled ventilation holes
    ctx.fillStyle = '#1e293b';
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      for (let r = 64; r <= 106; r += 14) {
        ctx.beginPath();
        ctx.arc(128 + Math.cos(a + r * 0.008) * r, 128 + Math.sin(a + r * 0.008) * r, 2.4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedRotorTex = tex;
  return tex;
}

/**
 * Guarantees every triangle of a closed lofted mesh points outward from its geometric center.
 */
function ensureOutwardWinding(geometry: THREE.BufferGeometry): THREE.BufferGeometry {
  const pos = geometry.getAttribute('position');
  const index = geometry.getIndex();
  if (!pos || !index) {
    geometry.computeVertexNormals();
    return geometry;
  }

  let cx = 0;
  let cy = 0;
  let cz = 0;
  for (let i = 0; i < pos.count; i++) {
    cx += pos.getX(i);
    cy += pos.getY(i);
    cz += pos.getZ(i);
  }
  cx /= Math.max(1, pos.count);
  cy /= Math.max(1, pos.count);
  cz /= Math.max(1, pos.count);

  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const ab = new THREE.Vector3();
  const ac = new THREE.Vector3();
  const norm = new THREE.Vector3();
  const triCenter = new THREE.Vector3();

  let outwardVotes = 0;
  for (let i = 0; i < index.count; i += 3) {
    a.fromBufferAttribute(pos, index.getX(i));
    b.fromBufferAttribute(pos, index.getX(i + 1));
    c.fromBufferAttribute(pos, index.getX(i + 2));
    ab.subVectors(b, a);
    ac.subVectors(c, a);
    norm.crossVectors(ab, ac);
    triCenter.set((a.x + b.x + c.x) / 3 - cx, (a.y + b.y + c.y) / 3 - cy, (a.z + b.z + c.z) / 3 - cz);
    outwardVotes += norm.dot(triCenter) >= 0 ? 1 : -1;
  }

  if (outwardVotes < 0) {
    const arr = index.array as Uint16Array | Uint32Array;
    for (let i = 0; i < arr.length; i += 3) {
      const tmp = arr[i + 1];
      arr[i + 1] = arr[i + 2];
      arr[i + 2] = tmp;
    }
    index.needsUpdate = true;
  }

  geometry.computeVertexNormals();
  return geometry;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / Math.max(1e-5, edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function gaussian(x: number, center: number, sigma: number): number {
  const d = (x - center) / Math.max(1e-5, sigma);
  return Math.exp(-0.5 * d * d);
}

interface ModernCarProportions {
  hl: number;
  hw: number;
  gc: number;
  beltY: number;
  roofY: number;
  frontZ: number;
  rearZ: number;
  zCowl: number;
  zRoofFront: number;
  zRoofRear: number;
  zDeckRear: number;
  roofHalfW: number;
  isCyber: boolean;
  isHyper: boolean;
  isSuv: boolean;
  isPickup: boolean;
  isSemi: boolean;
  isMuscle: boolean;
}

function computeProportions(spec: CarSpec): ModernCarProportions {
  const hl = spec.lengthM * 0.5;
  const hw = spec.widthM * 0.5;
  const gc = spec.groundClearanceM;
  const frontZ = spec.wheelbaseM * 0.5;
  const rearZ = -spec.wheelbaseM * 0.5;
  const isCyber = spec.bodyStyle === 'cybertruck' || spec.bodyStyle === 'cyberfly';
  const isHyper = spec.bodyStyle === 'hypercar' || spec.bodyStyle === 'supercar';
  const isSuv = spec.bodyStyle === 'suv';
  const isPickup = spec.bodyStyle === 'pickup';
  const isSemi = spec.bodyStyle === 'semi';
  const isMuscle = spec.bodyStyle === 'muscle';

  const roofY = gc + spec.heightM;
  const beltY = isCyber
    ? gc + spec.heightM * 0.62
    : isSemi
      ? gc + 1.44
      : isPickup
        ? gc + 0.88
        : isSuv
          ? gc + spec.heightM * 0.54
          : isHyper
            ? gc + spec.heightM * 0.59
            : gc + spec.heightM * 0.55;

  const zCowl = isHyper ? hl * 0.44 : isCyber ? hl * 0.62 : isSemi ? hl * 0.7 : hl * 0.38;
  const zRoofFront = isHyper ? hl * 0.08 : isCyber ? hl * 0.06 : isSemi ? hl * 0.36 : hl * 0.08;
  const zRoofRear = isHyper
    ? -hl * 0.44
    : isCyber
      ? -hl * 0.22
      : isSuv
        ? -hl * 0.72
        : isPickup
          ? -hl * 0.16
          : isSemi
            ? -hl * 0.1
            : -hl * 0.46;
  const zDeckRear = isSuv ? -hl * 0.92 : isCyber ? -hl * 0.94 : isPickup ? -hl * 0.24 : -hl * 0.86;
  const roofHalfW = hw * (isHyper ? 0.66 : isCyber ? 0.74 : isSuv ? 0.78 : 0.73);

  return {
    hl,
    hw,
    gc,
    beltY,
    roofY,
    frontZ,
    rearZ,
    zCowl,
    zRoofFront,
    zRoofRear,
    zDeckRear,
    roofHalfW,
    isCyber,
    isHyper,
    isSuv,
    isPickup,
    isSemi,
    isMuscle,
  };
}

/**
 * Next-Gen 36-Station Sculpted Modern Automotive Body Loft.
 * Creates flowing compound-curved 2025-2027 supercar / Tesla / luxury EV bodywork with
 * aerodynamic teardrop nose, muscular fender haunches over wheel arches, pinched doors,
 * sculpted hood creases, and swept tail — completely eliminating boxy old-car geometry!
 */
function buildSculptedModernLowerBody(spec: CarSpec, p: ModernCarProportions, simpleMode: boolean): THREE.BufferGeometry {
  const numStations = simpleMode ? 18 : 36;
  const ringPts = simpleMode ? 14 : 22;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i < numStations; i++) {
    const t = i / (numStations - 1); // 0 = front nose (+hl), 1 = rear tail (-hl)
    const z = p.hl * (1 - 2 * t);

    // Smooth teardrop planform width curve (tapers gracefully at nose & tail)
    const noseTaper = Math.pow(smoothstep(0.0, 0.2, t), 0.58);
    const tailTaper = Math.pow(smoothstep(0.0, 0.18, 1 - t), 0.62);
    const basePlanform = Math.min(noseTaper, tailTaper);

    // Muscular front & rear wheel-arch haunch flares (gives real supercar / Tesla Roadster hips!)
    const frontHaunch = gaussian(z, p.frontZ, spec.wheelRadiusM * 1.45);
    const rearHaunch = gaussian(z, p.rearZ, spec.wheelRadiusM * 1.65);
    const waistPinch = gaussian(z, (p.frontZ + p.rearZ) * 0.5, spec.wheelbaseM * 0.24);

    const flareScale = p.isHyper ? 0.085 : p.isMuscle ? 0.075 : p.isCyber ? 0.025 : 0.055;
    const pinchScale = p.isHyper ? 0.075 : p.isCyber ? 0.0 : 0.032;
    const halfW =
      p.hw *
      Math.max(
        0.56,
        (0.76 + 0.24 * basePlanform) * (1 + flareScale * (frontHaunch * 0.72 + rearHaunch * 1.15) - pinchScale * waistPinch)
      );

    // Sleek sculpted beltline / hood / rear deck height profile
    let yDeck = p.beltY;
    if (p.isCyber) {
      // Cybertruck/CyberFly razor-sharp angular wedge beltline
      if (z > p.zCowl) {
        const uNose = (z - p.zCowl) / Math.max(0.1, p.hl - p.zCowl);
        yDeck = p.beltY - uNose * 0.22;
      } else {
        const uRear = (p.zCowl - z) / Math.max(0.1, p.zCowl + p.hl);
        yDeck = p.beltY + uRear * 0.14;
      }
    } else if (p.isSemi) {
      if (z > p.zCowl) {
        const uNose = (z - p.zCowl) / Math.max(0.1, p.hl - p.zCowl);
        yDeck = p.beltY - Math.pow(uNose, 1.5) * 0.42;
      } else if (z < -p.hl * 0.12) {
        yDeck = p.gc + 0.85;
      }
    } else {
      // Modern sculpted hood slope + raised haunches + sleek Kammback tail
      if (z > p.zCowl) {
        const uNose = (z - p.zCowl) / Math.max(0.1, p.hl - p.zCowl);
        const noseDrop = p.isHyper ? 0.44 : p.isSuv ? 0.28 : 0.34;
        yDeck = p.beltY - Math.pow(uNose, 1.65) * noseDrop + frontHaunch * (p.isHyper ? 0.06 : 0.03);
      } else {
        const uRear = (p.zCowl - z) / Math.max(0.1, p.zCowl + p.hl);
        yDeck = p.beltY + uRear * (p.isHyper ? 0.12 : 0.07) + rearHaunch * (p.isHyper ? 0.08 : 0.035);
      }
      // Subtle tail bevel right at trailing edge
      if (t > 0.94) {
        yDeck -= ((t - 0.94) / 0.06) * 0.04;
      }
    }

    // Lower rocker/diffuser ground-clearance rise at front splitter & rear diffuser
    const frontLift = t < 0.12 ? (1 - t / 0.12) * (p.isHyper ? 0.04 : 0.08) : 0;
    const rearLift = t > 0.86 ? ((t - 0.86) / 0.14) * (p.isHyper ? 0.09 : 0.12) : 0;
    const yBot = p.gc + frontLift + rearLift;
    const hSec = Math.max(0.14, yDeck - yBot);

    // Cross-section profile: super-smooth tumblehome & muscular shoulder crease (22 points around loop)
    // We parameterize angle around cross-section cleanly from bottom-center -> right side -> top deck -> left side -> bottom-center
    const isHoodZone = z > p.zCowl;
    const hoodPowerDome = isHoodZone && !p.isCyber ? 0.032 * smoothstep(0.06, 0.35, t) : 0;
    const shoulderCrease = p.isCyber ? 0.0 : 0.045;
    const deckInset = p.isCyber ? 0.95 : p.isHyper ? 0.86 : 0.89;

    for (let j = 0; j < ringPts; j++) {
      const f = j / ringPts; // 0 .. 1 around perimeter
      let px = 0;
      let py = yBot;

      if (f <= 0.12) {
        // Bottom right floor pan -> rocker sill
        const k = f / 0.12;
        px = halfW * 0.92 * k;
        py = yBot + Math.pow(k, 2.2) * hSec * 0.08;
      } else if (f <= 0.38) {
        // Right sculpted side body (rocker -> muscular hip/beltline shoulder)
        const k = (f - 0.12) / 0.26;
        const bulge = Math.sin(k * Math.PI);
        px = halfW * (0.92 + bulge * (0.08 + shoulderCrease) - Math.pow(k, 1.8) * (1 - deckInset));
        py = yBot + hSec * (0.08 + k * 0.92);
      } else if (f <= 0.62) {
        // Top deck (right shoulder -> hood/cabin centerline -> left shoulder)
        const k = (f - 0.38) / 0.24; // 0 = right, 0.5 = center, 1 = left
        const s = 1 - 2 * k; // +1 .. -1
        px = halfW * deckInset * s;
        // Smooth crown + subtle hood fender arches
        const crown = (1 - s * s) * (p.isCyber ? 0.015 : 0.045);
        const fenderRidge = isHoodZone ? Math.exp(-Math.pow((Math.abs(s) - 0.72) / 0.22, 2)) * hoodPowerDome : 0;
        let topY = yDeck + crown + fenderRidge;

        // CARVE OPEN 3D COCKPIT TUB INSIDE CABIN so seats, console & steering wheel are 100% visible!
        if (!simpleMode) {
          const zCabinFront = p.zCowl - 0.05;
          const zCabinBack = p.zRoofRear - 0.14;
          const inZ =
            smoothstep(zCabinBack - 0.16, zCabinBack + 0.06, z) *
            (1 - smoothstep(zCabinFront - 0.06, zCabinFront + 0.14, z));
          const inX = 1 - smoothstep(0.68, 0.92, Math.abs(s));
          const cabinCutout = inZ * inX;
          if (cabinCutout > 0.001) {
            const tubFloorY = p.gc + 0.07;
            topY = topY * (1 - cabinCutout) + tubFloorY * cabinCutout;
          }
        }
        py = topY;
      } else if (f <= 0.88) {
        // Left sculpted side body (beltline shoulder -> rocker)
        const k = 1 - (f - 0.62) / 0.26;
        const bulge = Math.sin(k * Math.PI);
        px = -halfW * (0.92 + bulge * (0.08 + shoulderCrease) - Math.pow(k, 1.8) * (1 - deckInset));
        py = yBot + hSec * (0.08 + k * 0.92);
      } else {
        // Bottom left rocker -> bottom center
        const k = 1 - (f - 0.88) / 0.12;
        px = -halfW * 0.92 * k;
        py = yBot + Math.pow(k, 2.2) * hSec * 0.08;
      }

      positions.push(px, py, z);
      uvs.push(t, f);
    }
  }

  for (let i = 0; i < numStations - 1; i++) {
    for (let j = 0; j < ringPts; j++) {
      const jNext = (j + 1) % ringPts;
      const a = i * ringPts + j;
      const b = i * ringPts + jNext;
      const c = (i + 1) * ringPts + jNext;
      const d = (i + 1) * ringPts + j;
      indices.push(a, b, d);
      indices.push(b, c, d);
    }
  }

  // Front nose cap
  const frontCenterIdx = positions.length / 3;
  positions.push(0, p.gc + (p.beltY - p.gc) * 0.35, p.hl + 0.02);
  uvs.push(0, 0.5);
  for (let j = 0; j < ringPts; j++) {
    const jNext = (j + 1) % ringPts;
    indices.push(frontCenterIdx, jNext, j);
  }

  // Rear tail cap
  const rearCenterIdx = positions.length / 3;
  const baseLast = (numStations - 1) * ringPts;
  positions.push(0, p.gc + (p.beltY - p.gc) * 0.55, -p.hl - 0.01);
  uvs.push(1, 0.5);
  for (let j = 0; j < ringPts; j++) {
    const jNext = (j + 1) % ringPts;
    indices.push(rearCenterIdx, baseLast + j, baseLast + jNext);
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  return ensureOutwardWinding(geom);
}

/**
 * Builds a smooth curved glass surface (windshield, rear fastback glass, or side window)
 * with realistic compound curvature instead of a flat 1980s trapezoidal pane!
 */
function buildCurvedGlassSurface(
  bl: THREE.Vector3,
  br: THREE.Vector3,
  tr: THREE.Vector3,
  tl: THREE.Vector3,
  bowOut: THREE.Vector3,
  segU = 8,
  segV = 5
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const pBot = new THREE.Vector3();
  const pTop = new THREE.Vector3();
  const pt = new THREE.Vector3();

  for (let iv = 0; iv <= segV; iv++) {
    const v = iv / segV;
    const archV = Math.sin(v * Math.PI);
    for (let iu = 0; iu <= segU; iu++) {
      const u = iu / segU;
      const archU = Math.sin(u * Math.PI);
      pBot.lerpVectors(bl, br, u);
      pTop.lerpVectors(tl, tr, u);
      pt.lerpVectors(pBot, pTop, v);
      // Smooth aerodynamic bubble bow along windshield/glass center
      const bowFactor = archU * (0.45 + 0.55 * archV);
      pt.addScaledVector(bowOut, bowFactor);
      positions.push(pt.x, pt.y, pt.z);
      uvs.push(u, v);
    }
  }

  const row = segU + 1;
  for (let iv = 0; iv < segV; iv++) {
    for (let iu = 0; iu < segU; iu++) {
      const a = iv * row + iu;
      const b = a + 1;
      const c = a + row + 1;
      const d = a + row;
      indices.push(a, b, d);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Curved sleek automotive pillar using TubeGeometry along a smooth CatmullRomCurve3.
 */
function createCurvedPillar(
  pStart: THREE.Vector3,
  pMid: THREE.Vector3,
  pEnd: THREE.Vector3,
  radius: number,
  mat: THREE.Material,
  tubularSegments = 10
): THREE.Mesh {
  const curve = new THREE.CatmullRomCurve3([pStart, pMid, pEnd]);
  const geo = new THREE.TubeGeometry(curve, tubularSegments, radius, 8, false);
  return new THREE.Mesh(geo, mat);
}

/**
 * Photorealistic deep-dish concave forged wheel with rounded LatheGeometry tire sidewall,
 * cross-drilled brake rotor, painted Brembo caliper, and multi-spoke sculpted alloy rim.
 */
function createPhotorealWheel(
  radius: number,
  width: number,
  style: CarCustomization['wheelStyle'],
  accentHex: string,
  simpleMode = false
): THREE.Group {
  const g = new THREE.Group();

  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x161920,
    roughness: 0.78,
    metalness: 0.08,
  });
  const rimMat = new THREE.MeshPhysicalMaterial({
    color: style === 'cyber' ? 0x1d2432 : style === 'forged' ? 0x2a3140 : 0xdbe4ef,
    roughness: style === 'cyber' ? 0.3 : 0.15,
    metalness: 0.92,
    clearcoat: 0.85,
  });
  const barrelMat = new THREE.MeshStandardMaterial({
    color: 0x0b0e14,
    roughness: 0.45,
    metalness: 0.7,
  });
  const rotorMat = new THREE.MeshStandardMaterial({
    map: getBrakeRotorTexture(),
    roughness: 0.32,
    metalness: 0.88,
  });
  const caliperMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(accentHex === '#111827' || accentHex === '#f8fafc' ? '#dc2626' : accentHex),
    roughness: 0.2,
    metalness: 0.45,
    clearcoat: 1.0,
  });

  const rimR = radius * 0.73;
  const hw = width * 0.5;

  // Rounded low-profile Michelin-style tire via LatheGeometry (axis Y -> rotated to X!)
  const tirePts = [
    new THREE.Vector2(rimR * 0.98, -hw * 0.86),
    new THREE.Vector2(radius * 0.91, -hw),
    new THREE.Vector2(radius, -hw * 0.78),
    new THREE.Vector2(radius * 1.005, 0),
    new THREE.Vector2(radius, hw * 0.78),
    new THREE.Vector2(radius * 0.91, hw),
    new THREE.Vector2(rimR * 0.98, hw * 0.86),
  ];
  const tireGeo = new THREE.LatheGeometry(tirePts, simpleMode ? 18 : 30);
  tireGeo.rotateZ(Math.PI / 2);
  const tireMesh = new THREE.Mesh(tireGeo, tireMat);
  tireMesh.castShadow = !simpleMode;
  g.add(tireMesh);

  // Inner dark wheel barrel
  const barrelGeo = new THREE.CylinderGeometry(rimR, rimR, width * 0.82, simpleMode ? 14 : 24, 1, true);
  barrelGeo.rotateZ(Math.PI / 2);
  const barrel = new THREE.Mesh(barrelGeo, barrelMat);
  g.add(barrel);

  // Outer machined alloy lip ring on both faces
  const lipGeo = new THREE.TorusGeometry(rimR, radius * 0.036, 10, simpleMode ? 16 : 28);
  lipGeo.rotateY(Math.PI / 2);
  const lipOut = new THREE.Mesh(lipGeo, rimMat);
  lipOut.position.x = hw * 0.84;
  g.add(lipOut);
  const lipIn = lipOut.clone();
  lipIn.position.x = -hw * 0.84;
  g.add(lipIn);

  // Cross-drilled brake disc & 6-piston Brembo caliper
  if (!simpleMode) {
    const rotorGeo = new THREE.CylinderGeometry(rimR * 0.78, rimR * 0.78, 0.026, 22);
    rotorGeo.rotateZ(Math.PI / 2);
    const rotor = new THREE.Mesh(rotorGeo, rotorMat);
    rotor.position.x = hw * 0.18;
    g.add(rotor);

    const caliper = new THREE.Mesh(
      new THREE.CapsuleGeometry(rimR * 0.14, rimR * 0.34, 4, 8),
      caliperMat
    );
    caliper.position.set(hw * 0.24, rimR * 0.32, -rimR * 0.56);
    caliper.rotation.x = 0.55;
    g.add(caliper);
  }

  // Deep-dish concave Y-spokes (clearly visible rotation!)
  const spokePairs = style === 'forged' ? 5 : style === 'cyber' ? 7 : style === 'turbine' ? 6 : 5;
  for (let i = 0; i < spokePairs; i++) {
    const baseAngle = (i / spokePairs) * Math.PI * 2;
    const branches = style === 'cyber' ? [0] : [-0.14, 0.14];
    for (const offset of branches) {
      const a = baseAngle + offset;
      const spokeLen = rimR * 0.86;
      const spGeo = new THREE.BoxGeometry(0.024, spokeLen, style === 'cyber' ? 0.052 : 0.024);
      const spOut = new THREE.Mesh(spGeo, rimMat);
      // Slight concave dish toward center hub
      spOut.position.set(
        hw * 0.72,
        Math.cos(a) * spokeLen * 0.48,
        Math.sin(a) * spokeLen * 0.48
      );
      spOut.rotation.x = a;
      spOut.rotation.z = -0.11;
      g.add(spOut);

      const spIn = new THREE.Mesh(spGeo, rimMat);
      spIn.position.set(
        -hw * 0.72,
        Math.cos(a) * spokeLen * 0.48,
        Math.sin(a) * spokeLen * 0.48
      );
      spIn.rotation.x = a;
      spIn.rotation.z = 0.11;
      g.add(spIn);
    }
  }

  // Center lock hubcap with metallic ring
  const hubGeo = new THREE.CylinderGeometry(radius * 0.16, radius * 0.18, width * 0.88, 16);
  hubGeo.rotateZ(Math.PI / 2);
  const hub = new THREE.Mesh(hubGeo, rimMat);
  g.add(hub);

  return g;
}

function createLicensePlateTexture(text: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, 256, 128);
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 5;
    ctx.strokeRect(5, 5, 246, 118);
    ctx.fillStyle = '#38bdf8';
    ctx.font = 'bold 14px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('CALIFORNIA • ZERO EMISSION', 128, 28);
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 48px monospace';
    ctx.fillText((text || 'YMAX EV').slice(0, 8), 128, 92);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createCarRig(
  carId: CarId,
  customization?: CarCustomization,
  options?: { isTrafficBot?: boolean; isPoliceInterceptor?: boolean }
): CarModelRig {
  const spec = CAR_CATALOG[carId] || CAR_CATALOG.tesla_model_3;
  const cust = customization || getDefaultCarCustomization(carId);
  const isSimple = Boolean(options?.isTrafficBot);
  const isPolice = Boolean(options?.isPoliceInterceptor);

  const root = new THREE.Group();
  const chassisGroup = new THREE.Group();
  root.add(chassisGroup);

  const p = computeProportions(spec);
  const { hl, hw, gc, beltY, roofY, frontZ, rearZ, zCowl, zRoofFront, zRoofRear, zDeckRear, roofHalfW } = p;

  // --- Photorealistic Automotive PBR Materials ---
  const bodyPaintColor = isPolice ? '#0f172a' : cust.paintColor || spec.defaultColor;
  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(bodyPaintColor),
    metalness: isPolice ? 0.58 : p.isCyber ? 0.92 : Math.max(0.55, spec.metalness),
    roughness: isPolice ? 0.16 : p.isCyber ? 0.2 : Math.min(0.2, spec.roughness),
    clearcoat: p.isCyber ? 0.35 : 1.0,
    clearcoatRoughness: 0.05,
    envMapIntensity: 1.35,
    side: THREE.FrontSide,
  });

  const whiteDoorMat = new THREE.MeshPhysicalMaterial({
    color: 0xf8fafc,
    metalness: 0.35,
    roughness: 0.14,
    clearcoat: 1.0,
  });

  const carbonMat = new THREE.MeshPhysicalMaterial({
    color: 0x161c26,
    map: getCarbonTexture(),
    roughness: 0.28,
    metalness: 0.35,
    clearcoat: 0.85,
  });

  const pianoBlackMat = new THREE.MeshPhysicalMaterial({
    color: 0x090c12,
    roughness: 0.12,
    metalness: 0.3,
    clearcoat: 1.0,
  });

  const chromeMat = new THREE.MeshPhysicalMaterial({
    color: 0xe2e8f0,
    roughness: 0.12,
    metalness: 0.96,
    clearcoat: 0.5,
  });

  // Crystal-clear modern automotive glass (glossy from outside, transparent from inside!)
  const glassOpacity = isSimple ? 0.34 : Math.max(0.16, Math.min(0.28, (cust.windowTint ?? 0.22) * 0.82));
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x18304d,
    roughness: 0.03,
    metalness: 0.1,
    clearcoat: 1.0,
    clearcoatRoughness: 0.03,
    transparent: true,
    opacity: glassOpacity,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const panoramicRoofGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0x0b1628,
    roughness: 0.04,
    metalness: 0.18,
    clearcoat: 1.0,
    transparent: true,
    opacity: isSimple ? 0.82 : 0.42,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const interiorColorMap: Record<CarCustomization['interiorTrim'], number> = {
    obsidian: 0x151a24,
    'pearl-white': 0xe6ecf2,
    'cyber-slate': 0x263245,
    'saddle-tan': 0x7a4726,
  };
  const interiorMat = new THREE.MeshStandardMaterial({
    color: interiorColorMap[cust.interiorTrim] ?? 0x151a24,
    roughness: 0.68,
    metalness: 0.12,
  });
  const dashMat = new THREE.MeshStandardMaterial({
    color: 0x0e131d,
    roughness: 0.55,
    metalness: 0.22,
  });

  // 1. SCULPTED 36-STATION MODERN COMPOUND-CURVED LOWER BODY
  const lowerBodyGeo = buildSculptedModernLowerBody(spec, p, isSimple);
  const lowerBodyMesh = new THREE.Mesh(lowerBodyGeo, bodyMat);
  lowerBodyMesh.castShadow = !isSimple;
  lowerBodyMesh.receiveShadow = !isSimple;
  chassisGroup.add(lowerBodyMesh);

  // Dark Recessed Wheel-Well Arch Liners (tucks wheels inside real sculpted fender openings!)
  const r = spec.wheelRadiusM;
  const wheelW = Math.min(0.36, Math.max(0.24, spec.widthM * 0.155));
  const wellMat = new THREE.MeshStandardMaterial({ color: 0x05070b, roughness: 0.92, metalness: 0.05 });
  const wellPositions = [
    { x: -hw * 0.84, z: frontZ },
    { x: hw * 0.84, z: frontZ },
    { x: -hw * 0.84, z: rearZ },
    { x: hw * 0.84, z: rearZ },
  ];
  for (const wp of wellPositions) {
    const wellGeo = new THREE.CylinderGeometry(r * 1.11, r * 1.11, wheelW * 1.12, 16, 1, false, 0, Math.PI);
    wellGeo.rotateZ(Math.PI / 2);
    const well = new THREE.Mesh(wellGeo, wellMat);
    well.position.set(wp.x, r * 1.02, wp.z);
    chassisGroup.add(well);

    // Sleek gloss-black / carbon fender arch trim lip
    if (!isSimple) {
      const archLipGeo = new THREE.TorusGeometry(r * 1.12, 0.024, 8, 18, Math.PI);
      archLipGeo.rotateY(Math.PI / 2);
      const archLip = new THREE.Mesh(archLipGeo, p.isSuv || p.isPickup ? carbonMat : pianoBlackMat);
      archLip.position.set(wp.x > 0 ? hw * 0.97 : -hw * 0.97, r * 1.02, wp.z);
      chassisGroup.add(archLip);
    }
  }

  // Police white side doors overlay
  if (isPolice) {
    const doorBand = new THREE.Mesh(
      new THREE.BoxGeometry(spec.widthM + 0.02, spec.heightM * 0.34, spec.lengthM * 0.38),
      whiteDoorMat
    );
    doorBand.position.set(0, gc + spec.heightM * 0.32, 0.02);
    chassisGroup.add(doorBand);
  }

  // Sculpted Carbon-Fiber Front Splitter, Side Aero Skirts & Multi-Fin Rear Diffuser
  const splitter = new THREE.Mesh(
    new THREE.BoxGeometry(spec.widthM * 0.92, 0.036, 0.36),
    carbonMat
  );
  splitter.position.set(0, gc + 0.038, hl - 0.14);
  chassisGroup.add(splitter);

  // Side aero blades along lower rocker sills
  for (const sx of [-1, 1] as const) {
    const skirt = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 0.055, spec.wheelbaseM * 0.72),
      carbonMat
    );
    skirt.position.set(sx * (hw * 0.96), gc + 0.055, 0);
    chassisGroup.add(skirt);
  }

  // Sculpted Rear Diffuser with Vertical Aero Fins
  const diffuser = new THREE.Mesh(
    new THREE.BoxGeometry(spec.widthM * 0.86, 0.15, 0.28),
    carbonMat
  );
  diffuser.position.set(0, gc + 0.12, -hl + 0.09);
  chassisGroup.add(diffuser);
  if (!isSimple) {
    for (const fx of [-0.52, -0.26, 0, 0.26, 0.52]) {
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.14, 0.32), pianoBlackMat);
      fin.position.set(fx * (hw * 0.95), gc + 0.12, -hl + 0.06);
      chassisGroup.add(fin);
    }
  }

  // Quad Titanium Exhausts for non-Tesla/non-EV exotics
  const isPureEv =
    spec.brand === 'Tesla' ||
    spec.brand === 'Rimac' ||
    spec.brand === 'Lucid' ||
    spec.brand === 'Rivian' ||
    spec.id.includes('taycan') ||
    spec.id.includes('etron');
  if (!isPureEv && !isSimple) {
    const exhaustXs = p.isHyper ? [-0.26, -0.1, 0.1, 0.26] : [-hw * 0.62, -hw * 0.48, hw * 0.48, hw * 0.62];
    for (const ex of exhaustXs) {
      const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.048, 0.14, 14), chromeMat);
      tip.rotation.x = Math.PI / 2;
      tip.position.set(ex, gc + 0.15, -hl - 0.02);
      chassisGroup.add(tip);
    }
  }

  // Front Sculpted Lower Air Intake Grille
  const frontIntake = new THREE.Mesh(
    new THREE.BoxGeometry(spec.widthM * (p.isHyper ? 0.72 : 0.64), p.isSuv || p.isPickup ? 0.24 : 0.16, 0.08),
    pianoBlackMat
  );
  frontIntake.position.set(0, gc + (p.isSuv || p.isPickup ? 0.26 : 0.18), hl - 0.03);
  chassisGroup.add(frontIntake);

  // Side sculpted air intake scoops on supercars/hypercars
  if (p.isHyper && !isSimple) {
    for (const sx of [-1, 1] as const) {
      const scoop = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.28, 0.62), pianoBlackMat);
      scoop.position.set(sx * (hw * 0.93), gc + 0.42, rearZ + 0.68);
      scoop.rotation.y = sx * 0.16;
      chassisGroup.add(scoop);
    }
  }

  // 2. CURVED PANORAMIC GREENHOUSE (CURVED WINDSHIELD, ROOF GLASS, FASTBACK REAR, FRAMELESS SIDE GLASS)
  const beltW = hw * (p.isCyber ? 0.93 : 0.87);
  const roofFrontW = roofHalfW * 0.94;
  const roofRearW = roofHalfW * (p.isHyper ? 0.86 : 0.94);

  const aBotL = new THREE.Vector3(-beltW * 0.96, beltY, zCowl);
  const aBotR = new THREE.Vector3(beltW * 0.96, beltY, zCowl);
  const aTopL = new THREE.Vector3(-roofFrontW, roofY, zRoofFront);
  const aTopR = new THREE.Vector3(roofFrontW, roofY, zRoofFront);

  const cTopL = new THREE.Vector3(-roofRearW, roofY - (p.isCyber ? 0.04 : 0.025), zRoofRear);
  const cTopR = new THREE.Vector3(roofRearW, roofY - (p.isCyber ? 0.04 : 0.025), zRoofRear);
  const cBotL = new THREE.Vector3(-beltW * 0.94, beltY + 0.05, zDeckRear);
  const cBotR = new THREE.Vector3(beltW * 0.94, beltY + 0.05, zDeckRear);

  const bZ = (zRoofFront + zRoofRear) * 0.52;
  const bBotL = new THREE.Vector3(-beltW, beltY + 0.02, bZ);
  const bBotR = new THREE.Vector3(beltW, beltY + 0.02, bZ);
  const bTopL = new THREE.Vector3(-roofHalfW * 0.96, roofY, bZ);
  const bTopR = new THREE.Vector3(roofHalfW * 0.96, roofY, bZ);

  // Curved Sleek Roof Arch (panoramic tinted glass center + painted side roof rails)
  const roofPanelMat = p.isCyber ? bodyMat : panoramicRoofGlassMat;
  const roofGeo = buildCurvedGlassSurface(
    aTopL,
    aTopR,
    cTopR,
    cTopL,
    new THREE.Vector3(0, p.isCyber ? 0.01 : 0.055, 0),
    isSimple ? 4 : 8,
    isSimple ? 3 : 6
  );
  const roofPanel = new THREE.Mesh(roofGeo, roofPanelMat);
  chassisGroup.add(roofPanel);

  // Smooth Curved Pillars (TubeGeometry along CatmullRomCurve3 — zero harsh box sticks!)
  const pillarMat = p.isCyber ? bodyMat : pianoBlackMat;
  const railMat = p.isCyber || p.isSuv ? bodyMat : pianoBlackMat;
  const pRad = p.isCyber ? 0.042 : 0.032;

  const midAL = aBotL.clone().lerp(aTopL, 0.5).add(new THREE.Vector3(-0.02, 0.045, 0.04));
  const midAR = aBotR.clone().lerp(aTopR, 0.5).add(new THREE.Vector3(0.02, 0.045, 0.04));
  const midCL = cBotL.clone().lerp(cTopL, 0.5).add(new THREE.Vector3(-0.025, 0.05, -0.03));
  const midCR = cBotR.clone().lerp(cTopR, 0.5).add(new THREE.Vector3(0.025, 0.05, -0.03));
  const midRailL = aTopL.clone().lerp(cTopL, 0.5).add(new THREE.Vector3(-0.015, 0.035, 0));
  const midRailR = aTopR.clone().lerp(cTopR, 0.5).add(new THREE.Vector3(0.015, 0.035, 0));

  chassisGroup.add(createCurvedPillar(aBotL, midAL, aTopL, pRad, pillarMat));
  chassisGroup.add(createCurvedPillar(aBotR, midAR, aTopR, pRad, pillarMat));
  chassisGroup.add(createCurvedPillar(cBotL, midCL, cTopL, pRad * 1.15, railMat));
  chassisGroup.add(createCurvedPillar(cBotR, midCR, cTopR, pRad * 1.15, railMat));
  chassisGroup.add(createCurvedPillar(aTopL, midRailL, cTopL, pRad * 0.95, railMat));
  chassisGroup.add(createCurvedPillar(aTopR, midRailR, cTopR, pRad * 0.95, railMat));

  // Slim B-Pillars
  if (!p.isHyper) {
    chassisGroup.add(createCurvedPillar(bBotL, bBotL.clone().lerp(bTopL, 0.5), bTopL, 0.022, pianoBlackMat, 5));
    chassisGroup.add(createCurvedPillar(bBotR, bBotR.clone().lerp(bTopR, 0.5), bTopR, 0.022, pianoBlackMat, 5));
  }

  // CURVED WRAPAROUND FRONT WINDSHIELD
  const windshieldGeo = buildCurvedGlassSurface(
    aBotL,
    aBotR,
    aTopR,
    aTopL,
    new THREE.Vector3(0, 0.04, p.isCyber ? 0.01 : 0.11),
    isSimple ? 4 : 10,
    isSimple ? 3 : 6
  );
  const windshield = new THREE.Mesh(windshieldGeo, glassMat);
  windshield.renderOrder = 3;
  chassisGroup.add(windshield);

  // CURVED FASTBACK REAR WINDOW
  const rearWinGeo = buildCurvedGlassSurface(
    cBotR,
    cBotL,
    cTopL,
    cTopR,
    new THREE.Vector3(0, 0.035, p.isCyber ? -0.01 : -0.08),
    isSimple ? 4 : 8,
    isSimple ? 3 : 5
  );
  const rearWin = new THREE.Mesh(rearWinGeo, glassMat);
  rearWin.renderOrder = 3;
  chassisGroup.add(rearWin);

  // CURVED FRAMELESS LEFT & RIGHT SIDE WINDOWS
  const leftSideWinGeo = buildCurvedGlassSurface(
    cBotL,
    aBotL,
    aTopL,
    cTopL,
    new THREE.Vector3(-0.04, 0.02, 0),
    isSimple ? 4 : 8,
    3
  );
  const rightSideWinGeo = buildCurvedGlassSurface(
    aBotR,
    cBotR,
    cTopR,
    aTopR,
    new THREE.Vector3(0.04, 0.02, 0),
    isSimple ? 4 : 8,
    3
  );
  const leftSideWin = new THREE.Mesh(leftSideWinGeo, glassMat);
  const rightSideWin = new THREE.Mesh(rightSideWinGeo, glassMat);
  leftSideWin.renderOrder = 3;
  rightSideWin.renderOrder = 3;
  chassisGroup.add(leftSideWin, rightSideWin);

  // Sculpted Aerodynamic Wing Mirrors + Flush Door Handles
  if (!isSimple) {
    for (const sx of [-1, 1] as const) {
      const stalk = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.024, 0.04), pianoBlackMat);
      stalk.position.set(sx * (beltW + 0.03), beltY + 0.04, zCowl - 0.16);
      stalk.rotation.z = sx * 0.25;
      chassisGroup.add(stalk);

      const mirrorCap = new THREE.Mesh(
        new THREE.SphereGeometry(0.072, 12, 10),
        p.isHyper ? carbonMat : bodyMat
      );
      mirrorCap.scale.set(1.35, 0.65, 0.95);
      mirrorCap.position.set(sx * (beltW + 0.12), beltY + 0.075, zCowl - 0.18);
      chassisGroup.add(mirrorCap);

      // Flush pop-out door handle
      const handle = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.024, 0.16), chromeMat);
      handle.position.set(sx * (hw * 0.975), beltY - 0.09, bZ + 0.12);
      chassisGroup.add(handle);
    }
  }

  // Police Interceptor Low-Profile Aerodynamic LED Lightbar
  let policeLightRedMat: THREE.MeshStandardMaterial | undefined;
  let policeLightBlueMat: THREE.MeshStandardMaterial | undefined;
  if (isPolice) {
    const barZ = (zRoofFront + zRoofRear) * 0.45;
    const base = new THREE.Mesh(new THREE.BoxGeometry(roofHalfW * 1.48, 0.045, 0.22), pianoBlackMat);
    base.position.set(0, roofY + 0.06, barZ);
    chassisGroup.add(base);

    policeLightRedMat = new THREE.MeshStandardMaterial({
      color: 0xff2244,
      emissive: 0xff1133,
      emissiveIntensity: 3.4,
      roughness: 0.12,
    });
    policeLightBlueMat = new THREE.MeshStandardMaterial({
      color: 0x2288ff,
      emissive: 0x1166ff,
      emissiveIntensity: 3.4,
      roughness: 0.12,
    });

    const redPod = new THREE.Mesh(new THREE.BoxGeometry(roofHalfW * 0.68, 0.08, 0.2), policeLightRedMat);
    redPod.position.set(-roofHalfW * 0.36, roofY + 0.1, barZ);
    const bluePod = new THREE.Mesh(new THREE.BoxGeometry(roofHalfW * 0.68, 0.08, 0.2), policeLightBlueMat);
    bluePod.position.set(roofHalfW * 0.36, roofY + 0.1, barZ);
    chassisGroup.add(redPod, bluePod);
  }

  // Sculpted Swan-Neck / Active Carbon Rear Aero Wing
  if (spec.hasRearWing && !p.isCyber) {
    const wingY = beltY + (p.isHyper ? 0.3 : 0.22);
    const wingZ = -hl + 0.2;
    const blade = new THREE.Mesh(new THREE.BoxGeometry(spec.widthM * 0.92, 0.034, 0.28), carbonMat);
    blade.position.set(0, wingY, wingZ);
    blade.rotation.x = 0.09;
    chassisGroup.add(blade);
    for (const sx of [-1, 1] as const) {
      const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.26, 0.14), pianoBlackMat);
      pylon.position.set(sx * (hw * 0.44), wingY - 0.12, wingZ + 0.04);
      chassisGroup.add(pylon);
      const endplate = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.16, 0.32), carbonMat);
      endplate.position.set(sx * (hw * 0.91), wingY + 0.01, wingZ);
      chassisGroup.add(endplate);
    }
  }

  // 3. ULTRA-MODERN 2025-2026 INTERIOR & 1:1 PERFECT CIRCULAR SPORT STEERING WHEEL
  const steeringWheel = new THREE.Group();
  const dashCanvas = document.createElement('canvas');
  dashCanvas.width = 512;
  dashCanvas.height = 256;
  const dashCtx = dashCanvas.getContext('2d');
  const dashTex = new THREE.CanvasTexture(dashCanvas);
  dashTex.colorSpace = THREE.SRGBColorSpace;

  const cabinFloorY = gc + 0.14;
  const seatOffsetX = Math.min(0.46, hw * 0.46);
  const driverX = p.isSemi ? 0 : -seatOffsetX;
  const seatZ = (zRoofFront + zRoofRear) * 0.46;
  const dashZ = zCowl - 0.2;

  if (!isSimple) {
    // Cabin floor & sculpted center console
    const floor = new THREE.Mesh(
      new THREE.BoxGeometry(spec.widthM * 0.78, 0.05, Math.abs(zCowl - zDeckRear) * 0.84),
      dashMat
    );
    floor.position.set(0, cabinFloorY, seatZ);
    chassisGroup.add(floor);

    const consoleMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.34, Math.abs(zCowl - zDeckRear) * 0.64),
      carbonMat
    );
    consoleMesh.position.set(0, cabinFloorY + 0.19, seatZ + 0.08);
    chassisGroup.add(consoleMesh);

    // Sculpted modern minimalist dashboard + carbon trim blade
    const dash = new THREE.Mesh(new THREE.BoxGeometry(beltW * 1.82, 0.24, 0.44), dashMat);
    dash.position.set(0, beltY - 0.06, dashZ);
    chassisGroup.add(dash);

    const dashTrim = new THREE.Mesh(new THREE.BoxGeometry(beltW * 1.78, 0.032, 0.06), carbonMat);
    dashTrim.position.set(0, beltY - 0.01, dashZ - 0.21);
    chassisGroup.add(dashTrim);

    // Floating Widescreen Tesla/Supercar Infotainment Display
    const screenMat = new THREE.MeshBasicMaterial({ map: dashTex });
    const screenFrame = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.23, 0.025), pianoBlackMat);
    screenFrame.position.set(0, beltY - 0.02, dashZ - 0.22);
    screenFrame.rotation.x = -0.14;
    chassisGroup.add(screenFrame);

    const screenMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.39, 0.2), screenMat);
    screenMesh.position.set(0, beltY - 0.02, dashZ - 0.235);
    screenMesh.rotation.y = Math.PI;
    screenMesh.rotation.x = 0.14;
    chassisGroup.add(screenMesh);

    // Bolstered Modern Sports Bucket Seats
    const seatXs = p.isSemi ? [0] : [-seatOffsetX, seatOffsetX];
    for (const sx of seatXs) {
      const cushion = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.11, 0.5), interiorMat);
      cushion.position.set(sx, cabinFloorY + 0.16, seatZ + 0.04);
      chassisGroup.add(cushion);

      const backrest = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.56, 0.1), interiorMat);
      backrest.position.set(sx, cabinFloorY + 0.44, seatZ - 0.22);
      backrest.rotation.x = -0.22;
      chassisGroup.add(backrest);

      // Side bolsters
      for (const bx of [-0.23, 0.23]) {
        const bolster = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.46, 0.15), interiorMat);
        bolster.position.set(sx + bx, cabinFloorY + 0.42, seatZ - 0.16);
        bolster.rotation.x = -0.22;
        chassisGroup.add(bolster);
      }

      const headrest = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.19, 0.08), interiorMat);
      headrest.position.set(sx, cabinFloorY + 0.78, seatZ - 0.29);
      chassisGroup.add(headrest);
    }

    // 1:1 PERFECT CIRCULAR SPORT STEERING WHEEL (Never oval!)
    steeringWheel.position.set(driverX, beltY - 0.04, dashZ - 0.24);
    steeringWheel.rotation.x = 0.3;

    const rimLeatherMat = new THREE.MeshStandardMaterial({ color: 0x161b24, roughness: 0.45, metalness: 0.2 });
    const wheelRim = new THREE.Mesh(new THREE.TorusGeometry(0.162, 0.018, 16, 40), rimLeatherMat);
    steeringWheel.add(wheelRim);

    // Red 12-o'clock motorsport centering stripe
    const topMarker = new THREE.Mesh(
      new THREE.TorusGeometry(0.162, 0.02, 10, 8, 0.22),
      new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.35 })
    );
    topMarker.rotation.z = Math.PI / 2 - 0.11;
    steeringWheel.add(topMarker);

    // Metallic 3-spoke core + airbag hub + paddle shifters
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.056, 0.036, 22), dashMat);
    hub.rotation.x = Math.PI / 2;
    steeringWheel.add(hub);

    const spokeH = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.024, 0.016), chromeMat);
    const spokeV = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.14, 0.016), chromeMat);
    spokeV.position.set(0, -0.075, 0);
    steeringWheel.add(spokeH, spokeV);

    // Steering column
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.042, 0.24, 14), dashMat);
    col.rotation.x = Math.PI / 2;
    col.position.set(driverX, beltY - 0.07, dashZ - 0.12);
    chassisGroup.add(col);
    chassisGroup.add(steeringWheel);
  }

  // 4. 2025-2027 RAZOR-SHARP MATRIX LED HEADLIGHTS & FULL-WIDTH OLED REAR LIGHT BAR
  const headlightMats: THREE.MeshStandardMaterial[] = [];
  const taillightMats: THREE.MeshStandardMaterial[] = [];
  const leftIndMats: THREE.MeshStandardMaterial[] = [];
  const rightIndMats: THREE.MeshStandardMaterial[] = [];
  const landingLightMats: THREE.MeshStandardMaterial[] = [];

  const hlMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    emissive: 0xe0f2fe,
    emissiveIntensity: 2.8,
    roughness: 0.05,
  });
  const tlMat = new THREE.MeshStandardMaterial({
    color: 0xff1e2d,
    emissive: 0xff1122,
    emissiveIntensity: 1.8,
    roughness: 0.08,
  });
  const leftIndMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xf59e0b,
    emissiveIntensity: 0,
  });
  const rightIndMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xf59e0b,
    emissiveIntensity: 0,
  });
  headlightMats.push(hlMat);
  taillightMats.push(tlMat);
  leftIndMats.push(leftIndMat);
  rightIndMats.push(rightIndMat);

  const hlY = p.isCyber ? beltY - 0.12 : gc + (p.isHyper ? 0.34 : p.isSuv ? 0.56 : 0.44);
  if (p.isCyber || spec.brand === 'Rivian' || spec.brand === 'Lucid') {
    // Full-width futuristic front DRL lightbar
    const bar = new THREE.Mesh(new THREE.BoxGeometry(spec.widthM * 0.84, 0.045, 0.06), hlMat);
    bar.position.set(0, hlY, hl - 0.02);
    chassisGroup.add(bar);
  } else {
    // Recessed dark matrix housings + razor-sharp swept LED DRL blades
    for (const sx of [-1, 1] as const) {
      const bucket = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.09, 0.14), pianoBlackMat);
      bucket.position.set(sx * (hw * 0.62), hlY, hl - 0.12);
      bucket.rotation.y = sx * -0.28;
      chassisGroup.add(bucket);

      const drlBlade = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.032, 0.08), hlMat);
      drlBlade.position.set(sx * (hw * 0.63), hlY + 0.015, hl - 0.07);
      drlBlade.rotation.y = sx * -0.28;
      chassisGroup.add(drlBlade);
    }
  }

  // Full-width modern OLED rear taillight signature bar
  const tlY = beltY - (p.isHyper ? 0.06 : 0.08);
  const rearHousing = new THREE.Mesh(new THREE.BoxGeometry(spec.widthM * 0.86, 0.095, 0.07), pianoBlackMat);
  rearHousing.position.set(0, tlY, -hl + 0.04);
  chassisGroup.add(rearHousing);

  const rearOledBar = new THREE.Mesh(new THREE.BoxGeometry(spec.widthM * 0.82, 0.036, 0.06), tlMat);
  rearOledBar.position.set(0, tlY, -hl + 0.015);
  chassisGroup.add(rearOledBar);

  // Turn indicator blades
  for (const sx of [-1, 1] as const) {
    const indM = sx < 0 ? leftIndMat : rightIndMat;
    const indFront = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.028, 0.05), indM);
    indFront.position.set(sx * (hw * 0.82), hlY - 0.05, hl - 0.14);
    const indRear = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.028, 0.05), indM);
    indRear.position.set(sx * (hw * 0.74), tlY - 0.045, -hl + 0.02);
    chassisGroup.add(indFront, indRear);
  }

  // Rear Modern Illuminated License Plate
  if (!isSimple) {
    const plateTex = createLicensePlateTexture(cust.plateText);
    const plate = new THREE.Mesh(
      new THREE.PlaneGeometry(0.36, 0.17),
      new THREE.MeshBasicMaterial({ map: plateTex })
    );
    plate.position.set(0, gc + 0.34, -hl - 0.008);
    plate.rotation.y = Math.PI;
    chassisGroup.add(plate);
  }

  // 5. FOUR DEEP-DISH PHOTOREALISTIC FORGED WHEELS (6 FOR SEMI)
  const wheels: THREE.Group[] = [];
  const frontWheelPivots: THREE.Group[] = [];
  const trackHalf = hw - wheelW * 0.34;

  const wheelPositions: Array<{ x: number; z: number; isFront: boolean }> = [
    { x: -trackHalf, z: frontZ, isFront: true },
    { x: trackHalf, z: frontZ, isFront: true },
    { x: -trackHalf, z: rearZ, isFront: false },
    { x: trackHalf, z: rearZ, isFront: false },
  ];
  if (p.isSemi) {
    wheelPositions.push(
      { x: -trackHalf, z: rearZ - 1.25, isFront: false },
      { x: trackHalf, z: rearZ - 1.25, isFront: false }
    );
  }

  for (const wp of wheelPositions) {
    const wheelMesh = createPhotorealWheel(r, wheelW, cust.wheelStyle, spec.accentColor, isSimple);
    if (wp.isFront) {
      const pivot = new THREE.Group();
      pivot.position.set(wp.x, r, wp.z);
      pivot.add(wheelMesh);
      root.add(pivot);
      frontWheelPivots.push(pivot);
    } else {
      wheelMesh.position.set(wp.x, r, wp.z);
      root.add(wheelMesh);
    }
    wheels.push(wheelMesh);
  }

  // 6. CYBERFLY RETRACTABLE AERO WINGS, V-TAIL FINS & PLASMA THRUSTERS
  let leftWingGroup: THREE.Group | undefined;
  let rightWingGroup: THREE.Group | undefined;
  let leftTailFin: THREE.Group | undefined;
  let rightTailFin: THREE.Group | undefined;
  const thrusterGlowMats: THREE.MeshStandardMaterial[] = [];

  if (spec.canFly) {
    const wingMat = new THREE.MeshPhysicalMaterial({
      color: 0xd0d8e0,
      metalness: 0.92,
      roughness: 0.16,
      clearcoat: 0.5,
    });
    const cyanGlowMat = new THREE.MeshStandardMaterial({
      color: 0x22d3ee,
      emissive: 0x06b6d4,
      emissiveIntensity: 2.4,
      roughness: 0.1,
    });
    thrusterGlowMats.push(cyanGlowMat);

    const buildWing = (side: -1 | 1) => {
      const wg = new THREE.Group();
      wg.position.set(side * (hw - 0.08), beltY + 0.06, 0.1);
      const wingShape = new THREE.Shape();
      wingShape.moveTo(0, 0.72);
      wingShape.lineTo(side * 4.4, -0.45);
      wingShape.lineTo(side * 4.2, -1.05);
      wingShape.lineTo(0, -0.78);
      wingShape.closePath();
      const wingGeo = new THREE.ExtrudeGeometry(wingShape, {
        depth: 0.085,
        bevelEnabled: true,
        bevelThickness: 0.02,
        bevelSize: 0.02,
        bevelSegments: 2,
      });
      wingGeo.rotateX(Math.PI / 2);
      wg.add(new THREE.Mesh(wingGeo, wingMat));

      const strip = new THREE.Mesh(new THREE.BoxGeometry(4.35, 0.045, 0.08), cyanGlowMat);
      strip.position.set(side * 2.15, 0.01, 0.14);
      strip.rotation.y = side * -0.26;
      wg.add(strip);

      const winglet = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.56, 0.58), wingMat);
      winglet.position.set(side * 4.3, 0.25, -0.72);
      winglet.rotation.z = side * -0.22;
      wg.add(winglet);
      return wg;
    };

    leftWingGroup = buildWing(-1);
    rightWingGroup = buildWing(1);
    chassisGroup.add(leftWingGroup, rightWingGroup);

    for (const side of [-1, 1] as const) {
      const fin = new THREE.Group();
      fin.position.set(side * hw * 0.72, beltY + 0.12, -hl + 0.45);
      const finMesh = new THREE.Mesh(new THREE.BoxGeometry(0.07, 1.05, 0.72), wingMat);
      finMesh.position.set(0, 0.45, 0);
      finMesh.rotation.z = side * -0.35;
      fin.add(finMesh);
      chassisGroup.add(fin);
      if (side === -1) leftTailFin = fin;
      else rightTailFin = fin;
    }

    for (const sx of [-0.46, 0.46]) {
      const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.34, 16), chromeMat);
      nozzle.rotation.x = Math.PI / 2;
      nozzle.position.set(sx, gc + 0.34, -hl - 0.05);
      chassisGroup.add(nozzle);

      const glow = new THREE.Mesh(new THREE.CircleGeometry(0.16, 16), cyanGlowMat);
      glow.position.set(sx, gc + 0.34, -hl - 0.23);
      glow.rotation.y = Math.PI;
      chassisGroup.add(glow);
    }

    const landMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xe0f2fe,
      emissiveIntensity: 0,
    });
    landingLightMats.push(landMat);
    const landLight = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.07, 0.07), landMat);
    landLight.position.set(0, gc + 0.12, hl - 0.12);
    chassisGroup.add(landLight);
  }

  // Camera Anchor Points (Crystal-clear unobstructed windshield view in Cockpit & Passenger modes)
  const eyeY = Math.min(roofY - 0.18, beltY + (roofY - beltY) * 0.5);
  const cockpitEyePos = new THREE.Vector3(driverX, eyeY, seatZ - 0.04);
  const passengerEyePos = new THREE.Vector3(p.isSemi ? 0.36 : seatOffsetX, eyeY, seatZ - 0.02);
  const cabinEyePos = new THREE.Vector3(0, eyeY + 0.04, seatZ - 0.68);
  const hoodCamPos = new THREE.Vector3(0, beltY + 0.14, zCowl + 0.38);
  const wheelCamPos = new THREE.Vector3(-hw - 0.52, r + 0.24, frontZ - 0.9);
  const wingCamPos = new THREE.Vector3(hw + 2.8, beltY + 0.85, -0.8);

  let blinkTimer = 0;
  let dashFrame = 0;

  const updateDash = (state: CarState, sp: CarSpec) => {
    if (!dashCtx || isSimple) return;
    dashFrame++;
    if (dashFrame % 4 !== 0) return;

    dashCtx.fillStyle = '#050b16';
    dashCtx.fillRect(0, 0, 512, 256);

    dashCtx.fillStyle = '#0f172a';
    dashCtx.fillRect(0, 0, 512, 42);
    dashCtx.fillStyle = '#38bdf8';
    dashCtx.font = 'bold 20px sans-serif';
    dashCtx.textAlign = 'left';
    dashCtx.fillText(sp.shortName.toUpperCase(), 18, 28);

    dashCtx.fillStyle = state.batteryPct < 20 ? '#ef4444' : '#10b981';
    dashCtx.textAlign = 'right';
    dashCtx.fillText(`${Math.round(state.batteryPct)}%  •  ${Math.round(state.rangeMi)} MI`, 494, 28);

    dashCtx.fillStyle = state.isCrashed ? '#ef4444' : '#f8fafc';
    dashCtx.font = 'bold 96px monospace';
    dashCtx.textAlign = 'center';
    dashCtx.fillText(state.isCrashed ? 'CRASH' : `${Math.round(state.mph)}`, 256, 154);
    dashCtx.fillStyle = '#94a3b8';
    dashCtx.font = 'bold 22px sans-serif';
    dashCtx.fillText(`MPH   |   GEAR ${state.gear}`, 256, 192);

    dashCtx.fillStyle = state.isCrashed ? '#fca5a5' : state.turboActive ? '#f59e0b' : '#38bdf8';
    dashCtx.font = 'bold 17px monospace';
    dashCtx.fillText(
      state.isCrashed
        ? 'IMPACT DETECTED • RESPAWNING (-$10)'
        : sp.canFly && state.isFlying
          ? `AIRBORNE • AGL ${Math.round(state.aglM * 3.281)} FT`
          : (state.streetName || 'STREET VIEW LIVE').slice(0, 34).toUpperCase(),
      256,
      232
    );
    dashTex.needsUpdate = true;
  };

  const updateVisuals = (state: CarState, sp: CarSpec, dt: number) => {
    blinkTimer += dt;
    const blinkOn = Math.floor(blinkTimer * 2.4) % 2 === 0;

    for (const w of wheels) w.rotation.x = state.wheelSpinRad;
    for (const pv of frontWheelPivots) pv.rotation.y = state.steerAngleRad * 1.1;
    steeringWheel.rotation.z = -state.steerAngleRad * 2.4;

    chassisGroup.rotation.z = THREE.MathUtils.clamp(-state.steerAngleRad * state.speedMs * 0.0026, -0.042, 0.042);
    chassisGroup.rotation.x = THREE.MathUtils.clamp(state.brakeLightsOn ? 0.018 : state.turboActive ? -0.018 : 0, -0.028, 0.028);

    const hlIntensity = state.headlightsOn ? (state.highBeamsOn ? 4.2 : 2.6) : 0.6;
    for (const m of headlightMats) m.emissiveIntensity = hlIntensity;
    for (const m of taillightMats) m.emissiveIntensity = state.brakeLightsOn ? 4.2 : 1.6;

    const lOn = (state.leftIndicator || state.hazardLights || state.isCrashed) && blinkOn;
    const rOn = (state.rightIndicator || state.hazardLights || state.isCrashed) && blinkOn;
    for (const m of leftIndMats) m.emissiveIntensity = lOn ? 3.8 : 0;
    for (const m of rightIndMats) m.emissiveIntensity = rOn ? 3.8 : 0;

    if (policeLightRedMat && policeLightBlueMat) {
      const flash = Math.floor(blinkTimer * 10) % 2 === 0;
      policeLightRedMat.emissiveIntensity = state.policeSirenOn ? (flash ? 5.2 : 0.3) : 0.4;
      policeLightBlueMat.emissiveIntensity = state.policeSirenOn ? (!flash ? 5.2 : 0.3) : 0.4;
    }

    if (leftWingGroup && rightWingGroup) {
      const wp = THREE.MathUtils.clamp(state.wingDeployProgress, 0, 1);
      leftWingGroup.scale.set(0.05 + wp * 0.95, 1, 0.35 + wp * 0.65);
      rightWingGroup.scale.set(0.05 + wp * 0.95, 1, 0.35 + wp * 0.65);
      leftWingGroup.visible = wp > 0.02;
      rightWingGroup.visible = wp > 0.02;
      if (leftTailFin && rightTailFin) {
        leftTailFin.scale.set(1, 0.1 + wp * 0.9, 1);
        rightTailFin.scale.set(1, 0.1 + wp * 0.9, 1);
        leftTailFin.visible = wp > 0.02;
        rightTailFin.visible = wp > 0.02;
      }
      const glow = state.isFlying ? 4.4 : state.turboActive ? 3.4 : 1.5 + wp * 1.4;
      for (const m of thrusterGlowMats) m.emissiveIntensity = glow;
      for (const m of landingLightMats) m.emissiveIntensity = state.landingLightsOn ? 3.6 : 0;
    }

    updateDash(state, sp);
  };

  const applyCustomization = (nextCust: CarCustomization) => {
    if (!isPolice && nextCust.paintColor) {
      bodyMat.color.set(nextCust.paintColor);
      bodyMat.needsUpdate = true;
    }
    if (!isSimple) {
      glassMat.opacity = Math.max(0.16, Math.min(0.28, (nextCust.windowTint ?? 0.22) * 0.82));
      glassMat.needsUpdate = true;
      interiorMat.color.setHex(interiorColorMap[nextCust.interiorTrim] ?? 0x151a24);
      interiorMat.needsUpdate = true;
    }
  };

  const dispose = () => {
    dashTex.dispose();
    root.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        mesh.geometry?.dispose();
        if (Array.isArray(mesh.material)) {
          mesh.material.forEach((m) => m.dispose());
        } else {
          mesh.material?.dispose();
        }
      }
    });
  };

  return {
    root,
    chassisGroup,
    wheels,
    frontWheelPivots,
    steeringWheel,
    headlightMats,
    taillightMats,
    leftIndMats,
    rightIndMats,
    landingLightMats,
    leftWingGroup,
    rightWingGroup,
    leftTailFin,
    rightTailFin,
    thrusterGlowMats,
    policeLightRedMat,
    policeLightBlueMat,
    cockpitEyePos,
    passengerEyePos,
    cabinEyePos,
    hoodCamPos,
    wheelCamPos,
    wingCamPos,
    updateDash,
    updateVisuals,
    applyCustomization,
    dispose,
  };
}

/**
 * Real high-detail AI bot car using the actual 35-car modern sculpted roster.
 */
export function createTrafficCarRig(
  carId: CarId,
  paintHex: string
): {
  root: THREE.Group;
  wheels: THREE.Group[];
  passengerEyePos: THREE.Vector3;
  update: (wheelSpin: number, braking: boolean) => void;
} {
  const baseCust = getDefaultCarCustomization(carId);
  baseCust.paintColor = paintHex;
  const rig = createCarRig(carId, baseCust, { isTrafficBot: true });

  return {
    root: rig.root,
    wheels: rig.wheels,
    passengerEyePos: rig.passengerEyePos.clone(),
    update: (wheelSpin: number, braking: boolean) => {
      for (const w of rig.wheels) w.rotation.x = wheelSpin;
      for (const m of rig.taillightMats) m.emissiveIntensity = braking ? 3.8 : 1.4;
    },
  };
}

/**
 * Modern Interceptor Police Cruiser (black & white livery + flashing roof LED lightbar).
 */
export function createPoliceCarRig(): PoliceCarRig {
  const baseCust = getDefaultCarCustomization('dodge_challenger_hellcat');
  baseCust.paintColor = '#0f172a';
  const rig = createCarRig('dodge_challenger_hellcat', baseCust, {
    isTrafficBot: true,
    isPoliceInterceptor: true,
  });

  const redBarMat =
    rig.policeLightRedMat ||
    new THREE.MeshStandardMaterial({ color: 0xff2244, emissive: 0xff1133, emissiveIntensity: 4 });
  const blueBarMat =
    rig.policeLightBlueMat ||
    new THREE.MeshStandardMaterial({ color: 0x2288ff, emissive: 0x1166ff, emissiveIntensity: 4 });

  return {
    root: rig.root,
    wheels: rig.wheels,
    redBarMat,
    blueBarMat,
    update: (wheelSpin: number, sirenPhase: number) => {
      for (const w of rig.wheels) w.rotation.x = wheelSpin;
      const flash = Math.sin(sirenPhase * 14) > 0;
      redBarMat.emissiveIntensity = flash ? 5.2 : 0.25;
      blueBarMat.emissiveIntensity = flash ? 0.25 : 5.2;
    },
  };
}

/**
 * Articulated 3D Walkable Person Rig (for Passenger On-Foot Mode & Sidewalk Pedestrians).
 */
export function createWalkablePersonRig(shirtHex = '#0ea5e9', pantsHex = '#1e293b'): WalkablePersonRig {
  const root = new THREE.Group();
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xf1c29b, roughness: 0.72 });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x1e1b18, roughness: 0.85 });
  const shirtMat = new THREE.MeshStandardMaterial({ color: shirtHex, roughness: 0.65 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: pantsHex, roughness: 0.75 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.55 });

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.58, 0.24), shirtMat);
  torso.position.set(0, 1.16, 0);
  torso.castShadow = true;
  root.add(torso);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.145, 14, 12), skinMat);
  head.position.set(0, 1.62, 0);
  head.castShadow = true;
  root.add(head);

  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.152, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), hairMat);
  hair.position.set(0, 1.64, -0.01);
  root.add(hair);

  const makeArm = (sx: number) => {
    const g = new THREE.Group();
    g.position.set(sx * 0.28, 1.4, 0);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.52, 0.12), shirtMat);
    arm.position.set(0, -0.24, 0);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), skinMat);
    hand.position.set(0, -0.52, 0);
    g.add(arm, hand);
    root.add(g);
    return g;
  };
  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);

  const makeLeg = (sx: number) => {
    const g = new THREE.Group();
    g.position.set(sx * 0.11, 0.86, 0);
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.76, 0.15), pantsMat);
    leg.position.set(0, -0.38, 0);
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.1, 0.25), shoeMat);
    shoe.position.set(0, -0.81, 0.04);
    g.add(leg, shoe);
    root.add(g);
    return g;
  };
  const leftLeg = makeLeg(-1);
  const rightLeg = makeLeg(1);

  return {
    root,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    update: (walkPhase: number, isMoving: boolean) => {
      const swing = isMoving ? Math.sin(walkPhase) * 0.62 : 0;
      leftLeg.rotation.x = swing;
      rightLeg.rotation.x = -swing;
      leftArm.rotation.x = -swing * 0.75;
      rightArm.rotation.x = swing * 0.75;
    },
  };
}
