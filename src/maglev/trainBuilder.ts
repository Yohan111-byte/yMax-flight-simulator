import * as THREE from 'three';
import { HeadlightMode, TelemetrySnapshot, TrainSpec } from './types';
import { getTrainDesignSpec, TrainDesignSpec } from './trainDesigns';

export interface CockpitInstrumentRig {
  update: (telemetry: TelemetrySnapshot, train: TrainSpec, routeName: string) => void;
  dispose: () => void;
}

export interface TrainSeatAnchor {
  id: string;
  row: number;
  side: -1 | 1; // -1 = right window, +1 = left window
  isWindow: boolean;
  localPos: THREE.Vector3; // local to leadCar
  defaultYaw: number;
}

export type TrainCabinLightingMode = 'day' | 'warm' | 'night';

export interface TrainBuildOptions {
  destinationLabel?: string;
  lineBadge?: string;
  customHeadsign?: string;
  customAccentColor?: string;
  customCarCount?: number;
  fastMode?: boolean;
}

export interface BuiltMaglevConsist {
  root: THREE.Group;
  cars: THREE.Group[];
  carOffsetsM: number[];
  cockpitGroup: THREE.Group;
  passengerCabinGroup: THREE.Group;
  aiDriverGroup: THREE.Group;
  cockpitEyeLocal: THREE.Vector3;
  passengerSeatLocal: THREE.Vector3;
  passengerSeats: TrainSeatAnchor[];
  passengerAisleBoundsZ: [number, number];
  setCabinLighting: (mode: TrainCabinLightingMode) => void;
  setDoorsOpen: (openFraction: number) => void;
  setWiperAngle: (angleRad: number) => void;
  setPantographHeight: (raiseFraction: number) => void;
  setHeadlights: (mode: HeadlightMode) => void;
  setCabLight: (on: boolean) => void;
  throttleLever: THREE.Object3D;
  brakeLever: THREE.Object3D;
  warningLightMat: THREE.MeshStandardMaterial;
  levitationGlowMat: THREE.MeshStandardMaterial;
  instruments: CockpitInstrumentRig;
  dispose: () => void;
}

/** Exact world Y where overhead catenary contact wire runs — all raised pantographs contact this height cleanly! */
export const CATENARY_CONTACT_Y = 4.95;

type SoundTransitLineNum = '1' | '2' | '3' | '4';

function getSoundTransitLineNum(trainId: TrainSpec['id']): SoundTransitLineNum | null {
  if (trainId === 'link_line_1') return '1';
  if (trainId === 'link_line_2') return '2';
  if (trainId === 'link_line_3') return '3';
  if (trainId === 'link_line_4') return '4';
  return null;
}

function getNycSubwayBullet(trainId: TrainSpec['id']): string | null {
  if (!trainId.startsWith('nyc_')) return null;
  return trainId.slice(4).toUpperCase();
}

function isTrimetTrain(trainId: TrainSpec['id']): boolean {
  return trainId.startsWith('trimet_');
}

function getTrimetBadge(trainId: TrainSpec['id']): string {
  const map: Record<string, string> = {
    trimet_blue: 'MAX BLUE',
    trimet_red: 'MAX RED',
    trimet_green: 'MAX GREEN',
    trimet_yellow: 'MAX YELLOW',
    trimet_orange: 'MAX ORANGE',
    trimet_type6: 'TYPE 6',
    trimet_type5: 'TYPE 5',
    trimet_wes: 'WES RAIL',
    trimet_streetcar: 'STREETCAR',
    trimet_fx_express: 'FX EXPRESS',
  };
  return map[trainId] || 'MAX';
}

function getSoundTransitPalette(lineNum: SoundTransitLineNum, accentOverride?: string) {
  const map: Record<
    SoundTransitLineNum,
    {
      brand: string;
      bumper: string;
      waveLight: string;
      waveMid: string;
      waveDeep: string;
      rail: string;
      circle: string;
      carNum: string;
      routeTag: string;
    }
  > = {
    '1': {
      brand: '#15803d',
      bumper: '#14532d',
      waveLight: accentOverride || '#4ade80',
      waveMid: '#16a34a',
      waveDeep: '#14532d',
      rail: '#052e16',
      circle: '#16a34a',
      carNum: '214A',
      routeTag: 'LINK 1 LINE · LYNNWOOD–ANGLE LAKE',
    },
    '2': {
      brand: '#0b4784',
      bumper: '#0b4784',
      waveLight: accentOverride || '#2dd4bf',
      waveMid: '#0d9488',
      waveDeep: '#0b4784',
      rail: '#072f59',
      circle: '#0284c7',
      carNum: '237B',
      routeTag: 'LINK 2 LINE · SEATTLE–REDMOND',
    },
    '3': {
      brand: '#9d174d',
      bumper: '#831843',
      waveLight: accentOverride || '#f472b6',
      waveMid: '#db2777',
      waveDeep: '#831843',
      rail: '#500724',
      circle: '#e11d74',
      carNum: '308A',
      routeTag: 'LINK 3 LINE · EVERETT–WEST SEATTLE',
    },
    '4': {
      brand: '#5b21b6',
      bumper: '#4c1d95',
      waveLight: accentOverride || '#c084fc',
      waveMid: '#7c3aed',
      waveDeep: '#4c1d95',
      rail: '#2e1065',
      circle: '#7c3aed',
      carNum: '419B',
      routeTag: 'LINK 4 LINE · ISSAQUAH–KIRKLAND',
    },
  };
  return map[lineNum];
}

/** Draw the authentic Sound Transit geometric interlocking wave logo */
function drawSoundTransitWaveEmblem(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  color: string,
  accent: string
) {
  ctx.save();
  ctx.translate(x, y);
  const s = size / 64;
  ctx.scale(s, s);

  // Rounded badge container
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.roundRect(0, 0, 64, 64, 14);
  ctx.fill();

  // Flowing twin Puget Sound S-wave arcs inside emblem
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 7.5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(12, 22);
  ctx.bezierCurveTo(22, 10, 40, 34, 52, 20);
  ctx.stroke();

  ctx.strokeStyle = accent;
  ctx.lineWidth = 6.5;
  ctx.beginPath();
  ctx.moveTo(12, 36);
  ctx.bezierCurveTo(24, 24, 40, 48, 52, 34);
  ctx.stroke();

  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 5.5;
  ctx.beginPath();
  ctx.moveTo(14, 49);
  ctx.bezierCurveTo(26, 40, 40, 56, 50, 46);
  ctx.stroke();

  ctx.restore();
}

/** Authentic Sound Transit Series 3 Sleek Royal-Blue & Diagonal-Stripe Side Skirt Texture */
function createSoundTransitSkirtTexture(
  lineNum: SoundTransitLineNum,
  accentOverride?: string
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const p = getSoundTransitPalette(lineNum, accentOverride);

  // Sleek Series 3 signature deep royal cobalt blue lower body (matching attached Series 3 reference)
  const blueGrad = ctx.createLinearGradient(0, 0, 0, 256);
  blueGrad.addColorStop(0, '#2556b0');
  blueGrad.addColorStop(0.28, '#1d499b');
  blueGrad.addColorStop(0.82, '#16387c');
  blueGrad.addColorStop(1, '#0e2454');
  ctx.fillStyle = blueGrad;
  ctx.fillRect(0, 0, 1024, 256);

  // Subtle top beltline brushed-silver trim seam directly below flush smoked glass
  ctx.fillStyle = '#dbe4ee';
  ctx.fillRect(0, 0, 1024, 10);

  // Crisp angled twin parallel Series 3 diagonal white/silver & cobalt slash stripes (matches photo right train!)
  ctx.save();
  ctx.fillStyle = '#eef3f8';
  ctx.beginPath();
  ctx.moveTo(140, 0);
  ctx.lineTo(186, 0);
  ctx.lineTo(112, 256);
  ctx.lineTo(66, 256);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#cbd5e1';
  ctx.beginPath();
  ctx.moveTo(212, 0);
  ctx.lineTo(246, 0);
  ctx.lineTo(172, 256);
  ctx.lineTo(138, 256);
  ctx.closePath();
  ctx.fill();

  // Subtle line-identity accent pin-stripe tucked cleanly near the lower sill
  ctx.fillStyle = p.waveLight;
  ctx.fillRect(0, 214, 1024, 10);
  ctx.restore();

  // Underbody charcoal aerodynamic skirt sill
  ctx.fillStyle = '#09152c';
  ctx.fillRect(0, 224, 1024, 32);

  // Clean architectural flush panel seams
  ctx.strokeStyle = 'rgba(255,255,255,0.14)';
  ctx.lineWidth = 2;
  for (let x = 256; x < 1024; x += 256) {
    ctx.beginPath();
    ctx.moveTo(x, 12);
    ctx.lineTo(x, 224);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

/** Authentic Sound Transit Series 3 Sleek Silver/White & Royal-Blue Upper Cantrail Header Texture */
function createSoundTransitHeaderTexture(
  lineNum: SoundTransitLineNum,
  speedKmh: number,
  accentOverride?: string
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const p = getSoundTransitPalette(lineNum, accentOverride);

  // Clean Series 3 bright pearl-white/brushed-silver cantrail band (blue wrap on Line 4 matching left photo train)
  const isBlueTop = lineNum === '4';
  const topBg = ctx.createLinearGradient(0, 0, 0, 128);
  if (isBlueTop) {
    topBg.addColorStop(0, '#2a62c2');
    topBg.addColorStop(1, '#1c4796');
  } else if (lineNum === '3') {
    topBg.addColorStop(0, '#dde4ec');
    topBg.addColorStop(1, '#c5d0dc');
  } else {
    topBg.addColorStop(0, '#f4f7fb');
    topBg.addColorStop(1, '#dfe7f0');
  }
  ctx.fillStyle = topBg;
  ctx.fillRect(0, 0, 1024, 128);

  // Sleek deep cobalt blue cantrail band directly above the smoked panoramic windows
  ctx.fillStyle = '#1b4596';
  ctx.fillRect(0, 96, 1024, 32);

  // Subtle line accent pin-line
  ctx.fillStyle = p.waveLight;
  ctx.fillRect(0, 90, 1024, 6);

  // Series 3 diagonal slash accent on header
  if (lineNum === '1' || lineNum === '2') {
    ctx.fillStyle = '#1d499b';
    ctx.beginPath();
    ctx.moveTo(86, 0);
    ctx.lineTo(122, 0);
    ctx.lineTo(94, 96);
    ctx.lineTo(58, 96);
    ctx.closePath();
    ctx.fill();
  }

  // Real Sound Transit wave emblem + crisp Series 3 wordmark
  drawSoundTransitWaveEmblem(ctx, 146, 22, 54, '#1b4596', p.waveLight);

  ctx.fillStyle = isBlueTop ? '#ffffff' : '#12306b';
  ctx.font = '800 32px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('SoundTransit', 214, 62);

  // Circular Link Line bullet
  ctx.fillStyle = p.circle;
  ctx.beginPath();
  ctx.arc(478, 52, 26, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 32px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(lineNum, 478, 63);

  ctx.textAlign = 'left';
  ctx.fillStyle = isBlueTop ? '#e2e8f0' : '#0f172a';
  ctx.font = 'bold 26px sans-serif';
  ctx.fillText(`SERIES 3 · ${lineNum} LINE`, 518, 62);

  ctx.fillStyle = isBlueTop ? '#cbd5e1' : '#475569';
  ctx.font = 'bold 20px monospace';
  ctx.fillText(lineNum === '2' ? 'SERIES 3 · HYPER' : `SERIES 3 · ${speedKmh} KPH`, 824, 60, 184);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** Authentic Siemens S700 Front LED Destination Headsign Matrix */
function createSoundTransitHeadsignTexture(
  lineBadge = '2',
  destText = 'MARINER / REDMOND'
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 96;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#03060c';
  ctx.fillRect(0, 0, 512, 96);

  const badgeColor =
    lineBadge === '1'
      ? '#16a34a'
      : lineBadge === '3'
      ? '#e11d74'
      : lineBadge === '4'
      ? '#7c3aed'
      : '#0284c7';

  // Authentic circular Link LED route bullet
  ctx.fillStyle = badgeColor;
  ctx.beginPath();
  ctx.arc(48, 48, 34, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.65)';
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 46px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(lineBadge.slice(0, 2), 48, 64);

  // Crisp amber/white LED dot-matrix destination readout
  ctx.fillStyle = '#fbbf24';
  ctx.font = 'bold 30px monospace';
  ctx.textAlign = 'left';
  ctx.fillText((destText || 'LINK LIGHT RAIL').toUpperCase().slice(0, 20), 98, 44, 400);
  ctx.fillStyle = '#38bdf8';
  ctx.font = 'bold 20px monospace';
  ctx.fillText(`SOUND TRANSIT · LINE ${lineBadge}`, 98, 76, 400);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** Authentic Siemens S700 Curved Front Bumper Logo Texture */
function createSoundTransitBumperTexture(
  lineNum: SoundTransitLineNum,
  accentOverride?: string
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 192;
  const ctx = canvas.getContext('2d')!;
  const p = getSoundTransitPalette(lineNum, accentOverride);

  ctx.fillStyle = p.bumper;
  ctx.fillRect(0, 0, 512, 192);

  // Curved aqua/accent upper bumper accent ribbon
  ctx.fillStyle = p.waveLight;
  ctx.fillRect(0, 0, 512, 20);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 20, 512, 4);

  // Authentic Sound Transit Wave Emblem + crisp wordmark
  drawSoundTransitWaveEmblem(ctx, 74, 52, 74, p.brand, p.waveLight);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'italic 800 38px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('SoundTransit', 164, 96);

  ctx.fillStyle = p.waveLight;
  ctx.font = 'bold 20px monospace';
  ctx.fillText(`SIEMENS S700 · ${lineNum} LINE`, 166, 128);

  // Circular line bullet on right of bumper
  ctx.fillStyle = p.circle;
  ctx.beginPath();
  ctx.arc(444, 88, 28, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 34px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(lineNum, 444, 100);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** Authentic MTA R211 NYC Subway Corrugated Stainless Steel Side Skirt Texture */
function createNycSubwaySkirtTexture(lineColor: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#e2e8f0');
  grad.addColorStop(0.35, '#cbd5e1');
  grad.addColorStop(0.6, '#94a3b8');
  grad.addColorStop(1, '#64748b');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 256);

  // R211 modern brushed steel fluting ribs
  for (let y = 16; y < 220; y += 14) {
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.fillRect(0, y, 1024, 3);
    ctx.fillStyle = 'rgba(15,23,42,0.16)';
    ctx.fillRect(0, y + 3, 1024, 2);
  }

  // Iconic MTA R211 cobalt blue + gold/line-color cheatline
  ctx.fillStyle = '#0039a6';
  ctx.fillRect(0, 8, 1024, 26);
  ctx.fillStyle = lineColor;
  ctx.fillRect(0, 34, 1024, 14);
  ctx.fillStyle = '#facc15';
  ctx.fillRect(0, 48, 1024, 5);

  // Underbody charcoal trim
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 224, 1024, 32);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

/** Authentic MTA R211 Upper Header Texture with circular NYC Subway Bullet & MTA Crest */
function createNycSubwayHeaderTexture(bullet: string, lineColor: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#d8e0e8';
  ctx.fillRect(0, 0, 1024, 128);

  // R211 signature MTA Blue upper roof cantrail
  ctx.fillStyle = '#0039a6';
  ctx.fillRect(0, 0, 1024, 32);
  ctx.fillStyle = '#facc15';
  ctx.fillRect(0, 32, 1024, 5);

  // Real MTA circular crest
  ctx.fillStyle = '#0039a6';
  ctx.beginPath();
  ctx.arc(68, 78, 30, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'italic 900 24px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('MTA', 68, 86);

  ctx.textAlign = 'left';
  ctx.fillStyle = '#0f172a';
  ctx.font = '800 30px sans-serif';
  ctx.fillText('New York City Transit', 112, 86);

  // Official NYC Subway circular bullet
  ctx.fillStyle = lineColor;
  ctx.beginPath();
  ctx.arc(510, 78, 32, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.fillStyle = lineColor.toLowerCase() === '#fccc0a' ? '#0f172a' : '#ffffff';
  ctx.font = 'bold 40px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(bullet, 510, 92);

  ctx.textAlign = 'left';
  ctx.fillStyle = '#1e293b';
  ctx.font = 'bold 26px monospace';
  ctx.fillText(`R211T · (${bullet}) EXPRESS`, 560, 86);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** Authentic Portland TriMet MAX Siemens S700 Type 6/Type 5 Side Skirt Texture */
function createTrimetSkirtTexture(train: TrainSpec, accentHex: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, 1024, 256);

  // Authentic TriMet deep navy lower fascia + signature dynamic angled blue/line-color ribbon
  ctx.fillStyle = '#0c2340';
  ctx.fillRect(0, 134, 1024, 122);

  ctx.fillStyle = accentHex;
  ctx.beginPath();
  ctx.moveTo(0, 104);
  ctx.bezierCurveTo(310, 82, 690, 128, 1024, 96);
  ctx.lineTo(1024, 138);
  ctx.bezierCurveTo(690, 166, 310, 126, 0, 146);
  ctx.closePath();
  ctx.fill();

  // TriMet sky-blue twin accent ribbon
  ctx.fillStyle = '#38bdf8';
  ctx.fillRect(0, 144, 1024, 12);

  // Subtle metallic lower sill edge
  ctx.fillStyle = '#071426';
  ctx.fillRect(0, 226, 1024, 30);

  // Authentic Portland MAX car fleet number stencil
  ctx.fillStyle = 'rgba(255,255,255,0.88)';
  ctx.font = 'bold 26px monospace';
  ctx.textAlign = 'right';
  ctx.fillText(`TRIMET · ${getTrimetBadge(train.id)} · #604A`, 992, 204);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

/** Authentic Portland TriMet MAX Cantrail Header Texture */
function createTrimetHeaderTexture(train: TrainSpec, accentHex: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, 1024, 128);

  // Upper TriMet navy cantrail + line accent stripe
  ctx.fillStyle = '#0c2340';
  ctx.fillRect(0, 0, 1024, 34);
  ctx.fillStyle = accentHex;
  ctx.fillRect(0, 34, 1024, 10);

  // TriMet geometric 3-arc ribbon emblem
  ctx.fillStyle = '#0c2340';
  ctx.beginPath();
  ctx.roundRect(32, 54, 58, 58, 14);
  ctx.fill();
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(61, 83, 18, -Math.PI * 0.75, Math.PI * 0.25);
  ctx.stroke();
  ctx.strokeStyle = accentHex;
  ctx.beginPath();
  ctx.arc(61, 83, 11, -Math.PI * 0.2, Math.PI * 0.9);
  ctx.stroke();

  ctx.fillStyle = '#0c2340';
  ctx.font = '900 36px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('TRIMET', 108, 96);

  ctx.fillStyle = accentHex;
  ctx.font = 'bold 26px sans-serif';
  ctx.fillText(`${getTrimetBadge(train.id)} · PORTLAND SIEMENS S700`, 270, 94);

  ctx.fillStyle = '#475569';
  ctx.font = 'bold 20px monospace';
  ctx.textAlign = 'right';
  ctx.fillText(`${train.maxSpeedKmh} KM/H`, 992, 92);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** Authentic Portland TriMet MAX Front Bumper Plate Texture */
function createTrimetBumperTexture(train: TrainSpec, accentHex: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#0c2340';
  ctx.fillRect(0, 0, 1024, 256);

  ctx.fillStyle = accentHex;
  ctx.fillRect(0, 0, 1024, 34);
  ctx.fillStyle = '#38bdf8';
  ctx.fillRect(0, 34, 1024, 10);

  ctx.fillStyle = '#ffffff';
  ctx.font = '900 56px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('TRIMET MAX', 512, 134);

  ctx.fillStyle = accentHex;
  ctx.font = 'bold 34px sans-serif';
  ctx.fillText(`${getTrimetBadge(train.id)} · PORTLAND`, 512, 198);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** High-Res Branded Livery Side Skirt Texture tailored to EVERY train's unique liveryPattern & manufacturer */
function createMaglevSkirtTexture(train: TrainSpec, accentHex: string): THREE.CanvasTexture {
  const design = getTrainDesignSpec(train.id);
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  // Smooth metallic clearcoat body base gradient
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, train.primaryColor);
  grad.addColorStop(0.72, train.primaryColor);
  grad.addColorStop(1, train.secondaryColor);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 256);

  // Subtle aerodynamic brushed highlight
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.fillRect(0, 0, 1024, 9);

  switch (design.liveryPattern) {
    case 'corrugated_fluted': {
      // Ribbed stainless-steel horizontal fluting (NYC R62/R68, Chicago L, Acela)
      for (let y = 18; y < 216; y += 14) {
        ctx.fillStyle = y % 28 === 4 ? 'rgba(255,255,255,0.28)' : 'rgba(15,23,42,0.22)';
        ctx.fillRect(0, y, 1024, 5);
      }
      ctx.fillStyle = train.secondaryColor;
      ctx.fillRect(0, 146, 1024, 28);
      ctx.fillStyle = accentHex;
      ctx.fillRect(0, 174, 1024, 12);
      break;
    }
    case 'pixel_grid': {
      // Tokyo Yamanote E235 signature pixel-matrix dot gradient!
      ctx.fillStyle = train.secondaryColor;
      ctx.fillRect(0, 26, 1024, 46);
      for (let gx = 0; gx < 1024; gx += 24) {
        for (let gy = 76; gy < 200; gy += 22) {
          const density = 1 - (gy - 76) / 130;
          if (((gx * 7 + gy * 13 + design.variantSeed) % 100) / 100 < density) {
            ctx.fillStyle = accentHex;
            ctx.fillRect(gx + 3, gy + 3, 16, 14);
          }
        }
      }
      break;
    }
    case 'diagonal_slash': {
      ctx.fillStyle = train.secondaryColor;
      ctx.fillRect(0, 130, 1024, 92);
      ctx.fillStyle = accentHex;
      for (let sx = 90; sx < 1024; sx += 260) {
        ctx.beginPath();
        ctx.moveTo(sx, 14);
        ctx.lineTo(sx + 58, 14);
        ctx.lineTo(sx - 34, 224);
        ctx.lineTo(sx - 92, 224);
        ctx.closePath();
        ctx.fill();
      }
      break;
    }
    case 'racing_arrow': {
      ctx.fillStyle = train.secondaryColor;
      ctx.beginPath();
      ctx.moveTo(0, 24);
      ctx.lineTo(1024, 72);
      ctx.lineTo(1024, 142);
      ctx.lineTo(0, 94);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = accentHex;
      ctx.beginPath();
      ctx.moveTo(0, 102);
      ctx.lineTo(1024, 150);
      ctx.lineTo(1024, 172);
      ctx.lineTo(0, 124);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'two_tone_split': {
      ctx.fillStyle = train.secondaryColor;
      ctx.fillRect(0, 108, 1024, 114);
      ctx.fillStyle = accentHex;
      ctx.fillRect(0, 98, 1024, 14);
      ctx.fillStyle = 'rgba(255,255,255,0.72)';
      ctx.fillRect(0, 114, 1024, 4);
      break;
    }
    case 'gold_pinstripe': {
      ctx.fillStyle = train.secondaryColor;
      ctx.fillRect(0, 168, 1024, 54);
      ctx.fillStyle = accentHex;
      ctx.fillRect(0, 44, 1024, 8);
      ctx.fillRect(0, 58, 1024, 3);
      ctx.fillRect(0, 162, 1024, 9);
      break;
    }
    case 'bilevel_band': {
      // Double-deck lower window band & high-contrast horizontal deck divider
      ctx.fillStyle = train.secondaryColor;
      ctx.fillRect(0, 18, 1024, 24);
      ctx.fillStyle = accentHex;
      ctx.fillRect(0, 42, 1024, 10);
      // Lower deck recessed dark window strip
      ctx.fillStyle = '#09111f';
      for (let wx = 42; wx < 980; wx += 112) {
        ctx.beginPath();
        ctx.roundRect(wx, 72, 82, 92, 12);
        ctx.fill();
        ctx.strokeStyle = 'rgba(148,163,184,0.45)';
        ctx.lineWidth = 3;
        ctx.stroke();
      }
      break;
    }
    case 'stealth_hex': {
      ctx.fillStyle = 'rgba(255,255,255,0.06)';
      for (let hx = 24; hx < 1024; hx += 64) {
        ctx.beginPath();
        ctx.moveTo(hx, 30);
        ctx.lineTo(hx + 28, 70);
        ctx.lineTo(hx, 110);
        ctx.lineTo(hx - 28, 70);
        ctx.closePath();
        ctx.fill();
      }
      ctx.fillStyle = train.secondaryColor;
      ctx.fillRect(0, 138, 1024, 34);
      ctx.fillStyle = accentHex;
      ctx.fillRect(0, 132, 1024, 7);
      ctx.fillRect(0, 174, 1024, 5);
      break;
    }
    case 'chevron_stripe': {
      ctx.fillStyle = train.secondaryColor;
      ctx.fillRect(0, 62, 1024, 58);
      ctx.fillStyle = accentHex;
      for (let cx = 64; cx < 1024; cx += 192) {
        ctx.beginPath();
        ctx.moveTo(cx, 62);
        ctx.lineTo(cx + 42, 91);
        ctx.lineTo(cx, 120);
        ctx.lineTo(cx + 28, 120);
        ctx.lineTo(cx + 70, 91);
        ctx.lineTo(cx + 28, 62);
        ctx.closePath();
        ctx.fill();
      }
      break;
    }
    case 'wave_ribbon':
    default: {
      ctx.fillStyle = train.secondaryColor;
      ctx.beginPath();
      ctx.moveTo(0, 42);
      ctx.bezierCurveTo(320, 22, 680, 68, 1024, 42);
      ctx.lineTo(1024, 92);
      ctx.bezierCurveTo(680, 118, 320, 72, 0, 92);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = accentHex;
      ctx.beginPath();
      ctx.moveTo(0, 92);
      ctx.bezierCurveTo(320, 72, 680, 118, 1024, 92);
      ctx.lineTo(1024, 116);
      ctx.bezierCurveTo(680, 142, 320, 96, 0, 116);
      ctx.closePath();
      ctx.fill();
      break;
    }
  }

  // Lower aerodynamic valence panel seams & graphite diffuser edge
  ctx.fillStyle = '#090e1a';
  ctx.fillRect(0, 224, 1024, 32);
  ctx.strokeStyle = 'rgba(148,163,184,0.22)';
  ctx.lineWidth = 2;
  for (let x = 160; x < 1024; x += 256) {
    ctx.beginPath();
    ctx.moveTo(x, 12);
    ctx.lineTo(x, 224);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

/** High-Res Branded Cantrail Header Texture with EVERY train's real manufacturer & speed spec */
function createMaglevHeaderTexture(train: TrainSpec, accentHex: string): THREE.CanvasTexture {
  const design = getTrainDesignSpec(train.id);
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  const pHex = train.primaryColor.toLowerCase();
  const isDarkBody =
    pHex.startsWith('#0') || pHex.startsWith('#1') || pHex.startsWith('#2') || pHex.startsWith('#b9') || pHex.startsWith('#dc');

  ctx.fillStyle = train.primaryColor;
  ctx.fillRect(0, 0, 1024, 128);

  // Upper cantrail livery band
  ctx.fillStyle = train.secondaryColor;
  ctx.fillRect(0, 0, 1024, 24);
  ctx.fillStyle = accentHex;
  ctx.fillRect(0, 24, 1024, 8);

  // Manufacturer emblem badge
  ctx.fillStyle = accentHex;
  ctx.beginPath();
  ctx.roundRect(28, 42, 74, 64, 14);
  ctx.fill();
  ctx.fillStyle = '#040814';
  ctx.font = '900 22px sans-serif';
  ctx.textAlign = 'center';
  const shortEmblem = train.code.slice(0, 4).toUpperCase();
  ctx.fillText(shortEmblem, 65, 82, 66);

  ctx.textAlign = 'left';
  ctx.fillStyle = isDarkBody ? '#f8fafc' : '#0f172a';
  ctx.font = '800 26px sans-serif';
  ctx.fillText(design.manufacturer.toUpperCase(), 118, 70, 560);

  ctx.fillStyle = isDarkBody ? 'rgba(226,232,240,0.82)' : 'rgba(30,41,59,0.78)';
  ctx.font = '700 18px sans-serif';
  ctx.fillText(train.name, 118, 100, 560);

  ctx.fillStyle = accentHex;
  ctx.font = 'bold 24px monospace';
  ctx.fillText(`${train.code} · ${train.maxSpeedKmh} KM/H`, 696, 84, 304);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** High-Res Curved Front Nose Emblem Plate for ALL Maglev Trains */
function createMaglevNoseEmblemTexture(train: TrainSpec, accentHex: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 160;
  const ctx = canvas.getContext('2d')!;
  const isDarkBody =
    train.id === 'titan' || train.id === 'hyperion' || train.primaryColor.toLowerCase().startsWith('#0');

  ctx.fillStyle = train.primaryColor;
  ctx.fillRect(0, 0, 512, 160);

  // Dynamic aerodynamic chevron crest
  ctx.fillStyle = accentHex;
  ctx.beginPath();
  ctx.moveTo(40, 24);
  ctx.lineTo(472, 24);
  ctx.lineTo(448, 42);
  ctx.lineTo(64, 42);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = isDarkBody ? '#ffffff' : '#0f172a';
  ctx.font = 'italic 900 40px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(train.code, 256, 102);

  ctx.fillStyle = accentHex;
  ctx.font = 'bold 20px monospace';
  ctx.fillText(`MAGLEV · ${train.maxSpeedKmh} KPH`, 256, 138);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createHumanFigure(
  shirtHex: string,
  pantsHex: string,
  seated: boolean,
  hiVisVest = false
): THREE.Group {
  const person = new THREE.Group();
  const skinMat = new THREE.MeshStandardMaterial({ color: '#e2b594', roughness: 0.72 });
  const shirtMat = new THREE.MeshStandardMaterial({
    color: hiVisVest ? '#bef264' : shirtHex,
    emissive: hiVisVest ? '#4d7c0f' : '#000000',
    emissiveIntensity: hiVisVest ? 0.35 : 0,
    roughness: 0.65,
  });
  const pantsMat = new THREE.MeshStandardMaterial({ color: pantsHex, roughness: 0.82 });
  const hairMat = new THREE.MeshStandardMaterial({ color: '#1e1b18', roughness: 0.85 });

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 10), skinMat);
  const hair = new THREE.Mesh(
    new THREE.SphereGeometry(0.146, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.56),
    hairMat
  );
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.48, 0.22), shirtMat);

  if (seated) {
    torso.position.set(0, 0.78, 0);
    head.position.set(0, 1.16, 0.02);
    hair.position.set(0, 1.18, 0.01);
    const thighs = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.14, 0.42), pantsMat);
    thighs.position.set(0, 0.5, 0.16);
    const shins = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.42, 0.14), pantsMat);
    shins.position.set(0, 0.26, 0.34);
    person.add(thighs, shins);
  } else {
    torso.position.set(0, 1.14, 0);
    head.position.set(0, 1.54, 0);
    hair.position.set(0, 1.56, 0);
    const legs = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.84, 0.2), pantsMat);
    legs.position.set(0, 0.44, 0);
    person.add(legs);
  }
  person.add(torso, head, hair);
  return person;
}

/**
 * SMOOTH CURVED-CORNER AERODYNAMIC ROOF PROFILE (ZERO half-semicircles! ZERO sharp box corners!)
 * Extrudes a realistic railway roof cross-section with smoothly rounded upper cantrail shoulders
 * and a sleek, slightly arched flat center deck (just like real Siemens S700 & Shinkansen!).
 */
function buildCurvedRoofShell(
  carWidth: number,
  carHeight: number,
  secLen: number,
  zMid: number,
  roofMat: THREE.Material,
  hasSkylight: boolean,
  glassMat: THREE.Material
): THREE.Group {
  const g = new THREE.Group();
  const hw = carWidth * 0.5;
  const rCorner = 0.54; // Silky-smooth curved cantrail shoulder radius!
  const yBottom = carHeight - 0.02;
  const yTop = carHeight + 0.36;
  const coreLen = Math.max(0.4, secLen - 0.24);

  if (hasSkylight) {
    // Left & right smoothly curved roof shoulders with panoramic glass skylight in center
    for (const side of [-1, 1]) {
      const sh = new THREE.Shape();
      if (side > 0) {
        sh.moveTo(hw * 0.42, yBottom);
        sh.lineTo(hw, yBottom);
        sh.lineTo(hw, yTop - rCorner);
        sh.quadraticCurveTo(hw, yTop, hw - rCorner, yTop);
        sh.lineTo(hw * 0.42, yTop);
        sh.closePath();
      } else {
        sh.moveTo(-hw * 0.42, yTop);
        sh.lineTo(-hw + rCorner, yTop);
        sh.quadraticCurveTo(-hw, yTop, -hw, yTop - rCorner);
        sh.lineTo(-hw, yBottom);
        sh.lineTo(-hw * 0.42, yBottom);
        sh.closePath();
      }
      const geo = new THREE.ExtrudeGeometry(sh, {
        depth: coreLen,
        bevelEnabled: true,
        bevelThickness: 0.14,
        bevelSize: 0.09,
        bevelSegments: 5,
        curveSegments: 20,
      });
      geo.translate(0, 0, -coreLen * 0.5);
      const mesh = new THREE.Mesh(geo, roofMat);
      mesh.position.set(0, 0, zMid);
      mesh.castShadow = true;
      g.add(mesh);
    }
    const skyGlass = new THREE.Mesh(new THREE.PlaneGeometry(carWidth * 0.44, secLen - 0.25), glassMat);
    skyGlass.rotation.x = Math.PI / 2;
    skyGlass.position.set(0, yTop - 0.02, zMid);
    g.add(skyGlass);
  } else {
    // Full-width silky-smooth aerodynamic roof profile with beveled front & rear end caps
    const shape = new THREE.Shape();
    shape.moveTo(-hw, yBottom);
    shape.lineTo(hw, yBottom);
    shape.lineTo(hw, yTop - rCorner);
    shape.quadraticCurveTo(hw, yTop, hw - rCorner, yTop);
    shape.quadraticCurveTo(0, yTop + 0.08, -hw + rCorner, yTop);
    shape.quadraticCurveTo(-hw, yTop, -hw, yTop - rCorner);
    shape.closePath();

    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: coreLen,
      bevelEnabled: true,
      bevelThickness: 0.14,
      bevelSize: 0.09,
      bevelSegments: 6,
      curveSegments: 22,
    });
    geo.translate(0, 0, -coreLen * 0.5);
    const roofMesh = new THREE.Mesh(geo, roofMat);
    roofMesh.position.set(0, 0, zMid);
    roofMesh.castShadow = true;
    g.add(roofMesh);
  }

  // Smooth aerodynamic lower body curved chin skirts along left/right edges (no sharp box bottom!)
  for (const side of [-1, 1]) {
    const skirtProfile = new THREE.Shape();
    if (side > 0) {
      skirtProfile.moveTo(hw - 0.24, 0.04);
      skirtProfile.lineTo(hw - 0.08, 0.04);
      skirtProfile.quadraticCurveTo(hw, 0.08, hw, 0.28);
      skirtProfile.lineTo(hw - 0.24, 0.28);
      skirtProfile.closePath();
    } else {
      skirtProfile.moveTo(-hw + 0.24, 0.28);
      skirtProfile.lineTo(-hw, 0.28);
      skirtProfile.quadraticCurveTo(-hw, 0.08, -hw + 0.08, 0.04);
      skirtProfile.lineTo(-hw + 0.24, 0.04);
      skirtProfile.closePath();
    }
    const sGeo = new THREE.ExtrudeGeometry(skirtProfile, { depth: secLen, bevelEnabled: false, curveSegments: 10 });
    sGeo.translate(0, 0, -secLen * 0.5);
    const sMesh = new THREE.Mesh(sGeo, roofMat);
    sMesh.position.set(0, 0, zMid);
    g.add(sMesh);
  }

  return g;
}

