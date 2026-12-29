import * as THREE from 'three';
import { AircraftId, CoreAircraftId } from '../types/flight';
import { resolveCoreAircraftId } from '../data/extraAircraft';

export type CabinLightingMode = 'sky' | 'warm' | 'night';

export interface CabinSeatAnchor {
  id: string; // e.g. '6A' or '12A'
  row: number;
  letter: string;
  side: -1 | 0 | 1; // -1 = port, 0 = center block, +1 = starboard
  isWindow: boolean;
  deck: 1 | 2; // 1 = Main Deck (all planes), 2 = Upper Deck (A380 only!)
  deckLabel: string;
  /** Native aircraft-local coordinates inside aircraft.root (no external scaling required) */
  x: number;
  y: number;
  z: number;
  /** Default look yaw in radians when seated */
  defaultYaw: number;
}

export interface CabinDeckSpec {
  deck: 1 | 2;
  label: string;
  floorY: number;
  eyeY: number;
  zMin: number;
  zMax: number;
  aislesX: number[]; // one aisle for narrowbody/regional, two aisles for A380 widebody!
  aisleHalfW: number;
  entryX: number;
  entryZ: number;
  /** Optional staircase trigger Z bands where walking smoothly transitions decks */
  stairsTriggerZ?: Array<{ zMin: number; zMax: number; xMin: number; xMax: number }>;
}

export interface CabinLayoutMeta {
  aircraftId: AircraftId;
  title: string;
  subtitle: string;
  seatConfigLabel: string;
  hasTwoFloors: boolean;
  decks: CabinDeckSpec[];
  seats: CabinSeatAnchor[];
}

export interface AircraftCabinAssembly {
  group: THREE.Group;
  /** Active aircraft's seats (dynamically updated on setAircraftVariant) */
  seats: CabinSeatAnchor[];
  getLayoutMeta: (aircraftId?: AircraftId) => CabinLayoutMeta;
  setAircraftVariant: (aircraftId: AircraftId) => void;
  setLightingMode: (mode: CabinLightingMode) => void;
  setSeatbeltSign: (on: boolean) => void;
  updateFlightTelemetry: (iasKt: number, mach: number, altFt: number) => void;
  dispose: () => void;
}

// ============================================================================
// PROCEDURAL CABIN TEXTURES (ZERO EXTERNAL ASSETS / ZERO 404s)
// ============================================================================

function createCarpetTexture(
  baseHex: string,
  stripeHex: string,
  accentHex: string,
  repeatY = 14
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 512);

  for (let y = 0; y < 512; y += 8) {
    ctx.fillStyle = y % 16 === 0 ? stripeHex : 'rgba(0,0,0,0.16)';
    ctx.fillRect(0, y, 256, 4);
  }
  ctx.fillStyle = accentHex;
  ctx.fillRect(14, 0, 6, 512);
  ctx.fillRect(236, 0, 6, 512);

  for (let i = 0; i < 1600; i++) {
    const px = (i * 73) % 256;
    const py = (i * 197) % 512;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.045)' : 'rgba(0,0,0,0.16)';
    ctx.fillRect(px, py, 2, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, repeatY);
  tex.anisotropy = 8;
  return tex;
}

function createFabricTexture(baseHex: string, stitchHex: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);

  for (let y = 0; y < 256; y += 4) {
    for (let x = 0; x < 256; x += 4) {
      const checker = ((x >> 2) + (y >> 2)) % 2 === 0;
      ctx.fillStyle = checker ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.09)';
      ctx.fillRect(x, y, 4, 4);
    }
  }
  ctx.strokeStyle = stitchHex;
  ctx.lineWidth = 2;
  ctx.strokeRect(18, 12, 220, 232);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  return tex;
}

function createWoodGrainTexture(baseHex: string, grainHex: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = grainHex;
  for (let i = 0; i < 42; i++) {
    ctx.lineWidth = 1 + (i % 3);
    ctx.beginPath();
    const y0 = (i / 42) * 256;
    ctx.moveTo(0, y0);
    ctx.bezierCurveTo(85, y0 + Math.sin(i) * 8, 170, y0 - Math.cos(i) * 8, 256, y0 + 2);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  return tex;
}

function createIfeScreenTexture(accentHex: string, label: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 144;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#071121';
  ctx.fillRect(0, 0, 256, 144);
  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 3;
  ctx.strokeRect(6, 6, 244, 132);

  // Stylized moving map arc
  ctx.strokeStyle = 'rgba(56,189,248,0.22)';
  ctx.lineWidth = 1.5;
  for (let y = 32; y < 120; y += 22) {
    ctx.beginPath();
    ctx.moveTo(16, y);
    ctx.lineTo(240, y);
    ctx.stroke();
  }
  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(28, 108);
  ctx.quadraticCurveTo(128, 34, 226, 84);
  ctx.stroke();

  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 16px sans-serif';
  ctx.fillText(label, 18, 28);
  ctx.fillStyle = accentHex;
  ctx.font = 'bold 12px monospace';
  ctx.fillText('IN-FLIGHT MAP · LIVE', 18, 126);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createPlacardTexture(
  bg: string,
  fg: string,
  line1: string,
  line2?: string
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 96;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 256, 96);
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, 248, 88);

  ctx.fillStyle = fg;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (line2) {
    ctx.font = 'bold 26px sans-serif';
    ctx.fillText(line1, 128, 34);
    ctx.font = '600 17px sans-serif';
    ctx.fillText(line2, 128, 66);
  } else {
    ctx.font = 'bold 34px sans-serif';
    ctx.fillText(line1, 128, 50);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// ============================================================================
// SCULPTED WINDOW CUTOUT & PASSENGER HELPERS
// ============================================================================

function createWindowWallBayGeometry(
  bayLength: number,
  bayHeight: number,
  rx: number,
  ry: number,
  cy = 0.04
): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  const hw = bayLength * 0.5;
  const hh = bayHeight * 0.5;
  shape.moveTo(-hw, -hh);
  shape.lineTo(hw, -hh);
  shape.lineTo(hw, hh);
  shape.lineTo(-hw, hh);
  shape.closePath();

  const hole = new THREE.Path();
  const segs = 22;
  for (let i = 0; i <= segs; i++) {
    const a = (i / segs) * Math.PI * 2;
    const cosA = Math.cos(a);
    const sinA = Math.sin(a);
    const sx = Math.sign(cosA) * Math.pow(Math.abs(cosA), 0.78) * rx;
    const sy = Math.sign(sinA) * Math.pow(Math.abs(sinA), 0.78) * ry + cy;
    if (i === 0) hole.moveTo(sx, sy);
    else hole.lineTo(sx, sy);
  }
  shape.holes.push(hole);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.085,
    bevelEnabled: true,
    bevelThickness: 0.015,
    bevelSize: 0.012,
    bevelSegments: 2,
  });
  geo.center();
  return geo;
}

function createWindowBezelGeometry(rx: number, ry: number): THREE.ExtrudeGeometry {
  const outer = new THREE.Shape();
  const inner = new THREE.Path();
  const segs = 22;
  for (let i = 0; i <= segs; i++) {
    const a = (i / segs) * Math.PI * 2;
    const cosA = Math.cos(a);
    const sinA = Math.sin(a);
    const ox = Math.sign(cosA) * Math.pow(Math.abs(cosA), 0.78) * (rx + 0.028);
    const oy = Math.sign(sinA) * Math.pow(Math.abs(sinA), 0.78) * (ry + 0.03);
    const ix = Math.sign(cosA) * Math.pow(Math.abs(cosA), 0.78) * (rx - 0.004);
    const iy = Math.sign(sinA) * Math.pow(Math.abs(sinA), 0.78) * (ry - 0.004);
    if (i === 0) {
      outer.moveTo(ox, oy);
      inner.moveTo(ix, iy);
    } else {
      outer.lineTo(ox, oy);
      inner.lineTo(ix, iy);
    }
  }
  outer.holes.push(inner);
  const geo = new THREE.ExtrudeGeometry(outer, {
    depth: 0.05,
    bevelEnabled: true,
    bevelThickness: 0.01,
    bevelSize: 0.008,
    bevelSegments: 2,
  });
  geo.center();
  return geo;
}

function buildSeatedCabinPassenger(
  shirtColor: number,
  hairColor: number,
  skinColor: number,
  scale = 1.0
): THREE.Group {
  const p = new THREE.Group();
  const skinMat = new THREE.MeshStandardMaterial({ color: skinColor, roughness: 0.65 });
  const hairMat = new THREE.MeshStandardMaterial({ color: hairColor, roughness: 0.8 });
  const shirtMat = new THREE.MeshStandardMaterial({ color: shirtColor, roughness: 0.82 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85 });

  const pelvis = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.13, 0.26), pantsMat);
  pelvis.position.set(0, 0.42, 0.02);
  p.add(pelvis);

  for (const s of [-1, 1]) {
    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.062, 0.24, 5, 8), pantsMat);
    thigh.rotation.x = Math.PI / 2;
    thigh.position.set(s * 0.09, 0.43, -0.17);
    p.add(thigh);

    const shin = new THREE.Mesh(new THREE.CapsuleGeometry(0.052, 0.28, 5, 8), pantsMat);
    shin.position.set(s * 0.09, 0.22, -0.3);
    p.add(shin);
  }

  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.135, 0.32, 6, 10), shirtMat);
  torso.scale.set(1.15, 1, 0.72);
  torso.position.set(0, 0.73, 0.07);
  torso.rotation.x = 0.12;
  p.add(torso);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.102, 12, 10), skinMat);
  head.position.set(0, 1.03, 0.1);
  p.add(head);

  const hair = new THREE.Mesh(
    new THREE.SphereGeometry(0.108, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.58),
    hairMat
  );
  hair.position.set(0, 1.045, 0.11);
  p.add(hair);

  p.scale.setScalar(scale);
  return p;
}

interface SeatStyleMats {
  fabric: THREE.Material;
  bolster: THREE.Material;
  headrest: THREE.Material;
  shell: THREE.Material;
  trim: THREE.Material;
  metal: THREE.Material;
  ife?: THREE.Material;
  accentPiping?: THREE.Material;
}

interface SeatDimConfig {
  width: number;
  backH: number;
  seatY: number;
  isLuxurySuite?: boolean;
}

function createPassengerSeatMesh(
  mats: SeatStyleMats,
  dims: SeatDimConfig,
  suiteWallMat?: THREE.Material
): THREE.Group {
  const g = new THREE.Group();
  const w = dims.width;

  // Cushion & side bolsters
  const cushion = new THREE.Mesh(new THREE.BoxGeometry(w, 0.1, 0.44), mats.fabric);
  cushion.position.set(0, dims.seatY, -0.02);
  g.add(cushion);

  for (const bs of [-1, 1]) {
    const bol = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.12, 0.44), mats.bolster);
    bol.position.set(bs * (w * 0.45), dims.seatY + 0.02, -0.02);
    g.add(bol);
  }

  // Reclined seatback
  const backGroup = new THREE.Group();
  backGroup.position.set(0, dims.seatY + 0.02, 0.18);
  backGroup.rotation.x = dims.isLuxurySuite ? 0.18 : 0.14;

  const backCore = new THREE.Mesh(new THREE.BoxGeometry(w, dims.backH, 0.085), mats.fabric);
  backCore.position.set(0, dims.backH * 0.5, 0);
  backGroup.add(backCore);

  for (const bs of [-1, 1]) {
    const sideBol = new THREE.Mesh(new THREE.BoxGeometry(0.048, dims.backH * 0.92, 0.1), mats.bolster);
    sideBol.position.set(bs * (w * 0.46), dims.backH * 0.5, -0.01);
    backGroup.add(sideBol);
  }

  // Winged headrest / antimacassar
  const headrest = new THREE.Mesh(new THREE.BoxGeometry(w * 0.74, 0.2, 0.095), mats.headrest);
  headrest.position.set(0, dims.backH - 0.1, -0.012);
  backGroup.add(headrest);

  // Seatback shell & tray
  const shell = new THREE.Mesh(new THREE.BoxGeometry(w - 0.01, dims.backH * 0.94, 0.024), mats.shell);
  shell.position.set(0, dims.backH * 0.5, 0.046);
  backGroup.add(shell);

  const tray = new THREE.Mesh(new THREE.BoxGeometry(w * 0.82, 0.23, 0.018), mats.shell);
  tray.position.set(0, dims.backH * 0.34, 0.064);
  backGroup.add(tray);

  if (mats.ife) {
    const ifeBezel = new THREE.Mesh(new THREE.BoxGeometry(w * 0.72, 0.19, 0.016), mats.trim);
    ifeBezel.position.set(0, dims.backH * 0.72, 0.062);
    backGroup.add(ifeBezel);

    const ifeScreen = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.66, 0.16), mats.ife);
    ifeScreen.position.set(0, dims.backH * 0.72, 0.072);
    backGroup.add(ifeScreen);
  }

  g.add(backGroup);

  // Armrests
  for (const as of [-1, 1]) {
    const arm = new THREE.Mesh(
      new THREE.BoxGeometry(dims.isLuxurySuite ? 0.08 : 0.042, 0.055, 0.38),
      mats.trim
    );
    arm.position.set(as * (w * 0.5 + 0.02), dims.seatY + 0.2, 0.02);
    g.add(arm);
  }

  // Buckle detail
  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.015, 0.048), mats.metal);
  buckle.position.set(0, dims.seatY + 0.056, 0.02);
  g.add(buckle);

  // Luxury A380 Upper Deck Business/First Suite privacy pod shell & side wood console!
  if (dims.isLuxurySuite && suiteWallMat) {
    const podBack = new THREE.Mesh(new THREE.BoxGeometry(w + 0.22, 1.18, 0.07), suiteWallMat);
    podBack.position.set(0, 0.59, 0.34);
    g.add(podBack);

    const sideConsole = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.62, 0.92), suiteWallMat);
    sideConsole.position.set(w * 0.5 + 0.15, 0.31, -0.05);
    g.add(sideConsole);

    const trimLip = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.025, 0.92), mats.metal);
    trimLip.position.set(w * 0.5 + 0.15, 0.63, -0.05);
    g.add(trimLip);

    // Personal Ottoman footrest in front
    const ottoman = new THREE.Mesh(new THREE.BoxGeometry(w * 0.78, 0.32, 0.34), mats.bolster);
    ottoman.position.set(0, 0.16, -0.82);
    g.add(ottoman);
  }

  return g;
}

// ============================================================================
// MAIN MULTI-AIRCRAFT CABIN BUILDER (6 DISTINCT BESPOKE INTERIORS + 2-FLOOR A380!)
// ============================================================================

interface BuiltCabinVariant {
  group: THREE.Group;
  meta: CabinLayoutMeta;
  setLighting: (mode: CabinLightingMode) => void;
  setSeatbelt: (on: boolean) => void;
}

