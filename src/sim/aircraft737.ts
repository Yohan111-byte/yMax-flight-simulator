import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import {
  ActiveWarning,
  AircraftCustomization,
  AircraftId,
  AutopilotState,
  ControlInputs,
  FlightState,
  LiveryConfig,
} from '../types/flight';
import { METERS_TO_FEET } from '../data/airports';
import {
  CabinLayoutMeta,
  CabinLightingMode,
  CabinSeatAnchor,
  createRealAircraftCabin,
} from './aircraftCabin';
import { drawAirlineTailLogo } from './airlineTailLogo';
import { createCarRig } from './carModels';
import { CAR_CATALOG } from '../data/cars';
import { getExtraAircraftMeta, resolveCoreAircraftId } from '../data/extraAircraft';
import { buildUniqueExtraAircraft, UniqueAircraftRig } from './uniqueAircraftBuilder';
import type { ExtraAircraftId } from '../types/flight';

export interface Boeing737Model {
  root: THREE.Group;
  exteriorGroup: THREE.Group;
  cockpitGroup: THREE.Group;
  cabinGroup: THREE.Group;
  cabinSeats: CabinSeatAnchor[];
  getCabinLayoutMeta: () => CabinLayoutMeta;
  update: (
    state: FlightState,
    inputs: ControlInputs,
    timeSec: number,
    dt: number,
    isCockpitView: boolean,
    warnings?: ActiveWarning[],
    autopilot?: AutopilotState,
    smokeEnabled?: boolean,
    isCabinView?: boolean
  ) => void;
  setCabinLighting: (mode: CabinLightingMode) => void;
  setCabinSeatbelt: (on: boolean) => void;
  applyLivery: (livery: LiveryConfig) => void;
  applyCustomization: (custom: AircraftCustomization | null) => void;
  setAircraftVariant: (aircraftId: AircraftId) => void;
  loadCustomGlb: (fileUrl: string) => Promise<void>;
  restoreProceduralModel: () => void;
  dispose: () => void;
}

function getModelBadgeText(aircraftId: AircraftId): { side: string; tail: string } {
  const extra = getExtraAircraftMeta(aircraftId);
  if (extra) {
    return { side: extra.badgeSide, tail: extra.badgeTail };
  }
  switch (aircraftId) {
    case 'c172':
      return { side: 'SKYHAWK 172', tail: '172' };
    case 'kingair350':
      return { side: 'KING AIR 350', tail: '350' };
    case 'learjet45':
      return { side: 'LEARJET 45XR', tail: 'LJ45' };
    case 'b737_700':
      return { side: 'BOEING 737-700', tail: '737' };
    case 'b737_max8':
      return { side: 'BOEING 737 MAX 8', tail: 'MAX 8' };
    case 'b787_9':
      return { side: '787-9 DREAMLINER', tail: '787-9' };
    case 'concorde':
      return { side: 'CONCORDE', tail: 'CONCORDE' };
    case 'a380':
      return { side: 'A380', tail: 'A380' };
    case 'a320':
      return { side: 'A320', tail: 'A320' };
    case 'atr72':
      return { side: 'ATR 72', tail: 'ATR 72' };
    case 'es30':
      return { side: 'ES-30 ELECTRIC', tail: 'ES-30' };
    case 'cyberfly':
      return { side: 'THE CYBERFLY', tail: 'CYBER' };
    default:
      return { side: 'B738 ER', tail: '738' };
  }
}

/**
 * Normalizes ExtrudeGeometry UVs on the side faces into [0..1] based on bounding box
 * so tail livery graphics & model lettering fit cleanly without clipping or tiling.
 */
function normalizeTailGeometryUVs(
  geo: THREE.BufferGeometry,
  uMin = 0,
  uMax = 1
) {
  geo.computeBoundingBox();
  const bb = geo.boundingBox!;
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const uv = geo.attributes.uv as THREE.BufferAttribute;
  const zSpan = Math.max(0.001, bb.max.z - bb.min.z);
  const ySpan = Math.max(0.001, bb.max.y - bb.min.y);
  const uRange = uMax - uMin;
  for (let i = 0; i < pos.count; i++) {
    const z = pos.getZ(i);
    const y = pos.getY(i);
    const u = uMin + ((z - bb.min.z) / zSpan) * uRange;
    const v = (y - bb.min.y) / ySpan;
    uv.setXY(i, u, v);
  }
  uv.needsUpdate = true;
}

/**
 * Linearizes LatheGeometry V coordinate strictly along physical Z length
 * (v=0 at nose tip zMin -> canvas bottom, v=1 at tail tip zMax -> canvas top)
 * while preserving the natural +1 UV handedness so textures & text are crisp and unmirrored.
 */
function linearizeFuselageUVs(geo: THREE.BufferGeometry) {
  geo.computeBoundingBox();
  const bb = geo.boundingBox!;
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const uv = geo.attributes.uv as THREE.BufferAttribute;
  const zSpan = Math.max(0.001, bb.max.z - bb.min.z);
  for (let i = 0; i < pos.count; i++) {
    const z = pos.getZ(i);
    const v = (z - bb.min.z) / zSpan;
    uv.setY(i, v);
  }
  uv.needsUpdate = true;
}

/**
 * Samples the smooth fuselage cross-section radius R(z) from lathe points
 * so 3D cockpit windows conform flush onto the real tapered nose cone.
 */
function sampleLatheRadiusAtZ(points: THREE.Vector2[], z: number): number {
  for (let i = 0; i < points.length - 1; i++) {
    const z0 = points[i].y;
    const z1 = points[i + 1].y;
    if (z >= z0 && z <= z1) {
      const t = (z - z0) / Math.max(0.0001, z1 - z0);
      return points[i].x + (points[i + 1].x - points[i].x) * t;
    }
  }
  return points[Math.floor(points.length / 2)].x;
}

/**
 * Builds a realistic 6-pane commercial airliner cockpit windshield assembly
 * (2 front windshields + 2 swept corner panes + 2 aft flight-deck side panes)
 * mapped directly onto the exact elliptical fuselage surface (x = R(z)*sin(theta),
 * y = yCenterOffset + R(z)*scaleY*cos(theta)) so every pane sits flush proud of the nose.
 */
function buildCockpitWindowAssembly(
  points: THREE.Vector2[],
  scaleY: number,
  yCenterOffset: number,
  cfg: {
    zFrontBot: number;
    zFrontTop: number;
    zMidBot: number;
    zMidTop: number;
    zRearBot: number;
    zRearTop: number;
  },
  glassMat: THREE.Material,
  frameMat: THREE.Material
): THREE.Group {
  const group = new THREE.Group();

  // Bilinear curved patch directly on the fuselage nose ellipse:
  // theta = 0 is top crown (+Y), theta = +90 deg is starboard (+X), -90 deg is port (-X)
  const addNoseQuad = (
    p00: [number, number], // [z, thetaDeg] bottom-front
    p10: [number, number], // [z, thetaDeg] bottom-aft
    p01: [number, number], // [z, thetaDeg] top-front
    p11: [number, number], // [z, thetaDeg] top-aft
    push: number,
    mat: THREE.Material
  ) => {
    const segU = 6;
    const segV = 4;
    const positions: number[] = [];
    const indices: number[] = [];

    for (let iv = 0; iv <= segV; iv++) {
      const fv = iv / segV;
      for (let iu = 0; iu <= segU; iu++) {
        const fu = iu / segU;
        const zBot = THREE.MathUtils.lerp(p00[0], p10[0], fu);
        const zTop = THREE.MathUtils.lerp(p01[0], p11[0], fu);
        const thBot = THREE.MathUtils.lerp(p00[1], p10[1], fu);
        const thTop = THREE.MathUtils.lerp(p01[1], p11[1], fu);

        const z = THREE.MathUtils.lerp(zBot, zTop, fv);
        const thRad = THREE.MathUtils.degToRad(THREE.MathUtils.lerp(thBot, thTop, fv));
        const r = sampleLatheRadiusAtZ(points, z) + push;
        positions.push(r * Math.sin(thRad), yCenterOffset + r * scaleY * Math.cos(thRad), z);
      }
    }

    for (let iv = 0; iv < segV; iv++) {
      for (let iu = 0; iu < segU; iu++) {
        const a = iv * (segU + 1) + iu;
        const b = a + 1;
        const c = a + (segU + 1);
        const d = c + 1;
        indices.push(a, b, d, a, d, c);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = false;
    group.add(mesh);
  };

  const { zFrontBot, zFrontTop, zMidBot, zMidTop, zRearBot, zRearTop } = cfg;
  const zSpan = Math.abs(zRearBot - zFrontBot);

  for (const s of [-1, 1] as const) {
    // Sleek light-metal/painted surround bezel sitting 0.025m proud of nose skin
    addNoseQuad(
      [zFrontBot - zSpan * 0.03, s * 0.8],
      [zMidBot + zSpan * 0.02, s * 66],
      [zFrontTop + zSpan * 0.03, s * 0.8],
      [zMidTop + zSpan * 0.04, s * 53],
      0.024,
      frameMat
    );
    addNoseQuad(
      [zMidBot - zSpan * 0.02, s * 63],
      [zRearBot + zSpan * 0.03, s * 73],
      [zMidTop - zSpan * 0.02, s * 51],
      [zRearTop + zSpan * 0.03, s * 60],
      0.024,
      frameMat
    );

    // Pane 1: Main Front Windshield (left/right of crisp center structural post)
    addNoseQuad(
      [zFrontBot, s * 4.5],
      [THREE.MathUtils.lerp(zFrontBot, zMidBot, 0.45), s * 39],
      [zFrontTop, s * 4.0],
      [THREE.MathUtils.lerp(zFrontTop, zMidTop, 0.45), s * 33],
      0.042,
      glassMat
    );

    // Pane 2: Swept Side-Front Cockpit Window
    addNoseQuad(
      [THREE.MathUtils.lerp(zFrontBot, zMidBot, 0.52), s * 43],
      [zMidBot, s * 63],
      [THREE.MathUtils.lerp(zFrontTop, zMidTop, 0.52), s * 37],
      [zMidTop, s * 52],
      0.042,
      glassMat
    );

    // Pane 3: Rear Flight-Deck Side Window (tapered classic airliner silhouette)
    addNoseQuad(
      [zMidBot + zSpan * 0.04, s * 65.5],
      [zRearBot, s * 70],
      [zMidTop + zSpan * 0.04, s * 54.5],
      [zRearTop, s * 61],
      0.042,
      glassMat
    );
  }

  return group;
}

function createFuselageTexture(livery: LiveryConfig, aircraftId: AircraftId): THREE.CanvasTexture {
  const coreId = resolveCoreAircraftId(aircraftId);
  const isA380 = coreId === 'a380';
  const isConcorde = coreId === 'concorde';
  const badge = getModelBadgeText(aircraftId);

  const canvas = document.createElement('canvas');
  canvas.width = 2048;
  canvas.height = 2048;
  const ctx = canvas.getContext('2d')!;
  const W = canvas.width;
  const H = canvas.height;

  // With linearized V (v=0 at nose tip, v=1 at tail tip) & flipY=true:
  // fracFromNose = 0 -> canvas bottom (H); fracFromNose = 1 -> canvas top (0).
  const yFromNose = (frac: number) => H * (1 - frac);

  // Base crisp gloss white fuselage
  ctx.fillStyle = livery.fuselageTop;
  ctx.fillRect(0, 0, W, H);

  // Subtle metallic lower fuselage belly (u near 0 and 1 is bottom centerline)
  const bellyGradL = ctx.createLinearGradient(0, 0, W * 0.22, 0);
  bellyGradL.addColorStop(0, livery.fuselageBottom);
  bellyGradL.addColorStop(0.75, livery.fuselageBottom);
  bellyGradL.addColorStop(1, livery.fuselageTop);
  ctx.fillStyle = bellyGradL;
  ctx.fillRect(0, 0, W * 0.22, H);

  const bellyGradR = ctx.createLinearGradient(W * 0.78, 0, W, 0);
  bellyGradR.addColorStop(0, livery.fuselageTop);
  bellyGradR.addColorStop(0.25, livery.fuselageBottom);
  bellyGradR.addColorStop(1, livery.fuselageBottom);
  ctx.fillStyle = bellyGradR;
  ctx.fillRect(W * 0.78, 0, W * 0.22, H);

  // Sleek yMaxAir aft tail-cone livery swoop (actually at the TAIL: frac 0.83..1.0!)
  const yTailStart = yFromNose(0.835);
  ctx.fillStyle = livery.tailPrimary;
  ctx.fillRect(0, 0, W, yTailStart);

  // Dynamic dual accent bands leading into the tail
  ctx.fillStyle = livery.tailAccent;
  ctx.fillRect(0, yTailStart, W, H * 0.022);
  ctx.fillStyle = livery.accentStripe;
  ctx.fillRect(0, yTailStart + H * 0.022, W, H * 0.014);

  // Full-length yMaxAir dual cheatline stripe below the main window line
  const cheatYTop = yFromNose(0.835);
  const cheatYBot = yFromNose(0.08);
  const cheatH = cheatYBot - cheatYTop;
  // Starboard lower cheatline (u ~ 0.195) & Port lower cheatline (u ~ 0.805)
  ctx.fillStyle = livery.tailPrimary;
  ctx.fillRect(W * 0.19, cheatYTop, W * 0.012, cheatH);
  ctx.fillRect(W * 0.798, cheatYTop, W * 0.012, cheatH);
  ctx.fillStyle = livery.tailAccent;
  ctx.fillRect(W * 0.203, cheatYTop, W * 0.008, cheatH);
  ctx.fillRect(W * 0.789, cheatYTop, W * 0.008, cheatH);

  // Subtle fuselage aluminum skin panel seams & radome seam
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.075)';
  ctx.lineWidth = 2;
  for (let f = 0.08; f <= 0.92; f += 0.055) {
    const sy = yFromNose(f);
    ctx.beginPath();
    ctx.moveTo(0, sy);
    ctx.lineTo(W, sy);
    ctx.stroke();
  }
  // Radome nose cone seam
  ctx.strokeStyle = 'rgba(51, 65, 85, 0.28)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, yFromNose(0.042));
  ctx.lineTo(W, yFromNose(0.042));
  ctx.stroke();

  // Helper to draw a realistic rounded-rectangle airliner passenger window
  const drawCabinWindow = (cx: number, cy: number, winH: number, winW: number) => {
    // Silver aluminum outer bezel
    ctx.fillStyle = '#cbd5e1';
    ctx.beginPath();
    ctx.roundRect(cx - winH * 0.58, cy - winW * 0.58, winH * 1.16, winW * 1.16, winW * 0.42);
    ctx.fill();

    // Deep tinted cabin glass
    const grad = ctx.createLinearGradient(cx - winH * 0.5, cy, cx + winH * 0.5, cy);
    grad.addColorStop(0, '#091324');
    grad.addColorStop(0.55, '#132744');
    grad.addColorStop(1, '#2a4c7a');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.roundRect(cx - winH * 0.46, cy - winW * 0.46, winH * 0.92, winW * 0.92, winW * 0.34);
    ctx.fill();

    // Crisp sky reflection highlight strip along upper pane
    ctx.fillStyle = 'rgba(186, 230, 253, 0.38)';
    ctx.beginPath();
    ctx.roundRect(cx + winH * 0.08, cy - winW * 0.32, winH * 0.24, winW * 0.64, winW * 0.16);
    ctx.fill();
  };

  // Helper to draw a realistic passenger boarding door with door porthole window
  const drawCabinDoor = (cx: number, frac: number, doorH: number, doorW: number, isStarboard: boolean) => {
    const cy = yFromNose(frac);
    // Door recessed seam
    ctx.fillStyle = 'rgba(226, 232, 240, 0.65)';
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(cx - doorH * 0.5, cy - doorW * 0.5, doorH, doorW, 6);
    ctx.fill();
    ctx.stroke();

    // Subtle red airline safety trim around door perimeter
    ctx.strokeStyle = 'rgba(220, 38, 38, 0.72)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(cx - doorH * 0.44, cy - doorW * 0.44, doorH * 0.88, doorW * 0.88, 5);
    ctx.stroke();

    // Door porthole window (positioned toward the upper half of the door)
    const upDir = isStarboard ? 1 : -1;
    const portX = cx + upDir * doorH * 0.16;
    ctx.fillStyle = '#0b162a';
    ctx.beginPath();
    ctx.roundRect(portX - 7, cy - 5, 14, 10, 4);
    ctx.fill();
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 1.6;
    ctx.stroke();
  };

  // Draw one complete fuselage side:
  // isStarboard = true  -> u ≈ 0.265 (+X side); +u is UP, text rotates +PI/2
  // isStarboard = false -> u ≈ 0.735 (-X side); -u is UP, text rotates -PI/2
  const drawSideDesign = (isStarboard: boolean) => {
    const uMain = isStarboard ? 0.265 : 0.735;
    const uUpper = isStarboard ? 0.348 : 0.652;
    const cx = W * uMain;
    const textRot = isStarboard ? Math.PI / 2 : -Math.PI / 2;

    // 1. Passenger Boarding Doors (forward, aft, plus mid-cabin on A380; sleek Concorde hatches)
    if (isConcorde) {
      drawCabinDoor(cx, 0.235, 48, 22, isStarboard);
      drawCabinDoor(cx, 0.515, 44, 20, isStarboard);
      drawCabinDoor(cx, 0.785, 42, 18, isStarboard);
    } else if (isA380) {
      drawCabinDoor(cx, 0.145, 58, 34, isStarboard);
      drawCabinDoor(cx, 0.355, 56, 32, isStarboard);
      drawCabinDoor(cx, 0.565, 56, 32, isStarboard);
      drawCabinDoor(cx, 0.775, 56, 32, isStarboard);
      // Upper-deck boarding doors
      const ux = W * uUpper;
      drawCabinDoor(ux, 0.185, 50, 28, isStarboard);
      drawCabinDoor(ux, 0.455, 50, 28, isStarboard);
      drawCabinDoor(ux, 0.735, 50, 28, isStarboard);
    } else {
      drawCabinDoor(cx, 0.155, 64, 38, isStarboard);
      drawCabinDoor(cx, 0.785, 60, 36, isStarboard);
      // Overwing emergency exit hatches
      const owY1 = yFromNose(0.458);
      const owY2 = yFromNose(0.492);
      ctx.strokeStyle = 'rgba(220, 38, 38, 0.65)';
      ctx.lineWidth = 2.5;
      ctx.strokeRect(cx - 24, owY1 - 12, 48, 24);
      ctx.strokeRect(cx - 24, owY2 - 12, 48, 24);
    }

    // 2. Main-Deck Passenger Windows (authentic tiny closely-spaced high-pressure oval windows on Concorde!)
    const winCount = isConcorde ? 48 : isA380 ? 44 : 34;
    const startFrac = isConcorde ? 0.265 : isA380 ? 0.18 : 0.195;
    const endFrac = isConcorde ? 0.755 : isA380 ? 0.745 : 0.755;
    const fracStep = (endFrac - startFrac) / (winCount - 1);

    for (let i = 0; i < winCount; i++) {
      const f = startFrac + i * fracStep;
      // Leave realistic spacing for mid-cabin doors
      if (isConcorde && Math.abs(f - 0.515) < 0.017) continue;
      if (isA380 && (Math.abs(f - 0.355) < 0.019 || Math.abs(f - 0.565) < 0.019)) continue;
      if (!isA380 && !isConcorde && (Math.abs(f - 0.458) < 0.008 || Math.abs(f - 0.492) < 0.008)) continue;
      drawCabinWindow(
        cx,
        yFromNose(f),
        isConcorde ? 14 : isA380 ? 22 : 27,
        isConcorde ? 7.5 : isA380 ? 13 : 16
      );
    }

    // 3. A380 Full-Length Upper Deck Passenger Windows
    if (isA380) {
      const ux = W * uUpper;
      const uCount = 38;
      const uStart = 0.215;
      const uEnd = 0.708;
      const uStep = (uEnd - uStart) / (uCount - 1);
      for (let i = 0; i < uCount; i++) {
        const f = uStart + i * uStep;
        if (Math.abs(f - 0.455) < 0.018) continue;
        drawCabinWindow(ux, yFromNose(f), 20, 12);
      }
    }

    // 4. Bold, Unmistakable Selected Airline Title on BOTH Sides!
    const titleU = isA380
      ? (isStarboard ? 0.415 : 0.585)
      : isConcorde
      ? (isStarboard ? 0.335 : 0.665)
      : (isStarboard ? 0.348 : 0.652);
    const titleFrac = isConcorde ? 0.315 : isA380 ? 0.36 : 0.35;
    const airlineTitle = livery.airline || 'SouthEast Air';
    ctx.save();
    ctx.translate(W * titleU, yFromNose(titleFrac));
    ctx.rotate(textRot);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const baseSize = isConcorde ? 66 : isA380 ? 92 : 90;
    const fontSize =
      airlineTitle.length >= 13
        ? Math.round(baseSize * 0.66)
        : airlineTitle.length >= 10
        ? Math.round(baseSize * 0.78)
        : baseSize;
    ctx.font = `900 ${fontSize}px "Inter", "Segoe UI", Arial, sans-serif`;
    const totalW = ctx.measureText(airlineTitle).width;

    ctx.lineWidth = 6;
    ctx.strokeStyle = livery.titleOutline || 'rgba(255, 255, 255, 0.85)';
    ctx.strokeText(airlineTitle, 0, 0);

    if (airlineTitle === 'yMaxAir') {
      const part1 = 'yMax';
      const part2 = 'Air';
      const w1 = ctx.measureText(part1).width;
      const w2 = ctx.measureText(part2).width;
      const tw = w1 + w2;
      ctx.fillStyle = livery.tailPrimary;
      ctx.fillText(part1, -tw * 0.5 + w1 * 0.5, 0);
      ctx.fillStyle = livery.accentStripe;
      ctx.fillText(part2, -tw * 0.5 + w1 + w2 * 0.5, 0);
    } else {
      ctx.fillStyle = livery.titleColor || livery.tailPrimary;
      ctx.fillText(airlineTitle, 0, 0);
    }

    ctx.fillStyle = livery.accentStripe;
    ctx.fillRect(-totalW * 0.48, fontSize * 0.44, totalW * 0.96, 7);
    ctx.restore();

    // 5. Aft Registration & Aircraft Type Code (both sides, right-side-up)
    const regU = isA380 ? (isStarboard ? 0.405 : 0.595) : (isStarboard ? 0.33 : 0.67);
    ctx.save();
    ctx.translate(W * regU, yFromNose(isConcorde ? 0.66 : 0.715));
    ctx.rotate(textRot);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = livery.fullColorBody ? (livery.titleColor || '#ffffff') : '#1e293b';
    ctx.font = 'bold 30px monospace';
    ctx.fillText(`${livery.registration}  ·  ${badge.side}`, 0, 0);
    ctx.restore();
  };

  drawSideDesign(true);  // Starboard (Right side)
  drawSideDesign(false); // Port (Left side)

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function createTailTexture(livery: LiveryConfig, _aircraftId: AircraftId): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d')!;

  // Authentic vertical fin background gradient matching each airline
  const bgGrad = ctx.createLinearGradient(0, 1024, 1024, 0);
  bgGrad.addColorStop(0, livery.tailPrimary);
  bgGrad.addColorStop(1, livery.tailSecondary || livery.tailPrimary);
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, 1024, 1024);

  // Sweeping dynamic airline livery ribbons across vertical tail
  ctx.fillStyle = livery.tailAccent;
  ctx.beginPath();
  ctx.moveTo(0, 845);
  ctx.lineTo(1024, 345);
  ctx.lineTo(1024, 465);
  ctx.lineTo(0, 965);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = livery.accentStripe;
  ctx.beginPath();
  ctx.moveTo(0, 760);
  ctx.lineTo(1024, 260);
  ctx.lineTo(1024, 352);
  ctx.lineTo(0, 852);
  ctx.closePath();
  ctx.fill();

  // Crisp Vector Airline Emblem Logo (NO airline text name on tail!)
  drawAirlineTailLogo(ctx, livery, 585, 435, 420);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function createRadialContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 512, 512);

  // Soft ambient under-aircraft ground shadow
  const ambient = ctx.createRadialGradient(256, 256, 18, 256, 256, 232);
  ambient.addColorStop(0, 'rgba(0,0,0,0.48)');
  ambient.addColorStop(0.52, 'rgba(0,0,0,0.22)');
  ambient.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = ambient;
  ctx.fillRect(0, 0, 512, 512);

  // Fuselage core shadow along vertical axis (nose at top, tail at bottom)
  ctx.save();
  ctx.filter = 'blur(14px)';
  ctx.fillStyle = 'rgba(0,0,0,0.58)';
  ctx.beginPath();
  ctx.ellipse(256, 252, 34, 188, 0, 0, Math.PI * 2);
  ctx.fill();

  // Swept wing shadow
  ctx.fillStyle = 'rgba(0,0,0,0.42)';
  ctx.beginPath();
  ctx.moveTo(256, 200);
  ctx.lineTo(476, 290);
  ctx.lineTo(466, 318);
  ctx.lineTo(256, 268);
  ctx.lineTo(46, 318);
  ctx.lineTo(36, 290);
  ctx.closePath();
  ctx.fill();

  // Tailplane shadow
  ctx.beginPath();
  ctx.moveTo(256, 405);
  ctx.lineTo(342, 444);
  ctx.lineTo(334, 460);
  ctx.lineTo(256, 438);
  ctx.lineTo(178, 460);
  ctx.lineTo(170, 444);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Crisp dark tire contact puddles directly beneath nose & main landing gear
  ctx.save();
  ctx.filter = 'blur(5px)';
  ctx.fillStyle = 'rgba(0,0,0,0.88)';
  ctx.beginPath();
  ctx.ellipse(256, 108, 12, 16, 0, 0, Math.PI * 2); // Nose gear contact
  ctx.ellipse(216, 266, 16, 20, 0, 0, Math.PI * 2); // Left main gear contact
  ctx.ellipse(296, 266, 16, 20, 0, 0, Math.PI * 2); // Right main gear contact
  ctx.fill();
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

function createSoftPlumeTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 4, 64, 64, 60);
  grad.addColorStop(0, 'rgba(255,255,255,0.75)');
  grad.addColorStop(0.45, 'rgba(241,245,249,0.35)');
  grad.addColorStop(1, 'rgba(241,245,249,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(canvas);
}

function createOverheadPanelTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#1a2332';
  ctx.fillRect(0, 0, 1024, 512);

  ctx.strokeStyle = '#475569';
  ctx.lineWidth = 3;
  const cols = [20, 270, 520, 770];
  const titles = ['ELEC / APU / HYD', 'FUEL PUMPS & X-FEED', 'AIR COND / PACKS', 'EXT LIGHTS & ANTI-ICE'];

  cols.forEach((cx, ci) => {
    ctx.strokeRect(cx, 18, 232, 476);
    ctx.fillStyle = '#e2e8f0';
    ctx.font = 'bold 14px monospace';
    ctx.fillText(titles[ci], cx + 12, 42);

    for (let row = 0; row < 6; row++) {
      for (let col = 0; col < 4; col++) {
        const bx = cx + 16 + col * 52;
        const by = 66 + row * 68;
        ctx.fillStyle = '#0b1220';
        ctx.fillRect(bx, by, 40, 34);
        ctx.strokeStyle = '#64748b';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(bx, by, 40, 34);

        const isLitBlue = (row + col + ci) % 5 === 0;
        const isLitGreen = (row + col) % 3 === 0;
        const isLitAmber = row === 4 && col === 2 && ci === 1;
        ctx.fillStyle = isLitAmber
          ? '#f59e0b'
          : isLitBlue
          ? '#38bdf8'
          : isLitGreen
          ? '#22c55e'
          : '#334155';
        ctx.fillRect(bx + 5, by + 6, 30, 8);
        ctx.fillStyle = '#94a3b8';
        ctx.font = 'bold 9px monospace';
        ctx.fillText(isLitAmber ? 'OFF' : isLitBlue ? 'ON' : 'AUTO', bx + 6, by + 28);
      }
    }
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createPedestalRadioTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#111827';
  ctx.fillRect(0, 0, 512, 512);

  const radios = [
    { label: 'VHF 1 ACT / STBY', left: '118.400', right: '121.900', y: 24 },
    { label: 'VHF 2 / ATIS', left: '124.850', right: '127.800', y: 148 },
    { label: 'NAV 1 ILS / VOR', left: '110.30', right: '116.80', y: 272 },
    { label: 'XPDR / TCAS TA-RA', left: '2241', right: 'ALT RPTG', y: 396 },
  ];

  radios.forEach((r) => {
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 2;
    ctx.strokeRect(18, r.y, 476, 106);
    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 14px monospace';
    ctx.fillText(r.label, 30, r.y + 24);

    ctx.fillStyle = '#020617';
    ctx.fillRect(30, r.y + 38, 195, 52);
    ctx.fillRect(285, r.y + 38, 195, 52);

    ctx.fillStyle = '#fb923c';
    ctx.font = 'bold 30px monospace';
    ctx.fillText(r.left, 44, r.y + 74);
    ctx.fillStyle = '#38bdf8';
    ctx.fillText(r.right, 298, r.y + 74);
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createFmcTexture(title: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#161e2e';
  ctx.fillRect(0, 0, 512, 512);

  ctx.fillStyle = '#030812';
  ctx.fillRect(34, 24, 444, 230);
  ctx.strokeStyle = '#475569';
  ctx.lineWidth = 3;
  ctx.strokeRect(34, 24, 444, 230);

  ctx.fillStyle = '#22c55e';
  ctx.font = 'bold 20px monospace';
  ctx.fillText(title, 54, 56);
  ctx.fillStyle = '#38bdf8';
  ctx.font = 'bold 17px monospace';
  ctx.fillText('ACT RTE 1 · LNAV / VNAV', 54, 88);
  ctx.fillStyle = '#e2e8f0';
  ctx.fillText('ORIGIN    KSEA   RWY 16L', 54, 120);
  ctx.fillText('CRZ ALT   FL350  CI 42', 54, 148);
  ctx.fillText('V1 134    VR 140  V2 148', 54, 176);
  ctx.fillStyle = '#e879f9';
  ctx.fillText('<INDEX          PERF INIT>', 54, 214);
  ctx.fillStyle = '#22c55e';
  ctx.fillText('EXEC READY', 54, 242);

  for (let r = 0; r < 5; r++) {
    for (let c = 0; c < 8; c++) {
      ctx.fillStyle = r === 0 && c === 7 ? '#22c55e' : '#0f172a';
      ctx.fillRect(36 + c * 56, 274 + r * 44, 44, 32);
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(36 + c * 56, 274 + r * 44, 44, 32);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createCanvasPair(w: number, h: number) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return { canvas, ctx, texture };
}

function drawCockpitMipDisplays(
  ctx: CanvasRenderingContext2D,
  state: FlightState,
  inputs: ControlInputs,
  aircraftId: AircraftId
) {
  const coreId = resolveCoreAircraftId(aircraftId);
  const extraMeta = getExtraAircraftMeta(aircraftId);
  const isAirbus = extraMeta
    ? extraMeta.spec.cockpitStyle === 'airbus'
    : coreId === 'a320' || coreId === 'a380';
  const isA380 = coreId === 'a380';
  const isConcorde = coreId === 'concorde';
  const isQuad = extraMeta ? extraMeta.spec.engineCount === 4 : isA380 || isConcorde;
  const w = 2048;
  const h = 512;

  ctx.fillStyle = '#05080f';
  ctx.fillRect(0, 0, w, h);

  const drawFrame = (x: number, y: number, fw: number, fh: number, title: string) => {
    ctx.fillStyle = '#070c16';
    ctx.fillRect(x, y, fw, fh);
    ctx.strokeStyle = isAirbus ? '#38bdf8' : '#475569';
    ctx.lineWidth = 5;
    ctx.strokeRect(x, y, fw, fh);
    ctx.fillStyle = isAirbus ? '#38bdf8' : '#94a3b8';
    ctx.font = 'bold 16px monospace';
    ctx.fillText(title, x + 12, y + 24);
  };

  const drawPfd = (x: number, y: number, fw: number, fh: number, label: string) => {
    drawFrame(x, y, fw, fh, label);
    const attX = x + 76;
    const attY = y + 48;
    const attW = fw - 152;
    const attH = fh - 148;
    const cx = attX + attW * 0.5;
    const cy = attY + attH * 0.5;

    ctx.save();
    ctx.beginPath();
    ctx.rect(attX, attY, attW, attH);
    ctx.clip();

    ctx.translate(cx, cy);
    ctx.rotate(state.rollRad);
    const pitchPx = ((state.pitchRad * 180) / Math.PI) * 6.5;
    ctx.fillStyle = isAirbus ? '#0ea5e9' : '#0284c7';
    ctx.fillRect(-300, -400 + pitchPx, 600, 400);
    ctx.fillStyle = isAirbus ? '#854d0e' : '#78350f';
    ctx.fillRect(-300, pitchPx, 600, 400);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(-250, pitchPx);
    ctx.lineTo(250, pitchPx);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255,255,255,0.88)';
    ctx.lineWidth = 2.2;
    for (let deg = -20; deg <= 20; deg += 5) {
      if (deg === 0) continue;
      const py = pitchPx - deg * 6.5;
      const half = deg % 10 === 0 ? 46 : 24;
      ctx.beginPath();
      ctx.moveTo(-half, py);
      ctx.lineTo(half, py);
      ctx.stroke();
    }
    ctx.restore();

    const fdX = cx + THREE.MathUtils.clamp(state.fdRollDeg * 1.2, -60, 60);
    const fdY = cy - THREE.MathUtils.clamp((state.fdPitchDeg - (state.pitchRad * 180) / Math.PI) * 5.0, -75, 75);
    ctx.strokeStyle = isAirbus ? '#22c55e' : '#e879f9';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(fdX, attY + 24);
    ctx.lineTo(fdX, attY + attH - 24);
    ctx.moveTo(attX + 20, fdY);
    ctx.lineTo(attX + attW - 20, fdY);
    ctx.stroke();

    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(cx - 46, cy);
    ctx.lineTo(cx - 14, cy);
    ctx.lineTo(cx - 14, cy + 12);
    ctx.moveTo(cx + 46, cy);
    ctx.lineTo(cx + 14, cy);
    ctx.lineTo(cx + 14, cy + 12);
    ctx.stroke();

    ctx.fillStyle = '#0f172a';
    ctx.fillRect(x + 10, attY, 60, attH);
    ctx.fillRect(x + fw - 70, attY, 60, attH);
    ctx.fillStyle = '#020617';
    ctx.fillRect(x + 8, cy - 18, 64, 36);
    ctx.fillRect(x + fw - 72, cy - 18, 64, 36);
    ctx.strokeStyle = '#22c55e';
    ctx.lineWidth = 2;
    ctx.strokeRect(x + 8, cy - 18, 64, 36);
    ctx.strokeStyle = '#38bdf8';
    ctx.strokeRect(x + fw - 72, cy - 18, 64, 36);

    ctx.fillStyle = '#4ade80';
    ctx.font = 'bold 22px monospace';
    ctx.fillText(Math.round(state.iasKt).toString().padStart(3, '0'), x + 16, cy + 8);
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 17px monospace';
    ctx.fillText(Math.round(state.altitudeMeters * METERS_TO_FEET).toString(), x + fw - 68, cy + 7);

    const hdg = Math.round(((state.headingRad * 180) / Math.PI + 360) % 360);
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(attX, attY + attH + 10, attW, 74);
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 26px monospace';
    ctx.fillText(`HDG ${hdg.toString().padStart(3, '0')}°`, attX + 26, attY + attH + 42);
    ctx.fillStyle = '#38bdf8';
    ctx.font = 'bold 16px monospace';
    ctx.fillText(
      `RA ${Math.round(state.aglMeters * METERS_TO_FEET)}FT  M.${Math.round(state.mach * 100)
        .toString()
        .padStart(2, '0')}`,
      attX + 24,
      attY + attH + 70
    );
  };

  const drawNd = (x: number, y: number, fw: number, fh: number, label: string) => {
    drawFrame(x, y, fw, fh, label);
    const cx = x + fw * 0.5;
    const cy = y + fh - 115;

    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(cx, cy, 138, Math.PI, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy, 70, Math.PI, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = isAirbus ? '#22c55e' : '#e879f9';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx, cy - 138);
    ctx.stroke();

    ctx.fillStyle = '#fbbf24';
    ctx.beginPath();
    ctx.moveTo(cx, cy - 16);
    ctx.lineTo(cx - 12, cy + 12);
    ctx.lineTo(cx + 12, cy + 12);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#38bdf8';
    ctx.font = 'bold 18px monospace';
    ctx.fillText(`GS ${Math.round(state.groundSpeedKt)}KT`, x + 16, y + 62);
    ctx.fillText(`TAS ${Math.round(state.tasKt)}KT`, x + fw - 122, y + 62);

    ctx.fillStyle = '#22c55e';
    ctx.font = 'bold 17px monospace';
    ctx.fillText(
      state.nearestAirportIcao
        ? `${state.nearestAirportIcao} ${state.nearestAirportDistNm.toFixed(1)} NM`
        : 'ENROUTE GPS',
      x + 16,
      y + fh - 22
    );
  };

  drawPfd(
    14,
    16,
    360,
    480,
    isConcorde ? 'CONCORDE CAPT PFD' : isA380 ? 'A380 CAPT PFD' : isAirbus ? 'A320 CAPT PFD' : 'B738 CAPT PFD'
  );
  drawNd(
    390,
    16,
    340,
    480,
    isConcorde ? 'CONCORDE MACH ND' : isA380 ? 'A380 CAPT ND' : 'CAPT MAP ND'
  );

  drawFrame(746, 16, 150, 232, 'STBY ISIS');
  ctx.save();
  ctx.beginPath();
  ctx.rect(760, 52, 122, 122);
  ctx.clip();
  ctx.translate(821, 113);
  ctx.rotate(state.rollRad);
  const stbyPitch = ((state.pitchRad * 180) / Math.PI) * 3.4;
  ctx.fillStyle = '#0284c7';
  ctx.fillRect(-120, -140 + stbyPitch, 240, 140);
  ctx.fillStyle = '#78350f';
  ctx.fillRect(-120, stbyPitch, 240, 140);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-100, stbyPitch);
  ctx.lineTo(100, stbyPitch);
  ctx.stroke();
  ctx.restore();
  ctx.fillStyle = '#4ade80';
  ctx.font = 'bold 14px monospace';
  ctx.fillText(`${Math.round(state.iasKt)}KT`, 758, 206);
  ctx.fillStyle = '#38bdf8';
  ctx.fillText(`${Math.round(state.altitudeMeters * METERS_TO_FEET)}FT`, 758, 230);

  drawFrame(746, 264, 150, 232, 'GEAR / FLP');
  ctx.fillStyle = state.gearDeploy > 0.9 ? '#22c55e' : '#f59e0b';
  ctx.font = 'bold 19px monospace';
  ctx.fillText(state.gearDeploy > 0.9 ? '3 GREEN' : state.gearDeploy < 0.1 ? 'GEAR UP' : 'TRANSIT', 762, 326);
  ctx.fillStyle = '#38bdf8';
  ctx.font = 'bold 20px monospace';
  ctx.fillText(`FLP ${Math.round(state.flapsDeg)}°`, 762, 374);
  ctx.fillStyle = inputs.parkingBrake ? '#ef4444' : '#94a3b8';
  ctx.font = 'bold 16px monospace';
  ctx.fillText(inputs.parkingBrake ? 'PKB SET' : 'BRK NORM', 762, 420);
  ctx.fillStyle = state.spoilersDeploy > 0.1 ? '#f59e0b' : '#64748b';
  ctx.fillText(state.spoilersDeploy > 0.1 ? 'SPD BRK' : 'SPLR RET', 762, 456);

  drawFrame(
    912,
    16,
    388,
    236,
    isConcorde
      ? 'CONCORDE (4 × OLYMPUS 593)'
      : isA380
      ? 'A380 E/WD (4 × TRENT 970)'
      : isAirbus
      ? 'A320 ECAM E/WD'
      : 'UPPER EICAS'
  );
  const drawMiniGauge = (gx: number, gy: number, r: number, lbl: string, val: number, max: number) => {
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.arc(gx, gy, r, Math.PI * 0.75, Math.PI * 2.25);
    ctx.stroke();

    const frac = Math.max(0, Math.min(1, val / max));
    ctx.strokeStyle = frac > 0.94 ? '#ef4444' : '#22c55e';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.arc(gx, gy, r, Math.PI * 0.75, Math.PI * 0.75 + frac * Math.PI * 1.5);
    ctx.stroke();

    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 16px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(val.toFixed(0), gx, gy + 6);
    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 12px monospace';
    ctx.fillText(lbl, gx, gy + r + 14);
    ctx.textAlign = 'left';
  };

  if (isQuad) {
    drawMiniGauge(968, 100, 32, 'ENG 1', state.n1Left, 105);
    drawMiniGauge(1058, 100, 32, 'ENG 2', state.n1Left * 0.995, 105);
    drawMiniGauge(1148, 100, 32, 'ENG 3', state.n1Right * 0.995, 105);
    drawMiniGauge(1238, 100, 32, 'ENG 4', state.n1Right, 105);
  } else {
    drawMiniGauge(1015, 102, 38, 'N1 ENG 1', state.n1Left, 105);
    drawMiniGauge(1195, 102, 38, 'N1 ENG 2', state.n1Right, 105);
  }

  ctx.fillStyle = '#fbbf24';
  ctx.font = 'bold 16px monospace';
  ctx.fillText(`EGT ${Math.round(state.egtC)}°C`, 932, 200);
  ctx.fillStyle = '#38bdf8';
  ctx.fillText(`FOB ${Math.round(state.fuelKg).toLocaleString()} KG`, 1074, 200);
  ctx.fillStyle = '#22c55e';
  ctx.font = 'bold 14px monospace';
  ctx.fillText(`GW ${Math.round(state.totalMassKg / 1000)}T · PHASE ${state.phase}`, 932, 230);

  drawFrame(912, 264, 388, 232, 'LOWER SYS / FLT CTL');
  ctx.fillStyle = '#cbd5e1';
  ctx.font = 'bold 15px monospace';
  ctx.fillText(`HYD A ${Math.round(state.hydPressurePsiA)} PSI`, 930, 320);
  ctx.fillText(`HYD B ${Math.round(state.hydPressurePsiB)} PSI`, 1110, 320);
  ctx.fillText(`DC ${state.busVoltageDc.toFixed(1)}V · CAB ${Math.round(state.cabinAltitudeFt)}FT`, 930, 352);

  const drawCtrlBar = (bx: number, by: number, label: string, val: number) => {
    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 12px monospace';
    ctx.fillText(label, bx, by);
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(bx + 54, by - 11, 110, 14);
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(bx + 54, by - 11, 110, 14);
    const mid = bx + 54 + 55;
    const pos = mid + THREE.MathUtils.clamp(val, -1, 1) * 48;
    ctx.fillStyle = '#22c55e';
    ctx.fillRect(pos - 4, by - 10, 8, 12);
  };

  drawCtrlBar(930, 396, 'AIL', state.aileronDeflect);
  drawCtrlBar(1112, 396, 'ELEV', state.elevatorDeflect);
  drawCtrlBar(930, 434, 'RUD', state.rudderDeflect);
  drawCtrlBar(1112, 434, 'THR', inputs.throttle * 2 - 1);

  ctx.fillStyle = '#38bdf8';
  ctx.font = 'bold 14px monospace';
  ctx.fillText(`AOA ${state.aoaDeg.toFixed(1)}° · G-LOAD ${state.gLoad.toFixed(2)}G`, 930, 474);

  drawNd(1316, 16, 340, 480, 'F/O MAP ND');
  drawPfd(1672, 16, 360, 480, 'F/O PFD');
}

function drawMcpFcuCanvas(
  ctx: CanvasRenderingContext2D,
  state: FlightState,
  autopilot: AutopilotState | undefined,
  aircraftId: AircraftId
) {
  const coreId = resolveCoreAircraftId(aircraftId);
  const extraMeta = getExtraAircraftMeta(aircraftId);
  const isAirbus = extraMeta
    ? extraMeta.spec.cockpitStyle === 'airbus'
    : coreId === 'a320' || coreId === 'a380';
  ctx.fillStyle = '#141c2b';
  ctx.fillRect(0, 0, 1024, 160);
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, 1016, 152);

  const ias = autopilot?.targetSpeedKt ?? Math.round(state.iasKt);
  const hdg = autopilot?.targetHeadingDeg ?? Math.round(((state.headingRad * 180) / Math.PI + 360) % 360);
  const alt = autopilot?.targetAltitudeFt ?? 5000;
  const vs = autopilot?.targetVsFpm ?? 1500;

  const drawWindow = (x: number, title: string, value: string, active: boolean) => {
    ctx.fillStyle = '#cbd5e1';
    ctx.font = 'bold 15px monospace';
    ctx.fillText(title, x + 8, 32);
    ctx.fillStyle = '#020617';
    ctx.fillRect(x, 42, 164, 52);
    ctx.strokeStyle = active ? '#22c55e' : '#334155';
    ctx.lineWidth = 2;
    ctx.strokeRect(x, 42, 164, 52);
    ctx.fillStyle = isAirbus ? '#fbbf24' : '#fb923c';
    ctx.font = 'bold 34px monospace';
    ctx.fillText(value, x + 14, 80);

    ctx.fillStyle = active ? '#22c55e' : '#1e293b';
    ctx.fillRect(x + 26, 108, 110, 30);
    ctx.fillStyle = active ? '#020617' : '#94a3b8';
    ctx.font = 'bold 15px monospace';
    ctx.fillText(active ? 'ENGAGED' : 'ARM / OFF', x + 38, 128);
  };

  drawWindow(32, isAirbus ? 'SPD / MACH' : 'IAS / MACH', `${ias.toString().padStart(3, '0')}`, Boolean(autopilot?.speedHold));
  drawWindow(226, 'HDG / TRK', `${hdg.toString().padStart(3, '0')}°`, Boolean(autopilot?.headingHold || autopilot?.lnav));

  ctx.fillStyle = autopilot?.engaged ? '#22c55e' : '#1e293b';
  ctx.fillRect(422, 34, 180, 44);
  ctx.fillStyle = autopilot?.engaged ? '#020617' : '#e2e8f0';
  ctx.font = 'bold 20px monospace';
  ctx.fillText(isAirbus ? 'AP1  MANAGED' : 'CMD A  MASTER', 438, 63);

  ctx.fillStyle = autopilot?.flightDirector ? '#38bdf8' : '#1e293b';
  ctx.fillRect(422, 92, 84, 44);
  ctx.fillStyle = autopilot?.flightDirector ? '#020617' : '#94a3b8';
  ctx.font = 'bold 18px monospace';
  ctx.fillText('FD', 452, 120);

  ctx.fillStyle = autopilot?.speedHold ? '#22c55e' : '#1e293b';
  ctx.fillRect(518, 92, 84, 44);
  ctx.fillStyle = autopilot?.speedHold ? '#020617' : '#94a3b8';
  ctx.fillText(isAirbus ? 'A/THR' : 'A/T', 534, 120);

  drawWindow(634, 'ALTITUDE', `${alt.toString().padStart(5, '0')}`, Boolean(autopilot?.altitudeHold));
  drawWindow(828, 'VERT SPD', `${vs >= 0 ? '+' : ''}${vs}`, Boolean(autopilot?.vsHold));
}

function drawHudCombinerCanvas(
  ctx: CanvasRenderingContext2D,
  state: FlightState,
  inputs: ControlInputs
) {
  const w = 512;
  const h = 384;
  ctx.clearRect(0, 0, w, h);

  const cx = w * 0.5;
  const cy = h * 0.5;

  ctx.save();
  ctx.beginPath();
  ctx.rect(86, 48, w - 172, h - 96);
  ctx.clip();
  ctx.translate(cx, cy);
  ctx.rotate(state.rollRad);
  const pitchPx = ((state.pitchRad * 180) / Math.PI) * 8.5;

  ctx.strokeStyle = '#22ff66';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(-140, pitchPx);
  ctx.lineTo(-28, pitchPx);
  ctx.moveTo(28, pitchPx);
  ctx.lineTo(140, pitchPx);
  ctx.stroke();

  ctx.lineWidth = 2;
  for (let deg = -15; deg <= 15; deg += 5) {
    if (deg === 0) continue;
    const py = pitchPx - deg * 8.5;
    if (deg < 0) ctx.setLineDash([6, 4]);
    else ctx.setLineDash([]);
    ctx.beginPath();
    ctx.moveTo(-58, py);
    ctx.lineTo(-22, py);
    ctx.moveTo(22, py);
    ctx.lineTo(58, py);
    ctx.stroke();
  }
  ctx.setLineDash([]);
  ctx.restore();

  // Flight Path Vector (FPV) Bird
  ctx.strokeStyle = '#22ff66';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(cx, cy, 10, 0, Math.PI * 2);
  ctx.moveTo(cx - 26, cy);
  ctx.lineTo(cx - 10, cy);
  ctx.moveTo(cx + 10, cy);
  ctx.lineTo(cx + 26, cy);
  ctx.moveTo(cx, cy - 10);
  ctx.lineTo(cx, cy - 22);
  ctx.stroke();

  ctx.fillStyle = '#22ff66';
  ctx.font = 'bold 26px monospace';
  ctx.fillText(Math.round(state.iasKt).toString().padStart(3, '0'), 14, cy + 9);
  ctx.font = 'bold 14px monospace';
  ctx.fillText(`THR ${Math.round(inputs.throttle * 100)}%`, 12, cy + 36);

  const altFt = Math.round(state.altitudeMeters * METERS_TO_FEET);
  ctx.font = 'bold 24px monospace';
  ctx.fillText(altFt.toString(), w - 92, cy + 9);
  ctx.font = 'bold 14px monospace';
  ctx.fillText(`RA ${Math.round(state.aglMeters * METERS_TO_FEET)}`, w - 88, cy + 36);

  const hdg = Math.round(((state.headingRad * 180) / Math.PI + 360) % 360);
  ctx.font = 'bold 22px monospace';
  ctx.textAlign = 'center';
  ctx.fillText(`${hdg.toString().padStart(3, '0')}°`, cx, 34);

  ctx.font = 'bold 15px monospace';
  ctx.fillText(
    `AOA ${state.aoaDeg.toFixed(1)}°  FLP ${Math.round(state.flapsDeg)}°  ${
      state.gearDeploy > 0.9 ? 'GEAR DN' : 'GEAR UP'
    }`,
    cx,
    h - 18
  );
  ctx.textAlign = 'left';
}

function drawEfbTabletCanvas(
  ctx: CanvasRenderingContext2D,
  state: FlightState,
  aircraftId: AircraftId
) {
  ctx.fillStyle = '#0b1322';
  ctx.fillRect(0, 0, 384, 512);
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 4;
  ctx.strokeRect(6, 6, 372, 500);

  ctx.fillStyle = '#38bdf8';
  ctx.font = 'bold 22px monospace';
  ctx.fillText('ymAx EFB PRO', 24, 42);

  const coreId = resolveCoreAircraftId(aircraftId);
  const extraMeta = getExtraAircraftMeta(aircraftId);
  const title = extraMeta
    ? extraMeta.spec.name.toUpperCase().slice(0, 22)
    : coreId === 'concorde'
    ? 'CONCORDE SUPERSONIC'
    : coreId === 'a380'
    ? 'AIRBUS A380-800'
    : coreId === 'a320'
    ? 'AIRBUS A320'
    : coreId === 'atr72'
    ? 'ATR 72-600 TURBOPROP'
    : coreId === 'es30'
    ? 'HEART AEROSPACE ES-30'
    : 'BOEING B738 ER';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 24px monospace';
  ctx.fillText(title, 24, 82);

  ctx.fillStyle = '#22c55e';
  ctx.font = 'bold 16px monospace';
  ctx.fillText(
    extraMeta
      ? extraMeta.spec.category.toUpperCase().slice(0, 26)
      : coreId === 'concorde'
      ? 'HYPER-SUPERSONIC DELTA'
      : coreId === 'a380'
      ? 'FBW HEAVY SUPERJUMBO'
      : coreId === 'a320'
      ? 'AIRBUS FBW NORMAL LAW'
      : coreId === 'atr72'
      ? 'TWIN TURBOPROP REGIONAL'
      : coreId === 'es30'
      ? 'ALL-ELECTRIC 4-MOTOR'
      : 'BOEING DIRECT CONTROL',
    24,
    112
  );

  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(24, 130);
  ctx.lineTo(360, 130);
  ctx.stroke();

  const rows: Array<[string, string]> = [
    ['GROSS WT', `${Math.round(state.totalMassKg).toLocaleString()} KG`],
    ['FUEL', `${Math.round(state.fuelKg).toLocaleString()} KG`],
    ['V1 / VR', `${state.v1Kt} / ${state.vRotateKt} KT`],
    ['V2 CLIMB', `${state.v2Kt} KT`],
    ['FLAPS', `${Math.round(state.flapsDeg)}°`],
    ['NEAREST', state.nearestAirportIcao || 'NONE'],
    ['DIST', `${state.nearestAirportDistNm.toFixed(1)} NM`],
    ['RUNWAY', state.activeRunwayIdent || 'AIRBORNE'],
    ['PHASE', state.phase],
  ];

  rows.forEach(([k, v], i) => {
    const y = 168 + i * 35;
    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 16px monospace';
    ctx.fillText(k, 24, y);
    ctx.fillStyle = '#f8fafc';
    ctx.fillText(v, 168, y);
  });
}

/**
 * Builds ONE single swept-back vertical stabilizer with a flush, integrated hinged rudder
 * along the exact swept trailing edge (zero gap, zero double-fin look).
 */
function buildSweptTailAndRudder(
  parent: THREE.Group,
  tailMat: THREE.Material,
  opts: {
    baseY: number;
    baseZ: number;
    dorsalLeadZ: number;
    rootLeadZ: number;
    tipLeadZ: number;
    tipHingeZ: number;
    rootHingeZ: number;
    height: number;
    finThickness: number;
    rudderRootChord: number;
    rudderTipChord: number;
    rudderThickness: number;
  }
): THREE.Group {
  const {
    baseY,
    baseZ,
    dorsalLeadZ,
    rootLeadZ,
    tipLeadZ,
    tipHingeZ,
    rootHingeZ,
    height,
    finThickness,
    rudderRootChord,
    rudderTipChord,
    rudderThickness,
  } = opts;

  // Fixed vertical stabilizer fin (drawn in shapeX = local +Z, shapeY = local +Y)
  const finShape = new THREE.Shape();
  finShape.moveTo(dorsalLeadZ, 0);
  finShape.lineTo(rootLeadZ, height * 0.14);
  finShape.lineTo(tipLeadZ, height);
  finShape.lineTo(tipHingeZ, height);
  finShape.lineTo(rootHingeZ, 0);
  finShape.closePath();

  const finGeo = new THREE.ExtrudeGeometry(finShape, {
    depth: finThickness,
    bevelEnabled: true,
    bevelThickness: finThickness * 0.16,
    bevelSize: finThickness * 0.14,
    bevelSegments: 2,
  });
  // Center thickness along Z before rotateY(-PI/2) so thickness ends up centered along X
  finGeo.translate(0, 0, -finThickness * 0.5);
  finGeo.rotateY(-Math.PI / 2);
  normalizeTailGeometryUVs(finGeo, 0, 0.78);

  const finMesh = new THREE.Mesh(finGeo, tailMat);
  finMesh.position.set(0, baseY, baseZ);
  finMesh.castShadow = true;
  parent.add(finMesh);

  // Flush hinged rudder aligned EXACTLY with the swept trailing edge hinge line
  const dzHinge = tipHingeZ - rootHingeZ;
  const hingeSweepRad = Math.atan2(dzHinge, height);
  const hingeLen = Math.hypot(dzHinge, height);

  const rudderHingeFrame = new THREE.Group();
  rudderHingeFrame.position.set(0, baseY, baseZ + rootHingeZ);
  // +X rotation tilts local +Y backward toward +Z along the exact trailing-edge sweep angle
  rudderHingeFrame.rotation.x = hingeSweepRad;

  const rudderPivot = new THREE.Group();
  rudderHingeFrame.add(rudderPivot);

  const rudderShape = new THREE.Shape();
  rudderShape.moveTo(-0.08, 0.04);
  rudderShape.lineTo(rudderRootChord, 0.14);
  rudderShape.lineTo(rudderTipChord, hingeLen - 0.12);
  rudderShape.lineTo(-0.08, hingeLen - 0.04);
  rudderShape.closePath();

  const rudderGeo = new THREE.ExtrudeGeometry(rudderShape, {
    depth: rudderThickness,
    bevelEnabled: true,
    bevelThickness: rudderThickness * 0.15,
    bevelSize: rudderThickness * 0.12,
    bevelSegments: 2,
  });
  rudderGeo.translate(0, 0, -rudderThickness * 0.5);
  rudderGeo.rotateY(-Math.PI / 2);
  normalizeTailGeometryUVs(rudderGeo, 0.78, 1.0);

  const rudderMesh = new THREE.Mesh(rudderGeo, tailMat);
  rudderMesh.castShadow = true;
  rudderPivot.add(rudderMesh);

  parent.add(rudderHingeFrame);
  return rudderPivot;
}

export function createBoeing737(
  initialLivery: LiveryConfig,
  initialAircraftId: AircraftId = 'b738'
): Boeing737Model {
  let currentAircraftId: AircraftId = initialAircraftId;
  let currentLivery: LiveryConfig = initialLivery;
  let activeCustomization: AircraftCustomization | null = null;

  const root = new THREE.Group();
  const exteriorGroup = new THREE.Group();
  const proceduralGroup = new THREE.Group();
  const narrowBodyGroup = new THREE.Group();
  const a380Group = new THREE.Group();
  const concordeGroup = new THREE.Group();
  const atr72Group = new THREE.Group();
  const es30Group = new THREE.Group();
  const c172Group = new THREE.Group();
  const kingair350Group = new THREE.Group();
  const learjet45Group = new THREE.Group();
  const b737_700Group = new THREE.Group();
  const b737_max8Group = new THREE.Group();
  const b787_9Group = new THREE.Group();
  const cyberflyGroup = new THREE.Group();
  const cyberflyRig = createCarRig('cyberfly');
  // Tire contact height in physics.ts is 1.45m; carModels builds nose along +Z while Flight Sim flies -Z.
  cyberflyRig.root.position.set(0, -1.45, 0);
  cyberflyRig.root.rotation.y = Math.PI;
  cyberflyGroup.add(cyberflyRig.root);
  let cyberflyWingAnim = 1.0;

  const uniqueExtraContainer = new THREE.Group();
  let activeUniqueRig: UniqueAircraftRig | null = null;
  let activeUniqueId: ExtraAircraftId | null = null;

  proceduralGroup.add(
    narrowBodyGroup,
    a380Group,
    concordeGroup,
    atr72Group,
    es30Group,
    c172Group,
    kingair350Group,
    learjet45Group,
    b737_700Group,
    b737_max8Group,
    b787_9Group,
    cyberflyGroup,
    uniqueExtraContainer
  );
  exteriorGroup.add(proceduralGroup);
  root.add(exteriorGroup);

  const cockpitGroup = new THREE.Group();
  root.add(cockpitGroup);

  let fuselageTex = createFuselageTexture(initialLivery, initialAircraftId);
  let tailTex = createTailTexture(initialLivery, initialAircraftId);
  const plumeTex = createSoftPlumeTexture();

  const fuselageMat = new THREE.MeshPhysicalMaterial({
    map: fuselageTex,
    roughness: 0.22,
    metalness: 0.12,
    clearcoat: 0.78,
    clearcoatRoughness: 0.14,
  });

  const wingMat = new THREE.MeshStandardMaterial({
    color: 0xdbe2ea,
    roughness: 0.32,
    metalness: 0.3,
  });

  const darkMetalMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.36,
    metalness: 0.78,
  });

  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.14,
    metalness: 0.94,
  });

  const cowlingMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(initialLivery.engineCowling),
    roughness: 0.24,
    metalness: 0.22,
    clearcoat: 0.75,
  });

  const tailMat = new THREE.MeshPhysicalMaterial({
    map: tailTex,
    roughness: 0.24,
    metalness: 0.14,
    clearcoat: 0.68,
  });

  const wingletMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(initialLivery.wingletColor),
    roughness: 0.22,
    metalness: 0.2,
    clearcoat: 0.72,
  });

  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x15181e,
    roughness: 0.88,
    metalness: 0.05,
  });

  // Shared animation arrays
  const spinningWheels: THREE.Object3D[] = [];
  const leftFanDisks: THREE.Group[] = [];
  const rightFanDisks: THREE.Group[] = [];
  const reverserSleeves: Array<{ mesh: THREE.Mesh; baseZ: number }> = [];
  const narrowContrails: THREE.Mesh[] = [];
  const a380Contrails: THREE.Mesh[] = [];

  const contrailMat = new THREE.MeshBasicMaterial({
    color: 0xf8fafc,
    transparent: true,
    opacity: 0.0,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const cockpitGlassExteriorMat = new THREE.MeshPhysicalMaterial({
    color: 0x06101f,
    roughness: 0.06,
    metalness: 0.72,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    side: THREE.DoubleSide,
  });

  const cockpitFrameMat = new THREE.MeshStandardMaterial({
    color: 0xdbe4ee,
    roughness: 0.32,
    metalness: 0.25,
    side: THREE.DoubleSide,
  });

  const createWheelPair = (radius: number, width: number, trackHalf: number) => {
    const axleGroup = new THREE.Group();
    [-trackHalf, trackHalf].forEach((xOff) => {
      const wheel = new THREE.Group();
      const tire = new THREE.Mesh(
        new THREE.CylinderGeometry(radius, radius, width, 18),
        tireMat
      );
      tire.rotation.z = Math.PI / 2;
      tire.castShadow = true;
      wheel.add(tire);

      const hub = new THREE.Mesh(
        new THREE.CylinderGeometry(radius * 0.48, radius * 0.48, width + 0.04, 12),
        chromeMat
      );
      hub.rotation.z = Math.PI / 2;
      wheel.add(hub);

      const spoke = new THREE.Mesh(
        new THREE.BoxGeometry(width + 0.06, radius * 0.85, 0.07),
        darkMetalMat
      );
      wheel.add(spoke);

      wheel.position.set(xOff, 0, 0);
      axleGroup.add(wheel);
      spinningWheels.push(wheel);
    });
    return axleGroup;
  };

  // =========================================================================
  // A. NARROW-BODY AIRCRAFT (BOEING 737-800 NG & AIRBUS A320-214)
  // =========================================================================
  const lathePoints: THREE.Vector2[] = [
    new THREE.Vector2(0.0, -19.8),
    new THREE.Vector2(0.42, -19.55),
    new THREE.Vector2(0.95, -18.9),
    new THREE.Vector2(1.42, -17.8),
    new THREE.Vector2(1.74, -16.4),
    new THREE.Vector2(1.88, -14.8),
    new THREE.Vector2(1.88, 9.2),
    new THREE.Vector2(1.72, 12.2),
    new THREE.Vector2(1.38, 15.0),
    new THREE.Vector2(0.88, 17.6),
    new THREE.Vector2(0.38, 19.3),
    new THREE.Vector2(0.18, 19.75),
    new THREE.Vector2(0.0, 19.78),
  ];

  const latheGeom = new THREE.LatheGeometry(lathePoints, 48);
  latheGeom.rotateX(Math.PI / 2);
  latheGeom.scale(1.0, 1.06, 1.0);
  linearizeFuselageUVs(latheGeom);
  const fuselageMesh = new THREE.Mesh(latheGeom, fuselageMat);
  fuselageMesh.castShadow = true;
  fuselageMesh.receiveShadow = true;
  narrowBodyGroup.add(fuselageMesh);

  // Realistic 6-pane wrapped 3D airliner cockpit windshield seated flush on nose exterior
  const windshieldMesh = buildCockpitWindowAssembly(
    lathePoints,
    1.06,
    0,
    {
      zFrontBot: -18.25,
      zFrontTop: -17.35,
      zMidBot: -17.2,
      zMidTop: -16.65,
      zRearBot: -16.2,
      zRearTop: -16.05,
    },
    cockpitGlassExteriorMat,
    cockpitFrameMat
  );
  narrowBodyGroup.add(windshieldMesh);

  const fairingGeom = new THREE.CapsuleGeometry(2.05, 8.2, 12, 20);
  fairingGeom.rotateX(Math.PI / 2);
  fairingGeom.scale(1.06, 0.56, 1.0);
  const fairingMesh = new THREE.Mesh(fairingGeom, wingMat);
  fairingMesh.position.set(0, -1.05, -0.5);
  fairingMesh.castShadow = true;
  narrowBodyGroup.add(fairingMesh);

  const apuPipe = new THREE.Mesh(
    new THREE.CylinderGeometry(0.16, 0.24, 0.65, 16),
    darkMetalMat
  );
  apuPipe.rotation.x = Math.PI / 2;
  apuPipe.position.set(0, 0.08, 19.65);
  narrowBodyGroup.add(apuPipe);

  const satcomDome = new THREE.Mesh(new THREE.SphereGeometry(0.48, 16, 12), fuselageMat);
  satcomDome.scale.set(0.65, 0.35, 2.3);
  satcomDome.position.set(0, 2.02, -4.2);
  narrowBodyGroup.add(satcomDome);

  // Realistic VHF communication dorsal & ventral blade antennas + nose pitot probes
  const vhfTop1 = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.42, 0.55), wingMat);
  vhfTop1.position.set(0, 2.15, -11.2);
  vhfTop1.rotation.x = 0.25;
  narrowBodyGroup.add(vhfTop1);

  const vhfTop2 = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.36, 0.48), wingMat);
  vhfTop2.position.set(0, 2.06, 5.4);
  vhfTop2.rotation.x = 0.28;
  narrowBodyGroup.add(vhfTop2);

  const vhfBelly = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.32, 0.42), darkMetalMat);
  vhfBelly.position.set(0, -2.02, -8.5);
  vhfBelly.rotation.x = -0.25;
  narrowBodyGroup.add(vhfBelly);

  [-1, 1].forEach((side) => {
    const pitot = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.025, 0.32, 6), chromeMat);
    pitot.rotation.x = Math.PI / 2;
    pitot.position.set(1.38 * side, -0.25, -17.3);
    narrowBodyGroup.add(pitot);

    const staticPort = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.03, 10), chromeMat);
    staticPort.rotation.z = Math.PI / 2;
    staticPort.position.set(1.75 * side, -0.35, -15.6);
    narrowBodyGroup.add(staticPort);
  });

  // Realistic dark carbon-fiber weather radar nose tip ring
  const noseTipRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.82, 0.022, 8, 28),
    darkMetalMat
  );
  noseTipRing.position.set(0, 0, -18.96);
  narrowBodyGroup.add(noseTipRing);

  const lowerScimitars: THREE.Mesh[] = [];
  const buildSweptWing = (side: -1 | 1) => {
    const wingGroup = new THREE.Group();
    const shape = new THREE.Shape();
    shape.moveTo(0, -3.5);
    shape.lineTo(16.2 * side, 2.6);
    shape.lineTo(16.2 * side, 4.35);
    shape.lineTo(4.2 * side, 3.0);
    shape.lineTo(0, 3.4);
    shape.closePath();

    const wingGeo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.42,
      bevelEnabled: true,
      bevelThickness: 0.14,
      bevelSize: 0.16,
      bevelSegments: 3,
    });
    wingGeo.rotateX(Math.PI / 2);
    const wingMesh = new THREE.Mesh(wingGeo, wingMat);
    wingMesh.castShadow = true;
    wingMesh.receiveShadow = true;
    wingGroup.add(wingMesh);

    const slat = new THREE.Mesh(new THREE.BoxGeometry(16.6, 0.18, 0.36), chromeMat);
    slat.position.set(8.1 * side, -0.14, -0.5);
    slat.rotation.y = -0.36 * side;
    wingGroup.add(slat);

    [4.4, 7.8, 11.2].forEach((span) => {
      const canoe = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 1.7, 6, 10), wingMat);
      canoe.rotation.x = Math.PI / 2;
      canoe.position.set(span * side, -0.52, 2.65 + (span / 16) * 1.45);
      wingGroup.add(canoe);
    });

    const upperWingletShape = new THREE.Shape();
    upperWingletShape.moveTo(0, 0);
    upperWingletShape.lineTo(1.55, 0);
    upperWingletShape.lineTo(0.85, 2.55);
    upperWingletShape.lineTo(0.25, 2.55);
    upperWingletShape.closePath();
    const upperWingletGeo = new THREE.ExtrudeGeometry(upperWingletShape, {
      depth: 0.08,
      bevelEnabled: true,
      bevelThickness: 0.03,
      bevelSize: 0.03,
      bevelSegments: 2,
    });
    upperWingletGeo.rotateY(Math.PI / 2);
    const upperWinglet = new THREE.Mesh(upperWingletGeo, wingletMat);
    upperWinglet.position.set(16.2 * side, -0.1, 4.25);
    upperWinglet.rotation.z = -0.18 * side;
    upperWinglet.castShadow = true;
    wingGroup.add(upperWinglet);

    const lowerWinglet = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.95, 0.55), wingletMat);
    lowerWinglet.position.set(16.38 * side, -0.55, 3.65);
    lowerWinglet.rotation.z = 0.25 * side;
    wingGroup.add(lowerWinglet);
    lowerScimitars.push(lowerWinglet);

    const flapPivot = new THREE.Group();
    flapPivot.position.set(6.5 * side, -0.22, 3.25);
    flapPivot.rotation.y = -0.12 * side;
    const flapMesh = new THREE.Mesh(new THREE.BoxGeometry(7.8, 0.14, 1.15), wingMat);
    flapMesh.position.set(0, 0, 0.55);
    flapMesh.castShadow = true;
    flapPivot.add(flapMesh);
    wingGroup.add(flapPivot);

    const spoilerPivot = new THREE.Group();
    spoilerPivot.visible = false;
    wingGroup.add(spoilerPivot);

    const aileronPivot = new THREE.Group();
    aileronPivot.position.set(13.2 * side, -0.16, 3.9);
    aileronPivot.rotation.y = -0.18 * side;
    const aileronMesh = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.12, 0.78), wingMat);
    aileronMesh.position.set(0, 0, 0.36);
    aileronPivot.add(aileronMesh);
    wingGroup.add(aileronPivot);

    wingGroup.position.set(1.88 * side, -0.78, -1.65);
    wingGroup.rotation.z = 0.095 * side;
    narrowBodyGroup.add(wingGroup);

    return { flapPivot, spoilerPivot, aileronPivot };
  };

  const leftWingParts = buildSweptWing(-1);
  const rightWingParts = buildSweptWing(1);

  // SINGLE Swept-Back Narrow-Body Vertical Stabilizer + Flush Integrated Rudder
  const rudderPivot = buildSweptTailAndRudder(narrowBodyGroup, tailMat, {
    baseY: 1.0,
    baseZ: 11.4,
    dorsalLeadZ: -1.4,
    rootLeadZ: 0.4,
    tipLeadZ: 5.5,
    tipHingeZ: 6.95,
    rootHingeZ: 5.2,
    height: 7.4,
    finThickness: 0.32,
    rudderRootChord: 1.65,
    rudderTipChord: 1.12,
    rudderThickness: 0.24,
  });

  const buildHStab = (side: -1 | 1) => {
    const hShape = new THREE.Shape();
    hShape.moveTo(0, -1.6);
    hShape.lineTo(6.9 * side, 1.3);
    hShape.lineTo(6.9 * side, 2.4);
    hShape.lineTo(0, 1.7);
    hShape.closePath();

    const hGeo = new THREE.ExtrudeGeometry(hShape, {
      depth: 0.2,
      bevelEnabled: true,
      bevelThickness: 0.06,
      bevelSize: 0.06,
      bevelSegments: 2,
    });
    hGeo.rotateX(Math.PI / 2);
    const hMesh = new THREE.Mesh(hGeo, wingMat);
    hMesh.position.set(0.55 * side, 0.92, 16.25);
    hMesh.rotation.z = 0.11 * side;
    hMesh.castShadow = true;
    narrowBodyGroup.add(hMesh);

    const elevPivot = new THREE.Group();
    elevPivot.position.set(3.75 * side, 1.25, 18.0);
    elevPivot.rotation.z = 0.11 * side;
    elevPivot.rotation.y = -0.19 * side;
    const elevMesh = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.12, 0.85), wingMat);
    elevMesh.position.set(0, 0, 0.4);
    elevPivot.add(elevMesh);
    narrowBodyGroup.add(elevPivot);
    return elevPivot;
  };

  const leftElevator = buildHStab(-1);
  const rightElevator = buildHStab(1);

  const buildTurbofanEngine = (
    parent: THREE.Group,
    pos: [number, number, number],
    radius: number,
    length: number,
    side: -1 | 1,
    contrailList: THREE.Mesh[]
  ) => {
    const engGroup = new THREE.Group();
    engGroup.position.set(pos[0], pos[1], pos[2]);

    const pylon = new THREE.Mesh(
      new THREE.BoxGeometry(radius * 0.42, radius * 1.35, length * 0.96),
      wingMat
    );
    pylon.position.set(0, radius * 0.9, length * 0.26);
    pylon.castShadow = true;
    engGroup.add(pylon);

    const nacelleGeo = new THREE.CylinderGeometry(radius, radius * 1.05, length, 28, 1, true);
    nacelleGeo.rotateX(Math.PI / 2);
    nacelleGeo.scale(1.03, 0.96, 1.0);
    const nacelle = new THREE.Mesh(nacelleGeo, cowlingMat);
    nacelle.castShadow = true;
    engGroup.add(nacelle);

    const lipGeo = new THREE.TorusGeometry(radius * 0.99, radius * 0.12, 14, 28);
    lipGeo.scale(1.03, 0.96, 1.0);
    const lip = new THREE.Mesh(lipGeo, chromeMat);
    lip.position.set(0, 0, -length * 0.49);
    engGroup.add(lip);

    const intakeInner = new THREE.Mesh(
      new THREE.CylinderGeometry(radius * 0.9, radius * 0.86, length * 0.36, 24),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.7, side: THREE.BackSide })
    );
    intakeInner.rotation.x = Math.PI / 2;
    intakeInner.position.set(0, 0, -length * 0.32);
    engGroup.add(intakeInner);

    const fanGroup = new THREE.Group();
    fanGroup.position.set(0, 0, -length * 0.39);
    const spinner = new THREE.Mesh(
      new THREE.ConeGeometry(radius * 0.26, radius * 0.72, 18),
      darkMetalMat
    );
    spinner.rotation.x = -Math.PI / 2;
    fanGroup.add(spinner);

    const spiralDot = new THREE.Mesh(
      new THREE.SphereGeometry(radius * 0.055, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0xffffff })
    );
    spiralDot.position.set(radius * 0.11, radius * 0.07, -radius * 0.12);
    fanGroup.add(spiralDot);

    const bladeGeo = new THREE.BoxGeometry(radius * 0.15, radius * 0.84, 0.04);
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2;
      const blade = new THREE.Mesh(bladeGeo, darkMetalMat);
      blade.position.set(Math.cos(a) * radius * 0.45, Math.sin(a) * radius * 0.45, 0);
      blade.rotation.z = a - Math.PI / 2;
      blade.rotation.y = 0.42;
      fanGroup.add(blade);
    }
    engGroup.add(fanGroup);
    if (side < 0) leftFanDisks.push(fanGroup);
    else rightFanDisks.push(fanGroup);

    const revGeo = new THREE.CylinderGeometry(
      radius * 1.06,
      radius * 0.98,
      length * 0.31,
      24,
      1,
      true
    );
    revGeo.rotateX(Math.PI / 2);
    revGeo.scale(1.03, 0.96, 1.0);
    const revMesh = new THREE.Mesh(revGeo, cowlingMat);
    const baseZ = length * 0.34;
    revMesh.position.set(0, 0, baseZ);
    engGroup.add(revMesh);
    reverserSleeves.push({ mesh: revMesh, baseZ });

    const nozzle = new THREE.Mesh(
      new THREE.CylinderGeometry(radius * 0.52, radius * 0.74, length * 0.38, 20),
      darkMetalMat
    );
    nozzle.rotation.x = Math.PI / 2;
    nozzle.position.set(0, 0, length * 0.61);
    engGroup.add(nozzle);

    const plug = new THREE.Mesh(
      new THREE.ConeGeometry(radius * 0.3, length * 0.31, 16),
      chromeMat
    );
    plug.rotation.x = Math.PI / 2;
    plug.position.set(0, 0, length * 0.82);
    engGroup.add(plug);

    // Volumetric High-Altitude Contrail Plume trailing behind exhaust
    const contrailLen = radius * 68;
    const contrailGeo = new THREE.CylinderGeometry(radius * 0.35, radius * 2.1, contrailLen, 10, 1, true);
    contrailGeo.rotateX(Math.PI / 2);
    const contrailMesh = new THREE.Mesh(contrailGeo, contrailMat);
    contrailMesh.position.set(0, 0, length * 0.9 + contrailLen * 0.5);
    engGroup.add(contrailMesh);
    contrailList.push(contrailMesh);

    parent.add(engGroup);
  };

  buildTurbofanEngine(narrowBodyGroup, [-5.55, -1.65, -2.6], 1.06, 3.7, -1, narrowContrails);
  buildTurbofanEngine(narrowBodyGroup, [5.55, -1.65, -2.6], 1.06, 3.7, 1, narrowContrails);

  // Narrow-Body Landing Gear (height 3.15 m)
  const noseGearPivot = new THREE.Group();
  noseGearPivot.position.set(0, -1.45, -15.3);
  const noseUpperStrut = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 1.15, 12), wingMat);
  noseUpperStrut.position.set(0, -0.52, 0);
  noseGearPivot.add(noseUpperStrut);

  const noseOleoGroup = new THREE.Group();
  noseOleoGroup.position.set(0, -1.25, 0);
  const nosePiston = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.65, 12), chromeMat);
  nosePiston.position.set(0, 0.25, 0);
  noseOleoGroup.add(nosePiston);
  noseOleoGroup.add(createWheelPair(0.38, 0.24, 0.24));
  noseGearPivot.add(noseOleoGroup);
  narrowBodyGroup.add(noseGearPivot);

  const buildNarrowMainGear = (side: -1 | 1) => {
    const pivot = new THREE.Group();
    pivot.position.set(3.05 * side, -1.35, 0.65);
    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 1.25, 12), wingMat);
    upper.position.set(0, -0.58, 0);
    pivot.add(upper);

    const brace = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 1.65, 8), darkMetalMat);
    brace.position.set(-0.65 * side, -0.45, 0);
    brace.rotation.z = -0.68 * side;
    pivot.add(brace);

    const oleo = new THREE.Group();
    oleo.position.set(0, -1.24, 0);
    const piston = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.72, 12), chromeMat);
    piston.position.set(0, 0.28, 0);
    oleo.add(piston);
    oleo.add(createWheelPair(0.56, 0.34, 0.38));
    pivot.add(oleo);

    narrowBodyGroup.add(pivot);
    return { pivot, oleo };
  };

  const leftMainGear = buildNarrowMainGear(-1);
  const rightMainGear = buildNarrowMainGear(1);

  // Touchdown Tire Smoke Puffs (billow behind main gear on touchdown)
  const tireSmokeMat = new THREE.MeshBasicMaterial({
    map: plumeTex,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const tireSmokePuffs: THREE.Mesh[] = [];
  [-3.1, 3.1].forEach((sx) => {
    for (let i = 0; i < 3; i++) {
      const puff = new THREE.Mesh(new THREE.PlaneGeometry(4.5 + i * 2.2, 4.5 + i * 2.2), tireSmokeMat);
      puff.rotation.x = -Math.PI / 2;
      puff.position.set(sx, -2.85, 2.2 + i * 3.8);
      root.add(puff);
      tireSmokePuffs.push(puff);
    }
  });

  // =========================================================================
  // B. AIRBUS A380-800 SUPERJUMBO (DOUBLE-DECK, 4 ENGINES, 79.8M WINGSPAN)
  // =========================================================================
  const a380LathePoints: THREE.Vector2[] = [
    new THREE.Vector2(0.0, -35.8),
    new THREE.Vector2(0.95, -35.1),
    new THREE.Vector2(1.95, -33.7),
    new THREE.Vector2(2.85, -31.5),
    new THREE.Vector2(3.45, -28.2),
    new THREE.Vector2(3.62, -24.5),
    new THREE.Vector2(3.62, 18.0),
    new THREE.Vector2(3.32, 23.2),
    new THREE.Vector2(2.65, 28.0),
    new THREE.Vector2(1.65, 32.5),
    new THREE.Vector2(0.75, 35.1),
    new THREE.Vector2(0.28, 36.1),
    new THREE.Vector2(0.0, 36.2),
  ];

  const a380FuseGeo = new THREE.LatheGeometry(a380LathePoints, 52);
  a380FuseGeo.rotateX(Math.PI / 2);
  a380FuseGeo.scale(1.0, 1.22, 1.0);
  linearizeFuselageUVs(a380FuseGeo);
  const a380FuseMesh = new THREE.Mesh(a380FuseGeo, fuselageMat);
  a380FuseMesh.position.set(0, 1.15, 0);
  a380FuseMesh.castShadow = true;
  a380FuseMesh.receiveShadow = true;
  a380Group.add(a380FuseMesh);

  // Realistic 6-pane A380 cockpit windshield cleanly seated on the iconic mid-lower nose brow
  const a380WindshieldMesh = buildCockpitWindowAssembly(
    a380LathePoints,
    1.22,
    1.15,
    {
      zFrontBot: -33.75,
      zFrontTop: -32.2,
      zMidBot: -31.8,
      zMidTop: -30.75,
      zRearBot: -29.85,
      zRearTop: -29.55,
    },
    cockpitGlassExteriorMat,
    cockpitFrameMat
  );
  a380Group.add(a380WindshieldMesh);

  const a380FairingGeo = new THREE.CapsuleGeometry(4.15, 19.5, 14, 24);
  a380FairingGeo.rotateX(Math.PI / 2);
  a380FairingGeo.scale(1.08, 0.56, 1.0);
  const a380Fairing = new THREE.Mesh(a380FairingGeo, wingMat);
  a380Fairing.position.set(0, -1.75, -1.5);
  a380Fairing.castShadow = true;
  a380Group.add(a380Fairing);

  const a380Apu = new THREE.Mesh(
    new THREE.CylinderGeometry(0.32, 0.48, 1.1, 16),
    darkMetalMat
  );
  a380Apu.rotation.x = Math.PI / 2;
  a380Apu.position.set(0, 1.35, 36.0);
  a380Group.add(a380Apu);

  const buildA380Wing = (side: -1 | 1) => {
    const wg = new THREE.Group();
    const shape = new THREE.Shape();
    shape.moveTo(0, -8.8);
    shape.lineTo(13.5 * side, -1.6);
    shape.lineTo(36.2 * side, 10.6);
    shape.lineTo(36.2 * side, 13.8);
    shape.lineTo(12.2 * side, 9.2);
    shape.lineTo(0, 8.6);
    shape.closePath();

    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.78,
      bevelEnabled: true,
      bevelThickness: 0.24,
      bevelSize: 0.28,
      bevelSegments: 3,
    });
    geo.rotateX(Math.PI / 2);
    const mesh = new THREE.Mesh(geo, wingMat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    wg.add(mesh);

    const slat = new THREE.Mesh(new THREE.BoxGeometry(39.0, 0.32, 0.62), chromeMat);
    slat.position.set(18.0 * side, -0.25, 0.85);
    slat.rotation.y = -0.49 * side;
    wg.add(slat);

    [7.5, 14.5, 21.5, 28.5].forEach((span) => {
      const canoe = new THREE.Mesh(new THREE.CapsuleGeometry(0.28, 3.2, 6, 10), wingMat);
      canoe.rotation.x = Math.PI / 2;
      canoe.position.set(span * side, -0.95, 7.8 + (span / 36) * 5.2);
      wg.add(canoe);
    });

    const fenceShape = new THREE.Shape();
    fenceShape.moveTo(0, -1.1);
    fenceShape.lineTo(2.4, -0.6);
    fenceShape.lineTo(1.7, 2.2);
    fenceShape.lineTo(0.4, 2.2);
    fenceShape.closePath();
    const fenceGeo = new THREE.ExtrudeGeometry(fenceShape, {
      depth: 0.14,
      bevelEnabled: true,
      bevelThickness: 0.04,
      bevelSize: 0.04,
      bevelSegments: 2,
    });
    fenceGeo.rotateY(Math.PI / 2);
    const fence = new THREE.Mesh(fenceGeo, wingletMat);
    fence.position.set(36.2 * side, 0.0, 13.4);
    fence.castShadow = true;
    wg.add(fence);

    const flapPivot = new THREE.Group();
    flapPivot.position.set(14.5 * side, -0.42, 9.5);
    flapPivot.rotation.y = -0.22 * side;
    const flapMesh = new THREE.Mesh(new THREE.BoxGeometry(17.5, 0.24, 2.3), wingMat);
    flapMesh.position.set(0, 0, 1.15);
    flapMesh.castShadow = true;
    flapPivot.add(flapMesh);
    wg.add(flapPivot);

    const spoilerPivot = new THREE.Group();
    spoilerPivot.position.set(16.0 * side, 0.18, 7.0);
    spoilerPivot.rotation.y = -0.26 * side;
    const spoilerMesh = new THREE.Mesh(new THREE.BoxGeometry(14.0, 0.12, 1.55), darkMetalMat);
    spoilerMesh.position.set(0, 0, 0.78);
    spoilerPivot.add(spoilerMesh);
    wg.add(spoilerPivot);

    const aileronPivot = new THREE.Group();
    aileronPivot.position.set(29.8 * side, -0.32, 12.1);
    aileronPivot.rotation.y = -0.24 * side;
    const aileronMesh = new THREE.Mesh(new THREE.BoxGeometry(10.5, 0.2, 1.45), wingMat);
    aileronMesh.position.set(0, 0, 0.7);
    aileronPivot.add(aileronMesh);
    wg.add(aileronPivot);

    wg.position.set(3.48 * side, -1.25, -4.5);
    wg.rotation.z = 0.088 * side;
    a380Group.add(wg);

    return { flapPivot, spoilerPivot, aileronPivot };
  };

  const a380LeftWing = buildA380Wing(-1);
  const a380RightWing = buildA380Wing(1);

  // SINGLE Swept-Back Towering A380 Vertical Stabilizer + Flush Integrated Rudder
  const a380RudderPivot = buildSweptTailAndRudder(a380Group, tailMat, {
    baseY: 3.3,
    baseZ: 18.2,
    dorsalLeadZ: -2.2,
    rootLeadZ: 0.8,
    tipLeadZ: 11.2,
    tipHingeZ: 14.3,
    rootHingeZ: 10.6,
    height: 15.2,
    finThickness: 0.58,
    rudderRootChord: 3.3,
    rudderTipChord: 2.2,
    rudderThickness: 0.44,
  });

  const buildA380HStab = (side: -1 | 1) => {
    const hShape = new THREE.Shape();
    hShape.moveTo(0, -3.2);
    hShape.lineTo(14.2 * side, 2.8);
    hShape.lineTo(14.2 * side, 5.1);
    hShape.lineTo(0, 3.6);
    hShape.closePath();

    const hGeo = new THREE.ExtrudeGeometry(hShape, {
      depth: 0.36,
      bevelEnabled: true,
      bevelThickness: 0.1,
      bevelSize: 0.1,
      bevelSegments: 2,
    });
    hGeo.rotateX(Math.PI / 2);
    const hMesh = new THREE.Mesh(hGeo, wingMat);
    hMesh.position.set(1.2 * side, 2.55, 29.8);
    hMesh.rotation.z = 0.11 * side;
    hMesh.castShadow = true;
    a380Group.add(hMesh);

    const elevPivot = new THREE.Group();
    elevPivot.position.set(7.6 * side, 3.3, 33.4);
    elevPivot.rotation.z = 0.11 * side;
    elevPivot.rotation.y = -0.2 * side;
    const elevMesh = new THREE.Mesh(new THREE.BoxGeometry(11.6, 0.22, 1.75), wingMat);
    elevMesh.position.set(0, 0, 0.82);
    elevPivot.add(elevMesh);
    a380Group.add(elevPivot);
    return elevPivot;
  };

  const a380LeftElevator = buildA380HStab(-1);
  const a380RightElevator = buildA380HStab(1);

  // FOUR HUGE TRENT 970 ENGINES
  buildTurbofanEngine(a380Group, [-13.4, -2.55, -5.8], 1.72, 5.8, -1, a380Contrails);
  buildTurbofanEngine(a380Group, [-23.8, -1.65, -0.4], 1.68, 5.6, -1, a380Contrails);
  buildTurbofanEngine(a380Group, [13.4, -2.55, -5.8], 1.72, 5.8, 1, a380Contrails);
  buildTurbofanEngine(a380Group, [23.8, -1.65, -0.4], 1.68, 5.6, 1, a380Contrails);

  // A380 Heavy 5.45m Multi-Bogie Landing Gear (22 Wheels)
  const a380NoseGearPivot = new THREE.Group();
  a380NoseGearPivot.position.set(0, -2.35, -28.8);
  const a380NoseStrut = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 2.05, 12), wingMat);
  a380NoseStrut.position.set(0, -0.95, 0);
  a380NoseGearPivot.add(a380NoseStrut);

  const a380NoseOleo = new THREE.Group();
  a380NoseOleo.position.set(0, -2.42, 0);
  const a380NosePiston = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 1.1, 12), chromeMat);
  a380NosePiston.position.set(0, 0.45, 0);
  a380NoseOleo.add(a380NosePiston);
  a380NoseOleo.add(createWheelPair(0.62, 0.36, 0.44));
  a380NoseGearPivot.add(a380NoseOleo);
  a380Group.add(a380NoseGearPivot);

  const buildA380MainGear = (side: -1 | 1, xPos: number, zPos: number, axles: number) => {
    const pivot = new THREE.Group();
    pivot.position.set(xPos * side, -2.2, zPos);

    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 2.15, 12), wingMat);
    upper.position.set(0, -1.0, 0);
    pivot.add(upper);

    const oleo = new THREE.Group();
    oleo.position.set(0, -2.48, 0);
    const piston = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 1.15, 12), chromeMat);
    piston.position.set(0, 0.5, 0);
    oleo.add(piston);

    const beam = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.26, axles === 3 ? 3.5 : 2.1),
      darkMetalMat
    );
    oleo.add(beam);

    const zOffsets = axles === 3 ? [-1.5, 0, 1.5] : [-0.95, 0.95];
    zOffsets.forEach((zo) => {
      const pair = createWheelPair(0.74, 0.44, 0.56);
      pair.position.set(0, 0, zo);
      oleo.add(pair);
    });
    pivot.add(oleo);
    a380Group.add(pivot);
    return { pivot, oleo };
  };

  const a380LeftWingGear = buildA380MainGear(-1, 6.9, 1.6, 2);
  const a380RightWingGear = buildA380MainGear(1, 6.9, 1.6, 2);
  const a380LeftBodyGear = buildA380MainGear(-1, 2.7, 4.6, 3);
  const a380RightBodyGear = buildA380MainGear(1, 2.7, 4.6, 3);

  // =========================================================================
  // B2. CONCORDE SUPERSONIC AIRLINER (61.66M SEAMLESS STRAIGHT NEEDLE NOSE,
  //     EXACT OGIVAL DELTA PROPORTIONS, 4 UNDERWING OLYMPUS 593 NACELLES)
  // =========================================================================
  // Continuous single-piece slender fuselage from razor-sharp straight nose tip (-31.8m)
  // to long graceful needle tailcone (+29.86m) — 100% seamless livery color, zero nose seam!
  const concordeLathePoints: THREE.Vector2[] = [
    new THREE.Vector2(0.0, -31.8),
    new THREE.Vector2(0.16, -30.5),
    new THREE.Vector2(0.42, -28.4),
    new THREE.Vector2(0.74, -25.8),
    new THREE.Vector2(1.06, -23.0),
    new THREE.Vector2(1.30, -20.2),
    new THREE.Vector2(1.42, -17.4),
    new THREE.Vector2(1.44, 14.8),
    new THREE.Vector2(1.28, 18.8),
    new THREE.Vector2(0.96, 22.6),
    new THREE.Vector2(0.56, 25.8),
    new THREE.Vector2(0.22, 28.4),
    new THREE.Vector2(0.05, 29.65),
    new THREE.Vector2(0.0, 29.86),
  ];

  const concordeFuseGeo = new THREE.LatheGeometry(concordeLathePoints, 48);
  concordeFuseGeo.rotateX(Math.PI / 2);
  concordeFuseGeo.scale(1.0, 1.06, 1.0);
  linearizeFuselageUVs(concordeFuseGeo);
  const concordeFuseMesh = new THREE.Mesh(concordeFuseGeo, fuselageMat);
  concordeFuseMesh.castShadow = true;
  concordeFuseMesh.receiveShadow = true;
  concordeGroup.add(concordeFuseMesh);

  // Fine metallic supersonic nose pitot boom at the very tip of the straight nose
  const concordePitot = new THREE.Mesh(
    new THREE.CylinderGeometry(0.012, 0.026, 1.15, 8),
    chromeMat
  );
  concordePitot.rotation.x = Math.PI / 2;
  concordePitot.position.set(0, 0, -32.35);
  concordeGroup.add(concordePitot);

  // Authentic Flush Supersonic V-Shaped Cockpit Windshield (tucked cleanly into upper nose spine)
  const concordeWindshieldMesh = buildCockpitWindowAssembly(
    concordeLathePoints,
    1.06,
    0.0,
    {
      zFrontBot: -22.35,
      zFrontTop: -21.05,
      zMidBot: -20.8,
      zMidTop: -19.85,
      zRearBot: -19.25,
      zRearTop: -18.85,
    },
    cockpitGlassExteriorMat,
    cockpitFrameMat
  );
  concordeGroup.add(concordeWindshieldMesh);

  // Livery-synced Concorde wing material (matches fuselage color cleanly — never mismatched!)
  const concordeWingMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(currentLivery.fuselageTop || '#f8fafc'),
    roughness: 0.22,
    metalness: 0.14,
    clearcoat: 0.82,
    clearcoatRoughness: 0.14,
  });

  // Iconic Concorde Double-Curved OGIVAL DELTA WINGS (Exact 25.6m span vs 61.66m length!)
  const concordeElevonPivots: Array<{ pivot: THREE.Group; side: -1 | 1 }> = [];
  const buildConcordeDeltaWing = (side: -1 | 1) => {
    const wg = new THREE.Group();
    const shape = new THREE.Shape();
    // Exact Concorde Ogee S-curve: long slender forward strake -> graceful swept mid-curve -> sculpted tip
    shape.moveTo(0, -14.8);
    shape.bezierCurveTo(
      0.85 * side, -8.8,
      1.95 * side, -1.5,
      4.35 * side, 4.4
    );
    shape.bezierCurveTo(
      7.45 * side, 9.8,
      10.6 * side, 13.4,
      11.35 * side, 16.4
    );
    shape.lineTo(11.15 * side, 18.2);
    shape.lineTo(0, 18.6);
    shape.closePath();

    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.20,
      bevelEnabled: true,
      bevelThickness: 0.09,
      bevelSize: 0.12,
      bevelSegments: 3,
    });
    geo.rotateX(Math.PI / 2);
    const mesh = new THREE.Mesh(geo, concordeWingMat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    wg.add(mesh);

    // Animated Split Trailing-Edge Elevons (3 sleek sections per delta wing — act as both elevators & ailerons!)
    [2.55, 5.75, 8.85].forEach((ex, idx) => {
      const elevPivot = new THREE.Group();
      elevPivot.position.set(ex * side, -0.11, 18.45);
      const wSpan = idx === 2 ? 2.4 : 2.85;
      const elevMesh = new THREE.Mesh(new THREE.BoxGeometry(wSpan, 0.1, 1.15), concordeWingMat);
      elevMesh.position.set(0, 0, 0.56);
      elevMesh.castShadow = true;
      elevPivot.add(elevMesh);
      wg.add(elevPivot);
      concordeElevonPivots.push({ pivot: elevPivot, side });
    });

    // Root seated strictly outside cabin interior (x = ±1.48) so nothing ever pokes inside!
    wg.position.set(1.48 * side, -0.62, 0);
    wg.rotation.z = -0.022 * side;
    concordeGroup.add(wg);
  };

  buildConcordeDeltaWing(-1);
  buildConcordeDeltaWing(1);

  // FOUR Tucked Underwing Rectangular Twin-Nacelle OLYMPUS 593 Engines + Blazing Afterburner Plumes!
  const concordeAfterburners: THREE.Group[] = [];
  const afterburnerOuterMat = new THREE.MeshBasicMaterial({
    color: 0xff7b29,
    transparent: true,
    opacity: 0.0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const afterburnerCoreMat = new THREE.MeshBasicMaterial({
    color: 0xe0f2fe,
    transparent: true,
    opacity: 0.0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const buildConcordeTwinNacelle = (side: -1 | 1) => {
    const nac = new THREE.Group();
    const xCenter = 4.65 * side;
    nac.position.set(xCenter, -1.14, 14.2);

    // Forward variable-ramp intake box (light livery tone) + Iconic dark charcoal titanium aft engine housing!
    const fwdIntakeBox = new THREE.Mesh(new THREE.BoxGeometry(2.34, 0.92, 5.1), concordeWingMat);
    fwdIntakeBox.position.set(0, 0, -2.25);
    fwdIntakeBox.castShadow = true;
    fwdIntakeBox.receiveShadow = true;
    nac.add(fwdIntakeBox);

    const aftExhaustBox = new THREE.Mesh(new THREE.BoxGeometry(2.38, 0.94, 4.5), darkMetalMat);
    aftExhaustBox.position.set(0, 0, 2.55);
    aftExhaustBox.castShadow = true;
    aftExhaustBox.receiveShadow = true;
    nac.add(aftExhaustBox);

    // Twin rectangular supersonic inlets & circular variable exhaust nozzles + afterburners
    [-0.58, 0.58].forEach((dx) => {
      const intakeDark = new THREE.Mesh(new THREE.BoxGeometry(0.94, 0.74, 0.24), darkMetalMat);
      intakeDark.position.set(dx, -0.02, -4.76);
      nac.add(intakeDark);

      const intakeLip = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.07, 0.85), chromeMat);
      intakeLip.position.set(dx, 0.44, -4.92);
      intakeLip.rotation.x = 0.15;
      nac.add(intakeLip);

      const nozzle = new THREE.Mesh(
        new THREE.CylinderGeometry(0.46, 0.39, 1.35, 20),
        darkMetalMat
      );
      nozzle.rotation.x = Math.PI / 2;
      nozzle.position.set(dx, -0.02, 5.25);
      nac.add(nozzle);

      const innerNozzle = new THREE.Mesh(
        new THREE.CylinderGeometry(0.36, 0.33, 0.42, 16),
        chromeMat
      );
      innerNozzle.rotation.x = Math.PI / 2;
      innerNozzle.position.set(dx, -0.02, 5.88);
      nac.add(innerNozzle);

      // Glowing Olympus 593 Afterburner Plume + 4 Crisp Mach Shock Diamonds!
      const abGroup = new THREE.Group();
      abGroup.position.set(dx, -0.02, 6.02);

      const outerFlameGeo = new THREE.ConeGeometry(0.48, 7.2, 16, 1, true);
      outerFlameGeo.rotateX(Math.PI / 2);
      outerFlameGeo.translate(0, 0, 3.6);
      const outerFlame = new THREE.Mesh(outerFlameGeo, afterburnerOuterMat);
      abGroup.add(outerFlame);

      const coreFlameGeo = new THREE.ConeGeometry(0.27, 5.2, 14, 1, true);
      coreFlameGeo.rotateX(Math.PI / 2);
      coreFlameGeo.translate(0, 0, 2.6);
      const coreFlame = new THREE.Mesh(coreFlameGeo, afterburnerCoreMat);
      abGroup.add(coreFlame);

      [1.1, 2.25, 3.4, 4.55].forEach((dz, dIdx) => {
        const diamond = new THREE.Mesh(
          new THREE.ConeGeometry(0.24 - dIdx * 0.038, 0.72, 10),
          afterburnerCoreMat
        );
        diamond.rotation.x = Math.PI / 2;
        diamond.position.set(0, 0, dz);
        abGroup.add(diamond);
      });

      abGroup.visible = false;
      nac.add(abGroup);
      concordeAfterburners.push(abGroup);
    });

    const splitter = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.9, 9.6), darkMetalMat);
    splitter.position.set(0, 0, 0.1);
    nac.add(splitter);

    concordeGroup.add(nac);
  };

  buildConcordeTwinNacelle(-1);
  buildConcordeTwinNacelle(1);

  // Exact Proportioned Swept Tailless-Delta Concorde Vertical Fin + Integrated Rudder
  const concordeRudderPivot = buildSweptTailAndRudder(concordeGroup, tailMat, {
    baseY: 1.38,
    baseZ: 12.6,
    dorsalLeadZ: -2.8,
    rootLeadZ: 0.6,
    tipLeadZ: 8.6,
    tipHingeZ: 10.6,
    rootHingeZ: 8.4,
    height: 7.4,
    finThickness: 0.28,
    rudderRootChord: 2.1,
    rudderTipChord: 1.35,
    rudderThickness: 0.22,
  });

  // Tall Slender Concorde Landing Gear + Open Wheel-Well Doors (matching real Concorde photo!)
  const concordeNoseGearPivot = new THREE.Group();
  concordeNoseGearPivot.position.set(0, -1.22, -14.2);
  const concordeNoseStrut = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 1.85, 12), darkMetalMat);
  concordeNoseStrut.position.set(0, -0.92, 0);
  concordeNoseGearPivot.add(concordeNoseStrut);

  // Diagonal drag brace strut on nose gear
  const noseDragBrace = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 1.55, 8), darkMetalMat);
  noseDragBrace.position.set(0, -0.65, -0.58);
  noseDragBrace.rotation.x = -0.62;
  concordeNoseGearPivot.add(noseDragBrace);

  // Open twin nose wheel-well doors
  [-0.36, 0.36].forEach((dx) => {
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.72, 1.65), concordeWingMat);
    door.position.set(dx, -0.32, -0.35);
    door.rotation.z = dx > 0 ? 0.14 : -0.14;
    concordeNoseGearPivot.add(door);
  });

  const concordeNoseOleo = new THREE.Group();
  concordeNoseOleo.position.set(0, -2.58, 0);
  const concordeNosePiston = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 1.15, 12), chromeMat);
  concordeNosePiston.position.set(0, 0.52, 0);
  concordeNoseOleo.add(concordeNosePiston);
  concordeNoseOleo.add(createWheelPair(0.44, 0.22, 0.32));
  concordeNoseGearPivot.add(concordeNoseOleo);
  concordeGroup.add(concordeNoseGearPivot);

  const buildConcordeMainGear = (side: -1 | 1) => {
    const pivot = new THREE.Group();
    pivot.position.set(3.65 * side, -0.9, 4.6);

    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 2.0, 12), darkMetalMat);
    upper.position.set(0, -1.0, 0);
    pivot.add(upper);

    // Iconic angled main wheel-well door hanging beside the tall main gear strut
    const mainDoor = new THREE.Mesh(new THREE.BoxGeometry(0.07, 1.35, 2.45), concordeWingMat);
    mainDoor.position.set(-0.68 * side, -0.52, 0.15);
    mainDoor.rotation.z = 0.24 * side;
    pivot.add(mainDoor);

    const oleo = new THREE.Group();
    oleo.position.set(0, -2.84, 0);
    const piston = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.105, 1.25, 12), chromeMat);
    piston.position.set(0, 0.56, 0);
    oleo.add(piston);

    const bogieBeam = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.18, 1.75), darkMetalMat);
    oleo.add(bogieBeam);

    [-0.72, 0.72].forEach((zo) => {
      const pair = createWheelPair(0.54, 0.3, 0.4);
      pair.position.set(0, 0, zo);
      oleo.add(pair);
    });
    pivot.add(oleo);
    concordeGroup.add(pivot);
    return { pivot, oleo };
  };

  const concordeLeftMainGear = buildConcordeMainGear(-1);
  const concordeRightMainGear = buildConcordeMainGear(1);

  // Iconic Concorde Retractable Tail Bumper Wheel under the needle tailcone
  const concordeTailWheelPivot = new THREE.Group();
  concordeTailWheelPivot.position.set(0, -0.78, 22.8);
  const tailWheelStrut = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.95, 8), darkMetalMat);
  tailWheelStrut.position.set(0, -0.48, 0);
  concordeTailWheelPivot.add(tailWheelStrut);
  const tailWheels = createWheelPair(0.22, 0.12, 0.16);
  tailWheels.position.set(0, -0.96, 0);
  concordeTailWheelPivot.add(tailWheels);
  concordeGroup.add(concordeTailWheelPivot);

  // Dramatic Transonic Prandtl-Glauert Vapor Cone & Supersonic Shock Halo (Mach 0.94 → Mach 2.25!)
  const concordeMachConeMat = new THREE.MeshBasicMaterial({
    color: 0xe0f2fe,
    transparent: true,
    opacity: 0.0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const concordeMachConeGeo = new THREE.ConeGeometry(15.5, 36.0, 32, 1, true);
  concordeMachConeGeo.rotateX(-Math.PI / 2);
  const concordeMachCone = new THREE.Mesh(concordeMachConeGeo, concordeMachConeMat);
  concordeMachCone.position.set(0, 0.05, 5.5);
  concordeMachCone.visible = false;
  concordeGroup.add(concordeMachCone);

  // 120-Streak 3D Supersonic Slipstream Wind Lines (whip past outside windows & wings so Mach 2 FEELS lightning-fast!)
  const SPEED_STREAK_COUNT = 120;
  const speedStreakGeo = new THREE.BoxGeometry(0.07, 0.07, 1.0);
  const speedStreakMat = new THREE.MeshBasicMaterial({
    color: 0xe0f2fe,
    transparent: true,
    opacity: 0.0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const concordeSpeedStreaks = new THREE.InstancedMesh(
    speedStreakGeo,
    speedStreakMat,
    SPEED_STREAK_COUNT
  );
  concordeSpeedStreaks.frustumCulled = false;
  concordeSpeedStreaks.visible = false;
  const speedStreakData: Array<{ angle: number; radius: number; z: number; speedMult: number; lenMult: number }> = [];
  for (let i = 0; i < SPEED_STREAK_COUNT; i++) {
    const angle = (i / SPEED_STREAK_COUNT) * Math.PI * 2 + (i % 7) * 0.27;
    const radius = 4.6 + ((i * 19.7) % 23.0);
    const z = -72 + ((i * 37.3) % 144);
    speedStreakData.push({
      angle,
      radius,
      z,
      speedMult: 0.8 + ((i * 13) % 10) * 0.06,
      lenMult: 0.65 + ((i * 17) % 10) * 0.095,
    });
  }
  const _streakDummy = new THREE.Object3D();
  concordeGroup.add(concordeSpeedStreaks);

  // =========================================================================
  // B3. ATR 72-600 HIGH-WING REGIONAL TWIN-TURBOPROP (OPEN ENGINE DETAILS)
  // =========================================================================
  const atr72LathePoints: THREE.Vector2[] = [
    new THREE.Vector2(0.01, -13.6),
    new THREE.Vector2(0.28, -13.35),
    new THREE.Vector2(0.72, -12.6),
    new THREE.Vector2(1.12, -11.45),
    new THREE.Vector2(1.34, -9.9),
    new THREE.Vector2(1.38, -8.2),
    new THREE.Vector2(1.38, 6.2),
    new THREE.Vector2(1.25, 8.4),
    new THREE.Vector2(0.92, 10.6),
    new THREE.Vector2(0.45, 12.6),
    new THREE.Vector2(0.08, 13.6),
  ];
  const atr72FuseGeo = new THREE.LatheGeometry(atr72LathePoints, 40);
  atr72FuseGeo.rotateX(Math.PI / 2);
  atr72FuseGeo.scale(1.0, 1.04, 1.0);
  linearizeFuselageUVs(atr72FuseGeo);
  const atr72FuseMesh = new THREE.Mesh(atr72FuseGeo, fuselageMat);
  atr72FuseMesh.castShadow = true;
  atr72FuseMesh.receiveShadow = true;
  atr72Group.add(atr72FuseMesh);

  const atr72WindshieldMesh = buildCockpitWindowAssembly(
    atr72LathePoints,
    1.04,
    0,
    {
      zFrontBot: -11.75,
      zFrontTop: -11.15,
      zMidBot: -11.0,
      zMidTop: -10.45,
      zRearBot: -10.1,
      zRearTop: -9.85,
    },
    cockpitGlassExteriorMat,
    cockpitFrameMat
  );
  atr72Group.add(atr72WindshieldMesh);

  // Iconic ATR 72 lower fuselage main-gear sponsons
  [-1, 1].forEach((side) => {
    const sponsonGeo = new THREE.CapsuleGeometry(0.56, 3.4, 10, 16);
    sponsonGeo.rotateX(Math.PI / 2);
    sponsonGeo.scale(0.85, 0.72, 1.0);
    const sponson = new THREE.Mesh(sponsonGeo, wingMat);
    sponson.position.set(1.22 * side, -0.78, 0.7);
    sponson.castShadow = true;
    atr72Group.add(sponson);
  });

  // High-wing center wing-box fairing atop fuselage
  const atrWingBox = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.42, 3.6), wingMat);
  atrWingBox.position.set(0, 1.28, -0.5);
  atr72Group.add(atrWingBox);

  const atrPropHubs: Array<{ hub: THREE.Group; side: -1 | 1 }> = [];
  const atrFlapPivots: THREE.Group[] = [];
  const atrAileronPivots: Array<{ pivot: THREE.Group; side: -1 | 1 }> = [];

  const openEngineCoreMat = new THREE.MeshStandardMaterial({
    color: 0x475569,
    roughness: 0.34,
    metalness: 0.85,
  });
  const openGearboxGoldMat = new THREE.MeshStandardMaterial({
    color: 0xb45309,
    roughness: 0.36,
    metalness: 0.78,
  });
  const propBladeMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.35,
    metalness: 0.3,
  });
  const propTipMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    roughness: 0.4,
    metalness: 0.15,
  });

  const buildAtr72WingAndOpenTurboprop = (side: -1 | 1) => {
    const wg = new THREE.Group();
    const s = side;

    // Straight inboard high-wing + tapered outboard high-wing (27.05m total wingspan)
    const shape = new THREE.Shape();
    shape.moveTo(0, 1.45);
    shape.lineTo(13.52 * s, 0.45);
    shape.lineTo(13.52 * s, -0.78);
    shape.lineTo(5.6 * s, -1.52);
    shape.lineTo(0, -1.72);
    shape.closePath();

    const wingGeo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.28,
      bevelEnabled: true,
      bevelThickness: 0.04,
      bevelSize: 0.04,
      bevelSegments: 2,
    });
    wingGeo.rotateX(Math.PI / 2);
    const wingMesh = new THREE.Mesh(wingGeo, wingMat);
    wingMesh.position.set(0, 1.32, -0.5);
    wingMesh.castShadow = true;
    wingMesh.receiveShadow = true;
    wg.add(wingMesh);

    // Flaps & Ailerons
    const flapPivot = new THREE.Group();
    flapPivot.position.set(4.6 * s, 1.16, 1.05);
    const flapMesh = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.09, 0.62), wingMat);
    flapMesh.position.set(0, 0, 0.22);
    flapPivot.add(flapMesh);
    wg.add(flapPivot);
    atrFlapPivots.push(flapPivot);

    const ailPivot = new THREE.Group();
    ailPivot.position.set(10.6 * s, 1.18, 0.68);
    const ailMesh = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.08, 0.48), wingMat);
    ailMesh.position.set(0, 0, 0.18);
    ailPivot.add(ailMesh);
    wg.add(ailPivot);
    atrAileronPivots.push({ pivot: ailPivot, side });

    // Detailed PW127XT Turboprop Nacelle with VISIBLE / OPEN ENGINE DETAILS!
    const nac = new THREE.Group();
    nac.position.set(4.15 * s, 0.94, -1.35);

    // Upper & lower split nacelle cowling (leaving open side bay showing exposed turbine machinery!)
    const upperCowl = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.44, 4.15), cowlingMat);
    upperCowl.position.set(0, 0.34, 0.15);
    upperCowl.castShadow = true;
    nac.add(upperCowl);

    const lowerCowl = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.36, 3.75), cowlingMat);
    lowerCowl.position.set(0, -0.34, 0.3);
    lowerCowl.castShadow = true;
    nac.add(lowerCowl);

    // Lower chin air intake scoop & radiator grille
    const chinIntake = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.32, 0.72), darkMetalMat);
    chinIntake.position.set(0, -0.44, -1.68);
    nac.add(chinIntake);

    // Exposed internal PW127XT turbine core cylinder (visible from both sides through open cowling!)
    const turbineCore = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32, 0.36, 2.75, 16),
      openEngineCoreMat
    );
    turbineCore.rotation.x = Math.PI / 2;
    turbineCore.position.set(0, 0.02, -0.05);
    nac.add(turbineCore);

    // Exposed anodized reduction gearbox housing + cooling fins
    const gearbox = new THREE.Mesh(
      new THREE.CylinderGeometry(0.36, 0.34, 0.78, 14),
      openGearboxGoldMat
    );
    gearbox.rotation.x = Math.PI / 2;
    gearbox.position.set(0, 0.04, -1.45);
    nac.add(gearbox);

    // Visible chrome compressor manifold pipes & turbine rib rings along open engine bay
    [-0.95, -0.35, 0.25, 0.85].forEach((rz) => {
      const rib = new THREE.Mesh(
        new THREE.TorusGeometry(0.37, 0.035, 8, 18),
        chromeMat
      );
      rib.position.set(0, 0.02, rz);
      nac.add(rib);
    });
    [-0.41, 0.41].forEach((px) => {
      const manifoldPipe = new THREE.Mesh(
        new THREE.CylinderGeometry(0.055, 0.055, 2.15, 10),
        chromeMat
      );
      manifoldPipe.rotation.x = Math.PI / 2;
      manifoldPipe.position.set(px, -0.04, 0.1);
      nac.add(manifoldPipe);
    });

    // Iconic angled chrome turboprop side exhaust jetpipe
    const exhaustPipe = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16, 0.19, 1.05, 14),
      darkMetalMat
    );
    exhaustPipe.rotation.x = Math.PI / 2 - 0.14;
    exhaustPipe.rotation.z = 0.22 * s;
    exhaustPipe.position.set(0.46 * s, -0.02, 1.55);
    nac.add(exhaustPipe);

    // Open cowling support struts framing the visible engine compartment
    [-1.1, 0.3, 1.5].forEach((sz) => {
      [-0.48, 0.48].forEach((sx) => {
        const strut = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.56, 0.08), darkMetalMat);
        strut.position.set(sx, 0, sz);
        nac.add(strut);
      });
    });

    // 6-Blade Composite Propeller Hub & Spinning Blades (ATR 72-600 signature!)
    const propHub = new THREE.Group();
    propHub.position.set(0, 0.06, -2.25);

    const spinner = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.92, 18), chromeMat);
    spinner.rotation.x = -Math.PI / 2;
    spinner.position.set(0, 0, -0.35);
    propHub.add(spinner);

    for (let b = 0; b < 6; b++) {
      const bladeWrap = new THREE.Group();
      bladeWrap.rotation.z = (b / 6) * Math.PI * 2;

      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.21, 1.92, 0.045), propBladeMat);
      blade.position.set(0, 1.04, 0);
      blade.rotation.y = 0.26 * s;
      bladeWrap.add(blade);

      const tip = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.16, 0.048), propTipMat);
      tip.position.set(0, 1.92, 0);
      tip.rotation.y = 0.26 * s;
      bladeWrap.add(tip);

      propHub.add(bladeWrap);
    }
    nac.add(propHub);
    atrPropHubs.push({ hub: propHub, side });

    wg.add(nac);
    atr72Group.add(wg);
  };
  buildAtr72WingAndOpenTurboprop(-1);
  buildAtr72WingAndOpenTurboprop(1);

  // ATR 72 Tall Swept T-Tail Vertical Fin + Top Horizontal Stabilizer
  const atr72RudderPivot = buildSweptTailAndRudder(atr72Group, tailMat, {
    baseY: 0.92,
    baseZ: 7.4,
    dorsalLeadZ: -2.2,
    rootLeadZ: 0.4,
    tipLeadZ: 4.1,
    tipHingeZ: 5.55,
    rootHingeZ: 4.5,
    height: 5.55,
    finThickness: 0.24,
    rudderRootChord: 1.35,
    rudderTipChord: 0.95,
    rudderThickness: 0.18,
  });

  const atrElevatorPivots: THREE.Group[] = [];
  [-1, 1].forEach((side) => {
    const hShape = new THREE.Shape();
    hShape.moveTo(0, 0.85);
    hShape.lineTo(3.85 * side, 0.22);
    hShape.lineTo(3.85 * side, -0.58);
    hShape.lineTo(0, -0.82);
    hShape.closePath();
    const hGeo = new THREE.ExtrudeGeometry(hShape, { depth: 0.14, bevelEnabled: false });
    hGeo.rotateX(Math.PI / 2);
    const hMesh = new THREE.Mesh(hGeo, wingMat);
    hMesh.position.set(0, 6.26, 12.15);
    atr72Group.add(hMesh);

    const elevPivot = new THREE.Group();
    elevPivot.position.set(1.9 * side, 6.22, 12.92);
    const elevMesh = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.08, 0.42), wingMat);
    elevMesh.position.set(0, 0, 0.18);
    elevPivot.add(elevMesh);
    atr72Group.add(elevPivot);
    atrElevatorPivots.push(elevPivot);
  });

  // ATR 72 Landing Gear (tire bottoms precisely at y = -2.28!)
  const atrNoseGearPivot = new THREE.Group();
  atrNoseGearPivot.position.set(0, -1.12, -10.65);
  const atrNoseStrut = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.85, 10), darkMetalMat);
  atrNoseStrut.position.set(0, -0.42, 0);
  atrNoseGearPivot.add(atrNoseStrut);
  const atrNoseOleo = new THREE.Group();
  atrNoseOleo.position.set(0, -0.84, 0);
  atrNoseOleo.add(createWheelPair(0.32, 0.16, 0.24));
  atrNoseGearPivot.add(atrNoseOleo);
  atr72Group.add(atrNoseGearPivot);

  const buildAtrMainGear = (side: -1 | 1) => {
    const pivot = new THREE.Group();
    pivot.position.set(1.88 * side, -0.96, 0.82);
    const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.92, 10), darkMetalMat);
    strut.position.set(0, -0.45, 0);
    pivot.add(strut);
    const oleo = new THREE.Group();
    oleo.position.set(0, -0.92, 0);
    oleo.add(createWheelPair(0.4, 0.22, 0.34));
    pivot.add(oleo);
    atr72Group.add(pivot);
    return { pivot, oleo };
  };
  const atrLeftMainGear = buildAtrMainGear(-1);
  const atrRightMainGear = buildAtrMainGear(1);

  // =========================================================================
  // B4. HEART AEROSPACE ES-30 (SMALLER ALL-ELECTRIC 4-MOTOR REGIONAL AIRCRAFT)
  // Noticeably smaller than ATR 72 (19.2m long, 21.6m wingspan, 4 electric props!)
  // =========================================================================
  const es30LathePoints: THREE.Vector2[] = [
    new THREE.Vector2(0.01, -9.6),
    new THREE.Vector2(0.22, -9.4),
    new THREE.Vector2(0.56, -8.85),
    new THREE.Vector2(0.86, -7.95),
    new THREE.Vector2(1.01, -6.75),
    new THREE.Vector2(1.02, 4.1),
    new THREE.Vector2(0.9, 5.8),
    new THREE.Vector2(0.62, 7.6),
    new THREE.Vector2(0.28, 9.0),
    new THREE.Vector2(0.05, 9.6),
  ];
  const es30FuseGeo = new THREE.LatheGeometry(es30LathePoints, 40);
  es30FuseGeo.rotateX(Math.PI / 2);
  es30FuseGeo.scale(1.0, 1.03, 1.0);
  linearizeFuselageUVs(es30FuseGeo);
  const es30FuseMesh = new THREE.Mesh(es30FuseGeo, fuselageMat);
  es30FuseMesh.castShadow = true;
  es30FuseMesh.receiveShadow = true;
  es30Group.add(es30FuseMesh);

  const es30WindshieldMesh = buildCockpitWindowAssembly(
    es30LathePoints,
    1.03,
    0,
    {
      zFrontBot: -8.3,
      zFrontTop: -7.75,
      zMidBot: -7.65,
      zMidTop: -7.2,
      zRearBot: -6.95,
      zRearTop: -6.75,
    },
    cockpitGlassExteriorMat,
    cockpitFrameMat
  );
  es30Group.add(es30WindshieldMesh);

  // Distinctive Heart Aerospace ES-30 underbelly battery pack fairing with clean electric-teal accent
  const es30BatteryMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.25,
    metalness: 0.2,
  });
  const es30ElectricAccentMat = new THREE.MeshStandardMaterial({
    color: 0x06b6d4,
    emissive: 0x0891b2,
    emissiveIntensity: 0.45,
    roughness: 0.22,
    metalness: 0.4,
  });

  const es30BatteryPod = new THREE.Mesh(new THREE.CapsuleGeometry(0.54, 4.2, 10, 18), es30BatteryMat);
  es30BatteryPod.rotation.x = Math.PI / 2;
  es30BatteryPod.scale.set(1.18, 0.48, 1.0);
  es30BatteryPod.position.set(0, -0.84, -0.2);
  es30BatteryPod.castShadow = true;
  es30Group.add(es30BatteryPod);

  [-0.64, 0.64].forEach((bx) => {
    const evStrip = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.06, 4.4), es30ElectricAccentMat);
    evStrip.position.set(bx, -0.78, -0.2);
    es30Group.add(evStrip);
  });

  const es30PropHubs: Array<{ hub: THREE.Group; side: -1 | 1 }> = [];
  const es30FlapPivots: THREE.Group[] = [];
  const es30AileronPivots: Array<{ pivot: THREE.Group; side: -1 | 1 }> = [];

  const buildEs30WingAndElectricMotors = (side: -1 | 1) => {
    const wg = new THREE.Group();
    const s = side;

    // Sleek high-aspect eco wing (21.6m total span — noticeably smaller & sleeker than ATR 72!)
    const shape = new THREE.Shape();
    shape.moveTo(0, 1.02);
    shape.lineTo(10.8 * s, 0.28);
    shape.lineTo(10.8 * s, -0.52);
    shape.lineTo(4.2 * s, -1.04);
    shape.lineTo(0, -1.18);
    shape.closePath();

    const wingGeo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.19,
      bevelEnabled: true,
      bevelThickness: 0.03,
      bevelSize: 0.03,
      bevelSegments: 2,
    });
    wingGeo.rotateX(Math.PI / 2);
    const wingMesh = new THREE.Mesh(wingGeo, wingMat);
    wingMesh.position.set(0, 0.94, -0.3);
    wingMesh.castShadow = true;
    wingMesh.receiveShadow = true;
    wg.add(wingMesh);

    // Upturned eco-winglet
    const wl = new THREE.Mesh(new THREE.BoxGeometry(0.11, 1.05, 0.68), es30ElectricAccentMat);
    wl.position.set(10.85 * s, 1.38, -0.2);
    wl.rotation.z = -0.24 * s;
    wg.add(wl);

    // Flaps & Ailerons
    const flapPivot = new THREE.Group();
    flapPivot.position.set(3.8 * s, 0.84, 0.78);
    const flapMesh = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.065, 0.44), wingMat);
    flapMesh.position.set(0, 0, 0.16);
    flapPivot.add(flapMesh);
    wg.add(flapPivot);
    es30FlapPivots.push(flapPivot);

    const ailPivot = new THREE.Group();
    ailPivot.position.set(8.4 * s, 0.86, 0.45);
    const ailMesh = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.06, 0.34), wingMat);
    ailMesh.position.set(0, 0, 0.12);
    ailPivot.add(ailMesh);
    wg.add(ailPivot);
    es30AileronPivots.push({ pivot: ailPivot, side });

    // 2 Sleek Wing-Mounted Electric Motor Pods per side (4 Electric Motors Total!)
    [2.85, 5.55].forEach((mx) => {
      const pod = new THREE.Group();
      pod.position.set(mx * s, 0.68, -0.88);

      const podBody = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.28, 1.55, 8, 16),
        cowlingMat
      );
      podBody.rotation.x = Math.PI / 2;
      podBody.castShadow = true;
      pod.add(podBody);

      // Distinctive cyan electric motor ring around nose of each propulsor pod
      const evRing = new THREE.Mesh(
        new THREE.TorusGeometry(0.275, 0.032, 8, 20),
        es30ElectricAccentMat
      );
      evRing.position.set(0, 0, -0.74);
      pod.add(evRing);

      // Compact pylon connecting motor pod cleanly to high wing
      const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.28, 1.15), wingMat);
      pylon.position.set(0, 0.2, 0.18);
      pod.add(pylon);

      // 5-Blade Whisper-Quiet Electric Composite Propeller
      const propHub = new THREE.Group();
      propHub.position.set(0, 0, -1.04);

      const spinner = new THREE.Mesh(new THREE.ConeGeometry(0.21, 0.56, 16), chromeMat);
      spinner.rotation.x = -Math.PI / 2;
      spinner.position.set(0, 0, -0.2);
      propHub.add(spinner);

      for (let b = 0; b < 5; b++) {
        const bladeWrap = new THREE.Group();
        bladeWrap.rotation.z = (b / 5) * Math.PI * 2;
        const blade = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.12, 0.032), propBladeMat);
        blade.position.set(0, 0.62, 0);
        blade.rotation.y = 0.22 * s;
        bladeWrap.add(blade);

        const evTip = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.11, 0.035), es30ElectricAccentMat);
        evTip.position.set(0, 1.14, 0);
        evTip.rotation.y = 0.22 * s;
        bladeWrap.add(evTip);

        propHub.add(bladeWrap);
      }
      pod.add(propHub);
      es30PropHubs.push({ hub: propHub, side });

      wg.add(pod);
    });

    es30Group.add(wg);
  };
  buildEs30WingAndElectricMotors(-1);
  buildEs30WingAndElectricMotors(1);

  // ES-30 Sleek Compact T-Tail
  const es30RudderPivot = buildSweptTailAndRudder(es30Group, tailMat, {
    baseY: 0.68,
    baseZ: 5.1,
    dorsalLeadZ: -1.5,
    rootLeadZ: 0.25,
    tipLeadZ: 2.85,
    tipHingeZ: 3.9,
    rootHingeZ: 3.15,
    height: 3.85,
    finThickness: 0.18,
    rudderRootChord: 0.95,
    rudderTipChord: 0.68,
    rudderThickness: 0.14,
  });

  const es30ElevatorPivots: THREE.Group[] = [];
  [-1, 1].forEach((side) => {
    const hShape = new THREE.Shape();
    hShape.moveTo(0, 0.6);
    hShape.lineTo(2.75 * side, 0.14);
    hShape.lineTo(2.75 * side, -0.4);
    hShape.lineTo(0, -0.58);
    hShape.closePath();
    const hGeo = new THREE.ExtrudeGeometry(hShape, { depth: 0.11, bevelEnabled: false });
    hGeo.rotateX(Math.PI / 2);
    const hMesh = new THREE.Mesh(hGeo, wingMat);
    hMesh.position.set(0, 4.38, 8.45);
    es30Group.add(hMesh);

    const elevPivot = new THREE.Group();
    elevPivot.position.set(1.35 * side, 4.35, 9.0);
    const elevMesh = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.065, 0.3), wingMat);
    elevMesh.position.set(0, 0, 0.13);
    elevPivot.add(elevMesh);
    es30Group.add(elevPivot);
    es30ElevatorPivots.push(elevPivot);
  });

  // ES-30 Compact Landing Gear (tire bottoms precisely at y = -1.72!)
  const es30NoseGearPivot = new THREE.Group();
  es30NoseGearPivot.position.set(0, -0.82, -7.45);
  const es30NoseStrut = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.64, 10), darkMetalMat);
  es30NoseStrut.position.set(0, -0.32, 0);
  es30NoseGearPivot.add(es30NoseStrut);
  const es30NoseOleo = new THREE.Group();
  es30NoseOleo.position.set(0, -0.64, 0);
  es30NoseOleo.add(createWheelPair(0.26, 0.13, 0.2));
  es30NoseGearPivot.add(es30NoseOleo);
  es30Group.add(es30NoseGearPivot);

  const buildEs30MainGear = (side: -1 | 1) => {
    const pivot = new THREE.Group();
    pivot.position.set(1.42 * side, -0.78, 0.62);
    const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.072, 0.64, 10), darkMetalMat);
    strut.position.set(0, -0.32, 0);
    pivot.add(strut);
    const oleo = new THREE.Group();
    oleo.position.set(0, -0.62, 0);
    oleo.add(createWheelPair(0.32, 0.17, 0.26));
    pivot.add(oleo);
    es30Group.add(pivot);
    return { pivot, oleo };
  };
  const es30LeftMainGear = buildEs30MainGear(-1);
  const es30RightMainGear = buildEs30MainGear(1);

  // =========================================================================
  // B6. NEW AIRCRAFT 1 — CESSNA 172 SKYHAWK (High-Wing Strutted Single Prop)
  // =========================================================================
  const c172LathePoints: THREE.Vector2[] = [
    new THREE.Vector2(0.01, -4.15),
    new THREE.Vector2(0.32, -3.95),
    new THREE.Vector2(0.58, -3.1),
    new THREE.Vector2(0.72, -2.0),
    new THREE.Vector2(0.74, -0.2),
    new THREE.Vector2(0.62, 1.15),
    new THREE.Vector2(0.38, 2.55),
    new THREE.Vector2(0.18, 3.85),
    new THREE.Vector2(0.06, 4.15),
  ];
  const c172FuseGeo = new THREE.LatheGeometry(c172LathePoints, 32);
  c172FuseGeo.rotateX(Math.PI / 2);
  c172FuseGeo.scale(0.95, 1.08, 1.0);
  linearizeFuselageUVs(c172FuseGeo);
  const c172FuseMesh = new THREE.Mesh(c172FuseGeo, fuselageMat);
  c172FuseMesh.castShadow = true;
  c172Group.add(c172FuseMesh);

  // Classic C172 wrap-around windshield & side cabin windows
  const c172Windshield = new THREE.Mesh(
    new THREE.BoxGeometry(1.18, 0.56, 1.25),
    cockpitGlassExteriorMat
  );
  c172Windshield.position.set(0, 0.34, -1.65);
  c172Windshield.rotation.x = 0.24;
  c172Group.add(c172Windshield);

  // Single nose spinner + 2-blade spinning propeller
  const c172Spinner = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.42, 18), chromeMat);
  c172Spinner.rotation.x = -Math.PI / 2;
  c172Spinner.position.set(0, 0.04, -4.35);
  c172Group.add(c172Spinner);

  const c172PropHub = new THREE.Group();
  c172PropHub.position.set(0, 0.04, -4.22);
  for (let b = 0; b < 2; b++) {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.94, 0.025), propBladeMat);
    blade.position.y = b === 0 ? 0.47 : -0.47;
    blade.rotation.y = 0.22;
    c172PropHub.add(blade);
    const tip = new THREE.Mesh(new THREE.BoxGeometry(0.125, 0.14, 0.028), propTipMat);
    tip.position.y = b === 0 ? 0.88 : -0.88;
    c172PropHub.add(tip);
  }
  c172Group.add(c172PropHub);

  // High rectangular-tapered wing (11.0m wingspan) + iconic V-struts!
  const c172FlapPivots: THREE.Group[] = [];
  const c172AileronPivots: Array<{ pivot: THREE.Group; side: -1 | 1 }> = [];
  for (const s of [-1, 1] as const) {
    const wing = new THREE.Mesh(new THREE.BoxGeometry(5.5, 0.15, 1.48), wingMat);
    wing.position.set(2.75 * s, 0.72, -0.95);
    wing.rotation.z = s * 0.028;
    wing.castShadow = true;
    c172Group.add(wing);

    const wtip = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 1.48), wingletMat);
    wtip.position.set(5.52 * s, 0.8, -0.95);
    c172Group.add(wtip);

    // Wing support strut from lower fuselage to mid-wing
    const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 2.95, 8), darkMetalMat);
    strut.position.set(1.75 * s, 0.16, -0.95);
    strut.rotation.z = s * 1.15;
    c172Group.add(strut);

    const fp = new THREE.Group();
    fp.position.set(1.85 * s, 0.68, -0.22);
    const fm = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.06, 0.34), wingMat);
    fm.position.z = 0.16;
    fp.add(fm);
    c172Group.add(fp);
    c172FlapPivots.push(fp);

    const ap = new THREE.Group();
    ap.position.set(4.1 * s, 0.72, -0.22);
    const am = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.06, 0.3), wingMat);
    am.position.z = 0.14;
    ap.add(am);
    c172Group.add(ap);
    c172AileronPivots.push({ pivot: ap, side: s });
  }

  // Swept vertical tail with Airline Logo + rudder + horizontal stabilizer
  const c172RudderPivot = buildSweptTailAndRudder(c172Group, tailMat, {
    baseY: 0.25,
    baseZ: 2.35,
    dorsalLeadZ: -0.55,
    rootLeadZ: 0.1,
    tipLeadZ: 0.85,
    tipHingeZ: 1.4,
    rootHingeZ: 1.25,
    height: 1.85,
    finThickness: 0.12,
    rudderRootChord: 0.48,
    rudderTipChord: 0.3,
    rudderThickness: 0.1,
  });
  const c172HStab = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.1, 0.92), wingMat);
  c172HStab.position.set(0, 0.28, 3.52);
  c172Group.add(c172HStab);
  const c172ElevatorPivot = new THREE.Group();
  c172ElevatorPivot.position.set(0, 0.28, 3.96);
  const c172ElevMesh = new THREE.Mesh(new THREE.BoxGeometry(3.3, 0.07, 0.32), wingMat);
  c172ElevMesh.position.z = 0.16;
  c172ElevatorPivot.add(c172ElevMesh);
  c172Group.add(c172ElevatorPivot);

  // Fixed tricycle gear with streamlined wheel pants (tire bottoms at y = -1.35!)
  const c172NoseGear = new THREE.Group();
  c172NoseGear.position.set(0, -0.45, -3.15);
  const c172NStrut = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.72, 8), chromeMat);
  c172NStrut.position.y = -0.36;
  c172NoseGear.add(c172NStrut);
  const c172NWheel = createWheelPair(0.18, 0.11, 0);
  c172NWheel.position.y = -0.72;
  c172NoseGear.add(c172NWheel);
  const c172NFairing = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 0.42, 6, 10), cowlingMat);
  c172NFairing.rotation.x = Math.PI / 2;
  c172NFairing.position.set(0, -0.66, 0.04);
  c172NoseGear.add(c172NFairing);
  c172Group.add(c172NoseGear);

  for (const s of [-1, 1] as const) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.95, 0.12), darkMetalMat);
    leg.position.set(0.88 * s, -0.76, -0.45);
    leg.rotation.z = s * 0.42;
    c172Group.add(leg);
    const mw = createWheelPair(0.21, 0.13, 0);
    mw.position.set(1.18 * s, -1.14, -0.45);
    c172Group.add(mw);
    const fairing = new THREE.Mesh(new THREE.CapsuleGeometry(0.19, 0.48, 6, 10), cowlingMat);
    fairing.rotation.x = Math.PI / 2;
    fairing.position.set(1.18 * s, -1.06, -0.42);
    c172Group.add(fairing);
  }

  // =========================================================================
  // B7. NEW AIRCRAFT 2 — BEECHCRAFT KING AIR 350 (Twin Turboprop T-Tail)
  // =========================================================================
  const ka350LathePoints: THREE.Vector2[] = [
    new THREE.Vector2(0.01, -7.15),
    new THREE.Vector2(0.32, -6.75),
    new THREE.Vector2(0.68, -5.65),
    new THREE.Vector2(0.88, -4.25),
    new THREE.Vector2(0.92, 2.85),
    new THREE.Vector2(0.76, 4.75),
    new THREE.Vector2(0.45, 6.2),
    new THREE.Vector2(0.1, 7.1),
  ];
  const ka350FuseGeo = new THREE.LatheGeometry(ka350LathePoints, 36);
  ka350FuseGeo.rotateX(Math.PI / 2);
  ka350FuseGeo.scale(0.96, 1.06, 1.0);
  linearizeFuselageUVs(ka350FuseGeo);
  const ka350FuseMesh = new THREE.Mesh(ka350FuseGeo, fuselageMat);
  ka350FuseMesh.castShadow = true;
  kingair350Group.add(ka350FuseMesh);

  const ka350WindshieldMesh = buildCockpitWindowAssembly(
    ka350LathePoints,
    1.06,
    0,
    {
      zFrontBot: -5.45,
      zFrontTop: -4.95,
      zMidBot: -4.85,
      zMidTop: -4.45,
      zRearBot: -4.15,
      zRearTop: -3.95,
    },
    cockpitGlassExteriorMat,
    cockpitFrameMat
  );
  kingair350Group.add(ka350WindshieldMesh);

  const kaPropHubs: Array<{ hub: THREE.Group; side: -1 | 1 }> = [];
  const kaFlapPivots: THREE.Group[] = [];
  const kaAileronPivots: Array<{ pivot: THREE.Group; side: -1 | 1 }> = [];
  for (const s of [-1, 1] as const) {
    const wShape = new THREE.Shape();
    wShape.moveTo(0, 1.15);
    wShape.lineTo(8.8 * s, 0.3);
    wShape.lineTo(8.8 * s, -0.58);
    wShape.lineTo(0, -1.25);
    wShape.closePath();
    const wGeo = new THREE.ExtrudeGeometry(wShape, { depth: 0.22, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 2 });
    wGeo.rotateX(-Math.PI / 2);
    const wMesh = new THREE.Mesh(wGeo, wingMat);
    wMesh.position.set(0, -0.45, -0.2);
    wMesh.rotation.z = s * 0.055;
    wMesh.castShadow = true;
    kingair350Group.add(wMesh);

    const wlet = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.95, 0.65), wingletMat);
    wlet.position.set(8.82 * s, 0.42, -0.05);
    wlet.rotation.z = -s * 0.16;
    kingair350Group.add(wlet);

    // PT6A-60A Twin Turboprop Nacelle + 4-blade spinning prop
    const nac = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.42, 3.1, 16), cowlingMat);
    nac.rotation.x = Math.PI / 2;
    nac.position.set(2.55 * s, -0.22, -1.25);
    nac.castShadow = true;
    kingair350Group.add(nac);

    const spin = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.55, 16), chromeMat);
    spin.rotation.x = -Math.PI / 2;
    spin.position.set(2.55 * s, -0.22, -3.05);
    kingair350Group.add(spin);

    const hub = new THREE.Group();
    hub.position.set(2.55 * s, -0.22, -2.85);
    for (let b = 0; b < 4; b++) {
      const ang = (b * Math.PI * 2) / 4;
      const bWrap = new THREE.Group();
      bWrap.rotation.z = ang;
      const bl = new THREE.Mesh(new THREE.BoxGeometry(0.13, 1.25, 0.028), propBladeMat);
      bl.position.y = 0.68;
      bl.rotation.y = 0.28;
      bWrap.add(bl);
      const tp = new THREE.Mesh(new THREE.BoxGeometry(0.135, 0.14, 0.03), propTipMat);
      tp.position.y = 1.26;
      bWrap.add(tp);
      hub.add(bWrap);
    }
    kingair350Group.add(hub);
    kaPropHubs.push({ hub, side: s });

    const fp = new THREE.Group();
    fp.position.set(4.0 * s, -0.25, 0.68);
    const fm = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.07, 0.36), wingMat);
    fm.position.z = 0.18;
    fp.add(fm);
    kingair350Group.add(fp);
    kaFlapPivots.push(fp);

    const ap = new THREE.Group();
    ap.position.set(6.9 * s, -0.08, 0.52);
    const am = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.06, 0.28), wingMat);
    am.position.z = 0.14;
    ap.add(am);
    kingair350Group.add(ap);
    kaAileronPivots.push({ pivot: ap, side: s });
  }

  // Secret King Air 350 +100 KT Turbo Dual Exhaust Plumes + Glowing Shock Rings (visible ONLY during King Air SHIFT Turbo!)
  const kaTurboOuterMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.85,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const kaTurboCoreMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.96,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const kaTurboPlumes: THREE.Group[] = [];
  for (const s of [-1, 1] as const) {
    const plume = new THREE.Group();
    plume.position.set(2.55 * s, -0.24, 0.35);
    const outerCone = new THREE.Mesh(new THREE.ConeGeometry(0.34, 3.8, 16, 1, true), kaTurboOuterMat);
    outerCone.rotation.x = Math.PI / 2;
    outerCone.position.z = 1.9;
    plume.add(outerCone);

    const innerCore = new THREE.Mesh(new THREE.ConeGeometry(0.18, 2.5, 12, 1, true), kaTurboCoreMat);
    innerCore.rotation.x = Math.PI / 2;
    innerCore.position.z = 1.25;
    plume.add(innerCore);

    for (const rz of [0.85, 1.75, 2.65]) {
      const shockRing = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.04, 8, 16), kaTurboCoreMat);
      shockRing.position.z = rz;
      plume.add(shockRing);
    }
    plume.visible = false;
    kingair350Group.add(plume);
    kaTurboPlumes.push(plume);
  }

  // Iconic King Air 350 High T-Tail with Airline Logo
  const kaRudderPivot = buildSweptTailAndRudder(kingair350Group, tailMat, {
    baseY: 0.42,
    baseZ: 4.5,
    dorsalLeadZ: -0.9,
    rootLeadZ: 0.15,
    tipLeadZ: 1.35,
    tipHingeZ: 2.15,
    rootHingeZ: 1.8,
    height: 3.15,
    finThickness: 0.18,
    rudderRootChord: 0.65,
    rudderTipChord: 0.42,
    rudderThickness: 0.14,
  });
  const kaHStab = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.13, 1.05), wingMat);
  kaHStab.position.set(0, 3.45, 6.45);
  kingair350Group.add(kaHStab);
  const kaElevatorPivot = new THREE.Group();
  kaElevatorPivot.position.set(0, 3.45, 6.95);
  const kaElevMesh = new THREE.Mesh(new THREE.BoxGeometry(5.4, 0.08, 0.34), wingMat);
  kaElevMesh.position.z = 0.17;
  kaElevatorPivot.add(kaElevMesh);
  kingair350Group.add(kaElevatorPivot);

  // Retractable tricycle gear (tire bottoms at y = -1.78)
  const kaNoseGearPivot = new THREE.Group();
  kaNoseGearPivot.position.set(0, -0.78, -5.2);
  const kaNStrut = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.72, 10), darkMetalMat);
  kaNStrut.position.y = -0.36;
  kaNoseGearPivot.add(kaNStrut);
  const kaNOleo = new THREE.Group();
  kaNOleo.position.y = -0.72;
  kaNOleo.add(createWheelPair(0.26, 0.14, 0.2));
  kaNoseGearPivot.add(kaNOleo);
  kingair350Group.add(kaNoseGearPivot);

  const buildKaMainGear = (side: -1 | 1) => {
    const pivot = new THREE.Group();
    pivot.position.set(2.55 * side, -0.62, -0.25);
    const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.84, 10), darkMetalMat);
    strut.position.y = -0.42;
    pivot.add(strut);
    const oleo = new THREE.Group();
    oleo.position.y = -0.84;
    oleo.add(createWheelPair(0.32, 0.17, 0.26));
    pivot.add(oleo);
    kingair350Group.add(pivot);
    return { pivot, oleo };
  };
  const kaLeftMainGear = buildKaMainGear(-1);
  const kaRightMainGear = buildKaMainGear(1);

  // =========================================================================
  // B8. NEW AIRCRAFT 3 — LEARJET 45XR (Sleek Twin Rear-Engine Business Jet)
  // =========================================================================
  const lj45LathePoints: THREE.Vector2[] = [
    new THREE.Vector2(0.01, -8.85),
    new THREE.Vector2(0.28, -8.3),
    new THREE.Vector2(0.68, -6.9),
    new THREE.Vector2(0.86, -5.2),
    new THREE.Vector2(0.88, 3.6),
    new THREE.Vector2(0.72, 5.8),
    new THREE.Vector2(0.42, 7.6),
    new THREE.Vector2(0.08, 8.85),
  ];
  const lj45FuseGeo = new THREE.LatheGeometry(lj45LathePoints, 36);
  lj45FuseGeo.rotateX(Math.PI / 2);
  lj45FuseGeo.scale(0.95, 1.02, 1.0);
  linearizeFuselageUVs(lj45FuseGeo);
  const lj45FuseMesh = new THREE.Mesh(lj45FuseGeo, fuselageMat);
  lj45FuseMesh.castShadow = true;
  learjet45Group.add(lj45FuseMesh);

  const lj45WindshieldMesh = buildCockpitWindowAssembly(
    lj45LathePoints,
    1.02,
    0,
    {
      zFrontBot: -6.95,
      zFrontTop: -6.25,
      zMidBot: -6.1,
      zMidTop: -5.55,
      zRearBot: -5.3,
      zRearTop: -5.0,
    },
    cockpitGlassExteriorMat,
    cockpitFrameMat
  );
  learjet45Group.add(lj45WindshieldMesh);

  const ljFlapPivots: THREE.Group[] = [];
  const ljAileronPivots: Array<{ pivot: THREE.Group; side: -1 | 1 }> = [];
  for (const s of [-1, 1] as const) {
    // Sleek swept business-jet wing + sharp canted Learjet winglets
    const wShape = new THREE.Shape();
    wShape.moveTo(0, 1.25);
    wShape.lineTo(7.25 * s, -0.65);
    wShape.lineTo(7.25 * s, -1.45);
    wShape.lineTo(0, -1.45);
    wShape.closePath();
    const wGeo = new THREE.ExtrudeGeometry(wShape, { depth: 0.18, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 2 });
    wGeo.rotateX(-Math.PI / 2);
    const wMesh = new THREE.Mesh(wGeo, wingMat);
    wMesh.position.set(0, -0.52, 0.3);
    wMesh.rotation.z = s * 0.04;
    wMesh.castShadow = true;
    learjet45Group.add(wMesh);

    const wlet = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.22, 0.72), wingletMat);
    wlet.position.set(7.32 * s, 0.34, 1.38);
    wlet.rotation.z = -s * 0.24;
    learjet45Group.add(wlet);

    // Rear fuselage-mounted Honeywell TFE731 turbofan pods!
    const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.12, 1.2), wingMat);
    pylon.position.set(1.02 * s, 0.16, 4.45);
    learjet45Group.add(pylon);

    const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.36, 2.85, 20), cowlingMat);
    pod.rotation.x = Math.PI / 2;
    pod.position.set(1.42 * s, 0.18, 4.5);
    pod.castShadow = true;
    learjet45Group.add(pod);

    const intake = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.055, 10, 20), chromeMat);
    intake.position.set(1.42 * s, 0.18, 3.08);
    learjet45Group.add(intake);

    const fan = new THREE.Group();
    fan.position.set(1.42 * s, 0.18, 3.22);
    const fanDisk = new THREE.Mesh(new THREE.CircleGeometry(0.36, 16), darkMetalMat);
    fanDisk.rotation.y = Math.PI;
    fan.add(fanDisk);
    learjet45Group.add(fan);
    if (s < 0) leftFanDisks.push(fan);
    else rightFanDisks.push(fan);

    // Ventral delta stability fin under tailcone
    const vFin = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.55, 1.35), cowlingMat);
    vFin.position.set(0.42 * s, -0.58, 6.4);
    vFin.rotation.z = s * 0.52;
    learjet45Group.add(vFin);

    const fp = new THREE.Group();
    fp.position.set(2.8 * s, -0.45, 1.62);
    const fm = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.06, 0.34), wingMat);
    fm.position.z = 0.17;
    fp.add(fm);
    learjet45Group.add(fp);
    ljFlapPivots.push(fp);

    const ap = new THREE.Group();
    ap.position.set(5.4 * s, -0.35, 1.68);
    const am = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.05, 0.26), wingMat);
    am.position.z = 0.13;
    ap.add(am);
    learjet45Group.add(ap);
    ljAileronPivots.push({ pivot: ap, side: s });
  }

  // Swept T-Tail with Airline Logo
  const ljRudderPivot = buildSweptTailAndRudder(learjet45Group, tailMat, {
    baseY: 0.36,
    baseZ: 5.5,
    dorsalLeadZ: -1.1,
    rootLeadZ: 0.2,
    tipLeadZ: 1.65,
    tipHingeZ: 2.45,
    rootHingeZ: 1.95,
    height: 2.95,
    finThickness: 0.16,
    rudderRootChord: 0.72,
    rudderTipChord: 0.44,
    rudderThickness: 0.13,
  });
  const ljHStab = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.12, 0.96), wingMat);
  ljHStab.position.set(0, 3.22, 7.65);
  learjet45Group.add(ljHStab);
  const ljElevatorPivot = new THREE.Group();
  ljElevatorPivot.position.set(0, 3.22, 8.1);
  const ljElevMesh = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.07, 0.32), wingMat);
  ljElevMesh.position.z = 0.16;
  ljElevatorPivot.add(ljElevMesh);
  learjet45Group.add(ljElevatorPivot);

  // Retractable Learjet gear (tire bottoms at y = -1.72)
  const ljNoseGearPivot = new THREE.Group();
  ljNoseGearPivot.position.set(0, -0.74, -6.4);
  const ljNStrut = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.72, 10), darkMetalMat);
  ljNStrut.position.y = -0.36;
  ljNoseGearPivot.add(ljNStrut);
  const ljNOleo = new THREE.Group();
  ljNOleo.position.y = -0.72;
  ljNOleo.add(createWheelPair(0.24, 0.12, 0.18));
  ljNoseGearPivot.add(ljNOleo);
  learjet45Group.add(ljNoseGearPivot);

  const buildLjMainGear = (side: -1 | 1) => {
    const pivot = new THREE.Group();
    pivot.position.set(1.85 * side, -0.66, 0.85);
    const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.78, 10), darkMetalMat);
    strut.position.y = -0.39;
    pivot.add(strut);
    const oleo = new THREE.Group();
    oleo.position.y = -0.78;
    oleo.add(createWheelPair(0.28, 0.16, 0.24));
    pivot.add(oleo);
    learjet45Group.add(pivot);
    return { pivot, oleo };
  };
  const ljLeftMainGear = buildLjMainGear(-1);
  const ljRightMainGear = buildLjMainGear(1);

  // =========================================================================
  // B9. NEW AIRCRAFT 4 — BOEING 737-700 NG (Compact Nimble 737 Airliner)
  // =========================================================================
  const b737700LathePoints: THREE.Vector2[] = [
    new THREE.Vector2(0.01, -16.8),
    new THREE.Vector2(0.48, -16.4),
    new THREE.Vector2(1.18, -15.25),
    new THREE.Vector2(1.68, -13.7),
    new THREE.Vector2(1.88, -11.9),
    new THREE.Vector2(1.88, 9.2),
    new THREE.Vector2(1.68, 11.8),
    new THREE.Vector2(1.15, 14.3),
    new THREE.Vector2(0.48, 16.2),
    new THREE.Vector2(0.14, 16.8),
  ];
  const b737700FuseGeo = new THREE.LatheGeometry(b737700LathePoints, 44);
  b737700FuseGeo.rotateX(Math.PI / 2);
  b737700FuseGeo.scale(1.0, 1.06, 1.0);
  linearizeFuselageUVs(b737700FuseGeo);
  const b737700FuseMesh = new THREE.Mesh(b737700FuseGeo, fuselageMat);
  b737700FuseMesh.castShadow = true;
  b737_700Group.add(b737700FuseMesh);

  const b737700WindshieldMesh = buildCockpitWindowAssembly(
    b737700LathePoints,
    1.06,
    0,
    {
      zFrontBot: -14.75,
      zFrontTop: -14.0,
      zMidBot: -13.9,
      zMidTop: -13.3,
      zRearBot: -12.95,
      zRearTop: -12.6,
    },
    cockpitGlassExteriorMat,
    cockpitFrameMat
  );
  b737_700Group.add(b737700WindshieldMesh);

  const b737700FlapPivots: THREE.Group[] = [];
  const b737700AileronPivots: Array<{ pivot: THREE.Group; side: -1 | 1 }> = [];
  for (const s of [-1, 1] as const) {
    const wShape = new THREE.Shape();
    wShape.moveTo(0, 3.1);
    wShape.lineTo(17.5 * s, -3.5);
    wShape.lineTo(17.5 * s, -4.9);
    wShape.lineTo(0, -2.2);
    wShape.closePath();
    const wGeo = new THREE.ExtrudeGeometry(wShape, { depth: 0.42, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.06, bevelSegments: 2 });
    wGeo.rotateX(-Math.PI / 2);
    const wMesh = new THREE.Mesh(wGeo, wingMat);
    wMesh.position.set(0, -0.78, -0.4);
    wMesh.rotation.z = s * 0.065;
    wMesh.castShadow = true;
    b737_700Group.add(wMesh);

    // Classic tall Boeing 737-700 NG Blended Winglet
    const wlet = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.45, 1.15), wingletMat);
    wlet.position.set(17.6 * s, 1.35, 3.8);
    wlet.rotation.z = -s * 0.16;
    b737_700Group.add(wlet);

    buildTurbofanEngine(b737_700Group, [5.45 * s, -1.55, -2.1], 0.92, 3.55, s, narrowContrails);

    const fp = new THREE.Group();
    fp.position.set(6.5 * s, -0.58, 2.45);
    const fm = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.1, 0.72), wingMat);
    fm.position.z = 0.36;
    fp.add(fm);
    b737_700Group.add(fp);
    b737700FlapPivots.push(fp);

    const ap = new THREE.Group();
    ap.position.set(13.5 * s, 0.02, 3.7);
    const am = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.09, 0.5), wingMat);
    am.position.z = 0.25;
    ap.add(am);
    b737_700Group.add(ap);
    b737700AileronPivots.push({ pivot: ap, side: s });
  }

  const b737700RudderPivot = buildSweptTailAndRudder(b737_700Group, tailMat, {
    baseY: 1.0,
    baseZ: 10.6,
    dorsalLeadZ: -2.2,
    rootLeadZ: 0.35,
    tipLeadZ: 3.6,
    tipHingeZ: 4.9,
    rootHingeZ: 3.85,
    height: 7.1,
    finThickness: 0.34,
    rudderRootChord: 1.35,
    rudderTipChord: 0.72,
    rudderThickness: 0.26,
  });
  const b737700HStab = new THREE.Mesh(new THREE.BoxGeometry(12.2, 0.24, 2.2), wingMat);
  b737700HStab.position.set(0, 0.9, 14.2);
  b737_700Group.add(b737700HStab);
  const b737700ElevatorPivot = new THREE.Group();
  b737700ElevatorPivot.position.set(0, 0.9, 15.25);
  const b737700ElevMesh = new THREE.Mesh(new THREE.BoxGeometry(11.8, 0.14, 0.65), wingMat);
  b737700ElevMesh.position.z = 0.32;
  b737700ElevatorPivot.add(b737700ElevMesh);
  b737_700Group.add(b737700ElevatorPivot);

  const b737700NoseGearPivot = new THREE.Group();
  b737700NoseGearPivot.position.set(0, -1.25, -12.6);
  const b737700NStrut = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 1.32, 12), darkMetalMat);
  b737700NStrut.position.y = -0.66;
  b737700NoseGearPivot.add(b737700NStrut);
  const b737700NOleo = new THREE.Group();
  b737700NOleo.position.y = -1.28;
  b737700NOleo.add(createWheelPair(0.38, 0.2, 0.32));
  b737700NoseGearPivot.add(b737700NOleo);
  b737_700Group.add(b737700NoseGearPivot);

  const build737700MainGear = (side: -1 | 1) => {
    const pivot = new THREE.Group();
    pivot.position.set(2.9 * side, -1.12, 0.55);
    const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 1.32, 12), darkMetalMat);
    strut.position.y = -0.66;
    pivot.add(strut);
    const oleo = new THREE.Group();
    oleo.position.y = -1.28;
    oleo.add(createWheelPair(0.54, 0.28, 0.48));
    pivot.add(oleo);
    b737_700Group.add(pivot);
    return { pivot, oleo };
  };
  const b737700LeftMainGear = build737700MainGear(-1);
  const b737700RightMainGear = build737700MainGear(1);

  // =========================================================================
  // B10. NEW AIRCRAFT 5 — BOEING 737 MAX 8 (Chevron LEAP-1B & Split-Tip AT Winglets)
  // =========================================================================
  const max8LathePoints: THREE.Vector2[] = [
    new THREE.Vector2(0.01, -19.7),
    new THREE.Vector2(0.52, -19.25),
    new THREE.Vector2(1.25, -18.0),
    new THREE.Vector2(1.75, -16.3),
    new THREE.Vector2(1.9, -14.2),
    new THREE.Vector2(1.9, 11.4),
    new THREE.Vector2(1.7, 14.2),
    new THREE.Vector2(1.16, 17.0),
    new THREE.Vector2(0.45, 19.1),
    new THREE.Vector2(0.12, 19.75),
  ];
  const max8FuseGeo = new THREE.LatheGeometry(max8LathePoints, 48);
  max8FuseGeo.rotateX(Math.PI / 2);
  max8FuseGeo.scale(1.0, 1.06, 1.0);
  linearizeFuselageUVs(max8FuseGeo);
  const max8FuseMesh = new THREE.Mesh(max8FuseGeo, fuselageMat);
  max8FuseMesh.castShadow = true;
  b737_max8Group.add(max8FuseMesh);

  const max8WindshieldMesh = buildCockpitWindowAssembly(
    max8LathePoints,
    1.06,
    0,
    {
      zFrontBot: -17.55,
      zFrontTop: -16.75,
      zMidBot: -16.65,
      zMidTop: -16.0,
      zRearBot: -15.65,
      zRearTop: -15.3,
    },
    cockpitGlassExteriorMat,
    cockpitFrameMat
  );
  b737_max8Group.add(max8WindshieldMesh);

  const max8FlapPivots: THREE.Group[] = [];
  const max8AileronPivots: Array<{ pivot: THREE.Group; side: -1 | 1 }> = [];
  for (const s of [-1, 1] as const) {
    const wShape = new THREE.Shape();
    wShape.moveTo(0, 3.3);
    wShape.lineTo(17.9 * s, -3.65);
    wShape.lineTo(17.9 * s, -5.05);
    wShape.lineTo(0, -2.3);
    wShape.closePath();
    const wGeo = new THREE.ExtrudeGeometry(wShape, { depth: 0.44, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.06, bevelSegments: 2 });
    wGeo.rotateX(-Math.PI / 2);
    const wMesh = new THREE.Mesh(wGeo, wingMat);
    wMesh.position.set(0, -0.78, -0.2);
    wMesh.rotation.z = s * 0.068;
    wMesh.castShadow = true;
    b737_max8Group.add(wMesh);

    // Signature Boeing 737 MAX Dual-Blade Split-Tip AT Winglets (upper + lower angled scimitars!)
    const upperBlade = new THREE.Mesh(new THREE.BoxGeometry(0.13, 2.35, 1.05), wingletMat);
    upperBlade.position.set(18.15 * s, 1.48, 4.15);
    upperBlade.rotation.z = -s * 0.28;
    b737_max8Group.add(upperBlade);

    const lowerBlade = new THREE.Mesh(new THREE.BoxGeometry(0.11, 1.38, 0.85), wingletMat);
    lowerBlade.position.set(18.08 * s, -0.35, 4.1);
    lowerBlade.rotation.z = s * 0.38;
    b737_max8Group.add(lowerBlade);

    // Oversized CFM LEAP-1B Engine Nacelle + Distinctive Sawtooth Chevron Exhaust Collar!
    buildTurbofanEngine(b737_max8Group, [5.75 * s, -1.52, -2.85], 1.12, 4.05, s, narrowContrails);
    const chevronRing = new THREE.Group();
    chevronRing.position.set(5.75 * s, -1.52, -0.82);
    for (let c = 0; c < 12; c++) {
      const ang = (c * Math.PI * 2) / 12;
      const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.42, 3), cowlingMat);
      tooth.rotation.x = Math.PI / 2;
      tooth.position.set(Math.cos(ang) * 0.96, Math.sin(ang) * 0.96, 0.16);
      chevronRing.add(tooth);
    }
    b737_max8Group.add(chevronRing);

    const fp = new THREE.Group();
    fp.position.set(6.7 * s, -0.58, 2.65);
    const fm = new THREE.Mesh(new THREE.BoxGeometry(7.0, 0.1, 0.74), wingMat);
    fm.position.z = 0.37;
    fp.add(fm);
    b737_max8Group.add(fp);
    max8FlapPivots.push(fp);

    const ap = new THREE.Group();
    ap.position.set(13.8 * s, 0.06, 3.92);
    const am = new THREE.Mesh(new THREE.BoxGeometry(4.5, 0.09, 0.52), wingMat);
    am.position.z = 0.26;
    ap.add(am);
    b737_max8Group.add(ap);
    max8AileronPivots.push({ pivot: ap, side: s });
  }

  const max8RudderPivot = buildSweptTailAndRudder(b737_max8Group, tailMat, {
    baseY: 1.0,
    baseZ: 13.0,
    dorsalLeadZ: -2.3,
    rootLeadZ: 0.4,
    tipLeadZ: 3.7,
    tipHingeZ: 5.05,
    rootHingeZ: 4.0,
    height: 7.35,
    finThickness: 0.34,
    rudderRootChord: 1.4,
    rudderTipChord: 0.74,
    rudderThickness: 0.26,
  });
  const max8HStab = new THREE.Mesh(new THREE.BoxGeometry(12.6, 0.24, 2.25), wingMat);
  max8HStab.position.set(0, 0.92, 16.9);
  b737_max8Group.add(max8HStab);
  const max8ElevatorPivot = new THREE.Group();
  max8ElevatorPivot.position.set(0, 0.92, 17.98);
  const max8ElevMesh = new THREE.Mesh(new THREE.BoxGeometry(12.2, 0.14, 0.68), wingMat);
  max8ElevMesh.position.z = 0.34;
  max8ElevatorPivot.add(max8ElevMesh);
  b737_max8Group.add(max8ElevatorPivot);

  const max8NoseGearPivot = new THREE.Group();
  max8NoseGearPivot.position.set(0, -1.25, -15.4);
  const max8NStrut = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.115, 1.42, 12), darkMetalMat);
  max8NStrut.position.y = -0.71;
  max8NoseGearPivot.add(max8NStrut);
  const max8NOleo = new THREE.Group();
  max8NOleo.position.y = -1.38;
  max8NOleo.add(createWheelPair(0.39, 0.21, 0.34));
  max8NoseGearPivot.add(max8NOleo);
  b737_max8Group.add(max8NoseGearPivot);

  const buildMax8MainGear = (side: -1 | 1) => {
    const pivot = new THREE.Group();
    pivot.position.set(3.05 * side, -1.12, 0.72);
    const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.145, 1.38, 12), darkMetalMat);
    strut.position.y = -0.69;
    pivot.add(strut);
    const oleo = new THREE.Group();
    oleo.position.y = -1.36;
    oleo.add(createWheelPair(0.56, 0.29, 0.5));
    pivot.add(oleo);
    b737_max8Group.add(pivot);
    return { pivot, oleo };
  };
  const max8LeftMainGear = buildMax8MainGear(-1);
  const max8RightMainGear = buildMax8MainGear(1);

  // =========================================================================
  // B11. NEW AIRCRAFT 6 — BOEING 787-9 DREAMLINER (Widebody Raked-Wing Jet)
  // =========================================================================
  const b787LathePoints: THREE.Vector2[] = [
    new THREE.Vector2(0.01, -31.4),
    new THREE.Vector2(0.75, -30.6),
    new THREE.Vector2(1.85, -28.6),
    new THREE.Vector2(2.62, -25.6),
    new THREE.Vector2(2.88, -21.8),
    new THREE.Vector2(2.88, 18.0),
    new THREE.Vector2(2.6, 22.5),
    new THREE.Vector2(1.85, 26.8),
    new THREE.Vector2(0.78, 30.1),
    new THREE.Vector2(0.18, 31.4),
  ];
  const b787FuseGeo = new THREE.LatheGeometry(b787LathePoints, 48);
  b787FuseGeo.rotateX(Math.PI / 2);
  b787FuseGeo.scale(1.0, 1.05, 1.0);
  linearizeFuselageUVs(b787FuseGeo);
  const b787FuseMesh = new THREE.Mesh(b787FuseGeo, fuselageMat);
  b787FuseMesh.castShadow = true;
  b787_9Group.add(b787FuseMesh);

  const b787WindshieldMesh = buildCockpitWindowAssembly(
    b787LathePoints,
    1.05,
    0,
    {
      zFrontBot: -28.3,
      zFrontTop: -27.2,
      zMidBot: -27.1,
      zMidTop: -26.2,
      zRearBot: -25.7,
      zRearTop: -25.2,
    },
    cockpitGlassExteriorMat,
    cockpitFrameMat
  );
  b787_9Group.add(b787WindshieldMesh);

  const b787FlapPivots: THREE.Group[] = [];
  const b787AileronPivots: Array<{ pivot: THREE.Group; side: -1 | 1 }> = [];
  for (const s of [-1, 1] as const) {
    // Signature Boeing 787 Curved Upward-Flexing Raked Composite Wings (60.1m span!)
    const inShape = new THREE.Shape();
    inShape.moveTo(0, 6.2);
    inShape.lineTo(18.5 * s, -2.5);
    inShape.lineTo(18.5 * s, -6.0);
    inShape.lineTo(0, -4.6);
    inShape.closePath();
    const inGeo = new THREE.ExtrudeGeometry(inShape, { depth: 0.68, bevelEnabled: true, bevelThickness: 0.1, bevelSize: 0.1, bevelSegments: 2 });
    inGeo.rotateX(-Math.PI / 2);
    const inWing = new THREE.Mesh(inGeo, wingMat);
    inWing.position.set(0, -1.2, -1.2);
    inWing.rotation.z = s * 0.085;
    inWing.castShadow = true;
    b787_9Group.add(inWing);

    // Swept raked outer wingtip with iconic upward Dreamliner flex!
    const outShape = new THREE.Shape();
    outShape.moveTo(0, 0);
    outShape.lineTo(11.6 * s, -6.2);
    outShape.lineTo(11.6 * s, -7.4);
    outShape.lineTo(0, -3.5);
    outShape.closePath();
    const outGeo = new THREE.ExtrudeGeometry(outShape, { depth: 0.36, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.06, bevelSegments: 2 });
    outGeo.rotateX(-Math.PI / 2);
    const outWing = new THREE.Mesh(outGeo, wingMat);
    outWing.position.set(18.2 * s, 0.35, 1.3);
    outWing.rotation.z = s * 0.18;
    outWing.castShadow = true;
    b787_9Group.add(outWing);

    // Massive GEnx Scalloped Chevron Widebody Turbofan Engine!
    buildTurbofanEngine(b787_9Group, [10.4 * s, -2.25, -4.4], 1.62, 5.45, s, a380Contrails);
    const chev = new THREE.Group();
    chev.position.set(10.4 * s, -2.25, -1.68);
    for (let c = 0; c < 16; c++) {
      const ang = (c * Math.PI * 2) / 16;
      const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.56, 3), cowlingMat);
      tooth.rotation.x = Math.PI / 2;
      tooth.position.set(Math.cos(ang) * 1.38, Math.sin(ang) * 1.38, 0.22);
      chev.add(tooth);
    }
    b787_9Group.add(chev);

    const fp = new THREE.Group();
    fp.position.set(10.2 * s, -0.55, 4.25);
    const fm = new THREE.Mesh(new THREE.BoxGeometry(10.5, 0.14, 1.05), wingMat);
    fm.position.z = 0.52;
    fp.add(fm);
    b787_9Group.add(fp);
    b787FlapPivots.push(fp);

    const ap = new THREE.Group();
    ap.position.set(22.5 * s, 1.15, 7.6);
    const am = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.12, 0.72), wingMat);
    am.position.z = 0.36;
    ap.add(am);
    b787_9Group.add(ap);
    b787AileronPivots.push({ pivot: ap, side: s });
  }

  const b787RudderPivot = buildSweptTailAndRudder(b787_9Group, tailMat, {
    baseY: 1.5,
    baseZ: 20.6,
    dorsalLeadZ: -3.2,
    rootLeadZ: 0.55,
    tipLeadZ: 5.8,
    tipHingeZ: 7.8,
    rootHingeZ: 6.4,
    height: 11.4,
    finThickness: 0.48,
    rudderRootChord: 2.2,
    rudderTipChord: 1.15,
    rudderThickness: 0.36,
  });
  const b787HStab = new THREE.Mesh(new THREE.BoxGeometry(19.4, 0.34, 3.3), wingMat);
  b787HStab.position.set(0, 1.3, 26.8);
  b787_9Group.add(b787HStab);
  const b787ElevatorPivot = new THREE.Group();
  b787ElevatorPivot.position.set(0, 1.3, 28.4);
  const b787ElevMesh = new THREE.Mesh(new THREE.BoxGeometry(18.8, 0.18, 0.95), wingMat);
  b787ElevMesh.position.z = 0.48;
  b787ElevatorPivot.add(b787ElevMesh);
  b787_9Group.add(b787ElevatorPivot);

  // 787-9 Retractable Widebody Gear with 4-Wheel Main Bogies (tire bottoms at y = -4.25)
  const b787NoseGearPivot = new THREE.Group();
  b787NoseGearPivot.position.set(0, -1.95, -24.2);
  const b787NStrut = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 1.85, 12), darkMetalMat);
  b787NStrut.position.y = -0.92;
  b787NoseGearPivot.add(b787NStrut);
  const b787NOleo = new THREE.Group();
  b787NOleo.position.y = -1.82;
  b787NOleo.add(createWheelPair(0.48, 0.25, 0.42));
  b787NoseGearPivot.add(b787NOleo);
  b787_9Group.add(b787NoseGearPivot);

  const build787MainGear = (side: -1 | 1) => {
    const pivot = new THREE.Group();
    pivot.position.set(4.9 * side, -1.75, 1.6);
    const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 1.92, 12), darkMetalMat);
    strut.position.y = -0.96;
    pivot.add(strut);
    const oleo = new THREE.Group();
    oleo.position.y = -1.88;
    const frontPair = createWheelPair(0.62, 0.32, 0.72);
    frontPair.position.z = -0.78;
    const rearPair = createWheelPair(0.62, 0.32, 0.72);
    rearPair.position.z = 0.78;
    const bogieBeam = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.18, 1.7), darkMetalMat);
    oleo.add(frontPair, rearPair, bogieBeam);
    pivot.add(oleo);
    b787_9Group.add(pivot);
    return { pivot, oleo };
  };
  const b787LeftMainGear = build787MainGear(-1);
  const b787RightMainGear = build787MainGear(1);

  // Contact shadow plane
  const shadowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(36, 42),
    new THREE.MeshBasicMaterial({
      map: createRadialContactShadowTexture(),
      transparent: true,
      depthWrite: false,
      opacity: 0.52,
    })
  );
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.set(0, -3.1, 0);
  root.add(shadowPlane);

  // =========================================================================
  // C. UNOBSTRUCTED HIGH-DETAIL 3D FLIGHT DECK COCKPIT
  // =========================================================================
  const cockpitMetalMat = new THREE.MeshStandardMaterial({
    color: 0x223044,
    roughness: 0.58,
    metalness: 0.35,
  });
  const cockpitTrimMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.72,
    metalness: 0.2,
  });
  const seatFabricMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.92,
    metalness: 0.05,
  });

  const cockpitLight = new THREE.PointLight(0xdbeafe, 1.45, 4.8, 1.5);
  cockpitLight.position.set(0, 1.38, -16.65);
  cockpitGroup.add(cockpitLight);

  // Floor & Side Consoles (extended back to rear bulkhead so cockpit is 100% enclosed!)
  const ckFloor = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.1, 3.05), cockpitTrimMat);
  ckFloor.position.set(0, 0.02, -16.65);
  cockpitGroup.add(ckFloor);

  const cockpitWallMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.68,
    metalness: 0.22,
  });
  const cockpitLinerMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.76,
    metalness: 0.12,
  });

  // Procedural Circuit Breaker Rack Texture (P6 / P18 Rear Bulkhead Panels)
  const cbCanvas = document.createElement('canvas');
  cbCanvas.width = 256;
  cbCanvas.height = 512;
  const cbCtx = cbCanvas.getContext('2d')!;
  cbCtx.fillStyle = '#182230';
  cbCtx.fillRect(0, 0, 256, 512);
  cbCtx.strokeStyle = '#334155';
  cbCtx.lineWidth = 4;
  cbCtx.strokeRect(6, 6, 244, 500);
  cbCtx.fillStyle = '#94a3b8';
  cbCtx.font = 'bold 14px monospace';
  cbCtx.fillText('CIRCUIT BREAKERS · P6/P18', 18, 28);
  for (let row = 0; row < 16; row++) {
    for (let col = 0; col < 8; col++) {
      const bx = 24 + col * 29;
      const by = 48 + row * 28;
      cbCtx.fillStyle = '#0b1220';
      cbCtx.beginPath();
      cbCtx.arc(bx, by, 7, 0, Math.PI * 2);
      cbCtx.fill();
      cbCtx.fillStyle = (row + col) % 7 === 0 ? '#f59e0b' : '#cbd5e1';
      cbCtx.beginPath();
      cbCtx.arc(bx, by, 3.8, 0, Math.PI * 2);
      cbCtx.fill();
    }
  }
  const cbTex = new THREE.CanvasTexture(cbCanvas);
  cbTex.colorSpace = THREE.SRGBColorSpace;
  const cbPanelMat = new THREE.MeshStandardMaterial({ map: cbTex, roughness: 0.6, metalness: 0.25 });

  [-1.12, 1.12].forEach((x) => {
    const sign = Math.sign(x);
    const sideConsole = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.64, 2.72), cockpitMetalMat);
    sideConsole.position.set(x, 0.36, -16.52);
    cockpitGroup.add(sideConsole);

    // Lower side bulkhead skin closing below the side windows
    const lowerSideSkin = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.78, 2.75), cockpitWallMat);
    lowerSideSkin.position.set(sign * 1.24, 0.39, -16.52);
    cockpitGroup.add(lowerSideSkin);

    // Upper side window header beam sealing top edge of side windows cleanly to the ceiling
    const upperSideHeader = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.32, 2.45), cockpitLinerMat);
    upperSideHeader.position.set(sign * 1.18, 1.56, -16.38);
    cockpitGroup.add(upperSideHeader);

    const sidePillar = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.96, 0.11), cockpitTrimMat);
    sidePillar.position.set(x * 0.98, 1.12, -17.34);
    sidePillar.rotation.x = 0.28;
    cockpitGroup.add(sidePillar);

    const aftPillar = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.32, 0.16), cockpitTrimMat);
    aftPillar.position.set(x * 1.0, 1.04, -15.88);
    cockpitGroup.add(aftPillar);

    // Solid enclosed aft side walls (seals completely behind the side windows to the rear bulkhead!)
    const aftSideWall = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.72, 0.86), cockpitWallMat);
    aftSideWall.position.set(sign * 1.21, 0.86, -15.54);
    cockpitGroup.add(aftSideWall);

    // Side circuit-breaker & oxygen mask stowage liner on aft side wall
    const sideLiner = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.82, 0.62), cockpitLinerMat);
    sideLiner.position.set(sign * 1.13, 1.05, -15.56);
    cockpitGroup.add(sideLiner);
  });

  // =========================================================================
  // FULL ENCLOSED REAR COCKPIT BULKHEAD, ARMORED DOOR, CB RACKS & CEILING
  // (Looking back from the flight deck ALWAYS sees a closed, detailed cockpit!)
  // =========================================================================
  const rearBulkheadWall = new THREE.Mesh(new THREE.BoxGeometry(2.58, 1.78, 0.12), cockpitWallMat);
  rearBulkheadWall.position.set(0, 0.88, -15.14);
  cockpitGroup.add(rearBulkheadWall);

  // Armored Flight Deck Entry Door centered on rear bulkhead
  const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(0.74, 1.56, 0.06), cockpitTrimMat);
  doorFrame.position.set(0, 0.82, -15.20);
  cockpitGroup.add(doorFrame);

  const doorLeaf = new THREE.Mesh(new THREE.BoxGeometry(0.62, 1.46, 0.05), cockpitLinerMat);
  doorLeaf.position.set(0, 0.82, -15.22);
  cockpitGroup.add(doorLeaf);

  // Door metallic handle, reinforced kickplate, brass peephole & LOCKED status lamp
  const doorKick = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.28, 0.02), darkMetalMat);
  doorKick.position.set(0, 0.24, -15.25);
  const doorHandle = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.032, 0.045), chromeMat);
  doorHandle.position.set(0.21, 0.78, -15.26);
  const doorPeephole = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.03, 12), chromeMat);
  doorPeephole.rotation.x = Math.PI / 2;
  doorPeephole.position.set(0, 1.26, -15.25);
  const doorLockLamp = new THREE.Mesh(
    new THREE.BoxGeometry(0.12, 0.036, 0.015),
    new THREE.MeshBasicMaterial({ color: 0x22c55e })
  );
  doorLockLamp.position.set(0, 1.44, -15.25);
  cockpitGroup.add(doorKick, doorHandle, doorPeephole, doorLockLamp);

  // Left & Right Rear Bulkhead Circuit Breaker Panels (P6 & P18)
  [-0.82, 0.82].forEach((bx) => {
    const cbBox = new THREE.Mesh(new THREE.BoxGeometry(0.68, 1.32, 0.09), cockpitMetalMat);
    cbBox.position.set(bx, 0.94, -15.22);
    cockpitGroup.add(cbBox);

    const cbFace = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 1.22), cbPanelMat);
    cbFace.position.set(bx, 0.94, -15.268);
    cbFace.rotation.y = Math.PI; // faces forward (-Z) toward the pilots!
    cockpitGroup.add(cbFace);
  });

  // Red Halon Cockpit Fire Extinguisher mounted on starboard rear bulkhead
  const extCyl = new THREE.Mesh(
    new THREE.CylinderGeometry(0.055, 0.055, 0.34, 14),
    new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.32, metalness: 0.35 })
  );
  extCyl.position.set(0.46, 0.36, -15.28);
  const extNozzle = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.07, 0.05), darkMetalMat);
  extNozzle.position.set(0.46, 0.56, -15.28);
  cockpitGroup.add(extCyl, extNozzle);

  // Enclosed Aft Ceiling Liner + Rear Dome Light sealing roof completely to rear bulkhead
  const aftCeilingLiner = new THREE.Mesh(new THREE.BoxGeometry(2.56, 0.12, 1.18), cockpitWallMat);
  aftCeilingLiner.position.set(0, 1.71, -15.66);
  cockpitGroup.add(aftCeilingLiner);

  const domeFixture = new THREE.Mesh(
    new THREE.CylinderGeometry(0.09, 0.09, 0.025, 16),
    new THREE.MeshBasicMaterial({ color: 0xfef3c7 })
  );
  domeFixture.position.set(0, 1.64, -15.58);
  cockpitGroup.add(domeFixture);

  const rearCockpitLight = new THREE.PointLight(0xe2e8f0, 0.9, 3.6, 1.6);
  rearCockpitLight.position.set(0, 1.54, -15.58);
  cockpitGroup.add(rearCockpitLight);

  // Sculpted Captain & First Officer Seats
  [-0.52, 0.52].forEach((sx) => {
    const seatBase = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.28, 0.48), seatFabricMat);
    seatBase.position.set(sx, 0.2, -16.18);
    const seatBack = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.66, 0.1), seatFabricMat);
    seatBack.position.set(sx, 0.62, -15.96);
    const headrest = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.18, 0.09), cockpitTrimMat);
    headrest.position.set(sx, 1.02, -15.98);
    const armL = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.36), cockpitTrimMat);
    armL.position.set(sx - 0.22, 0.44, -16.22);
    const armR = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.36), cockpitTrimMat);
    armR.position.set(sx + 0.22, 0.44, -16.22);
    cockpitGroup.add(seatBase, seatBack, headrest, armL, armR);
  });

  // Main Instrument Panel (MIP) & 6 Live Glass Displays
  const mipPanel = new THREE.Mesh(new THREE.BoxGeometry(2.26, 0.54, 0.14), cockpitMetalMat);
  mipPanel.position.set(0, 0.41, -17.44);
  mipPanel.rotation.x = -0.22;
  cockpitGroup.add(mipPanel);

  const mipDisplays = createCanvasPair(2048, 512);
  const mipDisplayMat = new THREE.MeshBasicMaterial({ map: mipDisplays.texture });
  const mipDisplayPlane = new THREE.Mesh(new THREE.PlaneGeometry(2.08, 0.46), mipDisplayMat);
  mipDisplayPlane.position.set(0, 0.43, -17.355);
  mipDisplayPlane.rotation.x = -0.22;
  cockpitGroup.add(mipDisplayPlane);

  // Slim, Recessed Glareshield & Completely Unobstructed Backlit MCP / FCU Panel!
  const mcpBox = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.145, 0.14), cockpitMetalMat);
  mcpBox.position.set(0, 0.675, -17.31);
  cockpitGroup.add(mcpBox);

  const mcpCanvas = createCanvasPair(1024, 160);
  const mcpFace = new THREE.Mesh(
    new THREE.PlaneGeometry(1.3, 0.132),
    new THREE.MeshBasicMaterial({ map: mcpCanvas.texture })
  );
  mcpFace.position.set(0, 0.675, -17.238);
  cockpitGroup.add(mcpFace);

  // Low-profile slim padded glare top seated strictly ABOVE the MCP (never overhangs or blocks!)
  const glareshieldTop = new THREE.Mesh(new THREE.BoxGeometry(2.22, 0.024, 0.22), cockpitTrimMat);
  glareshieldTop.position.set(0, 0.758, -17.33);
  cockpitGroup.add(glareshieldTop);

  // 4 Protruding 3D Metallic MCP/FCU Rotary Knobs (SPD, HDG, ALT, V/S)
  [-0.44, -0.18, 0.22, 0.48].forEach((kx) => {
    const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.021, 0.028, 14), chromeMat);
    knob.rotation.x = Math.PI / 2;
    knob.position.set(kx, 0.642, -17.224);
    cockpitGroup.add(knob);
  });

  // Glowing Master Warning (Red) & Master Caution (Amber) Glareshield Pushbuttons
  const masterWarnMat = new THREE.MeshBasicMaterial({ color: 0x3f1212 });
  const masterCautMat = new THREE.MeshBasicMaterial({ color: 0x452c0c });
  [-0.78, 0.78].forEach((mx) => {
    const warnLamp = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.036, 0.02), masterWarnMat);
    warnLamp.position.set(mx, 0.68, -17.24);
    const cautLamp = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.036, 0.02), masterCautMat);
    cautLamp.position.set(mx + (mx < 0 ? 0.06 : -0.06), 0.68, -17.24);
    cockpitGroup.add(warnLamp, cautLamp);
  });

  // Physical Landing Gear Lever + 3 Green Gear Annunciators
  const gearLeverPivot = new THREE.Group();
  gearLeverPivot.position.set(0.28, 0.49, -17.32);
  const gearStalk = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.14, 8), chromeMat);
  gearStalk.rotation.x = Math.PI / 2;
  gearStalk.position.set(0, 0, 0.06);
  const gearWheelKnob = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.022, 12), tireMat);
  gearWheelKnob.rotation.z = Math.PI / 2;
  gearWheelKnob.position.set(0, 0, 0.13);
  gearLeverPivot.add(gearStalk, gearWheelKnob);
  cockpitGroup.add(gearLeverPivot);

  const gearLightMat = new THREE.MeshBasicMaterial({ color: 0x22c55e });
  [-0.025, 0, 0.025].forEach((gx) => {
    const gl = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.014, 0.01), gearLightMat);
    gl.position.set(0.28 + gx, 0.57, -17.33);
    cockpitGroup.add(gl);
  });

  // Frameless Collimated Green HUD Combiner Glass cleanly floating above the slim glareshield!
  const hudCanvas = createCanvasPair(512, 384);
  const hudGlass = new THREE.Mesh(
    new THREE.PlaneGeometry(0.36, 0.25),
    new THREE.MeshBasicMaterial({
      map: hudCanvas.texture,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    })
  );
  hudGlass.position.set(-0.48, 0.98, -17.16);
  cockpitGroup.add(hudGlass);

  // Slim Windshield Center Post + Magnetic Standby Compass + High Eyebrow Arch
  const centerPillar = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.88, 0.09), cockpitTrimMat);
  centerPillar.position.set(0, 1.19, -17.48);
  centerPillar.rotation.x = 0.28;
  cockpitGroup.add(centerPillar);

  const standbyCompass = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.075, 0.08), cockpitMetalMat);
  standbyCompass.position.set(0, 1.38, -17.36);
  const compassFace = new THREE.Mesh(
    new THREE.PlaneGeometry(0.075, 0.036),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
  );
  compassFace.position.set(0, 1.38, -17.318);
  cockpitGroup.add(standbyCompass, compassFace);

  const eyebrowArch = new THREE.Mesh(new THREE.BoxGeometry(2.24, 0.08, 0.12), cockpitTrimMat);
  eyebrowArch.position.set(0, 1.56, -17.32);
  cockpitGroup.add(eyebrowArch);

  const sunVisorMat = new THREE.MeshBasicMaterial({
    color: 0x064e3b,
    transparent: true,
    opacity: 0.36,
    side: THREE.DoubleSide,
  });
  [-0.52, 0.52].forEach((vx) => {
    const visor = new THREE.Mesh(new THREE.PlaneGeometry(0.38, 0.09), sunVisorMat);
    visor.position.set(vx, 1.49, -17.28);
    visor.rotation.x = 0.22;
    cockpitGroup.add(visor);
  });

  // Backlit 3D Overhead Panel
  const overheadTex = createOverheadPanelTexture();
  const overheadFrame = new THREE.Mesh(new THREE.BoxGeometry(2.12, 0.14, 1.22), cockpitMetalMat);
  overheadFrame.position.set(0, 1.62, -16.68);
  overheadFrame.rotation.x = -0.22;
  cockpitGroup.add(overheadFrame);

  const overheadFace = new THREE.Mesh(
    new THREE.PlaneGeometry(1.98, 1.08),
    new THREE.MeshBasicMaterial({ map: overheadTex })
  );
  overheadFace.position.set(0, 1.545, -16.67);
  overheadFace.rotation.x = Math.PI / 2 - 0.22;
  cockpitGroup.add(overheadFace);

  // Left-Side EFB Flight Tablet
  const efbCanvas = createCanvasPair(384, 512);
  const efbBody = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.28, 0.21), cockpitTrimMat);
  efbBody.position.set(-0.97, 0.62, -16.92);
  efbBody.rotation.y = 0.55;
  const efbScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.19, 0.25),
    new THREE.MeshBasicMaterial({ map: efbCanvas.texture })
  );
  efbScreen.position.set(-0.955, 0.62, -16.915);
  efbScreen.rotation.y = Math.PI / 2 + 0.55;
  cockpitGroup.add(efbBody, efbScreen);

  // Boeing 737 Dual Control Yokes
  const yokes: THREE.Group[] = [];
  [-0.5, 0.5].forEach((x) => {
    const columnPivot = new THREE.Group();
    columnPivot.position.set(x, 0.04, -16.86);
    const column = new THREE.Mesh(
      new THREE.CylinderGeometry(0.032, 0.038, 0.46, 10),
      cockpitTrimMat
    );
    column.position.set(0, 0.22, 0);
    columnPivot.add(column);

    const hornPivot = new THREE.Group();
    hornPivot.position.set(0, 0.44, 0);
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.038, 0.038), cockpitTrimMat);
    hornPivot.add(bar);
    [-0.16, 0.16].forEach((hx) => {
      const grip = new THREE.Mesh(
        new THREE.CylinderGeometry(0.022, 0.022, 0.2, 8),
        cockpitTrimMat
      );
      grip.position.set(hx, 0.08, 0);
      hornPivot.add(grip);
    });
    columnPivot.add(hornPivot);
    cockpitGroup.add(columnPivot);
    yokes.push(columnPivot);
  });

  // Airbus A320 / A380 Dual Sidesticks
  const sidesticks: THREE.Group[] = [];
  [-0.95, 0.95].forEach((x) => {
    const stickPivot = new THREE.Group();
    stickPivot.position.set(x, 0.66, -16.76);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 0.04, 12), cockpitTrimMat);
    const stick = new THREE.Mesh(
      new THREE.CylinderGeometry(0.02, 0.026, 0.22, 10),
      cockpitTrimMat
    );
    stick.position.set(0, 0.11, 0);
    const redBtn = new THREE.Mesh(
      new THREE.SphereGeometry(0.015, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0xef4444 })
    );
    redBtn.position.set(0, 0.22, 0);
    stickPivot.add(base, stick, redBtn);
    stickPivot.visible = false;
    cockpitGroup.add(stickPivot);
    sidesticks.push(stickPivot);
  });

  // Animated Rudder Pedals
  const leftPedalGroups: THREE.Group[] = [];
  const rightPedalGroups: THREE.Group[] = [];
  [-0.5, 0.5].forEach((cx) => {
    const lp = new THREE.Group();
    lp.position.set(cx - 0.11, 0.12, -17.24);
    lp.add(new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.14, 0.025), darkMetalMat));
    cockpitGroup.add(lp);
    leftPedalGroups.push(lp);

    const rp = new THREE.Group();
    rp.position.set(cx + 0.11, 0.12, -17.24);
    rp.add(new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.14, 0.025), darkMetalMat));
    cockpitGroup.add(rp);
    rightPedalGroups.push(rp);
  });

  // Center Pedestal: Dual FMC/MCDU + 2/4-Lever Throttle Quadrant + Trim Wheels + Radio Stack
  const pedestal = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.44, 1.28), cockpitMetalMat);
  pedestal.position.set(0, 0.24, -16.68);
  cockpitGroup.add(pedestal);

  const fmcTexL = createFmcTexture('CAPT FMC / MCDU');
  const fmcTexR = createFmcTexture('F/O FMC / MCDU');
  [-0.14, 0.14].forEach((fx, idx) => {
    const fmc = new THREE.Mesh(
      new THREE.PlaneGeometry(0.21, 0.24),
      new THREE.MeshBasicMaterial({ map: idx === 0 ? fmcTexL : fmcTexR })
    );
    fmc.position.set(fx, 0.472, -17.13);
    fmc.rotation.x = -Math.PI / 2 + 0.34;
    cockpitGroup.add(fmc);
  });

  const quadBox = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.12, 0.36), cockpitTrimMat);
  quadBox.position.set(0, 0.48, -16.82);
  cockpitGroup.add(quadBox);

  const trimWheels: THREE.Mesh[] = [];
  [-0.28, 0.28].forEach((wx) => {
    const tw = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.032, 20), cockpitTrimMat);
    tw.rotation.z = Math.PI / 2;
    tw.position.set(wx, 0.42, -16.8);
    const stripe = new THREE.Mesh(
      new THREE.BoxGeometry(0.036, 0.32, 0.022),
      new THREE.MeshBasicMaterial({ color: 0xffffff })
    );
    tw.add(stripe);
    cockpitGroup.add(tw);
    trimWheels.push(tw);
  });

  // 2-Lever Throttle Quadrant
  const throttlePivot2 = new THREE.Group();
  throttlePivot2.position.set(0, 0.49, -16.84);
  [-0.055, 0.055].forEach((tx) => {
    const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.22, 8), chromeMat);
    stalk.position.set(tx, 0.1, 0);
    throttlePivot2.add(stalk);
    const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.09, 10), cockpitTrimMat);
    knob.rotation.z = Math.PI / 2;
    knob.position.set(tx, 0.21, 0);
    throttlePivot2.add(knob);
  });
  cockpitGroup.add(throttlePivot2);

  // 4-Lever Throttle Quadrant (Airbus A380-800)
  const throttlePivot4 = new THREE.Group();
  throttlePivot4.position.set(0, 0.49, -16.84);
  [-0.09, -0.03, 0.03, 0.09].forEach((tx) => {
    const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.22, 8), chromeMat);
    stalk.position.set(tx, 0.1, 0);
    throttlePivot4.add(stalk);
    const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.048, 10), cockpitTrimMat);
    knob.rotation.z = Math.PI / 2;
    knob.position.set(tx, 0.21, 0);
    throttlePivot4.add(knob);
  });
  throttlePivot4.visible = false;
  cockpitGroup.add(throttlePivot4);

  const flapLeverPivot = new THREE.Group();
  flapLeverPivot.position.set(0.18, 0.49, -16.78);
  const flapStalk = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.17, 8), chromeMat);
  flapStalk.position.set(0, 0.08, 0);
  const flapCap = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.015, 0.04), chromeMat);
  flapCap.position.set(0, 0.165, 0);
  flapLeverPivot.add(flapStalk, flapCap);
  cockpitGroup.add(flapLeverPivot);

  const spoilerLeverPivot = new THREE.Group();
  spoilerLeverPivot.position.set(-0.18, 0.49, -16.78);
  const spoilerStalk = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.17, 8), chromeMat);
  spoilerStalk.position.set(0, 0.08, 0);
  const spoilerCap = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.02, 10), cockpitTrimMat);
  spoilerCap.position.set(0, 0.165, 0);
  spoilerLeverPivot.add(spoilerStalk, spoilerCap);
  cockpitGroup.add(spoilerLeverPivot);

  const parkBrakeMat = new THREE.MeshBasicMaterial({ color: 0x334155 });
  const parkBrakeHandle = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.035, 0.08), parkBrakeMat);
  parkBrakeHandle.position.set(-0.18, 0.48, -16.56);
  cockpitGroup.add(parkBrakeHandle);

  const radioTex = createPedestalRadioTexture();
  const radioFace = new THREE.Mesh(
    new THREE.PlaneGeometry(0.46, 0.44),
    new THREE.MeshBasicMaterial({ map: radioTex })
  );
  radioFace.position.set(0, 0.462, -16.32);
  radioFace.rotation.x = -Math.PI / 2;
  cockpitGroup.add(radioFace);

  cockpitGroup.visible = false;

  // Real, physically-attached 3D Commercial Passenger Cabin with true transparent windows
  const cabinAssembly = createRealAircraftCabin();
  const cabinGroup = cabinAssembly.group;
  cabinGroup.visible = false;
  root.add(cabinGroup);

  let customGlbRoot: THREE.Object3D | null = null;
  let displayRedrawAccum = 0;
  let prevOnGround = true;
  let tireSmokeTimer = 0;

  const getEffectiveLivery = (): LiveryConfig => {
    if (!activeCustomization) return currentLivery;
    if (!activeCustomization.useCustomPaint) {
      return {
        ...currentLivery,
        registration: activeCustomization.registration || currentLivery.registration,
      };
    }
    return {
      ...currentLivery,
      fuselageTop: activeCustomization.fuselageTop || currentLivery.fuselageTop,
      fuselageBottom: activeCustomization.fuselageBottom || currentLivery.fuselageBottom,
      tailPrimary: activeCustomization.tailColor || currentLivery.tailPrimary,
      tailSecondary: activeCustomization.tailColor || currentLivery.tailSecondary,
      tailAccent: activeCustomization.accentStripe || currentLivery.tailAccent,
      accentStripe: activeCustomization.accentStripe || currentLivery.accentStripe,
      engineCowling: activeCustomization.engineColor || currentLivery.engineCowling,
      wingletColor: activeCustomization.wingletColor || currentLivery.wingletColor,
      registration: activeCustomization.registration || currentLivery.registration,
    };
  };

  const rebuildUniqueExtraModel = (extraId: ExtraAircraftId) => {
    if (activeUniqueRig) {
      uniqueExtraContainer.remove(activeUniqueRig.root);
      activeUniqueRig.dispose();
      activeUniqueRig = null;
    }
    const eff = getEffectiveLivery();
    activeUniqueRig = buildUniqueExtraAircraft(
      extraId,
      eff,
      Boolean(activeCustomization?.useCustomPaint)
    );
    activeUniqueId = extraId;
    uniqueExtraContainer.add(activeUniqueRig.root);
  };

  const rebuildTextures = () => {
    const eff = getEffectiveLivery();
    const newFuseTex = createFuselageTexture(eff, currentAircraftId);
    const newTailTex = createTailTexture(eff, currentAircraftId);
    fuselageTex.dispose();
    tailTex.dispose();
    fuselageTex = newFuseTex;
    tailTex = newTailTex;
    fuselageMat.map = fuselageTex;
    fuselageMat.needsUpdate = true;
    tailMat.map = tailTex;
    tailMat.needsUpdate = true;
    cowlingMat.color.set(eff.engineCowling);
    wingletMat.color.set(eff.wingletColor);
    concordeWingMat.color.set(eff.fuselageTop || '#f8fafc');
    if (activeUniqueId) {
      rebuildUniqueExtraModel(activeUniqueId);
    }
  };

  const setAircraftVariant = (aircraftId: AircraftId) => {
    currentAircraftId = aircraftId;
    const coreId = resolveCoreAircraftId(aircraftId);
    const extraMeta = getExtraAircraftMeta(aircraftId);
    const isUniqueExtra = Boolean(extraMeta);
    const isA380 = coreId === 'a380';
    const isConcorde = coreId === 'concorde';
    const isAtr72 = coreId === 'atr72';
    const isEs30 = coreId === 'es30';
    const isC172 = coreId === 'c172';
    const isKingAir = coreId === 'kingair350';
    const isLearjet = coreId === 'learjet45';
    const isB737700 = coreId === 'b737_700';
    const isB737Max8 = coreId === 'b737_max8';
    const isB787 = coreId === 'b787_9';
    const isCyberFly = coreId === 'cyberfly';
    const isNarrow = coreId === 'b738' || coreId === 'a320';
    const isAirbus =
      extraMeta
        ? extraMeta.spec.cockpitStyle === 'airbus'
        : coreId === 'a320' || isA380 || isEs30 || isCyberFly;
    const isQuad = extraMeta
      ? extraMeta.spec.engineCount === 4
      : isA380 || isConcorde || isEs30;

    if (isUniqueExtra) {
      narrowBodyGroup.visible = false;
      a380Group.visible = false;
      concordeGroup.visible = false;
      atr72Group.visible = false;
      es30Group.visible = false;
      c172Group.visible = false;
      kingair350Group.visible = false;
      learjet45Group.visible = false;
      b737_700Group.visible = false;
      b737_max8Group.visible = false;
      b787_9Group.visible = false;
      cyberflyGroup.visible = false;
      uniqueExtraContainer.visible = true;
      exteriorGroup.scale.setScalar(1.0);
      rebuildUniqueExtraModel(aircraftId as ExtraAircraftId);
    } else {
      if (activeUniqueRig) {
        uniqueExtraContainer.remove(activeUniqueRig.root);
        activeUniqueRig.dispose();
        activeUniqueRig = null;
        activeUniqueId = null;
      }
      uniqueExtraContainer.visible = false;
      narrowBodyGroup.visible = isNarrow;
      a380Group.visible = isA380;
      concordeGroup.visible = isConcorde;
      atr72Group.visible = isAtr72;
      es30Group.visible = isEs30;
      c172Group.visible = isC172;
      kingair350Group.visible = isKingAir;
      learjet45Group.visible = isLearjet;
      b737_700Group.visible = isB737700;
      b737_max8Group.visible = isB737Max8;
      b787_9Group.visible = isB787;
      cyberflyGroup.visible = isCyberFly;
      exteriorGroup.scale.setScalar(1.0);
    }

    cockpitGroup.position.set(
      0,
      isA380
        ? 1.63
        : isB787
        ? 0.55
        : isConcorde
        ? -0.14
        : isAtr72
        ? -0.31
        : isEs30
        ? -0.47
        : isC172
        ? -0.58
        : isKingAir
        ? -0.48
        : isLearjet
        ? -0.52
        : isCyberFly
        ? -0.62
        : 0,
      isA380
        ? -13.67
        : isB787
        ? -10.8
        : isConcorde
        ? -3.45
        : isAtr72
        ? 5.36
        : isEs30
        ? 8.26
        : isC172
        ? 15.1
        : isKingAir
        ? 11.7
        : isLearjet
        ? 10.2
        : isCyberFly
        ? 16.5
        : isB737700
        ? 2.85
        : 0
    );
    cabinAssembly.setAircraftVariant(aircraftId);

    lowerScimitars.forEach((m) => {
      m.visible = !isAirbus;
    });
    yokes.forEach((y) => {
      y.visible = !isAirbus;
    });
    sidesticks.forEach((s) => {
      s.visible = isAirbus;
    });
    throttlePivot2.visible = !isQuad;
    throttlePivot4.visible = isQuad;

    rebuildTextures();
  };

  setAircraftVariant(initialAircraftId);

  const update = (
    state: FlightState,
    inputs: ControlInputs,
    timeSec: number,
    dt: number,
    isCockpitView: boolean,
    warnings: ActiveWarning[] = [],
    autopilot?: AutopilotState,
    smokeEnabled = false,
    isCabinView = false
  ) => {
    const coreId = resolveCoreAircraftId(currentAircraftId);
    const isA380 = coreId === 'a380';
    const isConcorde = coreId === 'concorde';
    const isAtr72 = coreId === 'atr72';
    const isEs30 = coreId === 'es30';
    const isC172 = coreId === 'c172';
    const isKingAir = coreId === 'kingair350';
    const isLearjet = coreId === 'learjet45';
    const isB737700 = coreId === 'b737_700';
    const isB737Max8 = coreId === 'b737_max8';
    const isB787 = coreId === 'b787_9';
    const isCyberFly = coreId === 'cyberfly';
    const isNarrow = coreId === 'b738' || coreId === 'a320';
    const hideExteriorSkin = isCockpitView || isCabinView;
    cockpitGroup.visible = isCockpitView;
    cabinGroup.visible = isCabinView;
    if (activeUniqueRig) {
      activeUniqueRig.update(
        state,
        inputs,
        timeSec,
        dt,
        hideExteriorSkin || Boolean(customGlbRoot),
        isCabinView
      );
    }
    const showCore = !activeUniqueRig && !hideExteriorSkin && !customGlbRoot;
    fuselageMesh.visible = showCore && isNarrow;
    windshieldMesh.visible = showCore && isNarrow;
    fairingMesh.visible = showCore && isNarrow;
    satcomDome.visible = showCore && isNarrow;
    vhfTop1.visible = showCore && isNarrow;
    vhfTop2.visible = showCore && isNarrow;
    vhfBelly.visible = showCore && isNarrow;
    noseTipRing.visible = showCore && isNarrow;
    a380FuseMesh.visible = showCore && isA380;
    a380WindshieldMesh.visible = showCore && isA380;
    a380Fairing.visible = showCore && isA380;
    concordeFuseMesh.visible = showCore && isConcorde;
    concordeWindshieldMesh.visible = showCore && isConcorde;
    concordePitot.visible = showCore && isConcorde;
    atr72FuseMesh.visible = showCore && isAtr72;
    atr72WindshieldMesh.visible = showCore && isAtr72;
    es30FuseMesh.visible = showCore && isEs30;
    es30WindshieldMesh.visible = showCore && isEs30;
    c172FuseMesh.visible = showCore && isC172;
    c172Windshield.visible = showCore && isC172;
    ka350FuseMesh.visible = showCore && isKingAir;
    ka350WindshieldMesh.visible = showCore && isKingAir;
    lj45FuseMesh.visible = showCore && isLearjet;
    lj45WindshieldMesh.visible = showCore && isLearjet;
    b737700FuseMesh.visible = showCore && isB737700;
    b737700WindshieldMesh.visible = showCore && isB737700;
    max8FuseMesh.visible = showCore && isB737Max8;
    max8WindshieldMesh.visible = showCore && isB737Max8;
    b787FuseMesh.visible = showCore && isB787;
    b787WindshieldMesh.visible = showCore && isB787;

    // Update live Concorde cabin Mach / Speed LED bulkhead display when inside cabin
    if (isCabinView) {
      cabinAssembly.updateFlightTelemetry(state.iasKt, state.mach, state.altitudeMeters * METERS_TO_FEET);
    }

    // 1. Engine Fan & Propeller Spin
    const fanSpeedL = state.n1Left > 2 ? 1.5 + (state.n1Left / 100) * 32.0 : 0.2;
    const fanSpeedR = state.n1Right > 2 ? 1.5 + (state.n1Right / 100) * 32.0 : 0.2;
    leftFanDisks.forEach((f) => {
      f.rotation.z -= fanSpeedL * dt;
    });
    rightFanDisks.forEach((f) => {
      f.rotation.z -= fanSpeedR * dt;
    });
    if (isAtr72) {
      for (const p of atrPropHubs) {
        const rpm = p.side < 0 ? fanSpeedL : fanSpeedR;
        p.hub.rotation.z -= rpm * 1.15 * dt;
      }
    }
    if (isEs30) {
      for (const p of es30PropHubs) {
        const rpm = p.side < 0 ? fanSpeedL : fanSpeedR;
        p.hub.rotation.z -= rpm * 1.35 * dt * p.side;
      }
    }
    if (isC172) {
      c172PropHub.rotation.z -= fanSpeedL * 1.45 * dt;
    }
    if (isKingAir) {
      for (const p of kaPropHubs) {
        const rpm = p.side < 0 ? fanSpeedL : fanSpeedR;
        p.hub.rotation.z -= rpm * 1.25 * dt;
      }
    }

    // 2. High-Altitude Condensation Contrails (Airshow Smoke is now rendered by real world-space AirshowSmokeSystem!)
    const highAltContrail =
      !isCockpitView && !smokeEnabled && !isEs30 && !isC172 && state.altitudeMeters > 5400 && state.iasKt > 180
        ? THREE.MathUtils.clamp(((state.altitudeMeters - 5400) / 2200) * ((state.n1Left + state.n1Right) / 180), 0, 0.28)
        : 0;
    contrailMat.opacity = highAltContrail;
    contrailMat.color.setHex(0xf8fafc);
    narrowContrails.forEach((c) => {
      c.visible = (isNarrow || isB737700 || isB737Max8) && highAltContrail > 0.01;
    });
    a380Contrails.forEach((c) => {
      c.visible = (isA380 || isB787) && highAltContrail > 0.01;
    });

    // 3. Touchdown Tire Smoke Burst
    if (state.onGround && !prevOnGround && state.groundSpeedKt > 65) {
      tireSmokeTimer = 2.4;
    }
    prevOnGround = state.onGround;
    if (tireSmokeTimer > 0) {
      tireSmokeTimer = Math.max(0, tireSmokeTimer - dt);
      const frac = tireSmokeTimer / 2.4;
      tireSmokeMat.opacity = frac * 0.65;
      const gearY = isA380 ? -5.1 : isConcorde ? -4.1 : -2.85;
      const trackX = isA380 ? 6.8 : isConcorde ? 3.85 : 3.1;
      tireSmokePuffs.forEach((puff, idx) => {
        puff.visible = !isCockpitView;
        const side = idx < 3 ? -1 : 1;
        const slot = idx % 3;
        puff.position.set(
          side * trackX,
          gearY + (1 - frac) * 1.4,
          1.8 + slot * 4.5 + (1 - frac) * 14
        );
        const sc = (isA380 ? 1.7 : 1.0) * (0.8 + (1 - frac) * 1.6);
        puff.scale.set(sc, sc, 1);
      });
    } else {
      tireSmokePuffs.forEach((p) => {
        p.visible = false;
      });
    }

    // 4. Thrust Reverser Sleeves
    const revOffset = state.reverserDeploy * (isA380 ? 0.85 : 0.55);
    reverserSleeves.forEach((item) => {
      item.mesh.position.z = item.baseZ + revOffset;
    });

    // 5. Control Surfaces (including FIXED Rudder Sign: Right Rudder -> trailing edge swings RIGHT, nose swings RIGHT!)
    const flapAngle = (state.flapsDeg / 40) * 0.62;
    const flapDrop = (state.flapsDeg / 40) * 0.22;
    leftWingParts.flapPivot.rotation.x = -flapAngle;
    rightWingParts.flapPivot.rotation.x = -flapAngle;
    leftWingParts.flapPivot.position.y = -0.22 - flapDrop;
    rightWingParts.flapPivot.position.y = -0.22 - flapDrop;

    a380LeftWing.flapPivot.rotation.x = -flapAngle;
    a380RightWing.flapPivot.rotation.x = -flapAngle;
    a380LeftWing.flapPivot.position.y = -0.42 - flapDrop * 1.6;
    a380RightWing.flapPivot.position.y = -0.42 - flapDrop * 1.6;

    const spoilerAngle = state.spoilersDeploy * 0.85;
    leftWingParts.spoilerPivot.rotation.x = spoilerAngle;
    rightWingParts.spoilerPivot.rotation.x = spoilerAngle;
    a380LeftWing.spoilerPivot.rotation.x = spoilerAngle;
    a380RightWing.spoilerPivot.rotation.x = spoilerAngle;

    const aileronAngle = state.aileronDeflect * 0.42;
    leftWingParts.aileronPivot.rotation.x = -aileronAngle;
    rightWingParts.aileronPivot.rotation.x = aileronAngle;
    a380LeftWing.aileronPivot.rotation.x = -aileronAngle;
    a380RightWing.aileronPivot.rotation.x = aileronAngle;

    const elevAngle = state.elevatorDeflect * 0.38;
    leftElevator.rotation.x = elevAngle;
    rightElevator.rotation.x = elevAngle;
    a380LeftElevator.rotation.x = elevAngle;
    a380RightElevator.rotation.x = elevAngle;

    // ATR 72 & Heart Aerospace ES-30 Control Surfaces
    atrFlapPivots.forEach((fp) => {
      fp.rotation.x = -flapAngle;
    });
    atrAileronPivots.forEach((ap) => {
      ap.pivot.rotation.x = ap.side * aileronAngle;
    });
    atrElevatorPivots.forEach((ep) => {
      ep.rotation.x = elevAngle;
    });
    es30FlapPivots.forEach((fp) => {
      fp.rotation.x = -flapAngle;
    });
    es30AileronPivots.forEach((ap) => {
      ap.pivot.rotation.x = ap.side * aileronAngle;
    });
    es30ElevatorPivots.forEach((ep) => {
      ep.rotation.x = elevAngle;
    });

    // New 6 Aircraft Control Surfaces
    c172FlapPivots.forEach((fp) => { fp.rotation.x = -flapAngle; });
    c172AileronPivots.forEach((ap) => { ap.pivot.rotation.x = ap.side * aileronAngle; });
    c172ElevatorPivot.rotation.x = elevAngle;
    c172RudderPivot.rotation.y = state.rudderDeflect * 0.5;

    kaFlapPivots.forEach((fp) => { fp.rotation.x = -flapAngle; });
    kaAileronPivots.forEach((ap) => { ap.pivot.rotation.x = ap.side * aileronAngle; });
    kaElevatorPivot.rotation.x = elevAngle;
    kaRudderPivot.rotation.y = state.rudderDeflect * 0.48;

    ljFlapPivots.forEach((fp) => { fp.rotation.x = -flapAngle; });
    ljAileronPivots.forEach((ap) => { ap.pivot.rotation.x = ap.side * aileronAngle; });
    ljElevatorPivot.rotation.x = elevAngle;
    ljRudderPivot.rotation.y = state.rudderDeflect * 0.48;

    b737700FlapPivots.forEach((fp) => { fp.rotation.x = -flapAngle; });
    b737700AileronPivots.forEach((ap) => { ap.pivot.rotation.x = ap.side * aileronAngle; });
    b737700ElevatorPivot.rotation.x = elevAngle;
    b737700RudderPivot.rotation.y = state.rudderDeflect * 0.48;

    max8FlapPivots.forEach((fp) => { fp.rotation.x = -flapAngle; });
    max8AileronPivots.forEach((ap) => { ap.pivot.rotation.x = ap.side * aileronAngle; });
    max8ElevatorPivot.rotation.x = elevAngle;
    max8RudderPivot.rotation.y = state.rudderDeflect * 0.48;

    b787FlapPivots.forEach((fp) => { fp.rotation.x = -flapAngle; });
    b787AileronPivots.forEach((ap) => { ap.pivot.rotation.x = ap.side * aileronAngle; });
    b787ElevatorPivot.rotation.x = elevAngle;
    b787RudderPivot.rotation.y = state.rudderDeflect * 0.46;

    // Positive rotation.y moves trailing edge (+Z) toward +X (RIGHT), matching right yaw / nose right!
    rudderPivot.rotation.y = state.rudderDeflect * 0.48;
    a380RudderPivot.rotation.y = state.rudderDeflect * 0.46;
    concordeRudderPivot.rotation.y = state.rudderDeflect * 0.48;
    atr72RudderPivot.rotation.y = state.rudderDeflect * 0.48;
    es30RudderPivot.rotation.y = state.rudderDeflect * 0.5;

    // Concorde Elevons (combine elevator pitch + differential aileron roll!), Afterburners, Mach Vapor Cone & 120 Speed Streaks!
    if (isConcorde) {
      for (const el of concordeElevonPivots) {
        el.pivot.rotation.x = elevAngle + el.side * aileronAngle * 0.85;
      }

      // 4 Olympus 593 Afterburner Plumes + Pulsing Shock Diamonds (+ Hyper-Turbo Plasma Cone when SHIFT Turbo Active!)
      const turboOn = Boolean(state.concordeTurboActive);
      const avgN1 = (state.n1Left + state.n1Right) * 0.5;
      const reheatPower = turboOn ? 1.0 : THREE.MathUtils.clamp((Math.max(inputs.throttle, avgN1 / 100) - 0.62) / 0.38, 0, 1);
      const superFrac = turboOn ? 1.0 : THREE.MathUtils.clamp((state.iasKt - 340) / 960, 0, 1);
      const abActive = (turboOn || reheatPower > 0.04) && !state.landingLocked && (state.n1Left > 30 || state.n1Right > 30);
      if (abActive) {
        const flicker = 0.88 + Math.sin(timeSec * 56) * 0.08 + Math.cos(timeSec * 41) * 0.04;
        const abLen = ((turboOn ? 2.65 : 0.72) + reheatPower * 1.1 + superFrac * 1.15) * flicker;
        const abRad = (turboOn ? 1.28 : 0.8) + reheatPower * 0.32 + superFrac * 0.16;
        afterburnerOuterMat.opacity = (turboOn ? 0.95 : 0.5 + reheatPower * 0.42) * flicker;
        afterburnerCoreMat.opacity = (turboOn ? 1.0 : 0.64 + reheatPower * 0.34) * flicker;
        // Shift flame color from fiery orange-gold at takeoff to intense blue-white Mach 2 reheat, to cyan-plasma in SHIFT Turbo!
        if (turboOn) {
          afterburnerOuterMat.color.setHex(0x38bdf8);
          afterburnerCoreMat.color.setHex(0xffffff);
        } else {
          afterburnerOuterMat.color.setHex(0xff7b29).lerp(new THREE.Color(0x60a5fa), superFrac * 0.65);
          afterburnerCoreMat.color.setHex(0xfffbeb).lerp(new THREE.Color(0xe0f2fe), superFrac);
        }
        for (const ab of concordeAfterburners) {
          ab.visible = !isCockpitView && !isCabinView;
          ab.scale.set(abRad, abRad, abLen);
        }
      } else {
        for (const ab of concordeAfterburners) {
          ab.visible = false;
        }
      }

      // Dramatic Transonic Prandtl-Glauert Vapor Cone (peaks around Mach 0.96–1.18) + Hyper-Turbo Plasma Shock!
      const transonicBurst =
        state.mach > 0.92 && state.mach < 1.24
          ? Math.sin(((THREE.MathUtils.clamp(state.mach, 0.92, 1.24) - 0.92) / 0.32) * Math.PI)
          : 0;
      const steadyShock = turboOn ? 0.95 : state.mach >= 1.12 ? THREE.MathUtils.clamp((state.mach - 1.12) * 0.45, 0, 0.48) : 0;
      const coneStrength = Math.max(transonicBurst, steadyShock);
      if (coneStrength > 0.03 && !isCockpitView && !isCabinView) {
        concordeMachCone.visible = true;
        const pulse = 0.94 + Math.sin(timeSec * 32) * 0.06;
        concordeMachConeMat.opacity = THREE.MathUtils.clamp(coneStrength * (turboOn ? 0.48 : 0.34) * pulse, 0, 0.52);
        concordeMachConeMat.color.setHex(turboOn ? 0x38bdf8 : 0xf8fafc).lerp(new THREE.Color(0x93c5fd), superFrac * 0.6);
        const coneWidth = Math.max(0.55, 1.16 - superFrac * 0.46);
        concordeMachCone.scale.set(coneWidth, coneWidth, (turboOn ? 1.65 : 0.92) + superFrac * 0.48);
      } else {
        concordeMachCone.visible = false;
      }

      // 120-Streak 3D Supersonic Slipstream Wind Lines (intensifies wildly up to 1,000,000 KT Turbo!)
      if ((state.iasKt > 360 || turboOn) && dt > 0) {
        concordeSpeedStreaks.visible = true;
        const speedIntensity = turboOn ? 1.5 : THREE.MathUtils.clamp((state.iasKt - 360) / 880, 0.08, 1.0);
        speedStreakMat.opacity = Math.min(0.85, 0.14 + speedIntensity * 0.46);
        speedStreakMat.color.setHex(turboOn ? 0x38bdf8 : 0xf8fafc).lerp(new THREE.Color(0x7dd3fc), Math.min(1, speedIntensity * 0.55));
        const travelRate = 135 + speedIntensity * 680;
        const streakLen = 6.0 + speedIntensity * 38.0;
        for (let i = 0; i < SPEED_STREAK_COUNT; i++) {
          const sd = speedStreakData[i];
          sd.z += travelRate * sd.speedMult * dt;
          if (sd.z > 72) sd.z = -72 - (sd.z % 24);
          _streakDummy.position.set(
            Math.cos(sd.angle) * sd.radius,
            Math.sin(sd.angle) * sd.radius * 0.72 + 0.35,
            sd.z
          );
          _streakDummy.rotation.set(0, 0, 0);
          _streakDummy.scale.set(1, 1, streakLen * sd.lenMult);
          _streakDummy.updateMatrix();
          concordeSpeedStreaks.setMatrixAt(i, _streakDummy.matrix);
        }
        concordeSpeedStreaks.instanceMatrix.needsUpdate = true;
      } else {
        concordeSpeedStreaks.visible = false;
      }
    } else {
      concordeMachCone.visible = false;
      concordeSpeedStreaks.visible = false;
    }

    // King Air 350 Secret +100 KT SHIFT Turbo Dual Cyan Exhaust Flames & Shock Rings!
    const kaTurboActive = isKingAir && Boolean(state.kingAirTurboActive) && !isCockpitView && !isCabinView;
    if (kaTurboActive) {
      const kaFlicker = 0.88 + Math.sin(timeSec * 58) * 0.12 + Math.cos(timeSec * 43) * 0.05;
      kaTurboOuterMat.opacity = 0.82 * kaFlicker;
      kaTurboCoreMat.opacity = 0.96 * kaFlicker;
      for (const plume of kaTurboPlumes) {
        plume.visible = true;
        plume.scale.set(0.95 + kaFlicker * 0.14, 0.95 + kaFlicker * 0.14, 0.95 + kaFlicker * 0.35);
      }
    } else {
      for (const plume of kaTurboPlumes) {
        plume.visible = false;
      }
    }

    // 6. Retractable Landing Gear + Independent Oleo Compression + Nosewheel Steer
    const g = state.gearDeploy;
    const retractAngle = (1 - g) * (Math.PI * 0.52);

    noseGearPivot.rotation.x = -retractAngle;
    noseGearPivot.rotation.y = state.onGround ? -state.rudderDeflect * 0.48 : 0;
    noseGearPivot.visible = g > 0.04;
    leftMainGear.pivot.rotation.z = -retractAngle;
    rightMainGear.pivot.rotation.z = retractAngle;
    leftMainGear.pivot.visible = g > 0.04;
    rightMainGear.pivot.visible = g > 0.04;

    noseOleoGroup.position.y = -1.25 + state.noseGearCompression * 0.34;
    leftMainGear.oleo.position.y = -1.24 + state.leftGearCompression * 0.34;
    rightMainGear.oleo.position.y = -1.24 + state.rightGearCompression * 0.34;

    a380NoseGearPivot.rotation.x = -retractAngle;
    a380NoseGearPivot.rotation.y = state.onGround ? -state.rudderDeflect * 0.45 : 0;
    a380NoseGearPivot.visible = g > 0.04;
    a380LeftWingGear.pivot.rotation.z = -retractAngle;
    a380RightWingGear.pivot.rotation.z = retractAngle;
    a380LeftBodyGear.pivot.rotation.x = retractAngle;
    a380RightBodyGear.pivot.rotation.x = retractAngle;
    a380LeftWingGear.pivot.visible = g > 0.04;
    a380RightWingGear.pivot.visible = g > 0.04;
    a380LeftBodyGear.pivot.visible = g > 0.04;
    a380RightBodyGear.pivot.visible = g > 0.04;

    a380NoseOleo.position.y = -2.42 + state.noseGearCompression * 0.55;
    a380LeftWingGear.oleo.position.y = -2.48 + state.leftGearCompression * 0.55;
    a380RightWingGear.oleo.position.y = -2.48 + state.rightGearCompression * 0.55;
    a380LeftBodyGear.oleo.position.y = -2.48 + state.leftGearCompression * 0.55;
    a380RightBodyGear.oleo.position.y = -2.48 + state.rightGearCompression * 0.55;

    concordeNoseGearPivot.rotation.x = -retractAngle;
    concordeNoseGearPivot.rotation.y = state.onGround ? -state.rudderDeflect * 0.46 : 0;
    concordeNoseGearPivot.visible = g > 0.04;
    concordeLeftMainGear.pivot.rotation.z = -retractAngle;
    concordeRightMainGear.pivot.rotation.z = retractAngle;
    concordeLeftMainGear.pivot.visible = g > 0.04;
    concordeRightMainGear.pivot.visible = g > 0.04;
    concordeTailWheelPivot.rotation.x = retractAngle;
    concordeTailWheelPivot.visible = g > 0.04;

    concordeNoseOleo.position.y = -2.55 + state.noseGearCompression * 0.46;
    concordeLeftMainGear.oleo.position.y = -2.82 + state.leftGearCompression * 0.48;
    concordeRightMainGear.oleo.position.y = -2.82 + state.rightGearCompression * 0.48;

    atrNoseGearPivot.rotation.x = -retractAngle;
    atrNoseGearPivot.rotation.y = state.onGround ? -state.rudderDeflect * 0.52 : 0;
    atrNoseGearPivot.visible = g > 0.04;
    atrLeftMainGear.pivot.rotation.z = -retractAngle;
    atrRightMainGear.pivot.rotation.z = retractAngle;
    atrLeftMainGear.pivot.visible = g > 0.04;
    atrRightMainGear.pivot.visible = g > 0.04;
    atrNoseOleo.position.y = -0.84 + state.noseGearCompression * 0.22;
    atrLeftMainGear.oleo.position.y = -0.92 + state.leftGearCompression * 0.24;
    atrRightMainGear.oleo.position.y = -0.92 + state.rightGearCompression * 0.24;

    es30NoseGearPivot.rotation.x = -retractAngle;
    es30NoseGearPivot.rotation.y = state.onGround ? -state.rudderDeflect * 0.54 : 0;
    es30NoseGearPivot.visible = g > 0.04;
    es30LeftMainGear.pivot.rotation.z = -retractAngle;
    es30RightMainGear.pivot.rotation.z = retractAngle;
    es30LeftMainGear.pivot.visible = g > 0.04;
    es30RightMainGear.pivot.visible = g > 0.04;
    es30NoseOleo.position.y = -0.64 + state.noseGearCompression * 0.16;
    es30LeftMainGear.oleo.position.y = -0.62 + state.leftGearCompression * 0.18;
    es30RightMainGear.oleo.position.y = -0.62 + state.rightGearCompression * 0.18;

    // New 6 Aircraft Retractable Gear Animation (C172 is fixed gear!)
    kaNoseGearPivot.rotation.x = -retractAngle;
    kaNoseGearPivot.rotation.y = state.onGround ? -state.rudderDeflect * 0.52 : 0;
    kaNoseGearPivot.visible = g > 0.04;
    kaLeftMainGear.pivot.rotation.z = -retractAngle;
    kaRightMainGear.pivot.rotation.z = retractAngle;
    kaLeftMainGear.pivot.visible = g > 0.04;
    kaRightMainGear.pivot.visible = g > 0.04;

    ljNoseGearPivot.rotation.x = -retractAngle;
    ljNoseGearPivot.rotation.y = state.onGround ? -state.rudderDeflect * 0.52 : 0;
    ljNoseGearPivot.visible = g > 0.04;
    ljLeftMainGear.pivot.rotation.z = -retractAngle;
    ljRightMainGear.pivot.rotation.z = retractAngle;
    ljLeftMainGear.pivot.visible = g > 0.04;
    ljRightMainGear.pivot.visible = g > 0.04;

    b737700NoseGearPivot.rotation.x = -retractAngle;
    b737700NoseGearPivot.rotation.y = state.onGround ? -state.rudderDeflect * 0.48 : 0;
    b737700NoseGearPivot.visible = g > 0.04;
    b737700LeftMainGear.pivot.rotation.z = -retractAngle;
    b737700RightMainGear.pivot.rotation.z = retractAngle;
    b737700LeftMainGear.pivot.visible = g > 0.04;
    b737700RightMainGear.pivot.visible = g > 0.04;

    max8NoseGearPivot.rotation.x = -retractAngle;
    max8NoseGearPivot.rotation.y = state.onGround ? -state.rudderDeflect * 0.48 : 0;
    max8NoseGearPivot.visible = g > 0.04;
    max8LeftMainGear.pivot.rotation.z = -retractAngle;
    max8RightMainGear.pivot.rotation.z = retractAngle;
    max8LeftMainGear.pivot.visible = g > 0.04;
    max8RightMainGear.pivot.visible = g > 0.04;

    b787NoseGearPivot.rotation.x = -retractAngle;
    b787NoseGearPivot.rotation.y = state.onGround ? -state.rudderDeflect * 0.46 : 0;
    b787NoseGearPivot.visible = g > 0.04;
    b787LeftMainGear.pivot.rotation.z = -retractAngle;
    b787RightMainGear.pivot.rotation.z = retractAngle;
    b787LeftMainGear.pivot.visible = g > 0.04;
    b787RightMainGear.pivot.visible = g > 0.04;

    for (const wheel of spinningWheels) {
      wheel.rotation.x = -state.wheelSpinRad;
    }

    // Animate THE CYBERFLY retractable wings, steering wheels & thrusters in Flight Sim!
    if (isCyberFly) {
      const targetWings =
        !state.onGround || state.groundSpeedKt > 24 || inputs.throttle > 0.35 || state.flapsDeg > 0
          ? 1
          : 0;
      cyberflyWingAnim += (targetWings - cyberflyWingAnim) * Math.min(1, dt * 2.8);
      cyberflyRig.updateVisuals(
        {
          lat: state.lat,
          lon: state.lon,
          originLat: state.lat,
          originLon: state.lon,
          x: 0,
          y: 0,
          z: 0,
          groundElevM: state.groundElevationMeters,
          altitudeM: state.altitudeMeters,
          aglM: state.aglMeters,
          vx: state.vx,
          vy: state.vy,
          vz: state.vz,
          speedMs: state.groundSpeedKt * 0.514444,
          mph: state.iasKt * 1.15078,
          kmh: state.iasKt * 1.852,
          headingRad: state.headingRad,
          pitchRad: state.pitchRad,
          rollRad: state.rollRad,
          steerAngleRad: state.onGround ? state.rudderDeflect * 0.45 : 0,
          wheelSpinRad: state.wheelSpinRad,
          driftRatio: 0,
          suspensionCompression: [
            state.noseGearCompression * 0.5,
            state.noseGearCompression * 0.5,
            state.leftGearCompression * 0.5,
            state.rightGearCompression * 0.5,
          ],
          gear: !state.onGround ? 'FLY' : state.groundSpeedKt > 1 ? 'D' : 'P',
          batteryPct: Math.max(5, Math.min(100, (state.fuelKg / Math.max(1, state.maxFuelKg)) * 100)),
          rangeMi: Math.round((state.fuelKg / Math.max(1, state.maxFuelKg)) * 650),
          damagePct: 0,
          headlightsOn: inputs.landingLights,
          highBeamsOn: inputs.landingLights,
          leftIndicator: false,
          rightIndicator: false,
          hazardLights: false,
          brakeLightsOn: inputs.brakes > 0.1 || inputs.parkingBrake,
          landingLightsOn: inputs.landingLights || !state.onGround,
          doorsOpen: false,
          windowsDown: false,
          canFly: true,
          wingsDeployed: targetWings > 0.5,
          wingDeployProgress: cyberflyWingAnim,
          isFlying: !state.onGround,
          verticalSpeedFpm: state.verticalSpeedFpm,
          turboActive: inputs.throttle > 0.94,
          turboChargePct: 100,
          roadHeadingRad: state.headingRad,
          roadCenterX: 0,
          roadCenterZ: 0,
          roadHalfWidthM: 6.2,
          lateralOffsetM: 0,
          streetName: 'Flight Sim Airspace',
          isCrashed: false,
          crashTimerSec: 0,
          crashReason: null,
          spawnInvulnSec: 0,
          crashCount: 0,
          playerMode: 'driving',
          personX: 0,
          personZ: 0,
          personHeadingRad: 0,
          personWalkPhase: 0,
          ridingBotId: null,
          ridingBotName: null,
          isDrivingPoliceCar: false,
          policeSirenOn: false,
          nearbyPoliceCar: null,
          activeCarId: 'cyberfly',
          activePaintColor: '#d0d8e0',
          isDrivingStolenCar: false,
          stolenCarLabel: null,
          nearbyStealableCar: null,
          wantedStars: 0,
          chaseState: 'clear',
          evadeProgressPct: 0,
          bustedProgressPct: 0,
          nearestPoliceDistM: null,
          activePoliceCount: 0,
          gameMode: 'free_drive',
          gameActive: false,
          gameScore: 0,
          gameCheckpointsHit: 0,
          gameCheckpointsTotal: 0,
          gameTimerSec: 0,
          gameRacePosition: 1,
          gameStatusText: '',
          speedLimitMph: 65,
          nearSupercharger: false,
          chargingActive: false,
          inParkingBay: false,
          odometerMi: 0,
          sessionDistanceMi: 0,
          topSpeedSessionMph: state.iasKt * 1.15078,
          gpsTarget: null,
          driftActive: false,
          driftSlipRad: 0,
          driftAngleDeg: 0,
          driftCurrentScore: 0,
          driftMultiplier: 1,
          driftComboTimerSec: 0,
          driftBoostTier: 0,
          driftMiniTurboSec: 0,
          driftTotalScore: 0,
          driftBestSingleScore: 0,
          rpm: 3000,
          redlineFlash: false,
          gForceLat: 0,
          gForceLong: 0,
          tireTempC: 65,
          brakeTempPct: 10,
          burnoutActive: false,
          launchControlReady: false,
          airTimeSec: 0,
          lastJumpDistM: 0,
          bestJumpDistM: 0,
          nearMissCount: 0,
          nearMissCombo: 0,
          nearMissTimerSec: 0,
          oncomingSec: 0,
          coinsCollected: 0,
          ringsCollected: 0,
          driveMode: 'sport',
          tcsEnabled: true,
          absEnabled: true,
          cruiseControlMph: null,
          underglow: 'cyan',
          suspensionMode: 'stock',
          hydraulicHopOffset: 0,
          strobeLightbarOn: false,
          slowMoActive: false,
          hornActive: false,
          radioStation: 'off',
          trafficDensity: 'normal',
          autopilotEnabled: false,
          autopilotStatus: 'Manual Control',
          autopilotSpeedMph: 48,
          approachingLightColor: null,
          approachingLightDistM: null,
          navRouteWaypoints: [],
          navNextInstruction: null,
          navNextTurnDistM: null,
          navEtaSec: null,
          navDestinationName: null,
        },
        CAR_CATALOG.cyberfly,
        dt
      );
    }

    // 7. Ground Contact Shadow (plants tires & fuselage realistically onto Google Earth runways)
    const aglFactor = Math.max(
      0,
      1 -
        state.aglMeters /
          (isA380
            ? 85
            : isB787
            ? 74
            : isConcorde
            ? 72
            : isAtr72
            ? 44
            : isEs30 || isKingAir || isLearjet
            ? 34
            : isC172 || isCyberFly
            ? 24
            : 55)
    );
    shadowPlane.visible = aglFactor > 0.02 && !isCockpitView && !isCabinView;
    (shadowPlane.material as THREE.MeshBasicMaterial).opacity = aglFactor * 0.78;
    const gearY = isA380
      ? 5.15
      : isB787
      ? 4.25
      : isConcorde
      ? 4.03
      : isAtr72
      ? 2.26
      : isEs30
      ? 1.7
      : isCyberFly
      ? 1.45
      : isC172
      ? 1.35
      : isKingAir
      ? 1.78
      : isLearjet
      ? 1.72
      : isB737700
      ? 2.92
      : isB737Max8
      ? 3.02
      : 2.98;
    shadowPlane.position.y = -gearY - state.aglMeters + 0.03;
    const baseScale = isA380
      ? 2.15
      : isB787
      ? 1.65
      : isConcorde
      ? 1.42
      : isAtr72
      ? 0.78
      : isEs30
      ? 0.56
      : isC172
      ? 0.28
      : isKingAir
      ? 0.44
      : isLearjet
      ? 0.46
      : isB737700
      ? 0.94
      : 1.05;
    const shadowScale = baseScale * (1 + state.aglMeters * 0.012);
    shadowPlane.scale.set(shadowScale, shadowScale, 1);

    // 9. 3D Cockpit Animations & Live Displays
    if (isCockpitView) {
      yokes.forEach((col) => {
        col.rotation.x = state.elevatorDeflect * 0.22;
        const horn = col.children[1];
        if (horn) horn.rotation.z = -state.aileronDeflect * 0.65;
      });
      sidesticks.forEach((st) => {
        st.rotation.x = state.elevatorDeflect * 0.34;
        st.rotation.z = -state.aileronDeflect * 0.36;
      });

      const thrAngle = -0.32 - inputs.throttle * 0.88;
      throttlePivot2.rotation.x = thrAngle;
      throttlePivot4.rotation.x = thrAngle;

      flapLeverPivot.rotation.x = -0.25 + (state.flapsDeg / 40) * 0.75;
      spoilerLeverPivot.rotation.x = -0.25 + state.spoilersDeploy * 0.7;
      gearLeverPivot.rotation.x = inputs.gearDown ? 0.35 : -0.35;

      trimWheels.forEach((tw) => {
        tw.rotation.x += state.elevatorDeflect * dt * 2.4;
      });

      leftPedalGroups.forEach((lp) => {
        lp.position.z = -17.24 - state.rudderDeflect * 0.055;
        lp.rotation.x = -inputs.brakes * 0.28;
      });
      rightPedalGroups.forEach((rp) => {
        rp.position.z = -17.24 + state.rudderDeflect * 0.055;
        rp.rotation.x = -inputs.brakes * 0.28;
      });

      const hasCritical = warnings.some((w) => w.severity === 'critical') || state.stalling || state.overspeed;
      const hasCaution = warnings.some((w) => w.severity === 'caution');
      const flash = Math.floor(timeSec * 4) % 2 === 0;
      masterWarnMat.color.setHex(hasCritical && flash ? 0xef4444 : 0x3f1212);
      masterCautMat.color.setHex(hasCaution ? 0xf59e0b : 0x452c0c);
      gearLightMat.color.setHex(
        state.gearDeploy > 0.9 ? 0x22c55e : state.gearDeploy < 0.1 ? 0x1e293b : 0xef4444
      );
      parkBrakeMat.color.setHex(inputs.parkingBrake ? 0xef4444 : 0x334155);

      displayRedrawAccum += dt;
      if (displayRedrawAccum >= 0.065) {
        displayRedrawAccum = 0;
        drawCockpitMipDisplays(mipDisplays.ctx, state, inputs, currentAircraftId);
        mipDisplays.texture.needsUpdate = true;

        drawMcpFcuCanvas(mcpCanvas.ctx, state, autopilot, currentAircraftId);
        mcpCanvas.texture.needsUpdate = true;

        drawHudCombinerCanvas(hudCanvas.ctx, state, inputs);
        hudCanvas.texture.needsUpdate = true;

        drawEfbTabletCanvas(efbCanvas.ctx, state, currentAircraftId);
        efbCanvas.texture.needsUpdate = true;
      }
    }
  };

  const applyLivery = (livery: LiveryConfig) => {
    currentLivery = livery;
    rebuildTextures();
  };

  const applyCustomization = (custom: AircraftCustomization | null) => {
    activeCustomization = custom;
    if (custom?.cabinLighting) {
      cabinAssembly.setLightingMode(custom.cabinLighting);
    }
    rebuildTextures();
  };

  const loadCustomGlb = async (fileUrl: string) => {
    const loader = new GLTFLoader();
    const gltf = await loader.loadAsync(fileUrl);
    if (customGlbRoot) {
      exteriorGroup.remove(customGlbRoot);
    }
    const model = gltf.scene;
    const box = new THREE.Box3().setFromObject(model);
    const size = new THREE.Vector3();
    box.getSize(size);
    const maxDim = Math.max(size.x, size.y, size.z, 0.01);
    const glbCoreId = resolveCoreAircraftId(currentAircraftId);
    const scale =
      (glbCoreId === 'a380'
        ? 72.7
        : glbCoreId === 'b787_9'
        ? 62.8
        : glbCoreId === 'concorde'
        ? 61.66
        : 39.5) / maxDim;
    model.scale.setScalar(scale);
    const center = new THREE.Vector3();
    box.getCenter(center);
    model.position.sub(center.multiplyScalar(scale));
    model.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
      }
    });
    customGlbRoot = model;
    proceduralGroup.visible = false;
    exteriorGroup.add(model);
  };

  const restoreProceduralModel = () => {
    if (customGlbRoot) {
      exteriorGroup.remove(customGlbRoot);
      customGlbRoot = null;
    }
    proceduralGroup.visible = true;
  };

  const dispose = () => {
    if (activeUniqueRig) {
      activeUniqueRig.dispose();
      activeUniqueRig = null;
    }
    cabinAssembly.dispose();
    fuselageTex.dispose();
    tailTex.dispose();
    plumeTex.dispose();
    overheadTex.dispose();
    fmcTexL.dispose();
    fmcTexR.dispose();
    radioTex.dispose();
    mipDisplays.texture.dispose();
    mcpCanvas.texture.dispose();
    hudCanvas.texture.dispose();
    efbCanvas.texture.dispose();
    root.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        (obj as THREE.Mesh).geometry.dispose();
        const m = (obj as THREE.Mesh).material;
        if (Array.isArray(m)) m.forEach((mat) => mat.dispose());
        else m.dispose();
      }
    });
  };

  return {
    root,
    exteriorGroup,
    cockpitGroup,
    cabinGroup,
    get cabinSeats() {
      return cabinAssembly.seats;
    },
    getCabinLayoutMeta: () => cabinAssembly.getLayoutMeta(),
    update,
    setCabinLighting: cabinAssembly.setLightingMode,
    setCabinSeatbelt: cabinAssembly.setSeatbeltSign,
    applyLivery,
    applyCustomization,
    setAircraftVariant,
    loadCustomGlb,
    restoreProceduralModel,
    dispose,
  };
}