/**
 * PIXEL-ACCURATE SOUND TRANSIT SERIES 3 FRONT CAB (1 / 2 / 3 / 4 Lines)
 * Faithfully modeled directly from the attached Sound Transit Series 3 design concepts:
 * - Steep aerodynamic ~28° raked full-height glossy obsidian-black panoramic glass nose mask
 * - Continuous curved horseshoe / boomerang arched A-pillar frame wrapping seamlessly into the sculpted chin bumper
 * - Photo-accurate variants:
 *   - 1 Line & 2 Line: Pearl-white/brushed-silver arched cab frame + twin parallel diagonal royal-blue/silver racing slash stripes + brushed silver lower chin + cobalt blue skirt
 *   - 3 Line: Ultra-sleek brushed-silver teardrop horseshoe bezel sweeping continuously around the sloped black nose + deep cobalt blue sculpted lower flank
 *   - 4 Line: Sleek full royal cobalt blue wrap-around frame, curved chin & blue cantrail stripe
 * - Recessed lower-corner twin white LED projector headlight pods + 4-LED warm amber indicator arrays
 * - Iconic 4-dot vertical amber LED marker strips nestled inside the upper windshield corner
 * - Diagonal single-blade windshield wiper + flush smoked side quarter glass + recessed LED headsign behind glass
 */
