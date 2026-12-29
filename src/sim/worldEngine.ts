import * as THREE from 'three';
import {
  AIAircraftState,
  AircraftId,
  AirportData,
  RemotePilotState,
  TerrainProvider,
  WeatherState,
} from '../types/flight';
import {
  FEET_TO_METERS,
  WORLD_AIRPORTS,
  destinationPoint,
  haversineNm,
  latLonToLocalMeters,
} from '../data/airports';
import { WaterRenderer } from './WaterRenderer';

function lon2tile(lon: number, zoom: number): number {
  return Math.floor(((lon + 180) / 360) * Math.pow(2, zoom));
}

function lat2tile(lat: number, zoom: number): number {
  const rad = (lat * Math.PI) / 180;
  return Math.floor(
    ((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) *
      Math.pow(2, zoom)
  );
}

function tile2lon(x: number, z: number): number {
  return (x / Math.pow(2, z)) * 360 - 180;
}

function tile2lat(y: number, z: number): number {
  const n = Math.PI - (2 * Math.PI * y) / Math.pow(2, z);
  return (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)));
}

function getImageryUrl(
  provider: TerrainProvider,
  z: number,
  x: number,
  y: number
): string | null {
  if (provider === 'google-earth') {
    return `/api/maps/tile/${z}/${x}/${y}`;
  }
  if (provider === 'esri') {
    return `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${x}`;
  }
  if (provider === 'osm') {
    return `https://tile.openstreetmap.org/${z}/${x}/${y}.png`;
  }
  if (provider === 'topo') {
    return `https://a.tile.opentopomap.org/${z}/${x}/${y}.png`;
  }
  return null;
}

function getElevationUrl(z: number, x: number, y: number): string {
  return `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${x}/${y}.png`;
}