export function createRealAircraftCabin(): AircraftCabinAssembly {
  const rootGroup = new THREE.Group();
  rootGroup.name = 'RealAircraftCabinsRoot';

  const texturesToDispose: THREE.Texture[] = [];
  const trackTex = <T extends THREE.Texture>(t: T): T => {
    texturesToDispose.push(t);
    return t;
  };

  // Shared signage & crystal-clear exterior window glass
  const exitSignTex = trackTex(createPlacardTexture('#059669', '#ffffff', 'EXIT'));
  const lavSignTex = trackTex(createPlacardTexture('#0f172a', '#38bdf8', 'LAVATORY', 'VACANT'));
  const cockpitDoorSignTex = trackTex(createPlacardTexture('#1e293b', '#f8fafc', 'FLIGHT DECK', 'CREW ONLY'));
  const seatbeltOnTex = trackTex(createPlacardTexture('#090d16', '#f59e0b', 'FASTEN SEATBELT'));
  const seatbeltOffTex = trackTex(createPlacardTexture('#090d16', '#334155', 'FASTEN SEATBELT'));
  const upperDeckSignTex = trackTex(createPlacardTexture('#1c1917', '#fbbf24', 'UPPER DECK ↑', 'FIRST & BUSINESS'));
  const mainDeckSignTex = trackTex(createPlacardTexture('#0f172a', '#38bdf8', 'MAIN DECK ↓', 'ECONOMY & EXITS'));
  const skyBarSignTex = trackTex(createPlacardTexture('#1c1917', '#fcd34d', 'A380 SKY BAR', 'UPPER DECK LOUNGE'));
  const airspaceSignTex = trackTex(createPlacardTexture('#0b132b', '#22d3ee', 'AIRSPACE', 'A320 CABIN'));
  const electricSignTex = trackTex(createPlacardTexture('#064e3b', '#6ee7b7', 'HEART ES-30', '100% ELECTRIC'));
  const atrSignTex = trackTex(createPlacardTexture('#134e4a', '#f8fafc', 'ATR 72-600', 'REGIONAL CABIN'));

  const windowGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0xdbeafe,
    roughness: 0.06,
    metalness: 0.08,
    transparent: true,
    opacity: 0.13,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const sharedSeatbeltMat = new THREE.MeshBasicMaterial({ map: seatbeltOnTex });
  const sharedExitMat = new THREE.MeshBasicMaterial({ map: exitSignTex });
  const sharedLavMat = new THREE.MeshBasicMaterial({ map: lavSignTex });
  const sharedCockpitDoorMat = new THREE.MeshBasicMaterial({ map: cockpitDoorSignTex });

  // Live Concorde Machmeter board (redrawn on flight telemetry updates)
  const machCanvas = document.createElement('canvas');
  machCanvas.width = 512;
  machCanvas.height = 128;
  const machCtx = machCanvas.getContext('2d')!;
  const machTex = trackTex(new THREE.CanvasTexture(machCanvas));
  machTex.colorSpace = THREE.SRGBColorSpace;
  let lastMachRedrawKey = '';
  const drawMachBoard = (iasKt: number, mach: number, altFt: number) => {
    const k = `${Math.round(iasKt)}|${mach.toFixed(2)}|${Math.round(altFt / 100)}`;
    if (k === lastMachRedrawKey) return;
    lastMachRedrawKey = k;
    machCtx.fillStyle = '#05080f';
    machCtx.fillRect(0, 0, 512, 128);
    machCtx.strokeStyle = '#dc2626';
    machCtx.lineWidth = 4;
    machCtx.strokeRect(3, 3, 506, 122);
    machCtx.fillStyle = '#cbd5e1';
    machCtx.font = 'bold 16px monospace';
    machCtx.fillText('CONCORDE · MACH', 22, 30);
    machCtx.fillText('SPEED (KT)', 205, 30);
    machCtx.fillText('ALT (FT)', 380, 30);
    machCtx.fillStyle = '#ef4444';
    machCtx.font = 'bold 44px monospace';
    machCtx.fillText(mach >= 10 ? mach.toFixed(1) : mach.toFixed(2), 22, 92);
    machCtx.fillStyle = '#f59e0b';
    machCtx.fillText(Math.round(iasKt).toLocaleString(), 196, 92);
    machCtx.fillStyle = '#38bdf8';
    machCtx.font = 'bold 34px monospace';
    machCtx.fillText(Math.max(0, Math.round(altFt)).toLocaleString(), 374, 90);
    machTex.needsUpdate = true;
  };
  drawMachBoard(0, 0, 0);

  // ============================================================================
  // 1. BOEING B738 ER — CLASSIC BOEING SKY INTERIOR (3-3 SINGLE AISLE)
  // ============================================================================
  const buildB738Cabin = (): BuiltCabinVariant => {
    const g = new THREE.Group();
    g.name = 'Cabin_B738';
    const FLOOR_Y = -0.62;
    const HALF_W = 1.78;
    const Z_FRONT = -12.8;
    const Z_BACK = 8.6;
    const LEN = Z_BACK - Z_FRONT;
    const ZC = (Z_FRONT + Z_BACK) * 0.5;

    const carpetTex = trackTex(createCarpetTexture('#1b2434', 'rgba(255,255,255,0.045)', 'rgba(56,189,248,0.18)', 14));
    const seatTex = trackTex(createFabricTexture('#3b6598', 'rgba(226,232,240,0.22)'));

    const creamMat = new THREE.MeshStandardMaterial({ color: 0xe6edf5, roughness: 0.44, metalness: 0.06 });
    const binMat = new THREE.MeshStandardMaterial({ color: 0xdce6f2, roughness: 0.36, metalness: 0.08 });
    const coveMat = new THREE.MeshStandardMaterial({
      color: 0xcbe3ff,
      roughness: 0.34,
      metalness: 0.05,
      emissive: new THREE.Color(0x38bdf8),
      emissiveIntensity: 0.58,
    });
    const ledStripMat = new THREE.MeshBasicMaterial({ color: 0x7dd3fc });
    const downlightMat = new THREE.MeshBasicMaterial({ color: 0xffdf9e });
    const trackLedMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24 });
    const darkTrim = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5, metalness: 0.32 });
    const metalMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.24, metalness: 0.85 });
    const bulkheadMat = new THREE.MeshStandardMaterial({ color: 0xc8d4e3, roughness: 0.5, metalness: 0.1 });

    const seatMats: SeatStyleMats = {
      fabric: new THREE.MeshStandardMaterial({ map: seatTex, color: 0x6ea0d4, roughness: 0.82, metalness: 0.02 }),
      bolster: new THREE.MeshStandardMaterial({ color: 0x26466d, roughness: 0.68, metalness: 0.05 }),
      headrest: new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.86, metalness: 0.01 }),
      shell: new THREE.MeshStandardMaterial({ color: 0xd1dbe8, roughness: 0.44, metalness: 0.08 }),
      trim: darkTrim,
      metal: metalMat,
    };

    // Floor & carpet
    const subFloor = new THREE.Mesh(
      new THREE.BoxGeometry(HALF_W * 2, 0.08, LEN),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.88 })
    );
    subFloor.position.set(0, FLOOR_Y - 0.04, ZC);
    g.add(subFloor);

    const carpet = new THREE.Mesh(
      new THREE.PlaneGeometry(0.64, LEN - 0.5),
      new THREE.MeshStandardMaterial({ map: carpetTex, roughness: 0.92 })
    );
    carpet.rotation.x = -Math.PI / 2;
    carpet.position.set(0, FLOOR_Y + 0.008, ZC);
    g.add(carpet);

    for (const s of [-1, 1]) {
      const glow = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.012, LEN - 1.2), trackLedMat);
      glow.position.set(s * 0.32, FLOOR_Y + 0.01, ZC);
      g.add(glow);
    }

    // Boeing Sky Interior sculpted arch ceiling & halogen 4-spot pods
    const spine = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.08, LEN), creamMat);
    spine.position.set(0, 1.72, ZC);
    g.add(spine);

    for (let z = Z_FRONT + 1.2; z <= Z_BACK - 1.2; z += 2.2) {
      const pod = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.04, 0.34), darkTrim);
      pod.position.set(0, 1.67, z);
      g.add(pod);
      for (let i = 0; i < 4; i++) {
        const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.044, 0.02, 10), downlightMat);
        lamp.position.set(-0.15 + i * 0.1, 1.648, z);
        g.add(lamp);
      }
    }

    for (const s of [-1, 1]) {
      const cove = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.06, LEN), coveMat);
      cove.position.set(s * 0.6, 1.62, ZC);
      cove.rotation.z = -s * 0.34;
      g.add(cove);

      const led = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.032, LEN - 0.6), ledStripMat);
      led.position.set(s * 0.88, 1.49, ZC);
      g.add(led);

      // Curved Boeing Sky Bins
      for (let b = 0; b < 10; b++) {
        const bz = -10.2 + b * 1.68;
        const bin = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.44, 1.64), binMat);
        bin.position.set(s * 1.24, 1.18, bz);
        bin.rotation.z = -s * 0.24;
        g.add(bin);
        const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.62, 8), metalMat);
        rail.rotation.x = Math.PI / 2;
        rail.position.set(s * 0.9, 0.96, bz);
        g.add(rail);
      }

      const lowerW = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.82, LEN), creamMat);
      lowerW.position.set(s * 1.77, FLOOR_Y + 0.38, ZC);
      lowerW.rotation.z = -s * 0.16;
      g.add(lowerW);

      const upperW = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.65, LEN), creamMat);
      upperW.position.set(s * 1.66, 1.38, ZC);
      upperW.rotation.z = s * 0.28;
      g.add(upperW);

      const roofCap = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.08, LEN), creamMat);
      roofCap.position.set(s * 0.85, 1.79, ZC);
      roofCap.rotation.z = -s * 0.14;
      g.add(roofCap);
    }

    // Windows (12 oval bays)
    const BAY_LEN = 1.48;
    const BAY_H = 0.84;
    const wallGeo = createWindowWallBayGeometry(BAY_LEN, BAY_H, 0.165, 0.22);
    const bezelGeo = createWindowBezelGeometry(0.165, 0.22);
    const glassGeo = new THREE.PlaneGeometry(0.35, 0.46);
    const FIRST_Z = -9.6;

    for (const s of [-1, 1]) {
      const fwdLen = Math.max(0.5, FIRST_Z - BAY_LEN * 0.5 - Z_FRONT);
      const fwdW = new THREE.Mesh(new THREE.BoxGeometry(0.11, BAY_H, fwdLen), creamMat);
      fwdW.position.set(s * 1.81, 0.38, Z_FRONT + fwdLen * 0.5);
      g.add(fwdW);

      for (let r = 0; r < 12; r++) {
        const wz = FIRST_Z + r * BAY_LEN;
        const bay = new THREE.Group();
        bay.position.set(s * 1.81, 0.38, wz);
        bay.rotation.y = s === 1 ? -Math.PI / 2 : Math.PI / 2;
        bay.add(new THREE.Mesh(wallGeo, creamMat));
        const bz = new THREE.Mesh(bezelGeo, binMat);
        bz.position.set(0, 0.04, 0.032);
        bay.add(bz);
        const gl = new THREE.Mesh(glassGeo, windowGlassMat);
        gl.position.set(0, 0.04, -0.02);
        gl.renderOrder = 12;
        bay.add(gl);
        g.add(bay);

        if (r % 4 === 1) {
          const sb = new THREE.Mesh(new THREE.PlaneGeometry(0.28, 0.09), sharedSeatbeltMat);
          sb.position.set(s * 1.15, 0.87, wz - 0.45);
          sb.rotation.x = 0.28;
          g.add(sb);
        }
      }

      const lastBack = FIRST_Z + 11 * BAY_LEN + BAY_LEN * 0.5;
      const aftLen = Math.max(0.5, Z_BACK - lastBack);
      const aftW = new THREE.Mesh(new THREE.BoxGeometry(0.11, BAY_H, aftLen), creamMat);
      aftW.position.set(s * 1.81, 0.38, lastBack + aftLen * 0.5);
      g.add(aftW);
    }

    // 12 rows of 3-3 seats (72 seats)
    const seats: CabinSeatAnchor[] = [];
    const npcRows: Record<string, [number, number, number]> = {
      '2A': [0x334155, 0x1e1b18, 0xe8be9e],
      '3C': [0x4c1d95, 0x111827, 0x8d5524],
      '4F': [0x9f1239, 0x1f2937, 0xe0ac69],
      '8A': [0x1d4ed8, 0x292524, 0xf5cba7],
      '10C': [0x065f46, 0x18181b, 0xebb894],
    };

    for (let r = 0; r < 12; r++) {
      const rowNum = r + 1;
      const rz = FIRST_Z + r * BAY_LEN + 0.18;
      for (const side of [-1, 1] as const) {
        const letters = side === -1 ? ['A', 'B', 'C'] : ['D', 'E', 'F'];
        const xs = side === -1 ? [-1.42, -0.96, -0.5] : [0.5, 0.96, 1.42];
        letters.forEach((letter, idx) => {
          const sx = xs[idx];
          const id = `${rowNum}${letter}`;
          const seat = createPassengerSeatMesh(seatMats, { width: 0.42, backH: 0.66, seatY: 0.42 });
          seat.position.set(sx, FLOOR_Y, rz);
          if (npcRows[id]) {
            seat.add(buildSeatedCabinPassenger(npcRows[id][0], npcRows[id][1], npcRows[id][2]));
          }
          g.add(seat);
          const isWindow = letter === 'A' || letter === 'F';
          seats.push({
            id,
            row: rowNum,
            letter,
            side,
            isWindow,
            deck: 1,
            deckLabel: 'Main Cabin',
            x: sx,
            y: FLOOR_Y + 1.12,
            z: rz + 0.02,
            defaultYaw: isWindow ? (side === -1 ? 1.05 : -1.05) : 0,
          });
        });
      }
    }

    // Forward & Aft Bulkheads + Flight Deck Door
    const fwdWall = new THREE.Mesh(new THREE.BoxGeometry(HALF_W * 2, 2.45, 0.14), bulkheadMat);
    fwdWall.position.set(0, FLOOR_Y + 1.22, Z_FRONT);
    g.add(fwdWall);
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.68, 1.84, 0.18), darkTrim);
    door.position.set(0, FLOOR_Y + 0.94, Z_FRONT + 0.04);
    g.add(door);
    const doorSign = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.14), sharedCockpitDoorMat);
    doorSign.position.set(0, FLOOR_Y + 1.56, Z_FRONT + 0.15);
    g.add(doorSign);

    const aftWall = new THREE.Mesh(new THREE.BoxGeometry(HALF_W * 2, 2.45, 0.16), bulkheadMat);
    aftWall.position.set(0, FLOOR_Y + 1.22, Z_BACK);
    g.add(aftWall);

    for (const s of [-1, 1]) {
      const part = new THREE.Mesh(new THREE.BoxGeometry(1.16, 2.38, 0.12), bulkheadMat);
      part.position.set(s * 1.12, FLOOR_Y + 1.19, -10.85);
      g.add(part);
      const exitP = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.12), sharedExitMat);
      exitP.position.set(s * 1.56, FLOOR_Y + 1.98, -11.35);
      exitP.rotation.y = s === 1 ? -Math.PI / 2 : Math.PI / 2;
      g.add(exitP);
      const lavP = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.12), sharedLavMat);
      lavP.position.set(s * 0.92, FLOOR_Y + 1.62, Z_BACK - 0.12);
      lavP.rotation.y = Math.PI;
      g.add(lavP);
    }

    const lights = [
      new THREE.PointLight(0xdbeafe, 2.5, 14, 1.5),
      new THREE.PointLight(0xdbeafe, 2.7, 15, 1.5),
      new THREE.PointLight(0xdbeafe, 2.5, 14, 1.5),
    ];
    lights[0].position.set(0, 1.38, -7.2);
    lights[1].position.set(0, 1.38, -1.2);
    lights[2].position.set(0, 1.38, 4.8);
    lights.forEach((l) => g.add(l));

    const setLighting = (mode: CabinLightingMode) => {
      const hex = mode === 'sky' ? 0x38bdf8 : mode === 'warm' ? 0xf59e0b : 0x1e3a8a;
      const lightHex = mode === 'sky' ? 0xcfe8ff : mode === 'warm' ? 0xffedd5 : 0x60a5fa;
      const inten = mode === 'night' ? 1.15 : mode === 'warm' ? 3.0 : 2.6;
      coveMat.emissive.setHex(hex);
      ledStripMat.color.setHex(mode === 'sky' ? 0x7dd3fc : mode === 'warm' ? 0xfde68a : 0x3b82f6);
      lights.forEach((l) => {
        l.color.setHex(lightHex);
        l.intensity = inten;
      });
    };

    return {
      group: g,
      meta: {
        aircraftId: 'b738',
        title: 'Boeing B738 ER · Sky Interior',
        subtitle: 'Sculpted Blue Cove Ceiling · 3-3 Narrowbody',
        seatConfigLabel: '3-3 Single Aisle · 72 Seats',
        hasTwoFloors: false,
        decks: [
          {
            deck: 1,
            label: 'Main Cabin',
            floorY: FLOOR_Y,
            eyeY: FLOOR_Y + 1.58,
            zMin: -11.6,
            zMax: 7.5,
            aislesX: [0],
            aisleHalfW: 0.24,
            entryX: 0,
            entryZ: -10.5,
          },
        ],
        seats,
      },
      setLighting,
      setSeatbelt: () => {},
    };
  };

  // ============================================================================
  // 2. AIRBUS A320 — MODERN AIRBUS AIRSPACE NEO CABIN (WIDER 3-3 + CYAN/VIOLET BLADES + IFE!)
  // ============================================================================
  const buildA320Cabin = (): BuiltCabinVariant => {
    const g = new THREE.Group();
    g.name = 'Cabin_A320';
    const FLOOR_Y = -0.6;
    const HALF_W = 1.84;
    const Z_FRONT = -12.4;
    const Z_BACK = 8.4;
    const LEN = Z_BACK - Z_FRONT;
    const ZC = (Z_FRONT + Z_BACK) * 0.5;

    const carpetTex = trackTex(createCarpetTexture('#131722', 'rgba(148,163,184,0.06)', 'rgba(34,211,238,0.28)', 14));
    const seatTex = trackTex(createFabricTexture('#27303f', 'rgba(45,212,191,0.32)'));
    const ifeTex = trackTex(createIfeScreenTexture('#22d3ee', 'A320 AIRSPACE'));

    const wallMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.34, metalness: 0.08 });
    const binMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.3, metalness: 0.1 });
    const bladeMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.3,
      metalness: 0.2,
      emissive: new THREE.Color(0x06b6d4),
      emissiveIntensity: 0.85,
    });
    const accentGlowMat = new THREE.MeshBasicMaterial({ color: 0x22d3ee });
    const floorWhiteLed = new THREE.MeshBasicMaterial({ color: 0xe0f2fe });
    const darkTrim = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.42, metalness: 0.38 });
    const metalMat = new THREE.MeshStandardMaterial({ color: 0xdbeafe, roughness: 0.22, metalness: 0.88 });
    const bulkheadMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.42, metalness: 0.22 });

    const seatMats: SeatStyleMats = {
      fabric: new THREE.MeshStandardMaterial({ map: seatTex, color: 0x334155, roughness: 0.62, metalness: 0.08 }),
      bolster: new THREE.MeshStandardMaterial({ color: 0x0f766e, roughness: 0.58, metalness: 0.08 }),
      headrest: new THREE.MeshStandardMaterial({ color: 0x14b8a6, roughness: 0.65, metalness: 0.05 }),
      shell: new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.38, metalness: 0.25 }),
      trim: darkTrim,
      metal: metalMat,
      ife: new THREE.MeshBasicMaterial({ map: ifeTex }),
    };

    const subFloor = new THREE.Mesh(
      new THREE.BoxGeometry(HALF_W * 2, 0.08, LEN),
      new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.85 })
    );
    subFloor.position.set(0, FLOOR_Y - 0.04, ZC);
    g.add(subFloor);

    const carpet = new THREE.Mesh(
      new THREE.PlaneGeometry(0.7, LEN - 0.5),
      new THREE.MeshStandardMaterial({ map: carpetTex, roughness: 0.9 })
    );
    carpet.rotation.x = -Math.PI / 2;
    carpet.position.set(0, FLOOR_Y + 0.008, ZC);
    g.add(carpet);

    for (const s of [-1, 1]) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.012, LEN - 1.2), floorWhiteLed);
      strip.position.set(s * 0.35, FLOOR_Y + 0.01, ZC);
      g.add(strip);
    }

    // Flat geometric Airbus Airspace ceiling with glowing transverse light blades
    const flatCeil = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.07, LEN), wallMat);
    flatCeil.position.set(0, 1.76, ZC);
    g.add(flatCeil);

    for (let z = Z_FRONT + 1.0; z <= Z_BACK - 1.0; z += 1.65) {
      const blade = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.035, 0.08), bladeMat);
      blade.position.set(0, 1.71, z);
      g.add(blade);
    }

    for (const s of [-1, 1]) {
      // Squared-off Airbus Airspace XL overhead bins + illuminated cyan lip strip
      for (let b = 0; b < 10; b++) {
        const bz = -9.9 + b * 1.68;
        const bin = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.46, 1.64), binMat);
        bin.position.set(s * 1.28, 1.24, bz);
        bin.rotation.z = -s * 0.14;
        g.add(bin);
        const strip = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.024, 1.56), accentGlowMat);
        strip.position.set(s * 0.89, 1.02, bz);
        g.add(strip);
      }

      const lowerW = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.84, LEN), wallMat);
      lowerW.position.set(s * 1.83, FLOOR_Y + 0.4, ZC);
      lowerW.rotation.z = -s * 0.12;
      g.add(lowerW);

      const upperW = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.62, LEN), wallMat);
      upperW.position.set(s * 1.72, 1.42, ZC);
      upperW.rotation.z = s * 0.22;
      g.add(upperW);

      const roofCap = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.08, LEN), wallMat);
      roofCap.position.set(s * 0.88, 1.82, ZC);
      roofCap.rotation.z = -s * 0.12;
      g.add(roofCap);
    }

    // 11 spacious windows
    const BAY_LEN = 1.54;
    const BAY_H = 0.86;
    const wallGeo = createWindowWallBayGeometry(BAY_LEN, BAY_H, 0.175, 0.235);
    const bezelGeo = createWindowBezelGeometry(0.175, 0.235);
    const glassGeo = new THREE.PlaneGeometry(0.37, 0.48);
    const FIRST_Z = -9.2;

    for (const s of [-1, 1]) {
      const fwdLen = Math.max(0.5, FIRST_Z - BAY_LEN * 0.5 - Z_FRONT);
      const fwdW = new THREE.Mesh(new THREE.BoxGeometry(0.11, BAY_H, fwdLen), wallMat);
      fwdW.position.set(s * 1.86, 0.42, Z_FRONT + fwdLen * 0.5);
      g.add(fwdW);

      for (let r = 0; r < 11; r++) {
        const wz = FIRST_Z + r * BAY_LEN;
        const bay = new THREE.Group();
        bay.position.set(s * 1.86, 0.42, wz);
        bay.rotation.y = s === 1 ? -Math.PI / 2 : Math.PI / 2;
        bay.add(new THREE.Mesh(wallGeo, wallMat));
        const bz = new THREE.Mesh(bezelGeo, darkTrim);
        bz.position.set(0, 0.04, 0.032);
        bay.add(bz);
        const gl = new THREE.Mesh(glassGeo, windowGlassMat);
        gl.position.set(0, 0.04, -0.02);
        gl.renderOrder = 12;
        bay.add(gl);
        g.add(bay);
      }

      const lastBack = FIRST_Z + 10 * BAY_LEN + BAY_LEN * 0.5;
      const aftLen = Math.max(0.5, Z_BACK - lastBack);
      const aftW = new THREE.Mesh(new THREE.BoxGeometry(0.11, BAY_H, aftLen), wallMat);
      aftW.position.set(s * 1.86, 0.42, lastBack + aftLen * 0.5);
      g.add(aftW);
    }

    // 11 rows of 3-3 slimline seats with seatback IFE touchscreens (66 seats)
    const seats: CabinSeatAnchor[] = [];
    for (let r = 0; r < 11; r++) {
      const rowNum = r + 1;
      const rz = FIRST_Z + r * BAY_LEN + 0.18;
      for (const side of [-1, 1] as const) {
        const letters = side === -1 ? ['A', 'B', 'C'] : ['D', 'E', 'F'];
        const xs = side === -1 ? [-1.46, -1.0, -0.54] : [0.54, 1.0, 1.46];
        letters.forEach((letter, idx) => {
          const sx = xs[idx];
          const id = `${rowNum}${letter}`;
          const seat = createPassengerSeatMesh(seatMats, { width: 0.43, backH: 0.68, seatY: 0.42 });
          seat.position.set(sx, FLOOR_Y, rz);
          if (id === '2F' || id === '4B' || id === '7C' || id === '9A') {
            seat.add(buildSeatedCabinPassenger(0x0f766e, 0x1e293b, 0xdca57c));
          }
          g.add(seat);
          const isWindow = letter === 'A' || letter === 'F';
          seats.push({
            id,
            row: rowNum,
            letter,
            side,
            isWindow,
            deck: 1,
            deckLabel: 'Airspace Cabin',
            x: sx,
            y: FLOOR_Y + 1.14,
            z: rz + 0.02,
            defaultYaw: isWindow ? (side === -1 ? 1.05 : -1.05) : 0,
          });
        });
      }
    }

    // Signature Dark Slate Airspace Welcome Bulkhead + Glowing Hero Emblem
    const fwdWall = new THREE.Mesh(new THREE.BoxGeometry(HALF_W * 2, 2.48, 0.14), bulkheadMat);
    fwdWall.position.set(0, FLOOR_Y + 1.24, Z_FRONT);
    g.add(fwdWall);
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.68, 1.84, 0.18), darkTrim);
    door.position.set(0, FLOOR_Y + 0.94, Z_FRONT + 0.04);
    g.add(door);
    const doorSign = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.14), sharedCockpitDoorMat);
    doorSign.position.set(0, FLOOR_Y + 1.56, Z_FRONT + 0.15);
    g.add(doorSign);

    for (const s of [-1, 1]) {
      const part = new THREE.Mesh(new THREE.BoxGeometry(1.18, 2.4, 0.12), bulkheadMat);
      part.position.set(s * 1.16, FLOOR_Y + 1.2, -10.55);
      g.add(part);
      const heroSign = new THREE.Mesh(
        new THREE.PlaneGeometry(0.76, 0.28),
        new THREE.MeshBasicMaterial({ map: airspaceSignTex })
      );
      heroSign.position.set(s * 1.16, FLOOR_Y + 1.48, -10.48);
      g.add(heroSign);
    }

    const aftWall = new THREE.Mesh(new THREE.BoxGeometry(HALF_W * 2, 2.48, 0.16), bulkheadMat);
    aftWall.position.set(0, FLOOR_Y + 1.24, Z_BACK);
    g.add(aftWall);

    const lights = [
      new THREE.PointLight(0xa5f3fc, 2.6, 15, 1.5),
      new THREE.PointLight(0xc4b5fd, 2.6, 15, 1.5),
      new THREE.PointLight(0xa5f3fc, 2.5, 15, 1.5),
    ];
    lights[0].position.set(0, 1.45, -7.0);
    lights[1].position.set(0, 1.45, -1.0);
    lights[2].position.set(0, 1.45, 4.8);
    lights.forEach((l) => g.add(l));

    const setLighting = (mode: CabinLightingMode) => {
      const em = mode === 'sky' ? 0x06b6d4 : mode === 'warm' ? 0xd97706 : 0x6d28d9;
      bladeMat.emissive.setHex(em);
      accentGlowMat.color.setHex(mode === 'sky' ? 0x22d3ee : mode === 'warm' ? 0xfbbf24 : 0xa78bfa);
      lights.forEach((l) => {
        l.color.setHex(mode === 'sky' ? 0xcffafe : mode === 'warm' ? 0xfef3c7 : 0x8b5cf6);
        l.intensity = mode === 'night' ? 1.3 : 2.7;
      });
    };

    return {
      group: g,
      meta: {
        aircraftId: 'a320',
        title: 'Airbus A320 · Airspace Neo',
        subtitle: 'Geometric LED Blades · Seatback HD IFE · 3-3',
        seatConfigLabel: '3-3 Airspace · 66 Seats',
        hasTwoFloors: false,
        decks: [
          {
            deck: 1,
            label: 'Airspace Cabin',
            floorY: FLOOR_Y,
            eyeY: FLOOR_Y + 1.58,
            zMin: -11.4,
            zMax: 7.4,
            aislesX: [0],
            aisleHalfW: 0.28,
            entryX: 0,
            entryZ: -10.2,
          },
        ],
        seats,
      },
      setLighting,
      setSeatbelt: () => {},
    };
  };

  // ============================================================================
  // 3. AIRBUS A380 — TRUE 2-FLOOR DOUBLE-DECK SUPERJUMBO!!
  //    FLOOR 1: TWIN-AISLE 2-4-2 MAIN DECK + GRAND FORWARD STAIRCASE
  //    FLOOR 2: LUXURY 1-2-1 FIRST/BUSINESS SUITES + OPEN STAIRWELL + AFT SKY BAR LOUNGE!!
  // ============================================================================
  const buildA380DoubleDeckCabin = (): BuiltCabinVariant => {
    const g = new THREE.Group();
    g.name = 'Cabin_A380_DoubleDeck';

    // Exact A380 fuselage envelope in aircraft737.ts:
    // center Y = +1.15, radiusX = 3.62m, radiusY = 4.42m (Y = -3.27 .. +5.57), constant Z = -24.5 .. +18.0
    const F1_FLOOR_Y = -1.35;
    const F1_CEIL_Y = 1.15;
    const F1_HALF_W = 3.22;

    const F2_FLOOR_Y = 1.42;
    const F2_CEIL_Y = 3.74;
    const F2_HALF_W = 2.66;

    const Z_FRONT = -21.2;
    const Z_BACK = 14.4;
    const LEN = Z_BACK - Z_FRONT;
    const ZC = (Z_FRONT + Z_BACK) * 0.5;

    const f1CarpetTex = trackTex(createCarpetTexture('#1e1b3a', 'rgba(255,255,255,0.045)', 'rgba(251,191,36,0.22)', 22));
    const f2CarpetTex = trackTex(createCarpetTexture('#311124', 'rgba(253,224,71,0.06)', 'rgba(245,158,11,0.35)', 20));
    const f1SeatTex = trackTex(createFabricTexture('#3b336b', 'rgba(253,224,71,0.24)'));
    const f2LeatherTex = trackTex(createFabricTexture('#d6c7b2', 'rgba(180,140,80,0.35)'));
    const walnutTex = trackTex(createWoodGrainTexture('#4a2c1a', 'rgba(28,15,8,0.45)'));
    const ifeTex = trackTex(createIfeScreenTexture('#fbbf24', 'A380 · DOUBLE DECK'));

    const creamWall = new THREE.MeshStandardMaterial({ color: 0xf4efe6, roughness: 0.38, metalness: 0.06 });
    const champagneBin = new THREE.MeshStandardMaterial({ color: 0xeae2d3, roughness: 0.34, metalness: 0.1 });
    const walnutMat = new THREE.MeshStandardMaterial({ map: walnutTex, roughness: 0.36, metalness: 0.14 });
    const goldMetal = new THREE.MeshStandardMaterial({ color: 0xe6c17a, roughness: 0.24, metalness: 0.88 });
    const darkTrim = new THREE.MeshStandardMaterial({ color: 0x1c1917, roughness: 0.45, metalness: 0.3 });
    const glassRailMat = new THREE.MeshPhysicalMaterial({
      color: 0xe0f2fe,
      roughness: 0.05,
      metalness: 0.1,
      transparent: true,
      opacity: 0.32,
      clearcoat: 1.0,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const f1MoodCove = new THREE.MeshStandardMaterial({
      color: 0xe0e7ff,
      roughness: 0.32,
      emissive: new THREE.Color(0x6366f1),
      emissiveIntensity: 0.52,
    });
    const f2MoodCove = new THREE.MeshStandardMaterial({
      color: 0xfef3c7,
      roughness: 0.32,
      emissive: new THREE.Color(0xf59e0b),
      emissiveIntensity: 0.56,
    });
    const ledGoldMat = new THREE.MeshBasicMaterial({ color: 0xfde68a });

    const f1SeatMats: SeatStyleMats = {
      fabric: new THREE.MeshStandardMaterial({ map: f1SeatTex, color: 0x52468a, roughness: 0.78 }),
      bolster: new THREE.MeshStandardMaterial({ color: 0x2e2559, roughness: 0.65 }),
      headrest: new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.82 }),
      shell: new THREE.MeshStandardMaterial({ color: 0xd6d3d1, roughness: 0.42 }),
      trim: darkTrim,
      metal: goldMetal,
      ife: new THREE.MeshBasicMaterial({ map: ifeTex }),
    };

    const f2SuiteMats: SeatStyleMats = {
      fabric: new THREE.MeshStandardMaterial({ map: f2LeatherTex, color: 0xe7dcc9, roughness: 0.52, metalness: 0.05 }),
      bolster: new THREE.MeshStandardMaterial({ color: 0xc2ab8d, roughness: 0.48 }),
      headrest: new THREE.MeshStandardMaterial({ color: 0xfaf7f2, roughness: 0.6 }),
      shell: walnutMat,
      trim: darkTrim,
      metal: goldMetal,
      ife: new THREE.MeshBasicMaterial({ map: ifeTex }),
    };

    // -------------------- FLOOR 1: MAIN DECK STRUCTURE (TWIN-AISLE) --------------------
    const f1Floor = new THREE.Mesh(
      new THREE.BoxGeometry(F1_HALF_W * 2, 0.1, LEN),
      new THREE.MeshStandardMaterial({ color: 0x1b1930, roughness: 0.9 })
    );
    f1Floor.position.set(0, F1_FLOOR_Y - 0.05, ZC);
    g.add(f1Floor);

    // Twin Aisle Carpets on Floor 1 (Left aisle x = -1.22, Right aisle x = +1.22)
    for (const ax of [-1.22, 1.22]) {
      const aisleC = new THREE.Mesh(
        new THREE.PlaneGeometry(0.68, LEN - 1.2),
        new THREE.MeshStandardMaterial({ map: f1CarpetTex, roughness: 0.92 })
      );
      aisleC.rotation.x = -Math.PI / 2;
      aisleC.position.set(ax, F1_FLOOR_Y + 0.01, ZC);
      g.add(aisleC);
    }

    // Floor 1 Grand Forward Lobby carpet
    const f1LobbyCarpet = new THREE.Mesh(
      new THREE.PlaneGeometry(F1_HALF_W * 1.8, 5.4),
      new THREE.MeshStandardMaterial({ map: f1CarpetTex, roughness: 0.9 })
    );
    f1LobbyCarpet.rotation.x = -Math.PI / 2;
    f1LobbyCarpet.position.set(0, F1_FLOOR_Y + 0.012, -18.2);
    g.add(f1LobbyCarpet);

    // Mid-Deck Structural Slab separating Floor 1 Ceiling & Floor 2 Floor
    // IMPORTANT: Leave a REAL physical stairwell cutout at the front (z = -18.8..-14.6, x = -1.1..+1.1)
    // AND rear (z = +10.6..+13.6, x = -0.95..+0.95) so you can literally see between Floor 1 and Floor 2!!
    const slabMat = new THREE.MeshStandardMaterial({ color: 0xeae4da, roughness: 0.45 });
    const f2UnderFloorMat = new THREE.MeshStandardMaterial({ color: 0x2a0f1e, roughness: 0.88 });

    // Main middle slab (between forward stairwell z=-14.6 and aft stairwell z=+10.6)
    const midSlabLen = 10.6 - -14.6;
    const midSlabZ = (-14.6 + 10.6) * 0.5;
    const midSlabBottom = new THREE.Mesh(new THREE.BoxGeometry(F1_HALF_W * 2, 0.14, midSlabLen), slabMat);
    midSlabBottom.position.set(0, F1_CEIL_Y + 0.07, midSlabZ);
    g.add(midSlabBottom);
    const midSlabTop = new THREE.Mesh(new THREE.BoxGeometry(F2_HALF_W * 2, 0.12, midSlabLen), f2UnderFloorMat);
    midSlabTop.position.set(0, F2_FLOOR_Y - 0.06, midSlabZ);
    g.add(midSlabTop);

    // Forward nose bridge slab (ahead of stairwell: z = -21.2 .. -18.8)
    const fwdBridgeLen = -18.8 - Z_FRONT;
    const fwdBridgeZ = (Z_FRONT + -18.8) * 0.5;
    const fwdSlab = new THREE.Mesh(new THREE.BoxGeometry(F1_HALF_W * 2, 0.26, fwdBridgeLen), slabMat);
    fwdSlab.position.set(0, (F1_CEIL_Y + F2_FLOOR_Y) * 0.5, fwdBridgeZ);
    g.add(fwdSlab);

    // Side balconies flanking the open Forward Stairwell (z = -18.8 .. -14.6)
    for (const s of [-1, 1]) {
      const sideBalcony = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.26, 4.2), slabMat);
      sideBalcony.position.set(s * 2.02, (F1_CEIL_Y + F2_FLOOR_Y) * 0.5, -16.7);
      g.add(sideBalcony);

      // Sleek illuminated Glass Stairwell Railing on Floor 2 overlooking Floor 1!
      const glassRail = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.96, 4.2), glassRailMat);
      glassRail.position.set(s * 1.18, F2_FLOOR_Y + 0.48, -16.7);
      g.add(glassRail);

      const topHandrail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.05, 4.24), walnutMat);
      topHandrail.position.set(s * 1.18, F2_FLOOR_Y + 0.98, -16.7);
      g.add(topHandrail);
    }
    // Front railing across the top of the forward stairwell on Floor 2
    const frontRail = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.96, 0.04), glassRailMat);
    frontRail.position.set(0, F2_FLOOR_Y + 0.48, -18.8);
    g.add(frontRail);
    const frontCap = new THREE.Mesh(new THREE.BoxGeometry(2.44, 0.05, 0.08), walnutMat);
    frontCap.position.set(0, F2_FLOOR_Y + 0.98, -18.8);
    g.add(frontCap);

    // Aft bridge slab & stairwell flanking balconies (z = +10.6 .. +14.4)
    for (const s of [-1, 1]) {
      const aftBalc = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.26, 3.8), slabMat);
      aftBalc.position.set(s * 2.1, (F1_CEIL_Y + F2_FLOOR_Y) * 0.5, 12.5);
      g.add(aftBalc);
    }

    // -------------------- REAL GRAND FORWARD STAIRCASE (FLOOR 1 -> FLOOR 2!) --------------------
    const NUM_STEPS = 14;
    const STAIR_Z_BOTTOM = -18.2; // starts near forward lobby on Floor 1
    const STAIR_Z_TOP = -14.7; // lands seamlessly on Floor 2 Upper Deck!
    const STAIR_W = 1.95;
    for (let i = 0; i < NUM_STEPS; i++) {
      const frac = (i + 0.5) / NUM_STEPS;
      const sy = THREE.MathUtils.lerp(F1_FLOOR_Y + 0.08, F2_FLOOR_Y - 0.04, frac);
      const sz = THREE.MathUtils.lerp(STAIR_Z_BOTTOM, STAIR_Z_TOP, frac);

      const tread = new THREE.Mesh(new THREE.BoxGeometry(STAIR_W, 0.09, 0.34), walnutMat);
      tread.position.set(0, sy, sz);
      g.add(tread);

      const riserGlow = new THREE.Mesh(new THREE.BoxGeometry(STAIR_W - 0.14, 0.025, 0.02), ledGoldMat);
      riserGlow.position.set(0, sy + 0.035, sz - 0.17);
      g.add(riserGlow);
    }
    // Sweeping staircase side stringers & illuminated brass handrails
    for (const s of [-1, 1]) {
      const stringer = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.32, 4.45), walnutMat);
      stringer.position.set(s * (STAIR_W * 0.5 + 0.04), (F1_FLOOR_Y + F2_FLOOR_Y) * 0.5, -16.45);
      stringer.rotation.x = -Math.atan2(F2_FLOOR_Y - F1_FLOOR_Y, STAIR_Z_TOP - STAIR_Z_BOTTOM);
      g.add(stringer);

      const stairHandrail = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 4.45, 8), goldMetal);
      stairHandrail.rotation.x = Math.PI / 2 - Math.atan2(F2_FLOOR_Y - F1_FLOOR_Y, STAIR_Z_TOP - STAIR_Z_BOTTOM);
      stairHandrail.position.set(s * (STAIR_W * 0.5 + 0.04), (F1_FLOOR_Y + F2_FLOOR_Y) * 0.5 + 0.85, -16.45);
      g.add(stairHandrail);
    }

    // Illuminated directional signage at bottom & top of Grand Staircase
    const upSign = new THREE.Mesh(
      new THREE.PlaneGeometry(0.92, 0.34),
      new THREE.MeshBasicMaterial({ map: upperDeckSignTex })
    );
    upSign.position.set(0, F1_FLOOR_Y + 2.15, -18.55);
    g.add(upSign);

    const downSign = new THREE.Mesh(
      new THREE.PlaneGeometry(0.92, 0.34),
      new THREE.MeshBasicMaterial({ map: mainDeckSignTex })
    );
    downSign.position.set(0, F2_FLOOR_Y + 1.85, -18.72);
    g.add(downSign);

    // -------------------- REAL AFT CURVED STAIRCASE (FLOOR 1 -> FLOOR 2 LOUNGE) --------------------
    for (let i = 0; i < 12; i++) {
      const frac = (i + 0.5) / 12;
      const sy = THREE.MathUtils.lerp(F1_FLOOR_Y + 0.08, F2_FLOOR_Y - 0.04, frac);
      const sz = THREE.MathUtils.lerp(13.4, 10.7, frac);
      const tread = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.09, 0.28), walnutMat);
      tread.position.set(0, sy, sz);
      g.add(tread);
    }

    // -------------------- FLOOR 1 CEILING COVES, OVERHEAD BINS & WINDOWS --------------------
    // Center island overhead bins down the middle of Floor 1 (classic widebody look!)
    const f1CenterBins = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.42, 23.2), champagneBin);
    f1CenterBins.position.set(0, F1_CEIL_Y - 0.32, -1.8);
    g.add(f1CenterBins);

    for (const s of [-1, 1]) {
      const cove = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.05, 24.0), f1MoodCove);
      cove.position.set(s * 1.24, F1_CEIL_Y - 0.04, -1.8);
      g.add(cove);

      const outBin = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.42, 23.2), champagneBin);
      outBin.position.set(s * 2.65, F1_CEIL_Y - 0.36, -1.8);
      outBin.rotation.z = -s * 0.2;
      g.add(outBin);

      const lowerW = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.92, LEN), creamWall);
      lowerW.position.set(s * F1_HALF_W, F1_FLOOR_Y + 0.44, ZC);
      lowerW.rotation.z = -s * 0.14;
      g.add(lowerW);

      const upperW = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.72, LEN), creamWall);
      upperW.position.set(s * (F1_HALF_W - 0.12), F1_CEIL_Y - 0.3, ZC);
      upperW.rotation.z = s * 0.2;
      g.add(upperW);
    }

    // Floor 1 Windows (10 widebody bays, z = -12.6 .. +7.2)
    const F1_BAY_LEN = 2.18;
    const F1_FIRST_Z = -12.2;
    const f1WallGeo = createWindowWallBayGeometry(F1_BAY_LEN, 0.92, 0.19, 0.25);
    const f1BezelGeo = createWindowBezelGeometry(0.19, 0.25);
    const f1GlassGeo = new THREE.PlaneGeometry(0.4, 0.52);

    for (const s of [-1, 1]) {
      const fwdSpan = F1_FIRST_Z - F1_BAY_LEN * 0.5 - Z_FRONT;
      const fwdSolid = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.96, fwdSpan), creamWall);
      fwdSolid.position.set(s * F1_HALF_W, F1_FLOOR_Y + 1.28, Z_FRONT + fwdSpan * 0.5);
      g.add(fwdSolid);

      for (let r = 0; r < 10; r++) {
        const wz = F1_FIRST_Z + r * F1_BAY_LEN;
        const bay = new THREE.Group();
        bay.position.set(s * F1_HALF_W, F1_FLOOR_Y + 1.26, wz);
        bay.rotation.y = s === 1 ? -Math.PI / 2 : Math.PI / 2;
        bay.add(new THREE.Mesh(f1WallGeo, creamWall));
        const bz = new THREE.Mesh(f1BezelGeo, champagneBin);
        bz.position.set(0, 0.04, 0.032);
        bay.add(bz);
        const gl = new THREE.Mesh(f1GlassGeo, windowGlassMat);
        gl.position.set(0, 0.04, -0.02);
        gl.renderOrder = 12;
        bay.add(gl);
        g.add(bay);
      }

      const aftStart = F1_FIRST_Z + 9 * F1_BAY_LEN + F1_BAY_LEN * 0.5;
      const aftSpan = Math.max(0.5, Z_BACK - aftStart);
      const aftSolid = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.96, aftSpan), creamWall);
      aftSolid.position.set(s * F1_HALF_W, F1_FLOOR_Y + 1.28, aftStart + aftSpan * 0.5);
      g.add(aftSolid);
    }

    // Floor 1 Seats: 10 Rows of 2-4-2 Twin-Aisle Widebody (80 seats, Rows 1–10!)
    const seats: CabinSeatAnchor[] = [];
    const f1ColSpec: Array<{ letter: string; x: number; side: -1 | 0 | 1; isWindow: boolean }> = [
      { letter: 'A', x: -2.62, side: -1, isWindow: true },
      { letter: 'B', x: -2.08, side: -1, isWindow: false },
      { letter: 'C', x: -0.74, side: 0, isWindow: false },
      { letter: 'D', x: -0.25, side: 0, isWindow: false },
      { letter: 'E', x: 0.25, side: 0, isWindow: false },
      { letter: 'F', x: 0.74, side: 0, isWindow: false },
      { letter: 'G', x: 2.08, side: 1, isWindow: false },
      { letter: 'H', x: 2.62, side: 1, isWindow: true },
    ];

    for (let r = 0; r < 10; r++) {
      const rowNum = r + 1;
      const rz = F1_FIRST_Z + r * F1_BAY_LEN + 0.16;
      for (const col of f1ColSpec) {
        const id = `${rowNum}${col.letter}`;
        const seat = createPassengerSeatMesh(f1SeatMats, { width: 0.44, backH: 0.72, seatY: 0.44 });
        seat.position.set(col.x, F1_FLOOR_Y, rz);
        if (id === '2A' || id === '3E' || id === '6H' || id === '8C') {
          seat.add(buildSeatedCabinPassenger(0x4338ca, 0x18181b, 0xe8be9e));
        }
        g.add(seat);
        seats.push({
          id,
          row: rowNum,
          letter: col.letter,
          side: col.side,
          isWindow: col.isWindow,
          deck: 1,
          deckLabel: 'Floor 1 · Main Deck',
          x: col.x,
          y: F1_FLOOR_Y + 1.18,
          z: rz + 0.02,
          defaultYaw: col.isWindow ? (col.side === -1 ? 1.05 : -1.05) : 0,
        });
      }
    }

    // -------------------- FLOOR 2: UPPER DECK LUXURY SUITES + AFT SKY BAR LOUNGE!! --------------------
    for (const ax of [-0.96, 0.96]) {
      const f2Carpet = new THREE.Mesh(
        new THREE.PlaneGeometry(0.62, 24.4),
        new THREE.MeshStandardMaterial({ map: f2CarpetTex, roughness: 0.92 })
      );
      f2Carpet.rotation.x = -Math.PI / 2;
      f2Carpet.position.set(ax, F2_FLOOR_Y + 0.01, -2.0);
      g.add(f2Carpet);
    }

    // Luxury Upper Deck Sculpted Gold-Vaulted Ceiling
    const f2CenterVault = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.09, LEN), creamWall);
    f2CenterVault.position.set(0, F2_CEIL_Y, ZC);
    g.add(f2CenterVault);

    for (const s of [-1, 1]) {
      const f2Cove = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.06, LEN), f2MoodCove);
      f2Cove.position.set(s * 1.32, F2_CEIL_Y - 0.14, ZC);
      f2Cove.rotation.z = -s * 0.28;
      g.add(f2Cove);

      const f2GoldLed = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.03, LEN - 1.0), ledGoldMat);
      f2GoldLed.position.set(s * 1.66, F2_CEIL_Y - 0.28, ZC);
      g.add(f2GoldLed);

      // Sleek curved Upper Deck bins (leaves grand headroom!)
      const f2Bin = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.38, 22.0), champagneBin);
      f2Bin.position.set(s * 2.16, F2_CEIL_Y - 0.56, -2.0);
      f2Bin.rotation.z = -s * 0.28;
      g.add(f2Bin);

      const f2LowerW = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.88, LEN), walnutMat);
      f2LowerW.position.set(s * F2_HALF_W, F2_FLOOR_Y + 0.42, ZC);
      f2LowerW.rotation.z = -s * 0.14;
      g.add(f2LowerW);

      const f2UpperW = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.72, LEN), creamWall);
      f2UpperW.position.set(s * (F2_HALF_W - 0.18), F2_CEIL_Y - 0.42, ZC);
      f2UpperW.rotation.z = s * 0.32;
      g.add(f2UpperW);

      const f2RoofCap = new THREE.Mesh(new THREE.BoxGeometry(2.55, 0.09, LEN), creamWall);
      f2RoofCap.position.set(s * 1.15, F2_CEIL_Y + 0.06, ZC);
      f2RoofCap.rotation.z = -s * 0.14;
      g.add(f2RoofCap);
    }

    // Floor 2 Panoramic Upper Deck Windows (8 luxury wide-pitch bays, z = -12.2 .. +6.4)
    const F2_BAY_LEN = 2.65;
    const F2_FIRST_Z = -12.0;
    const f2WallGeo = createWindowWallBayGeometry(F2_BAY_LEN, 0.88, 0.19, 0.24);

    for (const s of [-1, 1]) {
      const fwdSpan = F2_FIRST_Z - F2_BAY_LEN * 0.5 - Z_FRONT;
      const fwdSolid = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.92, fwdSpan), creamWall);
      fwdSolid.position.set(s * F2_HALF_W, F2_FLOOR_Y + 1.2, Z_FRONT + fwdSpan * 0.5);
      g.add(fwdSolid);

      for (let r = 0; r < 8; r++) {
        const wz = F2_FIRST_Z + r * F2_BAY_LEN;
        const bay = new THREE.Group();
        bay.position.set(s * F2_HALF_W, F2_FLOOR_Y + 1.2, wz);
        bay.rotation.y = s === 1 ? -Math.PI / 2 : Math.PI / 2;
        bay.add(new THREE.Mesh(f2WallGeo, creamWall));
        const bz = new THREE.Mesh(f1BezelGeo, goldMetal);
        bz.position.set(0, 0.04, 0.032);
        bay.add(bz);
        const gl = new THREE.Mesh(f1GlassGeo, windowGlassMat);
        gl.position.set(0, 0.04, -0.02);
        gl.renderOrder = 12;
        bay.add(gl);
        g.add(bay);
      }

      const aftStart = F2_FIRST_Z + 7 * F2_BAY_LEN + F2_BAY_LEN * 0.5;
      const aftSpan = Math.max(0.5, Z_BACK - aftStart);
      const aftSolid = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.92, aftSpan), creamWall);
      aftSolid.position.set(s * F2_HALF_W, F2_FLOOR_Y + 1.2, aftStart + aftSpan * 0.5);
      g.add(aftSolid);
    }

    // Floor 2 Seats: 8 Rows of Luxury 1-2-1 Lie-Flat Suites (Rows 11–18, 32 Suites!)
    const f2ColSpec: Array<{ letter: string; x: number; side: -1 | 0 | 1; isWindow: boolean }> = [
      { letter: 'A', x: -1.94, side: -1, isWindow: true },
      { letter: 'D', x: -0.36, side: 0, isWindow: false },
      { letter: 'E', x: 0.36, side: 0, isWindow: false },
      { letter: 'K', x: 1.94, side: 1, isWindow: true },
    ];

    for (let r = 0; r < 8; r++) {
      const rowNum = 11 + r;
      const rz = F2_FIRST_Z + r * F2_BAY_LEN + 0.2;
      for (const col of f2ColSpec) {
        const id = `${rowNum}${col.letter}`;
        const seat = createPassengerSeatMesh(
          f2SuiteMats,
          { width: 0.56, backH: 0.78, seatY: 0.44, isLuxurySuite: true },
          walnutMat
        );
        seat.position.set(col.x, F2_FLOOR_Y, rz);
        if (id === '12A' || id === '14K' || id === '16D') {
          seat.add(buildSeatedCabinPassenger(0x7c2d12, 0x292524, 0xf1c7a6));
        }
        g.add(seat);
        seats.push({
          id,
          row: rowNum,
          letter: col.letter,
          side: col.side,
          isWindow: col.isWindow,
          deck: 2,
          deckLabel: 'Floor 2 · Upper Deck',
          x: col.x,
          y: F2_FLOOR_Y + 1.18,
          z: rz + 0.04,
          defaultYaw: col.isWindow ? (col.side === -1 ? 1.0 : -1.0) : 0,
        });
      }
    }

    // -------------------- SIGNATURE A380 FLOOR 2 AFT SKY BAR & LOUNGE (z = +8.5 .. +10.4) --------------------
    const barCounter = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.02, 0.76), walnutMat);
    barCounter.position.set(0, F2_FLOOR_Y + 0.51, 9.2);
    g.add(barCounter);
    const barMarbleTop = new THREE.Mesh(
      new THREE.BoxGeometry(2.52, 0.07, 0.88),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.16, metalness: 0.12 })
    );
    barMarbleTop.position.set(0, F2_FLOOR_Y + 1.05, 9.2);
    g.add(barMarbleTop);
    const barGlowStrip = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.04, 0.04), ledGoldMat);
    barGlowStrip.position.set(0, F2_FLOOR_Y + 0.98, 8.78);
    g.add(barGlowStrip);

    const skyBarSign = new THREE.Mesh(
      new THREE.PlaneGeometry(1.15, 0.42),
      new THREE.MeshBasicMaterial({ map: skyBarSignTex })
    );
    skyBarSign.position.set(0, F2_FLOOR_Y + 1.85, 9.55);
    skyBarSign.rotation.y = Math.PI;
    g.add(skyBarSign);

    // Lounge side sofas flanking the Upper Deck Sky Bar
    for (const s of [-1, 1]) {
      const sofaSeat = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.44, 1.95), f2SuiteMats.fabric);
      sofaSeat.position.set(s * 2.02, F2_FLOOR_Y + 0.22, 9.2);
      g.add(sofaSeat);
      const sofaBack = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.65, 1.95), f2SuiteMats.bolster);
      sofaBack.position.set(s * 2.3, F2_FLOOR_Y + 0.58, 9.2);
      g.add(sofaBack);
    }

    // Forward & Aft Full-Height Double-Deck Bulkheads
    const fwdWall = new THREE.Mesh(new THREE.BoxGeometry(F1_HALF_W * 2, 5.4, 0.18), creamWall);
    fwdWall.position.set(0, 1.2, Z_FRONT);
    g.add(fwdWall);
    const aftWall = new THREE.Mesh(new THREE.BoxGeometry(F1_HALF_W * 2, 5.4, 0.18), creamWall);
    aftWall.position.set(0, 1.2, Z_BACK);
    g.add(aftWall);

    // Interior Lights on BOTH Floor 1 and Floor 2!
    const f1Lights = [
      new THREE.PointLight(0xe0e7ff, 3.2, 18, 1.4),
      new THREE.PointLight(0xe0e7ff, 3.4, 18, 1.4),
      new THREE.PointLight(0xe0e7ff, 3.2, 18, 1.4),
    ];
    f1Lights[0].position.set(0, F1_CEIL_Y - 0.3, -15.0);
    f1Lights[1].position.set(0, F1_CEIL_Y - 0.3, -2.0);
    f1Lights[2].position.set(0, F1_CEIL_Y - 0.3, 8.5);
    f1Lights.forEach((l) => g.add(l));

    const f2Lights = [
      new THREE.PointLight(0xfef3c7, 3.4, 18, 1.4),
      new THREE.PointLight(0xfef3c7, 3.6, 18, 1.4),
      new THREE.PointLight(0xfde68a, 3.2, 16, 1.4),
    ];
    f2Lights[0].position.set(0, F2_CEIL_Y - 0.35, -14.0);
    f2Lights[1].position.set(0, F2_CEIL_Y - 0.35, -1.5);
    f2Lights[2].position.set(0, F2_CEIL_Y - 0.35, 9.0);
    f2Lights.forEach((l) => g.add(l));

    const setLighting = (mode: CabinLightingMode) => {
      if (mode === 'sky') {
        f1MoodCove.emissive.setHex(0x6366f1);
        f2MoodCove.emissive.setHex(0xf59e0b);
        f1Lights.forEach((l) => {
          l.color.setHex(0xdbeafe);
          l.intensity = 3.2;
        });
        f2Lights.forEach((l) => {
          l.color.setHex(0xfef3c7);
          l.intensity = 3.4;
        });
      } else if (mode === 'warm') {
        f1MoodCove.emissive.setHex(0xd97706);
        f2MoodCove.emissive.setHex(0xf59e0b);
        f1Lights.forEach((l) => {
          l.color.setHex(0xffedd5);
          l.intensity = 3.5;
        });
        f2Lights.forEach((l) => {
          l.color.setHex(0xfde68a);
          l.intensity = 3.6;
        });
      } else {
        f1MoodCove.emissive.setHex(0x312e81);
        f2MoodCove.emissive.setHex(0x78350f);
        f1Lights.forEach((l) => {
          l.color.setHex(0x818cf8);
          l.intensity = 1.4;
        });
        f2Lights.forEach((l) => {
          l.color.setHex(0xf59e0b);
          l.intensity = 1.5;
        });
      }
    };

    return {
      group: g,
      meta: {
        aircraftId: 'a380',
        title: 'Airbus A380 · Double-Deck Superjumbo',
        subtitle: 'Floor 1: 2-4-2 Main Deck · Floor 2: 1-2-1 Luxury Suites & Sky Bar',
        seatConfigLabel: '2 Floors · 112 Seats (80 Main + 32 Upper Suites)',
        hasTwoFloors: true,
        decks: [
          {
            deck: 1,
            label: 'Floor 1 · Main Deck',
            floorY: F1_FLOOR_Y,
            eyeY: F1_FLOOR_Y + 1.62,
            zMin: -19.8,
            zMax: 12.6,
            aislesX: [-1.22, 1.22],
            aisleHalfW: 0.34,
            entryX: 0,
            entryZ: -19.0,
            stairsTriggerZ: [
              { zMin: -17.6, zMax: -14.8, xMin: -1.1, xMax: 1.1 },
            ],
          },
          {
            deck: 2,
            label: 'Floor 2 · Upper Deck',
            floorY: F2_FLOOR_Y,
            eyeY: F2_FLOOR_Y + 1.6,
            zMin: -15.4,
            zMax: 10.6,
            aislesX: [-0.96, 0.96],
            aisleHalfW: 0.32,
            entryX: 0,
            entryZ: -14.4,
            stairsTriggerZ: [
              { zMin: -15.6, zMax: -14.9, xMin: -1.1, xMax: 1.1 },
            ],
          },
        ],
        seats,
      },
      setLighting,
      setSeatbelt: () => {},
    };
  };

  // ============================================================================
  // 4. CONCORDE — ICONIC MACH 2.0 SUPERSONIC SALON (SLENDER 2-2 + TINY WINDOWS + MACHMETER!)
  // ============================================================================
  const buildConcordeCabin = (): BuiltCabinVariant => {
    const g = new THREE.Group();
    g.name = 'Cabin_Concorde';

    // Exact slender Concorde fuselage: radius = 1.42m, z = -16.8 .. +13.2
    const FLOOR_Y = -0.58;
    const HALF_W = 1.26;
    const CEIL_Y = 1.18;
    const Z_FRONT = -16.0;
    const Z_BACK = 12.4;
    const LEN = Z_BACK - Z_FRONT;
    const ZC = (Z_FRONT + Z_BACK) * 0.5;

    const carpetTex = trackTex(createCarpetTexture('#2c1020', 'rgba(255,255,255,0.05)', 'rgba(220,38,38,0.45)', 18));
    const leatherTex = trackTex(createFabricTexture('#334155', 'rgba(220,38,38,0.42)'));

    const ivoryMat = new THREE.MeshStandardMaterial({ color: 0xf7f4ee, roughness: 0.34, metalness: 0.08 });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.42, metalness: 0.38 });
    const chromeMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.16, metalness: 0.92 });
    const crimsonAccent = new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.52, metalness: 0.12 });
    const coveMat = new THREE.MeshStandardMaterial({
      color: 0xfef3c7,
      roughness: 0.3,
      emissive: new THREE.Color(0xf59e0b),
      emissiveIntensity: 0.5,
    });
    const ledStrip = new THREE.MeshBasicMaterial({ color: 0xfde68a });

    const seatMats: SeatStyleMats = {
      fabric: new THREE.MeshStandardMaterial({ map: leatherTex, color: 0x475569, roughness: 0.5, metalness: 0.08 }),
      bolster: new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.46, metalness: 0.1 }),
      headrest: new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.72 }),
      shell: ivoryMat,
      trim: crimsonAccent,
      metal: chromeMat,
    };

    const subFloor = new THREE.Mesh(
      new THREE.BoxGeometry(HALF_W * 2, 0.08, LEN),
      new THREE.MeshStandardMaterial({ color: 0x1c1917, roughness: 0.88 })
    );
    subFloor.position.set(0, FLOOR_Y - 0.04, ZC);
    g.add(subFloor);

    const carpet = new THREE.Mesh(
      new THREE.PlaneGeometry(0.46, LEN - 0.6),
      new THREE.MeshStandardMaterial({ map: carpetTex, roughness: 0.9 })
    );
    carpet.rotation.x = -Math.PI / 2;
    carpet.position.set(0, FLOOR_Y + 0.008, ZC);
    g.add(carpet);

    // Compact low vaulted supersonic ceiling + slimline overhead lockers
    const ceilSpine = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.06, LEN), ivoryMat);
    ceilSpine.position.set(0, CEIL_Y, ZC);
    g.add(ceilSpine);

    for (const s of [-1, 1]) {
      const cove = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.05, LEN), coveMat);
      cove.position.set(s * 0.44, CEIL_Y - 0.08, ZC);
      cove.rotation.z = -s * 0.34;
      g.add(cove);

      const led = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.024, LEN - 0.8), ledStrip);
      led.position.set(s * 0.62, CEIL_Y - 0.17, ZC);
      g.add(led);

      const slimBin = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.28, LEN - 2.6), ivoryMat);
      slimBin.position.set(s * 0.9, CEIL_Y - 0.34, ZC);
      slimBin.rotation.z = -s * 0.32;
      g.add(slimBin);

      const lowerW = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.68, LEN), ivoryMat);
      lowerW.position.set(s * HALF_W, FLOOR_Y + 0.34, ZC);
      lowerW.rotation.z = -s * 0.16;
      g.add(lowerW);

      const upperW = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.46, LEN), ivoryMat);
      upperW.position.set(s * (HALF_W - 0.08), CEIL_Y - 0.2, ZC);
      upperW.rotation.z = s * 0.32;
      g.add(upperW);

      const roofCap = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.07, LEN), ivoryMat);
      roofCap.position.set(s * 0.56, CEIL_Y + 0.04, ZC);
      roofCap.rotation.z = -s * 0.14;
      g.add(roofCap);
    }

    // Iconic PALM-SIZED Supersonic Concorde Windows (14 bays!)
    const BAY_LEN = 1.72;
    const BAY_H = 0.72;
    const wallGeo = createWindowWallBayGeometry(BAY_LEN, BAY_H, 0.095, 0.135, 0.02);
    const bezelGeo = createWindowBezelGeometry(0.095, 0.135);
    const glassGeo = new THREE.PlaneGeometry(0.22, 0.3);
    const FIRST_Z = -13.2;

    for (const s of [-1, 1]) {
      const fwdLen = Math.max(0.4, FIRST_Z - BAY_LEN * 0.5 - Z_FRONT);
      const fwdW = new THREE.Mesh(new THREE.BoxGeometry(0.09, BAY_H, fwdLen), ivoryMat);
      fwdW.position.set(s * HALF_W, 0.24, Z_FRONT + fwdLen * 0.5);
      g.add(fwdW);

      for (let r = 0; r < 14; r++) {
        const wz = FIRST_Z + r * BAY_LEN;
        const bay = new THREE.Group();
        bay.position.set(s * HALF_W, 0.24, wz);
        bay.rotation.y = s === 1 ? -Math.PI / 2 : Math.PI / 2;
        bay.add(new THREE.Mesh(wallGeo, ivoryMat));
        const bz = new THREE.Mesh(bezelGeo, chromeMat);
        bz.position.set(0, 0.02, 0.032);
        bay.add(bz);
        const gl = new THREE.Mesh(glassGeo, windowGlassMat);
        gl.position.set(0, 0.02, -0.02);
        gl.renderOrder = 12;
        bay.add(gl);
        g.add(bay);
      }

      const lastBack = FIRST_Z + 13 * BAY_LEN + BAY_LEN * 0.5;
      const aftLen = Math.max(0.4, Z_BACK - lastBack);
      const aftW = new THREE.Mesh(new THREE.BoxGeometry(0.09, BAY_H, aftLen), ivoryMat);
      aftW.position.set(s * HALF_W, 0.24, lastBack + aftLen * 0.5);
      g.add(aftW);
    }

    // 14 rows of 2-2 Supersonic First-Class Connolly Leather Seats (56 seats!)
    const seats: CabinSeatAnchor[] = [];
    for (let r = 0; r < 14; r++) {
      const rowNum = r + 1;
      const rz = FIRST_Z + r * BAY_LEN + 0.16;
      for (const side of [-1, 1] as const) {
        const letters = side === -1 ? ['A', 'B'] : ['C', 'D'];
        const xs = side === -1 ? [-0.9, -0.44] : [0.44, 0.9];
        letters.forEach((letter, idx) => {
          const sx = xs[idx];
          const id = `${rowNum}${letter}`;
          const seat = createPassengerSeatMesh(seatMats, { width: 0.4, backH: 0.62, seatY: 0.39 });
          seat.position.set(sx, FLOOR_Y, rz);
          if (id === '2A' || id === '4D' || id === '9A' || id === '12C') {
            seat.add(buildSeatedCabinPassenger(0x1e293b, 0x292524, 0xe8be9e, 0.92));
          }
          g.add(seat);
          const isWindow = letter === 'A' || letter === 'D';
          seats.push({
            id,
            row: rowNum,
            letter,
            side,
            isWindow,
            deck: 1,
            deckLabel: 'Supersonic Salon',
            x: sx,
            y: FLOOR_Y + 0.98,
            z: rz + 0.02,
            defaultYaw: isWindow ? (side === -1 ? 1.05 : -1.05) : 0,
          });
        });
      }
    }

    // Mid-cabin iconic Concorde divider arch (splitting Forward & Aft supersonic cabins!)
    for (const s of [-1, 1]) {
      const midArch = new THREE.Mesh(new THREE.BoxGeometry(0.92, 1.75, 0.1), ivoryMat);
      midArch.position.set(s * 0.78, FLOOR_Y + 0.88, -1.8);
      g.add(midArch);
      const redTrim = new THREE.Mesh(new THREE.BoxGeometry(0.04, 1.75, 0.12), crimsonAccent);
      redTrim.position.set(s * 0.32, FLOOR_Y + 0.88, -1.8);
      g.add(redTrim);
    }

    // Signature Concorde Live Red-LED Machmeter Display above forward salon!
    const machBezel = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.28, 0.06), trimMat);
    const machFace = new THREE.Mesh(new THREE.PlaneGeometry(0.98, 0.23), new THREE.MeshBasicMaterial({ map: machTex }));
    machFace.position.z = 0.034;
    const machGroup = new THREE.Group();
    machGroup.add(machBezel, machFace);
    machGroup.position.set(0, FLOOR_Y + 1.48, -14.2);
    g.add(machGroup);

    // Forward & Aft Bulkheads
    const fwdWall = new THREE.Mesh(new THREE.BoxGeometry(HALF_W * 2, 1.9, 0.14), ivoryMat);
    fwdWall.position.set(0, FLOOR_Y + 0.95, Z_FRONT);
    g.add(fwdWall);
    const aftWall = new THREE.Mesh(new THREE.BoxGeometry(HALF_W * 2, 1.9, 0.14), ivoryMat);
    aftWall.position.set(0, FLOOR_Y + 0.95, Z_BACK);
    g.add(aftWall);

    const lights = [
      new THREE.PointLight(0xfef3c7, 2.3, 12, 1.5),
      new THREE.PointLight(0xfef3c7, 2.4, 12, 1.5),
      new THREE.PointLight(0xfef3c7, 2.3, 12, 1.5),
    ];
    lights[0].position.set(0, CEIL_Y - 0.2, -9.5);
    lights[1].position.set(0, CEIL_Y - 0.2, -0.5);
    lights[2].position.set(0, CEIL_Y - 0.2, 7.5);
    lights.forEach((l) => g.add(l));

    const setLighting = (mode: CabinLightingMode) => {
      coveMat.emissive.setHex(mode === 'sky' ? 0xf59e0b : mode === 'warm' ? 0xea580c : 0x7f1d1d);
      lights.forEach((l) => {
        l.color.setHex(mode === 'night' ? 0xfca5a5 : 0xfef3c7);
        l.intensity = mode === 'night' ? 1.15 : 2.4;
      });
    };

    return {
      group: g,
      meta: {
        aircraftId: 'concorde',
        title: 'Concorde · Mach 2.0 Supersonic Salon',
        subtitle: 'Slender 2-2 Connolly Leather · Compact Supersonic Windows · Live Machmeter',
        seatConfigLabel: '2-2 Supersonic First · 56 Seats',
        hasTwoFloors: false,
        decks: [
          {
            deck: 1,
            label: 'Supersonic Salon',
            floorY: FLOOR_Y,
            eyeY: FLOOR_Y + 1.46,
            zMin: -14.8,
            zMax: 11.2,
            aislesX: [0],
            aisleHalfW: 0.18,
            entryX: 0,
            entryZ: -14.0,
          },
        ],
        seats,
      },
      setLighting,
      setSeatbelt: () => {},
    };
  };

  // ============================================================================
  // 5. ATR 72 — REGIONAL TWIN-TURBOPROP CABIN (COMPACT 2-2 + HIGH-WING CEILING SPAR!)
  // ============================================================================
  const buildAtr72Cabin = (): BuiltCabinVariant => {
    const g = new THREE.Group();
    g.name = 'Cabin_ATR72';

    // Exact ATR 72 fuselage: radius = 1.38m, constant section z = -8.2 .. +6.2
    const FLOOR_Y = -0.54;
    const HALF_W = 1.24;
    const CEIL_Y = 1.16;
    const Z_FRONT = -8.4;
    const Z_BACK = 6.2;
    const LEN = Z_BACK - Z_FRONT;
    const ZC = (Z_FRONT + Z_BACK) * 0.5;

    const carpetTex = trackTex(createCarpetTexture('#262b30', 'rgba(255,255,255,0.04)', 'rgba(16,185,129,0.24)', 10));
    const seatTex = trackTex(createFabricTexture('#115e59', 'rgba(241,245,249,0.22)'));

    const wallMat = new THREE.MeshStandardMaterial({ color: 0xe5e7eb, roughness: 0.52, metalness: 0.04 });
    const binMat = new THREE.MeshStandardMaterial({ color: 0xd1d5db, roughness: 0.48, metalness: 0.06 });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.56, metalness: 0.25 });
    const metalMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.3, metalness: 0.78 });
    const puckLightMat = new THREE.MeshBasicMaterial({ color: 0xfef9c3 });

    const seatMats: SeatStyleMats = {
      fabric: new THREE.MeshStandardMaterial({ map: seatTex, color: 0x0f766e, roughness: 0.86 }),
      bolster: new THREE.MeshStandardMaterial({ color: 0x134e4a, roughness: 0.78 }),
      headrest: new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.88 }),
      shell: new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.52 }),
      trim: trimMat,
      metal: metalMat,
    };

    const subFloor = new THREE.Mesh(
      new THREE.BoxGeometry(HALF_W * 2, 0.08, LEN),
      new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.9 })
    );
    subFloor.position.set(0, FLOOR_Y - 0.04, ZC);
    g.add(subFloor);

    const carpet = new THREE.Mesh(
      new THREE.PlaneGeometry(0.46, LEN - 0.6),
      new THREE.MeshStandardMaterial({ map: carpetTex, roughness: 0.94 })
    );
    carpet.rotation.x = -Math.PI / 2;
    carpet.position.set(0, FLOOR_Y + 0.008, ZC);
    g.add(carpet);

    // Utilitarian regional ceiling with circular LED pucks
    const ceilPanel = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.06, LEN), wallMat);
    ceilPanel.position.set(0, CEIL_Y, ZC);
    g.add(ceilPanel);

    for (let z = Z_FRONT + 1.2; z <= Z_BACK - 1.2; z += 1.9) {
      const puck = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.02, 12), puckLightMat);
      puck.position.set(0, CEIL_Y - 0.035, z);
      g.add(puck);
    }

    // Iconic ATR 72 HIGH-WING CARRY-THROUGH CEILING BOX BEAM across rows 4-5!
    const wingSparBeam = new THREE.Mesh(new THREE.BoxGeometry(HALF_W * 1.95, 0.24, 2.3), binMat);
    wingSparBeam.position.set(0, CEIL_Y - 0.14, -1.2);
    g.add(wingSparBeam);

    for (const s of [-1, 1]) {
      const bin = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.28, LEN - 2.2), binMat);
      bin.position.set(s * 0.88, CEIL_Y - 0.34, ZC);
      bin.rotation.z = -s * 0.28;
      g.add(bin);

      const lowerW = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.66, LEN), wallMat);
      lowerW.position.set(s * HALF_W, FLOOR_Y + 0.34, ZC);
      lowerW.rotation.z = -s * 0.14;
      g.add(lowerW);

      const upperW = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.45, LEN), wallMat);
      upperW.position.set(s * (HALF_W - 0.08), CEIL_Y - 0.2, ZC);
      upperW.rotation.z = s * 0.28;
      g.add(upperW);

      const roofCap = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.07, LEN), wallMat);
      roofCap.position.set(s * 0.56, CEIL_Y + 0.04, ZC);
      roofCap.rotation.z = -s * 0.12;
      g.add(roofCap);
    }

    // 9 Regional Turboprop Windows (looking directly out at the spinning 6-blade props!)
    const BAY_LEN = 1.34;
    const BAY_H = 0.72;
    const wallGeo = createWindowWallBayGeometry(BAY_LEN, BAY_H, 0.145, 0.195);
    const bezelGeo = createWindowBezelGeometry(0.145, 0.195);
    const glassGeo = new THREE.PlaneGeometry(0.32, 0.42);
    const FIRST_Z = -6.6;

    for (const s of [-1, 1]) {
      const fwdLen = Math.max(0.3, FIRST_Z - BAY_LEN * 0.5 - Z_FRONT);
      const fwdW = new THREE.Mesh(new THREE.BoxGeometry(0.09, BAY_H, fwdLen), wallMat);
      fwdW.position.set(s * HALF_W, 0.24, Z_FRONT + fwdLen * 0.5);
      g.add(fwdW);

      for (let r = 0; r < 9; r++) {
        const wz = FIRST_Z + r * BAY_LEN;
        const bay = new THREE.Group();
        bay.position.set(s * HALF_W, 0.24, wz);
        bay.rotation.y = s === 1 ? -Math.PI / 2 : Math.PI / 2;
        bay.add(new THREE.Mesh(wallGeo, wallMat));
        const bz = new THREE.Mesh(bezelGeo, binMat);
        bz.position.set(0, 0.04, 0.03);
        bay.add(bz);
        const gl = new THREE.Mesh(glassGeo, windowGlassMat);
        gl.position.set(0, 0.04, -0.02);
        gl.renderOrder = 12;
        bay.add(gl);
        g.add(bay);
      }

      const lastBack = FIRST_Z + 8 * BAY_LEN + BAY_LEN * 0.5;
      const aftLen = Math.max(0.3, Z_BACK - lastBack);
      const aftW = new THREE.Mesh(new THREE.BoxGeometry(0.09, BAY_H, aftLen), wallMat);
      aftW.position.set(s * HALF_W, 0.24, lastBack + aftLen * 0.5);
      g.add(aftW);
    }

    // 9 rows of compact 2-2 commuter seats (36 seats!)
    const seats: CabinSeatAnchor[] = [];
    for (let r = 0; r < 9; r++) {
      const rowNum = r + 1;
      const rz = FIRST_Z + r * BAY_LEN + 0.14;
      for (const side of [-1, 1] as const) {
        const letters = side === -1 ? ['A', 'B'] : ['C', 'D'];
        const xs = side === -1 ? [-0.88, -0.43] : [0.43, 0.88];
        letters.forEach((letter, idx) => {
          const sx = xs[idx];
          const id = `${rowNum}${letter}`;
          const seat = createPassengerSeatMesh(seatMats, { width: 0.39, backH: 0.58, seatY: 0.38 });
          seat.position.set(sx, FLOOR_Y, rz);
          if (id === '2D' || id === '6A') {
            seat.add(buildSeatedCabinPassenger(0x374151, 0x3b2f2f, 0xdca57c, 0.9));
          }
          g.add(seat);
          const isWindow = letter === 'A' || letter === 'D';
          seats.push({
            id,
            row: rowNum,
            letter,
            side,
            isWindow,
            deck: 1,
            deckLabel: 'Regional Cabin',
            x: sx,
            y: FLOOR_Y + 0.95,
            z: rz + 0.02,
            defaultYaw: isWindow ? (side === -1 ? 1.05 : -1.05) : 0,
          });
        });
      }
    }

    // Forward Cargo Bulkhead & Aft Boarding Airstair Door
    const fwdWall = new THREE.Mesh(new THREE.BoxGeometry(HALF_W * 2, 1.85, 0.14), wallMat);
    fwdWall.position.set(0, FLOOR_Y + 0.92, Z_FRONT);
    g.add(fwdWall);
    const atrPlaque = new THREE.Mesh(
      new THREE.PlaneGeometry(0.68, 0.25),
      new THREE.MeshBasicMaterial({ map: atrSignTex })
    );
    atrPlaque.position.set(0, FLOOR_Y + 1.36, Z_FRONT + 0.1);
    g.add(atrPlaque);

    const aftWall = new THREE.Mesh(new THREE.BoxGeometry(HALF_W * 2, 1.85, 0.14), wallMat);
    aftWall.position.set(0, FLOOR_Y + 0.92, Z_BACK);
    g.add(aftWall);
    const aftExit = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.12), sharedExitMat);
    aftExit.position.set(-0.6, FLOOR_Y + 1.45, Z_BACK - 0.1);
    aftExit.rotation.y = Math.PI;
    g.add(aftExit);

    const lights = [
      new THREE.PointLight(0xfefce8, 2.2, 10, 1.6),
      new THREE.PointLight(0xfefce8, 2.2, 10, 1.6),
    ];
    lights[0].position.set(0, CEIL_Y - 0.2, -4.2);
    lights[1].position.set(0, CEIL_Y - 0.2, 2.2);
    lights.forEach((l) => g.add(l));

    const setLighting = (mode: CabinLightingMode) => {
      puckLightMat.color.setHex(mode === 'night' ? 0x64748b : 0xfef9c3);
      lights.forEach((l) => {
        l.color.setHex(mode === 'sky' ? 0xecfeff : mode === 'warm' ? 0xfef3c7 : 0x94a3b8);
        l.intensity = mode === 'night' ? 1.0 : 2.3;
      });
    };

    return {
      group: g,
      meta: {
        aircraftId: 'atr72',
        title: 'ATR 72-600 · Regional Turboprop',
        subtitle: 'Compact 2-2 Commuter · High-Wing Ceiling Spar · Propeller View',
        seatConfigLabel: '2-2 Regional · 36 Seats',
        hasTwoFloors: false,
        decks: [
          {
            deck: 1,
            label: 'Regional Cabin',
            floorY: FLOOR_Y,
            eyeY: FLOOR_Y + 1.42,
            zMin: -7.5,
            zMax: 5.4,
            aislesX: [0],
            aisleHalfW: 0.18,
            entryX: 0,
            entryZ: 4.8, // ATR 72 boards from the rear!
          },
        ],
        seats,
      },
      setLighting,
      setSeatbelt: () => {},
    };
  };

  // ============================================================================
  // 6. HEART AEROSPACE ES-30 — TINY SCANDINAVIAN ELECTRIC BOUTIQUE CABIN (1-2 ASYMMETRIC!)
  // ============================================================================
  const buildEs30Cabin = (): BuiltCabinVariant => {
    const g = new THREE.Group();
    g.name = 'Cabin_ES30_Electric';

    // Exact ES-30 fuselage: radius = 1.02m (noticeably smaller than ATR 72!!), z = -6.2 .. +4.1
    const FLOOR_Y = -0.46;
    const HALF_W = 0.94;
    const CEIL_Y = 0.88;
    const Z_FRONT = -6.0;
    const Z_BACK = 4.0;
    const LEN = Z_BACK - Z_FRONT;
    const ZC = (Z_FRONT + Z_BACK) * 0.5;

    const birchTex = trackTex(createWoodGrainTexture('#e7d3b7', 'rgba(180,140,95,0.34)'));
    const ecoFloorTex = trackTex(createCarpetTexture('#334155', 'rgba(255,255,255,0.05)', 'rgba(16,185,129,0.36)', 8));
    const ecoSeatTex = trackTex(createFabricTexture('#64748b', 'rgba(110,231,183,0.38)'));

    const pearlWall = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.36, metalness: 0.05 });
    const birchMat = new THREE.MeshStandardMaterial({ map: birchTex, roughness: 0.44, metalness: 0.04 });
    const ecoLedMat = new THREE.MeshBasicMaterial({ color: 0x34d399 });
    const ecoCoveMat = new THREE.MeshStandardMaterial({
      color: 0xd1fae5,
      roughness: 0.32,
      emissive: new THREE.Color(0x10b981),
      emissiveIntensity: 0.6,
    });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.48, metalness: 0.28 });
    const metalMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.22, metalness: 0.82 });

    const seatMats: SeatStyleMats = {
      fabric: new THREE.MeshStandardMaterial({ map: ecoSeatTex, color: 0x94a3b8, roughness: 0.82 }),
      bolster: new THREE.MeshStandardMaterial({ color: 0x059669, roughness: 0.72 }),
      headrest: new THREE.MeshStandardMaterial({ color: 0xecfdf5, roughness: 0.84 }),
      shell: birchMat,
      trim: trimMat,
      metal: metalMat,
    };

    const subFloor = new THREE.Mesh(
      new THREE.BoxGeometry(HALF_W * 2, 0.07, LEN),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.88 })
    );
    subFloor.position.set(0, FLOOR_Y - 0.035, ZC);
    g.add(subFloor);

    // Offset aisle carpet for authentic 1-2 asymmetric seating (aisle sits at x = -0.18!)
    const AISLE_X = -0.18;
    const carpet = new THREE.Mesh(
      new THREE.PlaneGeometry(0.38, LEN - 0.5),
      new THREE.MeshStandardMaterial({ map: ecoFloorTex, roughness: 0.9 })
    );
    carpet.rotation.x = -Math.PI / 2;
    carpet.position.set(AISLE_X, FLOOR_Y + 0.008, ZC);
    g.add(carpet);

    // Scandinavian Birch & Glowing Zero-Emission Emerald Ceiling Spine
    const ceilSpine = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.05, LEN), ecoCoveMat);
    ceilSpine.position.set(0, CEIL_Y, ZC);
    g.add(ceilSpine);
    const centerEcoStrip = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.02, LEN - 0.6), ecoLedMat);
    centerEcoStrip.position.set(0, CEIL_Y - 0.03, ZC);
    g.add(centerEcoStrip);

    for (const s of [-1, 1]) {
      // Minimalist open Nordic birch shelf racks (ultra-lightweight electric aircraft!)
      const shelf = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.035, LEN - 1.6), birchMat);
      shelf.position.set(s * 0.66, CEIL_Y - 0.24, ZC);
      shelf.rotation.z = -s * 0.14;
      g.add(shelf);

      const lowerW = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.52, LEN), birchMat);
      lowerW.position.set(s * HALF_W, FLOOR_Y + 0.25, ZC);
      lowerW.rotation.z = -s * 0.14;
      g.add(lowerW);

      const upperW = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.36, LEN), pearlWall);
      upperW.position.set(s * (HALF_W - 0.06), CEIL_Y - 0.15, ZC);
      upperW.rotation.z = s * 0.26;
      g.add(upperW);

      const roofCap = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.06, LEN), pearlWall);
      roofCap.position.set(s * 0.42, CEIL_Y + 0.03, ZC);
      roofCap.rotation.z = -s * 0.12;
      g.add(roofCap);
    }

    // 8 Extra-Large Panoramic Boutique Windows (bright airy Scandinavian feel!)
    const BAY_LEN = 1.06;
    const BAY_H = 0.62;
    const wallGeo = createWindowWallBayGeometry(BAY_LEN, BAY_H, 0.16, 0.2, 0.01);
    const bezelGeo = createWindowBezelGeometry(0.16, 0.2);
    const glassGeo = new THREE.PlaneGeometry(0.34, 0.42);
    const FIRST_Z = -4.6;

    for (const s of [-1, 1]) {
      const fwdLen = Math.max(0.25, FIRST_Z - BAY_LEN * 0.5 - Z_FRONT);
      const fwdW = new THREE.Mesh(new THREE.BoxGeometry(0.07, BAY_H, fwdLen), pearlWall);
      fwdW.position.set(s * HALF_W, 0.16, Z_FRONT + fwdLen * 0.5);
      g.add(fwdW);

      for (let r = 0; r < 8; r++) {
        const wz = FIRST_Z + r * BAY_LEN;
        const bay = new THREE.Group();
        bay.position.set(s * HALF_W, 0.16, wz);
        bay.rotation.y = s === 1 ? -Math.PI / 2 : Math.PI / 2;
        bay.add(new THREE.Mesh(wallGeo, pearlWall));
        const bz = new THREE.Mesh(bezelGeo, birchMat);
        bz.position.set(0, 0.01, 0.028);
        bay.add(bz);
        const gl = new THREE.Mesh(glassGeo, windowGlassMat);
        gl.position.set(0, 0.01, -0.02);
        gl.renderOrder = 12;
        bay.add(gl);
        g.add(bay);
      }

      const lastBack = FIRST_Z + 7 * BAY_LEN + BAY_LEN * 0.5;
      const aftLen = Math.max(0.25, Z_BACK - lastBack);
      const aftW = new THREE.Mesh(new THREE.BoxGeometry(0.07, BAY_H, aftLen), pearlWall);
      aftW.position.set(s * HALF_W, 0.16, lastBack + aftLen * 0.5);
      g.add(aftW);
    }

    // 8 Rows of Authentic 1-2 Asymmetric Electric Boutique Seats (24 seats: solo A | aisle | B, C!)
    const seats: CabinSeatAnchor[] = [];
    const cols: Array<{ letter: string; x: number; side: -1 | 1; isWindow: boolean }> = [
      { letter: 'A', x: -0.62, side: -1, isWindow: true },
      { letter: 'B', x: 0.22, side: 1, isWindow: false },
      { letter: 'C', x: 0.62, side: 1, isWindow: true },
    ];

    for (let r = 0; r < 8; r++) {
      const rowNum = r + 1;
      const rz = FIRST_Z + r * BAY_LEN + 0.1;
      for (const col of cols) {
        const id = `${rowNum}${col.letter}`;
        const seat = createPassengerSeatMesh(seatMats, { width: 0.34, backH: 0.52, seatY: 0.34 });
        seat.position.set(col.x, FLOOR_Y, rz);
        if (id === '2A' || id === '5C') {
          seat.add(buildSeatedCabinPassenger(0x047857, 0x1e293b, 0xf1c7a6, 0.8));
        }
        g.add(seat);
        seats.push({
          id,
          row: rowNum,
          letter: col.letter,
          side: col.side,
          isWindow: col.isWindow,
          deck: 1,
          deckLabel: 'Electric Boutique',
          x: col.x,
          y: FLOOR_Y + 0.82,
          z: rz + 0.02,
          defaultYaw: col.isWindow ? (col.side === -1 ? 1.05 : -1.05) : 0,
        });
      }
    }

    // Birch Forward & Aft Bulkheads + Zero-Emission Electric Header Sign
    const fwdWall = new THREE.Mesh(new THREE.BoxGeometry(HALF_W * 2, 1.48, 0.12), birchMat);
    fwdWall.position.set(0, FLOOR_Y + 0.72, Z_FRONT);
    g.add(fwdWall);
    const evPlaque = new THREE.Mesh(
      new THREE.PlaneGeometry(0.62, 0.24),
      new THREE.MeshBasicMaterial({ map: electricSignTex })
    );
    evPlaque.position.set(0, FLOOR_Y + 1.04, Z_FRONT + 0.09);
    g.add(evPlaque);

    const aftWall = new THREE.Mesh(new THREE.BoxGeometry(HALF_W * 2, 1.48, 0.12), birchMat);
    aftWall.position.set(0, FLOOR_Y + 0.72, Z_BACK);
    g.add(aftWall);

    const lights = [
      new THREE.PointLight(0xd1fae5, 2.2, 8, 1.6),
      new THREE.PointLight(0xecfeff, 2.2, 8, 1.6),
    ];
    lights[0].position.set(0, CEIL_Y - 0.16, -2.8);
    lights[1].position.set(0, CEIL_Y - 0.16, 1.4);
    lights.forEach((l) => g.add(l));

    const setLighting = (mode: CabinLightingMode) => {
      ecoCoveMat.emissive.setHex(mode === 'sky' ? 0x10b981 : mode === 'warm' ? 0xf59e0b : 0x065f46);
      ecoLedMat.color.setHex(mode === 'sky' ? 0x34d399 : mode === 'warm' ? 0xfde68a : 0x10b981);
      lights.forEach((l) => {
        l.color.setHex(mode === 'sky' ? 0xd1fae5 : mode === 'warm' ? 0xfef3c7 : 0x34d399);
        l.intensity = mode === 'night' ? 1.1 : 2.3;
      });
    };

    return {
      group: g,
      meta: {
        aircraftId: 'es30',
        title: 'Heart Aerospace ES-30 · Electric Boutique',
        subtitle: 'Ultra-Compact 1-2 Scandinavian Birch · Zero-Emission LED Spine',
        seatConfigLabel: '1-2 Asymmetric Electric · 24 Seats',
        hasTwoFloors: false,
        decks: [
          {
            deck: 1,
            label: 'Electric Boutique',
            floorY: FLOOR_Y,
            eyeY: FLOOR_Y + 1.16,
            zMin: -5.2,
            zMax: 3.3,
            aislesX: [AISLE_X],
            aisleHalfW: 0.14,
            entryX: AISLE_X,
            entryZ: -4.9,
          },
        ],
        seats,
      },
      setLighting,
      setSeatbelt: () => {},
    };
  };

  // =========================================================================
  // 7. CESSNA 172 SKYHAWK — 4-SEAT TAN LEATHER GENERAL AVIATION CABIN
  // =========================================================================
  const buildC172Cabin = (): BuiltCabinVariant => {
    const g = new THREE.Group();
    const FLOOR_Y = -0.52;
    const CEIL_Y = 0.62;
    const HALF_W = 0.62;
    const Z_FRONT = -2.45;
    const Z_BACK = 0.45;
    const LEN = Z_BACK - Z_FRONT;
    const Z_MID = (Z_FRONT + Z_BACK) * 0.5;

    const tanCarpet = createCarpetTexture('#78350f', '#92400e', '#d97706', 4);
    const tanLeather = createFabricTexture('#b45309', '#fef3c7');
    texturesToDispose.push(tanCarpet, tanLeather);
    const seatMats: SeatStyleMats = {
      fabric: new THREE.MeshStandardMaterial({ map: tanLeather, roughness: 0.72 }),
      bolster: new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.65 }),
      headrest: new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.8 }),
      shell: new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.55 }),
      trim: new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.5 }),
      metal: new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.35, metalness: 0.7 }),
    };
    const panelMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.65 });
    const wallMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.75 });
    const glassMat = new THREE.MeshPhysicalMaterial({ color: 0xbfe3ff, transparent: true, opacity: 0.24, roughness: 0.08 });

    const floor = new THREE.Mesh(new THREE.BoxGeometry(HALF_W * 2, 0.08, LEN), new THREE.MeshStandardMaterial({ map: tanCarpet, roughness: 0.9 }));
    floor.position.set(0, FLOOR_Y, Z_MID);
    g.add(floor);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(HALF_W * 2, 0.08, LEN), wallMat);
    roof.position.set(0, CEIL_Y, Z_MID);
    g.add(roof);
    const aftWall = new THREE.Mesh(new THREE.BoxGeometry(HALF_W * 2, CEIL_Y - FLOOR_Y, 0.1), wallMat);
    aftWall.position.set(0, (FLOOR_Y + CEIL_Y) * 0.5, Z_BACK);
    g.add(aftWall);
    const dash = new THREE.Mesh(new THREE.BoxGeometry(HALF_W * 1.9, 0.42, 0.36), panelMat);
    dash.position.set(0, FLOOR_Y + 0.56, Z_FRONT + 0.22);
    g.add(dash);

    for (const s of [-1, 1] as const) {
      const lowerWall = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.52, LEN), wallMat);
      lowerWall.position.set(s * HALF_W, FLOOR_Y + 0.26, Z_MID);
      g.add(lowerWall);
      const win = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.46, LEN * 0.82), glassMat);
      win.position.set(s * HALF_W, FLOOR_Y + 0.74, Z_MID);
      g.add(win);
    }

    const seats: CabinSeatAnchor[] = [];
    const rows = [
      { row: 1, z: -1.45, label: 'Front Flight Deck' },
      { row: 2, z: -0.45, label: 'Rear Bench' },
    ];
    for (const r of rows) {
      for (const col of [
        { letter: 'A', x: -0.3, side: -1 as const },
        { letter: 'B', x: 0.3, side: 1 as const },
      ]) {
        const seat = createPassengerSeatMesh(seatMats, { width: 0.42, backH: 0.55, seatY: 0.26 });
        seat.position.set(col.x, FLOOR_Y, r.z);
        g.add(seat);
        seats.push({
          id: `${r.row}${col.letter}`,
          row: r.row,
          letter: col.letter,
          side: col.side,
          isWindow: true,
          deck: 1,
          deckLabel: 'Skyhawk 4-Seat Cabin',
          x: col.x,
          y: FLOOR_Y + 0.78,
          z: r.z + 0.04,
          defaultYaw: col.side === -1 ? 0.5 : -0.5,
        });
      }
    }

    const domeLight = new THREE.PointLight(0xfef3c7, 2.0, 5, 1.5);
    domeLight.position.set(0, CEIL_Y - 0.12, Z_MID);
    g.add(domeLight);

    return {
      group: g,
      meta: {
        aircraftId: 'c172',
        title: 'Cessna 172 Skyhawk · 4-Seat GA Cabin',
        subtitle: 'Warm Saddle-Tan Leather · Panoramic High-Wing Visibility',
        seatConfigLabel: '2+2 General Aviation · 4 Seats',
        hasTwoFloors: false,
        decks: [
          {
            deck: 1,
            label: 'Skyhawk Cabin',
            floorY: FLOOR_Y,
            eyeY: FLOOR_Y + 0.82,
            zMin: -1.8,
            zMax: 0.1,
            aislesX: [0],
            aisleHalfW: 0.12,
            entryX: 0,
            entryZ: -0.45,
          },
        ],
        seats,
      },
      setLighting: (mode) => {
        domeLight.color.setHex(mode === 'sky' ? 0xe0f2fe : mode === 'warm' ? 0xfef3c7 : 0xf59e0b);
        domeLight.intensity = mode === 'night' ? 0.85 : 2.1;
      },
      setSeatbelt: () => {},
    };
  };

  // =========================================================================
  // 8. BEECHCRAFT KING AIR 350 — EXECUTIVE MAHOGANY CLUB CABIN (8 SEATS)
  // =========================================================================
  const buildKingAir350Cabin = (): BuiltCabinVariant => {
    const g = new THREE.Group();
    const FLOOR_Y = -0.62;
    const CEIL_Y = 0.82;
    const HALF_W = 0.82;
    const Z_FRONT = -3.4;
    const Z_BACK = 2.6;
    const LEN = Z_BACK - Z_FRONT;
    const Z_MID = (Z_FRONT + Z_BACK) * 0.5;

    const walnutTex = createWoodGrainTexture('#451a03', '#78350f');
    const clubCarpet = createCarpetTexture('#1c1917', '#292524', '#d97706', 8);
    const creamLeather = createFabricTexture('#e7e5e4', '#a8a29e');
    texturesToDispose.push(walnutTex, clubCarpet, creamLeather);

    const woodMat = new THREE.MeshStandardMaterial({ map: walnutTex, roughness: 0.32, metalness: 0.08 });
    const wallMat = new THREE.MeshStandardMaterial({ color: 0xf5f5f4, roughness: 0.72 });
    const coveMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, emissive: 0xf59e0b, emissiveIntensity: 0.65 });
    const seatMats: SeatStyleMats = {
      fabric: new THREE.MeshStandardMaterial({ map: creamLeather, roughness: 0.58 }),
      bolster: new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.5 }),
      headrest: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7 }),
      shell: new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.4 }),
      trim: new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.45 }),
      metal: new THREE.MeshStandardMaterial({ color: 0xd4af37, roughness: 0.3, metalness: 0.75 }),
    };

    const floor = new THREE.Mesh(new THREE.BoxGeometry(HALF_W * 2, 0.08, LEN), new THREE.MeshStandardMaterial({ map: clubCarpet, roughness: 0.9 }));
    floor.position.set(0, FLOOR_Y, Z_MID);
    g.add(floor);
    const ceil = new THREE.Mesh(new THREE.BoxGeometry(HALF_W * 1.9, 0.08, LEN), wallMat);
    ceil.position.set(0, CEIL_Y, Z_MID);
    g.add(ceil);
    const ledStrip = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.03, LEN * 0.92), coveMat);
    ledStrip.position.set(0, CEIL_Y - 0.05, Z_MID);
    g.add(ledStrip);

    for (const s of [-1, 1] as const) {
      const dado = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.62, LEN), woodMat);
      dado.position.set(s * HALF_W, FLOOR_Y + 0.31, Z_MID);
      g.add(dado);
      const upper = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.82, LEN), wallMat);
      upper.position.set(s * HALF_W, FLOOR_Y + 1.03, Z_MID);
      g.add(upper);
      // Fold-out walnut executive club tables
      for (const tz of [-1.4, 0.95]) {
        const table = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.04, 0.68), woodMat);
        table.position.set(s * (HALF_W - 0.22), FLOOR_Y + 0.62, tz);
        g.add(table);
      }
    }

    const fwdBulk = new THREE.Mesh(new THREE.BoxGeometry(HALF_W * 2, CEIL_Y - FLOOR_Y, 0.1), woodMat);
    fwdBulk.position.set(0, (FLOOR_Y + CEIL_Y) * 0.5, Z_FRONT);
    g.add(fwdBulk);
    const aftBulk = new THREE.Mesh(new THREE.BoxGeometry(HALF_W * 2, CEIL_Y - FLOOR_Y, 0.1), woodMat);
    aftBulk.position.set(0, (FLOOR_Y + CEIL_Y) * 0.5, Z_BACK);
    g.add(aftBulk);

    const seats: CabinSeatAnchor[] = [];
    const rowZs = [-2.2, -0.65, 0.2, 1.7];
    rowZs.forEach((rz, idx) => {
      for (const col of [
        { letter: 'A', x: -0.48, side: -1 as const },
        { letter: 'B', x: 0.48, side: 1 as const },
      ]) {
        const seat = createPassengerSeatMesh(seatMats, { width: 0.44, backH: 0.6, seatY: 0.32 });
        seat.position.set(col.x, FLOOR_Y, rz);
        if (idx % 2 === 0) seat.rotation.y = Math.PI; // Club-facing executive seating!
        g.add(seat);
        seats.push({
          id: `${idx + 1}${col.letter}`,
          row: idx + 1,
          letter: col.letter,
          side: col.side,
          isWindow: true,
          deck: 1,
          deckLabel: 'Executive Club Cabin',
          x: col.x,
          y: FLOOR_Y + 0.88,
          z: rz,
          defaultYaw: col.side === -1 ? 1.05 : -1.05,
        });
      }
    });

    const lights = [
      new THREE.PointLight(0xfef3c7, 2.2, 7, 1.5),
      new THREE.PointLight(0xfef3c7, 2.2, 7, 1.5),
    ];
    lights[0].position.set(0, CEIL_Y - 0.14, -1.6);
    lights[1].position.set(0, CEIL_Y - 0.14, 1.0);
    lights.forEach((l) => g.add(l));

    return {
      group: g,
      meta: {
        aircraftId: 'kingair350',
        title: 'Beechcraft King Air 350i · Executive Club Cabin',
        subtitle: 'Burled Walnut Tables · Double Club Cream-Leather Armchairs',
        seatConfigLabel: '1-1 Double Club · 8 Executive Seats',
        hasTwoFloors: false,
        decks: [
          {
            deck: 1,
            label: 'Executive Club',
            floorY: FLOOR_Y,
            eyeY: FLOOR_Y + 1.15,
            zMin: -2.9,
            zMax: 2.2,
            aislesX: [0],
            aisleHalfW: 0.16,
            entryX: 0,
            entryZ: -2.6,
          },
        ],
        seats,
      },
      setLighting: (mode) => {
        coveMat.emissive.setHex(mode === 'sky' ? 0x38bdf8 : mode === 'warm' ? 0xf59e0b : 0x78350f);
        lights.forEach((l) => {
          l.color.setHex(mode === 'sky' ? 0xe0f2fe : mode === 'warm' ? 0xfef3c7 : 0xf59e0b);
          l.intensity = mode === 'night' ? 1.0 : 2.2;
        });
      },
      setSeatbelt: () => {},
    };
  };

  // =========================================================================
  // 9. LEARJET 45XR — LUXURY PRIVATE JET CABIN (CREAM LEATHER + GOLD TRIM)
  // =========================================================================
  const buildLearjet45Cabin = (): BuiltCabinVariant => {
    const g = new THREE.Group();
    const FLOOR_Y = -0.58;
    const CEIL_Y = 0.84;
    const HALF_W = 0.8;
    const Z_FRONT = -4.2;
    const Z_BACK = 2.8;
    const LEN = Z_BACK - Z_FRONT;
    const Z_MID = (Z_FRONT + Z_BACK) * 0.5;

    const luxCarpet = createCarpetTexture('#0f172a', '#1e293b', '#f59e0b', 9);
    const ivoryLeather = createFabricTexture('#fafaf9', '#d6d3d1');
    const teakWood = createWoodGrainTexture('#7c2d12', '#431407');
    texturesToDispose.push(luxCarpet, ivoryLeather, teakWood);

    const teakMat = new THREE.MeshStandardMaterial({ map: teakWood, roughness: 0.25, metalness: 0.12 });
    const suedeMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.78 });
    const coveMat = new THREE.MeshStandardMaterial({ color: 0xfef9c3, emissive: 0xfbbf24, emissiveIntensity: 0.7 });
    const seatMats: SeatStyleMats = {
      fabric: new THREE.MeshStandardMaterial({ map: ivoryLeather, roughness: 0.45 }),
      bolster: new THREE.MeshStandardMaterial({ color: 0xd4af37, roughness: 0.38 }),
      headrest: new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.6 }),
      shell: new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.4 }),
      trim: new THREE.MeshStandardMaterial({ color: 0xd4af37, roughness: 0.28, metalness: 0.75 }),
      metal: new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.25, metalness: 0.8 }),
    };

    const floor = new THREE.Mesh(new THREE.BoxGeometry(HALF_W * 2, 0.08, LEN), new THREE.MeshStandardMaterial({ map: luxCarpet, roughness: 0.9 }));
    floor.position.set(0, FLOOR_Y, Z_MID);
    g.add(floor);
    const ceil = new THREE.Mesh(new THREE.BoxGeometry(HALF_W * 1.9, 0.08, LEN), suedeMat);
    ceil.position.set(0, CEIL_Y, Z_MID);
    g.add(ceil);
    const led = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.025, LEN * 0.94), coveMat);
    led.position.set(0, CEIL_Y - 0.04, Z_MID);
    g.add(led);

    for (const s of [-1, 1] as const) {
      const sidePanel = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.58, LEN), teakMat);
      sidePanel.position.set(s * HALF_W, FLOOR_Y + 0.3, Z_MID);
      g.add(sidePanel);
      const upper = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.84, LEN), suedeMat);
      upper.position.set(s * HALF_W, FLOOR_Y + 1.02, Z_MID);
      g.add(upper);
    }

    const fwdWall = new THREE.Mesh(new THREE.BoxGeometry(HALF_W * 2, CEIL_Y - FLOOR_Y, 0.1), teakMat);
    fwdWall.position.set(0, (FLOOR_Y + CEIL_Y) * 0.5, Z_FRONT);
    g.add(fwdWall);
    const aftWall = new THREE.Mesh(new THREE.BoxGeometry(HALF_W * 2, CEIL_Y - FLOOR_Y, 0.1), teakMat);
    aftWall.position.set(0, (FLOOR_Y + CEIL_Y) * 0.5, Z_BACK);
    g.add(aftWall);

    const seats: CabinSeatAnchor[] = [];
    const rowZs = [-2.9, -1.25, 0.4, 1.95];
    rowZs.forEach((rz, idx) => {
      for (const col of [
        { letter: 'A', x: -0.47, side: -1 as const },
        { letter: 'B', x: 0.47, side: 1 as const },
      ]) {
        const seat = createPassengerSeatMesh(seatMats, { width: 0.44, backH: 0.62, seatY: 0.34 });
        seat.position.set(col.x, FLOOR_Y, rz);
        if (idx % 2 === 0) seat.rotation.y = Math.PI;
        g.add(seat);
        seats.push({
          id: `${idx + 1}${col.letter}`,
          row: idx + 1,
          letter: col.letter,
          side: col.side,
          isWindow: true,
          deck: 1,
          deckLabel: 'VIP Business Jet Cabin',
          x: col.x,
          y: FLOOR_Y + 0.88,
          z: rz,
          defaultYaw: col.side === -1 ? 1.1 : -1.1,
        });
      }
    });

    const lights = [
      new THREE.PointLight(0xfef9c3, 2.3, 8, 1.5),
      new THREE.PointLight(0xfef9c3, 2.3, 8, 1.5),
    ];
    lights[0].position.set(0, CEIL_Y - 0.14, -1.9);
    lights[1].position.set(0, CEIL_Y - 0.14, 1.2);
    lights.forEach((l) => g.add(l));

    return {
      group: g,
      meta: {
        aircraftId: 'learjet45',
        title: 'Learjet 45XR · Private VIP Jet Suite',
        subtitle: 'Ivory Leather Captains Chairs · Gloss Teak & Brushed Gold Trim',
        seatConfigLabel: '1-1 VIP Private Jet · 8 Luxury Seats',
        hasTwoFloors: false,
        decks: [
          {
            deck: 1,
            label: 'VIP Jet Cabin',
            floorY: FLOOR_Y,
            eyeY: FLOOR_Y + 1.15,
            zMin: -3.7,
            zMax: 2.3,
            aislesX: [0],
            aisleHalfW: 0.16,
            entryX: 0,
            entryZ: -3.4,
          },
        ],
        seats,
      },
      setLighting: (mode) => {
        coveMat.emissive.setHex(mode === 'sky' ? 0x38bdf8 : mode === 'warm' ? 0xfbbf24 : 0x6366f1);
        lights.forEach((l) => {
          l.color.setHex(mode === 'sky' ? 0xe0f2fe : mode === 'warm' ? 0xfef3c7 : 0x818cf8);
          l.intensity = mode === 'night' ? 1.05 : 2.3;
        });
      },
      setSeatbelt: () => {},
    };
  };

  // =========================================================================
  // 10. BOEING 737-700 NG — COMPACT 10-ROW 3-3 COMMERCIAL CABIN
  // =========================================================================
  const buildB737700Cabin = (): BuiltCabinVariant => {
    const base = buildB738Cabin();
    base.group.scale.set(1.0, 1.0, 0.84);
    base.meta.aircraftId = 'b737_700';
    base.meta.title = 'Boeing 737-700 NG · Classic Commercial Cabin';
    base.meta.subtitle = 'Compact 3-3 Single-Aisle Boeing NG Interior';
    base.meta.seatConfigLabel = '3-3 Narrowbody NG · 149-Pax Config';
    return base;
  };

  // =========================================================================
  // 11. BOEING 737 MAX 8 — MODERN BOEING SKY LED VAULTED CABIN
  // =========================================================================
  const buildB737Max8Cabin = (): BuiltCabinVariant => {
    const base = buildB738Cabin();
    base.meta.aircraftId = 'b737_max8';
    base.meta.title = 'Boeing 737 MAX 8 · Boeing Sky Interior';
    base.meta.subtitle = 'Sculpted Blue-LED Sky Ceiling Cove · Slimline MAX Seats';
    base.meta.seatConfigLabel = '3-3 Boeing Sky Interior · 178-Pax Config';
    const skyLight = new THREE.PointLight(0x38bdf8, 2.2, 22, 1.4);
    skyLight.position.set(0, 1.48, -2.0);
    base.group.add(skyLight);
    return base;
  };

  // =========================================================================
  // 12. BOEING 787-9 DREAMLINER — WIDEBODY 3-3-3 TWIN-AISLE CABIN
  // =========================================================================
  const buildB787Cabin = (): BuiltCabinVariant => {
    const g = new THREE.Group();
    const FLOOR_Y = -0.68;
    const CEIL_Y = 2.05;
    const HALF_W = 2.62;
    const Z_FRONT = -14.5;
    const Z_BACK = 11.5;
    const LEN = Z_BACK - Z_FRONT;
    const Z_MID = (Z_FRONT + Z_BACK) * 0.5;

    const dreamCarpet = createCarpetTexture('#0f172a', '#1e3a8a', '#38bdf8', 18);
    const dreamFabric = createFabricTexture('#1e3a8a', '#38bdf8');
    texturesToDispose.push(dreamCarpet, dreamFabric);

    const wallMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.55 });
    const skyArchMat = new THREE.MeshStandardMaterial({
      color: 0xe0f2fe,
      emissive: 0x0284c7,
      emissiveIntensity: 0.65,
      roughness: 0.4,
    });
    const electroGlassMat = new THREE.MeshPhysicalMaterial({
      color: 0x0ea5e9,
      transparent: true,
      opacity: 0.34,
      roughness: 0.08,
    });
    const seatMats: SeatStyleMats = {
      fabric: new THREE.MeshStandardMaterial({ map: dreamFabric, roughness: 0.72 }),
      bolster: new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.6 }),
      headrest: new THREE.MeshStandardMaterial({ color: 0xe0f2fe, roughness: 0.78 }),
      shell: new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.42, metalness: 0.35 }),
      trim: new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.4 }),
      metal: new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.3, metalness: 0.7 }),
    };

    const floor = new THREE.Mesh(new THREE.BoxGeometry(HALF_W * 2, 0.1, LEN), new THREE.MeshStandardMaterial({ map: dreamCarpet, roughness: 0.9 }));
    floor.position.set(0, FLOOR_Y, Z_MID);
    g.add(floor);

    // Vaulted 787 Dreamliner Sky-LED Ceiling Arch!
    const archGeo = new THREE.CylinderGeometry(HALF_W, HALF_W, LEN, 24, 1, true, -Math.PI * 0.46, Math.PI * 0.92);
    archGeo.rotateX(Math.PI / 2);
    archGeo.scale(1.0, 0.52, 1.0);
    const archMesh = new THREE.Mesh(archGeo, skyArchMat);
    archMesh.material.side = THREE.BackSide;
    archMesh.position.set(0, CEIL_Y - 1.15, Z_MID);
    g.add(archMesh);

    for (const s of [-1, 1] as const) {
      const sideW = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.4, LEN), wallMat);
      sideW.position.set(s * HALF_W, FLOOR_Y + 1.2, Z_MID);
      g.add(sideW);

      // Oversized 787 Dreamliner Electrochromic Dimmable Windows!
      for (let w = 0; w < 14; w++) {
        const wz = Z_FRONT + 2.2 + w * 1.65;
        const win = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.56, 0.38), electroGlassMat);
        win.position.set(s * (HALF_W - 0.07), FLOOR_Y + 1.12, wz);
        g.add(win);
      }

      // Twin-Aisle Center + Outboard Overhead Bins
      const obBin = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.46, LEN * 0.9), wallMat);
      obBin.position.set(s * (HALF_W - 0.42), CEIL_Y - 0.42, Z_MID);
      g.add(obBin);
    }
    const centerBin = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.44, LEN * 0.88), wallMat);
    centerBin.position.set(0, CEIL_Y - 0.36, Z_MID);
    g.add(centerBin);

    const fwdBulk = new THREE.Mesh(new THREE.BoxGeometry(HALF_W * 2, CEIL_Y - FLOOR_Y, 0.14), wallMat);
    fwdBulk.position.set(0, (FLOOR_Y + CEIL_Y) * 0.5, Z_FRONT);
    g.add(fwdBulk);
    const aftBulk = new THREE.Mesh(new THREE.BoxGeometry(HALF_W * 2, CEIL_Y - FLOOR_Y, 0.14), wallMat);
    aftBulk.position.set(0, (FLOOR_Y + CEIL_Y) * 0.5, Z_BACK);
    g.add(aftBulk);

    // 10 Rows of Twin-Aisle 3-3-3 Widebody Dreamliner Seating (A,B,C | aisle | D,E,F | aisle | G,H,J)
    const seats: CabinSeatAnchor[] = [];
    const cols: Array<{ letter: string; x: number; side: -1 | 0 | 1; isWindow: boolean }> = [
      { letter: 'A', x: -2.2, side: -1, isWindow: true },
      { letter: 'B', x: -1.78, side: -1, isWindow: false },
      { letter: 'C', x: -1.36, side: -1, isWindow: false },
      { letter: 'D', x: -0.44, side: 0, isWindow: false },
      { letter: 'E', x: 0.0, side: 0, isWindow: false },
      { letter: 'F', x: 0.44, side: 0, isWindow: false },
      { letter: 'G', x: 1.36, side: 1, isWindow: false },
      { letter: 'H', x: 1.78, side: 1, isWindow: false },
      { letter: 'J', x: 2.2, side: 1, isWindow: true },
    ];

    for (let r = 0; r < 10; r++) {
      const rz = Z_FRONT + 2.4 + r * 2.1;
      for (const col of cols) {
        const seat = createPassengerSeatMesh(seatMats, { width: 0.38, backH: 0.68, seatY: 0.36 });
        seat.position.set(col.x, FLOOR_Y, rz);
        g.add(seat);
        seats.push({
          id: `${r + 1}${col.letter}`,
          row: r + 1,
          letter: col.letter,
          side: col.side,
          isWindow: col.isWindow,
          deck: 1,
          deckLabel: 'Dreamliner Widebody 3-3-3',
          x: col.x,
          y: FLOOR_Y + 0.92,
          z: rz + 0.04,
          defaultYaw: col.isWindow ? (col.side === -1 ? 1.1 : -1.1) : 0,
        });
      }
    }

    const lights = [
      new THREE.PointLight(0x7dd3fc, 2.6, 16, 1.4),
      new THREE.PointLight(0xbae6fd, 2.6, 16, 1.4),
      new THREE.PointLight(0x7dd3fc, 2.6, 16, 1.4),
    ];
    lights[0].position.set(0, CEIL_Y - 0.25, -8.5);
    lights[1].position.set(0, CEIL_Y - 0.25, -1.5);
    lights[2].position.set(0, CEIL_Y - 0.25, 6.0);
    lights.forEach((l) => g.add(l));

    return {
      group: g,
      meta: {
        aircraftId: 'b787_9',
        title: 'Boeing 787-9 Dreamliner · Twin-Aisle Widebody',
        subtitle: '3-3-3 Widebody Layout · Electrochromic Windows · Vaulted Sky-LED Arch',
        seatConfigLabel: '3-3-3 Twin-Aisle Widebody · 90 Demo Seats',
        hasTwoFloors: false,
        decks: [
          {
            deck: 1,
            label: 'Dreamliner Widebody',
            floorY: FLOOR_Y,
            eyeY: FLOOR_Y + 1.42,
            zMin: Z_FRONT + 1.0,
            zMax: Z_BACK - 1.0,
            aislesX: [-0.9, 0.9],
            aisleHalfW: 0.24,
            entryX: -0.9,
            entryZ: Z_FRONT + 1.4,
          },
        ],
        seats,
      },
      setLighting: (mode) => {
        skyArchMat.emissive.setHex(mode === 'sky' ? 0x0284c7 : mode === 'warm' ? 0xd97706 : 0x312e81);
        electroGlassMat.opacity = mode === 'night' ? 0.72 : 0.3;
        lights.forEach((l) => {
          l.color.setHex(mode === 'sky' ? 0x7dd3fc : mode === 'warm' ? 0xfef3c7 : 0x6366f1);
          l.intensity = mode === 'night' ? 1.2 : 2.6;
        });
      },
      setSeatbelt: () => {},
    };
  };

  const buildCyberFlyCabin = (): BuiltCabinVariant => {
    const g = new THREE.Group();
    const FLOOR_Y = -0.82;
    const floorMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.72 });
    const wallMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.45, metalness: 0.55 });
    const seatMat = new THREE.MeshStandardMaterial({ color: '#181c24', roughness: 0.62 });
    const neonMat = new THREE.MeshStandardMaterial({
      color: '#22d3ee',
      emissive: new THREE.Color('#06b6d4'),
      emissiveIntensity: 1.8,
    });
    const floor = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.08, 3.4), floorMat);
    floor.position.set(0, FLOOR_Y, 0);
    g.add(floor);
    for (const s of [-1, 1]) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 3.1), neonMat);
      strip.position.set(s * 0.9, FLOOR_Y + 0.95, 0);
      g.add(strip);
      const sidePanel = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.72, 3.2), wallMat);
      sidePanel.position.set(s * 0.96, FLOOR_Y + 0.4, 0);
      g.add(sidePanel);
    }
    const dash = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.36, 0.48), wallMat);
    dash.position.set(0, FLOOR_Y + 0.56, -1.35);
    g.add(dash);
    const screen = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.3, 0.04), neonMat);
    screen.position.set(0, FLOOR_Y + 0.72, -1.08);
    g.add(screen);
    const seats: CabinSeatAnchor[] = [];
    const seatDefs = [
      { id: '1A', row: 1, letter: 'A', side: -1 as const, x: -0.46, z: -0.45 },
      { id: '1B', row: 1, letter: 'B', side: 1 as const, x: 0.46, z: -0.45 },
      { id: '2A', row: 2, letter: 'A', side: -1 as const, x: -0.52, z: 0.65 },
      { id: '2B', row: 2, letter: 'B', side: 0 as const, x: 0, z: 0.65 },
      { id: '2C', row: 2, letter: 'C', side: 1 as const, x: 0.52, z: 0.65 },
    ];
    for (const sd of seatDefs) {
      const seatMesh = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.68, 0.48), seatMat);
      seatMesh.position.set(sd.x, FLOOR_Y + 0.38, sd.z);
      g.add(seatMesh);
      seats.push({
        id: sd.id,
        row: sd.row,
        letter: sd.letter,
        side: sd.side,
        isWindow: sd.side !== 0,
        deck: 1,
        deckLabel: 'CyberFly Glass Cabin',
        x: sd.x,
        y: FLOOR_Y + 1.02,
        z: sd.z,
        defaultYaw: 0,
      });
    }
    const cabLight = new THREE.PointLight('#38bdf8', 2.2, 8);
    cabLight.position.set(0, FLOOR_Y + 1.05, 0);
    g.add(cabLight);
    return {
      group: g,
      meta: {
        aircraftId: 'cyberfly',
        title: 'THE CYBERFLY · Glass-Roof Aero Cabin',
        subtitle: '5-Seat Stainless Exoskeleton Road-Air Interior',
        seatConfigLabel: '2+3 Cyber Sport',
        hasTwoFloors: false,
        decks: [
          {
            deck: 1,
            label: 'CyberFly Cabin',
            floorY: FLOOR_Y,
            eyeY: FLOOR_Y + 1.02,
            zMin: -1.1,
            zMax: 1.1,
            aislesX: [0],
            aisleHalfW: 0.28,
            entryX: 0,
            entryZ: 0.1,
          },
        ],
        seats,
      },
      setLighting: (mode) => {
        neonMat.emissive.setHex(mode === 'sky' ? 0x06b6d4 : mode === 'warm' ? 0xf59e0b : 0x6366f1);
        cabLight.color.setHex(mode === 'sky' ? 0x38bdf8 : mode === 'warm' ? 0xfde68a : 0x818cf8);
        cabLight.intensity = mode === 'night' ? 1.1 : 2.2;
      },
      setSeatbelt: () => {},
    };
  };

  // Build all 13 distinct aircraft cabins once and toggle visibility cleanly on aircraft swap!
  const variants: Record<CoreAircraftId, BuiltCabinVariant> = {
    c172: buildC172Cabin(),
    atr72: buildAtr72Cabin(),
    es30: buildEs30Cabin(),
    kingair350: buildKingAir350Cabin(),
    learjet45: buildLearjet45Cabin(),
    a320: buildA320Cabin(),
    b737_700: buildB737700Cabin(),
    b738: buildB738Cabin(),
    b737_max8: buildB737Max8Cabin(),
    b787_9: buildB787Cabin(),
    a380: buildA380DoubleDeckCabin(),
    concorde: buildConcordeCabin(),
    cyberfly: buildCyberFlyCabin(),
  };

  // Universal Interior Amenities Pass: upgrade walkable cabins (including all 50 extra aircraft)
  // with crisp forward/aft lavatory modules, illuminated VACANT signs, baggage racks & 3D suitcases!
  const bagPalette = [0x1e3a5f, 0x3b82b6, 0x334155, 0x991b1b, 0x0f766e, 0xd97706];
  const amenityWallMat = new THREE.MeshStandardMaterial({ color: 0xe6ecf2, roughness: 0.55 });
  const amenityDoorMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.48 });
  const amenityMetalMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.28, metalness: 0.78 });
  const amenityRackMat = new THREE.MeshStandardMaterial({ color: 0x263140, roughness: 0.65, metalness: 0.4 });
  const amenityCockpitGlowMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
  const amenityLavPlacardMat = new THREE.MeshBasicMaterial({ map: lavSignTex });

  const addAmenitiesToVariant = (id: CoreAircraftId, v: BuiltCabinVariant) => {
    if (id === 'cyberfly' || id === 'c172') return;
    const deck = v.meta.decks[0];
    if (!deck) return;
    const isSmall = id === 'es30' || id === 'kingair350' || id === 'learjet45';
    const aisleHalf = Math.max(0.28, deck.aisleHalfW);
    const floorY = deck.floorY;
    const h = isSmall ? 1.52 : 1.98;
    const wSide = isSmall ? 0.62 : 0.92;
    const depth = isSmall ? 0.78 : 1.08;

    const addLav = (x: number, z: number, faceDir: 1 | -1) => {
      const lg = new THREE.Group();
      lg.position.set(x, floorY + h * 0.5, z);
      const box = new THREE.Mesh(new THREE.BoxGeometry(wSide, h, depth), amenityWallMat);
      lg.add(box);
      const door = new THREE.Mesh(new THREE.BoxGeometry(0.05, h * 0.84, depth * 0.64), amenityDoorMat);
      door.position.set(faceDir * (wSide * 0.5 + 0.015), -h * 0.04, 0);
      lg.add(door);
      const handle = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.14, 0.04), amenityMetalMat);
      handle.position.set(faceDir * (wSide * 0.5 + 0.045), -h * 0.05, depth * 0.16);
      lg.add(handle);
      const placard = new THREE.Mesh(new THREE.PlaneGeometry(0.28, 0.12), amenityLavPlacardMat);
      placard.position.set(faceDir * (wSide * 0.5 + 0.045), h * 0.3, 0);
      placard.rotation.y = faceDir > 0 ? Math.PI / 2 : -Math.PI / 2;
      lg.add(placard);
      v.group.add(lg);
    };

    const addLuggageRack = (x: number, z: number) => {
      const rg = new THREE.Group();
      rg.position.set(x, floorY + 0.05, z);
      const rw = isSmall ? 0.68 : 0.98;
      const rd = isSmall ? 0.64 : 0.92;
      rg.add(new THREE.Mesh(new THREE.BoxGeometry(rw, 0.06, rd), amenityRackMat));
      const mid = new THREE.Mesh(new THREE.BoxGeometry(rw, 0.05, rd), amenityRackMat);
      mid.position.y = 0.58;
      rg.add(mid);
      for (const px of [-rw * 0.45, rw * 0.45]) {
        for (const pz of [-rd * 0.45, rd * 0.45]) {
          const post = new THREE.Mesh(new THREE.BoxGeometry(0.04, 1.18, 0.04), amenityMetalMat);
          post.position.set(px, 0.59, pz);
          rg.add(post);
        }
      }
      for (let row = 0; row < 2; row++) {
        for (let b = 0; b < 2; b++) {
          const bagMat = new THREE.MeshStandardMaterial({
            color: bagPalette[(row * 2 + b + id.length) % bagPalette.length],
            roughness: 0.58,
            metalness: 0.18,
          });
          const bag = new THREE.Mesh(new THREE.BoxGeometry(rw * 0.4, 0.36, rd * 0.54), bagMat);
          bag.position.set((b === 0 ? -1 : 1) * rw * 0.22, row === 0 ? 0.21 : 0.79, 0);
          rg.add(bag);
        }
      }
      v.group.add(rg);
    };

    // Forward lavatory module + cockpit door indicator light
    const outerX = Math.max(aisleHalf + wSide * 0.5 + 0.22, Math.abs(deck.aislesX[0]) + wSide * 0.5 + 0.24);
    addLav(-outerX, deck.zMin + 0.35, 1);

    const doorPanel = new THREE.Mesh(new THREE.BoxGeometry(0.76, h * 0.88, 0.06), amenityDoorMat);
    doorPanel.position.set(0, floorY + h * 0.44, deck.zMin - 0.55);
    v.group.add(doorPanel);
    const doorGlow = new THREE.Mesh(new THREE.PlaneGeometry(0.18, 0.08), amenityCockpitGlowMat);
    doorGlow.position.set(0, floorY + h * 0.66, deck.zMin - 0.515);
    v.group.add(doorGlow);

    // Aft lavatory module & stocked baggage rack on opposite side
    addLav(outerX, deck.zMax - 0.25, -1);
    addLuggageRack(-outerX, deck.zMax - 0.25);
  };

  (Object.keys(variants) as CoreAircraftId[]).forEach((id) => {
    addAmenitiesToVariant(id, variants[id]);
    variants[id].group.visible = id === 'b738';
    rootGroup.add(variants[id].group);
  });

  let activeId: CoreAircraftId = 'b738';
  let activeLighting: CabinLightingMode = 'sky';

  const assembly: AircraftCabinAssembly = {
    group: rootGroup,
    seats: variants.b738.meta.seats,
    getLayoutMeta(id?: AircraftId) {
      const coreId = id ? resolveCoreAircraftId(id) : activeId;
      return variants[coreId].meta;
    },
    setAircraftVariant(id: AircraftId) {
      const coreId = resolveCoreAircraftId(id);
      activeId = coreId;
      (Object.keys(variants) as CoreAircraftId[]).forEach((k) => {
        variants[k].group.visible = k === coreId;
      });
      assembly.seats = variants[coreId].meta.seats;
      variants[coreId].setLighting(activeLighting);
    },
    setLightingMode(mode: CabinLightingMode) {
      activeLighting = mode;
      variants[activeId].setLighting(mode);
    },
    setSeatbeltSign(on: boolean) {
      sharedSeatbeltMat.map = on ? seatbeltOnTex : seatbeltOffTex;
      sharedSeatbeltMat.needsUpdate = true;
    },
    updateFlightTelemetry(iasKt: number, mach: number, altFt: number) {
      if (activeId === 'concorde') {
        drawMachBoard(iasKt, mach, altFt);
      }
    },
    dispose() {
      texturesToDispose.forEach((t) => t.dispose());
      rootGroup.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          (obj as THREE.Mesh).geometry.dispose();
          const m = (obj as THREE.Mesh).material;
          if (Array.isArray(m)) m.forEach((mat) => mat.dispose());
          else m.dispose();
        }
      });
    },
  };

  return assembly;
}