function buildSoundTransitSeries3Front(
  lineNum: SoundTransitLineNum,
  width: number,
  height: number,
  disposables: Array<() => void>,
  options: {
    lineBadge: string;
    destLabel: string;
    accentOverride?: string;
    wiperPivotOut?: { pivot: THREE.Object3D | null };
    headlightMatsOut?: THREE.MeshStandardMaterial[];
  }
): THREE.Group {
  const g = new THREE.Group();
  const hw = width * 0.5;
  const variant: 'striped' | 'horseshoe' | 'cobalt' =
    lineNum === '3' ? 'horseshoe' : lineNum === '4' ? 'cobalt' : 'striped';

  const royalBlueMat = new THREE.MeshPhysicalMaterial({
    color: '#1e4ea3',
    metalness: 0.28,
    roughness: 0.17,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
  });
  const pearlWhiteMat = new THREE.MeshPhysicalMaterial({
    color: '#eef3f8',
    metalness: 0.22,
    roughness: 0.14,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
  });
  const brushedSilverMat = new THREE.MeshPhysicalMaterial({
    color: '#cfd8e3',
    metalness: 0.68,
    roughness: 0.22,
    clearcoat: 0.85,
    clearcoatRoughness: 0.08,
  });
  const glossBlackMaskMat = new THREE.MeshPhysicalMaterial({
    color: '#05080f',
    metalness: 0.32,
    roughness: 0.05,
    clearcoat: 1.0,
    clearcoatRoughness: 0.02,
  });
  const smokedGlassMat = new THREE.MeshPhysicalMaterial({
    color: '#93c5fd',
    metalness: 0.08,
    roughness: 0.04,
    clearcoat: 1.0,
    clearcoatRoughness: 0.02,
    transparent: true,
    opacity: 0.18,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const headlightMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    emissive: '#f0f9ff',
    emissiveIntensity: 4.5,
  });
  options.headlightMatsOut?.push(headlightMat);

  const amberLedMat = new THREE.MeshStandardMaterial({
    color: '#fbbf24',
    emissive: '#f59e0b',
    emissiveIntensity: 3.4,
    roughness: 0.15,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: '#e2e8f0',
    metalness: 0.92,
    roughness: 0.16,
  });

  const frameMat =
    variant === 'cobalt' ? royalBlueMat : variant === 'horseshoe' ? brushedSilverMat : pearlWhiteMat;
  const chinMat =
    variant === 'cobalt' ? royalBlueMat : brushedSilverMat;

  // 1. Sculpted Aerodynamic Series 3 Lower Nose Shell + Separate Roof Crown (Leaves a REAL Hollow Open Driver Cab!)
  const noseLen = variant === 'horseshoe' ? 3.25 : variant === 'cobalt' ? 3.12 : 2.95;
  const noseRakeRad = variant === 'horseshoe' ? -0.44 : variant === 'cobalt' ? -0.39 : -0.34;
  const visorBaseZ = noseLen - 0.02;
  const faceZAtY = (y: number) => visorBaseZ + Math.sin(noseRakeRad) * (y - 0.54);

  // Lower body shell stops cleanly at dashboard waist height (y = 1.24) so the windshield opens straight into the cab!
  const lowerBodyShape = new THREE.Shape();
  lowerBodyShape.moveTo(-0.36, 0.04);
  lowerBodyShape.lineTo(noseLen - 0.72, 0.04);
  lowerBodyShape.quadraticCurveTo(noseLen - 0.24, 0.08, faceZAtY(0.54) - 0.16, 0.54);
  lowerBodyShape.lineTo(faceZAtY(1.24) - 0.16, 1.24);
  lowerBodyShape.lineTo(-0.36, 1.24);
  lowerBodyShape.closePath();

  const innerW = width - 0.28;
  const bodyGeo = new THREE.ExtrudeGeometry(lowerBodyShape, {
    depth: innerW,
    bevelEnabled: true,
    bevelThickness: 0.12,
    bevelSize: 0.08,
    bevelSegments: 5,
    curveSegments: 18,
  });
  bodyGeo.translate(0, 0, -innerW * 0.5);
  bodyGeo.rotateY(-Math.PI / 2);

  const lowerBodyBlue = new THREE.Mesh(bodyGeo, royalBlueMat);
  lowerBodyBlue.castShadow = true;
  lowerBodyBlue.receiveShadow = true;
  g.add(lowerBodyBlue);

  // Sculpted Aerodynamic Roof Crown Forehead (sits cleanly above the transparent windshield — never blocks glass!)
  const roofCrownShape = new THREE.Shape();
  roofCrownShape.moveTo(-0.36, height - 0.16);
  roofCrownShape.lineTo(faceZAtY(height - 0.16) - 0.14, height - 0.16);
  roofCrownShape.lineTo(faceZAtY(height + 0.04) - 0.18, height + 0.04);
  roofCrownShape.quadraticCurveTo(faceZAtY(height + 0.04) - 0.52, height + 0.22, noseLen - 2.18, height + 0.22);
  roofCrownShape.lineTo(-0.36, height + 0.22);
  roofCrownShape.closePath();

  const roofCrownGeo = new THREE.ExtrudeGeometry(roofCrownShape, {
    depth: width - 0.34,
    bevelEnabled: true,
    bevelThickness: 0.14,
    bevelSize: 0.08,
    bevelSegments: 5,
    curveSegments: 16,
  });
  roofCrownGeo.translate(0, 0, -(width - 0.34) * 0.5);
  roofCrownGeo.rotateY(-Math.PI / 2);
  const roofCrownMesh = new THREE.Mesh(roofCrownGeo, variant === 'cobalt' ? royalBlueMat : frameMat);
  roofCrownMesh.castShadow = true;
  g.add(roofCrownMesh);

  // Visible 3D Driver Cab Interior (dashboard, illuminated displays, throttle lever, ergonomic operator seat & rear bulkhead!)
  const cabInt = new THREE.Group();
  const cabFloor = new THREE.Mesh(
    new THREE.BoxGeometry(width - 0.34, 0.1, noseLen - 0.5),
    new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.85 })
  );
  cabFloor.position.set(0, 1.24, (noseLen - 0.9) * 0.5);
  cabInt.add(cabFloor);

  const cabDash = new THREE.Mesh(
    new THREE.BoxGeometry(width - 0.65, 0.42, 0.72),
    new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.45, metalness: 0.2 })
  );
  cabDash.position.set(0, 1.48, faceZAtY(1.48) - 0.68);
  cabInt.add(cabDash);

  const cabScreenMat = new THREE.MeshBasicMaterial({ color: '#38bdf8' });
  for (const sx of [-0.42, 0, 0.42]) {
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.16), cabScreenMat);
    scr.position.set(sx, 1.66, faceZAtY(1.48) - 0.92);
    scr.rotation.x = -0.55;
    cabInt.add(scr);
  }

  const seatMat = new THREE.MeshStandardMaterial({ color: '#1e3a5f', roughness: 0.7 });
  const seatBase = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.46, 0.52), seatMat);
  seatBase.position.set(0, 1.56, 0.42);
  const seatBack = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.76, 0.14), seatMat);
  seatBack.position.set(0, 2.04, 0.18);
  seatBack.rotation.x = -0.1;
  cabInt.add(seatBase, seatBack);

  const cabCeilingStrip = new THREE.Mesh(
    new THREE.BoxGeometry(width * 0.45, 0.04, 0.9),
    new THREE.MeshBasicMaterial({ color: '#e0f2fe' })
  );
  cabCeilingStrip.position.set(0, height - 0.22, 0.65);
  cabInt.add(cabCeilingStrip);
  g.add(cabInt);

  // Sculpted Rounded Lower Front Chin / Bumper Lip (brushed silver on 1/2/3 Line, cobalt blue on 4 Line)
  const chinShape = new THREE.Shape();
  chinShape.moveTo(-hw * 0.9, 0.06);
  chinShape.lineTo(hw * 0.9, 0.06);
  chinShape.quadraticCurveTo(hw * 0.95, 0.3, hw * 0.84, 0.52);
  chinShape.quadraticCurveTo(0, 0.44, -hw * 0.84, 0.52);
  chinShape.quadraticCurveTo(-hw * 0.95, 0.3, -hw * 0.9, 0.06);
  chinShape.closePath();
  const chinGeo = new THREE.ExtrudeGeometry(chinShape, {
    depth: 0.36,
    bevelEnabled: true,
    bevelThickness: 0.1,
    bevelSize: 0.06,
    bevelSegments: 5,
    curveSegments: 18,
  });
  const chinMesh = new THREE.Mesh(chinGeo, chinMat);
  chinMesh.position.set(0, 0.0, noseLen - 0.46);
  g.add(chinMesh);

  // 3. Glossy Jet-Black Lower Headlight Apron Mask ONLY (y = 0.54 to 1.28 — leaves windshield 100% OPEN & SEE-THROUGH!)
  const visorH = height - 0.54;
  const visorTopW = variant === 'horseshoe' ? width * 0.64 : width * 0.76;
  const visorBotW = variant === 'horseshoe' ? width * 0.72 : width * 0.8;
  const lowerMaskH = 0.74;
  const lowerMaskShape = new THREE.Shape();
  lowerMaskShape.moveTo(-visorBotW * 0.42, 0);
  lowerMaskShape.quadraticCurveTo(0, -0.08, visorBotW * 0.42, 0);
  lowerMaskShape.quadraticCurveTo(visorBotW * 0.5, 0.08, visorBotW * 0.48, 0.32);
  lowerMaskShape.lineTo(visorBotW * 0.46, lowerMaskH);
  lowerMaskShape.lineTo(-visorBotW * 0.46, lowerMaskH);
  lowerMaskShape.lineTo(-visorBotW * 0.48, 0.32);
  lowerMaskShape.quadraticCurveTo(-visorBotW * 0.5, 0.08, -visorBotW * 0.42, 0);
  lowerMaskShape.closePath();

  const lowerMaskGeo = new THREE.ExtrudeGeometry(lowerMaskShape, {
    depth: 0.1,
    bevelEnabled: true,
    bevelThickness: 0.04,
    bevelSize: 0.03,
    bevelSegments: 4,
    curveSegments: 18,
  });
  const visorMask = new THREE.Mesh(lowerMaskGeo, glossBlackMaskMat);
  visorMask.position.set(0, 0.54, visorBaseZ - 0.06);
  visorMask.rotation.x = noseRakeRad;
  g.add(visorMask);

  // Crystal-Clear Transparent See-Through Panoramic Front Windshield Glass!
  const windshieldGlassMat = new THREE.MeshPhysicalMaterial({
    color: '#bae6fd',
    metalness: 0.08,
    roughness: 0.03,
    clearcoat: 1.0,
    clearcoatRoughness: 0.02,
    transparent: true,
    opacity: 0.18,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const winMidY = 0.54 + visorH * 0.58;
  const glassPane = new THREE.Mesh(
    new THREE.PlaneGeometry(visorTopW * 0.92, visorH * 0.64),
    windshieldGlassMat
  );
  glassPane.position.set(0, winMidY, faceZAtY(winMidY) + 0.06);
  glassPane.rotation.x = noseRakeRad;
  g.add(glassPane);

  // Crisp Sound Transit Logo Emblem on Front Nose (centered neatly between the twin headlights!)
  const logoCanvas = document.createElement('canvas');
  logoCanvas.width = 256;
  logoCanvas.height = 128;
  const lCtx = logoCanvas.getContext('2d');
  if (lCtx) {
    lCtx.clearRect(0, 0, 256, 128);
    lCtx.fillStyle = '#0f172a';
    lCtx.beginPath();
    lCtx.roundRect(12, 8, 232, 112, 18);
    lCtx.fill();
    lCtx.strokeStyle = '#38bdf8';
    lCtx.lineWidth = 4;
    lCtx.stroke();
    // Stylized ST wave badge
    lCtx.fillStyle = '#2dd4bf';
    lCtx.beginPath();
    lCtx.roundRect(86, 18, 84, 48, 10);
    lCtx.fill();
    lCtx.fillStyle = '#0f172a';
    lCtx.font = '900 34px sans-serif';
    lCtx.textAlign = 'center';
    lCtx.textBaseline = 'middle';
    lCtx.fillText('ST', 128, 43);
    lCtx.fillStyle = '#f8fafc';
    lCtx.font = '800 24px sans-serif';
    lCtx.fillText('SOUND TRANSIT', 128, 94);
  }
  const logoTex = new THREE.CanvasTexture(logoCanvas);
  logoTex.colorSpace = THREE.SRGBColorSpace;
  disposables.push(() => logoTex.dispose());
  const logoY = 0.82;
  const logoMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(0.68, 0.34),
    new THREE.MeshBasicMaterial({ map: logoTex, transparent: true })
  );
  logoMesh.position.set(0, logoY, faceZAtY(logoY) + 0.13);
  logoMesh.rotation.x = noseRakeRad;
  g.add(logoMesh);

  // 4. Sweeping Curved Boomerang / Horseshoe A-Pillar Bezel Frame (THE Iconic Sleek Framing from the Photo!)
  const archHalfWTop = visorTopW * 0.54;
  const archHalfWBot = visorBotW * 0.54;
  const topY = height + 0.04;
  const midY = 1.85;
  const chinY = 0.48;
  const topZ = faceZAtY(topY) + 0.04;
  const midZ = faceZAtY(midY) + 0.06;
  const chinZ = noseLen + 0.02;

  const bezelCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-hw * 0.94, height + 0.12, -0.25),
    new THREE.Vector3(-hw * 0.9, height + 0.1, topZ - 0.55),
    new THREE.Vector3(-archHalfWTop, topY - 0.08, topZ + 0.04),
    new THREE.Vector3(-archHalfWBot * 0.98, midY, midZ + 0.08),
    new THREE.Vector3(-archHalfWBot * 0.84, chinY + 0.1, chinZ - 0.08),
    new THREE.Vector3(0, chinY - 0.06, chinZ + 0.05),
    new THREE.Vector3(archHalfWBot * 0.84, chinY + 0.1, chinZ - 0.08),
    new THREE.Vector3(archHalfWBot * 0.98, midY, midZ + 0.08),
    new THREE.Vector3(archHalfWTop, topY - 0.08, topZ + 0.04),
    new THREE.Vector3(hw * 0.9, height + 0.1, topZ - 0.55),
    new THREE.Vector3(hw * 0.94, height + 0.12, -0.25),
  ]);
  const bezelRadius = variant === 'horseshoe' ? 0.155 : variant === 'striped' ? 0.135 : 0.13;
  const bezelTube = new THREE.Mesh(
    new THREE.TubeGeometry(bezelCurve, 64, bezelRadius, 12, false),
    frameMat
  );
  bezelTube.castShadow = true;
  g.add(bezelTube);

  // Upper curved brow arch tying left and right A-pillars cleanly across the forehead
  const browCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-archHalfWTop, topY - 0.08, topZ + 0.04),
    new THREE.Vector3(-archHalfWTop * 0.52, topY + 0.12, topZ - 0.04),
    new THREE.Vector3(0, topY + 0.18, topZ - 0.08),
    new THREE.Vector3(archHalfWTop * 0.52, topY + 0.12, topZ - 0.04),
    new THREE.Vector3(archHalfWTop, topY - 0.08, topZ + 0.04),
  ]);
  const browTube = new THREE.Mesh(
    new THREE.TubeGeometry(browCurve, 28, bezelRadius * 0.9, 10, false),
    frameMat
  );
  g.add(browTube);

  // 5. Real Transparent Driver Cabin Side Windows (Both Left & Right Sides!) + Twin Parallel Diagonal Series 3 Stripes
  const sideCabGlassMat = new THREE.MeshPhysicalMaterial({
    color: '#93c5fd',
    metalness: 0.08,
    roughness: 0.04,
    clearcoat: 1.0,
    transparent: true,
    opacity: 0.2,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const sideCabFrameMat = new THREE.MeshStandardMaterial({
    color: '#0b1120',
    metalness: 0.4,
    roughness: 0.35,
    side: THREE.DoubleSide,
  });
  const sideWinShape = new THREE.Shape();
  sideWinShape.moveTo(-0.28, 1.24);
  sideWinShape.lineTo(faceZAtY(1.24) - 0.42, 1.24);
  sideWinShape.lineTo(faceZAtY(height - 0.28) - 0.32, height - 0.28);
  sideWinShape.lineTo(-0.28, height - 0.28);
  sideWinShape.closePath();

  const sideWinBorderShape = new THREE.Shape();
  sideWinBorderShape.moveTo(-0.34, 1.18);
  sideWinBorderShape.lineTo(faceZAtY(1.18) - 0.36, 1.18);
  sideWinBorderShape.lineTo(faceZAtY(height - 0.22) - 0.26, height - 0.22);
  sideWinBorderShape.lineTo(-0.34, height - 0.22);
  sideWinBorderShape.closePath();

  // Rotate shape X -> +Z consistently for BOTH left (+X) and right (-X) cab walls!
  const sideWinGeo = new THREE.ShapeGeometry(sideWinShape);
  sideWinGeo.rotateY(-Math.PI / 2);
  const sideWinBorderGeo = new THREE.ShapeGeometry(sideWinBorderShape);
  sideWinBorderGeo.rotateY(-Math.PI / 2);

  for (const side of [-1, 1] as const) {
    // Dark rubber gasket frame + glossy driver cabin side window sitting cleanly proud of cab wall
    const borderMesh = new THREE.Mesh(sideWinBorderGeo, sideCabFrameMat);
    borderMesh.position.set(side * (hw + 0.022), 0, 0);
    g.add(borderMesh);

    const sideWin = new THREE.Mesh(sideWinGeo, sideCabGlassMat);
    sideWin.position.set(side * (hw + 0.036), 0, 0);
    g.add(sideWin);

    // Subtle vertical sliding-window divider mullion inside driver cab side window
    const cabMullion = new THREE.Mesh(
      new THREE.BoxGeometry(0.035, height - 1.54, 0.055),
      sideCabFrameMat
    );
    cabMullion.position.set(side * (hw + 0.042), 1.24 + (height - 1.54) * 0.5, 0.65);
    g.add(cabMullion);

    // On 1 Line & 2 Line: Iconic Twin Parallel Angled Royal-Blue & White Diagonal Stripes behind the cab window!
    if (variant === 'striped') {
      for (const stripe of [
        { zOff: 0.1, w: 0.24, mat: royalBlueMat },
        { zOff: 0.36, w: 0.14, mat: pearlWhiteMat },
        { zOff: 0.52, w: 0.2, mat: royalBlueMat },
      ]) {
        const stShape = new THREE.Shape();
        stShape.moveTo(stripe.zOff - 0.45, 0.1);
        stShape.lineTo(stripe.zOff - 0.45 + stripe.w, 0.1);
        stShape.lineTo(stripe.zOff + 0.05 + stripe.w, 1.18);
        stShape.lineTo(stripe.zOff + 0.05, 1.18);
        stShape.closePath();
        const stGeo = new THREE.ExtrudeGeometry(stShape, { depth: 0.03, bevelEnabled: false });
        stGeo.rotateY(-Math.PI / 2);
        const stMesh = new THREE.Mesh(stGeo, stripe.mat);
        stMesh.position.set(side * (hw + 0.025), 0, 0);
        g.add(stMesh);
      }

      // Crisp small flush brushed-silver side access handle behind A-pillar
      const handle = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.11, 0.2), brushedSilverMat);
      handle.position.set(side * (hw + 0.035), 1.02, noseLen - 0.85);
      g.add(handle);
    }

    // 6. Recessed Twin-Projector LED Headlight Pods + Warm Amber 4-LED Indicator Strips (100% Visible!)
    const podX = side * (visorBotW * 0.34);
    const podY = 0.8;
    const podZ = faceZAtY(podY) + 0.13;

    const podHousing = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.115, 0.28, 6, 12),
      new THREE.MeshStandardMaterial({ color: '#111827', metalness: 0.75, roughness: 0.22 })
    );
    podHousing.rotation.z = Math.PI / 2 + side * 0.16;
    podHousing.rotation.y = -side * 0.22;
    podHousing.position.set(podX, podY, podZ);
    g.add(podHousing);

    // Dual glowing white projector lenses inside each recessed pod
    for (const dx of [-0.09, 0.09]) {
      const lens = new THREE.Mesh(new THREE.SphereGeometry(0.06, 12, 10), headlightMat);
      lens.scale.set(1, 1, 0.48);
      lens.position.set(podX + dx, podY + 0.02, podZ + 0.085 - Math.abs(dx) * 0.12);
      g.add(lens);
    }

    // 4 warm-amber LED turn/marker dots tucked neatly along the lower/outer headlight bezel
    for (let d = 0; d < 4; d++) {
      const ledDot = new THREE.Mesh(new THREE.SphereGeometry(0.024, 8, 8), amberLedMat);
      ledDot.position.set(
        podX + side * (0.04 + d * 0.055) - side * 0.12,
        podY - 0.078,
        podZ + 0.09 - d * 0.012
      );
      g.add(ledDot);
    }

    // 7. Signature 4-Dot Vertical Amber LED Upper-Pillar Marker Light Strip
    for (let m = 0; m < 4; m++) {
      const markerY = height - 0.46 - m * 0.075;
      const markerZ = faceZAtY(markerY) + 0.135;
      const markerDot = new THREE.Mesh(new THREE.SphereGeometry(0.026, 8, 8), amberLedMat);
      markerDot.position.set(side * (visorTopW * 0.43), markerY, markerZ);
      g.add(markerDot);
    }
  }

  // 8. Sleek Diagonal Single-Blade Series 3 Windshield Wiper
  const wiperPivot = new THREE.Group();
  const wiperBaseY = 1.06;
  const wiperBaseZ = faceZAtY(wiperBaseY) + 0.16;
  wiperPivot.position.set(-0.2, wiperBaseY, wiperBaseZ);
  wiperPivot.rotation.x = noseRakeRad;
  const wiperArm = new THREE.Mesh(
    new THREE.BoxGeometry(0.038, 1.3, 0.032),
    new THREE.MeshStandardMaterial({ color: '#111827', metalness: 0.6, roughness: 0.35 })
  );
  wiperArm.position.set(0, 0.65, 0);
  wiperPivot.add(wiperArm);
  wiperPivot.rotation.z = -0.36;
  g.add(wiperPivot);
  if (options.wiperPivotOut) options.wiperPivotOut.pivot = wiperPivot;

  // 9. High-Contrast Illuminated LED Line Number & Destination Matrix (100% Unoccluded at Top of Windshield!)
  const headsignTex = createSoundTransitHeadsignTexture(options.lineBadge, options.destLabel);
  disposables.push(() => headsignTex.dispose());
  const hsY = height - 0.38;
  const hsZ = faceZAtY(hsY) + 0.15;
  const headsign = new THREE.Mesh(
    new THREE.PlaneGeometry(visorTopW * 0.78, 0.32),
    new THREE.MeshBasicMaterial({ map: headsignTex })
  );
  headsign.position.set(0, hsY, hsZ);
  headsign.rotation.x = noseRakeRad;
  g.add(headsign);

  // Subtle recessed low-profile automatic coupler pocket underneath the curved chin
  const couplerPocket = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.16, 0.24), glossBlackMaskMat);
  couplerPocket.position.set(0, 0.12, noseLen - 0.16);
  g.add(couplerPocket);
  const couplerPin = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.22, 10), chromeMat);
  couplerPin.rotation.x = Math.PI / 2;
  couplerPin.position.set(0, 0.12, noseLen - 0.02);
  g.add(couplerPin);

  return g;
}

/**
 * PHOTOREALISTIC SIEMENS S700 FRONT CAB (TriMet Portland MAX Lines)
 * - Smoothly curved corner shoulders & cheeks (NO sharp boxy edges, NO top semicircles!)
 * - Iconic glossy jet-black wrap-around smoked visor mask enclosing windshield + LED headsign + headlights
 * - Recessed twin projector LED headlights + glowing ruby/DRL strips + automatic Scharfenberg coupler
 */
function buildSculptedSoundTransitS700Front(
  lineNum: SoundTransitLineNum | null,
  width: number,
  height: number,
  disposables: Array<() => void>,
  options: {
    lineBadge: string;
    destLabel: string;
    accentOverride?: string;
    trimetTrain?: TrainSpec;
    wiperPivotOut?: { pivot: THREE.Object3D | null };
    headlightMatsOut?: THREE.MeshStandardMaterial[];
  }
): THREE.Group {
  const g = new THREE.Group();
  const hw = width * 0.5;
  const isTrimet = Boolean(options.trimetTrain);
  const pal = lineNum
    ? getSoundTransitPalette(lineNum, options.accentOverride)
    : {
        brand: '#0c2340',
        bumper: '#0c2340',
        waveLight: options.accentOverride || options.trimetTrain?.accentColor || '#0284c7',
        waveMid: options.trimetTrain?.secondaryColor || '#1e3a8a',
        waveDeep: '#0c2340',
        rail: '#071426',
        circle: options.accentOverride || options.trimetTrain?.accentColor || '#0284c7',
        carNum: '604A',
        routeTag: 'TRIMET PORTLAND MAX',
      };

  const whiteMat = new THREE.MeshPhysicalMaterial({
    color: '#f8fafc',
    metalness: 0.16,
    roughness: 0.16,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
  });
  const brandMat = new THREE.MeshPhysicalMaterial({
    color: pal.bumper,
    metalness: 0.28,
    roughness: 0.18,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
  });
  const accentWaveMat = new THREE.MeshStandardMaterial({
    color: pal.waveLight,
    emissive: pal.waveMid,
    emissiveIntensity: 0.26,
    roughness: 0.2,
  });
  const glossBlackVisorMat = new THREE.MeshPhysicalMaterial({
    color: '#060a14',
    metalness: 0.35,
    roughness: 0.1,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: '#bae6fd',
    metalness: 0.08,
    roughness: 0.03,
    clearcoat: 1.0,
    transparent: true,
    opacity: 0.18,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: '#e2e8f0',
    metalness: 0.92,
    roughness: 0.16,
  });
  const headlightMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    emissive: '#e0f2fe',
    emissiveIntensity: 4.0,
  });
  options.headlightMatsOut?.push(headlightMat);

  const redRimMat = new THREE.MeshStandardMaterial({
    color: '#ef4444',
    emissive: '#dc2626',
    emissiveIntensity: 2.2,
  });

  // 1. Sculpted Smoothly Rounded Lower Aerodynamic Bumper (True Siemens S700 curved corners!)
  const bumperShape = new THREE.Shape();
  bumperShape.moveTo(-hw, -0.28);
  bumperShape.lineTo(hw, -0.28);
  bumperShape.lineTo(hw, 0.85);
  bumperShape.bezierCurveTo(hw, 1.98, hw * 0.82, 2.52, hw * 0.44, 2.66);
  bumperShape.quadraticCurveTo(0, 2.82, -hw * 0.44, 2.66);
  bumperShape.bezierCurveTo(-hw * 0.82, 2.52, -hw, 1.98, -hw, 0.85);
  bumperShape.closePath();

  const bumperGeo = new THREE.ExtrudeGeometry(bumperShape, {
    depth: 0.88,
    bevelEnabled: true,
    bevelThickness: 0.19,
    bevelSize: 0.11,
    bevelSegments: 7,
    curveSegments: 30,
  });
  bumperGeo.rotateX(Math.PI / 2);
  const bumperMesh = new THREE.Mesh(bumperGeo, brandMat);
  bumperMesh.position.set(0, 1.02, 0);
  bumperMesh.castShadow = true;
  g.add(bumperMesh);

  // Flowing aqua/accent wave collar seamlessly wrapping the curved front nose
  const waveCollarGeo = new THREE.ExtrudeGeometry(bumperShape, {
    depth: 0.14,
    bevelEnabled: true,
    bevelThickness: 0.05,
    bevelSize: 0.04,
    bevelSegments: 5,
    curveSegments: 30,
  });
  waveCollarGeo.rotateX(Math.PI / 2);
  const waveCollar = new THREE.Mesh(waveCollarGeo, accentWaveMat);
  waveCollar.position.set(0, 1.18, 0);
  g.add(waveCollar);

  // Conformal curved SoundTransit / TriMet front emblem plate
  const bumperTex =
    isTrimet && options.trimetTrain
      ? createTrimetBumperTexture(options.trimetTrain, options.accentOverride || options.trimetTrain.accentColor)
      : createSoundTransitBumperTexture(lineNum ?? '2', options.accentOverride);
  disposables.push(() => bumperTex.dispose());
  const logoArcGeo = new THREE.CylinderGeometry(2.68, 2.68, 0.62, 32, 1, true, -0.42, 0.84);
  const logoArc = new THREE.Mesh(logoArcGeo, new THREE.MeshBasicMaterial({ map: bumperTex }));
  logoArc.position.set(0, 0.56, 0.14);
  g.add(logoArc);

  // Detailed Scharfenberg Automatic Coupler + Lower Track Cowcatcher Skirt
  const couplerHousing = new THREE.Mesh(new THREE.CapsuleGeometry(0.14, 0.48, 6, 12), glossBlackVisorMat);
  couplerHousing.rotation.z = Math.PI / 2;
  couplerHousing.position.set(0, 0.16, 2.64);
  g.add(couplerHousing);
  const couplerHead = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.32, 12), chromeMat);
  couplerHead.rotation.x = Math.PI / 2;
  couplerHead.position.set(0, 0.14, 2.86);
  g.add(couplerHead);

  // 2. Smoothly Curved Corner Cheeks & Rounded S700 A-Pillars (ZERO square boxes!)
  for (const side of [-1, 1]) {
    // Smooth cylindrical rear join fillet sealing flush with lead/tail car body
    const rearJoin = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16, 0.16, height + 0.06, 14),
      whiteMat
    );
    rearJoin.scale.set(0.85, 1, 1.35);
    rearJoin.position.set(side * (hw - 0.09), height * 0.5 + 0.06, -0.1);
    g.add(rearJoin);

    // Rounded lower white body beltline smoothly meeting the black visor
    const cheek = new THREE.Mesh(new THREE.CapsuleGeometry(0.12, 1.95, 6, 12), whiteMat);
    cheek.rotation.x = Math.PI / 2;
    cheek.position.set(side * (hw - 0.08), 1.28, 0.82);
    g.add(cheek);

    // Flush dark smoked side cab quarter window
    const sideGlass = new THREE.Mesh(new THREE.PlaneGeometry(1.52, 1.58), glassMat);
    sideGlass.position.set(side * (hw - 0.02), 2.12, 0.68);
    sideGlass.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2;
    g.add(sideGlass);

    // Smoothly rounded cylindrical-profile slanted A-pillar (iconic curved Siemens S700 corner!)
    const roundedAPillar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.22, 2.08, 16),
      whiteMat
    );
    roundedAPillar.position.set(side * (hw * 0.87), 2.14, 1.92);
    roundedAPillar.rotation.x = -0.23;
    roundedAPillar.rotation.z = side * 0.08;
    g.add(roundedAPillar);

    // Gloss-black wrap-around visor edge hugging the rounded A-pillar
    const visorEdge = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.13, 1.98, 12),
      glossBlackVisorMat
    );
    visorEdge.position.set(side * (hw * 0.76), 2.13, 2.1);
    visorEdge.rotation.x = -0.23;
    visorEdge.rotation.z = side * 0.05;
    g.add(visorEdge);

    // Sleek streamlined Siemens S700 side camera / mirror winglet
    const mirrorArm = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.055, 0.055), glossBlackVisorMat);
    mirrorArm.position.set(side * (hw + 0.09), 2.38, 1.62);
    const mirrorPod = new THREE.Mesh(new THREE.CapsuleGeometry(0.065, 0.24, 6, 12), glossBlackVisorMat);
    mirrorPod.position.set(side * (hw + 0.22), 2.28, 1.62);
    g.add(mirrorArm, mirrorPod);
  }

  // 3. Smoothly Curved Aerodynamic Roof Forehead Brow (matches curved roof height cleanly — NO semicircle!)
  const roofBrowShape = new THREE.Shape();
  roofBrowShape.moveTo(-hw * 0.96, -0.28);
  roofBrowShape.lineTo(hw * 0.96, -0.28);
  roofBrowShape.lineTo(hw * 0.92, 0.98);
  roofBrowShape.bezierCurveTo(hw * 0.86, 1.72, hw * 0.68, 2.08, hw * 0.36, 2.18);
  roofBrowShape.quadraticCurveTo(0, 2.28, -hw * 0.36, 2.18);
  roofBrowShape.bezierCurveTo(-hw * 0.68, 2.08, -hw * 0.86, 1.72, -hw * 0.92, 0.98);
  roofBrowShape.closePath();

  const roofBrowGeo = new THREE.ExtrudeGeometry(roofBrowShape, {
    depth: 0.3,
    bevelEnabled: true,
    bevelThickness: 0.18,
    bevelSize: 0.12,
    bevelSegments: 7,
    curveSegments: 30,
  });
  roofBrowGeo.rotateX(Math.PI / 2);
  const roofBrow = new THREE.Mesh(roofBrowGeo, brandMat);
  roofBrow.position.set(0, height + 0.14, 0);
  g.add(roofBrow);

  // Center upper LED marker lamp flush in roof crown
  const crownLamp = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.42, 6, 10), headlightMat);
  crownLamp.rotation.z = Math.PI / 2;
  crownLamp.position.set(0, height + 0.04, 2.04);
  crownLamp.rotation.x = 0.42;
  g.add(crownLamp);

  // 4. Glossy Jet-Black Wrap-Around Rounded Visor Surround + Panoramic Raked Windshield + Wiper
  const topVisor = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.12, width * 0.68, 6, 14),
    glossBlackVisorMat
  );
  topVisor.rotation.z = Math.PI / 2;
  topVisor.position.set(0, height - 0.18, 1.94);
  g.add(topVisor);

  const botVisor = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.14, width * 0.74, 6, 14),
    glossBlackVisorMat
  );
  botVisor.rotation.z = Math.PI / 2;
  botVisor.position.set(0, 1.32, 2.38);
  g.add(botVisor);

  // Visible Driver Cab Desk & Operator Seat behind the transparent S700/TriMet windshield
  const s700Dash = new THREE.Mesh(
    new THREE.BoxGeometry(width * 0.68, 0.38, 0.66),
    new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.45 })
  );
  s700Dash.position.set(0, 1.48, 1.46);
  g.add(s700Dash);
  const s700Screen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.64, 0.16),
    new THREE.MeshBasicMaterial({ color: '#38bdf8' })
  );
  s700Screen.position.set(0, 1.66, 1.24);
  s700Screen.rotation.x = -0.5;
  g.add(s700Screen);
  const s700Seat = new THREE.Mesh(
    new THREE.BoxGeometry(0.52, 0.78, 0.48),
    new THREE.MeshStandardMaterial({ color: '#1e3a5f', roughness: 0.7 })
  );
  s700Seat.position.set(0, 1.72, 0.52);
  g.add(s700Seat);

  const windshield = new THREE.Mesh(new THREE.PlaneGeometry(width * 0.74, 1.62), glassMat);
  windshield.position.set(0, 2.1, 2.16);
  windshield.rotation.x = -0.23;
  g.add(windshield);

  // Animated pantograph-style Siemens S700 front wiper
  const wiperPivot = new THREE.Group();
  wiperPivot.position.set(0.32, 1.44, 2.32);
  wiperPivot.rotation.x = -0.23;
  const wiperArm = new THREE.Mesh(new THREE.BoxGeometry(0.04, 1.24, 0.035), glossBlackVisorMat);
  wiperArm.position.set(0, 0.58, 0);
  wiperPivot.add(wiperArm);
  wiperPivot.rotation.z = 0.36;
  g.add(wiperPivot);
  if (options.wiperPivotOut) options.wiperPivotOut.pivot = wiperPivot;

  // 5. Recessed Glowing LED Destination Matrix inside upper black visor
  const headsignTex = createSoundTransitHeadsignTexture(options.lineBadge, options.destLabel);
  disposables.push(() => headsignTex.dispose());
  const headsign = new THREE.Mesh(
    new THREE.PlaneGeometry(width * 0.72, 0.34),
    new THREE.MeshBasicMaterial({ map: headsignTex })
  );
  headsign.position.set(0, height - 0.38, 2.04);
  headsign.rotation.x = -0.23;
  g.add(headsign);

  // Illuminated run-number plate
  const runBox = new THREE.Mesh(
    new THREE.BoxGeometry(0.3, 0.18, 0.05),
    new THREE.MeshStandardMaterial({ color: '#f97316', emissive: '#ea580c', emissiveIntensity: 2.2 })
  );
  runBox.position.set(-0.84, 1.54, 2.28);
  g.add(runBox);

  // 6. Sculpted Twin Angled Siemens S700 Projector LED Headlight Pods with Red Lower Edge Trim
  for (const side of [-1, 1]) {
    const pod = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.28, 0.2), glossBlackVisorMat);
    pod.position.set(side * 0.78, 1.32, 2.48);
    pod.rotation.y = -side * 0.28;
    g.add(pod);

    // Twin round projector lenses inside pod
    for (const dx of [-0.15, 0.15]) {
      const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.08, 14), headlightMat);
      lens.rotation.x = Math.PI / 2;
      lens.position.set(side * 0.78 + dx, 1.36, 2.57 - Math.abs(dx) * 0.16);
      lens.rotation.y = -side * 0.28;
      g.add(lens);
    }

    const redBar = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.045, 0.08), redRimMat);
    redBar.position.set(side * 0.78, 1.24, 2.57);
    redBar.rotation.y = -side * 0.28;
    g.add(redBar);
  }

  return g;
}