function createProceduralTileTexture(
  z: number,
  tx: number,
  ty: number
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  const seed = (tx * 73856093) ^ (ty * 19349663) ^ (z * 83492791);
  const hueShift = ((Math.abs(seed) % 100) / 100) * 14 - 7;
  ctx.fillStyle = `hsl(${112 + hueShift}, 26%, 30%)`;
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 28; i++) {
    const h = Math.abs(Math.sin(seed + i * 12.9898) * 43758.5453) % 1;
    const h2 = Math.abs(Math.sin(seed + i * 78.233) * 19341.123) % 1;
    const w = 22 + h * 68;
    const bh = 22 + h2 * 68;
    const px = ((i * 53 + Math.abs(seed)) % 240) - 10;
    const py = ((i * 89 + Math.abs(seed >> 3)) % 240) - 10;
    ctx.fillStyle =
      i % 5 === 0
        ? 'rgba(110, 118, 128, 0.28)'
        : i % 3 === 0
        ? 'rgba(138, 146, 92, 0.25)'
        : 'rgba(42, 74, 48, 0.3)';
    ctx.fillRect(px, py, w, bh);
  }

  ctx.strokeStyle = 'rgba(203, 213, 225, 0.14)';
  ctx.lineWidth = 1.5;
  for (let g = 32; g < 256; g += 64) {
    ctx.beginPath();
    ctx.moveTo(g, 0);
    ctx.lineTo(g, 256);
    ctx.moveTo(0, g);
    ctx.lineTo(256, g);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function getReciprocalIdent(ident: string): string {
  const match = ident.match(/^(\d{1,2})([LRC]?)$/);
  if (!match) return ident;
  const num = parseInt(match[1], 10);
  const recip = ((num + 17) % 36) + 1;
  const suffix = match[2] === 'L' ? 'R' : match[2] === 'R' ? 'L' : match[2];
  return `${recip.toString().padStart(2, '0')}${suffix}`;
}

interface FacadeTexturePair {
  map: THREE.CanvasTexture;
  emissiveMap: THREE.CanvasTexture;
}

function createBuildingFacadePair(
  style: 'skyscraper' | 'midrise' | 'suburban'
): FacadeTexturePair {
  const mapCanvas = document.createElement('canvas');
  mapCanvas.width = 256;
  mapCanvas.height = 256;
  const ctx = mapCanvas.getContext('2d')!;

  const emCanvas = document.createElement('canvas');
  emCanvas.width = 256;
  emCanvas.height = 256;
  const ectx = emCanvas.getContext('2d')!;
  ectx.fillStyle = '#000000';
  ectx.fillRect(0, 0, 256, 256);

  if (style === 'skyscraper') {
    // Sleek glass curtain wall skyscraper facade
    ctx.fillStyle = '#33485e';
    ctx.fillRect(0, 0, 256, 256);

    for (let y = 4; y < 252; y += 16) {
      ctx.fillStyle = '#1e2c3b';
      ctx.fillRect(0, y + 11, 256, 4);
      for (let x = 4; x < 252; x += 14) {
        const hash = (x * 37 + y * 19) % 17;
        const lit = hash > 9;
        ctx.fillStyle = lit ? '#7aa4c4' : '#25394d';
        ctx.fillRect(x, y, 10, 10);
        ctx.fillStyle = 'rgba(220,240,255,0.18)';
        ctx.fillRect(x, y, 10, 3);
        if (lit) {
          ectx.fillStyle = hash > 14 ? '#fef3c7' : hash > 11 ? '#bae6fd' : '#fde68a';
          ectx.fillRect(x + 1, y + 1, 8, 8);
        }
      }
    }
  } else if (style === 'midrise') {
    // Commercial / urban apartment concrete & glass facade
    ctx.fillStyle = '#c8cfd6';
    ctx.fillRect(0, 0, 256, 256);

    for (let y = 8; y < 248; y += 22) {
      ctx.fillStyle = '#9aa4b0';
      ctx.fillRect(0, y + 15, 256, 4);
      for (let x = 8; x < 248; x += 20) {
        const hash = (x * 13 + y * 23) % 13;
        const lit = hash > 7;
        ctx.fillStyle = lit ? '#6e8ea8' : '#253242';
        ctx.fillRect(x, y, 13, 12);
        ctx.fillStyle = 'rgba(255,255,255,0.14)';
        ctx.fillRect(x, y, 13, 3);
        if (lit) {
          ectx.fillStyle = hash > 10 ? '#fde68a' : '#fbbf24';
          ectx.fillRect(x + 1, y + 1, 11, 10);
        }
      }
    }
  } else {
    // Suburban / residential stucco & warm windows
    ctx.fillStyle = '#d6cfc4';
    ctx.fillRect(0, 0, 256, 256);
    ctx.fillStyle = '#b7aea1';
    for (let y = 0; y < 256; y += 64) {
      ctx.fillRect(0, y + 58, 256, 6);
    }
    for (let y = 14; y < 246; y += 44) {
      for (let x = 14; x < 244; x += 38) {
        const hash = (x * 11 + y * 29) % 11;
        const lit = hash > 5;
        ctx.fillStyle = '#2d3748';
        ctx.fillRect(x, y, 20, 22);
        ctx.fillStyle = 'rgba(255,255,255,0.16)';
        ctx.fillRect(x + 2, y + 2, 7, 8);
        if (lit) {
          ectx.fillStyle = '#f59e0b';
          ectx.fillRect(x + 2, y + 2, 16, 18);
        }
      }
    }
  }

  const map = new THREE.CanvasTexture(mapCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 8;

  const emissiveMap = new THREE.CanvasTexture(emCanvas);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  emissiveMap.wrapS = THREE.RepeatWrapping;
  emissiveMap.wrapT = THREE.RepeatWrapping;

  return { map, emissiveMap };
}

function createBuildingFacadeTexture(): THREE.CanvasTexture {
  return createBuildingFacadePair('midrise').map;
}

/**
 * Generates an organic multi-lobe fluffy cumulus cloud puff texture with sunlit bright crown
 * and soft atmospheric blue-gray underside — completely eliminates oval/egg cloud artifacts.
 */
function createFluffyCloudTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 256);

  // Soft irregular cumulus billows composed of overlapping feathered cotton puffs
  const puffs: Array<[number, number, number, number, number]> = [
    // [cx, cy, r, brightness(0..1), alpha]
    [128, 152, 68, 0.78, 0.55],
    [82, 156, 54, 0.76, 0.52],
    [176, 156, 56, 0.77, 0.52],
    [54, 146, 38, 0.80, 0.44],
    [204, 148, 36, 0.80, 0.44],
    [96, 122, 54, 0.92, 0.68],
    [154, 118, 56, 0.94, 0.70],
    [126, 98, 58, 0.99, 0.78],
    [76, 134, 42, 0.88, 0.62],
    [180, 132, 44, 0.90, 0.62],
    [108, 86, 42, 1.0, 0.74],
    [148, 90, 44, 1.0, 0.74],
    [128, 76, 36, 1.0, 0.68],
    [66, 120, 32, 0.92, 0.50],
    [192, 122, 30, 0.93, 0.48],
  ];

  for (const [cx, cy, r, br, alpha] of puffs) {
    const grad = ctx.createRadialGradient(cx, cy - r * 0.18, r * 0.08, cx, cy, r);
    const rv = Math.round(224 + br * 31);
    const gv = Math.round(232 + br * 23);
    const bv = Math.round(244 + br * 11);
    grad.addColorStop(0, `rgba(${rv}, ${gv}, ${bv}, ${alpha})`);
    grad.addColorStop(0.55, `rgba(${rv - 8}, ${gv - 6}, ${bv}, ${alpha * 0.62})`);
    grad.addColorStop(1, `rgba(${rv - 16}, ${gv - 12}, ${bv}, 0)`);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createCallsignLabelSprite(callsign: string, aircraftId: string): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = 'rgba(2, 6, 23, 0.84)';
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(6, 6, 244, 52, 12);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#38bdf8';
  ctx.font = 'bold 24px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`${callsign.slice(0, 9)} · ${aircraftId.toUpperCase()}`, 128, 33);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(28, 7, 1);
  sprite.position.set(0, 14, 0);
  sprite.renderOrder = 20;
  return sprite;
}

function createRunwayTexture(
  ident: string,
  surface: 'Asphalt' | 'Concrete'
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 2048;
  const ctx = canvas.getContext('2d')!;

  // Deep realistic dark charcoal asphalt or light weathered concrete
  ctx.fillStyle = surface === 'Concrete' ? '#3f4650' : '#181b20';
  ctx.fillRect(0, 0, 512, 2048);

  // Subtle asphalt grain & tire wear texture
  for (let i = 0; i < 850; i++) {
    ctx.fillStyle =
      i % 2 === 0 ? 'rgba(255,255,255,0.025)' : 'rgba(0,0,0,0.08)';
    ctx.fillRect(
      Math.random() * 512,
      Math.random() * 2048,
      3 + Math.random() * 10,
      8 + Math.random() * 34
    );
  }

  // Rubber touchdown skid zones at both ends
  const drawSkids = (yStart: number) => {
    const grad = ctx.createLinearGradient(0, yStart, 0, yStart + 320);
    grad.addColorStop(0, 'rgba(6, 8, 10, 0)');
    grad.addColorStop(0.35, 'rgba(6, 8, 10, 0.55)');
    grad.addColorStop(1, 'rgba(6, 8, 10, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(184, yStart, 144, 320);
  };
  drawSkids(240);
  drawSkids(1480);

  // Crisp bold white runway side edge stripes
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(16, 0, 14, 2048);
  ctx.fillRect(482, 0, 14, 2048);

  // Threshold piano keys (both ends)
  const drawPianoKeys = (y: number) => {
    for (let k = 0; k < 10; k++) {
      const kx = 48 + k * 42;
      if (k === 4 || k === 5) continue;
      ctx.fillRect(kx, y, 22, 94);
    }
  };
  drawPianoKeys(26);
  drawPianoKeys(1928);

  // Primary takeoff end runway designator (near +Z / bottom of UV -> right-side-up in front of plane!)
  ctx.save();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 104px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(ident, 256, 1815);
  ctx.restore();

  // Opposite reciprocal runway designator (rotated 180° at far end)
  const recipIdent = getReciprocalIdent(ident);
  ctx.save();
  ctx.translate(256, 235);
  ctx.rotate(Math.PI);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 104px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(recipIdent, 0, 0);
  ctx.restore();

  // Aiming point blocks (wide crisp white rectangles)
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(94, 360, 56, 130);
  ctx.fillRect(362, 360, 56, 130);
  ctx.fillRect(94, 1560, 56, 130);
  ctx.fillRect(362, 1560, 56, 130);

  // Touchdown zone pair markers
  const drawTdzPairs = (y: number) => {
    ctx.fillRect(110, y, 22, 52);
    ctx.fillRect(142, y, 22, 52);
    ctx.fillRect(348, y, 22, 52);
    ctx.fillRect(380, y, 22, 52);
  };
  drawTdzPairs(540);
  drawTdzPairs(650);
  drawTdzPairs(1345);
  drawTdzPairs(1455);

  // Bold dashed centerline
  for (let y = 320; y < 1730; y += 84) {
    ctx.fillRect(249, y, 14, 46);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 16;
  return tex;
}

function createConcreteApronTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  // Realistic weathered airport concrete base
  ctx.fillStyle = '#646c76';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle multi-slab tonal variation & concrete aggregate grain
  const slabSize = 64;
  for (let sy = 0; sy < 512; sy += slabSize) {
    for (let sx = 0; sx < 512; sx += slabSize) {
      const hash = Math.abs(Math.sin(sx * 12.9898 + sy * 78.233) * 43758.5453) % 1;
      const tone = 92 + Math.round(hash * 22);
      ctx.fillStyle = `rgb(${tone}, ${tone + 4}, ${tone + 10})`;
      ctx.fillRect(sx + 1, sy + 1, slabSize - 2, slabSize - 2);
    }
  }

  // Fine mineral grain & oil/tire weathering patches
  for (let i = 0; i < 1400; i++) {
    const px = ((i * 73) % 512);
    const py = ((i * 197 + (i >> 2) * 31) % 512);
    ctx.fillStyle = i % 3 === 0 ? 'rgba(255,255,255,0.045)' : 'rgba(15,23,42,0.065)';
    ctx.fillRect(px, py, 2 + (i % 5), 2 + ((i * 3) % 5));
  }
  for (let o = 0; o < 14; o++) {
    const ox = ((o * 137 + 44) % 440) + 36;
    const oy = ((o * 211 + 29) % 440) + 36;
    const og = ctx.createRadialGradient(ox, oy, 2, ox, oy, 26);
    og.addColorStop(0, 'rgba(15, 20, 28, 0.24)');
    og.addColorStop(1, 'rgba(15, 20, 28, 0)');
    ctx.fillStyle = og;
    ctx.beginPath();
    ctx.arc(ox, oy, 26, 0, Math.PI * 2);
    ctx.fill();
  }

  // Tar expansion joint seams between concrete slabs
  ctx.strokeStyle = 'rgba(20, 26, 34, 0.58)';
  ctx.lineWidth = 2;
  for (let p = 0; p <= 512; p += slabSize) {
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, 512);
    ctx.moveTo(0, p);
    ctx.lineTo(512, p);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 16;
  return tex;
}

function createAirportSatelliteGroundPlate(
  airport: AirportData
): { mesh: THREE.Mesh; texture: THREE.CanvasTexture } {
  const z = 16;
  const centerTx = lon2tile(airport.lon, z);
  const centerTy = lat2tile(airport.lat, z);
  const radius = 2; // 5x5 real high-res ESRI z=16 satellite tiles (~3km x 3km!)
  const grid = radius * 2 + 1;
  const tilePx = 256;
  const canvas = document.createElement('canvas');
  canvas.width = grid * tilePx;
  canvas.height = grid * tilePx;
  const ctx = canvas.getContext('2d')!;

  // Clean airport grass/soil fallback before ESRI tiles resolve
  ctx.fillStyle = '#3b4a36';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 16;

  // Compute exact metric span and center offset of the 5x5 tile mosaic relative to airport.lat/lon
  const lonMin = tile2lon(centerTx - radius, z);
  const lonMax = tile2lon(centerTx + radius + 1, z);
  const latMax = tile2lat(centerTy - radius, z);
  const latMin = tile2lat(centerTy + radius + 1, z);

  const nw = latLonToLocalMeters(latMax, lonMin, airport.lat, airport.lon);
  const se = latLonToLocalMeters(latMin, lonMax, airport.lat, airport.lon);
  const widthM = Math.max(400, Math.abs(se.x - nw.x));
  const depthM = Math.max(400, Math.abs(se.z - nw.z));
  const cx = (nw.x + se.x) * 0.5;
  const cz = (nw.z + se.z) * 0.5;

  // Radial feathered alpha mask so satellite plate blends cleanly into terrain tiles
  const alphaCanvas = document.createElement('canvas');
  alphaCanvas.width = 256;
  alphaCanvas.height = 256;
  const actx = alphaCanvas.getContext('2d')!;
  const ag = actx.createRadialGradient(128, 128, 72, 128, 128, 126);
  ag.addColorStop(0, '#ffffff');
  ag.addColorStop(0.74, '#ffffff');
  ag.addColorStop(1, '#000000');
  actx.fillStyle = ag;
  actx.fillRect(0, 0, 256, 256);
  const alphaTex = new THREE.CanvasTexture(alphaCanvas);

  const mat = new THREE.MeshStandardMaterial({
    map: tex,
    alphaMap: alphaTex,
    transparent: true,
    roughness: 0.94,
    metalness: 0.02,
    envMapIntensity: 0.14,
    polygonOffset: true,
    polygonOffsetFactor: 2,
    polygonOffsetUnits: 2,
  });

  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(widthM, depthM), mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(cx, -0.32, cz);
  mesh.receiveShadow = true;
  mesh.renderOrder = 0;

  // Stream real ESRI z=16 satellite tiles onto the airport ground mosaic
  for (let dy = -radius; dy <= radius; dy++) {
    for (let dx = -radius; dx <= radius; dx++) {
      const tx = centerTx + dx;
      const ty = centerTy + dy;
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        ctx.drawImage(img, (dx + radius) * tilePx, (dy + radius) * tilePx, tilePx, tilePx);
        tex.needsUpdate = true;
      };
      img.src = `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${ty}/${tx}`;
    }
  }

  return { mesh, texture: tex };
}

interface TerrainTileRecord {
  key: string;
  z: number;
  x: number;
  y: number;
  mesh: THREE.Mesh;
  material: THREE.MeshStandardMaterial;
  latMin: number;
  latMax: number;
  lonMin: number;
  lonMax: number;
  heights: Float32Array | null;
  waterFlags: Uint8Array | null;
  gridSegs: number;
  lastUsed: number;
}

interface ObstacleBox {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
  label: string;
}

interface AnimatedAirportVehicle {
  mesh: THREE.Group;
  axis: 'z' | 'x';
  baseX: number;
  baseZ: number;
  range: number;
  speed: number;
  phase: number;
}

interface AirportJetwayRecord {
  airportIcao: string;
  gateName: string;
  gateLat: number;
  gateLon: number;
  gateHeadingDeg: number;
  rwyGroup: THREE.Group;
  rotundaLocalX: number;
  rotundaLocalZ: number;
  pivotGroup: THREE.Group;
  slideGroup: THREE.Group;
  cabGroup: THREE.Group;
  beaconMat: THREE.MeshBasicMaterial;
  currentYaw: number;
  currentExt: number;
  currentHeight: number;
}

interface BuiltAirportScenery {
  airport: AirportData;
  group: THREE.Group;
  towerTopLocal: THREE.Vector3;
  localObstacles: ObstacleBox[];
  animatedVehicles: AnimatedAirportVehicle[];
  jetways: AirportJetwayRecord[];
  satelliteGround?: THREE.Mesh;
  radarPivot?: THREE.Object3D;
  beaconPivot?: THREE.Object3D;
  approachStrobes?: THREE.MeshBasicMaterial[];
  interiorGlowMats?: THREE.MeshStandardMaterial[];
}

export class WorldEngine {
  public readonly worldGroup = new THREE.Group();
  public originLat: number;
  public originLon: number;

  private terrainGroup = new THREE.Group();
  private airportGroup = new THREE.Group();
  private cityGroup = new THREE.Group();
  private cloudGroup = new THREE.Group();
  private aiGroup = new THREE.Group();
  private remotePilotsGroup = new THREE.Group();
  private waterRenderer: WaterRenderer;

  private precipPoints: THREE.Points | null = null;
  private precipGeo: THREE.BufferGeometry | null = null;
  private precipPositions: Float32Array;
  private precipMat: THREE.PointsMaterial;

  private skyDome: THREE.Mesh;
  private skyUniforms: {
    topColor: { value: THREE.Color };
    horizonColor: { value: THREE.Color };
    bottomColor: { value: THREE.Color };
    sunDir: { value: THREE.Vector3 };
    sunColor: { value: THREE.Color };
    starOpacity: { value: number };
  };
  public sunLight: THREE.DirectionalLight;
  public hemiLight: THREE.HemisphereLight;
  private scene: THREE.Scene;

  private tiles = new Map<string, TerrainTileRecord>();
  private terrainProvider: TerrainProvider;
  private external3DEarthActive = false;
  private frameCounter = 0;
  private lastTileCheckLat = 999;
  private lastTileCheckLon = 999;
  private maxAnisotropy: number;

  private builtAirports = new Map<string, BuiltAirportScenery>();

  // Global Streaming 3D Cities & Buildings Everywhere (3 pooled InstancedMeshes = 2,060 buildings)
  private citySkyscraperMesh: THREE.InstancedMesh;
  private cityMidriseMesh: THREE.InstancedMesh;
  private citySuburbanMesh: THREE.InstancedMesh;
  private citySkyscraperMat: THREE.MeshStandardMaterial;
  private cityMidriseMat: THREE.MeshStandardMaterial;
  private citySuburbanMat: THREE.MeshStandardMaterial;
  private lastCityLat = 999;
  private lastCityLon = 999;
  private buildingsDirty = true;
  private cityBuildingBoxes: ObstacleBox[] = [];
  private showMultiplayerLabels = true;
  private cloudDensityScale = 1.0;

  private cloudMesh: THREE.InstancedMesh;
  private cloudData: Array<{
    x: number;
    y: number;
    z: number;
    sx: number;
    sy: number;
    rotY: number;
    puffs: Array<{ dx: number; dy: number; dz: number; s: number; rot: number }>;
  }>;
  private cloudMat: THREE.MeshBasicMaterial;

  private aiPlanes: Array<{ state: AIAircraftState; mesh: THREE.Group }> = [];
  private aiEnabled = true;

  private remotePilotMeshes = new Map<
    string,
    {
      mesh: THREE.Group;
      labelSprite: THREE.Sprite;
      callsign: string;
      targetPos: THREE.Vector3;
      targetRot: THREE.Euler;
    }
  >();

  private lightningTimer = 0;
  private attachedJetwayKey: string | null = null;
  private attachedAircraftHeadingRad = 0;
  private attachedAircraftId: AircraftId = 'b738';
  private _jetwayTargetWorld = new THREE.Vector3();
  private _jetwayTargetLocal = new THREE.Vector3();

  constructor(
    scene: THREE.Scene,
    startLat: number,
    startLon: number,
    provider: TerrainProvider,
    maxAnisotropy: number
  ) {
    this.scene = scene;
    this.originLat = startLat;
    this.originLon = startLon;
    this.terrainProvider = provider;
    this.maxAnisotropy = maxAnisotropy;

    scene.add(this.worldGroup);
    this.worldGroup.add(this.terrainGroup);
    this.worldGroup.add(this.airportGroup);
    this.worldGroup.add(this.cityGroup);
    this.worldGroup.add(this.cloudGroup);
    this.worldGroup.add(this.aiGroup);
    this.worldGroup.add(this.remotePilotsGroup);

    // 1. Atmospheric Sky Dome Shader
    this.skyUniforms = {
      topColor: { value: new THREE.Color(0x1b4f9c) },
      horizonColor: { value: new THREE.Color(0xaed2f2) },
      bottomColor: { value: new THREE.Color(0x475569) },
      sunDir: { value: new THREE.Vector3(0.5, 0.5, -0.5).normalize() },
      sunColor: { value: new THREE.Color(0xfff5db) },
      starOpacity: { value: 0.0 },
    };

    const skyMat = new THREE.ShaderMaterial({
      uniforms: this.skyUniforms,
      vertexShader: `
        varying vec3 vWorldDir;
        void main() {
          vWorldDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 topColor;
        uniform vec3 horizonColor;
        uniform vec3 bottomColor;
        uniform vec3 sunDir;
        uniform vec3 sunColor;
        uniform float starOpacity;
        varying vec3 vWorldDir;

        float hash(vec3 p) {
          p = fract(p * 0.3183099 + 0.1);
          p *= 17.0;
          return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
        }

        void main() {
          vec3 dir = normalize(vWorldDir);
          float h = dir.y;
          vec3 col = h >= 0.0
            ? mix(horizonColor, topColor, pow(clamp(h, 0.0, 1.0), 0.55))
            : mix(horizonColor, bottomColor, clamp(-h * 4.5, 0.0, 1.0));

          float sunDot = max(dot(dir, normalize(sunDir)), 0.0);
          col += sunColor * pow(sunDot, 14.0) * 0.35;
          col += sunColor * smoothstep(0.9985, 0.9996, sunDot) * 2.0;

          if (starOpacity > 0.01 && h > 0.04) {
            vec3 starCell = floor(dir * 260.0);
            float n = hash(starCell);
            if (n > 0.9965) {
              col += vec3(0.85, 0.92, 1.0) * starOpacity * smoothstep(0.04, 0.22, h);
            }
          }

          gl_FragColor = vec4(col, 1.0);
        }
      `,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    });
    this.skyDome = new THREE.Mesh(
      new THREE.SphereGeometry(95000, 32, 20),
      skyMat
    );
    scene.add(this.skyDome);

    // 2. Directional Sun + Hemisphere Sky/Ground Fill
    this.sunLight = new THREE.DirectionalLight(0xfff6e5, 2.2);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 360;
    const d = 55;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.02;
    scene.add(this.sunLight);
    scene.add(this.sunLight.target);

    this.hemiLight = new THREE.HemisphereLight(0x9bc7f5, 0x3b483d, 0.85);
    scene.add(this.hemiLight);

    // 3. Animated Physical Water Surface (Oceans, Bays, Lakes)
    this.waterRenderer = new WaterRenderer();
    scene.add(this.waterRenderer.mesh);

    // 4. Realistic Fluffy Multi-Puff Volumetric Cumulus Cloud Deck (zero oval spheres!)
    const cloudClusterCount = 115;
    const puffsPerCloud = 5;
    const cloudTex = createFluffyCloudTexture();
    const cloudGeo = new THREE.PlaneGeometry(1, 1);
    this.cloudMat = new THREE.MeshBasicMaterial({
      map: cloudTex,
      color: 0xffffff,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
      side: THREE.DoubleSide,
      alphaTest: 0.015,
    });
    this.cloudMesh = new THREE.InstancedMesh(
      cloudGeo,
      this.cloudMat,
      cloudClusterCount * puffsPerCloud
    );
    this.cloudMesh.frustumCulled = false;
    this.cloudData = [];
    for (let i = 0; i < cloudClusterCount; i++) {
      const angle = Math.random() * Math.PI * 2;
      const radius = 1400 + Math.random() * 27000;
      const baseScale = 340 + Math.random() * 680;
      const puffs = [];
      for (let p = 0; p < puffsPerCloud; p++) {
        puffs.push({
          dx: (Math.random() - 0.5) * baseScale * 0.95,
          dy: (Math.random() - 0.35) * baseScale * 0.24,
          dz: (Math.random() - 0.5) * baseScale * 0.95,
          s: 0.65 + Math.random() * 0.58,
          rot: (p / puffsPerCloud) * Math.PI + (Math.random() - 0.5) * 0.5,
        });
      }
      this.cloudData.push({
        x: Math.cos(angle) * radius,
        y: 1250 + Math.random() * 2400,
        z: Math.sin(angle) * radius,
        sx: baseScale,
        sy: baseScale * (0.48 + Math.random() * 0.22),
        rotY: Math.random() * Math.PI,
        puffs,
      });
    }
    this.cloudGroup.add(this.cloudMesh);

    // 5. Precipitation Field
    const pCount = 1400;
    this.precipPositions = new Float32Array(pCount * 3);
    for (let i = 0; i < pCount; i++) {
      this.precipPositions[i * 3] = (Math.random() - 0.5) * 140;
      this.precipPositions[i * 3 + 1] = (Math.random() - 0.5) * 80;
      this.precipPositions[i * 3 + 2] = (Math.random() - 0.5) * 140;
    }
    this.precipGeo = new THREE.BufferGeometry();
    this.precipGeo.setAttribute(
      'position',
      new THREE.BufferAttribute(this.precipPositions, 3)
    );
    this.precipMat = new THREE.PointsMaterial({
      color: 0xdbeafe,
      size: 0.45,
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
    });
    this.precipPoints = new THREE.Points(this.precipGeo, this.precipMat);
    this.precipPoints.frustumCulled = false;
    this.precipPoints.visible = false;
    scene.add(this.precipPoints);

    // 6. Global Streaming 3D Buildings Everywhere (Skyscrapers + Mid-Rise + Suburban)
    const skyFacade = createBuildingFacadePair('skyscraper');
    const midFacade = createBuildingFacadePair('midrise');
    const subFacade = createBuildingFacadePair('suburban');

    this.citySkyscraperMat = new THREE.MeshStandardMaterial({
      map: skyFacade.map,
      emissive: new THREE.Color(0xfff4d6),
      emissiveMap: skyFacade.emissiveMap,
      emissiveIntensity: 0.08,
      roughness: 0.34,
      metalness: 0.45,
      envMapIntensity: 0.55,
    });
    this.cityMidriseMat = new THREE.MeshStandardMaterial({
      map: midFacade.map,
      emissive: new THREE.Color(0xffdfa0),
      emissiveMap: midFacade.emissiveMap,
      emissiveIntensity: 0.06,
      roughness: 0.68,
      metalness: 0.14,
      envMapIntensity: 0.28,
    });
    this.citySuburbanMat = new THREE.MeshStandardMaterial({
      map: subFacade.map,
      emissive: new THREE.Color(0xffcc70),
      emissiveMap: subFacade.emissiveMap,
      emissiveIntensity: 0.05,
      roughness: 0.82,
      metalness: 0.06,
      envMapIntensity: 0.2,
    });

    const cityBoxGeo = new THREE.BoxGeometry(1, 1, 1);
    this.citySkyscraperMesh = new THREE.InstancedMesh(cityBoxGeo, this.citySkyscraperMat, 300);
    this.citySkyscraperMesh.frustumCulled = false;
    this.citySkyscraperMesh.count = 0;

    this.cityMidriseMesh = new THREE.InstancedMesh(cityBoxGeo, this.cityMidriseMat, 640);
    this.cityMidriseMesh.frustumCulled = false;
    this.cityMidriseMesh.count = 0;

    this.citySuburbanMesh = new THREE.InstancedMesh(cityBoxGeo, this.citySuburbanMat, 1120);
    this.citySuburbanMesh.frustumCulled = false;
    this.citySuburbanMesh.count = 0;

    this.cityGroup.add(
      this.citySkyscraperMesh,
      this.cityMidriseMesh,
      this.citySuburbanMesh
    );

    const isGoogleEarth = this.terrainProvider === 'google-earth';
    this.cityGroup.visible = !isGoogleEarth;
    this.airportGroup.visible = !isGoogleEarth;
    this.cloudGroup.visible = false;
    this.cloudMesh.count = 0;

    this.spawnAITrafficAround(startLat, startLon);
    this.ensureTerrainTiles(startLat, startLon, true);
    this.ensureNearbyAirports(startLat, startLon);
    this.rebuildGlobalBuildings(startLat, startLon);
  }

  public setExternal3DEarthActive(active: boolean) {
    if (this.external3DEarthActive === active) return;
    this.external3DEarthActive = active;
    const hideProceduralWorld = active || this.terrainProvider === 'google-earth';
    this.terrainGroup.visible = !active;
    this.skyDome.visible = !active;
    this.waterRenderer.mesh.visible = !active;
    this.cityGroup.visible = !hideProceduralWorld;
    this.airportGroup.visible = !hideProceduralWorld;
    this.cloudGroup.visible = false;
    if (active) {
      this.scene.background = null;
      this.scene.fog = null;
    } else {
      this.scene.background = new THREE.Color(0x8ec5ea);
    }
  }

  public setTerrainProvider(
    provider: TerrainProvider,
    currentLat: number,
    currentLon: number
  ) {
    if (this.terrainProvider === provider) return;
    this.terrainProvider = provider;
    const hideProceduralWorld = provider === 'google-earth' || this.external3DEarthActive;
    this.cityGroup.visible = !hideProceduralWorld;
    this.airportGroup.visible = !hideProceduralWorld;
    this.cloudGroup.visible = false;
    if (provider === 'google-earth') {
      this.cityBuildingBoxes = [];
      this.citySkyscraperMesh.count = 0;
      this.cityMidriseMesh.count = 0;
      this.citySuburbanMesh.count = 0;
      this.citySkyscraperMesh.instanceMatrix.needsUpdate = true;
      this.cityMidriseMesh.instanceMatrix.needsUpdate = true;
      this.citySuburbanMesh.instanceMatrix.needsUpdate = true;
    } else {
      this.buildingsDirty = true;
      this.rebuildGlobalBuildings(currentLat, currentLon);
    }
    for (const tile of this.tiles.values()) {
      this.terrainGroup.remove(tile.mesh);
      tile.mesh.geometry.dispose();
      tile.material.map?.dispose();
      tile.material.dispose();
    }
    this.tiles.clear();
    this.ensureTerrainTiles(currentLat, currentLon, true);
  }

  public setAITrafficEnabled(enabled: boolean) {
    this.aiEnabled = enabled;
    this.aiGroup.visible = enabled;
  }

  public setShowMultiplayerLabels(show: boolean) {
    this.showMultiplayerLabels = show;
    for (const entry of this.remotePilotMeshes.values()) {
      entry.labelSprite.visible = show;
    }
  }

  public setCloudDensity(scale: number) {
    this.cloudDensityScale = THREE.MathUtils.clamp(scale, 0, 1.5);
  }

  /**
   * Real 3D Hitbox Collision Checker against:
   * 1. All 3D city skyscrapers, mid-rises & suburban buildings
   * 2. Airport terminal buildings, control towers & hangars
   * 3. Other multiplayer jets & AI traffic aircraft
   */
  public checkWorldCollision(
    aircraftLocalPos: THREE.Vector3,
    aircraftId: AircraftId,
    checkBuildings: boolean,
    checkAircraft: boolean
  ): { kind: 'building' | 'aircraft'; label: string } | null {
    const isA380 = aircraftId === 'a380';
    const isConcorde = aircraftId === 'concorde';
    const halfSpan = isA380 ? 22 : isConcorde ? 10 : 11;
    const halfH = isA380 ? 5.2 : isConcorde ? 3.2 : 2.8;

    const px = aircraftLocalPos.x;
    const py = aircraftLocalPos.y;
    const pz = aircraftLocalPos.z;

    if (checkBuildings && this.terrainProvider !== 'google-earth' && !this.external3DEarthActive) {
      // 1. Streaming 3D city buildings (disabled in Google Earth 3D mode — no artificial buildings)
      for (let i = 0; i < this.cityBuildingBoxes.length; i++) {
        const b = this.cityBuildingBoxes[i];
        if (
          px + halfSpan > b.minX &&
          px - halfSpan < b.maxX &&
          py + halfH > b.minY &&
          py - halfH < b.maxY &&
          pz + halfSpan > b.minZ &&
          pz - halfSpan < b.maxZ
        ) {
          return { kind: 'building', label: b.label };
        }
      }

      // 2. Airport terminals, control towers & perimeter structures (disabled in Google Earth 3D mode)
      for (const built of this.builtAirports.values()) {
        const gx = built.group.position.x;
        const gy = built.group.position.y;
        const gz = built.group.position.z;
        // Quick 4km coarse reject
        if (Math.abs(px - gx) > 4200 || Math.abs(pz - gz) > 4200) continue;
        for (let i = 0; i < built.localObstacles.length; i++) {
          const b = built.localObstacles[i];
          if (
            px + halfSpan > gx + b.minX &&
            px - halfSpan < gx + b.maxX &&
            py + halfH > gy + b.minY &&
            py - halfH < gy + b.maxY &&
            pz + halfSpan > gz + b.minZ &&
            pz - halfSpan < gz + b.maxZ
          ) {
            return { kind: 'building', label: `${built.airport.icao} ${b.label}` };
          }
        }
      }
    }

    if (checkAircraft) {
      const hitDist = isA380 ? 32 : 21;
      const hitDistSq = hitDist * hitDist;

      // 3. Remote multiplayer pilots
      for (const entry of this.remotePilotMeshes.values()) {
        const dx = px - entry.mesh.position.x;
        const dy = py - entry.mesh.position.y;
        const dz = pz - entry.mesh.position.z;
        if (dx * dx + dy * dy + dz * dz < hitDistSq) {
          return {
            kind: 'aircraft',
            label: `Mid-Air / Runway Collision with Pilot ${entry.callsign}`,
          };
        }
      }

      // 4. AI traffic aircraft
      if (this.aiEnabled) {
        for (const ai of this.aiPlanes) {
          const dx = px - ai.mesh.position.x;
          const dy = py - ai.mesh.position.y;
          const dz = pz - ai.mesh.position.z;
          if (dx * dx + dy * dy + dz * dz < hitDistSq) {
            return {
              kind: 'aircraft',
              label: `Mid-Air Collision with ${ai.state.callsign} (${ai.state.aircraftType})`,
            };
          }
        }
      }
    }

    return null;
  }

  public teleportOrigin(lat: number, lon: number) {
    this.originLat = lat;
    this.originLon = lon;
    this.lastTileCheckLat = 999;
    this.lastTileCheckLon = 999;
    this.lastCityLat = 999;
    this.lastCityLon = 999;
    this.buildingsDirty = true;
    this.repositionAllWorldObjects();
    this.ensureTerrainTiles(lat, lon, true);
    this.ensureNearbyAirports(lat, lon);
    this.rebuildGlobalBuildings(lat, lon);
    this.spawnAITrafficAround(lat, lon);
  }

  private repositionAllWorldObjects() {
    for (const tile of this.tiles.values()) {
      this.positionTileMesh(tile);
    }
    for (const built of this.builtAirports.values()) {
      const local = latLonToLocalMeters(
        built.airport.lat,
        built.airport.lon,
        this.originLat,
        this.originLon
      );
      built.group.position.set(
        local.x,
        built.airport.elevationFt * FEET_TO_METERS,
        local.z
      );
    }
    this.buildingsDirty = true;
  }

  private positionTileMesh(tile: TerrainTileRecord) {
    const centerLat = (tile.latMin + tile.latMax) * 0.5;
    const centerLon = (tile.lonMin + tile.lonMax) * 0.5;
    const pos = latLonToLocalMeters(
      centerLat,
      centerLon,
      this.originLat,
      this.originLon
    );
    tile.mesh.position.set(pos.x, 0, pos.z);
  }

  public sampleTerrainElevationAndWater(
    lat: number,
    lon: number
  ): { elevationMeters: number; isWater: boolean; hasData: boolean } {
    let bestTile: TerrainTileRecord | null = null;
    for (const tile of this.tiles.values()) {
      if (
        tile.heights &&
        lat >= tile.latMin &&
        lat <= tile.latMax &&
        lon >= tile.lonMin &&
        lon <= tile.lonMax
      ) {
        if (!bestTile || tile.z > bestTile.z) {
          bestTile = tile;
        }
      }
    }
    if (!bestTile || !bestTile.heights) {
      return { elevationMeters: 0, isWater: false, hasData: false };
    }
    const u = THREE.MathUtils.clamp(
      (lon - bestTile.lonMin) / (bestTile.lonMax - bestTile.lonMin),
      0,
      1
    );
    const v = THREE.MathUtils.clamp(
      (bestTile.latMax - lat) / (bestTile.latMax - bestTile.latMin),
      0,
      1
    );
    const segs = bestTile.gridSegs;
    const col = Math.min(segs, Math.round(u * segs));
    const row = Math.min(segs, Math.round(v * segs));
    const idx = row * (segs + 1) + col;
    const h = bestTile.heights[idx] || 0;
    const isWater = bestTile.waterFlags ? bestTile.waterFlags[idx] === 1 : h <= 0.4;
    return { elevationMeters: Math.max(0, h), isWater, hasData: true };
  }

  private ensureTerrainTiles(lat: number, lon: number, force = false) {
    if (
      !force &&
      Math.abs(lat - this.lastTileCheckLat) < 0.008 &&
      Math.abs(lon - this.lastTileCheckLon) < 0.008
    ) {
      return;
    }
    this.lastTileCheckLat = lat;
    this.lastTileCheckLon = lon;

    const now = performance.now();
    const needed = new Set<string>();

    const rings: Array<{
      z: number;
      radius: number;
      segs: number;
      yOffset: number;
    }> = [
      { z: 16, radius: 2, segs: 28, yOffset: 0 },
      { z: 14, radius: 3, segs: 24, yOffset: -2.8 },
      { z: 11, radius: 2, segs: 16, yOffset: -18 },
    ];

    for (const ring of rings) {
      const cx = lon2tile(lon, ring.z);
      const cy = lat2tile(lat, ring.z);
      const maxTile = Math.pow(2, ring.z);

      for (let dx = -ring.radius; dx <= ring.radius; dx++) {
        for (let dy = -ring.radius; dy <= ring.radius; dy++) {
          const tx = (cx + dx + maxTile) % maxTile;
          const ty = cy + dy;
          if (ty < 0 || ty >= maxTile) continue;

          const key = `${ring.z}/${tx}/${ty}`;
          needed.add(key);

          const existing = this.tiles.get(key);
          if (existing) {
            existing.lastUsed = now;
            continue;
          }

          this.createTerrainTile(ring.z, tx, ty, ring.segs, ring.yOffset, now);
        }
      }
    }

    if (this.tiles.size > 135) {
      for (const [key, tile] of this.tiles.entries()) {
        if (!needed.has(key) && now - tile.lastUsed > 12000) {
          this.terrainGroup.remove(tile.mesh);
          tile.mesh.geometry.dispose();
          tile.material.map?.dispose();
          tile.material.dispose();
          this.tiles.delete(key);
        }
      }
    }
  }

  private createTerrainTile(
    z: number,
    tx: number,
    ty: number,
    segs: number,
    yOffset: number,
    now: number
  ) {
    const key = `${z}/${tx}/${ty}`;
    const lonMin = tile2lon(tx, z);
    const lonMax = tile2lon(tx + 1, z);
    const latMax = tile2lat(ty, z);
    const latMin = tile2lat(ty + 1, z);

    const centerLat = (latMin + latMax) * 0.5;
    const nw = latLonToLocalMeters(
      latMax,
      lonMin,
      centerLat,
      (lonMin + lonMax) * 0.5
    );
    const se = latLonToLocalMeters(
      latMin,
      lonMax,
      centerLat,
      (lonMin + lonMax) * 0.5
    );
    const widthM = Math.max(100, Math.abs(se.x - nw.x)) * 1.008;
    const depthM = Math.max(100, Math.abs(se.z - nw.z)) * 1.008;

    const geo = new THREE.PlaneGeometry(widthM, depthM, segs, segs);
    geo.rotateX(-Math.PI / 2);

    // Pre-flatten terrain vertices near airports immediately before elevation tile loads
    // so terrain at y=0 never flashes or clips through elevated runways (e.g. KSEA 132m)
    const preAirports = WORLD_AIRPORTS.filter(
      (a) =>
        a.lat > latMin - 0.12 &&
        a.lat < latMax + 0.12 &&
        a.lon > lonMin - 0.15 &&
        a.lon < lonMax + 0.15
    );
    if (preAirports.length > 0) {
      const posAttr = geo.attributes.position as THREE.BufferAttribute;
      for (let r = 0; r <= segs; r++) {
        for (let col = 0; col <= segs; col++) {
          const idx = r * (segs + 1) + col;
          const vLat = latMax - (r / segs) * (latMax - latMin);
          const vLon = lonMin + (col / segs) * (lonMax - lonMin);
          let yVal = yOffset;
          for (const ap of preAirports) {
            const dNm = haversineNm(vLat, vLon, ap.lat, ap.lon);
            if (dNm < 2.35) {
              const apElev = ap.elevationFt * FEET_TO_METERS;
              const blend = THREE.MathUtils.smoothstep(dNm, 1.55, 2.35);
              yVal = THREE.MathUtils.lerp(apElev - 1.55, yVal, blend);
            }
          }
          posAttr.setY(idx, yVal);
        }
      }
      posAttr.needsUpdate = true;
    }

    const fallbackTex = createProceduralTileTexture(z, tx, ty);
    const mat = new THREE.MeshStandardMaterial({
      map: fallbackTex,
      roughness: 0.96,
      metalness: 0.0,
      envMapIntensity: 0.12,
      polygonOffset: yOffset < 0,
      polygonOffsetFactor: yOffset < 0 ? 2 : 0,
    });

    const mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = z >= 14;

    const record: TerrainTileRecord = {
      key,
      z,
      x: tx,
      y: ty,
      mesh,
      material: mat,
      latMin,
      latMax,
      lonMin,
      lonMax,
      heights: null,
      waterFlags: null,
      gridSegs: segs,
      lastUsed: now,
    };

    this.positionTileMesh(record);
    this.terrainGroup.add(mesh);
    this.tiles.set(key, record);

    const imgUrl = getImageryUrl(this.terrainProvider, z, tx, ty);
    if (imgUrl) {
      const providerAtFetch = this.terrainProvider;
      const loadTileImage = (src: string, canFallbackToEsri: boolean) => {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => {
          if (!this.tiles.has(key)) return;
          const satTex = new THREE.Texture(img);
          satTex.colorSpace = THREE.SRGBColorSpace;
          satTex.anisotropy = Math.min(16, this.maxAnisotropy);
          satTex.minFilter = THREE.LinearMipmapLinearFilter;
          satTex.magFilter = THREE.LinearFilter;
          satTex.generateMipmaps = true;
          satTex.needsUpdate = true;
          mat.map?.dispose();
          mat.map = satTex;
          mat.needsUpdate = true;
        };
        img.onerror = () => {
          if (canFallbackToEsri && providerAtFetch === 'google-earth') {
            loadTileImage(
              `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${ty}/${tx}`,
              false
            );
          }
        };
        img.src = src;
      };
      loadTileImage(imgUrl, providerAtFetch === 'google-earth');
    }

    const elevImg = new Image();
    elevImg.crossOrigin = 'anonymous';
    elevImg.onload = () => {
      if (!this.tiles.has(key)) return;
      try {
        const c = document.createElement('canvas');
        c.width = segs + 1;
        c.height = segs + 1;
        const cctx = c.getContext('2d')!;
        cctx.drawImage(elevImg, 0, 0, segs + 1, segs + 1);
        const pixels = cctx.getImageData(0, 0, segs + 1, segs + 1).data;
        const posAttr = geo.attributes.position as THREE.BufferAttribute;
        const heights = new Float32Array((segs + 1) * (segs + 1));
        const waterFlags = new Uint8Array((segs + 1) * (segs + 1));

        const nearbyAirports = WORLD_AIRPORTS.filter(
          (a) =>
            a.lat > latMin - 0.12 &&
            a.lat < latMax + 0.12 &&
            a.lon > lonMin - 0.15 &&
            a.lon < lonMax + 0.15
        );

        for (let r = 0; r <= segs; r++) {
          for (let col = 0; col <= segs; col++) {
            const idx = r * (segs + 1) + col;
            const p = idx * 4;
            const R = pixels[p];
            const G = pixels[p + 1];
            const B = pixels[p + 2];
            let elevM = R * 256 + G + B / 256 - 32768;
            if (!Number.isFinite(elevM) || elevM < -200) elevM = 0;

            // Detect sea-level ocean/bay pixels so they dip cleanly below WaterRenderer wave plane (y = 0.25m)
            const isSea = elevM <= 0.6;
            waterFlags[idx] = isSea ? 1 : 0;
            if (isSea) {
              elevM = -3.5;
            }

            if (nearbyAirports.length > 0) {
              const vLat = latMax - (r / segs) * (latMax - latMin);
              const vLon = lonMin + (col / segs) * (lonMax - lonMin);
              for (const ap of nearbyAirports) {
                const dNm = haversineNm(vLat, vLon, ap.lat, ap.lon);
                if (dNm < 2.35) {
                  const apElev = ap.elevationFt * FEET_TO_METERS;
                  const blend = THREE.MathUtils.smoothstep(dNm, 1.55, 2.35);
                  elevM = THREE.MathUtils.lerp(apElev - 1.55, elevM, blend);
                  waterFlags[idx] = 0;
                }
              }
            }

            heights[idx] = Math.max(0, elevM);
            posAttr.setY(idx, elevM + yOffset);
          }
        }
        record.heights = heights;
        record.waterFlags = waterFlags;
        posAttr.needsUpdate = true;
        geo.computeVertexNormals();
        if (z >= 14) {
          this.buildingsDirty = true;
        }
      } catch {
        // Ignore CORS canvas read errors
      }
    };
    elevImg.src = getElevationUrl(z, tx, ty);
  }

  private ensureNearbyAirports(lat: number, lon: number) {
    for (const airport of WORLD_AIRPORTS) {
      const distNm = haversineNm(lat, lon, airport.lat, airport.lon);
      if (distNm < 35 && !this.builtAirports.has(airport.icao)) {
        const built = this.buildAirportScenery(airport);
        this.builtAirports.set(airport.icao, built);
        this.airportGroup.add(built.group);
      } else if (distNm > 65 && this.builtAirports.has(airport.icao)) {
        const old = this.builtAirports.get(airport.icao)!;
        this.airportGroup.remove(old.group);
        old.group.traverse((obj) => {
          if ((obj as THREE.Mesh).isMesh) {
            (obj as THREE.Mesh).geometry.dispose();
          }
        });
        this.builtAirports.delete(airport.icao);
      }
    }
  }

  private buildAirportScenery(airport: AirportData): BuiltAirportScenery {
    const group = new THREE.Group();
    const localOrigin = latLonToLocalMeters(
      airport.lat,
      airport.lon,
      this.originLat,
      this.originLon
    );
    const elevM = airport.elevationFt * FEET_TO_METERS;
    group.position.set(localOrigin.x, elevM, localOrigin.z);

    // Real High-Resolution ESRI z=16 Satellite Imagery Underlay Plate centered on the airport
    const satPlate = createAirportSatelliteGroundPlate(airport);
    satPlate.mesh.visible = !this.external3DEarthActive;
    group.add(satPlate.mesh);

    const concreteTex = createConcreteApronTexture();
    concreteTex.repeat.set(6, 18);
    const taxiMat = new THREE.MeshStandardMaterial({
      map: concreteTex,
      color: 0x9aa3ae,
      roughness: 0.88,
      metalness: 0.04,
      envMapIntensity: 0.18,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const apronTex = createConcreteApronTexture();
    apronTex.repeat.set(14, 42);
    const apronMat = new THREE.MeshStandardMaterial({
      map: apronTex,
      color: 0xb6bec8,
      roughness: 0.86,
      metalness: 0.05,
      envMapIntensity: 0.2,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const terminalMat = new THREE.MeshStandardMaterial({
      color: 0xe6edf5,
      roughness: 0.36,
      metalness: 0.32,
    });
    const terminalRoofMat = new THREE.MeshPhysicalMaterial({
      color: 0xcbd5e1,
      roughness: 0.28,
      metalness: 0.52,
      clearcoat: 0.45,
    });
    const terminalDarkMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.45,
      metalness: 0.55,
    });
    const glassFacadeMat = new THREE.MeshPhysicalMaterial({
      color: 0x7dd3fc,
      roughness: 0.08,
      metalness: 0.18,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      transparent: true,
      opacity: 0.44,
      depthWrite: false,
    });
    const interiorLoungeMat = new THREE.MeshStandardMaterial({
      color: 0xfef3c7,
      emissive: 0xfde68a,
      emissiveIntensity: 0.55,
      roughness: 0.65,
    });
    const vehicleYellowMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      roughness: 0.4,
    });
    const vehicleWhiteMat = new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      roughness: 0.35,
    });

    const primaryRwy = airport.runways[0];
    let towerTopLocal = new THREE.Vector3(260, 46, 0);
    let radarPivot: THREE.Object3D | undefined;
    let beaconPivot: THREE.Object3D | undefined;
    const approachStrobes: THREE.MeshBasicMaterial[] = [];
    const interiorGlowMats: THREE.MeshStandardMaterial[] = [interiorLoungeMat];
    const localObstacles: ObstacleBox[] = [];
    const animatedVehicles: AnimatedAirportVehicle[] = [];
    const jetways: AirportJetwayRecord[] = [];

    airport.runways.forEach((rwy, rwyIdx) => {
      const lengthM = rwy.lengthFt * FEET_TO_METERS;
      const widthM = rwy.widthFt * FEET_TO_METERS;

      const midGeo = destinationPoint(
        rwy.thresholdLat,
        rwy.thresholdLon,
        rwy.headingDeg,
        lengthM * 0.5
      );
      const midLocal = latLonToLocalMeters(
        midGeo.lat,
        midGeo.lon,
        airport.lat,
        airport.lon
      );

      // Step each runway slightly higher (+0.08m per runway) & distinct polygonOffset
      // so intersecting runways (e.g. KSFO, KORD, KJFK) NEVER z-fight
      const rwyGroup = new THREE.Group();
      rwyGroup.position.set(midLocal.x, 0.24 + rwyIdx * 0.08, midLocal.z);
      rwyGroup.rotation.y = -(rwy.headingDeg * Math.PI) / 180;

      const rwyTex = createRunwayTexture(rwy.ident, rwy.surface);
      const rwyMat = new THREE.MeshStandardMaterial({
        map: rwyTex,
        roughness: 0.86,
        metalness: 0.04,
        envMapIntensity: 0.16,
        polygonOffset: true,
        polygonOffsetFactor: -4 - rwyIdx * 2,
        polygonOffsetUnits: -4,
      });
      const rwyMesh = new THREE.Mesh(
        new THREE.PlaneGeometry(widthM, lengthM),
        rwyMat
      );
      rwyMesh.rotation.x = -Math.PI / 2;
      rwyMesh.receiveShadow = true;
      rwyMesh.renderOrder = 4 + rwyIdx;
      rwyGroup.add(rwyMesh);

      // Runway edge lights
      const lightSpacing = 120;
      const numPairs = Math.floor(lengthM / lightSpacing);
      const edgeLightGeo = new THREE.SphereGeometry(0.55, 6, 6);
      const edgeLightMat = new THREE.MeshBasicMaterial({ color: 0xfef3c7 });
      const edgeLights = new THREE.InstancedMesh(
        edgeLightGeo,
        edgeLightMat,
        numPairs * 2
      );
      const dummy = new THREE.Object3D();
      let idx = 0;
      for (let i = 0; i < numPairs; i++) {
        const lz = -lengthM * 0.5 + i * lightSpacing + 40;
        dummy.position.set(-widthM * 0.5 - 2.5, 0.65, lz);
        dummy.updateMatrix();
        edgeLights.setMatrixAt(idx++, dummy.matrix);
        dummy.position.set(widthM * 0.5 + 2.5, 0.65, lz);
        dummy.updateMatrix();
        edgeLights.setMatrixAt(idx++, dummy.matrix);
      }
      edgeLights.computeBoundingSphere();
      rwyGroup.add(edgeLights);

      // PAPI 4-Light Visual Glideslope Indicator
      const papiGroup = new THREE.Group();
      papiGroup.position.set(-widthM * 0.5 - 16, 1.0, lengthM * 0.5 - 320);
      [0xffffff, 0xffffff, 0xef4444, 0xef4444].forEach((col, pIdx) => {
        const bulb = new THREE.Mesh(
          new THREE.SphereGeometry(0.95, 8, 8),
          new THREE.MeshBasicMaterial({ color: col })
        );
        bulb.position.set(-pIdx * 4.5, 0, 0);
        papiGroup.add(bulb);
      });
      rwyGroup.add(papiGroup);

      // Threshold green lights
      for (let t = -3; t <= 3; t++) {
        const gLight = new THREE.Mesh(
          new THREE.SphereGeometry(0.65, 6, 6),
          new THREE.MeshBasicMaterial({ color: 0x22c55e })
        );
        gLight.position.set(t * (widthM * 0.14), 0.7, lengthM * 0.5);
        rwyGroup.add(gLight);
      }

      if (rwyIdx === 0) {
        // ALSF-2 Approach Lighting System with Animated Sequential White "Rabbit" Strobes
        const alsfBarMat = new THREE.MeshBasicMaterial({ color: 0xfef9c3 });
        const alsfRedMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
        for (let s = 0; s < 14; s++) {
          const az = lengthM * 0.5 + 34 + s * 32;
          const post = new THREE.Mesh(
            new THREE.BoxGeometry(s === 8 ? 22 : 6.4, 0.42, 0.5),
            terminalDarkMat
          );
          post.position.set(0, 1.35, az);
          rwyGroup.add(post);

          const barLight = new THREE.Mesh(
            new THREE.BoxGeometry(s === 8 ? 21 : 5.8, 0.55, 0.42),
            s < 2 ? alsfRedMat : alsfBarMat
          );
          barLight.position.set(0, 1.72, az);
          rwyGroup.add(barLight);

          // Sequential bright white strobe flasher bulb
          const strobeMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
          approachStrobes.push(strobeMat);
          const strobe = new THREE.Mesh(new THREE.SphereGeometry(0.92, 8, 8), strobeMat);
          strobe.position.set(0, 2.05, az);
          rwyGroup.add(strobe);
        }

        // Parallel Main Taxiway with Yellow Centerline & Blue Taxiway Edge Lights
        const taxiway = new THREE.Mesh(
          new THREE.PlaneGeometry(28, lengthM * 0.92),
          taxiMat
        );
        taxiway.rotation.x = -Math.PI / 2;
        taxiway.position.set(widthM * 0.5 + 115, -0.14, 0);
        taxiway.receiveShadow = true;
        taxiway.renderOrder = 2;
        rwyGroup.add(taxiway);

        const yellowLineMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
        const blackCasingMat = new THREE.MeshBasicMaterial({ color: 0x0f172a });
        const taxiCenterCasing = new THREE.Mesh(
          new THREE.PlaneGeometry(1.15, lengthM * 0.9),
          blackCasingMat
        );
        taxiCenterCasing.rotation.x = -Math.PI / 2;
        taxiCenterCasing.position.set(widthM * 0.5 + 115, -0.105, 0);
        taxiCenterCasing.renderOrder = 3;
        rwyGroup.add(taxiCenterCasing);

        const taxiCenterLine = new THREE.Mesh(
          new THREE.PlaneGeometry(0.52, lengthM * 0.9),
          yellowLineMat
        );
        taxiCenterLine.rotation.x = -Math.PI / 2;
        taxiCenterLine.position.set(widthM * 0.5 + 115, -0.095, 0);
        taxiCenterLine.renderOrder = 4;
        rwyGroup.add(taxiCenterLine);

        // Blue LED taxiway edge lights along parallel taxiway
        const blueLightGeo = new THREE.SphereGeometry(0.42, 6, 6);
        const blueLightMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
        const taxiLightPairs = Math.max(8, Math.floor((lengthM * 0.88) / 140));
        const blueLights = new THREE.InstancedMesh(blueLightGeo, blueLightMat, taxiLightPairs * 2);
        const bld = new THREE.Object3D();
        let bi = 0;
        for (let i = 0; i < taxiLightPairs; i++) {
          const tz = -lengthM * 0.44 + i * 140;
          bld.position.set(widthM * 0.5 + 115 - 15.2, 0.55, tz);
          bld.updateMatrix();
          blueLights.setMatrixAt(bi++, bld.matrix);
          bld.position.set(widthM * 0.5 + 115 + 15.2, 0.55, tz);
          bld.updateMatrix();
          blueLights.setMatrixAt(bi++, bld.matrix);
        }
        blueLights.computeBoundingSphere();
        rwyGroup.add(blueLights);

        // Connectors with Yellow Lead-Off Centerlines & Red/White ILS Hold-Short Bars
        const holdRedMat = new THREE.MeshBasicMaterial({ color: 0xdc2626 });
        [-0.42, -0.15, 0.15, 0.42].forEach((frac) => {
          const cz = lengthM * frac;
          const conn = new THREE.Mesh(
            new THREE.PlaneGeometry(100, 26),
            taxiMat
          );
          conn.rotation.x = -Math.PI / 2;
          conn.position.set(widthM * 0.5 + 51, -0.11, cz);
          conn.receiveShadow = true;
          conn.renderOrder = 3;
          rwyGroup.add(conn);

          const connLine = new THREE.Mesh(
            new THREE.PlaneGeometry(98, 0.5),
            yellowLineMat
          );
          connLine.rotation.x = -Math.PI / 2;
          connLine.position.set(widthM * 0.5 + 51, -0.085, cz);
          connLine.renderOrder = 4;
          rwyGroup.add(connLine);

          // Red Runway Hold-Short Box & Yellow Double Hold Lines
          const holdBox = new THREE.Mesh(
            new THREE.PlaneGeometry(3.2, 22),
            holdRedMat
          );
          holdBox.rotation.x = -Math.PI / 2;
          holdBox.position.set(widthM * 0.5 + 26, -0.08, cz);
          holdBox.renderOrder = 4;
          rwyGroup.add(holdBox);

          const holdLine = new THREE.Mesh(
            new THREE.PlaneGeometry(0.95, 24),
            yellowLineMat
          );
          holdLine.rotation.x = -Math.PI / 2;
          holdLine.position.set(widthM * 0.5 + 21.5, -0.08, cz);
          holdLine.renderOrder = 4;
          rwyGroup.add(holdLine);
        });

        // Photorealistic Weathered Concrete Apron Ramp
        const apron = new THREE.Mesh(
          new THREE.PlaneGeometry(260, 860),
          apronMat
        );
        apron.rotation.x = -Math.PI / 2;
        apron.position.set(widthM * 0.5 + 255, -0.17, lengthM * 0.12);
        apron.receiveShadow = true;
        apron.renderOrder = 1;
        rwyGroup.add(apron);

        // === 200% REAL ARCHITECTURAL INTERNATIONAL TERMINAL (Curved Wing Canopy + Transparent Curtain Wall + Illuminated Lounge Interior) ===
        const termX = widthM * 0.5 + 370;
        const termZ = lengthM * 0.12;
        const termLen = 530;

        // 1) Lower architectural concrete podium & concourse floor slabs
        const termBase = new THREE.Mesh(
          new THREE.BoxGeometry(58, 4.4, termLen),
          terminalMat
        );
        termBase.position.set(termX + 2, 2.2, termZ);
        termBase.castShadow = true;
        termBase.receiveShadow = true;
        rwyGroup.add(termBase);

        const secondDeckFloor = new THREE.Mesh(
          new THREE.BoxGeometry(56, 0.85, termLen - 6),
          terminalDarkMat
        );
        secondDeckFloor.position.set(termX + 1.5, 9.2, termZ);
        rwyGroup.add(secondDeckFloor);

        // 2) Illuminated Interior Boarding Lounge Core (visible behind the transparent curtain-wall glass!)
        const loungeCore = new THREE.Mesh(
          new THREE.BoxGeometry(46, 12.2, termLen - 18),
          interiorLoungeMat
        );
        loungeCore.position.set(termX + 5, 10.6, termZ);
        rwyGroup.add(loungeCore);

        // Glowing blue Departure FIDS info panels inside the glass concourse
        const fidsMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
        for (let f = -4; f <= 4; f++) {
          const fids = new THREE.Mesh(new THREE.BoxGeometry(0.6, 2.4, 7.5), fidsMat);
          fids.position.set(termX - 18.6, 12.4, termZ + f * 52);
          rwyGroup.add(fids);
        }

        // 3) Transparent Architectural Glass Curtain-Wall Facade (Airside & Landside)
        const termGlass = new THREE.Mesh(
          new THREE.BoxGeometry(62, 13.6, termLen - 8),
          glassFacadeMat
        );
        termGlass.position.set(termX, 11.2, termZ);
        rwyGroup.add(termGlass);

        // Structural Anodized Aluminum Curtain-Wall Vertical Mullions & Exterior Cantilever V-Columns
        const mullionCount = 44;
        const mullionGeo = new THREE.BoxGeometry(0.55, 13.8, 0.42);
        const mullionInst = new THREE.InstancedMesh(mullionGeo, terminalDarkMat, mullionCount * 2);
        const mDum = new THREE.Object3D();
        let mi = 0;
        for (let m = 0; m < mullionCount; m++) {
          const mz = termZ - termLen * 0.48 + (m / (mullionCount - 1)) * (termLen * 0.96);
          mDum.position.set(termX - 31.1, 11.2, mz);
          mDum.updateMatrix();
          mullionInst.setMatrixAt(mi++, mDum.matrix);
          mDum.position.set(termX + 31.1, 11.2, mz);
          mDum.updateMatrix();
          mullionInst.setMatrixAt(mi++, mDum.matrix);
        }
        mullionInst.computeBoundingSphere();
        rwyGroup.add(mullionInst);

        // Angled Architectural Steel V-Columns supporting the sweeping cantilevered wing roof
        for (let c = -6; c <= 6; c++) {
          const cz = termZ + c * 40;
          for (const side of [-1, 1]) {
            const col = new THREE.Mesh(
              new THREE.CylinderGeometry(0.48, 0.62, 19.5, 10),
              terminalMat
            );
            col.position.set(termX - 34.5, 9.6, cz + side * 2.2);
            col.rotation.z = 0.14;
            col.rotation.x = side * 0.16;
            rwyGroup.add(col);
          }
        }

        // 4) Sweeping Aerodynamic Winged Curved Roof Canopy (ExtrudeGeometry — NOT a flat box!)
        const roofWingShape = new THREE.Shape();
        roofWingShape.moveTo(-43, 0);
        roofWingShape.quadraticCurveTo(-18, 5.8, 0, 6.4);
        roofWingShape.quadraticCurveTo(22, 5.6, 44, 1.4);
        roofWingShape.lineTo(42, -0.8);
        roofWingShape.quadraticCurveTo(18, 2.8, 0, 3.2);
        roofWingShape.quadraticCurveTo(-18, 2.8, -41, -1.2);
        roofWingShape.closePath();

        const roofWingGeo = new THREE.ExtrudeGeometry(roofWingShape, {
          depth: termLen + 26,
          bevelEnabled: true,
          bevelThickness: 1.2,
          bevelSize: 0.9,
          bevelSegments: 3,
          curveSegments: 18,
        });
        roofWingGeo.translate(0, 0, -(termLen + 26) * 0.5);
        const roofWingMesh = new THREE.Mesh(roofWingGeo, terminalRoofMat);
        roofWingMesh.position.set(termX, 17.6, termZ);
        roofWingMesh.castShadow = true;
        rwyGroup.add(roofWingMesh);

        // Curved Glass Skylight Atrium Spine & Rooftop Mechanical Penthouses
        const skylight = new THREE.Mesh(
          new THREE.CylinderGeometry(7.2, 7.2, termLen - 40, 14, 1, false, 0, Math.PI),
          glassFacadeMat
        );
        skylight.rotation.x = Math.PI / 2;
        skylight.rotation.z = Math.PI / 2;
        skylight.position.set(termX, 23.2, termZ);
        rwyGroup.add(skylight);

        for (const pz of [-145, 0, 145]) {
          const pent = new THREE.Mesh(new THREE.BoxGeometry(16, 3.4, 24), terminalDarkMat);
          pent.position.set(termX + 16, 23.8, termZ + pz);
          rwyGroup.add(pent);
        }

        // Glowing Architectural Airport Name Fascia Banner centered above the airside facade
        const fasciaCanvas = document.createElement('canvas');
        fasciaCanvas.width = 512;
        fasciaCanvas.height = 96;
        const fctx = fasciaCanvas.getContext('2d')!;
        fctx.fillStyle = '#0f172a';
        fctx.fillRect(0, 0, 512, 96);
        fctx.fillStyle = '#38bdf8';
        fctx.fillRect(0, 0, 512, 6);
        fctx.fillRect(0, 90, 512, 6);
        fctx.fillStyle = '#f8fafc';
        fctx.font = 'bold 34px sans-serif';
        fctx.textAlign = 'center';
        fctx.textBaseline = 'middle';
        fctx.fillText(`${airport.icao} · ${airport.city.toUpperCase()} INTL`, 256, 48);
        const fasciaTex = new THREE.CanvasTexture(fasciaCanvas);
        fasciaTex.colorSpace = THREE.SRGBColorSpace;
        const fasciaSign = new THREE.Mesh(
          new THREE.PlaneGeometry(46, 6.2),
          new THREE.MeshBasicMaterial({ map: fasciaTex })
        );
        fasciaSign.rotation.y = -Math.PI / 2;
        fasciaSign.position.set(termX - 38.6, 17.8, termZ);
        rwyGroup.add(fasciaSign);

        // Tall Apron High-Mast Floodlight Towers illuminating the stands
        const floodBulbMat = new THREE.MeshBasicMaterial({ color: 0xfef9c3 });
        for (let fl = -3; fl <= 3; fl++) {
          const fz = termZ + fl * 75;
          const mast = new THREE.Mesh(
            new THREE.CylinderGeometry(0.32, 0.55, 24, 8),
            terminalDarkMat
          );
          mast.position.set(termX - 36, 12, fz);
          rwyGroup.add(mast);
          const head = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.8, 4.2), floodBulbMat);
          head.position.set(termX - 36.8, 24.2, fz);
          rwyGroup.add(head);
        }

        // 8 Interactive Gates (A1–A8) with Composite 3D Telescoping Jetways & Apron Stand Markings
        const standLineMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
        const jetwayMetalMat = new THREE.MeshStandardMaterial({
          color: 0xe2e8f0,
          roughness: 0.38,
          metalness: 0.45,
        });
        const jetwayTrimMat = new THREE.MeshStandardMaterial({
          color: 0x334155,
          roughness: 0.55,
          metalness: 0.35,
        });
        const jetwayGlassMat = new THREE.MeshPhysicalMaterial({
          color: 0x38bdf8,
          roughness: 0.14,
          metalness: 0.25,
          transparent: true,
          opacity: 0.62,
        });
        const jetwayRubberMat = new THREE.MeshStandardMaterial({
          color: 0x1e293b,
          roughness: 0.92,
          metalness: 0.04,
        });
        const tireMat = new THREE.MeshStandardMaterial({
          color: 0x0f172a,
          roughness: 0.9,
        });

        for (let g = 0; g < 8; g++) {
          const jz = termZ - 210 + g * 60;
          const gateName = airport.gates[g] || `A${g + 1}`;

          // Painted yellow nose-in parking stand lead-in line & stop bar
          const leadIn = new THREE.Mesh(
            new THREE.PlaneGeometry(54, 0.7),
            standLineMat
          );
          leadIn.rotation.x = -Math.PI / 2;
          leadIn.position.set(termX - 88, -0.11, jz);
          leadIn.renderOrder = 4;
          rwyGroup.add(leadIn);

          const stopBar = new THREE.Mesh(
            new THREE.PlaneGeometry(1.1, 10),
            standLineMat
          );
          stopBar.rotation.x = -Math.PI / 2;
          stopBar.position.set(termX - 66, -0.11, jz);
          stopBar.renderOrder = 4;
          rwyGroup.add(stopBar);

          // Glowing Gate Number Sign on terminal facade above each jetway portal
          const signCanvas = document.createElement('canvas');
          signCanvas.width = 160;
          signCanvas.height = 80;
          const sctx = signCanvas.getContext('2d')!;
          sctx.fillStyle = '#0f172a';
          sctx.fillRect(0, 0, 160, 80);
          sctx.strokeStyle = '#38bdf8';
          sctx.lineWidth = 6;
          sctx.strokeRect(4, 4, 152, 72);
          sctx.fillStyle = '#f8fafc';
          sctx.font = 'bold 42px monospace';
          sctx.textAlign = 'center';
          sctx.textBaseline = 'middle';
          sctx.fillText(gateName, 80, 42);
          const signTex = new THREE.CanvasTexture(signCanvas);
          signTex.colorSpace = THREE.SRGBColorSpace;
          const gateSign = new THREE.Mesh(
            new THREE.PlaneGeometry(5.6, 2.8),
            new THREE.MeshBasicMaterial({ map: signTex })
          );
          gateSign.rotation.y = -Math.PI / 2;
          gateSign.position.set(termX - 31.6, 12.2, jz);
          rwyGroup.add(gateSign);

          // Composite 3D Telescoping Passenger Boarding Bridge (Jetway)
          const rotundaX = termX - 34;
          const rotundaZ = jz - 9.5;

          // 1) Fixed terminal connector corridor & cylindrical rotunda support pillar
          const connector = new THREE.Mesh(
            new THREE.BoxGeometry(5.5, 3.2, 3.4),
            jetwayMetalMat
          );
          connector.position.set(termX - 31.5, 4.6, rotundaZ);
          rwyGroup.add(connector);

          const pillar = new THREE.Mesh(
            new THREE.CylinderGeometry(1.25, 1.45, 4.6, 12),
            jetwayTrimMat
          );
          pillar.position.set(rotundaX, 2.3, rotundaZ);
          rwyGroup.add(pillar);

          const rotundaDrum = new THREE.Mesh(
            new THREE.CylinderGeometry(2.3, 2.3, 3.5, 14),
            jetwayMetalMat
          );
          rotundaDrum.position.set(rotundaX, 4.6, rotundaZ);
          rwyGroup.add(rotundaDrum);

          // 2) Pivoting outer bridge arm (extends along -X toward parked aircraft)
          const pivotGroup = new THREE.Group();
          pivotGroup.position.set(rotundaX, 4.5, rotundaZ);
          rwyGroup.add(pivotGroup);

          const outerTube = new THREE.Mesh(
            new THREE.BoxGeometry(11.5, 3.1, 2.8),
            jetwayMetalMat
          );
          outerTube.position.set(-6.2, 0, 0);
          pivotGroup.add(outerTube);

          const outerGlassL = new THREE.Mesh(
            new THREE.BoxGeometry(9.6, 1.35, 2.88),
            jetwayGlassMat
          );
          outerGlassL.position.set(-6.2, 0.15, 0);
          pivotGroup.add(outerGlassL);

          // 3) Telescoping inner tunnel + wheeled drive bogie + flexible rubber docking canopy
          const slideGroup = new THREE.Group();
          slideGroup.position.set(-11.5, 0, 0);
          pivotGroup.add(slideGroup);

          const innerTube = new THREE.Mesh(
            new THREE.BoxGeometry(11.0, 2.75, 2.45),
            jetwayMetalMat
          );
          innerTube.position.set(-2.5, 0, 0);
          slideGroup.add(innerTube);

          const stripeBand = new THREE.Mesh(
            new THREE.BoxGeometry(10.8, 0.28, 2.52),
            vehicleYellowMat
          );
          stripeBand.position.set(-2.5, -0.95, 0);
          slideGroup.add(stripeBand);

          // Drive bogie vertical struts & dual rubber tires touching the apron tarmac
          const strutL = new THREE.Mesh(
            new THREE.CylinderGeometry(0.24, 0.24, 3.9, 8),
            jetwayTrimMat
          );
          strutL.position.set(-5.8, -2.5, -0.95);
          slideGroup.add(strutL);

          const strutR = strutL.clone();
          strutR.position.set(-5.8, -2.5, 0.95);
          slideGroup.add(strutR);

          const axleBar = new THREE.Mesh(
            new THREE.BoxGeometry(1.1, 0.55, 2.8),
            vehicleYellowMat
          );
          axleBar.position.set(-5.8, -3.95, 0);
          slideGroup.add(axleBar);

          for (const tz of [-1.25, 1.25]) {
            const wheel = new THREE.Mesh(
              new THREE.CylinderGeometry(0.55, 0.55, 0.42, 12),
              tireMat
            );
            wheel.rotation.x = Math.PI / 2;
            wheel.position.set(-5.8, -3.95, tz);
            slideGroup.add(wheel);
          }

          // Docking cab & flexible rubber accordion hood
          const cabGroup = new THREE.Group();
          cabGroup.position.set(-8.2, 0, 0);
          slideGroup.add(cabGroup);

          const cabBody = new THREE.Mesh(
            new THREE.BoxGeometry(2.6, 2.95, 2.7),
            jetwayTrimMat
          );
          cabGroup.add(cabBody);

          const canopyHood = new THREE.Mesh(
            new THREE.BoxGeometry(1.4, 2.85, 2.55),
            jetwayRubberMat
          );
          canopyHood.position.set(-1.7, 0, 0);
          cabGroup.add(canopyHood);

          const beaconMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b });
          const dockBeacon = new THREE.Mesh(
            new THREE.SphereGeometry(0.28, 8, 8),
            beaconMat
          );
          dockBeacon.position.set(-0.4, 1.72, 0);
          cabGroup.add(dockBeacon);

          // Exact geographic stand coordinates for Gate A1..A8 (matches physics.ts spawnType === 'gate')
          const alongFromThreshold = lengthM * 0.5 - jz;
          const midPt = destinationPoint(
            rwy.thresholdLat,
            rwy.thresholdLon,
            rwy.headingDeg,
            alongFromThreshold
          );
          const standGeo = destinationPoint(
            midPt.lat,
            midPt.lon,
            (rwy.headingDeg + 90) % 360,
            termX - 74
          );

          jetways.push({
            airportIcao: airport.icao,
            gateName,
            gateLat: standGeo.lat,
            gateLon: standGeo.lon,
            gateHeadingDeg: (rwy.headingDeg + 90) % 360,
            rwyGroup,
            rotundaLocalX: rotundaX,
            rotundaLocalZ: rotundaZ,
            pivotGroup,
            slideGroup,
            cabGroup,
            beaconMat,
            currentYaw: 0,
            currentExt: 0,
            currentHeight: 4.5,
          });

          // Ground service vehicles parked clear of the jetway & nose-in lead-in
          const tug = new THREE.Mesh(
            new THREE.BoxGeometry(5.5, 2.2, 3.0),
            vehicleYellowMat
          );
          tug.position.set(termX - 58, 1.1, jz + 15);
          rwyGroup.add(tug);

          const fuelTruck = new THREE.Mesh(
            new THREE.BoxGeometry(10.5, 3.2, 3.2),
            vehicleWhiteMat
          );
          fuelTruck.position.set(termX - 78, 1.6, jz + 18);
          rwyGroup.add(fuelTruck);
        }

        // Curved-Roof Maintenance Hangars, Cargo Building & Fuel Farm Tanks
        const hangarMat = new THREE.MeshStandardMaterial({
          color: 0x64748b,
          roughness: 0.65,
          metalness: 0.28,
        });
        const hangarRoofMat = new THREE.MeshStandardMaterial({
          color: 0x334155,
          roughness: 0.55,
          metalness: 0.35,
        });
        const fuelTankMat = new THREE.MeshStandardMaterial({
          color: 0xe2e8f0,
          roughness: 0.4,
          metalness: 0.35,
        });

        for (let h = 0; h < 2; h++) {
          const hx = termX + 6;
          const hz = termZ + 325 + h * 76;
          const hangarBody = new THREE.Mesh(
            new THREE.BoxGeometry(64, 16, 56),
            hangarMat
          );
          hangarBody.position.set(hx, 8, hz);
          rwyGroup.add(hangarBody);

          const hangarRoof = new THREE.Mesh(
            new THREE.CylinderGeometry(28, 28, 64, 14, 1, false, 0, Math.PI),
            hangarRoofMat
          );
          hangarRoof.rotation.z = Math.PI / 2;
          hangarRoof.position.set(hx, 16, hz);
          rwyGroup.add(hangarRoof);
        }

        // Cargo Logistics Terminal
        const cargoBldg = new THREE.Mesh(
          new THREE.BoxGeometry(52, 13, 108),
          new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.72, metalness: 0.15 })
        );
        cargoBldg.position.set(termX + 8, 6.5, termZ - 355);
        rwyGroup.add(cargoBldg);

        // Aviation Fuel Station Storage Tanks
        for (let f = 0; f < 3; f++) {
          const tank = new THREE.Mesh(
            new THREE.CylinderGeometry(8.5, 8.5, 11, 16),
            fuelTankMat
          );
          tank.position.set(termX + 56, 5.5, termZ - 310 - f * 24);
          rwyGroup.add(tank);
        }

        // Moving Apron Ground Service Vehicles (Fuel Truck, Shuttle Bus, Baggage Train, Pushback Tug)
        const busBlueMat = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.42 });
        const redStripeMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.45 });
        const makeMovingVehicle = (
          bodyLen: number,
          bodyH: number,
          bodyW: number,
          mat: THREE.Material,
          isBaggageTrain = false
        ) => {
          const g = new THREE.Group();
          const body = new THREE.Mesh(new THREE.BoxGeometry(bodyW, bodyH, bodyLen), mat);
          body.position.y = bodyH * 0.5 + 0.35;
          g.add(body);
          const beaconTop = new THREE.Mesh(
            new THREE.SphereGeometry(0.45, 6, 6),
            new THREE.MeshBasicMaterial({ color: 0xf59e0b })
          );
          beaconTop.position.set(0, bodyH + 0.65, bodyLen * 0.25);
          g.add(beaconTop);
          if (isBaggageTrain) {
            for (let c = 1; c <= 2; c++) {
              const cart = new THREE.Mesh(
                new THREE.BoxGeometry(bodyW * 0.9, 1.5, 3.6),
                vehicleWhiteMat
              );
              cart.position.set(0, 1.05, -bodyLen * 0.6 - c * 4.4);
              g.add(cart);
            }
          }
          return g;
        };

        const movingSpecs: Array<{
          mesh: THREE.Group;
          baseX: number;
          baseZ: number;
          range: number;
          speed: number;
          phase: number;
        }> = [
          {
            mesh: makeMovingVehicle(11, 3.4, 3.3, vehicleWhiteMat),
            baseX: termX - 118,
            baseZ: termZ,
            range: 245,
            speed: 14,
            phase: 0.2,
          },
          {
            mesh: makeMovingVehicle(12.5, 3.5, 3.1, busBlueMat),
            baseX: termX - 134,
            baseZ: termZ,
            range: 255,
            speed: 16,
            phase: 2.1,
          },
          {
            mesh: makeMovingVehicle(4.2, 2.0, 2.4, vehicleYellowMat, true),
            baseX: termX - 58,
            baseZ: termZ,
            range: 215,
            speed: 11,
            phase: 4.0,
          },
          {
            mesh: makeMovingVehicle(6.2, 2.4, 3.2, redStripeMat),
            baseX: termX - 102,
            baseZ: termZ,
            range: 200,
            speed: 10,
            phase: 5.2,
          },
        ];

        for (const ms of movingSpecs) {
          ms.mesh.position.set(ms.baseX, 0, ms.baseZ);
          rwyGroup.add(ms.mesh);
          animatedVehicles.push({
            mesh: ms.mesh,
            axis: 'z',
            baseX: ms.baseX,
            baseZ: ms.baseZ,
            range: ms.range,
            speed: ms.speed,
            phase: ms.phase,
          });
        }

        // Sculpted Octagonal ATC Control Tower with Panoramic Transparent Glass Cab, Interior Consoles, Spinning Radar & Alternating Green/White Rotating Beacon
        const towerX = widthM * 0.5 + 310;
        const towerZ = termZ - 320;

        // Ground podium & tapered octagonal concrete shaft with exterior buttress ribs
        const towerBase = new THREE.Mesh(
          new THREE.CylinderGeometry(11.5, 13.5, 6.5, 8),
          terminalDarkMat
        );
        towerBase.position.set(towerX, 3.25, towerZ);
        rwyGroup.add(towerBase);

        const shaft = new THREE.Mesh(
          new THREE.CylinderGeometry(5.2, 8.6, 40, 8),
          terminalMat
        );
        shaft.position.set(towerX, 24, towerZ);
        shaft.castShadow = true;
        rwyGroup.add(shaft);

        for (let rib = 0; rib < 4; rib++) {
          const ang = (rib * Math.PI) / 2 + Math.PI / 4;
          const buttress = new THREE.Mesh(new THREE.BoxGeometry(1.4, 38, 2.2), terminalDarkMat);
          buttress.position.set(
            towerX + Math.cos(ang) * 6.4,
            23,
            towerZ + Math.sin(ang) * 6.4
          );
          buttress.rotation.y = -ang;
          rwyGroup.add(buttress);
        }

        // Cantilevered technical deck & exterior catwalk gallery below cab
        const techDeck = new THREE.Mesh(
          new THREE.CylinderGeometry(10.6, 6.4, 4.4, 8),
          terminalMat
        );
        techDeck.position.set(towerX, 44.2, towerZ);
        rwyGroup.add(techDeck);

        // Glowing ATC Interior Radar Consoles visible through the transparent panoramic glass cab
        const atcConsoleMat = new THREE.MeshStandardMaterial({
          color: 0x0f172a,
          emissive: 0x38bdf8,
          emissiveIntensity: 0.95,
          roughness: 0.4,
        });
        interiorGlowMats.push(atcConsoleMat);
        const atcCore = new THREE.Mesh(
          new THREE.CylinderGeometry(5.6, 6.2, 4.8, 8),
          atcConsoleMat
        );
        atcCore.position.set(towerX, 48.6, towerZ);
        rwyGroup.add(atcCore);

        // Outward-angled panoramic transparent glass ATC cab + octagonal corner mullions
        const cab = new THREE.Mesh(
          new THREE.CylinderGeometry(12.2, 9.2, 7.6, 8),
          glassFacadeMat
        );
        cab.position.set(towerX, 50.0, towerZ);
        rwyGroup.add(cab);

        for (let m = 0; m < 8; m++) {
          const a = (m * Math.PI) / 4;
          const mull = new THREE.Mesh(new THREE.BoxGeometry(0.45, 7.8, 0.45), terminalDarkMat);
          mull.position.set(towerX + Math.cos(a) * 10.7, 50.0, towerZ + Math.sin(a) * 10.7);
          rwyGroup.add(mull);
        }

        const roof = new THREE.Mesh(
          new THREE.CylinderGeometry(13.6, 12.2, 2.2, 8),
          terminalRoofMat
        );
        roof.position.set(towerX, 54.8, towerZ);
        rwyGroup.add(roof);

        // Rooftop Communications Radome
        const radome = new THREE.Mesh(
          new THREE.SphereGeometry(2.6, 14, 10),
          terminalMat
        );
        radome.position.set(towerX - 4.5, 57.6, towerZ + 2.5);
        rwyGroup.add(radome);

        // Animated Spinning ASDE-X / Airport Surveillance Radar Scanner
        const radarGroup = new THREE.Group();
        radarGroup.position.set(towerX + 3.5, 57.2, towerZ - 1.5);
        const radarPed = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.95, 2.6, 10), terminalDarkMat);
        radarPed.position.y = 0.8;
        radarGroup.add(radarPed);
        const radarBar = new THREE.Mesh(new THREE.BoxGeometry(7.2, 1.05, 0.55), vehicleWhiteMat);
        radarBar.position.y = 2.4;
        radarGroup.add(radarBar);
        const radarStripe = new THREE.Mesh(new THREE.BoxGeometry(7.3, 0.25, 0.6), vehicleYellowMat);
        radarStripe.position.y = 2.4;
        radarGroup.add(radarStripe);
        rwyGroup.add(radarGroup);
        radarPivot = radarGroup;

        // Animated Rotating Civilian Airport Beacon (Alternating Emerald Green & Pure White Beams!)
        const beaconGroup = new THREE.Group();
        beaconGroup.position.set(towerX, 58.6, towerZ);
        const beaconMast = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.45, 5.2, 8), terminalDarkMat);
        beaconMast.position.y = -1.6;
        beaconGroup.add(beaconMast);
        const greenLens = new THREE.Mesh(
          new THREE.SphereGeometry(1.15, 10, 10),
          new THREE.MeshBasicMaterial({ color: 0x22c55e })
        );
        greenLens.position.set(1.1, 0.8, 0);
        const whiteLens = new THREE.Mesh(
          new THREE.SphereGeometry(1.15, 10, 10),
          new THREE.MeshBasicMaterial({ color: 0xffffff })
        );
        whiteLens.position.set(-1.1, 0.8, 0);
        beaconGroup.add(greenLens, whiteLens);
        rwyGroup.add(beaconGroup);
        beaconPivot = beaconGroup;

        // Realistic 3D Airport Hangars, Cargo Warehouses & Perimeter City Blocks on BOTH flanks
        const facadeTex = createBuildingFacadeTexture();
        const bldgMat = new THREE.MeshStandardMaterial({
          map: facadeTex,
          roughness: 0.62,
          metalness: 0.14,
        });
        const bldgGeo = new THREE.BoxGeometry(1, 1, 1);
        const totalPerimeterBldgs = 148;
        const bldgInst = new THREE.InstancedMesh(bldgGeo, bldgMat, totalPerimeterBldgs);
        bldgInst.castShadow = false;
        bldgInst.receiveShadow = true;

        const bDummy = new THREE.Object3D();
        const bColor = new THREE.Color();
        const seedBase =
          airport.icao.charCodeAt(0) * 31 +
          airport.icao.charCodeAt(1) * 17 +
          airport.icao.charCodeAt(2) * 13;

        for (let b = 0; b < totalPerimeterBldgs; b++) {
          const h1 = Math.abs(Math.sin(seedBase + b * 12.9898) * 43758.5453) % 1;
          const h2 = Math.abs(Math.sin(seedBase + b * 78.233) * 19341.123) % 1;
          const h3 = Math.abs(Math.sin(seedBase + b * 45.164) * 91823.412) % 1;

          // Distribute across left flank (cargo/hangars/industrial) & right flank (city/airport perimeter)
          const side = b < 68 ? -1 : 1;
          const distFromCenter =
            side === -1
              ? widthM * 0.5 + 185 + h1 * 950
              : widthM * 0.5 + 490 + h1 * 1050;
          const along = (h2 - 0.5) * (lengthM * 1.45);
          const bw = 24 + h3 * 58;
          const bd = 26 + ((h1 + h2) % 1) * 74;
          const bh =
            b % 9 === 0
              ? 28 + h3 * 42 // Taller hotel / office towers near airport edge
              : 9 + h3 * 18; // Cargo sheds, hangars, commercial blocks

          bDummy.position.set(distFromCenter * side, bh * 0.5 - 0.4, along);
          bDummy.scale.set(bw, bh, bd);
          bDummy.rotation.set(0, (b % 4 === 0 ? Math.PI * 0.5 : 0), 0);
          bDummy.updateMatrix();
          bldgInst.setMatrixAt(b, bDummy.matrix);

          const shade = 0.78 + h1 * 0.28;
          bColor.setRGB(
            shade * (b % 5 === 0 ? 0.94 : 0.98),
            shade * 0.97,
            shade * (b % 3 === 0 ? 1.04 : 0.96)
          );
          bldgInst.setColorAt(b, bColor);
        }
        bldgInst.instanceMatrix.needsUpdate = true;
        if (bldgInst.instanceColor) bldgInst.instanceColor.needsUpdate = true;
        bldgInst.computeBoundingSphere();
        rwyGroup.add(bldgInst);

        const rwyRot = -(primaryRwy.headingDeg * Math.PI) / 180;
        const cosR = Math.cos(rwyRot);
        const sinR = Math.sin(rwyRot);
        const addRwyBox = (
          lx: number,
          ly: number,
          lz: number,
          bw: number,
          bh: number,
          bd: number,
          label: string
        ) => {
          const wx = midLocal.x + lx * cosR + lz * sinR;
          const wz = midLocal.z - lx * sinR + lz * cosR;
          const halfX = (Math.abs(bw * cosR) + Math.abs(bd * sinR)) * 0.5;
          const halfZ = (Math.abs(bw * sinR) + Math.abs(bd * cosR)) * 0.5;
          localObstacles.push({
            minX: wx - halfX,
            maxX: wx + halfX,
            minY: ly - bh * 0.5,
            maxY: ly + bh * 0.5,
            minZ: wz - halfZ,
            maxZ: wz + halfZ,
            label,
          });
        };

        // Register real collision hitboxes for Airport Terminal, ATC Control Tower & Hangars
        addRwyBox(termX, 9, termZ, 62, 18, 520, 'Terminal Building');
        addRwyBox(towerX, 27, towerZ, 22, 54, 22, 'ATC Control Tower');
        addRwyBox(termX + 6, 12, termZ + 325, 64, 24, 56, 'Maintenance Hangar');
        addRwyBox(termX + 8, 6.5, termZ - 355, 52, 13, 108, 'Cargo Terminal');

        const rx = towerX * cosR + towerZ * sinR;
        const rz = -towerX * sinR + towerZ * cosR;
        towerTopLocal = new THREE.Vector3(midLocal.x + rx, 56, midLocal.z + rz);
      }

      group.add(rwyGroup);
    });

    return {
      airport,
      group,
      towerTopLocal,
      localObstacles,
      animatedVehicles,
      jetways,
      satelliteGround: satPlate.mesh,
      radarPivot,
      beaconPivot,
      approachStrobes,
      interiorGlowMats,
    };
  }

  /**
   * Streams dense procedural 3D cities, skyscrapers, commercial blocks & suburban neighborhoods
   * everywhere across the globe around the aircraft, seated cleanly on real DEM terrain while
   * strictly avoiding oceans/water and airport runway/apron corridors.
   */
  private rebuildGlobalBuildings(centerLat: number, centerLon: number) {
    this.lastCityLat = centerLat;
    this.lastCityLon = centerLon;
    this.buildingsDirty = false;

    // Never spawn artificial procedural buildings in Google Earth 3D satellite mode!
    if (this.terrainProvider === 'google-earth') {
      this.cityBuildingBoxes = [];
      this.citySkyscraperMesh.count = 0;
      this.cityMidriseMesh.count = 0;
      this.citySuburbanMesh.count = 0;
      this.citySkyscraperMesh.instanceMatrix.needsUpdate = true;
      this.cityMidriseMesh.instanceMatrix.needsUpdate = true;
      this.citySuburbanMesh.instanceMatrix.needsUpdate = true;
      this.cityGroup.visible = false;
      return;
    }

    const cellLatDeg = 0.0014; // ~155m N-S cell spacing
    const cosLat = Math.max(0.2, Math.cos((centerLat * Math.PI) / 180));
    const cellLonDeg = cellLatDeg / cosLat; // ~155m E-W cell spacing

    const gridRadius = 18; // ~5.6km x 5.6km live 3D cityscape streaming everywhere
    const baseRow = Math.round(centerLat / cellLatDeg);
    const baseCol = Math.round(centerLon / cellLonDeg);

    const nearbyAirports = WORLD_AIRPORTS.filter(
      (a) => haversineNm(centerLat, centerLon, a.lat, a.lon) < 8.5
    );

    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    this.cityBuildingBoxes = [];
    let skyIdx = 0;
    let midIdx = 0;
    let subIdx = 0;
    const maxSky = 300;
    const maxMid = 640;
    const maxSub = 1120;

    const hash2 = (r: number, c: number, salt: number) => {
      const s = Math.sin(r * 127.1 + c * 311.7 + salt * 74.7) * 43758.5453123;
      return s - Math.floor(s);
    };

    for (let dr = -gridRadius; dr <= gridRadius; dr++) {
      for (let dc = -gridRadius; dc <= gridRadius; dc++) {
        if (skyIdx >= maxSky && midIdx >= maxMid && subIdx >= maxSub) break;
        if (dr * dr + dc * dc > gridRadius * gridRadius + 16) continue;

        const r = baseRow + dr;
        const c = baseCol + dc;

        const jLat = (hash2(r, c, 1) - 0.5) * cellLatDeg * 0.68;
        const jLon = (hash2(r, c, 2) - 0.5) * cellLonDeg * 0.68;
        const bLat = r * cellLatDeg + jLat;
        const bLon = c * cellLonDeg + jLon;

        // Check airport runway & terminal exclusion zones first
        let blockedByAirport = false;
        let nearCityBoost = 0;
        for (const ap of nearbyAirports) {
          const dNm = haversineNm(bLat, bLon, ap.lat, ap.lon);
          if (dNm < 1.25) {
            blockedByAirport = true;
            break;
          }
          if (dNm < 2.2) {
            // Also keep clear of extended final approach corridors on all runways
            for (const rwy of ap.runways) {
              const lenM = rwy.lengthFt * FEET_TO_METERS;
              const mid = destinationPoint(
                rwy.thresholdLat,
                rwy.thresholdLon,
                rwy.headingDeg,
                lenM * 0.5
              );
              const rel = latLonToLocalMeters(bLat, bLon, mid.lat, mid.lon);
              const hdg = (rwy.headingDeg * Math.PI) / 180;
              const along = rel.x * Math.sin(hdg) - rel.z * Math.cos(hdg);
              const across = Math.abs(rel.x * Math.cos(hdg) + rel.z * Math.sin(hdg));
              if (Math.abs(along) < lenM * 0.5 + 1150 && across < 420) {
                blockedByAirport = true;
                break;
              }
            }
            if (blockedByAirport) break;
          }
          if (dNm < 6.5) {
            nearCityBoost = Math.max(nearCityBoost, 0.34);
          }
        }
        if (blockedByAirport) continue;

        // Sample actual elevation & ocean/lake water flag
        const sample = this.sampleTerrainElevationAndWater(bLat, bLon);
        if (sample.isWater) continue;
        // If elevation tiles haven't loaded yet, still place buildings near land/airports
        let elevM = sample.elevationMeters;
        if (elevM <= 0.65) {
          if (nearbyAirports.length > 0 && nearbyAirports[0].elevationFt > 10) {
            elevM = nearbyAirports[0].elevationFt * FEET_TO_METERS;
          } else {
            continue;
          }
        }
        if (elevM > 2350) continue; // High alpine peaks stay natural

        // Multi-scale organic urban zoning field (downtown cores -> midrise avenues -> suburbs)
        const macro =
          0.5 +
          0.3 * Math.sin(r * 0.09 + c * 0.06) +
          0.2 * Math.cos(r * 0.05 - c * 0.11);
        const meso =
          0.5 +
          0.5 * Math.sin(r * 0.24 - c * 0.19 + 1.4) * Math.cos(r * 0.17 + c * 0.23);
        const urbanScore = macro * 0.55 + meso * 0.45 + nearCityBoost;

        const densityRoll = hash2(r, c, 3);
        if (urbanScore < 0.32 && densityRoll > 0.28) continue;
        if (densityRoll > Math.min(0.92, urbanScore * 0.95 + 0.18)) continue;

        const local = latLonToLocalMeters(bLat, bLon, this.originLat, this.originLon);
        const h4 = hash2(r, c, 4);
        const h5 = hash2(r, c, 5);
        const h6 = hash2(r, c, 6);
        const rotY = Math.floor(h6 * 4) * (Math.PI * 0.5) + (h5 - 0.5) * 0.14;

        if (urbanScore > 0.86 && h4 > 0.42 && skyIdx < maxSky) {
          // Downtown Glass Skyscraper (52m - 210m tall)
          const bw = 28 + h5 * 34;
          const bd = 28 + h6 * 34;
          const bh = 52 + Math.pow(h4, 1.35) * 158;
          const cy = elevM + bh * 0.5 - 3.5;
          dummy.position.set(local.x, cy, local.z);
          dummy.rotation.set(0, rotY, 0);
          dummy.scale.set(bw, bh, bd);
          dummy.updateMatrix();
          this.citySkyscraperMesh.setMatrixAt(skyIdx, dummy.matrix);
          this.cityBuildingBoxes.push({
            minX: local.x - bw * 0.5,
            maxX: local.x + bw * 0.5,
            minY: elevM - 2,
            maxY: cy + bh * 0.5,
            minZ: local.z - bd * 0.5,
            maxZ: local.z + bd * 0.5,
            label: 'City Skyscraper Impact',
          });

          const tint = 0.72 + h5 * 0.34;
          color.setRGB(tint * 0.86, tint * 0.96, tint * 1.08);
          this.citySkyscraperMesh.setColorAt(skyIdx, color);
          skyIdx++;
        } else if (urbanScore > 0.58 && h4 > 0.26 && midIdx < maxMid) {
          // Urban Mid-Rise Commercial / Apartment Block (16m - 52m tall)
          const bw = 24 + h5 * 44;
          const bd = 22 + h6 * 42;
          const bh = 16 + h4 * 36;
          const cy = elevM + bh * 0.5 - 2.6;
          dummy.position.set(local.x, cy, local.z);
          dummy.rotation.set(0, rotY, 0);
          dummy.scale.set(bw, bh, bd);
          dummy.updateMatrix();
          this.cityMidriseMesh.setMatrixAt(midIdx, dummy.matrix);
          this.cityBuildingBoxes.push({
            minX: local.x - bw * 0.5,
            maxX: local.x + bw * 0.5,
            minY: elevM - 2,
            maxY: cy + bh * 0.5,
            minZ: local.z - bd * 0.5,
            maxZ: local.z + bd * 0.5,
            label: 'Urban Building Impact',
          });

          const shade = 0.76 + h5 * 0.28;
          color.setRGB(
            shade * (h6 > 0.6 ? 1.04 : 0.94),
            shade * 0.96,
            shade * (h6 < 0.35 ? 1.04 : 0.92)
          );
          this.cityMidriseMesh.setColorAt(midIdx, color);
          midIdx++;
        } else if (subIdx < maxSub) {
          // Suburban Residential, Shops & Warehouses (7m - 17m tall)
          const bw = 16 + h5 * 32;
          const bd = 16 + h6 * 30;
          const bh = 7 + h4 * 10;
          const cy = elevM + bh * 0.5 - 2.0;
          dummy.position.set(local.x, cy, local.z);
          dummy.rotation.set(0, rotY, 0);
          dummy.scale.set(bw, bh, bd);
          dummy.updateMatrix();
          this.citySuburbanMesh.setMatrixAt(subIdx, dummy.matrix);
          this.cityBuildingBoxes.push({
            minX: local.x - bw * 0.5,
            maxX: local.x + bw * 0.5,
            minY: elevM - 2,
            maxY: cy + bh * 0.5,
            minZ: local.z - bd * 0.5,
            maxZ: local.z + bd * 0.5,
            label: 'Structure Impact',
          });

          const shade = 0.78 + h5 * 0.25;
          color.setRGB(
            shade * (h4 > 0.5 ? 1.05 : 0.94),
            shade * 0.96,
            shade * (h4 < 0.3 ? 1.03 : 0.89)
          );
          this.citySuburbanMesh.setColorAt(subIdx, color);
          subIdx++;
        }
      }
    }

    this.citySkyscraperMesh.count = skyIdx;
    this.citySkyscraperMesh.instanceMatrix.needsUpdate = true;
    if (this.citySkyscraperMesh.instanceColor) {
      this.citySkyscraperMesh.instanceColor.needsUpdate = true;
    }

    this.cityMidriseMesh.count = midIdx;
    this.cityMidriseMesh.instanceMatrix.needsUpdate = true;
    if (this.cityMidriseMesh.instanceColor) {
      this.cityMidriseMesh.instanceColor.needsUpdate = true;
    }

    this.citySuburbanMesh.count = subIdx;
    this.citySuburbanMesh.instanceMatrix.needsUpdate = true;
    if (this.citySuburbanMesh.instanceColor) {
      this.citySuburbanMesh.instanceColor.needsUpdate = true;
    }
  }

  private createAirlinerTrafficMesh(tailColor: string): THREE.Group {
    const mesh = new THREE.Group();
    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(1.65, 1.55, 34, 14),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.28, metalness: 0.12 })
    );
    body.rotation.x = Math.PI / 2;
    mesh.add(body);

    // Tapered nose cone & dark cockpit windshield visor
    const nose = new THREE.Mesh(
      new THREE.ConeGeometry(1.62, 5.2, 14),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.28 })
    );
    nose.rotation.x = -Math.PI / 2;
    nose.position.set(0, 0, -19.6);
    mesh.add(nose);

    const cockpitGlass = new THREE.Mesh(
      new THREE.BoxGeometry(2.3, 0.72, 1.8),
      new THREE.MeshStandardMaterial({ color: 0x0b1526, roughness: 0.08, metalness: 0.7 })
    );
    cockpitGlass.position.set(0, 0.75, -16.8);
    mesh.add(cockpitGlass);

    // Passenger window band & yMaxAir cheatline along both fuselage sides
    const windowBand = new THREE.Mesh(
      new THREE.BoxGeometry(3.32, 0.36, 26),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.2 })
    );
    windowBand.position.set(0, 0.35, -1.0);
    mesh.add(windowBand);

    const cheatline = new THREE.Mesh(
      new THREE.BoxGeometry(3.34, 0.26, 28),
      new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.3 })
    );
    cheatline.position.set(0, -0.15, -1.0);
    mesh.add(cheatline);

    const wings = new THREE.Mesh(
      new THREE.BoxGeometry(33, 0.45, 5.0),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.36 })
    );
    mesh.add(wings);

    const hStab = new THREE.Mesh(
      new THREE.BoxGeometry(12.5, 0.28, 2.6),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.36 })
    );
    hStab.position.set(0, 0.6, 15.2);
    mesh.add(hStab);

    // Deep yMaxAir vertical tail fin
    const tail = new THREE.Mesh(
      new THREE.BoxGeometry(0.36, 7.2, 4.8),
      new THREE.MeshStandardMaterial({ color: tailColor, roughness: 0.32 })
    );
    tail.position.set(0, 3.6, 14.5);
    mesh.add(tail);

    return mesh;
  }

  private spawnAITrafficAround(centerLat: number, centerLon: number) {
    for (const p of this.aiPlanes) {
      this.aiGroup.remove(p.mesh);
    }
    this.aiPlanes = [];

    const trafficDefs = [
      { callsign: 'YMX412', flightNumber: 'YM412', type: 'B737-800', dep: 'KSEA', dst: 'KSFO', col: '#0b2447' },
      { callsign: 'YMX809', flightNumber: 'YM809', type: 'A320-214', dep: 'KLAX', dst: 'KJFK', col: '#0b2447' },
      { callsign: 'YMX215', flightNumber: 'YM215', type: 'A320-214', dep: 'EGLL', dst: 'LFPG', col: '#0b2447' },
      { callsign: 'YMX774', flightNumber: 'YM774', type: 'A380-800', dep: 'RJTT', dst: 'WSSS', col: '#0b2447' },
      { callsign: 'YMX903', flightNumber: 'YM903', type: 'B737-800', dep: 'PANC', dst: 'KORD', col: '#0b2447' },
    ];

    for (let i = 0; i < trafficDefs.length; i++) {
      const def = trafficDefs[i];
      const mesh = this.createAirlinerTrafficMesh(def.col);
      this.aiGroup.add(mesh);

      const orbitRadiusM = 5200 + i * 2600;
      const orbitAngle = (i / trafficDefs.length) * Math.PI * 2;
      const altMeters = 1350 + i * 620;

      this.aiPlanes.push({
        mesh,
        state: {
          id: `ai-${i}`,
          callsign: def.callsign,
          flightNumber: def.flightNumber,
          aircraftType: def.type,
          departureIcao: def.dep,
          destinationIcao: def.dst,
          lat: centerLat,
          lon: centerLon,
          altitudeMeters: altMeters,
          headingRad: orbitAngle + Math.PI / 2,
          speedMs: 118 + i * 16,
          orbitRadiusM,
          orbitAngle,
          centerLat,
          centerLon,
          liveryColor: def.col,
        },
      });
    }
  }

  /**
   * Synchronize real connected WebSocket multiplayer pilots into 3D scene
   */
  public syncRemotePilots(pilots: RemotePilotState[], selfId: string | null) {
    const activeIds = new Set<string>();
    for (const p of pilots) {
      if (!p || !p.id) continue;
      if (selfId && p.id === selfId) continue;
      if (p.phase === 'CRASHED' || p.phase === 'HOME') continue;
      activeIds.add(p.id);

      const local = latLonToLocalMeters(p.lat, p.lon, this.originLat, this.originLon);
      let entry = this.remotePilotMeshes.get(p.id);
      if (!entry) {
        const mesh = this.createAirlinerTrafficMesh('#0b2447');
        const scale = p.aircraftId === 'a380' ? 1.55 : 1.0;
        mesh.scale.setScalar(scale);
        const labelSprite = createCallsignLabelSprite(p.callsign || p.username, p.aircraftId || 'b738');
        labelSprite.visible = this.showMultiplayerLabels;
        mesh.add(labelSprite);
        mesh.position.set(local.x, p.altitudeMeters, local.z);
        mesh.rotation.set(p.pitchRad, -p.headingRad, -p.rollRad, 'YXZ');
        this.remotePilotsGroup.add(mesh);
        entry = {
          mesh,
          labelSprite,
          callsign: p.callsign || p.username || 'PILOT',
          targetPos: new THREE.Vector3(local.x, p.altitudeMeters, local.z),
          targetRot: new THREE.Euler(p.pitchRad, -p.headingRad, -p.rollRad, 'YXZ'),
        };
        this.remotePilotMeshes.set(p.id, entry);
      } else {
        entry.callsign = p.callsign || p.username || entry.callsign;
        entry.labelSprite.visible = this.showMultiplayerLabels;
        entry.targetPos.set(local.x, p.altitudeMeters, local.z);
        entry.targetRot.set(p.pitchRad, -p.headingRad, -p.rollRad, 'YXZ');
      }
    }

    for (const [id, entry] of this.remotePilotMeshes.entries()) {
      if (!activeIds.has(id)) {
        this.remotePilotsGroup.remove(entry.mesh);
        entry.mesh.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
            obj.geometry?.dispose();
            if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
            else obj.material?.dispose();
          } else if (obj instanceof THREE.Sprite) {
            obj.material.map?.dispose();
            obj.material.dispose();
          }
        });
        this.remotePilotMeshes.delete(id);
      }
    }
  }

  public getNearestTowerWorldPos(lat: number, lon: number): THREE.Vector3 | null {
    let best: BuiltAirportScenery | null = null;
    let bestDist = Infinity;
    for (const built of this.builtAirports.values()) {
      const d = haversineNm(lat, lon, built.airport.lat, built.airport.lon);
      if (d < bestDist) {
        bestDist = d;
        best = built;
      }
    }
    if (!best) return null;
    return best.group.position.clone().add(best.towerTopLocal);
  }

  public getAITrafficStates(): AIAircraftState[] {
    return this.aiPlanes.map((p) => p.state);
  }

  public findNearestAirportGate(
    lat: number,
    lon: number
  ): {
    airportIcao: string;
    gateName: string;
    distanceM: number;
    gateLat: number;
    gateLon: number;
    gateHeadingDeg: number;
    attached: boolean;
  } | null {
    let best: AirportJetwayRecord | null = null;
    let bestDistM = Infinity;
    for (const built of this.builtAirports.values()) {
      for (const jw of built.jetways) {
        const d = latLonToLocalMeters(lat, lon, jw.gateLat, jw.gateLon);
        const distM = Math.hypot(d.x, d.z);
        if (distM < bestDistM) {
          bestDistM = distM;
          best = jw;
        }
      }
    }
    if (!best) return null;
    const key = `${best.airportIcao}:${best.gateName}`;
    return {
      airportIcao: best.airportIcao,
      gateName: best.gateName,
      distanceM: bestDistM,
      gateLat: best.gateLat,
      gateLon: best.gateLon,
      gateHeadingDeg: best.gateHeadingDeg,
      attached: this.attachedJetwayKey === key,
    };
  }

  public setAttachedJetway(
    airportIcao: string | null,
    gateName: string | null,
    aircraftHeadingRad: number,
    aircraftId: AircraftId
  ) {
    this.attachedJetwayKey =
      airportIcao && gateName ? `${airportIcao}:${gateName}` : null;
    this.attachedAircraftHeadingRad = aircraftHeadingRad;
    this.attachedAircraftId = aircraftId;
  }

  public update(
    aircraftLat: number,
    aircraftLon: number,
    aircraftLocalPos: THREE.Vector3,
    weather: WeatherState,
    dt: number,
    aircraftHeadingRad = 0,
    aircraftId: AircraftId = 'b738'
  ) {
    this.attachedAircraftHeadingRad = aircraftHeadingRad;
    this.attachedAircraftId = aircraftId;
    this.frameCounter++;

    if (
      Math.abs(aircraftLocalPos.x) > 4500 ||
      Math.abs(aircraftLocalPos.z) > 4500
    ) {
      this.originLat = aircraftLat;
      this.originLon = aircraftLon;
      this.repositionAllWorldObjects();
    }

    if (this.frameCounter % 12 === 0) {
      this.ensureTerrainTiles(aircraftLat, aircraftLon);
      this.ensureNearbyAirports(aircraftLat, aircraftLon);
    }

    // Stream 3D cities & buildings everywhere (disabled in Google Earth 3D mode & high altitude)
    if (
      this.terrainProvider !== 'google-earth' &&
      this.frameCounter % 20 === 0 &&
      aircraftLocalPos.y < 2400
    ) {
      const movedCity =
        Math.abs(aircraftLat - this.lastCityLat) > 0.0024 ||
        Math.abs(aircraftLon - this.lastCityLon) > 0.0028;
      if (this.buildingsDirty || movedCity) {
        this.rebuildGlobalBuildings(aircraftLat, aircraftLon);
      }
    }

    this.skyDome.position.set(aircraftLocalPos.x, 0, aircraftLocalPos.z);

    // Day/Night Sky, Sun, Fog & Lighting (with stratospheric high-altitude cobalt darkening for Concorde FL600!)
    const hour = weather.timeOfDayHours;
    const sunAngle = ((hour - 6.0) / 12.0) * Math.PI;
    const sunElev = Math.sin(sunAngle);
    const sunHoriz = Math.cos(sunAngle);
    const sunDir = new THREE.Vector3(sunHoriz * 0.72, sunElev, -0.68).normalize();
    this.skyUniforms.sunDir.value.copy(sunDir);

    const dayFactor = THREE.MathUtils.smoothstep(sunElev, -0.15, 0.25);
    const sunsetFactor = 1 - Math.min(1, Math.abs(sunElev - 0.04) / 0.28);
    const stormDarken = 1 - weather.cloudCoverage * 0.42;
    const stratoFactor = THREE.MathUtils.smoothstep(aircraftLocalPos.y, 9500, 18500);

    const topDay = new THREE.Color(0x1f62d6)
      .lerp(new THREE.Color(0x3a4759), weather.cloudCoverage * 0.7)
      .lerp(new THREE.Color(0x040d26), stratoFactor * 0.82);
    const topNight = new THREE.Color(0x040814);
    const horizonDay = new THREE.Color(0x9bcdf8)
      .lerp(new THREE.Color(0x7c8a99), weather.cloudCoverage * 0.72)
      .lerp(new THREE.Color(0x3a70b5), stratoFactor * 0.55);
    const horizonSunset = new THREE.Color(0xf59254);
    const horizonNight = new THREE.Color(0x0c162b);

    const topCol = topNight.clone().lerp(topDay, dayFactor);
    const horCol = horizonNight.clone().lerp(horizonDay, dayFactor);
    horCol.lerp(
      horizonSunset,
      sunsetFactor * (1 - weather.cloudCoverage * 0.55) * 0.65
    );

    let lightningBoost = 0;
    if (weather.lightning) {
      this.lightningTimer -= dt;
      if (this.lightningTimer <= 0) {
        this.lightningTimer = 3.5 + Math.random() * 6.5;
        lightningBoost = 1.0;
      } else if (this.lightningTimer > 3.35) {
        lightningBoost = 0.6;
      }
    }

    this.skyUniforms.topColor.value.copy(topCol);
    this.skyUniforms.horizonColor.value.copy(horCol);
    this.skyUniforms.bottomColor.value.copy(horCol).multiplyScalar(0.5);
    this.skyUniforms.starOpacity.value = Math.max(
      stratoFactor * 0.55,
      (1 - dayFactor * 1.6) * (1 - weather.cloudCoverage * 0.8)
    );

    this.sunLight.position
      .copy(aircraftLocalPos)
      .addScaledVector(sunDir, 120);
    this.sunLight.target.position.copy(aircraftLocalPos);
    this.sunLight.target.updateMatrixWorld();

    this.sunLight.intensity =
      Math.max(0.22, dayFactor * 2.55 * stormDarken) + lightningBoost * 3.5;
    this.sunLight.color
      .setHex(0xfff8eb)
      .lerp(new THREE.Color(0xff9b54), sunsetFactor * 0.6)
      .lerp(new THREE.Color(0x88a8e6), 1 - dayFactor);

    this.hemiLight.intensity =
      Math.max(0.32, (0.35 + dayFactor * 0.72) * stormDarken) +
      lightningBoost * 0.9;
    this.hemiLight.color.copy(horCol);

    // Update Animated Physical Water Shader (only when not using external Photorealistic 3D Google Earth)
    if (!this.external3DEarthActive) {
      this.waterRenderer.update(
        aircraftLocalPos,
        sunDir,
        this.sunLight.color,
        horCol,
        weather.windSpeedKt,
        dayFactor,
        dt
      );
    }

    // Illuminate 3D city windows dynamically at sunset, dusk & night
    const nightGlow = THREE.MathUtils.smoothstep(1 - dayFactor, 0.15, 0.85);
    this.citySkyscraperMat.emissiveIntensity = 0.06 + nightGlow * 1.45;
    this.cityMidriseMat.emissiveIntensity = 0.04 + nightGlow * 1.15;
    this.citySuburbanMat.emissiveIntensity = 0.03 + nightGlow * 0.92;

    if (this.external3DEarthActive) {
      this.scene.fog = null;
      this.scene.background = null;
    } else {
      const fogDensity = THREE.MathUtils.clamp(
        0.00055 / Math.max(0.18, weather.visibilityKm / 14),
        0.000012,
        0.0014
      );
      if (!this.scene.fog || !(this.scene.fog instanceof THREE.FogExp2)) {
        this.scene.fog = new THREE.FogExp2(horCol.getHex(), fogDensity);
      } else {
        this.scene.fog.color.copy(horCol);
        this.scene.fog.density = fogDensity;
      }
    }

    // Fake billboard clouds removed for clean photorealistic skies
    this.cloudGroup.visible = false;
    if (this.cloudMesh.count !== 0) {
      this.cloudMesh.count = 0;
      this.cloudMesh.instanceMatrix.needsUpdate = true;
    }

    // Rain / Snow Particles
    if (this.precipPoints && this.precipGeo) {
      const active = weather.precipitation !== 'none';
      this.precipPoints.visible = active;
      if (active) {
        const isSnow = weather.precipitation === 'snow';
        this.precipMat.color.setHex(isSnow ? 0xffffff : 0xbae6fd);
        this.precipMat.size = isSnow ? 0.85 : 0.42;
        this.precipPoints.position.copy(aircraftLocalPos);

        const fallSpeed = isSnow ? 8 : 55;
        const pos = this.precipPositions;
        for (let i = 0; i < pos.length; i += 3) {
          pos[i + 1] -= fallSpeed * dt;
          if (isSnow)
            pos[i] += Math.sin(i + this.frameCounter * 0.04) * 2.5 * dt;
          if (pos[i + 1] < -40) pos[i + 1] = 40;
        }
        (
          this.precipGeo.attributes.position as THREE.BufferAttribute
        ).needsUpdate = true;
      }
    }

    // AI Airliner Traffic
    if (this.aiEnabled) {
      for (const ai of this.aiPlanes) {
        const st = ai.state;
        const omega = st.speedMs / st.orbitRadiusM;
        st.orbitAngle = (st.orbitAngle + omega * dt) % (Math.PI * 2);
        const bearingDeg = ((st.orbitAngle * 180) / Math.PI + 360) % 360;
        const posGeo = destinationPoint(
          st.centerLat,
          st.centerLon,
          bearingDeg,
          st.orbitRadiusM
        );
        st.lat = posGeo.lat;
        st.lon = posGeo.lon;
        st.headingRad = (st.orbitAngle + Math.PI / 2) % (Math.PI * 2);

        const local = latLonToLocalMeters(
          st.lat,
          st.lon,
          this.originLat,
          this.originLon
        );
        ai.mesh.position.set(local.x, st.altitudeMeters, local.z);
        ai.mesh.rotation.set(0, -st.headingRad, -0.14, 'YXZ');
      }
    }

    // Animate Moving Apron Ground Vehicles & Telescoping 3D Jetways at nearby airports
    const tSec = performance.now() * 0.001;
    const doorFwd =
      this.attachedAircraftId === 'a380'
        ? 22.0
        : this.attachedAircraftId === 'concorde'
        ? 16.4
        : 12.6;
    const doorLeft =
      this.attachedAircraftId === 'a380'
        ? 3.55
        : this.attachedAircraftId === 'concorde'
        ? 1.72
        : 2.15;
    const doorHeight =
      this.attachedAircraftId === 'a380'
        ? 5.75
        : this.attachedAircraftId === 'concorde'
        ? 4.75
        : 4.25;
    const hdg = this.attachedAircraftHeadingRad;
    const fwdX = Math.sin(hdg);
    const fwdZ = -Math.cos(hdg);
    const leftX = -Math.cos(hdg);
    const leftZ = -Math.sin(hdg);

    for (const built of this.builtAirports.values()) {
      if (built.satelliteGround) {
        built.satelliteGround.visible = !this.external3DEarthActive;
      }
      if (built.radarPivot) {
        built.radarPivot.rotation.y = tSec * 2.1;
      }
      if (built.beaconPivot) {
        built.beaconPivot.rotation.y = tSec * 1.45;
      }
      if (built.approachStrobes && built.approachStrobes.length > 0) {
        // Sequential ALSF-2 white strobe "rabbit" racing toward runway threshold!
        const activeIdx =
          built.approachStrobes.length -
          1 -
          (Math.floor(tSec * 22) % built.approachStrobes.length);
        for (let si = 0; si < built.approachStrobes.length; si++) {
          built.approachStrobes[si].color.setHex(si === activeIdx ? 0xffffff : 0x334155);
        }
      }
      if (built.interiorGlowMats) {
        for (const gm of built.interiorGlowMats) {
          gm.emissiveIntensity = 0.45 + nightGlow * 1.35;
        }
      }

      for (const veh of built.animatedVehicles) {
        const w = veh.speed / Math.max(20, veh.range);
        const s = Math.sin(tSec * w + veh.phase);
        const dir = Math.cos(tSec * w + veh.phase) >= 0 ? 0 : Math.PI;
        if (veh.axis === 'z') {
          veh.mesh.position.z = veh.baseZ + s * veh.range;
          veh.mesh.rotation.y = dir;
        } else {
          veh.mesh.position.x = veh.baseX + s * veh.range;
          veh.mesh.rotation.y = dir + Math.PI / 2;
        }
      }

      for (const jw of built.jetways) {
        const key = `${jw.airportIcao}:${jw.gateName}`;
        const isAttached = this.attachedJetwayKey === key;
        let targetYaw = 0;
        let targetExt = 0;
        let targetHeight = 4.5;

        if (isAttached) {
          this._jetwayTargetWorld.set(
            aircraftLocalPos.x + fwdX * doorFwd + leftX * doorLeft,
            built.group.position.y + doorHeight,
            aircraftLocalPos.z + fwdZ * doorFwd + leftZ * doorLeft
          );
          jw.rwyGroup.updateMatrixWorld(true);
          this._jetwayTargetLocal.copy(this._jetwayTargetWorld);
          jw.rwyGroup.worldToLocal(this._jetwayTargetLocal);

          const dx = this._jetwayTargetLocal.x - jw.rotundaLocalX;
          const dz = this._jetwayTargetLocal.z - jw.rotundaLocalZ;
          const dist = Math.hypot(dx, dz);
          // Bridge points along -X at yaw=0; angle from -X toward (dx, dz):
          const rawYaw = Math.atan2(dz, -dx);
          targetYaw = THREE.MathUtils.clamp(rawYaw, -0.78, 0.78);
          // Base reach from rotunda to canopy tip is 21.4m; slideGroup translates further along -X
          targetExt = THREE.MathUtils.clamp(dist - 21.2, -3.5, 19.5);
          targetHeight = doorHeight;
          jw.beaconMat.color.setHex(0x22c55e);
        } else {
          jw.beaconMat.color.setHex(0xf59e0b);
        }

        jw.currentYaw = THREE.MathUtils.damp(jw.currentYaw, targetYaw, 2.4, dt);
        jw.currentExt = THREE.MathUtils.damp(jw.currentExt, targetExt, 2.4, dt);
        jw.currentHeight = THREE.MathUtils.damp(jw.currentHeight, targetHeight, 2.4, dt);

        jw.pivotGroup.rotation.y = jw.currentYaw;
        jw.pivotGroup.position.y = jw.currentHeight;
        jw.slideGroup.position.x = -11.5 - jw.currentExt;
        jw.cabGroup.rotation.y = -jw.currentYaw * 0.55;
      }
    }

    // Interpolate Remote Multiplayer 3D Aircraft smoothly
    for (const entry of this.remotePilotMeshes.values()) {
      entry.mesh.position.lerp(entry.targetPos, Math.min(1, dt * 8));
      entry.mesh.rotation.copy(entry.targetRot);
    }
  }

  public dispose() {
    for (const tile of this.tiles.values()) {
      tile.mesh.geometry.dispose();
      tile.material.map?.dispose();
      tile.material.dispose();
    }
    this.tiles.clear();
    this.waterRenderer.dispose();
    this.citySkyscraperMesh.geometry.dispose();
    this.citySkyscraperMat.map?.dispose();
    this.citySkyscraperMat.emissiveMap?.dispose();
    this.citySkyscraperMat.dispose();
    this.cityMidriseMat.map?.dispose();
    this.cityMidriseMat.emissiveMap?.dispose();
    this.cityMidriseMat.dispose();
    this.citySuburbanMat.map?.dispose();
    this.citySuburbanMat.emissiveMap?.dispose();
    this.citySuburbanMat.dispose();
    this.cloudMesh.geometry.dispose();
    this.cloudMat.dispose();
    this.precipGeo?.dispose();
    this.precipMat.dispose();
  }
}