/**
 * 100% REDESIGNED CURVED-CORNER FRONT CAB FOR ALL MAGLEV & 15 NYC SUBWAY R211 TRAINS!
 * - Zero boxy edges, zero half-semicircles!
 * - Smooth curved corner cheeks, sleek glossy jet-black wrap-around cockpit visor mask
 * - Authentic MTA R211 circular line bullet & stainless-steel handrails on NYC subways
 * - Authentic branded high-speed crests & sculpted Shinkansen/SCMaglev noses on ALL Maglev tiers (starter → titan)!
 */
/**
 * Builds a COMPLETELY UNIQUE 3D Front Nose & Cab Architecture tailored to each train's
 * manufacturer blueprint (bullet needle, duckbill wing, European chisel wedge, panoramic dome,
 * double-deck bi-level, high-hood diesel locomotive, rounded deep-level tube, flat pixel metro,
 * streetcar, or wrap-around maglev) — ALWAYS with transparent see-through front glass!
 */
function buildSmoothCurvedMaglevNose(
  train: TrainSpec,
  width: number,
  height: number,
  disposables: Array<() => void>,
  options: {
    accentOverride?: string;
    wiperPivotOut?: { pivot: THREE.Object3D | null };
    headlightMatsOut?: THREE.MeshStandardMaterial[];
  }
): THREE.Group {
  const g = new THREE.Group();
  const design = getTrainDesignSpec(train.id);
  const hw = width * 0.5;
  const accent = options.accentOverride || train.accentColor;
  const nycBullet = getNycSubwayBullet(train.id);
  const arch = design.noseArchetype;
  const L = design.noseLengthM;

  const primaryMat = new THREE.MeshPhysicalMaterial({
    color: nycBullet ? '#cfd8e3' : train.primaryColor,
    metalness: design.trimMetallic,
    roughness: nycBullet ? 0.22 : 0.16,
    clearcoat: 1.0,
    clearcoatRoughness: 0.07,
  });
  const secondaryMat = new THREE.MeshPhysicalMaterial({
    color: nycBullet ? '#0039a6' : train.secondaryColor,
    metalness: Math.min(0.85, design.trimMetallic + 0.06),
    roughness: 0.2,
    clearcoat: 0.95,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: accent,
    emissive: accent,
    emissiveIntensity: 0.56,
    roughness: 0.2,
  });
  const glossBlackMat = new THREE.MeshPhysicalMaterial({
    color: '#060a14',
    metalness: 0.35,
    roughness: 0.1,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: '#bae6fd',
    metalness: 0.08,
    roughness: 0.03,
    clearcoat: 1.0,
    transparent: true,
    opacity: 0.16,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: '#e2e8f0',
    metalness: 0.9,
    roughness: 0.18,
  });
  const headlightMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    emissive: '#e0f2fe',
    emissiveIntensity: 3.8,
  });
  options.headlightMatsOut?.push(headlightMat);

  // Build unique lower nose planform shape according to archetype!
  const lowerShape = new THREE.Shape();
  if (arch === 'bullet_needle') {
    // Razor-long sculpted Japanese L0 / E5 / Quantum needle prow
    lowerShape.moveTo(-hw, -0.28);
    lowerShape.lineTo(hw, -0.28);
    lowerShape.lineTo(hw * 0.96, L * 0.24);
    lowerShape.bezierCurveTo(hw * 0.78, L * 0.62, hw * 0.38, L * 0.88, hw * 0.12, L * 0.99);
    lowerShape.quadraticCurveTo(0, L * 1.05, -hw * 0.12, L * 0.99);
    lowerShape.bezierCurveTo(-hw * 0.38, L * 0.88, -hw * 0.78, L * 0.62, -hw * 0.96, L * 0.24);
    lowerShape.closePath();
  } else if (arch === 'chisel_wedge') {
    // Sharp angular European TGV M / ICE 3 / Frecciarossa / Titan faceted wedge
    lowerShape.moveTo(-hw, -0.28);
    lowerShape.lineTo(hw, -0.28);
    lowerShape.lineTo(hw * 0.95, L * 0.34);
    lowerShape.lineTo(hw * 0.52, L * 0.88);
    lowerShape.lineTo(hw * 0.22, L * 1.0);
    lowerShape.lineTo(-hw * 0.22, L * 1.0);
    lowerShape.lineTo(-hw * 0.52, L * 0.88);
    lowerShape.lineTo(-hw * 0.95, L * 0.34);
    lowerShape.closePath();
  } else if (arch === 'duckbill_wing') {
    // Sculpted Shinkansen N700S / E6 / E7 / Fuxing stepped dual-wing duckbill
    lowerShape.moveTo(-hw, -0.28);
    lowerShape.lineTo(hw, -0.28);
    lowerShape.lineTo(hw * 0.98, L * 0.28);
    lowerShape.bezierCurveTo(hw * 0.92, L * 0.68, hw * 0.58, L * 0.86, hw * 0.26, L * 0.98);
    lowerShape.quadraticCurveTo(0, L * 1.04, -hw * 0.26, L * 0.98);
    lowerShape.bezierCurveTo(-hw * 0.58, L * 0.86, -hw * 0.92, L * 0.68, -hw * 0.98, L * 0.28);
    lowerShape.closePath();
  } else if (arch === 'flat_metro') {
    // Authentic flat-fronted NYC Subway / Chicago L / Tokyo Yamanote bulkhead
    lowerShape.moveTo(-hw, -0.28);
    lowerShape.lineTo(hw, -0.28);
    lowerShape.lineTo(hw, L * 0.76);
    lowerShape.quadraticCurveTo(hw, L * 0.98, hw * 0.82, L * 0.99);
    lowerShape.lineTo(-hw * 0.82, L * 0.99);
    lowerShape.quadraticCurveTo(-hw, L * 0.98, -hw, L * 0.76);
    lowerShape.closePath();
  } else if (arch === 'diesel_aero_loco') {
    // Muscular high-hood North American Siemens Charger / UP Express / WES locomotive prow
    lowerShape.moveTo(-hw, -0.28);
    lowerShape.lineTo(hw, -0.28);
    lowerShape.lineTo(hw * 0.98, L * 0.56);
    lowerShape.lineTo(hw * 0.72, L * 0.94);
    lowerShape.lineTo(hw * 0.42, L * 1.02);
    lowerShape.lineTo(-hw * 0.42, L * 1.02);
    lowerShape.lineTo(-hw * 0.72, L * 0.94);
    lowerShape.lineTo(-hw * 0.98, L * 0.56);
    lowerShape.closePath();
  } else if (arch === 'tube_rounded' || arch === 'streetcar_classic') {
    // Compact rounded barrel / streetcar curved front
    lowerShape.moveTo(-hw, -0.28);
    lowerShape.lineTo(hw, -0.28);
    lowerShape.lineTo(hw * 0.96, L * 0.48);
    lowerShape.bezierCurveTo(hw * 0.92, L * 0.86, hw * 0.64, L * 0.98, 0, L * 1.02);
    lowerShape.bezierCurveTo(-hw * 0.64, L * 0.98, -hw * 0.92, L * 0.86, -hw * 0.96, L * 0.48);
    lowerShape.closePath();
  } else {
    // Smooth wide aerodynamic maglev / panoramic dome / bi-level base
    lowerShape.moveTo(-hw, -0.28);
    lowerShape.lineTo(hw, -0.28);
    lowerShape.lineTo(hw, L * 0.34);
    lowerShape.bezierCurveTo(hw, L * 0.78, hw * 0.74, L * 0.96, hw * 0.34, L * 1.0);
    lowerShape.quadraticCurveTo(0, L * 1.06, -hw * 0.34, L * 1.0);
    lowerShape.bezierCurveTo(-hw * 0.74, L * 0.96, -hw, L * 0.78, -hw, L * 0.34);
    lowerShape.closePath();
  }

  const lowerDepth = arch === 'diesel_aero_loco' ? 1.34 : arch === 'bilevel_commuter' ? 1.2 : 0.94;
  const lowerGeo = new THREE.ExtrudeGeometry(lowerShape, {
    depth: lowerDepth,
    bevelEnabled: true,
    bevelThickness: arch === 'flat_metro' ? 0.12 : 0.22,
    bevelSize: arch === 'flat_metro' ? 0.08 : 0.12,
    bevelSegments: 7,
    curveSegments: 30,
  });
  lowerGeo.rotateX(Math.PI / 2);
  const lowerMesh = new THREE.Mesh(lowerGeo, nycBullet ? secondaryMat : primaryMat);
  lowerMesh.position.set(0, lowerDepth + 0.08, 0);
  lowerMesh.castShadow = true;
  g.add(lowerMesh);

  // Silky-smooth aerodynamic nose prow dome blending the lower nose tip smoothly upward (zero blocky edge!)
  if (arch !== 'flat_metro') {
    const prowDome = new THREE.Mesh(
      new THREE.SphereGeometry(hw * 0.86, 26, 18, 0, Math.PI * 2, 0, Math.PI * 0.54),
      nycBullet ? secondaryMat : primaryMat
    );
    prowDome.scale.set(1.06, 0.54, Math.max(0.68, (L * 0.72) / Math.max(1.2, hw)));
    prowDome.position.set(0, lowerDepth * 0.72, L * 0.36);
    g.add(prowDome);
  }

  // Flowing accent ribbon wrapping around nose with smooth rounded edges
  const stripeGeo = new THREE.ExtrudeGeometry(lowerShape, {
    depth: 0.13,
    bevelEnabled: true,
    bevelThickness: 0.045,
    bevelSize: 0.04,
    bevelSegments: 4,
    curveSegments: 28,
  });
  stripeGeo.rotateX(Math.PI / 2);
  const stripeMesh = new THREE.Mesh(stripeGeo, accentMat);
  stripeMesh.position.set(0, lowerDepth + 0.22, 0);
  g.add(stripeMesh);

  // Aerodynamic splitter or rounded cowcatcher bumper
  const splitterGeo = new THREE.ExtrudeGeometry(lowerShape, {
    depth: arch === 'diesel_aero_loco' ? 0.3 : 0.15,
    bevelEnabled: true,
    bevelThickness: 0.06,
    bevelSize: 0.05,
    bevelSegments: 4,
    curveSegments: 28,
  });
  splitterGeo.rotateX(Math.PI / 2);
  const splitterMesh = new THREE.Mesh(splitterGeo, glossBlackMat);
  splitterMesh.position.set(0, arch === 'diesel_aero_loco' ? 0.36 : 0.22, 0.03);
  splitterMesh.scale.set(0.97, 1, 0.99);
  g.add(splitterMesh);

  // Archetype-specific signature 3D sculpting!
  if (arch === 'duckbill_wing' || arch === 'bullet_needle') {
    // Raised central aerodynamic ridge & twin side cheek strakes (Shinkansen N700S / E5 / L0 / Fuxing)
    const ridgeLen = L * 0.56;
    const ridge = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.58, ridgeLen, 16),
      primaryMat
    );
    ridge.rotation.x = Math.PI / 2 + 0.14;
    ridge.scale.set(1.55, 1.0, 0.52);
    ridge.position.set(0, lowerDepth + 0.24, L * 0.58);
    g.add(ridge);

    for (const side of [-1, 1]) {
      const strake = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.34, L * 0.42), secondaryMat);
      strake.position.set(side * (hw * 0.72), lowerDepth + 0.16, L * 0.52);
      strake.rotation.y = -side * 0.28;
      g.add(strake);
    }
  } else if (arch === 'diesel_aero_loco') {
    // High-hood locomotive radiator grille, yellow/accent chevron snowplow & heavy brow visor
    const grille = new THREE.Mesh(new THREE.BoxGeometry(width * 0.52, 0.54, 0.12), glossBlackMat);
    grille.position.set(0, 0.88, L * 1.0);
    g.add(grille);
    for (let gy = -0.18; gy <= 0.18; gy += 0.09) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(width * 0.48, 0.03, 0.15), chromeMat);
      slat.position.set(0, 0.88 + gy, L * 1.01);
      g.add(slat);
    }
  } else if (arch === 'bilevel_commuter') {
    // Towering double-deck upper observation eyebrow & upper-deck flush twin windows
    const upperDeckCap = new THREE.Mesh(
      new THREE.BoxGeometry(width * 0.88, 0.72, L * 0.48),
      secondaryMat
    );
    upperDeckCap.position.set(0, height - 0.36, L * 0.14);
    g.add(upperDeckCap);
    const upperGlass = new THREE.Mesh(new THREE.PlaneGeometry(width * 0.78, 0.44), glassMat);
    upperGlass.position.set(0, height - 0.42, L * 0.39);
    upperGlass.rotation.x = -0.28;
    g.add(upperGlass);
  } else if (arch === 'maglev_wrap') {
    // Wide electromagnetic wrap-around side fairings hugging the guideway!
    for (const side of [-1, 1]) {
      const wrapFin = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.62, L * 0.85), secondaryMat);
      wrapFin.position.set(side * (hw + 0.06), 0.38, L * 0.34);
      g.add(wrapFin);
    }
  }

  // Side aerodynamic intake gills / cooling louvers
  if (design.hasSideGills) {
    for (const side of [-1, 1]) {
      for (let gi = 0; gi < 3; gi++) {
        const gill = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.36, 0.16), glossBlackMat);
        gill.position.set(side * (hw - 0.02), 1.02, 0.25 + gi * 0.34);
        gill.rotation.x = 0.25;
        g.add(gill);
      }
    }
  }

  // Front nose brand crest or flat-metro grab rails / coupler
  if (design.hasFrontCoupler) {
    const coupler = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.26, 0.42), glossBlackMat);
    coupler.position.set(0, 0.2, L * 1.03);
    g.add(coupler);
  }
  if (design.hasFrontGrabRails) {
    for (const side of [-1, 1]) {
      const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 1.45, 10), chromeMat);
      rail.position.set(side * 0.44, 1.88, L * 0.9);
      g.add(rail);
    }
  }
  if (!nycBullet) {
    const emblemTex = createMaglevNoseEmblemTexture(train, accent);
    disposables.push(() => emblemTex.dispose());
    const emblemMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(Math.min(1.42, width * 0.44), 0.42),
      new THREE.MeshBasicMaterial({ map: emblemTex })
    );
    emblemMesh.position.set(0, arch === 'diesel_aero_loco' ? 1.38 : 0.72, L * 1.01);
    emblemMesh.rotation.x = -0.14;
    g.add(emblemMesh);
  }

  // 2. Smoothly Sloped Upper Hood Fairing
  const hoodScaleZ = arch === 'flat_metro' ? 0.94 : arch === 'bullet_needle' ? 0.72 : 0.84;
  const hoodShape = new THREE.Shape();
  hoodShape.moveTo(-hw * 0.96, -0.24);
  hoodShape.lineTo(hw * 0.96, -0.24);
  hoodShape.lineTo(hw * 0.92, L * 0.26 * hoodScaleZ);
  hoodShape.bezierCurveTo(
    hw * 0.84,
    L * 0.64 * hoodScaleZ,
    hw * 0.62,
    L * 0.82 * hoodScaleZ,
    hw * 0.28,
    L * 0.92 * hoodScaleZ
  );
  hoodShape.quadraticCurveTo(0, L * 0.97 * hoodScaleZ, -hw * 0.28, L * 0.92 * hoodScaleZ);
  hoodShape.bezierCurveTo(
    -hw * 0.62,
    L * 0.82 * hoodScaleZ,
    -hw * 0.84,
    L * 0.64 * hoodScaleZ,
    -hw * 0.92,
    L * 0.26 * hoodScaleZ
  );
  hoodShape.closePath();

  const hoodGeo = new THREE.ExtrudeGeometry(hoodShape, {
    depth: 0.22,
    bevelEnabled: true,
    bevelThickness: 0.16,
    bevelSize: 0.1,
    bevelSegments: 6,
    curveSegments: 28,
  });
  hoodGeo.rotateX(Math.PI / 2);
  const hoodMesh = new THREE.Mesh(hoodGeo, primaryMat);
  hoodMesh.position.set(0, lowerDepth + 0.42, 0);
  g.add(hoodMesh);

  // 3. Smoothly Rounded Roof Forehead Brow
  const browFrontFactor =
    arch === 'flat_metro'
      ? 0.92
      : arch === 'bullet_needle'
      ? 0.44
      : arch === 'chisel_wedge'
      ? 0.5
      : arch === 'panoramic_dome'
      ? 0.56
      : 0.62;
  const browShape = new THREE.Shape();
  browShape.moveTo(-hw * 0.96, -0.28);
  browShape.lineTo(hw * 0.96, -0.28);
  browShape.lineTo(hw * 0.92, L * 0.22);
  browShape.bezierCurveTo(
    hw * 0.84,
    L * (browFrontFactor * 0.72),
    hw * 0.6,
    L * (browFrontFactor * 0.92),
    hw * 0.3,
    L * browFrontFactor
  );
  browShape.quadraticCurveTo(0, L * (browFrontFactor + 0.05), -hw * 0.3, L * browFrontFactor);
  browShape.bezierCurveTo(
    -hw * 0.6,
    L * (browFrontFactor * 0.92),
    -hw * 0.84,
    L * (browFrontFactor * 0.72),
    -hw * 0.92,
    L * 0.22
  );
  browShape.closePath();

  const browGeo = new THREE.ExtrudeGeometry(browShape, {
    depth: 0.28,
    bevelEnabled: true,
    bevelThickness: 0.18,
    bevelSize: 0.12,
    bevelSegments: 7,
    curveSegments: 28,
  });
  browGeo.rotateX(Math.PI / 2);
  const browMesh = new THREE.Mesh(browGeo, secondaryMat);
  browMesh.position.set(0, height + 0.12, 0);
  g.add(browMesh);

  // Center top LED beacon (rounded capsule)
  const crownLamp = new THREE.Mesh(new THREE.CapsuleGeometry(0.05, 0.38, 6, 10), headlightMat);
  crownLamp.rotation.z = Math.PI / 2;
  crownLamp.position.set(0, height + 0.02, L * browFrontFactor);
  crownLamp.rotation.x = 0.42;
  g.add(crownLamp);

  // 4. Curved Corner A-Pillars + Seamless Rounded Collar + Transparent Cab Side Glass
  const sideWinLen = Math.max(1.0, L * (browFrontFactor * 0.78));
  const aPillarZ = L * browFrontFactor;
  const wsBaseY = lowerDepth + 0.44;
  const wsTopY = height - 0.18;
  const wsSpanY = Math.max(1.15, wsTopY - wsBaseY);
  const wsZBot = L * (hoodScaleZ * 0.88);
  const wsZTop = L * browFrontFactor;
  const wsSlopeRad = -Math.atan2(Math.max(0.08, wsZBot - wsZTop), wsSpanY);
  const wsMidY = (wsBaseY + wsTopY) * 0.5;
  const wsMidZ = (wsZBot + wsZTop) * 0.5;
  const wsDiagH = Math.hypot(wsZBot - wsZTop, wsSpanY);

  for (const side of [-1, 1]) {
    // Smooth cylindrical vertical collar fillet blending nose & tail flush into coach body!
    const rearJoin = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16, 0.16, height + 0.06, 14),
      primaryMat
    );
    rearJoin.scale.set(0.85, 1, 1.35);
    rearJoin.position.set(side * (hw - 0.09), height * 0.5 + 0.06, -0.1);
    g.add(rearJoin);

    // Smooth curved cheek fairing along side beltline
    const sideCheek = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.12, Math.max(0.6, sideWinLen * 0.92), 6, 12),
      primaryMat
    );
    sideCheek.rotation.x = Math.PI / 2;
    sideCheek.position.set(side * (hw - 0.07), wsBaseY - 0.04, sideWinLen * 0.44);
    g.add(sideCheek);

    const sideGlass = new THREE.Mesh(new THREE.PlaneGeometry(sideWinLen, wsSpanY * 0.9), glassMat);
    sideGlass.position.set(side * (hw - 0.03), wsMidY, sideWinLen * 0.42);
    sideGlass.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2;
    g.add(sideGlass);

    const aPillar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.17, 0.21, wsDiagH * 1.04, 16),
      primaryMat
    );
    aPillar.position.set(side * (hw * 0.84), wsMidY, wsMidZ);
    aPillar.rotation.x = wsSlopeRad;
    aPillar.rotation.z = side * 0.09;
    g.add(aPillar);

    const innerVisor = new THREE.Mesh(
      new THREE.CylinderGeometry(0.095, 0.115, wsDiagH * 0.98, 12),
      glossBlackMat
    );
    innerVisor.position.set(side * (hw * 0.74), wsMidY, wsMidZ + 0.1);
    innerVisor.rotation.x = wsSlopeRad;
    innerVisor.rotation.z = side * 0.06;
    g.add(innerVisor);
  }

  // 5. Recessed Panoramic Transparent Front Windshield + Rounded Capsule Bezels + Visible Driver Cab Interior
  const topBezel = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.11, width * 0.66, 6, 14),
    glossBlackMat
  );
  topBezel.rotation.z = Math.PI / 2;
  topBezel.position.set(0, wsTopY, wsZTop);
  g.add(topBezel);

  const botBezel = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.13, width * 0.74, 6, 14),
    glossBlackMat
  );
  botBezel.rotation.z = Math.PI / 2;
  botBezel.position.set(0, wsBaseY, wsZBot);
  g.add(botBezel);

  // Visible Driver Cab Desk, Illuminated Displays & Seat behind transparent front windshield!
  const magDash = new THREE.Mesh(
    new THREE.BoxGeometry(width * 0.64, 0.34, 0.6),
    new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.42 })
  );
  magDash.position.set(0, wsBaseY + 0.14, Math.max(0.32, wsZBot * 0.56));
  g.add(magDash);
  const magPfd = new THREE.Mesh(
    new THREE.PlaneGeometry(0.68, 0.16),
    new THREE.MeshBasicMaterial({ color: accent })
  );
  magPfd.position.set(0, wsBaseY + 0.32, Math.max(0.26, wsZBot * 0.48));
  magPfd.rotation.x = -0.5;
  g.add(magPfd);
  const magSeat = new THREE.Mesh(
    new THREE.BoxGeometry(0.5, 0.74, 0.44),
    new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.72 })
  );
  magSeat.position.set(0, wsBaseY + 0.36, Math.max(0.18, wsZBot * 0.24));
  g.add(magSeat);

  // Transparent Front Glass (wide panoramic dome or classic split windshield for flat metro/diesel!)
  const windshield = new THREE.Mesh(
    new THREE.PlaneGeometry(width * (arch === 'panoramic_dome' ? 0.82 : 0.72), wsDiagH * 0.96),
    glassMat
  );
  windshield.position.set(0, wsMidY, wsMidZ);
  windshield.rotation.x = wsSlopeRad;
  g.add(windshield);

  if (arch === 'flat_metro' || arch === 'diesel_aero_loco') {
    // Thin vertical center mullion bar on flat metro/diesel cabs for unmistakable silhouette
    const centerBar = new THREE.Mesh(
      new THREE.BoxGeometry(0.09, wsDiagH * 0.94, 0.08),
      glossBlackMat
    );
    centerBar.position.set(0, wsMidY, wsMidZ + 0.02);
    centerBar.rotation.x = wsSlopeRad;
    g.add(centerBar);
  }

  const accentBar = new THREE.Mesh(new THREE.BoxGeometry(width * 0.62, 0.06, 0.08), accentMat);
  accentBar.position.set(0, wsTopY - 0.1, wsZTop + 0.03);
  accentBar.rotation.x = wsSlopeRad;
  g.add(accentBar);

  // Animated wiper pivot
  const wiperPivot = new THREE.Group();
  wiperPivot.position.set(0.26, wsBaseY + 0.08, wsZBot + 0.02);
  wiperPivot.rotation.x = wsSlopeRad;
  const wiperArm = new THREE.Mesh(new THREE.BoxGeometry(0.038, Math.min(1.12, wsDiagH * 0.68), 0.035), glossBlackMat);
  wiperArm.position.set(0, Math.min(0.5, wsDiagH * 0.32), 0);
  wiperPivot.add(wiperArm);
  wiperPivot.rotation.z = 0.34;
  g.add(wiperPivot);
  if (options.wiperPivotOut) options.wiperPivotOut.pivot = wiperPivot;

  // 6. UNIQUE PER-TRAIN HEADLIGHT SIGNATURES (8 distinct optical clusters!)
  const hlY = lowerDepth * 0.92;
  const hlZ = L * (arch === 'flat_metro' ? 0.98 : 0.88);
  const hlX = hw * (arch === 'bullet_needle' ? 0.44 : 0.56);

  if (design.headlightStyle === 'wide_bar_cyber') {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(width * 0.68, 0.12, 0.16), headlightMat);
    bar.position.set(0, hlY + 0.18, hlZ + 0.04);
    g.add(bar);
    const subBar = new THREE.Mesh(new THREE.BoxGeometry(width * 0.56, 0.05, 0.14), accentMat);
    subBar.position.set(0, hlY + 0.05, hlZ + 0.06);
    g.add(subBar);
  } else {
    for (const side of [-1, 1]) {
      const yaw = arch === 'flat_metro' ? 0 : -side * 0.34;
      if (design.headlightStyle === 'twin_round_classic') {
        for (const dx of [-0.14, 0.14]) {
          const bezel = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.12, 16), chromeMat);
          bezel.rotation.x = Math.PI / 2;
          bezel.position.set(side * hlX + dx, hlY + 0.1, hlZ);
          g.add(bezel);
          const bulb = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.14, 14), headlightMat);
          bulb.rotation.x = Math.PI / 2;
          bulb.position.set(side * hlX + dx, hlY + 0.1, hlZ + 0.02);
          g.add(bulb);
        }
      } else if (design.headlightStyle === 'halo_ring') {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.032, 10, 20), accentMat);
        ring.position.set(side * hlX, hlY + 0.14, hlZ + 0.04);
        ring.rotation.y = yaw;
        g.add(ring);
        const core = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.08, 12), headlightMat);
        core.rotation.x = Math.PI / 2;
        core.position.set(side * hlX, hlY + 0.14, hlZ + 0.02);
        g.add(core);
      } else if (design.headlightStyle === 'vertical_stack') {
        const stack = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.54, 0.16), glossBlackMat);
        stack.position.set(side * hlX, hlY + 0.24, hlZ);
        stack.rotation.y = yaw;
        g.add(stack);
        for (const dy of [-0.14, 0.0, 0.14]) {
          const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.09, 0.18), dy < 0 ? accentMat : headlightMat);
          lamp.position.set(side * hlX, hlY + 0.24 + dy, hlZ + 0.03);
          lamp.rotation.y = yaw;
          g.add(lamp);
        }
      } else if (design.headlightStyle === 'chevron_fang') {
        const fang = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.11, 0.16), headlightMat);
        fang.position.set(side * hlX, hlY + 0.18, hlZ + 0.02);
        fang.rotation.y = yaw;
        fang.rotation.z = side * 0.24;
        g.add(fang);
        const claw = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.06, 0.14), accentMat);
        claw.position.set(side * (hlX * 0.92), hlY + 0.06, hlZ + 0.04);
        claw.rotation.y = yaw;
        claw.rotation.z = side * 0.24;
        g.add(claw);
      } else if (design.headlightStyle === 'ditch_quad') {
        // High-mounted headlamps + low North American crossing ditch lights!
        const hi = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.16, 0.16), headlightMat);
        hi.position.set(side * (hlX * 0.85), hlY + 0.22, hlZ);
        g.add(hi);
        const ditch = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.14, 12), headlightMat);
        ditch.rotation.x = Math.PI / 2;
        ditch.position.set(side * (hw * 0.62), 0.54, L * 0.96);
        g.add(ditch);
      } else if (design.headlightStyle === 'triple_triangle') {
        const housing = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.34, 0.16), glossBlackMat);
        housing.position.set(side * hlX, hlY + 0.16, hlZ);
        housing.rotation.y = yaw;
        g.add(housing);
        const pts: Array<[number, number]> = [[-0.12, -0.06], [0.12, -0.06], [0, 0.08]];
        for (const [px, py] of pts) {
          const dot = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.12, 10), headlightMat);
          dot.rotation.x = Math.PI / 2;
          dot.position.set(side * hlX + px, hlY + 0.16 + py, hlZ + 0.04);
          g.add(dot);
        }
      } else {
        // sleek_slit_led
        const pod = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.22, 0.18), glossBlackMat);
        pod.position.set(side * hlX, hlY + 0.14, hlZ);
        pod.rotation.y = yaw;
        g.add(pod);
        for (const dx of [-0.14, 0.14]) {
          const proj = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.058, 0.08, 12), headlightMat);
          proj.rotation.x = Math.PI / 2;
          proj.position.set(side * hlX + dx, hlY + 0.16, hlZ + 0.04);
          proj.rotation.y = yaw;
          g.add(proj);
        }
        const drl = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.04, 0.09), accentMat);
        drl.position.set(side * hlX, hlY + 0.06, hlZ + 0.05);
        drl.rotation.y = yaw;
        g.add(drl);
      }
    }
  }

  // Authentic Illuminated MTA R211 / Era Line Bullet Front Sign on ALL 15 NYC Subways!
  if (nycBullet) {
    const bulletCanvas = document.createElement('canvas');
    bulletCanvas.width = 512;
    bulletCanvas.height = 160;
    const bCtx = bulletCanvas.getContext('2d')!;
    bCtx.fillStyle = '#04070e';
    bCtx.fillRect(0, 0, 512, 160);
    bCtx.fillStyle = train.accentColor;
    bCtx.beginPath();
    bCtx.arc(84, 80, 58, 0, Math.PI * 2);
    bCtx.fill();
    bCtx.strokeStyle = '#ffffff';
    bCtx.lineWidth = 4;
    bCtx.stroke();
    bCtx.fillStyle = train.accentColor.toLowerCase() === '#fccc0a' ? '#0f172a' : '#ffffff';
    bCtx.font = 'bold 76px sans-serif';
    bCtx.textAlign = 'center';
    bCtx.fillText(nycBullet, 84, 106);

    bCtx.fillStyle = '#fbbf24';
    bCtx.font = 'bold 40px monospace';
    bCtx.textAlign = 'left';
    bCtx.fillText(`(${nycBullet}) EXPRESS`, 164, 70, 330);
    bCtx.fillStyle = '#38bdf8';
    bCtx.font = 'bold 24px sans-serif';
    bCtx.fillText(design.manufacturer.toUpperCase(), 164, 118, 330);

    const bulletTex = new THREE.CanvasTexture(bulletCanvas);
    bulletTex.colorSpace = THREE.SRGBColorSpace;
    disposables.push(() => bulletTex.dispose());
    const signMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(Math.min(1.75, width * 0.56), 0.5),
      new THREE.MeshBasicMaterial({ map: bulletTex })
    );
    signMesh.position.set(0, wsTopY - 0.22, wsZTop + 0.06);
    signMesh.rotation.x = wsSlopeRad;
    g.add(signMesh);
  }

  return g;
}

/**
 * Adds unique per-train 3D roof hardware & exterior structural attachments onto every coach
 * (laser inspection domes on Doctor Yellow, dorsal aero fins, skylight glass roofs, diesel
 * exhaust stacks & fans, corrugated steel ribs, double-deck crowns, HVAC pods, or spoiler fins).
 */
function addUniqueCoachRoofAndBodyHardware(
  coachGroup: THREE.Group,
  design: TrainDesignSpec,
  carWidth: number,
  carHeight: number,
  carLength: number,
  accentColor: string,
  secondaryColor: string,
  isLead: boolean
) {
  const roofY = carHeight + 0.34;
  const darkMetal = new THREE.MeshStandardMaterial({
    color: '#1e293b',
    metalness: 0.65,
    roughness: 0.38,
  });
  const secMat = new THREE.MeshPhysicalMaterial({
    color: secondaryColor,
    metalness: 0.38,
    roughness: 0.22,
    clearcoat: 0.9,
  });
  const accentGlow = new THREE.MeshStandardMaterial({
    color: accentColor,
    emissive: accentColor,
    emissiveIntensity: 1.4,
    roughness: 0.2,
  });

  switch (design.roofStyle) {
    case 'laser_inspection': {
      // Doctor Yellow roof laser diagnostic domes & telemetry pods!
      const amberDomeMat = new THREE.MeshStandardMaterial({
        color: '#f59e0b',
        emissive: '#f59e0b',
        emissiveIntensity: 1.8,
        roughness: 0.15,
      });
      for (const zPos of [-4.5, 0, 4.5]) {
        const housing = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.28, 1.8), darkMetal);
        housing.position.set(0, roofY + 0.14, zPos);
        coachGroup.add(housing);
        const dome = new THREE.Mesh(new THREE.SphereGeometry(0.24, 14, 10), amberDomeMat);
        dome.position.set(0, roofY + 0.32, zPos);
        coachGroup.add(dome);
      }
      break;
    }
    case 'dorsal_fin': {
      // Carbon aerodynamic dorsal stabilizer spine (Titan, Quantum X-900, Frecciarossa, Velocity)
      const fin = new THREE.Mesh(
        new THREE.BoxGeometry(0.14, 0.42, carLength * 0.72),
        secMat
      );
      fin.position.set(0, roofY + 0.2, -0.4);
      coachGroup.add(fin);
      const trim = new THREE.Mesh(
        new THREE.BoxGeometry(0.17, 0.06, carLength * 0.7),
        accentGlow
      );
      trim.position.set(0, roofY + 0.42, -0.4);
      coachGroup.add(trim);
      break;
    }
    case 'skylight_glass': {
      // Panoramic tinted glass skylight canopy along roof centerline (Apex, Dubai Metro, Link 4)
      const skyGlass = new THREE.Mesh(
        new THREE.BoxGeometry(carWidth * 0.56, 0.12, carLength * 0.78),
        new THREE.MeshPhysicalMaterial({
          color: '#38bdf8',
          metalness: 0.18,
          roughness: 0.06,
          clearcoat: 1.0,
          transparent: true,
          opacity: 0.48,
        })
      );
      skyGlass.position.set(0, roofY + 0.06, 0);
      coachGroup.add(skyGlass);
      for (const side of [-1, 1]) {
        const frame = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.15, carLength * 0.8), darkMetal);
        frame.position.set(side * (carWidth * 0.29), roofY + 0.07, 0);
        coachGroup.add(frame);
      }
      break;
    }
    case 'exhaust_stacks': {
      // Diesel-electric turbo exhaust vents & twin radiator cooling fans (Brightline, UP Express, WES)
      const cowl = new THREE.Mesh(
        new THREE.BoxGeometry(carWidth * 0.64, 0.28, carLength * 0.66),
        darkMetal
      );
      cowl.position.set(0, roofY + 0.14, 0);
      coachGroup.add(cowl);
      for (const zFan of [-4.2, -1.2, 2.2, 5.0]) {
        const fanRing = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.56, 0.12, 16), secMat);
        fanRing.position.set(0, roofY + 0.3, zFan);
        coachGroup.add(fanRing);
      }
      break;
    }
    case 'double_deck_crown': {
      // Bi-level roof crown fairing with inset twin climate pods (TGV Duplex, TGV M, Caltrain KISS)
      const crown = new THREE.Mesh(
        new THREE.BoxGeometry(carWidth * 0.72, 0.24, carLength * 0.84),
        secMat
      );
      crown.position.set(0, roofY + 0.12, 0);
      coachGroup.add(crown);
      break;
    }
    case 'ribbed_steel': {
      // Corrugated stainless transverse roof ribs + end HVAC blisters (NYC R62/R68, Chicago L, Acela)
      for (let rz = -carLength * 0.42; rz <= carLength * 0.42; rz += 1.45) {
        const rib = new THREE.Mesh(new THREE.BoxGeometry(carWidth * 0.88, 0.07, 0.16), darkMetal);
        rib.position.set(0, roofY + 0.04, rz);
        coachGroup.add(rib);
      }
      break;
    }
    case 'twin_shroud': {
      for (const side of [-1, 1]) {
        const shroud = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.22, carLength * 0.8), secMat);
        shroud.position.set(side * (carWidth * 0.34), roofY + 0.1, 0);
        coachGroup.add(shroud);
      }
      break;
    }
    case 'hvac_pods': {
      for (const zPod of [-carLength * 0.26, carLength * 0.22]) {
        const pod = new THREE.Mesh(new THREE.BoxGeometry(carWidth * 0.56, 0.26, 3.2), darkMetal);
        pod.position.set(0, roofY + 0.13, zPod);
        coachGroup.add(pod);
      }
      break;
    }
    case 'clean_aero':
    default:
      break;
  }

  // Optional rear/lead aero spoiler wing
  if (design.hasSpoilerFin && isLead) {
    const wing = new THREE.Mesh(new THREE.BoxGeometry(carWidth * 0.76, 0.08, 0.48), accentGlow);
    wing.position.set(0, roofY + 0.34, -carLength * 0.38);
    wing.rotation.x = 0.16;
    coachGroup.add(wing);
  }

  // Wide wrap-around electromagnetic levitation skirt extensions for high-speed maglevs
  if (design.hasWideMaglevApron) {
    for (const side of [-1, 1]) {
      const apron = new THREE.Mesh(
        new THREE.BoxGeometry(0.22, 0.54, carLength * 0.98),
        secMat
      );
      apron.position.set(side * (carWidth * 0.5 + 0.06), 0.38, 0);
      coachGroup.add(apron);
    }
  }
}

/**
 * HIGH-DETAIL ANIMATED ROOF PANTOGRAPH THAT REACHES EXACTLY TO CATENARY_CONTACT_Y (4.95m)!
 * Includes red ceramic high-voltage insulators, spring-damped Z-scissor arms, twin carbon collector strips,
 * wind-deflector horns, and subtle blue contact-wire arc glow when raised!
 */
function buildAnimatedRoofPantograph(mountY: number): {
  group: THREE.Group;
  setRaised: (frac: number) => void;
} {
  const panto = new THREE.Group();
  const darkSteel = new THREE.MeshStandardMaterial({ color: '#1e293b', metalness: 0.84, roughness: 0.24 });
  const silver = new THREE.MeshStandardMaterial({ color: '#e2e8f0', metalness: 0.9, roughness: 0.18 });
  const ceramicMat = new THREE.MeshStandardMaterial({ color: '#b91c1c', roughness: 0.32, metalness: 0.15 });
  const carbonMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.55, metalness: 0.45 });
  const arcGlowMat = new THREE.MeshBasicMaterial({ color: '#7dd3fc', transparent: true, opacity: 0.72 });

  // Base frame + 4 authentic red ceramic high-voltage roof insulators
  const base = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.1, 1.96), darkSteel);
  base.position.y = 0.08;
  panto.add(base);
  for (const ix of [-0.62, 0.62]) {
    for (const iz of [-0.76, 0.76]) {
      const ins = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.14, 10), ceramicMat);
      ins.position.set(ix, 0.04, iz);
      panto.add(ins);
    }
  }

  // Articulated single-arm Z-pantograph engineered so raised carbon pan touches CATENARY_CONTACT_Y (4.95m)!
  const armLen = 2.05;
  const targetReachY = Math.max(0.55, CATENARY_CONTACT_Y - mountY - 0.18);
  const raisedAngle = Math.asin(THREE.MathUtils.clamp(targetReachY / (2 * armLen), 0.12, 0.68));

  const lowPivot = new THREE.Group();
  lowPivot.position.set(0, 0.14, 0.52);
  const lowArm = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.08, armLen), silver);
  lowArm.position.set(0, 0, -armLen * 0.5);
  lowPivot.add(lowArm);
  panto.add(lowPivot);

  const highPivot = new THREE.Group();
  highPivot.position.set(0, 0, -armLen);
  const highArmL = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, armLen), silver);
  highArmL.position.set(-0.22, 0, armLen * 0.5);
  const highArmR = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, armLen), silver);
  highArmR.position.set(0.22, 0, armLen * 0.5);
  highPivot.add(highArmL, highArmR);

  // Twin carbon collector pan + curved end horns + subtle contact-wire spark bead
  const panGroup = new THREE.Group();
  panGroup.position.set(0, 0.04, armLen);
  for (const dz of [-0.1, 0.1]) {
    const strip = new THREE.Mesh(new THREE.BoxGeometry(1.96, 0.055, 0.065), carbonMat);
    strip.position.set(0, 0.02, dz);
    panGroup.add(strip);
  }
  for (const sx of [-1, 1]) {
    const horn = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.045, 0.14), silver);
    horn.position.set(sx * 1.08, -0.04, 0);
    horn.rotation.z = -sx * 0.42;
    panGroup.add(horn);
  }
  const arcBead = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 8), arcGlowMat);
  arcBead.position.set(0, 0.06, 0);
  panGroup.add(arcBead);

  highPivot.add(panGroup);
  lowPivot.add(highPivot);

  const setRaised = (frac: number) => {
    const f = THREE.MathUtils.clamp(frac, 0.05, 1);
    const angle = THREE.MathUtils.lerp(0.04, raisedAngle, f);
    lowPivot.rotation.x = angle;
    highPivot.rotation.x = -angle * 2.0;
    panGroup.rotation.x = angle;
    arcBead.visible = f > 0.85;
  };
  setRaised(1);

  return { group: panto, setRaised };
}

/**
 * SEALED, GAP-FREE CURVED-CORNER FRONT CAB HULL EXTENSION on Lead Car (ZERO half-semicircles!)
 */
function buildSealedCabHullExtension(
  train: TrainSpec,
  carWidth: number,
  carHeight: number,
  carLength: number,
  options: {
    skirtMat: THREE.Material;
    headerMat: THREE.Material;
    roofMat: THREE.Material;
  }
): THREE.Group {
  const g = new THREE.Group();
  const hw = carWidth * 0.5;
  const isLink = getSoundTransitLineNum(train.id) !== null;
  const zEnd = carLength * 0.5 + 0.02;
  const zStart = Math.max(1.8, carLength * 0.5 - 5.55);
  const len = zEnd - zStart;
  const zMid = (zStart + zEnd) * 0.5;
  const sillY = 1.32;
  const winTopY = Math.min(carHeight - 0.58, 2.74);

  const cabWindowGlassMat = new THREE.MeshPhysicalMaterial({
    color: '#93c5fd',
    metalness: 0.12,
    roughness: 0.04,
    clearcoat: 1.0,
    transparent: true,
    opacity: 0.24,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const pillarMat = new THREE.MeshPhysicalMaterial({
    color: isLink ? '#09101d' : '#0b1220',
    metalness: 0.38,
    roughness: 0.16,
    clearcoat: 0.95,
  });

  // Smooth curved-corner roof shell (ZERO half-semicircle cylinder!)
  g.add(buildCurvedRoofShell(carWidth, carHeight, len, zMid, options.roofMat, false, cabWindowGlassMat));

  // Flush dark-mullion cab side walls
  for (const side of [-1, 1]) {
    const wallX = side * (hw - 0.08);

    const lowWall = new THREE.Mesh(new THREE.BoxGeometry(0.16, sillY - 0.24, len), options.skirtMat);
    lowWall.position.set(wallX, (0.26 + sillY) * 0.5, zMid);
    lowWall.castShadow = true;
    g.add(lowWall);

    const header = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, carHeight + 0.02 - winTopY, len),
      options.headerMat
    );
    header.position.set(wallX, (winTopY + carHeight + 0.02) * 0.5, zMid);
    g.add(header);

    const sideGlass = new THREE.Mesh(new THREE.PlaneGeometry(len - 0.64, winTopY - sillY), cabWindowGlassMat);
    sideGlass.position.set(wallX + side * 0.04, (sillY + winTopY) * 0.5, zMid);
    sideGlass.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2;
    g.add(sideGlass);

    for (const pz of [zStart + 0.14, zMid + 0.65, zEnd - 0.12]) {
      const pil = new THREE.Mesh(new THREE.BoxGeometry(0.18, winTopY - sillY + 0.06, 0.3), pillarMat);
      pil.position.set(wallX, (sillY + winTopY) * 0.5, pz);
      g.add(pil);
    }
  }

  return g;
}

/**
 * 100% REDESIGNED REAL OPEN-WINDOWED 3D COACH BODY
 * - Smooth curved-corner extruded roof profile (NO half-semicircles!)
 * - Flush frameless dark window band with real interiors & commuters
 * - Chamfered low-profile rooftop HVAC fairings + realistic underbody bogie shrouds
 */
function buildRealWindowedCoach(
  train: TrainSpec,
  carWidth: number,
  carHeight: number,
  carLength: number,
  options: {
    isLeadCar: boolean;
    skirtMat: THREE.Material;
    headerMat: THREE.Material;
    roofMat: THREE.Material;
    accentOverride?: string;
    doorPanelsOut: Array<{ mesh: THREE.Object3D; baseZ: number; slideDir: number }>;
    cabinLightsOut: THREE.PointLight[];
    ceilingStripMatsOut: THREE.MeshStandardMaterial[];
  }
): {
  group: THREE.Group;
  seats: TrainSeatAnchor[];
  aisleBoundsZ: [number, number];
} {
  const g = new THREE.Group();
  const hw = carWidth * 0.5;
  const floorY = 0.42;
  const sillY = 1.32;
  const windowTopY = 2.74;
  const pal = train.interiorPalette;
  const isLink = getSoundTransitLineNum(train.id) !== null;

  const zMin = -carLength * 0.5 + 0.05;
  const zMax = options.isLeadCar ? 3.65 : carLength * 0.5 - 0.05;
  const secLen = zMax - zMin;
  const zMid = (zMin + zMax) * 0.5;

  const floorMat = new THREE.MeshStandardMaterial({ color: pal.floor, roughness: 0.82 });
  const aisleMat = new THREE.MeshStandardMaterial({
    color: options.accentOverride || train.accentColor,
    roughness: 0.85,
  });
  const innerWallMat = new THREE.MeshStandardMaterial({ color: pal.wall, roughness: 0.52 });
  const seatMat = new THREE.MeshStandardMaterial({ color: pal.seat, roughness: 0.72 });
  const seatAccentMat = new THREE.MeshStandardMaterial({
    color: options.accentOverride || pal.seatAccent,
    emissive: options.accentOverride || pal.seatAccent,
    emissiveIntensity: train.id === 'titan' || train.id === 'velocity' ? 0.5 : 0.16,
    roughness: 0.38,
  });
  const ceilLightMat = new THREE.MeshStandardMaterial({
    color: pal.ceilingLight,
    emissive: pal.ceilingLight,
    emissiveIntensity: 1.85,
  });
  options.ceilingStripMatsOut.push(ceilLightMat);

  const windowGlassMat = new THREE.MeshPhysicalMaterial({
    color: '#93c5fd',
    metalness: 0.12,
    roughness: 0.04,
    clearcoat: 1.0,
    transparent: true,
    opacity: 0.24,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const doorFrameMat = new THREE.MeshPhysicalMaterial({
    color: isLink ? '#0f172a' : '#111827',
    metalness: 0.42,
    roughness: 0.2,
    clearcoat: 0.9,
  });
  const yellowSafetyMat = new THREE.MeshStandardMaterial({
    color: '#facc15',
    emissive: '#ca8a04',
    emissiveIntensity: 0.25,
    roughness: 0.4,
  });
  const darkMullionMat = new THREE.MeshPhysicalMaterial({
    color: '#070b14',
    roughness: 0.16,
    metalness: 0.4,
    clearcoat: 0.95,
  });

  // 1. Interior Floor & Aisle
  const floor = new THREE.Mesh(new THREE.BoxGeometry(carWidth - 0.14, 0.14, secLen), floorMat);
  floor.position.set(0, floorY, zMid);
  g.add(floor);

  const aisle = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.02, secLen - 0.4), aisleMat);
  aisle.position.set(0, floorY + 0.08, zMid);
  g.add(aisle);

  // 2. Smooth Curved-Corner Roof Shell (ZERO half-semicircle cylinders!)
  const hasSkylight = train.id === 'apex' || train.id === 'titan';
  g.add(buildCurvedRoofShell(carWidth, carHeight, secLen, zMid, options.roofMat, hasSkylight, windowGlassMat));

  // Recessed interior linear LED ceiling coves
  for (const side of [-1, 1]) {
    const strip = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.04, secLen - 0.5), ceilLightMat);
    strip.position.set(side * (hw * 0.48), carHeight - 0.04, zMid);
    g.add(strip);
  }

  // 3. Flush Frameless Side Walls with Open Windows & Sliding Plug Doors
  const bayCount = options.isLeadCar ? 5 : 7;
  const bayLen = secLen / bayCount;

  for (const side of [-1, 1]) {
    const wallX = side * (hw - 0.08);
    const header = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, carHeight + 0.02 - windowTopY, secLen),
      options.headerMat
    );
    header.position.set(wallX, (windowTopY + carHeight + 0.02) * 0.5, zMid);
    header.castShadow = true;
    g.add(header);

    for (let b = 0; b < bayCount; b++) {
      const bz = zMin + (b + 0.5) * bayLen;
      const isDoorBay = (!options.isLeadCar && (b === 1 || b === 5)) || (options.isLeadCar && b === 1);

      if (isDoorBay) {
        const leafLen = bayLen * 0.46;
        for (const leafSide of [-1, 1]) {
          const leafGroup = new THREE.Group();
          const baseZ = bz + leafSide * (leafLen * 0.52);
          leafGroup.position.set(wallX + side * 0.02, 0, baseZ);

          const lowerLeaf = new THREE.Mesh(
            new THREE.BoxGeometry(0.1, sillY - floorY + 0.12, leafLen),
            options.skirtMat
          );
          lowerLeaf.position.y = (floorY + sillY) * 0.5;
          leafGroup.add(lowerLeaf);

          const doorGlass = new THREE.Mesh(
            new THREE.PlaneGeometry(leafLen - 0.12, windowTopY - sillY - 0.1),
            windowGlassMat
          );
          doorGlass.position.y = (sillY + windowTopY) * 0.5;
          doorGlass.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2;
          leafGroup.add(doorGlass);

          const stileL = new THREE.Mesh(
            new THREE.BoxGeometry(0.11, windowTopY - floorY, 0.075),
            isLink && leafSide === 1 ? yellowSafetyMat : doorFrameMat
          );
          stileL.position.set(0, (floorY + windowTopY) * 0.5, -leafLen * 0.46);
          const stileR = new THREE.Mesh(
            new THREE.BoxGeometry(0.11, windowTopY - floorY, 0.075),
            isLink && leafSide === -1 ? yellowSafetyMat : doorFrameMat
          );
          stileR.position.set(0, (floorY + windowTopY) * 0.5, leafLen * 0.46);
          leafGroup.add(stileL, stileR);

          g.add(leafGroup);
          options.doorPanelsOut.push({
            mesh: leafGroup,
            baseZ,
            slideDir: leafSide,
          });
        }
      } else {
        const lowWall = new THREE.Mesh(
          new THREE.BoxGeometry(0.16, sillY - floorY + 0.18, bayLen),
          options.skirtMat
        );
        lowWall.position.set(wallX, (floorY - 0.16 + sillY) * 0.5, bz);
        lowWall.castShadow = true;
        g.add(lowWall);

        const winPane = new THREE.Mesh(
          new THREE.PlaneGeometry(bayLen - 0.18, windowTopY - sillY),
          windowGlassMat
        );
        winPane.position.set(wallX + side * 0.04, (sillY + windowTopY) * 0.5, bz);
        winPane.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2;
        g.add(winPane);
      }

      // Gloss-black flush Siemens S700 / Shinkansen continuous window band mullion!
      const pillar = new THREE.Mesh(
        new THREE.BoxGeometry(0.17, windowTopY - sillY + 0.04, 0.24),
        darkMullionMat
      );
      pillar.position.set(wallX, (sillY + windowTopY) * 0.5, zMin + b * bayLen);
      g.add(pillar);
    }

    const endPillar = new THREE.Mesh(
      new THREE.BoxGeometry(0.17, windowTopY - sillY + 0.04, 0.24),
      darkMullionMat
    );
    endPillar.position.set(wallX, (sillY + windowTopY) * 0.5, zMax);
    g.add(endPillar);

    // Sleek black EPDM window ribbon gaskets + brushed chrome beltline trim
    const gasketTop = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.06, secLen), darkMullionMat);
    gasketTop.position.set(wallX + side * 0.08, windowTopY + 0.01, zMid);
    g.add(gasketTop);

    const gasketBot = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.06, secLen), darkMullionMat);
    gasketBot.position.set(wallX + side * 0.08, sillY - 0.01, zMid);
    g.add(gasketBot);

    const beltRail = new THREE.Mesh(
      new THREE.BoxGeometry(0.05, 0.042, secLen),
      new THREE.MeshStandardMaterial({ color: '#e2e8f0', metalness: 0.9, roughness: 0.16 })
    );
    beltRail.position.set(wallX + side * 0.088, sillY - 0.075, zMid);
    g.add(beltRail);

    // Side illuminated LED route indicator strip
    const sideLedFrame = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.22, 1.38), darkMullionMat);
    sideLedFrame.position.set(wallX + side * 0.085, windowTopY + 0.2, zMid);
    g.add(sideLedFrame);
    const sideLedGlow = new THREE.Mesh(
      new THREE.BoxGeometry(0.055, 0.1, 1.2),
      new THREE.MeshStandardMaterial({
        color: options.accentOverride || train.accentColor,
        emissive: options.accentOverride || train.accentColor,
        emissiveIntensity: 1.75,
      })
    );
    sideLedGlow.position.set(wallX + side * 0.09, windowTopY + 0.2, zMid);
    g.add(sideLedGlow);
  }

  // Sleek Low-Profile Aerodynamic Chamfered Roof HVAC Shrouds (NO boxy cubes, NO semicircles!)
  const hvacShape = new THREE.Shape();
  const hW = carWidth * 0.32;
  hvacShape.moveTo(-hW, 0);
  hvacShape.lineTo(hW, 0);
  hvacShape.lineTo(hW - 0.18, 0.22);
  hvacShape.lineTo(-hW + 0.18, 0.22);
  hvacShape.closePath();
  const hvacHousingMat = new THREE.MeshPhysicalMaterial({
    color: '#cbd5e1',
    metalness: 0.56,
    roughness: 0.28,
    clearcoat: 0.7,
  });
  const hvacLouverMat = new THREE.MeshStandardMaterial({
    color: '#1e293b',
    metalness: 0.72,
    roughness: 0.45,
  });
  for (const hz of options.isLeadCar ? [-4.4] : [-4.8, 0.0]) {
    const hvacLen = 3.4;
    const hGeo = new THREE.ExtrudeGeometry(hvacShape, { depth: hvacLen, bevelEnabled: false });
    hGeo.translate(0, 0, -hvacLen * 0.5);
    const pod = new THREE.Mesh(hGeo, hvacHousingMat);
    pod.position.set(0, carHeight + 0.34, hz);
    g.add(pod);
    for (const fz of [-0.85, 0.85]) {
      const fanGrille = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.04, 16), hvacLouverMat);
      fanGrille.position.set(0, carHeight + 0.57, hz + fz);
      g.add(fanGrille);
    }
  }

  // Realistic Underbody Bogie Trucks with Flanged Steel Wheels & Axles (rail) or Superconducting Suspension Shrouds (maglev)
  const truckMat = new THREE.MeshStandardMaterial({
    color: '#0b1220',
    metalness: 0.72,
    roughness: 0.36,
  });
  const damperMat = new THREE.MeshStandardMaterial({
    color: '#94a3b8',
    metalness: 0.88,
    roughness: 0.2,
  });
  const steelWheelMat = new THREE.MeshStandardMaterial({
    color: '#cbd5e1',
    metalness: 0.92,
    roughness: 0.18,
  });
  const isWheeledRail = Boolean(train.usesCatenary) || train.id.startsWith('nyc_');
  for (const tz of options.isLeadCar ? [-5.4, 2.2] : [-5.6, 5.6]) {
    const bogieFrame = new THREE.Mesh(new THREE.BoxGeometry(carWidth * 0.82, 0.34, 3.1), truckMat);
    bogieFrame.position.set(0, 0.16, tz);
    g.add(bogieFrame);
    for (const side of [-1, 1]) {
      const coilPod = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.36, 2.7), truckMat);
      coilPod.position.set(side * (hw - 0.14), 0.22, tz);
      g.add(coilPod);
      const damper = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.34, 10), damperMat);
      damper.position.set(side * (hw - 0.26), 0.28, tz);
      g.add(damper);
    }
    if (isWheeledRail) {
      // Twin flanged steel wheelsets + solid axle beams + brake discs
      for (const az of [-0.95, 0.95]) {
        const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, carWidth * 0.76, 10), truckMat);
        axle.rotation.z = Math.PI / 2;
        axle.position.set(0, 0.02, tz + az);
        g.add(axle);
        for (const side of [-1, 1]) {
          const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.14, 16), steelWheelMat);
          wheel.rotation.z = Math.PI / 2;
          wheel.position.set(side * (hw * 0.68), 0.02, tz + az);
          g.add(wheel);
          const flange = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.035, 16), damperMat);
          flange.rotation.z = Math.PI / 2;
          flange.position.set(side * (hw * 0.63), 0.02, tz + az);
          g.add(flange);
        }
      }
    }
  }

  // Authentic Siemens S700 Interior Amenities (Overhead LCD Passenger Info Displays, Door LED Status Strips, Bike Hooks & Wheelchair Zone)
  if (isLink || isTrimetTrain(train.id)) {
    const lcdFrameMat = new THREE.MeshStandardMaterial({ color: '#0f172a', metalness: 0.6, roughness: 0.3 });
    const lcdScreenMat = new THREE.MeshStandardMaterial({
      color: '#e0f2fe',
      emissive: '#0284c7',
      emissiveIntensity: 1.4,
    });
    const doorLedMat = new THREE.MeshStandardMaterial({
      color: '#4ade80',
      emissive: '#22c55e',
      emissiveIntensity: 2.0,
    });
    const adaMat = new THREE.MeshStandardMaterial({
      color: '#2563eb',
      emissive: '#1d4ed8',
      emissiveIntensity: 0.35,
      roughness: 0.5,
    });

    // Overhead double-sided passenger information LCD displays suspended along centerline
    for (const lz of options.isLeadCar ? [-3.4, 0.8] : [-4.2, 0.0, 4.2]) {
      const lcdBox = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.28, 0.09), lcdFrameMat);
      lcdBox.position.set(0, carHeight - 0.32, lz);
      g.add(lcdBox);
      for (const faceDir of [-1, 1]) {
        const lcdFace = new THREE.Mesh(new THREE.PlaneGeometry(0.76, 0.2), lcdScreenMat);
        lcdFace.position.set(0, carHeight - 0.32, lz + faceDir * 0.05);
        if (faceDir < 0) lcdFace.rotation.y = Math.PI;
        g.add(lcdFace);
      }
    }

    // Green/amber door LED status bars above each sliding door bay
    for (const side of [-1, 1]) {
      const doorLed = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.055, 1.45), doorLedMat);
      doorLed.position.set(side * (hw - 0.16), windowTopY + 0.06, zMin + 1.5 * bayLen);
      g.add(doorLed);
    }

    // Dedicated Bicycle Storage Hook Rack + Blue Wheelchair-Accessible Priority Floor Zone
    const adaZone = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 1.35), adaMat);
    adaZone.rotation.x = -Math.PI / 2;
    adaZone.position.set(hw - 0.62, floorY + 0.085, zMin + 1.5 * bayLen);
    g.add(adaZone);

    for (const bh of [-0.28, 0.28]) {
      const bikeBar = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 1.65, 8), damperMat);
      bikeBar.position.set(-hw + 0.28, floorY + 1.15, zMin + 0.55 + bh);
      g.add(bikeBar);
      const bikeHook = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.02, 6, 12, Math.PI), damperMat);
      bikeHook.position.set(-hw + 0.34, floorY + 1.88, zMin + 0.55 + bh);
      g.add(bikeHook);
    }
  }

  for (const side of [-1, 1]) {
    const bulkhead = new THREE.Mesh(
      new THREE.BoxGeometry(carWidth * 0.32, carHeight - 0.4, 0.14),
      innerWallMat
    );
    bulkhead.position.set(side * (hw - carWidth * 0.16), floorY + (carHeight - 0.4) * 0.5, zMin + 0.06);
    g.add(bulkhead);
  }

  // 4. Seats, Grab Poles & Seated Commuters
  const seats: TrainSeatAnchor[] = [];
  const npcShirts = ['#2563eb', '#e11d48', '#059669', '#d97706', '#7c3aed', '#0ea5e9', '#475569'];
  const npcPants = ['#0f172a', '#1e293b', '#334155'];
  const rowCount = options.isLeadCar ? 5 : 6;
  const rowSpacing = (secLen - 2.2) / Math.max(1, rowCount - 1);
  let npcIdx = 0;

  const poleMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.9, roughness: 0.18 });
  const tableMat = new THREE.MeshStandardMaterial({
    color: train.id === 'hyperion' ? '#78350f' : '#cbd5e1',
    roughness: 0.35,
    metalness: 0.25,
  });

  for (let r = 0; r < rowCount; r++) {
    const rz = zMin + 1.1 + r * rowSpacing;
    const doorZ = zMin + 1.5 * bayLen;
    if (Math.abs(rz - doorZ) < 1.15) continue;

    for (const side of [-1, 1] as const) {
      const sx = side * (hw - 0.56);
      const seatLabel = `${r + 1}${side === 1 ? 'A' : 'D'}`;

      const ped = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.4, 0.32), floorMat);
      ped.position.set(sx, floorY + 0.22, rz);
      g.add(ped);

      const cush = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.14, 0.58), seatMat);
      cush.position.set(sx, floorY + 0.46, rz);
      g.add(cush);

      const back = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.86, 0.14), seatMat);
      back.position.set(sx, floorY + 0.9, rz - 0.25);
      back.rotation.x = -0.1;
      g.add(back);

      const headrest = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.16, 0.15), seatAccentMat);
      headrest.position.set(sx, floorY + 1.32, rz - 0.29);
      g.add(headrest);

      if (isLink) {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, carHeight - 0.55, 8), poleMat);
        pole.position.set(side * 0.56, floorY + (carHeight - 0.55) * 0.5, rz + 0.35);
        g.add(pole);
      } else if (train.id !== 'starter') {
        const tray = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.04, 0.36), tableMat);
        tray.position.set(side * (hw - 0.42), floorY + 0.78, rz + 0.5);
        g.add(tray);
      }

      if (options.isLeadCar) {
        seats.push({
          id: seatLabel,
          row: r + 1,
          side,
          isWindow: true,
          localPos: new THREE.Vector3(sx, floorY + 1.24, rz + 0.06),
          defaultYaw: side === 1 ? Math.PI * 0.36 : -Math.PI * 0.36,
        });
      }

      const isPlayerFreeSeat = options.isLeadCar && (r === 2 || r === 3);
      if (!isPlayerFreeSeat && (r + (side > 0 ? 1 : 0)) % 2 === 0) {
        const npc = createHumanFigure(
          npcShirts[npcIdx % npcShirts.length],
          npcPants[npcIdx % npcPants.length],
          true
        );
        npc.position.set(sx, floorY + 0.04, rz - 0.04);
        g.add(npc);
        npcIdx++;
      }
    }
  }

  const pt = new THREE.PointLight(pal.ceilingLight, 1.2, 13);
  pt.position.set(0, carHeight - 0.35, zMid);
  g.add(pt);
  options.cabinLightsOut.push(pt);

  return {
    group: g,
    seats,
    aisleBoundsZ: [zMin + 0.8, zMax - 0.6],
  };
}

/**
 * MAGLEV 2.0 MATERIAL 3 EXPRESSIVE GLASS COCKPIT MFD INSTRUMENT SUITE
 * Ultra-crisp dark tonal MFD cards with bold tabular typography, catenary 25kV telemetry,
 * smooth circular speed arc, ATC limit gauge, and live station approach radar!
 */
function createCockpitInstrumentRig(
  speedCanvas: HTMLCanvasElement,
  speedTex: THREE.CanvasTexture,
  sysCanvas: HTMLCanvasElement,
  sysTex: THREE.CanvasTexture,
  routeCanvas: HTMLCanvasElement,
  routeTex: THREE.CanvasTexture,
  accentHex: string
): CockpitInstrumentRig {
  const sCtx = speedCanvas.getContext('2d')!;
  const pCtx = sysCanvas.getContext('2d')!;
  const rCtx = routeCanvas.getContext('2d')!;
  let lastDrawMs = 0;

  const update = (t: TelemetrySnapshot, train: TrainSpec, routeName: string) => {
    const now = performance.now();
    if (now - lastDrawMs < 50) return;
    lastDrawMs = now;

    // 1. CENTER PRIMARY SPEED & ATC GLASS DISPLAY (512x256)
    sCtx.fillStyle = '#090e1a';
    sCtx.fillRect(0, 0, 512, 256);

    // Expressive M3 tonal card frame
    sCtx.fillStyle = '#111827';
    sCtx.beginPath();
    sCtx.roundRect(10, 10, 492, 236, 22);
    sCtx.fill();
    sCtx.strokeStyle = t.overspeed ? '#f43f5e' : t.atMaxSpeedZone ? '#22d3ee' : accentHex;
    sCtx.lineWidth = 3;
    sCtx.stroke();

    const cx = 256;
    const cy = 178;
    const rad = 112;
    sCtx.beginPath();
    sCtx.arc(cx, cy, rad, Math.PI * 0.96, Math.PI * 2.04);
    sCtx.strokeStyle = 'rgba(148, 163, 184, 0.2)';
    sCtx.lineWidth = 16;
    sCtx.lineCap = 'round';
    sCtx.stroke();

    const pct = Math.min(1, t.speedKmh / Math.max(150, t.maxTrainSpeedKmh));
    sCtx.beginPath();
    sCtx.arc(cx, cy, rad, Math.PI * 0.96, Math.PI * (0.96 + 1.08 * pct));
    sCtx.strokeStyle = t.overspeed ? '#f43f5e' : t.atMaxSpeedZone ? '#22d3ee' : accentHex;
    sCtx.lineWidth = 16;
    sCtx.lineCap = 'round';
    sCtx.stroke();

    const spdText =
      t.speedKmh >= 1_000_000 ? t.speedKmh.toExponential(1).toUpperCase() : String(Math.round(t.speedKmh)).padStart(3, '0');
    const maxInnerW = 188;
    let spdFontSize = 62;
    sCtx.font = `800 ${spdFontSize}px monospace`;
    while (spdFontSize > 18 && sCtx.measureText(spdText).width > maxInnerW) {
      spdFontSize -= 2;
      sCtx.font = `800 ${spdFontSize}px monospace`;
    }
    sCtx.fillStyle = t.overspeed ? '#fda4af' : '#f8fafc';
    sCtx.textAlign = 'center';
    sCtx.fillText(spdText, cx, 154, maxInnerW);

    sCtx.fillStyle = '#94a3b8';
    sCtx.font = 'bold 16px sans-serif';
    sCtx.fillText('KM/H · MAGLEV ATC', cx, 182, 220);

    sCtx.textAlign = 'left';
    sCtx.fillStyle = '#38bdf8';
    sCtx.font = 'bold 15px monospace';
    sCtx.fillText(`${train.code} · MAX ${Math.round(t.maxTrainSpeedKmh)}`, 26, 36, 220);

    sCtx.textAlign = 'right';
    sCtx.fillStyle = t.overspeed ? '#fb7185' : '#fbbf24';
    sCtx.fillText(`LIM ${t.speedLimitKmh} · REV ${t.reverser}`, 486, 36, 220);

    if (t.overspeed) {
      sCtx.fillStyle = '#e11d48';
      sCtx.beginPath();
      sCtx.roundRect(104, 202, 304, 32, 16);
      sCtx.fill();
      sCtx.fillStyle = '#ffffff';
      sCtx.textAlign = 'center';
      sCtx.font = 'bold 15px sans-serif';
      sCtx.fillText('OVERSPEED — REDUCE NOW', cx, 223, 280);
    } else if (t.emergencyBrake) {
      sCtx.fillStyle = '#dc2626';
      sCtx.beginPath();
      sCtx.roundRect(104, 202, 304, 32, 16);
      sCtx.fill();
      sCtx.fillStyle = '#ffffff';
      sCtx.textAlign = 'center';
      sCtx.font = 'bold 15px sans-serif';
      sCtx.fillText('EMERGENCY BRAKE ENGAGED', cx, 223, 280);
    } else if (t.atMaxSpeedZone) {
      sCtx.fillStyle = '#0891b2';
      sCtx.beginPath();
      sCtx.roundRect(104, 202, 304, 32, 16);
      sCtx.fill();
      sCtx.fillStyle = '#ffffff';
      sCtx.textAlign = 'center';
      sCtx.font = 'bold 15px monospace';
      sCtx.fillText(t.speedKmh >= 450 ? 'HYPER-CRUISE ENGAGED' : 'OPTIMAL LINE CRUISE', cx, 223, 280);
    } else {
      sCtx.fillStyle = '#34d399';
      sCtx.textAlign = 'center';
      sCtx.font = 'bold 14px monospace';
      sCtx.fillText(
        `PWR ${Math.round(t.throttle * 100)}%  ·  BRK ${Math.round(t.brake * 100)}%  ·  25kV ${t.pantographRaised ? 'LIVE' : 'OFF'}`,
        cx,
        224,
        460
      );
    }
    speedTex.needsUpdate = true;

    // 2. LEFT TRACTION, CATENARY 25kV & SYSTEMS MFD (320x256)
    pCtx.fillStyle = '#090e1a';
    pCtx.fillRect(0, 0, 320, 256);
    pCtx.fillStyle = '#111827';
    pCtx.beginPath();
    pCtx.roundRect(8, 8, 304, 240, 20);
    pCtx.fill();
    pCtx.strokeStyle = 'rgba(56, 189, 248, 0.5)';
    pCtx.lineWidth = 2.5;
    pCtx.stroke();

    pCtx.textAlign = 'left';
    pCtx.fillStyle = '#38bdf8';
    pCtx.font = 'bold 14px monospace';
    pCtx.fillText('TRACTION & CATENARY 25kV', 22, 34, 276);

    pCtx.fillStyle = '#94a3b8';
    pCtx.font = 'bold 12px sans-serif';
    pCtx.fillText('TRACTION POWER', 22, 60);
    pCtx.fillStyle = '#1e293b';
    pCtx.beginPath();
    pCtx.roundRect(22, 68, 276, 18, 9);
    pCtx.fill();
    pCtx.fillStyle = accentHex;
    pCtx.beginPath();
    pCtx.roundRect(22, 68, Math.max(10, Math.round(276 * t.throttle)), 18, 9);
    pCtx.fill();

    pCtx.fillStyle = '#94a3b8';
    pCtx.fillText('REGEN / AIR BRAKE', 22, 108);
    pCtx.fillStyle = '#1e293b';
    pCtx.beginPath();
    pCtx.roundRect(22, 116, 276, 18, 9);
    pCtx.fill();
    pCtx.fillStyle = t.emergencyBrake ? '#ef4444' : '#f59e0b';
    pCtx.beginPath();
    pCtx.roundRect(22, 116, Math.max(10, Math.round(276 * t.brake)), 18, 9);
    pCtx.fill();

    pCtx.fillStyle = t.pantographRaised ? '#34d399' : '#f59e0b';
    pCtx.font = 'bold 13px monospace';
    pCtx.fillText(
      `PANTO:${t.pantographRaised ? 'UP 25kV' : 'DOWN'}  LGT:${(t.headlights ?? 'low').toUpperCase()}`,
      22,
      160,
      276
    );
    pCtx.fillStyle = '#e2e8f0';
    pCtx.fillText(
      `DOORS:${t.doorsOpen ? 'OPEN' : 'LOCKED'}  WPR:${(t.wipers ?? 'off').toUpperCase()}`,
      22,
      184,
      276
    );
    pCtx.fillStyle = '#7dd3fc';
    pCtx.font = 'bold 13px monospace';
    pCtx.fillText(
      t.selectedBranch === 'left' ? `◀ ${t.splitLeftLabel}` : `▶ ${t.splitRightLabel}`,
      22,
      210,
      276
    );
    pCtx.fillStyle = '#94a3b8';
    pCtx.font = 'bold 12px monospace';
    pCtx.fillText(
      `G ${(t.longitudinalG ?? 0).toFixed(2)} · COMFORT ${Math.round(t.passengerComfortPct ?? 100)}%`,
      22,
      232,
      276
    );
    sysTex.needsUpdate = true;

    // 3. RIGHT ROUTE, TUNNEL & STATION MFD (320x256)
    rCtx.fillStyle = '#090e1a';
    rCtx.fillRect(0, 0, 320, 256);
    rCtx.fillStyle = '#111827';
    rCtx.beginPath();
    rCtx.roundRect(8, 8, 304, 240, 20);
    rCtx.fill();
    rCtx.strokeStyle = 'rgba(56, 189, 248, 0.5)';
    rCtx.lineWidth = 2.5;
    rCtx.stroke();

    rCtx.fillStyle = '#7dd3fc';
    rCtx.font = 'bold 13px monospace';
    rCtx.textAlign = 'left';
    rCtx.fillText(routeName, 22, 34, 276);

    rCtx.fillStyle = '#94a3b8';
    rCtx.font = 'bold 11px sans-serif';
    rCtx.fillText('NEXT TRANSIT HUB', 22, 58, 276);
    rCtx.fillStyle = '#ffffff';
    rCtx.font = 'bold 19px sans-serif';
    rCtx.fillText(t.nextStationName, 22, 84, 276);

    const distStr =
      t.distanceToNextStationM >= 1000
        ? `${(t.distanceToNextStationM / 1000).toFixed(2)} KM`
        : `${Math.max(0, Math.round(t.distanceToNextStationM))} M`;
    rCtx.fillStyle = t.inStationZone ? '#34d399' : '#22d3ee';
    rCtx.font = '800 32px monospace';
    rCtx.fillText(distStr, 22, 126, 276);

    rCtx.font = 'bold 13px monospace';
    if (t.stationStopState === 'boarding') {
      rCtx.fillStyle = '#34d399';
      rCtx.fillText(`BOARDING · ${Math.ceil(t.boardingCountdownSec)}S`, 22, 156, 276);
    } else if (t.inStationZone) {
      rCtx.fillStyle = '#fbbf24';
      rCtx.fillText('PLATFORM ZONE — STOP', 22, 156, 276);
    } else {
      rCtx.fillStyle = '#cbd5e1';
      rCtx.fillText(
        `GPS ${(t.lat ?? 47.6062).toFixed(3)}°, ${(t.lng ?? -122.3321).toFixed(3)}°`,
        22,
        156,
        276
      );
    }

    rCtx.fillStyle = '#94a3b8';
    rCtx.font = 'bold 12px monospace';
    rCtx.fillText(
      `HDG ${Math.round(t.headingDeg ?? 0)}° · ELV ${Math.round(t.elevationM ?? 0)}M · ${Math.round(t.progressPct)}%`,
      22,
      196,
      276
    );
    rCtx.fillStyle = '#1e293b';
    rCtx.beginPath();
    rCtx.roundRect(22, 208, 276, 18, 9);
    rCtx.fill();
    rCtx.fillStyle = accentHex;
    rCtx.beginPath();
    rCtx.roundRect(22, 208, Math.max(12, Math.round(276 * (t.progressPct / 100))), 18, 9);
    rCtx.fill();
    routeTex.needsUpdate = true;
  };

  return {
    update,
    dispose: () => {
      speedTex.dispose();
      sysTex.dispose();
      routeTex.dispose();
    },
  };
}

/**
 * 100% FULL 3D COCKPIT REDESIGN — MAGLEV 2.0 / SIEMENS S700 WRAP-AROUND GLASS COCKPIT
 * Curved ergonomic graphite dashboard cowl, recessed triple glass MFD housings, notched master
 * controller + dynamic brake + reverser + red E-stop mushroom, backlit wing switch banks,
 * subtle ambient LED strip, overhead ATC annunciator & curved glare shield!
 */
function buildSpaciousCockpit(
  train: TrainSpec,
  width: number,
  height: number,
  carLength: number,
  accentOverride?: string
): {
  cockpitGroup: THREE.Group;
  aiDriverGroup: THREE.Group;
  cabLight: THREE.PointLight;
  eyeLocal: THREE.Vector3;
  throttleLever: THREE.Object3D;
  brakeLever: THREE.Object3D;
  warningLightMat: THREE.MeshStandardMaterial;
  instruments: CockpitInstrumentRig;
} {
  const cockpitGroup = new THREE.Group();
  const accentHex = accentOverride || train.accentColor;
  const isLuxury = train.cockpitStyle === 'luxury';
  const isLink = getSoundTransitLineNum(train.id) !== null;

  const floorMat = new THREE.MeshStandardMaterial({
    color: '#0c111d',
    roughness: 0.72,
    metalness: 0.2,
  });
  const cowlMat = new THREE.MeshPhysicalMaterial({
    color: isLuxury ? '#1c1917' : '#141b2d',
    roughness: 0.36,
    metalness: 0.35,
    clearcoat: 0.4,
  });
  const bezelMat = new THREE.MeshPhysicalMaterial({
    color: '#070b14',
    metalness: 0.62,
    roughness: 0.22,
    clearcoat: 0.85,
  });
  const metalMat = new THREE.MeshStandardMaterial({
    color: isLuxury ? '#fbbf24' : '#cbd5e1',
    metalness: 0.9,
    roughness: 0.16,
  });
  const ledMat = new THREE.MeshStandardMaterial({
    color: accentHex,
    emissive: accentHex,
    emissiveIntensity: 1.9,
  });
  const warningLightMat = new THREE.MeshStandardMaterial({
    color: '#22c55e',
    emissive: '#22c55e',
    emissiveIntensity: 1.5,
  });

  const cabW = width * 0.94;
  const floorY = 0.44;
  const cabFrontZ = isLink ? carLength * 0.5 + 1.35 : carLength * 0.5 - 0.15;

  // Cab floor & glass bulkhead partition to passenger saloon
  const floor = new THREE.Mesh(new THREE.BoxGeometry(cabW, 0.12, 6.2), floorMat);
  floor.position.set(0, floorY, cabFrontZ - 3.1);
  cockpitGroup.add(floor);

  const glassDivider = new THREE.Mesh(
    new THREE.BoxGeometry(cabW * 0.9, height * 0.72, 0.06),
    new THREE.MeshPhysicalMaterial({
      color: '#bae6fd',
      transparent: true,
      opacity: 0.15,
      roughness: 0.06,
      depthWrite: false,
    })
  );
  glassDivider.position.set(0, floorY + 1.35, 3.65);
  cockpitGroup.add(glassDivider);

  // Curved Ergonomic Wrap-Around Cockpit Console Pedestal (ExtrudeGeometry — NOT a flat slab!)
  const consoleShape = new THREE.Shape();
  const cw = cabW * 0.46;
  consoleShape.moveTo(-cw, -0.78);
  consoleShape.lineTo(cw, -0.78);
  consoleShape.quadraticCurveTo(cw * 1.02, 0.08, cw * 0.72, 0.56);
  consoleShape.quadraticCurveTo(0, 0.74, -cw * 0.72, 0.56);
  consoleShape.quadraticCurveTo(-cw * 1.02, 0.08, -cw, -0.78);
  consoleShape.closePath();

  const consoleGeo = new THREE.ExtrudeGeometry(consoleShape, {
    depth: 0.64,
    bevelEnabled: true,
    bevelThickness: 0.06,
    bevelSize: 0.05,
    bevelSegments: 4,
    curveSegments: 20,
  });
  consoleGeo.rotateX(Math.PI / 2);
  const wrapConsole = new THREE.Mesh(consoleGeo, cowlMat);
  wrapConsole.position.set(0, floorY + 0.84, cabFrontZ - 1.15);
  cockpitGroup.add(wrapConsole);

  // Subtle curved ambient LED accent contour under the glare shield
  const ambientGlowGeo = new THREE.ExtrudeGeometry(consoleShape, {
    depth: 0.03,
    bevelEnabled: false,
    curveSegments: 20,
  });
  ambientGlowGeo.rotateX(Math.PI / 2);
  const ambientStrip = new THREE.Mesh(ambientGlowGeo, ledMat);
  ambientStrip.position.set(0, floorY + 0.87, cabFrontZ - 1.15);
  ambientStrip.scale.set(0.98, 1, 0.98);
  cockpitGroup.add(ambientStrip);

  // Master Caution / ATC Status Bar tucked cleanly below the MFD screens (NO obstructive top glare bar!)
  const warnBar = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.032, 0.04), warningLightMat);
  warnBar.position.set(0, floorY + 0.89, cabFrontZ - 1.38);
  cockpitGroup.add(warnBar);

  // Triple Recessed Glass Cockpit MFDs with Anodized Frames
  const speedCanvas = document.createElement('canvas');
  speedCanvas.width = 512;
  speedCanvas.height = 256;
  const speedTex = new THREE.CanvasTexture(speedCanvas);
  speedTex.colorSpace = THREE.SRGBColorSpace;

  const sysCanvas = document.createElement('canvas');
  sysCanvas.width = 320;
  sysCanvas.height = 256;
  const sysTex = new THREE.CanvasTexture(sysCanvas);
  sysTex.colorSpace = THREE.SRGBColorSpace;

  const routeCanvas = document.createElement('canvas');
  routeCanvas.width = 320;
  routeCanvas.height = 256;
  const routeTex = new THREE.CanvasTexture(routeCanvas);
  routeTex.colorSpace = THREE.SRGBColorSpace;

  const mountFramedMfd = (
    w: number,
    h: number,
    tex: THREE.CanvasTexture,
    pos: [number, number, number],
    rotY: number
  ) => {
    const grp = new THREE.Group();
    grp.position.set(pos[0], pos[1], pos[2]);
    grp.rotation.y = rotY;
    grp.rotation.x = 0.24;
    const frame = new THREE.Mesh(new THREE.BoxGeometry(w + 0.07, h + 0.07, 0.045), bezelMat);
    frame.position.z = -0.025;
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex }));
    grp.add(frame, screen);
    cockpitGroup.add(grp);
  };

  mountFramedMfd(1.06, 0.5, speedTex, [0, floorY + 1.12, cabFrontZ - 1.2], Math.PI);
  mountFramedMfd(0.74, 0.48, sysTex, [0.96, floorY + 1.11, cabFrontZ - 1.34], Math.PI - 0.28);
  mountFramedMfd(0.74, 0.48, routeTex, [-0.96, floorY + 1.11, cabFrontZ - 1.34], Math.PI + 0.28);

  // Backlit Left & Right Curved Control Wings (16 illuminated tactile buttons)
  const switchColors = ['#22c55e', '#38bdf8', '#facc15', '#38bdf8', '#f97316', '#ef4444'];
  for (const side of [-1, 1]) {
    const sideWing = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.14, 0.86), bezelMat);
    sideWing.position.set(side * 1.16, floorY + 0.86, cabFrontZ - 1.66);
    sideWing.rotation.y = side * -0.34;
    cockpitGroup.add(sideWing);

    for (let row = 0; row < 2; row++) {
      for (let col = 0; col < 4; col++) {
        const btnColor = switchColors[(row * 4 + col + (side > 0 ? 0 : 2)) % switchColors.length];
        const btnMat = new THREE.MeshStandardMaterial({
          color: btnColor,
          emissive: btnColor,
          emissiveIntensity: 1.5,
          roughness: 0.2,
        });
        const btn = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.036, 0.068), btnMat);
        btn.position.set(
          side * (0.96 + row * 0.15),
          floorY + 0.94,
          cabFrontZ - 1.42 - col * 0.135
        );
        cockpitGroup.add(btn);
      }
    }

    // Brushed aluminum curved A-pillar grab handles + tinted sun visors
    const grabBar = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.9, 10), metalMat);
    grabBar.position.set(side * (cabW * 0.44), floorY + 1.68, cabFrontZ - 1.34);
    grabBar.rotation.x = -0.24;
    cockpitGroup.add(grabBar);

    const visor = new THREE.Mesh(
      new THREE.BoxGeometry(0.76, 0.17, 0.025),
      new THREE.MeshPhysicalMaterial({ color: '#0b1220', transparent: true, opacity: 0.72, roughness: 0.12 })
    );
    visor.position.set(side * 0.58, floorY + 2.26, cabFrontZ - 1.0);
    visor.rotation.x = 0.24;
    cockpitGroup.add(visor);
  }

  // Overhead Illuminated ATC & Catenary Status Bar
  const overheadBox = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.2, 0.26), bezelMat);
  overheadBox.position.set(0, floorY + 2.36, cabFrontZ - 1.12);
  overheadBox.rotation.x = 0.34;
  cockpitGroup.add(overheadBox);
  for (let idx = 0; idx < 6; idx++) {
    const c = ['#22c55e', '#38bdf8', '#22c55e', '#facc15', '#38bdf8', '#2dd4bf'][idx];
    const lamp = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.055, 0.04),
      new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 1.75 })
    );
    lamp.position.set(-0.72 + idx * 0.288, floorY + 2.32, cabFrontZ - 1.24);
    lamp.rotation.x = 0.34;
    cockpitGroup.add(lamp);
  }

  // Notched Master Controller Quadrant Plate + Reverser + Iconic Red E-Stop Mushroom
  const quadPlate = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.04, 0.42), metalMat);
  quadPlate.position.set(0.56, floorY + 0.87, cabFrontZ - 1.56);
  cockpitGroup.add(quadPlate);

  const brkPlate = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.04, 0.42), metalMat);
  brkPlate.position.set(-0.56, floorY + 0.87, cabFrontZ - 1.56);
  cockpitGroup.add(brkPlate);

  const reverserKnob = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.038, 0.12, 12), metalMat);
  reverserKnob.position.set(0.22, floorY + 0.91, cabFrontZ - 1.52);
  cockpitGroup.add(reverserKnob);

  const eStopBase = new THREE.Mesh(
    new THREE.CylinderGeometry(0.068, 0.078, 0.04, 14),
    new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.35 })
  );
  eStopBase.position.set(-0.22, floorY + 0.88, cabFrontZ - 1.52);
  cockpitGroup.add(eStopBase);
  const eStopCap = new THREE.Mesh(
    new THREE.CylinderGeometry(0.054, 0.042, 0.058, 16),
    new THREE.MeshStandardMaterial({ color: '#ef4444', emissive: '#b91c1c', emissiveIntensity: 1.0, roughness: 0.2 })
  );
  eStopCap.position.set(-0.22, floorY + 0.925, cabFrontZ - 1.52);
  cockpitGroup.add(eStopCap);

  // Dispatch Radio Handset
  const radioBase = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.08, 0.24), bezelMat);
  radioBase.position.set(-0.92, floorY + 0.91, cabFrontZ - 1.48);
  cockpitGroup.add(radioBase);

  // Animated Master Throttle Lever (metallic ergonomic T-bar with accent LED endcaps)
  const throttleLever = new THREE.Group();
  throttleLever.position.set(0.56, floorY + 0.87, cabFrontZ - 1.56);
  const thrStem = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.026, 0.25, 12), metalMat);
  thrStem.position.y = 0.125;
  throttleLever.add(thrStem);
  const thrHandle = new THREE.Mesh(new THREE.CapsuleGeometry(0.036, 0.14, 6, 12), ledMat);
  thrHandle.rotation.z = Math.PI / 2;
  thrHandle.position.y = 0.25;
  throttleLever.add(thrHandle);
  cockpitGroup.add(throttleLever);

  // Animated Dynamic Brake Lever
  const brakeLever = new THREE.Group();
  brakeLever.position.set(-0.56, floorY + 0.87, cabFrontZ - 1.56);
  const brkStem = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.026, 0.25, 12), metalMat);
  brkStem.position.y = 0.125;
  brakeLever.add(brkStem);
  const brkHandle = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.036, 0.14, 6, 12),
    new THREE.MeshStandardMaterial({ color: '#f59e0b', emissive: '#b45309', emissiveIntensity: 0.8 })
  );
  brkHandle.rotation.z = Math.PI / 2;
  brkHandle.position.y = 0.25;
  brakeLever.add(brkHandle);
  cockpitGroup.add(brakeLever);

  // Ergonomic High-Back Captain's Seat
  const seatGroup = new THREE.Group();
  seatGroup.position.set(0, floorY, cabFrontZ - 2.38);
  const seatMat = new THREE.MeshStandardMaterial({ color: train.interiorPalette.seat, roughness: 0.72 });
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.24, 0.42, 12), metalMat);
  base.position.y = 0.21;
  seatGroup.add(base);
  const cushion = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.14, 0.62), seatMat);
  cushion.position.set(0, 0.46, 0);
  seatGroup.add(cushion);
  const backrest = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.96, 0.14), seatMat);
  backrest.position.set(0, 0.95, -0.26);
  backrest.rotation.x = -0.08;
  seatGroup.add(backrest);
  cockpitGroup.add(seatGroup);

  const aiDriverGroup = createHumanFigure('#0f172a', '#1e293b', true, isLink);
  aiDriverGroup.position.set(0, floorY + 0.08, cabFrontZ - 2.34);
  cockpitGroup.add(aiDriverGroup);

  const cabLight = new THREE.PointLight(isLink ? '#fef9c3' : accentHex, 1.45, 7.5);
  cabLight.position.set(0, floorY + 2.25, cabFrontZ - 1.6);
  cockpitGroup.add(cabLight);

  const instruments = createCockpitInstrumentRig(
    speedCanvas,
    speedTex,
    sysCanvas,
    sysTex,
    routeCanvas,
    routeTex,
    accentHex
  );

  const eyeLocal = new THREE.Vector3(0, floorY + 1.58, cabFrontZ - 2.52);

  return {
    cockpitGroup,
    aiDriverGroup,
    cabLight,
    eyeLocal,
    throttleLever,
    brakeLever,
    warningLightMat,
    instruments,
  };
}

function buildSculptedMaglevNose(
  train: TrainSpec,
  width: number,
  height: number,
  disposables: Array<() => void>,
  options: {
    lineBadge: string;
    destLabel: string;
    accentOverride?: string;
    wiperPivotOut?: { pivot: THREE.Object3D | null };
    headlightMatsOut?: THREE.MeshStandardMaterial[];
  }
): THREE.Group {
  const design = getTrainDesignSpec(train.id);
  const linkLineNum = getSoundTransitLineNum(train.id);
  if (linkLineNum !== null) {
    return buildSoundTransitSeries3Front(linkLineNum, width, height, disposables, options);
  }
  if (isTrimetTrain(train.id) && design.noseArchetype === 'light_rail_s700') {
    return buildSculptedSoundTransitS700Front(null, width, height, disposables, {
      ...options,
      trimetTrain: train,
    });
  }
  return buildSmoothCurvedMaglevNose(train, width, height, disposables, options);
}

function buildClassicFastTrainConsist(
  train: TrainSpec,
  buildOpts: TrainBuildOptions
): BuiltMaglevConsist {
  // Fast Mode: Classic lightweight older-generation boxy train model (ultra-low triangles, zero lights/animations)
  const root = new THREE.Group();
  const cars: THREE.Group[] = [];
  const carOffsetsM: number[] = [];
  const disposables: Array<() => void> = [];

  const accentColor = buildOpts.customAccentColor || train.accentColor;
  const totalCars = Math.min(3, Math.max(2, train.carCount));
  const carLength = 18.0;
  const carWidth = 3.45;
  const carHeight = 3.2;
  const carSpacing = 19.35;

  const bodyMat = new THREE.MeshLambertMaterial({ color: train.primaryColor });
  const accentMat = new THREE.MeshLambertMaterial({ color: accentColor });
  const roofMat = new THREE.MeshLambertMaterial({ color: '#cbd5e1' });
  const glassMat = new THREE.MeshLambertMaterial({
    color: '#7dd3fc',
    transparent: true,
    opacity: 0.28,
    side: THREE.DoubleSide,
  });
  const skirtMat = new THREE.MeshLambertMaterial({ color: '#1e293b' });
  const headlightMat = new THREE.MeshBasicMaterial({ color: '#fef9c3' });
  const warningLightMat = new THREE.MeshStandardMaterial({
    color: '#22c55e',
    emissive: '#22c55e',
    emissiveIntensity: 1.0,
  });
  const levitationGlowMat = new THREE.MeshStandardMaterial({
    color: accentColor,
    emissive: accentColor,
    emissiveIntensity: 0.8,
  });

  const bodyGeo = new THREE.BoxGeometry(carWidth, carHeight, carLength);
  const stripeGeo = new THREE.BoxGeometry(carWidth + 0.04, 0.42, carLength + 0.02);
  const windowBandGeo = new THREE.BoxGeometry(carWidth + 0.05, 0.92, carLength - 1.2);
  const roofGeo = new THREE.BoxGeometry(carWidth - 0.16, 0.18, carLength - 0.2);
  const bogieGeo = new THREE.BoxGeometry(carWidth - 0.55, 0.52, 3.2);
  const noseGeo = new THREE.BoxGeometry(carWidth - 0.06, carHeight * 0.72, 2.2);
  const windGeo = new THREE.BoxGeometry(carWidth - 0.3, 1.05, 0.18);
  const headGeo = new THREE.BoxGeometry(0.42, 0.24, 0.14);

  disposables.push(() => {
    bodyGeo.dispose();
    stripeGeo.dispose();
    windowBandGeo.dispose();
    roofGeo.dispose();
    bogieGeo.dispose();
    noseGeo.dispose();
    windGeo.dispose();
    headGeo.dispose();
    bodyMat.dispose();
    accentMat.dispose();
    roofMat.dispose();
    glassMat.dispose();
    skirtMat.dispose();
    headlightMat.dispose();
    warningLightMat.dispose();
    levitationGlowMat.dispose();
  });

  for (let i = 0; i < totalCars; i++) {
    const car = new THREE.Group();
    const body = new THREE.Mesh(bodyGeo, bodyMat);
    body.position.y = 0.5 + carHeight * 0.5;
    car.add(body);

    const stripe = new THREE.Mesh(stripeGeo, accentMat);
    stripe.position.y = 1.25;
    car.add(stripe);

    const winBand = new THREE.Mesh(windowBandGeo, glassMat);
    winBand.position.y = 2.45;
    car.add(winBand);

    const roof = new THREE.Mesh(roofGeo, roofMat);
    roof.position.y = 0.5 + carHeight + 0.08;
    car.add(roof);

    for (const bz of [-5.8, 5.8]) {
      const bogie = new THREE.Mesh(bogieGeo, skirtMat);
      bogie.position.set(0, 0.36, bz);
      car.add(bogie);
    }

    if (i === 0) {
      const noseGroup = new THREE.Group();
      noseGroup.name = 'exteriorNose';
      const nose = new THREE.Mesh(noseGeo, bodyMat);
      nose.position.set(0, 1.55, carLength * 0.5 + 0.9);
      nose.rotation.x = 0.18;
      noseGroup.add(nose);

      const wind = new THREE.Mesh(windGeo, glassMat);
      wind.position.set(0, 2.55, carLength * 0.5 + 1.55);
      wind.rotation.x = -0.35;
      noseGroup.add(wind);

      for (const sx of [-1.05, 1.05]) {
        const hl = new THREE.Mesh(headGeo, headlightMat);
        hl.position.set(sx, 1.15, carLength * 0.5 + 2.02);
        noseGroup.add(hl);
      }
      car.add(noseGroup);
    }

    car.position.z = -i * carSpacing;
    cars.push(car);
    carOffsetsM.push(-i * carSpacing);
    root.add(car);
  }

  const cockpitGroup = new THREE.Group();
  const dashGeo = new THREE.BoxGeometry(2.6, 0.55, 0.9);
  const dash = new THREE.Mesh(dashGeo, skirtMat);
  dash.position.set(0, 1.55, carLength * 0.5 - 0.9);
  cockpitGroup.add(dash);
  const throttleLever = new THREE.Object3D();
  const brakeLever = new THREE.Object3D();
  cockpitGroup.add(throttleLever, brakeLever);
  cars[0].add(cockpitGroup);
  disposables.push(() => dashGeo.dispose());

  const passengerCabinGroup = new THREE.Group();
  const aiDriverGroup = new THREE.Group();
  cars[0].add(passengerCabinGroup, aiDriverGroup);

  return {
    root,
    cars,
    carOffsetsM,
    cockpitGroup,
    passengerCabinGroup,
    aiDriverGroup,
    cockpitEyeLocal: new THREE.Vector3(0, 2.58, carLength * 0.5 - 1.35),
    passengerSeatLocal: new THREE.Vector3(-0.85, 2.15, 0),
    passengerSeats: [],
    passengerAisleBoundsZ: [-6, 6],
    setCabinLighting: () => {},
    setDoorsOpen: () => {},
    setWiperAngle: () => {},
    setPantographHeight: () => {},
    setHeadlights: () => {},
    setCabLight: () => {},
    throttleLever,
    brakeLever,
    warningLightMat,
    levitationGlowMat,
    instruments: {
      update: () => {},
      dispose: () => {},
    },
    dispose: () => {
      for (const fn of disposables) fn();
    },
  };
}

export function buildMaglevConsist(
  train: TrainSpec,
  buildOpts: TrainBuildOptions = {}
): BuiltMaglevConsist {
  if (buildOpts.fastMode) {
    return buildClassicFastTrainConsist(train, buildOpts);
  }
  const root = new THREE.Group();
  const cars: THREE.Group[] = [];
  const carOffsetsM: number[] = [];
  const disposables: Array<() => void> = [];
  const doorPanels: Array<{ mesh: THREE.Object3D; baseZ: number; slideDir: number }> = [];
  const cabinLights: THREE.PointLight[] = [];
  const ceilingStripMats: THREE.MeshStandardMaterial[] = [];
  const pantographs: Array<{ setRaised: (frac: number) => void }> = [];
  const headlightMats: THREE.MeshStandardMaterial[] = [];
  const wiperRef: { pivot: THREE.Object3D | null } = { pivot: null };

  const linkLineNum = getSoundTransitLineNum(train.id);
  const nycBullet = getNycSubwayBullet(train.id);
  const isTrimet = isTrimetTrain(train.id);
  const isLink = linkLineNum !== null;
  const accentColor = buildOpts.customAccentColor || train.accentColor;
  const totalCars =
    buildOpts.customCarCount && buildOpts.customCarCount >= 2 && buildOpts.customCarCount <= 6
      ? buildOpts.customCarCount
      : train.carCount;

  const lineBadge = linkLineNum ?? nycBullet ?? (isTrimet ? 'MAX' : buildOpts.lineBadge ?? '2');
  const defaultDestByLine: Record<SoundTransitLineNum, string> = {
    '1': 'LYNNWOOD / ANGLE LAKE',
    '2': 'MARINER / REDMOND',
    '3': 'EVERETT / WEST SEATTLE',
    '4': 'ISSAQUAH / KIRKLAND',
  };
  const destLabel =
    buildOpts.customHeadsign ||
    buildOpts.destinationLabel ||
    (linkLineNum
      ? defaultDestByLine[linkLineNum]
      : isTrimet
      ? `${getTrimetBadge(train.id)} · PORTLAND`
      : nycBullet
      ? `NYC (${nycBullet}) LINE`
      : 'EXPRESS');

  const design = getTrainDesignSpec(train.id);
  const carLength = design.carLength;
  const carWidth = design.carWidth;
  const carHeight = design.carHeight;
  const carSpacing = carLength + 1.15; // Clean articulated clearance tailored to each train's carbody length
  const pantoMountY = carHeight + 0.34;

  let skirtMat: THREE.Material;
  let headerMat: THREE.Material;
  if (isLink && linkLineNum) {
    const skirtTex = createSoundTransitSkirtTexture(linkLineNum, buildOpts.customAccentColor || train.accentColor);
    const headerTex = createSoundTransitHeaderTexture(
      linkLineNum,
      train.maxSpeedKmh,
      buildOpts.customAccentColor || train.accentColor
    );
    disposables.push(() => {
      skirtTex.dispose();
      headerTex.dispose();
    });
    skirtMat = new THREE.MeshPhysicalMaterial({
      map: skirtTex,
      metalness: 0.18,
      roughness: 0.2,
      clearcoat: 0.95,
    });
    headerMat = new THREE.MeshPhysicalMaterial({
      map: headerTex,
      metalness: 0.18,
      roughness: 0.22,
      clearcoat: 0.9,
    });
  } else if (isTrimet) {
    const skirtTex = createTrimetSkirtTexture(train, accentColor);
    const headerTex = createTrimetHeaderTexture(train, accentColor);
    disposables.push(() => {
      skirtTex.dispose();
      headerTex.dispose();
    });
    skirtMat = new THREE.MeshPhysicalMaterial({
      map: skirtTex,
      metalness: 0.22,
      roughness: 0.18,
      clearcoat: 0.96,
    });
    headerMat = new THREE.MeshPhysicalMaterial({
      map: headerTex,
      metalness: 0.22,
      roughness: 0.2,
      clearcoat: 0.92,
    });
  } else if (nycBullet) {
    const skirtTex = createNycSubwaySkirtTexture(accentColor);
    const headerTex = createNycSubwayHeaderTexture(nycBullet, accentColor);
    disposables.push(() => {
      skirtTex.dispose();
      headerTex.dispose();
    });
    skirtMat = new THREE.MeshPhysicalMaterial({
      map: skirtTex,
      metalness: 0.74,
      roughness: 0.22,
      clearcoat: 0.78,
    });
    headerMat = new THREE.MeshPhysicalMaterial({
      map: headerTex,
      metalness: 0.7,
      roughness: 0.24,
      clearcoat: 0.7,
    });
  } else {
    // 100% redesigned custom high-res branded livery textures on ALL Maglevs (including lower-end starter!)
    const skirtTex = createMaglevSkirtTexture(train, accentColor);
    const headerTex = createMaglevHeaderTexture(train, accentColor);
    disposables.push(() => {
      skirtTex.dispose();
      headerTex.dispose();
    });
    skirtMat = new THREE.MeshPhysicalMaterial({
      map: skirtTex,
      metalness: train.id === 'titan' || train.id === 'hyperion' ? 0.58 : 0.34,
      roughness: 0.16,
      clearcoat: 1.0,
    });
    headerMat = new THREE.MeshPhysicalMaterial({
      map: headerTex,
      metalness: 0.42,
      roughness: 0.18,
      clearcoat: 0.96,
    });
  }

  const roofMat = new THREE.MeshPhysicalMaterial({
    color: isLink || isTrimet ? '#e8eef5' : nycBullet ? '#94a3b8' : train.secondaryColor,
    metalness: nycBullet ? 0.74 : 0.42,
    roughness: 0.22,
    clearcoat: 0.88,
  });
  const bogieMat = new THREE.MeshStandardMaterial({
    color: '#090f1d',
    metalness: 0.65,
    roughness: 0.48,
  });
  const levitationGlowMat = new THREE.MeshStandardMaterial({
    color: accentColor,
    emissive: accentColor,
    emissiveIntensity: 1.9,
    roughness: 0.18,
  });
  const tailLightMat = new THREE.MeshStandardMaterial({
    color: '#ef4444',
    emissive: '#ef4444',
    emissiveIntensity: 2.6,
  });

  // === LEAD CAR ===
  const leadCar = new THREE.Group();

  const leadPassenger = buildRealWindowedCoach(train, carWidth, carHeight, carLength, {
    isLeadCar: true,
    skirtMat,
    headerMat,
    roofMat,
    accentOverride: accentColor,
    doorPanelsOut: doorPanels,
    cabinLightsOut: cabinLights,
    ceilingStripMatsOut: ceilingStripMats,
  });
  leadCar.add(leadPassenger.group);

  const sealedCabHull = buildSealedCabHullExtension(train, carWidth, carHeight, carLength, {
    skirtMat,
    headerMat,
    roofMat,
  });
  leadCar.add(sealedCabHull);

  const exteriorNose = buildSculptedMaglevNose(train, carWidth, carHeight, disposables, {
    lineBadge,
    destLabel,
    accentOverride: accentColor,
    wiperPivotOut: wiperRef,
    headlightMatsOut: headlightMats,
  });
  exteriorNose.position.set(0, 0.22, carLength * 0.5 - 0.15);
  exteriorNose.name = 'exteriorNose';
  leadCar.add(exteriorNose);

  addUniqueCoachRoofAndBodyHardware(
    leadCar,
    design,
    carWidth,
    carHeight,
    carLength,
    accentColor,
    train.secondaryColor,
    true
  );

  // Real 3D Headlight SpotLight Beam projecting ahead down guideway & mountain tunnels
  const headBeamTarget = new THREE.Object3D();
  headBeamTarget.position.set(0, 0.5, carLength * 0.5 + design.noseLengthM + 72);
  leadCar.add(headBeamTarget);
  const headSpot = new THREE.SpotLight('#e0f2fe', 48, 175, Math.PI * 0.24, 0.55, 1.2);
  headSpot.position.set(0, 1.5, carLength * 0.5 + design.noseLengthM * 0.72);
  headSpot.target = headBeamTarget;
  leadCar.add(headSpot);

  // Continuous underbody bogie shroud + levitation/rail glow trim
  const leadSkirt = new THREE.Mesh(
    new THREE.BoxGeometry(carWidth * 0.92, 0.34, carLength + 0.18),
    bogieMat
  );
  leadSkirt.position.set(0, 0.18, 0);
  leadCar.add(leadSkirt);

  // Smooth curved front roof-to-nose transition fairing collar eliminating any sharp front step!
  const frontCollar = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.18, carWidth * 0.76, 6, 14),
    roofMat
  );
  frontCollar.rotation.z = Math.PI / 2;
  frontCollar.position.set(0, carHeight + 0.24, carLength * 0.5 - 0.04);
  leadCar.add(frontCollar);

  for (const side of [-1, 1]) {
    const levStrip = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.055, carLength * 0.94, 4, 8),
      levitationGlowMat
    );
    levStrip.rotation.x = Math.PI / 2;
    levStrip.position.set(side * (carWidth * 0.46), 0.14, 0);
    leadCar.add(levStrip);
  }

  const cockpitBuilt = buildSpaciousCockpit(train, carWidth, carHeight, carLength, accentColor);
  leadCar.add(cockpitBuilt.cockpitGroup);

  root.add(leadCar);
  cars.push(leadCar);
  carOffsetsM.push(0);

  // === ARTICULATED WINDOWED COACHES & TAIL CAR ===
  for (let i = 1; i < totalCars; i++) {
    const coach = new THREE.Group();
    const isTail = i === totalCars - 1;

    const coachBuilt = buildRealWindowedCoach(train, carWidth, carHeight, carLength, {
      isLeadCar: false,
      skirtMat,
      headerMat,
      roofMat,
      accentOverride: accentColor,
      doorPanelsOut: doorPanels,
      cabinLightsOut: cabinLights,
      ceilingStripMatsOut: ceilingStripMats,
    });
    coach.add(coachBuilt.group);

    addUniqueCoachRoofAndBodyHardware(
      coach,
      design,
      carWidth,
      carHeight,
      carLength,
      accentColor,
      train.secondaryColor,
      false
    );

    // Mount active roof pantographs STRICTLY on overhead-catenary electrified trains (attaching cleanly to y = 4.95m wire!)
    if (train.usesCatenary && (i === 1 || (totalCars >= 4 && i === totalCars - 2))) {
      const panto = buildAnimatedRoofPantograph(pantoMountY);
      panto.group.position.set(0, pantoMountY, 4.6);
      coach.add(panto.group);
      pantographs.push({ setRaised: panto.setRaised });
    }

    // Smooth rounded-shoulder flexible ribbed inter-car accordion gangway bellows
    const belShape = new THREE.Shape();
    const bHw = carWidth * 0.43;
    const bH = carHeight * 0.9;
    const bR = 0.42;
    belShape.moveTo(-bHw, 0);
    belShape.lineTo(bHw, 0);
    belShape.lineTo(bHw, bH - bR);
    belShape.quadraticCurveTo(bHw, bH, bHw - bR, bH);
    belShape.lineTo(-bHw + bR, bH);
    belShape.quadraticCurveTo(-bHw, bH, -bHw, bH - bR);
    belShape.closePath();

    const belGeo = new THREE.ExtrudeGeometry(belShape, {
      depth: 1.12,
      bevelEnabled: true,
      bevelThickness: 0.05,
      bevelSize: 0.04,
      bevelSegments: 3,
      curveSegments: 14,
    });
    belGeo.translate(0, 0, -0.56);
    const bellows = new THREE.Mesh(belGeo, bogieMat);
    bellows.position.set(0, 0.26, carLength * 0.5 + 0.36);
    coach.add(bellows);
    const pleatGeo = new THREE.ExtrudeGeometry(belShape, {
      depth: 0.08,
      bevelEnabled: false,
      curveSegments: 12,
    });
    pleatGeo.translate(0, 0, -0.04);
    const pleatMat = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.78 });
    for (const pleatOff of [-0.36, -0.12, 0.12, 0.36]) {
      const pleat = new THREE.Mesh(pleatGeo, pleatMat);
      pleat.scale.set(1.03, 1.02, 1);
      pleat.position.set(0, 0.24, carLength * 0.5 + 0.36 + pleatOff);
      coach.add(pleat);
    }

    const skirt = new THREE.Mesh(
      new THREE.BoxGeometry(carWidth * 0.92, 0.34, carLength + 0.1),
      bogieMat
    );
    skirt.position.set(0, 0.18, 0);
    coach.add(skirt);

    for (const side of [-1, 1]) {
      const levStrip = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.055, carLength * 0.94, 4, 8),
        levitationGlowMat
      );
      levStrip.rotation.x = Math.PI / 2;
      levStrip.position.set(side * (carWidth * 0.46), 0.14, 0);
      coach.add(levStrip);
    }

    if (isTail) {
      const tailNose = buildSculptedMaglevNose(train, carWidth, carHeight, disposables, {
        lineBadge,
        destLabel,
        accentOverride: accentColor,
      });
      tailNose.rotation.y = Math.PI;
      tailNose.position.set(0, 0.22, -carLength * 0.5 + 0.15);
      coach.add(tailNose);

      // Smooth curved rear roof-to-tail transition fairing collar eliminating any sharp back step!
      const tailCollar = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.18, carWidth * 0.76, 6, 14),
        roofMat
      );
      tailCollar.rotation.z = Math.PI / 2;
      tailCollar.position.set(0, carHeight + 0.24, -carLength * 0.5 + 0.04);
      coach.add(tailCollar);

      const tailLampZOffset = isLink ? 2.55 : Math.max(1.6, design.noseLengthM * 0.86);
      for (const side of [-1, 1]) {
        const tailLamp = new THREE.Mesh(
          new THREE.CapsuleGeometry(0.06, 0.44, 6, 10),
          tailLightMat
        );
        tailLamp.rotation.z = Math.PI / 2;
        tailLamp.position.set(side * (carWidth * 0.25), 1.24, -carLength * 0.5 - tailLampZOffset);
        coach.add(tailLamp);
      }
    }

    root.add(coach);
    cars.push(coach);
    carOffsetsM.push(-i * carSpacing);
  }

  const setCabinLighting = (mode: TrainCabinLightingMode) => {
    const color =
      mode === 'warm' ? '#fde68a' : mode === 'night' ? '#38bdf8' : train.interiorPalette.ceilingLight;
    const intensity = mode === 'night' ? 0.55 : mode === 'warm' ? 1.1 : 1.35;
    const emissiveInt = mode === 'night' ? 0.75 : mode === 'warm' ? 1.45 : 1.95;
    for (const l of cabinLights) {
      l.color.set(color);
      l.intensity = intensity;
    }
    for (const m of ceilingStripMats) {
      m.color.set(color);
      m.emissive.set(color);
      m.emissiveIntensity = emissiveInt;
    }
  };

  const setDoorsOpen = (openFraction: number) => {
    const clamped = THREE.MathUtils.clamp(openFraction, 0, 1);
    const slideDist = clamped * 0.72;
    for (const dp of doorPanels) {
      dp.mesh.position.z = dp.baseZ + dp.slideDir * slideDist;
    }
  };

  const setWiperAngle = (angleRad: number) => {
    if (wiperRef.pivot) {
      wiperRef.pivot.rotation.z = angleRad;
    }
  };

  const setPantographHeight = (raiseFraction: number) => {
    for (const p of pantographs) {
      p.setRaised(raiseFraction);
    }
  };

  const setHeadlights = (mode: HeadlightMode) => {
    const spotInt = mode === 'high' ? 115 : mode === 'low' ? 45 : 0;
    const emInt = mode === 'high' ? 6.2 : mode === 'low' ? 3.4 : 0.25;
    headSpot.intensity = spotInt;
    headSpot.distance = mode === 'high' ? 270 : 145;
    for (const m of headlightMats) {
      m.emissiveIntensity = emInt;
    }
  };

  const setCabLight = (on: boolean) => {
    cockpitBuilt.cabLight.intensity = on ? 1.55 : 0.12;
  };

  const defaultSeat =
    leadPassenger.seats.find((s) => s.row === 3 && s.side === 1) ??
    leadPassenger.seats[0] ?? {
      id: '3A',
      row: 3,
      side: 1 as const,
      isWindow: true,
      localPos: new THREE.Vector3(1.1, 1.66, -2.5),
      defaultYaw: Math.PI * 0.36,
    };

  const dispose = () => {
    cockpitBuilt.instruments.dispose();
    disposables.forEach((fn) => fn());
    root.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const m = obj as THREE.Mesh;
        m.geometry?.dispose();
        if (Array.isArray(m.material)) {
          m.material.forEach((mat) => mat.dispose());
        } else {
          m.material?.dispose();
        }
      }
    });
  };

  return {
    root,
    cars,
    carOffsetsM,
    cockpitGroup: cockpitBuilt.cockpitGroup,
    passengerCabinGroup: leadPassenger.group,
    aiDriverGroup: cockpitBuilt.aiDriverGroup,
    cockpitEyeLocal: cockpitBuilt.eyeLocal,
    passengerSeatLocal: defaultSeat.localPos.clone(),
    passengerSeats: leadPassenger.seats,
    passengerAisleBoundsZ: leadPassenger.aisleBoundsZ,
    setCabinLighting,
    setDoorsOpen,
    setWiperAngle,
    setPantographHeight,
    setHeadlights,
    setCabLight,
    throttleLever: cockpitBuilt.throttleLever,
    brakeLever: cockpitBuilt.brakeLever,
    warningLightMat: cockpitBuilt.warningLightMat,
    levitationGlowMat,
    instruments: cockpitBuilt.instruments,
    dispose,
  };
}
