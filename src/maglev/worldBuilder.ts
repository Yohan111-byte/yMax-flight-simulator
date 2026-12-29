import * as THREE from 'three';
import { GraphicsQuality, JourneyDef, RegionId, TrackBranch } from './types';
import { CATENARY_CONTACT_Y } from './trainBuilder';

export interface TrackFrame {
  position: THREE.Vector3;
  tangent: THREE.Vector3;
  up: THREE.Vector3;
  right: THREE.Vector3; // +X in train basis (points to driver's LEFT when looking forward +Z)
  bankRad: number;
  grade: number;
}

export interface BuiltMaglevWorld {
  group: THREE.Group;
  totalLengthM: number;
  baseMslDatumM: number;
  resolvedStations: JourneyDef['stations'];
  sampleTrack: (distM: number, branch: TrackBranch, out: TrackFrame) => void;
  updateAnimations: (
    dt: number,
    elapsed: number,
    trainDistM: number,
    trainSpeedKmh: number,
    maxTrainSpeedKmh: number,
    selectedBranch: TrackBranch,
    trainFrame: TrackFrame,
    speedEffectsEnabled: boolean,
    shiftBoostFx?: number,
    fxIntensityScale?: number
  ) => void;
  isDistanceInTunnel: (distM: number) => boolean;
  isDistanceOnBridge: (distM: number) => boolean;
  getSpeedLimitAt: (distM: number) => number;
  advanceInfiniteEarthSector: (lapIndex: number) => string;
  getActiveEarthOrigin: () => { lat: number; lng: number; name: string };
  localToGeo: (x: number, z: number) => { lat: number; lng: number };
  initialEarthSectorName: string;
  dispose: () => void;
}

// Pre-allocated scratch math objects (zero GC in render loop)
const _pA = new THREE.Vector3();
const _pB = new THREE.Vector3();
const _pNext = new THREE.Vector3();
const _tA = new THREE.Vector3();
const _tB = new THREE.Vector3();
const _baseRight = new THREE.Vector3();
const _worldUp = new THREE.Vector3(0, 1, 0);
const _dummy = new THREE.Object3D();
const _mat4 = new THREE.Matrix4();
const _quat = new THREE.Quaternion();
const _upVec = new THREE.Vector3();
const _fwdVec = new THREE.Vector3();
const _rightVec = new THREE.Vector3();

function seededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function smoothstep01(t: number): number {
  const c = THREE.MathUtils.clamp(t, 0, 1);
  return c * c * (3 - 2 * c);
}

function createStationSignTexture(
  stationName: string,
  regionName: string,
  branchTag?: string
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#071329';
  ctx.fillRect(0, 0, 512, 128);
  ctx.fillStyle = branchTag ? '#38bdf8' : '#06b6d4';
  ctx.fillRect(0, 0, 512, 12);
  ctx.fillRect(0, 116, 512, 12);

  ctx.fillStyle = '#7dd3fc';
  ctx.font = 'bold 19px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(
    branchTag ? `MAGLEV · ${branchTag.toUpperCase()}` : `MAGLEV · ${regionName.toUpperCase()}`,
    256,
    42
  );

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 33px sans-serif';
  ctx.fillText(stationName.toUpperCase(), 256, 92);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createSplitGantrySignTexture(leftLabel: string, rightLabel: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 768;
  canvas.height = 192;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#061124';
  ctx.fillRect(0, 0, 768, 192);
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 6;
  ctx.strokeRect(4, 4, 760, 184);

  // Center divider
  ctx.fillStyle = '#1e3a5f';
  ctx.fillRect(382, 54, 4, 124);

  // Header bar
  ctx.fillStyle = '#0284c7';
  ctx.fillRect(6, 6, 756, 42);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 22px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('TRACK SEPARATOR AHEAD — PRESS [A / ←] LEFT OR [D / →] RIGHT', 384, 34);

  // Left Branch
  ctx.fillStyle = '#38bdf8';
  ctx.font = 'bold 30px sans-serif';
  ctx.fillText('← LEFT TRACK (A)', 192, 98);
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 26px sans-serif';
  ctx.fillText(leftLabel.toUpperCase(), 192, 146);

  // Right Branch
  ctx.fillStyle = '#34d399';
  ctx.font = 'bold 30px sans-serif';
  ctx.fillText('RIGHT TRACK (D) →', 576, 98);
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 26px sans-serif';
  ctx.fillText(rightLabel.toUpperCase(), 576, 146);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function buildTrackControlPoints(journey: JourneyDef): {
  pts: THREE.Vector3[];
  baseMslDatumM: number;
  stationPointIndices: Map<string, number>;
} {
  const stationPointIndices = new Map<string, number>();

  // 1:1 REAL-WORLD GPS PROJECTION FOR ALL NON-INFINITE REAL TRANSIT & GLOBAL CORRIDORS!
  if (!journey.isInfinite && journey.geoWaypoints && journey.geoWaypoints.length >= 2) {
    const wps = journey.geoWaypoints;
    const originLat = journey.originLat ?? wps[0].lat;
    const originLng = journey.originLng ?? wps[0].lng;
    const cosLat = Math.max(0.15, Math.cos((originLat * Math.PI) / 180));

    let minElevM = Infinity;
    for (const wp of wps) {
      const e = wp.elevM ?? 18;
      if (e < minElevM) minElevM = e;
    }
    if (!Number.isFinite(minElevM)) minElevM = 18;

    const pts: THREE.Vector3[] = [];
    let stCounter = 0;

    const toLocalPoint = (wp: (typeof wps)[number]): THREE.Vector3 => {
      const x = (wp.lng - originLng) * 111320 * cosLat;
      const z = -(wp.lat - originLat) * 111320;
      // High elevated average (+38m base skyway) + real terrain hills & valleys going up and down!
      const y = 38 + Math.max(0, (wp.elevM ?? minElevM) - minElevM);
      return new THREE.Vector3(x, y, z);
    };

    const firstPt = toLocalPoint(wps[0]);
    pts.push(firstPt);
    if (wps[0].stationName) {
      stationPointIndices.set(`${journey.id}_st_${stCounter}`, 0);
      stCounter++;
    }

    for (let i = 1; i < wps.length; i++) {
      const prevPt = toLocalPoint(wps[i - 1]);
      const nextPt = toLocalPoint(wps[i]);
      const horizLen = Math.hypot(nextPt.x - prevPt.x, nextPt.z - prevPt.z);

      if (journey.isRollerCoaster) {
        // ROLLER COASTER RIDE: Engineered 40° Thrill Drops & TRUE 90° Straight-Down Vertical Plunges!
        // Keep the first/last 10% flat near stations so platforms stay level, then sculpt crisp coaster profiles.
        const segHoriz = Math.max(400, horizLen);
        const lerpXZ = (f: number) => ({
          x: THREE.MathUtils.lerp(prevPt.x, nextPt.x, f),
          z: THREE.MathUtils.lerp(prevPt.z, nextPt.z, f),
        });
        const y0 = prevPt.y;
        const y1 = nextPt.y;
        const yMid = (y0 + y1) * 0.5;

        if (i % 2 === 1) {
          // PATTERN A: 90° VERTICAL PLUNGE TOWER + 40° HYPER-DROP CAMELBACK!
          const drop90Peak = yMid + 205;
          const drop90Bottom = Math.max(28, yMid - 12);
          // 40° drop geometry: tan(40°) = 0.839 -> dy = horizRun * 0.839
          const drop40RunFrac = Math.min(0.16, 130 / segHoriz);
          const drop40Height = Math.min(135, drop40RunFrac * segHoriz * Math.tan((40 * Math.PI) / 180));
          const drop40Peak = Math.max(40, yMid + 12) + drop40Height;

          const profile: Array<[number, number]> = [
            // Smooth station exit & lift hill climb
            [0.06, y0],
            [0.14, y0 + 22],
            [0.24, y0 + 110],
            [0.33, drop90Peak - 14],
            [0.37, drop90Peak], // Sky tower summit crest
            [0.392, drop90Peak - 6], // Tip-over lip
            // TRUE 90° VERTICAL DROP (nearly zero horizontal advance while plunging ~175m straight down!)
            [0.399, drop90Peak - 48],
            [0.402, drop90Peak - 102],
            [0.405, drop90Peak - 152],
            [0.412, drop90Bottom + 24],
            [0.432, drop90Bottom + 4], // Smooth high-G pullout bottom
            [0.47, drop90Bottom + 10],
            // Launch into a 40° Drop Camelback Hill
            [0.56, drop40Peak - 18],
            [0.62, drop40Peak], // 40° drop crest
            [0.62 + drop40RunFrac * 0.35, drop40Peak - drop40Height * 0.35], // Exact 40° slope
            [0.62 + drop40RunFrac * 0.72, drop40Peak - drop40Height * 0.72], // Exact 40° slope
            [0.62 + drop40RunFrac, Math.max(30, drop40Peak - drop40Height)], // Valley pullout
            [0.86, Math.max(32, y1 + 8)],
            [0.94, y1],
            [1.0, y1],
          ];
          for (const [f, py] of profile) {
            const { x, z } = lerpXZ(Math.min(1, Math.max(0, f)));
            pts.push(new THREE.Vector3(x, Math.max(26, py), z));
          }
        } else {
          // PATTERN B: 40° MEGA DROP -> HIGH-SPEED LAUNCH -> SECOND 90° VERTICAL SKY PLUNGE!
          const drop40RunFrac = Math.min(0.18, 155 / segHoriz);
          const drop40Height = Math.min(148, drop40RunFrac * segHoriz * Math.tan((40 * Math.PI) / 180));
          const drop40Peak = Math.max(42, yMid + 14) + drop40Height;
          const drop90Peak = yMid + 195;
          const drop90Bottom = Math.max(28, yMid - 10);

          const profile: Array<[number, number]> = [
            [0.06, y0],
            [0.16, drop40Peak - 35],
            [0.24, drop40Peak], // 40° crest
            [0.24 + drop40RunFrac * 0.35, drop40Peak - drop40Height * 0.35], // 40° plunge
            [0.24 + drop40RunFrac * 0.72, drop40Peak - drop40Height * 0.72], // 40° plunge
            [0.24 + drop40RunFrac, Math.max(30, drop40Peak - drop40Height)], // Valley bottom
            // Climb straight up to the 90° Vertical Sky Plunge
            [0.54, drop90Peak - 42],
            [0.62, drop90Peak], // 90° summit
            [0.642, drop90Peak - 6],
            // TRUE 90° STRAIGHT-DOWN VERTICAL DROP!
            [0.649, drop90Peak - 48],
            [0.652, drop90Peak - 98],
            [0.655, drop90Peak - 146],
            [0.663, drop90Bottom + 24],
            [0.688, drop90Bottom + 4], // Smooth circular pull-out
            [0.76, Math.max(34, y1 + 16)],
            [0.88, y1 + 4],
            [0.95, y1],
            [1.0, y1],
          ];
          for (const [f, py] of profile) {
            const { x, z } = lerpXZ(Math.min(1, Math.max(0, f)));
            pts.push(new THREE.Vector3(x, Math.max(26, py), z));
          }
        }
      } else {
        const subSteps = Math.max(1, Math.min(12, Math.ceil(horizLen / 340)));
        // Alternating scenic climbing hills & descents PLUS occasional sudden thrilling straight-up/down roller-coaster ramps!
        const isCoasterRamp = horizLen > 680 && i % 4 === 2;
        const isHillSegment = i % 2 === 1;
        const waveAmp =
          horizLen > 520
            ? isHillSegment
              ? Math.min(34, horizLen * 0.016)
              : -Math.min(14, horizLen * 0.008)
            : 0;

        for (let s = 1; s <= subSteps; s++) {
          const frac = s / subSteps;
          const smoothFrac = smoothstep01(frac);
          const px = THREE.MathUtils.lerp(prevPt.x, nextPt.x, frac);
          const pz = THREE.MathUtils.lerp(prevPt.z, nextPt.z, frac);
          let extraY = Math.sin(frac * Math.PI) * waveAmp;
          if (isCoasterRamp) {
            // Sudden steep up-ramp crest followed by a thrilling steep roller-coaster plunge!
            extraY += Math.sin(frac * Math.PI * 2) * 54 * Math.sin(frac * Math.PI);
          }
          const rawY = THREE.MathUtils.lerp(prevPt.y, nextPt.y, smoothFrac) + extraY;
          const py = Math.max(28, rawY);
          pts.push(new THREE.Vector3(px, py, pz));
        }
      }

      if (wps[i].stationName) {
        stationPointIndices.set(`${journey.id}_st_${stCounter}`, pts.length - 1);
        stCounter++;
      }
    }

    return { pts, baseMslDatumM: minElevM, stationPointIndices };
  }

  // Fallback / Infinite Seamless Loop Corridor with elevated rolling hills & descents
  const pts: THREE.Vector3[] = [];
  const total = journey.totalLengthM;
  const steps = 48;

  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const dist = t * total;
    const x = Math.sin(t * Math.PI * 2.0) * 185;
    const y = 38 + (1 - Math.cos(t * Math.PI * 2.0)) * 28 + Math.sin(t * Math.PI * 4.0) * 14;
    const z = dist;
    pts.push(new THREE.Vector3(x, y, z));
  }
  return { pts, baseMslDatumM: 35, stationPointIndices };
}

/**
 * Builds an authentic L0-Series SCMaglev elevated concrete U-Channel Guideway ribbon
 * with raised concrete retaining side walls, superconducting levitation coil bands,
 * and linear stator floor deck.
 */
function buildUChannelGuidewayMesh(
  sampleFn: (distM: number, out: TrackFrame) => void,
  startM: number,
  endM: number,
  segments: number,
  deckMat: THREE.Material,
  wallMat: THREE.Material
): THREE.Group {
  const grp = new THREE.Group();
  const beamHalfW = 2.45;
  const wallOuterHalfW = 3.05;
  const wallHeight = 1.42;
  const deckDrop = 1.45;

  const frame: TrackFrame = {
    position: new THREE.Vector3(),
    tangent: new THREE.Vector3(),
    up: new THREE.Vector3(),
    right: new THREE.Vector3(),
    bankRad: 0,
    grade: 0,
  };

  // A) Center deck + underside concrete box girder
  const deckVerts = (segments + 1) * 4;
  const deckPos = new Float32Array(deckVerts * 3);
  const deckUvs = new Float32Array(deckVerts * 2);
  const deckIdx: number[] = [];

  // B) Left & Right concrete U-channel side walls (8 verts per ring: 4 left wall + 4 right wall)
  const wallVerts = (segments + 1) * 8;
  const wallPos = new Float32Array(wallVerts * 3);
  const wallUvs = new Float32Array(wallVerts * 2);
  const wallIdx: number[] = [];

  for (let i = 0; i <= segments; i++) {
    const dist = startM + (i / segments) * (endM - startM);
    sampleFn(dist, frame);

    const db = i * 4;
    const setV = (arr: Float32Array, uvArr: Float32Array, vi: number, lat: number, upOff: number, uCoord: number) => {
      _pA
        .copy(frame.position)
        .addScaledVector(frame.right, lat)
        .addScaledVector(frame.up, upOff);
      arr[vi * 3] = _pA.x;
      arr[vi * 3 + 1] = _pA.y;
      arr[vi * 3 + 2] = _pA.z;
      uvArr[vi * 2] = uCoord;
      uvArr[vi * 2 + 1] = dist * 0.12;
    };

    // Deck top-left, top-right, bottom-left, bottom-right
    setV(deckPos, deckUvs, db, beamHalfW, 0, 0);
    setV(deckPos, deckUvs, db + 1, -beamHalfW, 0, 1);
    setV(deckPos, deckUvs, db + 2, beamHalfW * 0.9, -deckDrop, 0);
    setV(deckPos, deckUvs, db + 3, -beamHalfW * 0.9, -deckDrop, 1);

    if (i < segments) {
      const n = db + 4;
      deckIdx.push(db, n, db + 1, db + 1, n, n + 1); // Top surface
      deckIdx.push(db + 2, db, n + 2, db, n, n + 2);
      deckIdx.push(db + 1, n + 1, db + 3, db + 3, n + 1, n + 3);
    }

    // U-Channel side retaining walls (+right = driver's left wall, -right = driver's right wall)
    const wb = i * 8;
    // Left wall (+right)
    setV(wallPos, wallUvs, wb + 0, beamHalfW, 0, 0);
    setV(wallPos, wallUvs, wb + 1, beamHalfW, wallHeight, 0.35);
    setV(wallPos, wallUvs, wb + 2, wallOuterHalfW, wallHeight, 0.65);
    setV(wallPos, wallUvs, wb + 3, wallOuterHalfW, -deckDrop * 0.65, 1);
    // Right wall (-right)
    setV(wallPos, wallUvs, wb + 4, -beamHalfW, 0, 0);
    setV(wallPos, wallUvs, wb + 5, -beamHalfW, wallHeight, 0.35);
    setV(wallPos, wallUvs, wb + 6, -wallOuterHalfW, wallHeight, 0.65);
    setV(wallPos, wallUvs, wb + 7, -wallOuterHalfW, -deckDrop * 0.65, 1);

    if (i < segments) {
      const wn = wb + 8;
      // Left wall: inner face, top cap, outer face
      wallIdx.push(wb + 0, wb + 1, wn + 0, wb + 1, wn + 1, wn + 0);
      wallIdx.push(wb + 1, wb + 2, wn + 1, wb + 2, wn + 2, wn + 1);
      wallIdx.push(wb + 2, wb + 3, wn + 2, wb + 3, wn + 3, wn + 2);
      // Right wall: inner face, top cap, outer face
      wallIdx.push(wb + 4, wn + 4, wb + 5, wb + 5, wn + 4, wn + 5);
      wallIdx.push(wb + 5, wn + 5, wb + 6, wb + 6, wn + 5, wn + 6);
      wallIdx.push(wb + 6, wn + 6, wb + 7, wb + 7, wn + 6, wn + 7);
    }
  }

  const deckGeo = new THREE.BufferGeometry();
  deckGeo.setAttribute('position', new THREE.BufferAttribute(deckPos, 3));
  deckGeo.setAttribute('uv', new THREE.BufferAttribute(deckUvs, 2));
  deckGeo.setIndex(deckIdx);
  deckGeo.computeVertexNormals();
  const deckMesh = new THREE.Mesh(deckGeo, deckMat);
  deckMesh.receiveShadow = true;
  grp.add(deckMesh);

  const wallGeo = new THREE.BufferGeometry();
  wallGeo.setAttribute('position', new THREE.BufferAttribute(wallPos, 3));
  wallGeo.setAttribute('uv', new THREE.BufferAttribute(wallUvs, 2));
  wallGeo.setIndex(wallIdx);
  wallGeo.computeVertexNormals();
  const wallMesh = new THREE.Mesh(wallGeo, wallMat);
  wallMesh.receiveShadow = true;
  grp.add(wallMesh);

  return grp;
}

/**
 * Builds a sleek 3D triangular-prism overhead wire along the track spline (contact wire or messenger wire)
 * with near-zero draw call cost (1 single mesh for the whole route!).
 */
function buildOverheadWireMesh(
  sampleFn: (distM: number, out: TrackFrame) => void,
  startM: number,
  endM: number,
  segments: number,
  heightY: number,
  radius: number,
  mat: THREE.Material
): THREE.Mesh {
  const frame: TrackFrame = {
    position: new THREE.Vector3(),
    tangent: new THREE.Vector3(),
    up: new THREE.Vector3(),
    right: new THREE.Vector3(),
    bankRad: 0,
    grade: 0,
  };
  const vertCount = (segments + 1) * 3;
  const pos = new Float32Array(vertCount * 3);
  const idx: number[] = [];

  for (let i = 0; i <= segments; i++) {
    const dist = startM + (i / segments) * (endM - startM);
    sampleFn(dist, frame);
    const b = i * 3;
    // 3-sided prism cross-section around centerline at heightY
    const offsets: Array<[number, number]> = [
      [0, radius],
      [radius * 0.866, -radius * 0.5],
      [-radius * 0.866, -radius * 0.5],
    ];
    for (let k = 0; k < 3; k++) {
      _pA
        .copy(frame.position)
        .addScaledVector(frame.up, heightY + offsets[k][1])
        .addScaledVector(frame.right, offsets[k][0]);
      pos[(b + k) * 3] = _pA.x;
      pos[(b + k) * 3 + 1] = _pA.y;
      pos[(b + k) * 3 + 2] = _pA.z;
    }
    if (i < segments) {
      const n = b + 3;
      for (let k = 0; k < 3; k++) {
        const k2 = (k + 1) % 3;
        idx.push(b + k, n + k, b + k2, b + k2, n + k, n + k2);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return new THREE.Mesh(geo, mat);
}

/**
 * Builds a continuous opaque concrete-lined mountain tunnel bore directly along the track spline
 * (zero gaps between segments so Mt. Fuji / mountain terrain meshes can NEVER clip through!).
 */
function buildContinuousTunnelTube(
  sampleFn: (distM: number, out: TrackFrame) => void,
  startM: number,
  endM: number,
  segments: number,
  radius: number,
  mat: THREE.Material
): THREE.Mesh {
  const frame: TrackFrame = {
    position: new THREE.Vector3(),
    tangent: new THREE.Vector3(),
    up: new THREE.Vector3(),
    right: new THREE.Vector3(),
    bankRad: 0,
    grade: 0,
  };
  const radialSegs = 16;
  const ringVerts = radialSegs + 1;
  const pos = new Float32Array((segments + 1) * ringVerts * 3);
  const idx: number[] = [];

  for (let i = 0; i <= segments; i++) {
    const dist = startM + (i / segments) * (endM - startM);
    sampleFn(dist, frame);
    const base = i * ringVerts;
    for (let j = 0; j <= radialSegs; j++) {
      // Arch spans from slightly below deck (-0.18 rad) over top to (+PI + 0.18 rad)
      const angle = -0.18 + (j / radialSegs) * (Math.PI + 0.36);
      const lat = Math.cos(angle) * radius;
      const upOff = Math.sin(angle) * radius * 0.92 + 0.6;
      _pA
        .copy(frame.position)
        .addScaledVector(frame.right, lat)
        .addScaledVector(_worldUp, upOff);
      pos[(base + j) * 3] = _pA.x;
      pos[(base + j) * 3 + 1] = _pA.y;
      pos[(base + j) * 3 + 2] = _pA.z;
    }
    if (i < segments) {
      const next = base + ringVerts;
      for (let j = 0; j < radialSegs; j++) {
        idx.push(base + j, next + j, base + j + 1, base + j + 1, next + j, next + j + 1);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return new THREE.Mesh(geo, mat);
}

function createTunnelPortalSignTexture(label: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 6;
  ctx.strokeRect(4, 4, 504, 120);
  ctx.fillStyle = '#94a3b8';
  ctx.font = 'bold 20px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('MAGLEV MOUNTAIN TUNNEL PORTAL', 256, 38);
  ctx.fillStyle = '#f8fafc';
  ctx.font = '900 34px sans-serif';
  ctx.fillText(label.toUpperCase().slice(0, 26), 256, 92);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createArrivalBoardTexture(stationName: string, regionName: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#07101e';
  ctx.fillRect(0, 0, 512, 256);
  ctx.fillStyle = '#0b4f8c';
  ctx.fillRect(0, 0, 512, 46);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 20px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(`NEXT DEPARTURES · ${stationName.toUpperCase().slice(0, 22)}`, 18, 30);

  const isSeattle = regionName.toLowerCase().includes('seattle');
  const rows = isSeattle
    ? [
        { badge: '2', color: '#0284c7', dest: 'Redmond Technology', eta: 'NOW', alert: '#34d399' },
        { badge: '2', color: '#0284c7', dest: 'Bellevue / Westlake', eta: '4 min', alert: '#38bdf8' },
        { badge: '1', color: '#16a34a', dest: 'ID/Chinatown · SeaTac', eta: '8 min', alert: '#facc15' },
        { badge: '2', color: '#0284c7', dest: 'Special Edition Warp', eta: '12 min', alert: '#2dd4bf' },
      ]
    : [
        { badge: 'M1', color: '#0284c7', dest: `${regionName} Express`, eta: 'NOW', alert: '#34d399' },
        { badge: 'M2', color: '#0f766e', dest: 'Central Interchange', eta: '3 min', alert: '#38bdf8' },
        { badge: 'EX', color: '#d97706', dest: 'Horizon 500 Limited', eta: '7 min', alert: '#facc15' },
        { badge: '2L', color: '#0b4f8c', dest: 'Link Line 2 Special', eta: '11 min', alert: '#2dd4bf' },
      ];

  rows.forEach((r, idx) => {
    const y = 62 + idx * 46;
    ctx.fillStyle = idx % 2 === 0 ? '#0d1b30' : '#091425';
    ctx.fillRect(10, y, 492, 40);
    ctx.fillStyle = r.color;
    ctx.fillRect(18, y + 6, 36, 28);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 18px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(r.badge, 36, y + 26);

    ctx.textAlign = 'left';
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 20px sans-serif';
    ctx.fillText(r.dest, 68, y + 27);

    ctx.textAlign = 'right';
    ctx.fillStyle = r.alert;
    ctx.font = 'bold 21px monospace';
    ctx.fillText(r.eta, 488, y + 27);
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createExitSignTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 96;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#052e16';
  ctx.fillRect(0, 0, 256, 96);
  ctx.strokeStyle = '#34d399';
  ctx.lineWidth = 6;
  ctx.strokeRect(4, 4, 248, 88);
  ctx.fillStyle = '#4ade80';
  ctx.font = 'bold 54px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('EXIT ↗', 128, 67);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createPlatformTileTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#cbd5e1';
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 3;
  for (let i = 0; i <= 256; i += 64) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 256);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(256, i);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 45);
  tex.needsUpdate = true;
  return tex;
}

function buildStation3D(
  name: string,
  regionName: string,
  frame: TrackFrame,
  platformLength: number,
  disposables: Array<() => void>,
  branchTag?: string
): THREE.Group {
  const station = new THREE.Group();
  station.position.copy(frame.position);
  _mat4.makeBasis(frame.right, _worldUp, frame.tangent);
  station.quaternion.setFromRotationMatrix(_mat4);

  const tileTex = createPlatformTileTexture();
  const signTex = createStationSignTexture(name, regionName, branchTag);
  const boardTex = createArrivalBoardTexture(name, regionName);
  const exitTex = createExitSignTexture();
  disposables.push(() => {
    tileTex.dispose();
    signTex.dispose();
    boardTex.dispose();
    exitTex.dispose();
  });

  const platformMat = new THREE.MeshStandardMaterial({
    map: tileTex,
    roughness: 0.52,
    metalness: 0.1,
  });
  const concreteMat = new THREE.MeshStandardMaterial({
    color: '#e2e8f0',
    roughness: 0.68,
    metalness: 0.08,
  });
  const archSteelMat = new THREE.MeshPhysicalMaterial({
    color: '#cbd5e1',
    metalness: 0.72,
    roughness: 0.25,
    clearcoat: 0.5,
  });
  const darkTrimMat = new THREE.MeshStandardMaterial({
    color: '#1e293b',
    metalness: 0.62,
    roughness: 0.3,
  });
  const glassVaultMat = new THREE.MeshPhysicalMaterial({
    color: '#bae6fd',
    transparent: true,
    opacity: 0.28,
    roughness: 0.08,
    metalness: 0.2,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const safetyMat = new THREE.MeshStandardMaterial({
    color: '#facc15',
    emissive: '#a16207',
    emissiveIntensity: 0.28,
    roughness: 0.55,
  });
  const glowMat = new THREE.MeshStandardMaterial({
    color: '#38bdf8',
    emissive: '#0284c7',
    emissiveIntensity: 1.6,
  });
  const warmLightMat = new THREE.MeshStandardMaterial({
    color: '#fef9c3',
    emissive: '#fef08a',
    emissiveIntensity: 2.2,
  });
  const signMat = new THREE.MeshBasicMaterial({ map: signTex });
  const boardMat = new THREE.MeshBasicMaterial({ map: boardTex });
  const exitMat = new THREE.MeshBasicMaterial({ map: exitTex });
  const benchWoodMat = new THREE.MeshStandardMaterial({ color: '#92400e', roughness: 0.65 });
  const elevatorBlueMat = new THREE.MeshStandardMaterial({
    color: '#0b4f8c',
    emissive: '#0369a1',
    emissiveIntensity: 0.45,
  });

  const npcColors = [
    '#1e3a8a',
    '#be123c',
    '#0f766e',
    '#4338ca',
    '#334155',
    '#92400e',
    '#166534',
    '#7c2d12',
  ];

  // Dual wide grand architectural concourse platforms (left & right of track)
  for (const side of [-1, 1]) {
    const px = side * 7.8;
    const plat = new THREE.Mesh(
      new THREE.BoxGeometry(9.2, 1.5, platformLength),
      platformMat
    );
    plat.position.set(px, -0.22, 0);
    plat.receiveShadow = true;
    station.add(plat);

    // Sub-platform concrete apron & support piers down to ground
    const apron = new THREE.Mesh(
      new THREE.BoxGeometry(9.0, 1.4, platformLength - 4),
      concreteMat
    );
    apron.position.set(px, -1.6, 0);
    station.add(apron);

    // Wide yellow tactile warning tile edge (inspired by Seattle Westlake Station photo!)
    const strip = new THREE.Mesh(
      new THREE.BoxGeometry(0.62, 0.08, platformLength - 1.5),
      safetyMat
    );
    strip.position.set(side * 3.55, 0.56, 0);
    station.add(strip);

    // Glowing boarding alignment strip along platform edge
    const led = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, 0.14, platformLength - 4),
      glowMat
    );
    led.position.set(side * 3.18, 0.34, 0);
    station.add(led);

    // Clusters of Yellow Safety Bollards near boarding gates (authentic Westlake detail!)
    for (const bz of [-platformLength * 0.25, 0, platformLength * 0.25]) {
      for (let b = 0; b < 4; b++) {
        const bollard = new THREE.Mesh(
          new THREE.CylinderGeometry(0.08, 0.09, 1.05, 8),
          safetyMat
        );
        bollard.position.set(side * 3.85, 1.05, bz + b * 0.42);
        station.add(bollard);
      }
    }

    // Exterior architectural curtain-wall backdrop along outer edge of platform
    const outerWall = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 7.6, platformLength * 0.94),
      glassVaultMat
    );
    outerWall.position.set(side * 12.2, 4.3, 0);
    station.add(outerWall);

    // Outer concourse stone pillars + info totems + wood benches + fare turnstiles
    const colCount = 10;
    for (let c = 0; c < colCount; c++) {
      const zOff = -platformLength * 0.45 + (c / (colCount - 1)) * platformLength * 0.9;
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.7, 9.2, 0.9), darkTrimMat);
      col.position.set(side * 11.8, 4.6, zOff);
      station.add(col);

      if (c % 2 === 1) {
        const bench = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.52, 3.6), benchWoodMat);
        bench.position.set(side * 8.4, 0.8, zOff);
        station.add(bench);
        const backrest = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.55, 3.6), darkTrimMat);
        backrest.position.set(side * 8.95, 1.18, zOff);
        station.add(backrest);
      }
    }

    // Suspended Live LED Arrival/Departure Display Screens + Glowing Green EXIT Signs
    for (const zBoard of [-platformLength * 0.22, platformLength * 0.22]) {
      const housing = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.4, 0.24), darkTrimMat);
      housing.position.set(side * 6.5, 4.8, zBoard);
      station.add(housing);
      const screen = new THREE.Mesh(new THREE.PlaneGeometry(2.42, 1.24), boardMat);
      screen.position.set(side * 6.5, 4.8, zBoard - 0.13);
      screen.rotation.y = Math.PI;
      station.add(screen);
      const screenBack = new THREE.Mesh(new THREE.PlaneGeometry(2.42, 1.24), boardMat);
      screenBack.position.set(side * 6.5, 4.8, zBoard + 0.13);
      station.add(screenBack);

      // Glowing Green EXIT sign beside departure screen
      const exitBox = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.52, 0.16), exitMat);
      exitBox.position.set(side * 9.0, 4.8, zBoard);
      station.add(exitBox);
    }

    // Glass Elevator Tower + Blue Accessibility Icon near mid-concourse
    const elevShaft = new THREE.Mesh(new THREE.BoxGeometry(2.8, 9.4, 2.8), glassVaultMat);
    elevShaft.position.set(side * 10.3, 4.9, -12);
    station.add(elevShaft);
    const elevBadge = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.65, 0.16, 18), elevatorBlueMat);
    elevBadge.rotation.x = Math.PI / 2;
    elevBadge.position.set(side * 10.3, 5.9, -10.5);
    station.add(elevBadge);

    // Row of Fare Turnstile Gates along outer concourse entrance
    for (let g = 0; g < 5; g++) {
      const gate = new THREE.Mesh(new THREE.BoxGeometry(0.24, 1.05, 1.2), darkTrimMat);
      gate.position.set(side * 10.6, 1.05, 14 + g * 1.15);
      station.add(gate);
    }

    // 18 Waiting 3D Commuters with varied coats, backpacks & luggage
    for (let p = 0; p < 18; p++) {
      const pz = -platformLength * 0.4 + p * (platformLength * 0.046);
      const pxOff = side * (5.2 + ((p * 37) % 10) * 0.34);
      const coatMat = new THREE.MeshStandardMaterial({
        color: npcColors[p % npcColors.length],
        roughness: 0.72,
      });
      const skinMat = new THREE.MeshStandardMaterial({ color: '#e2b89b', roughness: 0.68 });
      const legs = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 0.78, 8), darkTrimMat);
      legs.position.set(pxOff, 0.92, pz);
      station.add(legs);
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.22, 0.75, 8), coatMat);
      body.position.set(pxOff, 1.56, pz);
      station.add(body);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), skinMat);
      head.position.set(pxOff, 2.1, pz);
      station.add(head);
      if (p % 3 === 0) {
        const suitcase = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.56, 0.42), darkTrimMat);
        suitcase.position.set(pxOff + side * 0.38, 0.82, pz + 0.15);
        station.add(suitcase);
      }
    }
  }

  // MAGLEV 2.0 MODERN CANTILEVERED GULL-WING ARCHITECTURAL CANOPY (Sleek steel-and-glass terminal roof!)
  const timberSoffitMat = new THREE.MeshStandardMaterial({
    color: '#b47b44',
    roughness: 0.62,
    metalness: 0.08,
  });
  const canopySkinMat = new THREE.MeshPhysicalMaterial({
    color: '#f1f5f9',
    metalness: 0.42,
    roughness: 0.22,
    clearcoat: 0.85,
  });

  // Sculpted cantilevered gull-wing canopy profile (elevated high above catenary clearance at y = 7.4m–11.6m!)
  const wingShape = new THREE.Shape();
  wingShape.moveTo(-13.8, 8.6);
  wingShape.quadraticCurveTo(-8.0, 10.6, -2.6, 10.1);
  wingShape.quadraticCurveTo(0, 11.4, 2.6, 10.1);
  wingShape.quadraticCurveTo(8.0, 10.6, 13.8, 8.6);
  wingShape.lineTo(13.8, 9.2);
  wingShape.quadraticCurveTo(8.0, 11.3, 2.6, 10.8);
  wingShape.quadraticCurveTo(0, 12.1, -2.6, 10.8);
  wingShape.quadraticCurveTo(-8.0, 11.3, -13.8, 9.2);
  wingShape.closePath();

  const canopyGeo = new THREE.ExtrudeGeometry(wingShape, {
    depth: platformLength * 0.96,
    bevelEnabled: false,
    curveSegments: 20,
  });
  canopyGeo.translate(0, 0, -platformLength * 0.48);
  const canopyMesh = new THREE.Mesh(canopyGeo, canopySkinMat);
  station.add(canopyMesh);

  // Warm architectural cedar-wood acoustic ceiling soffit wings over both platforms
  for (const side of [-1, 1]) {
    const soffit = new THREE.Mesh(
      new THREE.BoxGeometry(8.8, 0.16, platformLength * 0.93),
      timberSoffitMat
    );
    soffit.position.set(side * 7.8, 9.45, 0);
    soffit.rotation.z = side * -0.14;
    station.add(soffit);
  }

  // Skylight central glass spine running the length of the terminal
  const skylight = new THREE.Mesh(
    new THREE.BoxGeometry(4.8, 0.14, platformLength * 0.92),
    glassVaultMat
  );
  skylight.position.set(0, 11.35, 0);
  station.add(skylight);

  // Sculptural Architectural V-Columns supporting the cantilevered gull-wing canopy
  const ribCount = 11;
  for (let r = 0; r < ribCount; r++) {
    const zRib = -platformLength * 0.45 + (r / (ribCount - 1)) * platformLength * 0.9;
    for (const side of [-1, 1]) {
      const vLegA = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 9.4, 10), archSteelMat);
      vLegA.position.set(side * 8.6, 5.1, zRib - 0.85);
      vLegA.rotation.x = 0.16;
      station.add(vLegA);
      const vLegB = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 9.4, 10), archSteelMat);
      vLegB.position.set(side * 8.6, 5.1, zRib + 0.85);
      vLegB.rotation.x = -0.16;
      station.add(vLegB);
    }
    const tieBeam = new THREE.Mesh(new THREE.BoxGeometry(24.4, 0.28, 0.34), archSteelMat);
    tieBeam.position.set(0, 9.85, zRib);
    station.add(tieBeam);
  }

  // Continuous Architectural Linear LED Light Strips embedded under the canopy soffit
  for (const lx of [-7.6, 0, 7.6]) {
    const lightStrip = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.14, platformLength * 0.9),
      warmLightMat
    );
    lightStrip.position.set(lx, lx === 0 ? 11.15 : 9.25, 0);
    station.add(lightStrip);
  }

  // Readable illuminated station name signboards at front, center, and rear overhead portals
  for (const zSign of [-platformLength * 0.44, 0, platformLength * 0.44]) {
    const sign = new THREE.Mesh(new THREE.BoxGeometry(13.2, 2.4, 0.42), signMat);
    sign.position.set(0, 8.2, zSign);
    station.add(sign);
  }

  // GROUNDED ARCHITECTURAL VIADUCT SUBSTRUCTURE & MEZZANINE CONCOURSE (Eliminates "floating floor" look!)
  const heavyConcreteMat = new THREE.MeshStandardMaterial({
    color: '#94a3b8',
    roughness: 0.82,
    metalness: 0.08,
  });
  const psdGlassMat = new THREE.MeshPhysicalMaterial({
    color: '#e0f2fe',
    transparent: true,
    opacity: 0.34,
    roughness: 0.06,
    metalness: 0.15,
    depthWrite: false,
  });
  const kioskScreenMat = new THREE.MeshStandardMaterial({
    color: '#38bdf8',
    emissive: '#0284c7',
    emissiveIntensity: 1.5,
  });
  const foliageMat = new THREE.MeshStandardMaterial({ color: '#15803d', roughness: 0.78 });
  const trunkMat = new THREE.MeshStandardMaterial({ color: '#713f12', roughness: 0.85 });

  // 1. Massive full-span concrete box-girder underside & lower Mezzanine Concourse hall
  const underDeckSlab = new THREE.Mesh(
    new THREE.BoxGeometry(26.4, 1.8, platformLength + 4),
    heavyConcreteMat
  );
  underDeckSlab.position.set(0, -2.55, 0);
  station.add(underDeckSlab);

  const mezzanineHall = new THREE.Mesh(
    new THREE.BoxGeometry(22.5, 4.6, platformLength * 0.72),
    darkTrimMat
  );
  mezzanineHall.position.set(0, -5.6, 0);
  station.add(mezzanineHall);

  const mezzanineGlowBand = new THREE.Mesh(
    new THREE.BoxGeometry(22.9, 1.35, platformLength * 0.68),
    glassVaultMat
  );
  mezzanineGlowBand.position.set(0, -5.4, 0);
  station.add(mezzanineGlowBand);

  // 2. Sculpted Hammerhead Concrete Viaduct Piers extending deep down into the ground
  const pierCount = 7;
  const pierHeight = 110;
  const pierColGeo = new THREE.CylinderGeometry(1.45, 1.95, pierHeight, 12);
  const pierCapGeo = new THREE.BoxGeometry(24.6, 2.3, 3.2);
  for (let i = 0; i < pierCount; i++) {
    const pz = -platformLength * 0.44 + (i / (pierCount - 1)) * platformLength * 0.88;
    const cap = new THREE.Mesh(pierCapGeo, heavyConcreteMat);
    cap.position.set(0, -8.8, pz);
    station.add(cap);

    for (const sx of [-7.6, 7.6]) {
      const col = new THREE.Mesh(pierColGeo, heavyConcreteMat);
      col.position.set(sx, -8.8 - pierHeight * 0.5, pz);
      station.add(col);
    }
  }

  // 3. Full-Length Platform Screen Doors (PSDs), Escalator Wells, Ticket Kiosks & Transit Planters
  for (const side of [-1, 1]) {
    // Translucent Glass Platform Screen Door Wall with glowing header along track edge
    const psdHeader = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.36, platformLength * 0.88),
      darkTrimMat
    );
    psdHeader.position.set(side * 3.35, 3.05, 0);
    station.add(psdHeader);
    const psdStatusBar = new THREE.Mesh(
      new THREE.BoxGeometry(0.26, 0.08, platformLength * 0.86),
      glowMat
    );
    psdStatusBar.position.set(side * 3.35, 3.26, 0);
    station.add(psdStatusBar);

    const psdPanels = 16;
    const panelSpan = (platformLength * 0.86) / psdPanels;
    for (let k = 0; k < psdPanels; k++) {
      // Leave clean open boarding door portals every 3rd bay so passengers board smoothly
      if (k % 3 === 1) continue;
      const kz = -platformLength * 0.43 + (k + 0.5) * panelSpan;
      const pane = new THREE.Mesh(
        new THREE.BoxGeometry(0.08, 2.35, panelSpan * 0.88),
        psdGlassMat
      );
      pane.position.set(side * 3.35, 1.72, kz);
      station.add(pane);
      const mullion = new THREE.Mesh(
        new THREE.BoxGeometry(0.14, 2.48, 0.14),
        archSteelMat
      );
      mullion.position.set(side * 3.35, 1.74, kz - panelSpan * 0.46);
      station.add(mullion);
    }

    // Twin Metallic Escalator Housings connecting Platform to Mezzanine
    for (const ez of [-24, 24]) {
      const escFrame = new THREE.Mesh(new THREE.BoxGeometry(2.1, 1.45, 7.2), archSteelMat);
      escFrame.position.set(side * 9.8, 0.9, ez);
      station.add(escFrame);
      const escGlass = new THREE.Mesh(new THREE.BoxGeometry(2.16, 0.95, 6.8), glassVaultMat);
      escGlass.position.set(side * 9.8, 1.65, ez);
      station.add(escGlass);
    }

    // Ticket Vending Kiosks + Ornamental Transit Trees along concourse
    for (const kz of [-44, 0, 44]) {
      const kiosk = new THREE.Mesh(new THREE.BoxGeometry(0.75, 1.95, 1.15), darkTrimMat);
      kiosk.position.set(side * 10.8, 1.5, kz);
      station.add(kiosk);
      const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.72, 0.82), kioskScreenMat);
      screen.position.set(side * 10.4, 1.78, kz);
      screen.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2;
      station.add(screen);

      // Architectural Concrete Planter + Stylized Transit Tree
      const planter = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.72, 1.5), concreteMat);
      planter.position.set(side * 8.2, 0.9, kz + 6.5);
      station.add(planter);
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 1.4, 7), trunkMat);
      trunk.position.set(side * 8.2, 1.85, kz + 6.5);
      station.add(trunk);
      const canopy = new THREE.Mesh(new THREE.DodecahedronGeometry(0.88, 1), foliageMat);
      canopy.position.set(side * 8.2, 2.85, kz + 6.5);
      station.add(canopy);
    }
  }

  // 4. Longitudinal Architectural Roof Edge Fascia Beams framing the cantilevered gull-wing canopy
  for (const side of [-1, 1]) {
    const fascia = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.48, platformLength * 0.96),
      darkTrimMat
    );
    fascia.position.set(side * 13.7, 8.9, 0);
    station.add(fascia);
  }

  return station;
}

// =============================================================================
// REAL GOOGLE EARTH 3D GEO-COORDINATE SECTORS (Synced to GoogleEarth3DBackdrop)
// =============================================================================
export interface EarthSectorSpec {
  name: string;
  lat: number;
  lon: number;
  zoom: number;
}

export const REGION_EARTH_COORDS: Record<RegionId, EarthSectorSpec> = {
  seattle_link: { name: 'Seattle · Bellevue East Link (47.61°N, 122.20°W)', lat: 47.6101, lon: -122.2015, zoom: 14 },
  metropolis: { name: 'Tokyo Bay · Shinjuku Corridor (35.68°N, 139.77°E)', lat: 35.6812, lon: 139.7671, zoom: 14 },
  coastline: { name: 'San Francisco · Golden Gate Coast (37.80°N, 122.45°W)', lat: 37.8044, lon: -122.448, zoom: 14 },
  mountain: { name: 'Swiss Alps · Gotthard Pass (46.56°N, 8.56°E)', lat: 46.556, lon: 8.561, zoom: 13 },
  financial: { name: 'Lower Manhattan · Hudson Skyline (40.71°N, 74.01°W)', lat: 40.7128, lon: -74.006, zoom: 14 },
  countryside: { name: 'Yamanashi · Mt. Fuji Maglev Valley (35.58°N, 138.91°E)', lat: 35.581, lon: 138.905, zoom: 13 },
};

export const INFINITE_GLOBAL_SECTORS: EarthSectorSpec[] = [
  { name: 'Seattle · South Bellevue East Link', lat: 47.6101, lon: -122.2015, zoom: 14 },
  { name: 'Lake Washington · Mercer Island', lat: 47.5865, lon: -122.2385, zoom: 14 },
  { name: 'Downtown Seattle · Space Needle', lat: 47.6205, lon: -122.3493, zoom: 14 },
  { name: 'Cascade Mountains · Snoqualmie Pass', lat: 47.4245, lon: -121.4136, zoom: 13 },
  { name: 'San Francisco Bay · Golden Gate', lat: 37.8044, lon: -122.448, zoom: 14 },
  { name: 'Tokyo · Yamanashi SCMaglev Line', lat: 35.581, lon: 138.905, zoom: 13 },
  { name: 'Shanghai · Pudong Transrapid', lat: 31.198, lon: 121.658, zoom: 14 },
  { name: 'Swiss Alps · Lake Lucerne Express', lat: 47.0502, lon: 8.3093, zoom: 13 },
];


export function buildMaglevWorld(
  journey: JourneyDef,
  quality: GraphicsQuality,
  showCatenary = false
): BuiltMaglevWorld {
  const group = new THREE.Group();
  const disposables: Array<() => void> = [];

  // 1. Real Google Earth 3D Backdrop handles sky, terrain, buildings, mountains & trees!
  // Zero fake sky dome, zero fake ground plane, zero fake buildings/trees/mountains.

  // 2. Main Spine Spline + Exact GPS Station Arc-Length Mapping
  const { pts: controlPts, baseMslDatumM, stationPointIndices } = buildTrackControlPoints(journey);
  const curve = new THREE.CatmullRomCurve3(controlPts, false, 'centripetal', 0.16);
  // High arc-length LUT resolution so 60-185 km corridors align every real train station cleanly
  curve.arcLengthDivisions = Math.min(2400, Math.max(400, controlPts.length * 40));
  const totalLengthM = curve.getLength();
  const split = journey.trackSplit;

  // Compute exact cumulative 3D distance at each control point so every real GPS station sits dead-on!
  const cumCtrlDist: number[] = [0];
  for (let i = 1; i < controlPts.length; i++) {
    cumCtrlDist.push(cumCtrlDist[i - 1] + controlPts[i].distanceTo(controlPts[i - 1]));
  }
  const chordTotal = Math.max(1, cumCtrlDist[cumCtrlDist.length - 1]);
  const arcScale = totalLengthM / chordTotal;

  const resolvedStations: JourneyDef['stations'] = journey.stations.map((st) => {
    const ptIdx = stationPointIndices.get(st.id);
    if (ptIdx !== undefined && ptIdx < cumCtrlDist.length) {
      return {
        ...st,
        distanceM: Math.round(
          THREE.MathUtils.clamp(cumCtrlDist[ptIdx] * arcScale, 0, Math.max(0, totalLengthM - 12))
        ),
      };
    }
    return { ...st };
  });

  // Lateral offset function for Left (+baseRight = driver's LEFT) vs Right (-baseRight = driver's RIGHT)
  const getBranchLateralOffset = (distM: number, branch: TrackBranch): number => {
    const dir = branch === 'left' ? 1 : -1;
    if (distM <= split.splitStartM || distM >= split.mergeEndM) return 0;
    if (distM < split.fullDivergeM) {
      const t = (distM - split.splitStartM) / Math.max(1, split.fullDivergeM - split.splitStartM);
      return dir * split.lateralOffsetM * smoothstep01(t);
    }
    if (distM <= split.mergeStartM) {
      return dir * split.lateralOffsetM;
    }
    const t = (distM - split.mergeStartM) / Math.max(1, split.mergeEndM - split.mergeStartM);
    return dir * split.lateralOffsetM * (1 - smoothstep01(t));
  };

  const samplePositionAt = (distM: number, branch: TrackBranch, target: THREE.Vector3) => {
    const clamped = THREE.MathUtils.clamp(distM, 0, totalLengthM - 0.1);
    const u = clamped / totalLengthM;
    curve.getPointAt(u, target);
    const lat = getBranchLateralOffset(clamped, branch);
    if (Math.abs(lat) > 0.001) {
      curve.getTangentAt(u, _tA).normalize();
      _baseRight.crossVectors(_worldUp, _tA).normalize();
      target.addScaledVector(_baseRight, lat);
    }
  };

  const sampleTrack = (distM: number, branch: TrackBranch, out: TrackFrame) => {
    const clamped = THREE.MathUtils.clamp(distM, 0, totalLengthM - 0.1);
    samplePositionAt(clamped, branch, out.position);

    // Compute exact branch-aware tangent using finite difference so train steers cleanly into splits!
    const aheadD = Math.min(totalLengthM - 0.05, clamped + 4.0);
    const behindD = Math.max(0, clamped - 4.0);
    samplePositionAt(aheadD, branch, _pNext);
    samplePositionAt(behindD, branch, _pB);
    out.tangent.subVectors(_pNext, _pB);
    if (out.tangent.lengthSq() < 1e-6) {
      curve.getTangentAt(clamped / totalLengthM, out.tangent);
    }
    out.tangent.normalize();

    // Estimate curvature for realistic centrifugal track banking
    const farAhead = Math.min(totalLengthM - 0.05, clamped + 22);
    const farBehind = Math.max(0, clamped - 22);
    samplePositionAt(farAhead, branch, _pA);
    samplePositionAt(farBehind, branch, _pB);
    _tA.subVectors(_pA, out.position).normalize();
    _tB.subVectors(out.position, _pB).normalize();
    const lateralTurn = (_tA.x - _tB.x) * out.tangent.z - (_tA.z - _tB.z) * out.tangent.x;
    const bankRad = THREE.MathUtils.clamp(lateralTurn * 0.45, -0.15, 0.15);

    // Gimbal-safe orthonormal basis for 40° and true 90° vertical roller coaster drops!
    const horizLenSq = out.tangent.x * out.tangent.x + out.tangent.z * out.tangent.z;
    if (horizLenSq > 0.04) {
      out.right.crossVectors(_worldUp, out.tangent).normalize();
    } else {
      // Near-vertical (80°–90°) climb or straight-down drop: derive horizontal course vector from wider chord
      _tA.set(_pA.x - _pB.x, 0, _pA.z - _pB.z);
      if (_tA.lengthSq() < 1e-3) {
        const wideAhead = Math.min(totalLengthM - 0.05, clamped + 140);
        const wideBehind = Math.max(0, clamped - 140);
        samplePositionAt(wideAhead, branch, _pNext);
        samplePositionAt(wideBehind, branch, _pB);
        _tA.set(_pNext.x - _pB.x, 0, _pNext.z - _pB.z);
      }
      if (_tA.lengthSq() < 1e-4) _tA.set(0, 0, 1);
      _tA.normalize();
      out.right.crossVectors(_worldUp, _tA).normalize();
    }
    out.up.crossVectors(out.tangent, out.right).normalize();

    if (Math.abs(bankRad) > 0.0005 && horizLenSq > 0.08) {
      _quat.setFromAxisAngle(out.tangent, bankRad);
      out.up.applyQuaternion(_quat).normalize();
      out.right.applyQuaternion(_quat).normalize();
    }
    out.bankRad = bankRad;
    out.grade = out.tangent.y;
  };

  // 3. Elevated Concrete U-Channel Guideway Textures & Materials (L0 SCMaglev Style!)
  const deckCanvas = document.createElement('canvas');
  deckCanvas.width = 256;
  deckCanvas.height = 256;
  const dCtx = deckCanvas.getContext('2d')!;
  dCtx.fillStyle = '#cbd5e1'; // light concrete U-channel floor
  dCtx.fillRect(0, 0, 256, 256);
  // Dark recessed stator trough + luminous cyan linear propulsion coils
  dCtx.fillStyle = '#1e293b';
  dCtx.fillRect(88, 0, 80, 256);
  dCtx.fillStyle = '#22d3ee';
  for (let y = 0; y < 256; y += 32) {
    dCtx.fillRect(98, y + 6, 60, 10);
  }
  // Dual outer guide rails
  dCtx.fillStyle = '#475569';
  dCtx.fillRect(22, 0, 16, 256);
  dCtx.fillRect(218, 0, 16, 256);
  dCtx.fillStyle = '#38bdf8';
  dCtx.fillRect(27, 0, 6, 256);
  dCtx.fillRect(223, 0, 6, 256);

  const deckTex = new THREE.CanvasTexture(deckCanvas);
  deckTex.colorSpace = THREE.SRGBColorSpace;
  deckTex.wrapS = THREE.RepeatWrapping;
  deckTex.wrapT = THREE.RepeatWrapping;
  disposables.push(() => deckTex.dispose());

  // Side-wall concrete & magnetic propulsion coil texture
  const wallCanvas = document.createElement('canvas');
  wallCanvas.width = 256;
  wallCanvas.height = 256;
  const wCtx = wallCanvas.getContext('2d')!;
  wCtx.fillStyle = '#d4dbe4'; // crisp Japanese precast concrete
  wCtx.fillRect(0, 0, 256, 256);
  // Inner wall superconducting figure-8 coil plates
  wCtx.fillStyle = '#64748b';
  for (let y = 0; y < 256; y += 32) {
    wCtx.fillRect(10, y + 4, 62, 22);
    wCtx.fillStyle = '#38bdf8';
    wCtx.fillRect(22, y + 12, 38, 6);
    wCtx.fillStyle = '#64748b';
  }
  // Precast joint lines
  wCtx.fillStyle = '#94a3b8';
  for (let y = 0; y < 256; y += 64) {
    wCtx.fillRect(0, y, 256, 3);
  }
  const wallTex = new THREE.CanvasTexture(wallCanvas);
  wallTex.colorSpace = THREE.SRGBColorSpace;
  wallTex.wrapS = THREE.RepeatWrapping;
  wallTex.wrapT = THREE.RepeatWrapping;
  disposables.push(() => wallTex.dispose());

  const guidewayDeckMat = new THREE.MeshStandardMaterial({
    map: deckTex,
    roughness: 0.62,
    metalness: 0.22,
  });
  const guidewayWallMat = new THREE.MeshStandardMaterial({
    map: wallTex,
    roughness: 0.72,
    metalness: 0.14,
  });

  // Main Left-branch full U-Channel guideway (scaled smoothly for long 50-185km real GPS corridors)
  const mainSegments =
    quality === 'low'
      ? Math.min(1200, Math.max(320, Math.round(totalLengthM / 64)))
      : quality === 'medium'
      ? Math.min(2000, Math.max(520, Math.round(totalLengthM / 42)))
      : Math.min(2800, Math.max(720, Math.round(totalLengthM / 30)));
  const leftGuideway = buildUChannelGuidewayMesh(
    (d, f) => sampleTrack(d, 'left', f),
    0,
    totalLengthM,
    mainSegments,
    guidewayDeckMat,
    guidewayWallMat
  );
  group.add(leftGuideway);

  // Diverging RIGHT-branch U-Channel guideway through the Track Separator section!
  const splitSegments = quality === 'low' ? 90 : 140;
  const rightBranchGuideway = buildUChannelGuidewayMesh(
    (d, f) => sampleTrack(d, 'right', f),
    Math.max(0, split.splitStartM - 15),
    Math.min(totalLengthM, split.mergeEndM + 15),
    splitSegments,
    guidewayDeckMat,
    guidewayWallMat
  );
  group.add(rightBranchGuideway);

  // Adjacent parallel opposite-direction express track outside split zones
  const parallelGuideway = buildUChannelGuidewayMesh(
    (d, f) => {
      sampleTrack(d, 'left', f);
      f.position.addScaledVector(f.right, -11.5);
    },
    0,
    Math.max(100, split.splitStartM - 80),
    Math.floor(mainSegments * 0.45),
    guidewayDeckMat,
    guidewayWallMat
  );
  group.add(parallelGuideway);

  const frame: TrackFrame = {
    position: new THREE.Vector3(),
    tangent: new THREE.Vector3(),
    up: new THREE.Vector3(),
    right: new THREE.Vector3(),
    bankRad: 0,
    grade: 0,
  };

  // 3D Track Separator Overhead Junction Gantries (160m warning + right at divergence!)
  const splitSignTex = createSplitGantrySignTexture(split.leftLabel, split.rightLabel);
  disposables.push(() => splitSignTex.dispose());
  const splitSignMat = new THREE.MeshBasicMaterial({ map: splitSignTex });
  const gantrySteelMat = new THREE.MeshStandardMaterial({
    color: '#1e293b',
    metalness: 0.75,
    roughness: 0.25,
  });

  for (const gantryDist of [split.splitStartM - 170, split.splitStartM - 12]) {
    if (gantryDist <= 60) continue;
    sampleTrack(gantryDist, 'left', frame);
    const gantry = new THREE.Group();
    gantry.position.copy(frame.position);
    _mat4.makeBasis(frame.right, _worldUp, frame.tangent);
    gantry.quaternion.setFromRotationMatrix(_mat4);

    for (const side of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.65, 9.2, 0.65), gantrySteelMat);
      post.position.set(side * 5.2, 4.6, 0);
      gantry.add(post);
    }
    const crossBeam = new THREE.Mesh(new THREE.BoxGeometry(11.6, 0.7, 0.7), gantrySteelMat);
    crossBeam.position.set(0, 9.0, 0);
    gantry.add(crossBeam);

    const signBoard = new THREE.Mesh(new THREE.BoxGeometry(11.4, 2.85, 0.35), splitSignMat);
    signBoard.position.set(0, 7.6, 0);
    gantry.add(signBoard);
    group.add(gantry);
  }

  // 4. Tall Skyway Support Pylons (220m tall piers reaching down into valleys & hills!) & Speed Gate Poles
  const pylonSpacing = Math.max(42, Math.ceil(totalLengthM / 900));
  const mainPylonCount = Math.floor(totalLengthM / pylonSpacing);
  const splitPylonCount = Math.floor((split.mergeEndM - split.splitStartM) / pylonSpacing);
  const pylonGeo = new THREE.BoxGeometry(2.6, 220, 2.6);
  const pylonMat = new THREE.MeshStandardMaterial({
    color: '#94a3b8',
    roughness: 0.78,
    metalness: 0.12,
  });
  const pylonInst = new THREE.InstancedMesh(pylonGeo, pylonMat, mainPylonCount + splitPylonCount);
  let pIdx = 0;

  for (let i = 0; i < mainPylonCount; i++) {
    sampleTrack(i * pylonSpacing + 12, 'left', frame);
    _dummy.position.set(frame.position.x, frame.position.y - 111.5, frame.position.z);
    _dummy.rotation.set(0, Math.atan2(frame.tangent.x, frame.tangent.z), 0);
    _dummy.scale.set(1, 1, 1);
    _dummy.updateMatrix();
    pylonInst.setMatrixAt(pIdx++, _dummy.matrix);
  }
  for (let i = 0; i < splitPylonCount; i++) {
    sampleTrack(split.splitStartM + i * pylonSpacing + 18, 'right', frame);
    _dummy.position.set(frame.position.x, frame.position.y - 111.5, frame.position.z);
    _dummy.rotation.set(0, Math.atan2(frame.tangent.x, frame.tangent.z), 0);
    _dummy.scale.set(1, 1, 1);
    _dummy.updateMatrix();
    pylonInst.setMatrixAt(pIdx++, _dummy.matrix);
  }
  pylonInst.count = pIdx;
  pylonInst.instanceMatrix.needsUpdate = true;
  pylonInst.computeBoundingSphere();
  group.add(pylonInst);

  // Trackside luminous speed marker poles (scaled cleanly for long routes)
  const markerSpacing = Math.max(28, Math.ceil(totalLengthM / 1200));
  const markerCount = Math.floor(totalLengthM / markerSpacing);
  const markerGeo = new THREE.BoxGeometry(0.24, 4.8, 0.24);
  const markerMat = new THREE.MeshStandardMaterial({
    color: '#e2e8f0',
    emissive: '#06b6d4',
    emissiveIntensity: 0.85,
    roughness: 0.28,
  });
  const markerInst = new THREE.InstancedMesh(markerGeo, markerMat, markerCount * 2);

  let mIdx = 0;
  for (let i = 0; i < markerCount; i++) {
    const d = i * markerSpacing + 12;
    const nearStation = resolvedStations.some((s) => Math.abs(s.distanceM - d) < 115);
    const inSplit = d > split.splitStartM - 40 && d < split.mergeEndM + 40;
    sampleTrack(d, 'left', frame);
    for (const side of [-1, 1]) {
      if (nearStation || (inSplit && side === -1)) {
        _dummy.scale.set(0, 0, 0);
      } else {
        _dummy.position
          .copy(frame.position)
          .addScaledVector(frame.right, side * 3.35)
          .addScaledVector(_worldUp, 2.4);
        _dummy.rotation.set(0, Math.atan2(frame.tangent.x, frame.tangent.z), 0);
        _dummy.scale.set(1, 1, 1);
      }
      _dummy.updateMatrix();
      markerInst.setMatrixAt(mIdx++, _dummy.matrix);
    }
  }
  markerInst.instanceMatrix.needsUpdate = true;
  markerInst.computeBoundingSphere();
  group.add(markerInst);

  // Illuminated Elevated Skyway Light Arches along scenic climbs & high viaduct sections
  const archSpacing = Math.max(160, Math.ceil(totalLengthM / 220));
  const archCount = Math.floor(totalLengthM / archSpacing);
  const archGeo = new THREE.TorusGeometry(4.6, 0.14, 6, 20, Math.PI);
  const archMat = new THREE.MeshStandardMaterial({
    color: '#bae6fd',
    emissive: '#38bdf8',
    emissiveIntensity: 1.35,
    roughness: 0.25,
    metalness: 0.5,
  });
  const archInst = new THREE.InstancedMesh(archGeo, archMat, archCount);
  let aIdx = 0;
  for (let i = 0; i < archCount; i++) {
    const d = i * archSpacing + 80;
    const nearStation = resolvedStations.some((s) => Math.abs(s.distanceM - d) < 140);
    sampleTrack(d, 'left', frame);
    if (nearStation) {
      _dummy.scale.set(0, 0, 0);
    } else {
      _dummy.position.copy(frame.position).addScaledVector(_worldUp, 1.35);
      _mat4.makeBasis(frame.right, _worldUp, frame.tangent);
      _dummy.quaternion.setFromRotationMatrix(_mat4);
      _dummy.scale.set(1, 1.12, 1);
    }
    _dummy.updateMatrix();
    archInst.setMatrixAt(aIdx++, _dummy.matrix);
  }
  archInst.count = aIdx;
  archInst.instanceMatrix.needsUpdate = true;
  archInst.computeBoundingSphere();
  group.add(archInst);

  // 5. Real Google Earth 3D Geographic Anchor — 1:1 locked to journey.originLat / journey.originLng!
  const initialEarthSector: EarthSectorSpec = journey.isInfinite
    ? INFINITE_GLOBAL_SECTORS[0]
    : Number.isFinite(journey.originLat) && Number.isFinite(journey.originLng)
    ? {
        name: journey.regionName,
        lat: journey.originLat,
        lon: journey.originLng,
        zoom: 14,
      }
    : REGION_EARTH_COORDS[journey.regionId];
  let activeEarthSector: EarthSectorSpec = { ...initialEarthSector };

  const advanceInfiniteEarthSector = (lapIndex: number): string => {
    const sector = INFINITE_GLOBAL_SECTORS[lapIndex % INFINITE_GLOBAL_SECTORS.length];
    activeEarthSector = { ...sector };
    return sector.name;
  };

  const getActiveEarthOrigin = () => ({
    lat: activeEarthSector.lat,
    lng: activeEarthSector.lon,
    name: activeEarthSector.name,
  });

  // Matches FlightViewport.tsx Three.js convention: +X = East, -Z = North
  const localToGeo = (x: number, z: number): { lat: number; lng: number } => {
    const lat = activeEarthSector.lat - z / 111320;
    const cosLat = Math.max(0.15, Math.cos((activeEarthSector.lat * Math.PI) / 180));
    const lng = activeEarthSector.lon + x / (111320 * cosLat);
    return { lat, lng };
  };

  // Complete Overhead Railway Catenary Electrification System (STRICTLY when showCatenary === true!)
  // Contact wire locked at exact CATENARY_CONTACT_Y (4.95m) so raised pantographs physically connect to it!
  if (showCatenary) {
    const wireSegs =
      quality === 'low'
        ? Math.min(700, Math.max(240, Math.round(totalLengthM / 60)))
        : Math.min(1250, Math.max(420, Math.round(totalLengthM / 34)));

    const contactWireMat = new THREE.MeshStandardMaterial({
      color: '#cbd5e1',
      metalness: 0.92,
      roughness: 0.22,
    });
    const messengerWireMat = new THREE.MeshStandardMaterial({
      color: '#94a3b8',
      metalness: 0.85,
      roughness: 0.3,
    });
    const contactWire = buildOverheadWireMesh(
      (d, f) => sampleTrack(d, 'left', f),
      0,
      totalLengthM,
      wireSegs,
      CATENARY_CONTACT_Y,
      0.036,
      contactWireMat
    );
    const messengerWire = buildOverheadWireMesh(
      (d, f) => sampleTrack(d, 'left', f),
      0,
      totalLengthM,
      wireSegs,
      CATENARY_CONTACT_Y + 0.92,
      0.026,
      messengerWireMat
    );
    group.add(contactWire, messengerWire);

    // Steel Cantilever Gantry Masts + Registration Arms + Ceramic Insulators + Vertical Droppers
    const catSpacing = Math.max(44, Math.ceil(totalLengthM / 780));
    const catCount = Math.floor(totalLengthM / catSpacing);
    const catSteelMat = new THREE.MeshStandardMaterial({
      color: '#64748b',
      metalness: 0.78,
      roughness: 0.32,
    });
    const insulatorMat = new THREE.MeshStandardMaterial({
      color: '#7c2d12',
      metalness: 0.15,
      roughness: 0.28,
    });

    const mastInst = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.14, 0.19, 7.6, 8), catSteelMat, catCount);
    const upperStayInst = new THREE.InstancedMesh(new THREE.BoxGeometry(3.85, 0.09, 0.09), catSteelMat, catCount);
    const steadyArmInst = new THREE.InstancedMesh(new THREE.BoxGeometry(3.75, 0.075, 0.075), catSteelMat, catCount);
    const insulatorInst = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.11, 0.11, 0.36, 10), insulatorMat, catCount);
    const dropperInst = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.018, 0.018, 0.92, 5), contactWireMat, catCount * 2);

    let dropIdx = 0;
    for (let i = 0; i < catCount; i++) {
      const d = i * catSpacing + 14;
      const inTunnel = journey.features.some((f) => f.type === 'tunnel' && d >= f.startM - 10 && d <= f.endM + 10);
      sampleTrack(d, 'left', frame);
      const yaw = Math.atan2(frame.tangent.x, frame.tangent.z);

      if (inTunnel) {
        _dummy.scale.set(0, 0, 0);
        _dummy.updateMatrix();
        mastInst.setMatrixAt(i, _dummy.matrix);
        upperStayInst.setMatrixAt(i, _dummy.matrix);
        steadyArmInst.setMatrixAt(i, _dummy.matrix);
        insulatorInst.setMatrixAt(i, _dummy.matrix);
      } else {
        // Mast on outer track edge (-3.55m right)
        _dummy.position
          .copy(frame.position)
          .addScaledVector(frame.right, -3.55)
          .addScaledVector(frame.up, 3.8);
        _dummy.rotation.set(0, yaw, 0);
        _dummy.scale.set(1, 1, 1);
        _dummy.updateMatrix();
        mastInst.setMatrixAt(i, _dummy.matrix);

        // Angled upper cantilever arm holding messenger cable at y = CATENARY_CONTACT_Y + 0.92
        _dummy.position
          .copy(frame.position)
          .addScaledVector(frame.right, -1.78)
          .addScaledVector(frame.up, CATENARY_CONTACT_Y + 1.05);
        _dummy.rotation.set(0, yaw, 0.12);
        _dummy.scale.set(1, 1, 1);
        _dummy.updateMatrix();
        upperStayInst.setMatrixAt(i, _dummy.matrix);

        // Lower registration steady arm holding contact wire dead-center at x = 0, y = CATENARY_CONTACT_Y
        _dummy.position
          .copy(frame.position)
          .addScaledVector(frame.right, -1.75)
          .addScaledVector(frame.up, CATENARY_CONTACT_Y + 0.08);
        _dummy.rotation.set(0, yaw, -0.04);
        _dummy.scale.set(1, 1, 1);
        _dummy.updateMatrix();
        steadyArmInst.setMatrixAt(i, _dummy.matrix);

        // Brown ceramic tension insulator on mast bracket
        _dummy.position
          .copy(frame.position)
          .addScaledVector(frame.right, -3.15)
          .addScaledVector(frame.up, CATENARY_CONTACT_Y + 1.25);
        _dummy.rotation.set(0, yaw, Math.PI / 2);
        _dummy.scale.set(1, 1, 1);
        _dummy.updateMatrix();
        insulatorInst.setMatrixAt(i, _dummy.matrix);
      }

      // Vertical dropper wires linking messenger wire to contact wire
      for (const offsetFrac of [0.25, 0.75]) {
        const dd = Math.min(totalLengthM - 1, d + catSpacing * offsetFrac);
        sampleTrack(dd, 'left', frame);
        _dummy.position.copy(frame.position).addScaledVector(frame.up, CATENARY_CONTACT_Y + 0.46);
        _dummy.rotation.set(0, Math.atan2(frame.tangent.x, frame.tangent.z), 0);
        _dummy.scale.set(1, 1, 1);
        _dummy.updateMatrix();
        dropperInst.setMatrixAt(dropIdx++, _dummy.matrix);
      }
    }

    mastInst.instanceMatrix.needsUpdate = true;
    upperStayInst.instanceMatrix.needsUpdate = true;
    steadyArmInst.instanceMatrix.needsUpdate = true;
    insulatorInst.instanceMatrix.needsUpdate = true;
    dropperInst.count = dropIdx;
    dropperInst.instanceMatrix.needsUpdate = true;
    mastInst.computeBoundingSphere();
    upperStayInst.computeBoundingSphere();
    steadyArmInst.computeBoundingSphere();
    insulatorInst.computeBoundingSphere();
    dropperInst.computeBoundingSphere();
    group.add(mastInst, upperStayInst, steadyArmInst, insulatorInst, dropperInst);
  }

  // 6. Stations (Mapped 1:1 to exact real-world GPS coordinates along the spline!)
  for (const st of resolvedStations) {
    const stBranch: TrackBranch = st.branch ?? 'left';
    sampleTrack(st.distanceM, stBranch, frame);
    const branchLabel =
      st.branch === 'left'
        ? `LEFT BRANCH · ${split.leftLabel}`
        : st.branch === 'right'
        ? `RIGHT BRANCH · ${split.rightLabel}`
        : undefined;
    const stGroup = buildStation3D(
      st.name,
      journey.regionName,
      frame,
      st.platformLengthM,
      disposables,
      branchLabel
    );
    group.add(stGroup);
  }

  // 7. Tunnels & Grand Suspension Bridges along defined track features
  const tunnelRingMat = new THREE.MeshStandardMaterial({
    color: '#38bdf8',
    emissive: '#0ea5e9',
    emissiveIntensity: 2.4,
  });
  const tunnelShellMat = new THREE.MeshStandardMaterial({
    color: '#1e293b',
    roughness: 0.85,
    side: THREE.DoubleSide,
  });
  const bridgeAccentMat = new THREE.MeshStandardMaterial({
    color: journey.regionId === 'coastline' ? '#dc2626' : '#475569',
    metalness: 0.62,
    roughness: 0.32,
  });
  const cableMat = new THREE.MeshStandardMaterial({
    color: '#e2e8f0',
    metalness: 0.82,
    roughness: 0.22,
  });

  const portalMat = new THREE.MeshStandardMaterial({
    color: '#94a3b8',
    roughness: 0.78,
    metalness: 0.14,
  });
  const tunnelStripMat = new THREE.MeshStandardMaterial({
    color: '#fef9c3',
    emissive: '#fef08a',
    emissiveIntensity: 2.2,
  });

  const tunnelOuterRockMat = new THREE.MeshStandardMaterial({
    color: '#0b1120',
    roughness: 0.96,
    metalness: 0.04,
    side: THREE.DoubleSide,
  });
  const tunnelWalkwayMat = new THREE.MeshStandardMaterial({
    color: '#64748b',
    roughness: 0.78,
    metalness: 0.12,
  });

  for (const feat of journey.features) {
    if (feat.type === 'tunnel') {
      const tunnelLen = Math.max(40, feat.endM - feat.startM);
      const tubeSegs = Math.max(16, Math.min(180, Math.ceil(tunnelLen / 20)));

      // 1. Continuous Opaque Dark-Rock Mountain-Blocking Outer Bore + Ribbed Inner Concrete Tunnel Tube
      // Guarantees Mt. Fuji & Alpine mountain meshes NEVER clip or poke inside the tunnel!
      const outerTube = buildContinuousTunnelTube(
        (d, f) => sampleTrack(d, 'left', f),
        feat.startM,
        feat.endM,
        tubeSegs,
        10.4,
        tunnelOuterRockMat
      );
      const innerTube = buildContinuousTunnelTube(
        (d, f) => sampleTrack(d, 'left', f),
        feat.startM,
        feat.endM,
        tubeSegs,
        8.6,
        tunnelShellMat
      );
      group.add(outerTube, innerTube);

      // 2. Monumental Concrete Tunnel Portal Headwalls + Illuminated Name Plaque at Entry & Exit
      const portalSignTex = createTunnelPortalSignTexture(feat.label || 'MOUNTAIN TUNNEL');
      disposables.push(() => portalSignTex.dispose());
      const portalSignMat = new THREE.MeshBasicMaterial({ map: portalSignTex });

      for (const portalDist of [feat.startM, feat.endM]) {
        sampleTrack(portalDist, 'left', frame);
        const portal = new THREE.Group();
        portal.position.copy(frame.position);
        _mat4.makeBasis(frame.right, _worldUp, frame.tangent);
        portal.quaternion.setFromRotationMatrix(_mat4);

        const leftPier = new THREE.Mesh(new THREE.BoxGeometry(5.8, 17.5, 4.8), portalMat);
        leftPier.position.set(11.4, 7.6, 0);
        portal.add(leftPier);
        const rightPier = new THREE.Mesh(new THREE.BoxGeometry(5.8, 17.5, 4.8), portalMat);
        rightPier.position.set(-11.4, 7.6, 0);
        portal.add(rightPier);
        const lintel = new THREE.Mesh(new THREE.BoxGeometry(29.0, 6.2, 5.0), portalMat);
        lintel.position.set(0, 12.6, 0);
        portal.add(lintel);
        const portalStripe = new THREE.Mesh(new THREE.BoxGeometry(17.5, 0.35, 5.15), tunnelRingMat);
        portalStripe.position.set(0, 9.6, 0);
        portal.add(portalStripe);

        // Engraved illuminated tunnel name plaque facing approaching trains
        const plaqueFront = new THREE.Mesh(new THREE.PlaneGeometry(11.6, 2.7), portalSignMat);
        plaqueFront.position.set(0, 12.6, -2.56);
        plaqueFront.rotation.y = Math.PI;
        portal.add(plaqueFront);
        const plaqueBack = new THREE.Mesh(new THREE.PlaneGeometry(11.6, 2.7), portalSignMat);
        plaqueBack.position.set(0, 12.6, 2.56);
        portal.add(plaqueBack);

        group.add(portal);
      }

      // 3. Instanced Interior Structural Ribs, Warm LED Strips, Emergency Walkways & Rigid Overhead Busbar
      const segLen = Math.max(24, Math.ceil(tunnelLen / 280));
      const segCount = Math.max(2, Math.ceil(tunnelLen / segLen));
      const lightRingGeo = new THREE.TorusGeometry(8.15, 0.16, 6, 20, Math.PI);
      const ribInst = new THREE.InstancedMesh(lightRingGeo, tunnelRingMat, segCount);
      const stripInst = new THREE.InstancedMesh(
        new THREE.BoxGeometry(0.24, 0.16, segLen * 0.82),
        tunnelStripMat,
        segCount * 2
      );
      const walkInst = new THREE.InstancedMesh(
        new THREE.BoxGeometry(1.5, 0.65, segLen * 0.96),
        tunnelWalkwayMat,
        segCount * 2
      );

      let sIdx = 0;
      for (let s = 0; s < segCount; s++) {
        const d = Math.min(feat.endM - 2, feat.startM + s * segLen + segLen * 0.5);
        sampleTrack(d, 'left', frame);
        _mat4.makeBasis(frame.right, _worldUp, frame.tangent);
        _quat.setFromRotationMatrix(_mat4);

        _dummy.position.copy(frame.position).addScaledVector(_worldUp, 0.2);
        _dummy.quaternion.copy(_quat);
        _dummy.scale.set(1, 1, 1);
        _dummy.updateMatrix();
        ribInst.setMatrixAt(s, _dummy.matrix);

        for (const side of [-1, 1]) {
          _dummy.position
            .copy(frame.position)
            .addScaledVector(frame.right, side * 4.4)
            .addScaledVector(_worldUp, 6.75);
          _dummy.quaternion.copy(_quat);
          _dummy.scale.set(1, 1, 1);
          _dummy.updateMatrix();
          stripInst.setMatrixAt(sIdx, _dummy.matrix);

          // Raised concrete emergency evacuation walkway along both sides of tunnel
          _dummy.position
            .copy(frame.position)
            .addScaledVector(frame.right, side * 4.6)
            .addScaledVector(_worldUp, 0.45);
          _dummy.quaternion.copy(_quat);
          _dummy.scale.set(1, 1, 1);
          _dummy.updateMatrix();
          walkInst.setMatrixAt(sIdx, _dummy.matrix);
          sIdx++;
        }
      }
      ribInst.instanceMatrix.needsUpdate = true;
      stripInst.instanceMatrix.needsUpdate = true;
      walkInst.instanceMatrix.needsUpdate = true;
      ribInst.computeBoundingSphere();
      stripInst.computeBoundingSphere();
      walkInst.computeBoundingSphere();
      group.add(ribInst, stripInst, walkInst);
    } else if (feat.type === 'bridge') {
      const span = feat.endM - feat.startM;
      for (const frac of [0.24, 0.76]) {
        const td = feat.startM + span * frac;
        sampleTrack(td, 'left', frame);
        const towerGroup = new THREE.Group();
        towerGroup.position.copy(frame.position);
        towerGroup.rotation.y = Math.atan2(frame.tangent.x, frame.tangent.z);

        for (const side of [-1, 1]) {
          const leg = new THREE.Mesh(new THREE.BoxGeometry(2.8, 96, 3.4), bridgeAccentMat);
          leg.position.set(side * 9.0, 28, 0);
          towerGroup.add(leg);
        }
        const crossTop = new THREE.Mesh(new THREE.BoxGeometry(21, 3.6, 3.0), bridgeAccentMat);
        crossTop.position.set(0, 72, 0);
        towerGroup.add(crossTop);
        const crossMid = new THREE.Mesh(new THREE.BoxGeometry(21, 2.8, 2.5), bridgeAccentMat);
        crossMid.position.set(0, 40, 0);
        towerGroup.add(crossMid);

        for (let k = -5; k <= 5; k++) {
          if (k === 0) continue;
          const h = 58 - Math.abs(k) * 7.5;
          for (const side of [-1, 1]) {
            const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, h, 6), cableMat);
            cable.position.set(side * 8.6, h * 0.5, k * 24);
            towerGroup.add(cable);
          }
        }
        group.add(towerGroup);
      }
    }
  }

  // 8. Real Google Earth 3D provides all real-world buildings, mountains, trees, lakes & coastlines!
  const rand = seededRand(journey.totalLengthM + journey.name.length * 137);

  // 9. LIVING 3D HIGH-SPEED & HYPER-VELOCITY MAX-SPEED ANIMATIONS
  // A) Dense 3D Aerodynamic Slipstream & Hyper-Velocity Warp Ribbons
  const streakCount = quality === 'low' ? 110 : quality === 'medium' ? 180 : 260;
  const streakGeo = new THREE.BoxGeometry(0.065, 0.065, 1.0);
  const streakMat = new THREE.MeshBasicMaterial({
    color: '#7dd3fc',
    transparent: true,
    opacity: 0.65,
    depthWrite: false,
  });
  const streakInst = new THREE.InstancedMesh(streakGeo, streakMat, streakCount);
  streakInst.frustumCulled = false;
  const streakMeta = Array.from({ length: streakCount }, () => ({
    angle: rand() * Math.PI * 2,
    radius: 3.1 + rand() * 14.5,
    zOffset: -24 + rand() * 140,
    speedMult: 0.85 + rand() * 0.8,
  }));
  group.add(streakInst);

  // B) Hyper-Velocity 3D Mach Shockwave Vortex Rings (activates dramatically near & at MAX SPEED!)
  const ringCount = 6;
  const machRingGeo = new THREE.TorusGeometry(3.8, 0.09, 8, 28);
  const machRingMat = new THREE.MeshBasicMaterial({
    color: '#a5f3fc',
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const machRings: Array<{ mesh: THREE.Mesh; phase: number }> = [];
  for (let i = 0; i < ringCount; i++) {
    const m = new THREE.Mesh(machRingGeo, machRingMat);
    m.frustumCulled = false;
    m.visible = false;
    group.add(m);
    machRings.push({ mesh: m, phase: i / ringCount });
  }

  // C) Superconducting Guideway Electromagnetic Flux Chevrons racing ahead on active branch!
  const pulseCount = 28;
  const pulseGeo = new THREE.BoxGeometry(2.8, 0.1, 2.4);
  const pulseMat = new THREE.MeshBasicMaterial({
    color: '#00f0ff',
    transparent: true,
    opacity: 0.78,
    depthWrite: false,
  });
  const pulseInst = new THREE.InstancedMesh(pulseGeo, pulseMat, pulseCount);
  pulseInst.frustumCulled = false;
  group.add(pulseInst);

  // D) REAL Multi-Car Articulated AI Maglev & Transit Trains gliding on the parallel track!
  const aiLiveries = [
    { body: '#f8fafc', stripe: '#0b4784', accent: '#14b8a6', glow: '#2dd4bf', roof: '#e2e8f0' }, // 2 Line Sound Transit S700
    { body: '#f8fafc', stripe: '#0c2340', accent: '#0069aa', glow: '#38bdf8', roof: '#e2e8f0' }, // TriMet Portland MAX Type 6
    { body: '#071124', stripe: '#0891b2', accent: '#00f0ff', glow: '#22d3ee', roof: '#0f172a' }, // Maglev Titan
    { body: '#e2e8f0', stripe: '#1d4ed8', accent: '#38bdf8', glow: '#38bdf8', roof: '#94a3b8' }, // Maglev Express
    { body: '#111827', stripe: '#d97706', accent: '#fbbf24', glow: '#fde047', roof: '#1c1917' }, // Maglev Hyperion
    { body: '#cbd5e1', stripe: '#ee352e', accent: '#ee352e', glow: '#f87171', roof: '#64748b' }, // NYC Subway R211
    { body: '#f4f6f9', stripe: '#15803d', accent: '#22c55e', glow: '#4ade80', roof: '#e2e8f0' }, // 1 Line Sound Transit S700
  ];

  // Shared smooth curved-corner roof geometry for all AI trains (NO boxy roofs, NO semicircles!)
  const aiRoofShape = new THREE.Shape();
  aiRoofShape.moveTo(-1.69, 0);
  aiRoofShape.quadraticCurveTo(-1.66, 0.34, -1.24, 0.42);
  aiRoofShape.lineTo(1.24, 0.42);
  aiRoofShape.quadraticCurveTo(1.66, 0.34, 1.69, 0);
  aiRoofShape.closePath();
  const aiCurvedRoofGeo = new THREE.ExtrudeGeometry(aiRoofShape, {
    depth: 17.5,
    bevelEnabled: false,
    curveSegments: 10,
  });
  aiCurvedRoofGeo.translate(0, 0, -8.75);

  const aiWinMat = new THREE.MeshPhysicalMaterial({
    color: '#0f172a',
    metalness: 0.35,
    roughness: 0.08,
    clearcoat: 1.0,
  });
  const aiBellowMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.85 });
  const aiBogieMat = new THREE.MeshStandardMaterial({ color: '#0f172a', metalness: 0.55, roughness: 0.45 });
  const aiHeadMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    emissive: '#fef08a',
    emissiveIntensity: 2.8,
  });
  const aiTailMat = new THREE.MeshStandardMaterial({
    color: '#ef4444',
    emissive: '#dc2626',
    emissiveIntensity: 2.4,
  });

  const buildRealAiMaglevConsist = (livery: (typeof aiLiveries)[number]): THREE.Group => {
    const tg = new THREE.Group();
    const bodyMat = new THREE.MeshPhysicalMaterial({
      color: livery.body,
      metalness: 0.42,
      roughness: 0.16,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
    });
    const stripeMat = new THREE.MeshStandardMaterial({
      color: livery.stripe,
      metalness: 0.32,
      roughness: 0.25,
    });
    const accentGlowMat = new THREE.MeshStandardMaterial({
      color: livery.accent,
      emissive: livery.glow,
      emissiveIntensity: 1.25,
    });
    const roofMat = new THREE.MeshPhysicalMaterial({
      color: livery.roof,
      metalness: 0.45,
      roughness: 0.25,
      clearcoat: 0.85,
    });

    const carCount = 4;
    const carLen = 17.5;
    const gap = 0.7;
    const totalSpan = carCount * carLen + (carCount - 1) * gap;

    for (let c = 0; c < carCount; c++) {
      const cz = -totalSpan * 0.5 + carLen * 0.5 + c * (carLen + gap);
      const car = new THREE.Group();
      car.position.z = cz;

      // Sculpted lower skirt + main upper fuselage + smooth curved roof crown
      const lowerSkirt = new THREE.Mesh(new THREE.BoxGeometry(3.26, 0.72, carLen), aiBogieMat);
      lowerSkirt.position.y = 0.62;
      car.add(lowerSkirt);

      const hull = new THREE.Mesh(new THREE.BoxGeometry(3.38, 2.25, carLen), bodyMat);
      hull.position.y = 2.02;
      car.add(hull);

      const roof = new THREE.Mesh(aiCurvedRoofGeo, roofMat);
      roof.position.y = 3.12;
      car.add(roof);

      // Low-profile chamfered rooftop HVAC shrouds
      for (const hz of [-4.2, 4.2]) {
        const hvac = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.2, 3.1), aiBellowMat);
        hvac.position.set(0, 3.6, hz);
        car.add(hvac);
      }

      // Livery stripe + levitation LED strip + dark panoramic flush window band
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(3.43, 0.38, carLen + 0.04), stripeMat);
      stripe.position.y = 1.25;
      car.add(stripe);

      const levGlow = new THREE.Mesh(new THREE.BoxGeometry(3.32, 0.1, carLen - 0.6), accentGlowMat);
      levGlow.position.y = 0.34;
      car.add(levGlow);

      const winBand = new THREE.Mesh(new THREE.BoxGeometry(3.42, 0.96, carLen - 1.4), aiWinMat);
      winBand.position.y = 2.25;
      car.add(winBand);

      // Articulated accordion gangway bellows connecting cars
      if (c < carCount - 1) {
        const bellow = new THREE.Mesh(new THREE.BoxGeometry(2.65, 2.35, gap + 0.24), aiBellowMat);
        bellow.position.set(0, 1.95, carLen * 0.5 + gap * 0.5);
        car.add(bellow);
      }

      // Aerodynamic streamlined tapered nose & tail cones on end cars
      if (c === 0 || c === carCount - 1) {
        const dir = c === 0 ? -1 : 1;
        const nose = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 1.62, 4.6, 14), bodyMat);
        nose.rotation.x = dir * (Math.PI / 2);
        nose.scale.set(1.04, 1.0, 0.88);
        nose.position.set(0, 1.68, dir * (carLen * 0.5 + 2.1));
        car.add(nose);

        const windshield = new THREE.Mesh(new THREE.BoxGeometry(2.45, 0.85, 2.3), aiWinMat);
        windshield.position.set(0, 2.32, dir * (carLen * 0.5 + 1.1));
        windshield.rotation.x = dir * 0.42;
        car.add(windshield);

        // Twin LED Headlights (front = -Z) or Ruby Tail Lights (rear = +Z)
        const lampMat = c === 0 ? aiHeadMat : aiTailMat;
        for (const lx of [-0.88, 0.88]) {
          const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.22, 0.18), lampMat);
          lamp.position.set(lx, 1.25, dir * (carLen * 0.5 + 4.15));
          car.add(lamp);
        }
      }

      tg.add(car);
    }
    return tg;
  };

  const oncomingTrains: Array<{
    mesh: THREE.Group;
    distM: number;
    speedMps: number;
    direction: -1 | 1;
    lateralOffset: number;
  }> = [];
  for (let i = 0; i < 6; i++) {
    const livery = aiLiveries[i % aiLiveries.length];
    const tg = buildRealAiMaglevConsist(livery);
    const direction: -1 | 1 = i < 4 ? -1 : 1;
    // Flip mesh 180 deg when travelling in +Z direction so headlights face forward
    if (direction === 1) {
      tg.children.forEach((ch) => {
        ch.rotation.y = Math.PI;
        ch.position.z = -ch.position.z;
      });
    }
    group.add(tg);
    oncomingTrains.push({
      mesh: tg,
      distM: ((i + 0.5) / 6) * Math.max(800, totalLengthM - 120),
      speedMps: direction === -1 ? 72 + (i % 3) * 26 : 58 + (i % 2) * 22,
      direction,
      lateralOffset: direction === -1 ? -14.2 : 14.2,
    });
  }

  // Google Earth 3D provides real sky, terrain & roads (zero fake box cars or box clouds)

  const isDistanceInTunnel = (distM: number) =>
    journey.features.some((f) => f.type === 'tunnel' && distM >= f.startM && distM <= f.endM);

  const isDistanceOnBridge = (distM: number) =>
    journey.features.some(
      (f) => (f.type === 'bridge' || f.type === 'viaduct') && distM >= f.startM && distM <= f.endM
    );

  const getSpeedLimitAt = (distM: number) => {
    for (const z of journey.speedZones) {
      if (distM >= z.startM && distM <= z.endM) return z.limitKmh;
    }
    return journey.maxTrackLimitKmh;
  };

  const _tempFrame: TrackFrame = {
    position: new THREE.Vector3(),
    tangent: new THREE.Vector3(),
    up: new THREE.Vector3(),
    right: new THREE.Vector3(),
    bankRad: 0,
    grade: 0,
  };

  const updateAnimations = (
    dt: number,
    elapsed: number,
    trainDistM: number,
    trainSpeedKmh: number,
    maxTrainSpeedKmh: number,
    selectedBranch: TrackBranch,
    trainFrame: TrackFrame,
    speedEffectsEnabled: boolean,
    shiftBoostFx = 0,
    fxIntensityScale = 1.0
  ) => {
    const visualSpeedMps = Math.min(trainSpeedKmh / 3.6, 480);
    const isWarp = trainSpeedKmh > 600;
    const speedRatio =
      maxTrainSpeedKmh > 10000
        ? THREE.MathUtils.clamp(Math.log10(Math.max(1, trainSpeedKmh)) / Math.log10(maxTrainSpeedKmh), 0, 1.05)
        : THREE.MathUtils.clamp(trainSpeedKmh / Math.max(120, maxTrainSpeedKmh), 0, 1.05);
    const baseSpeedFactor = THREE.MathUtils.clamp((Math.min(trainSpeedKmh, 2000) - 40) / 360, 0, 1.65);
    const speedFactor = Math.max(baseSpeedFactor, shiftBoostFx * 1.45) * fxIntensityScale;
    const baseHyperFactor = isWarp
      ? THREE.MathUtils.clamp(0.45 + Math.log10(Math.max(1, trainSpeedKmh / 500)) * 0.14, 0.45, 1.35)
      : THREE.MathUtils.clamp((speedRatio - 0.82) / 0.18, 0, 1);
    const hyperFactor = Math.max(baseHyperFactor, shiftBoostFx * 1.15) * fxIntensityScale;

    // 1. 3D Slipstream & Hyper-Velocity Warp Ribbons (scaled cleanly for scenic Roller Coaster views or disabled completely)
    streakMat.opacity =
      speedEffectsEnabled && fxIntensityScale > 0.01
        ? Math.min(0.92, (speedFactor * 0.62 + hyperFactor * 0.35) * Math.min(1, fxIntensityScale + 0.15))
        : 0;
    streakMat.color.set(shiftBoostFx > 0.12 ? '#22d3ee' : isWarp ? '#2dd4bf' : hyperFactor > 0.35 ? '#e0f2fe' : '#7dd3fc');
    if (speedEffectsEnabled && fxIntensityScale > 0.01 && speedFactor > 0.01) {
      _fwdVec.copy(trainFrame.tangent);
      _rightVec.copy(trainFrame.right);
      _upVec.copy(trainFrame.up);
      _mat4.makeBasis(_rightVec, _upVec, _fwdVec);
      _quat.setFromRotationMatrix(_mat4);

      const streakLen = 3.0 + speedFactor * 20 + hyperFactor * 28;
      const streakThick = (0.75 + hyperFactor * 0.65) * Math.max(0.45, fxIntensityScale);
      for (let i = 0; i < streakCount; i++) {
        const s = streakMeta[i];
        s.zOffset -= (visualSpeedMps * (1.55 + hyperFactor * 1.1) + 26) * s.speedMult * dt;
        if (s.zOffset < -34) {
          s.zOffset = 105 + (i % 19) * 2.4;
        }
        const radPull = s.radius * (1 - hyperFactor * 0.18);
        const ox = Math.cos(s.angle) * radPull;
        const oy = Math.sin(s.angle) * radPull * 0.52 + 2.3;
        _dummy.position
          .copy(trainFrame.position)
          .addScaledVector(_fwdVec, s.zOffset)
          .addScaledVector(_rightVec, ox)
          .addScaledVector(_upVec, oy);
        _dummy.quaternion.copy(_quat);
        _dummy.scale.set(streakThick, streakThick, streakLen);
        _dummy.updateMatrix();
        streakInst.setMatrixAt(i, _dummy.matrix);
      }
      streakInst.instanceMatrix.needsUpdate = true;
    } else {
      for (let i = 0; i < streakCount; i++) {
        _dummy.scale.set(0, 0, 0);
        _dummy.updateMatrix();
        streakInst.setMatrixAt(i, _dummy.matrix);
      }
      streakInst.instanceMatrix.needsUpdate = true;
    }

    // 2. Hyper-Velocity Mach Shockwave Rings pulsing past the train at max speed!
    if (speedEffectsEnabled && fxIntensityScale > 0.01 && hyperFactor > 0.04) {
      machRingMat.opacity = hyperFactor * 0.42 * fxIntensityScale;
      _mat4.makeBasis(trainFrame.right, trainFrame.up, trainFrame.tangent);
      _quat.setFromRotationMatrix(_mat4);
      for (let i = 0; i < machRings.length; i++) {
        const r = machRings[i];
        r.phase = (r.phase + dt * (1.8 + hyperFactor * 2.2)) % 1;
        const zOff = 24 - r.phase * 64;
        const scale = 0.82 + r.phase * (1.15 + hyperFactor * 0.6);
        r.mesh.visible = true;
        r.mesh.position
          .copy(trainFrame.position)
          .addScaledVector(trainFrame.tangent, zOff)
          .addScaledVector(trainFrame.up, 2.2);
        r.mesh.quaternion.copy(_quat);
        r.mesh.scale.set(scale, scale * 0.72, 1);
      }
    } else {
      for (let i = 0; i < machRings.length; i++) {
        machRings[i].mesh.visible = false;
      }
    }

    // 3. Superconducting Propulsion Pulses racing on the active selected branch guideway
    const phase = (elapsed * (20 + visualSpeedMps * (1.5 + hyperFactor * 0.9))) % 14;
    pulseMat.color.set(isWarp ? '#5eead4' : hyperFactor > 0.4 ? '#ffffff' : '#00f0ff');
    pulseMat.opacity = 0.55 + Math.min(0.42, hyperFactor * 0.4);
    for (let i = 0; i < pulseCount; i++) {
      const d = trainDistM - 28 + i * 14 - phase;
      const wrappedD = journey.isInfinite ? ((d % totalLengthM) + totalLengthM) % totalLengthM : d;
      if (!journey.isInfinite && (d < 0 || d > totalLengthM - 1)) {
        _dummy.scale.set(0, 0, 0);
      } else {
        sampleTrack(wrappedD, selectedBranch, _tempFrame);
        _dummy.position.copy(_tempFrame.position).addScaledVector(_tempFrame.up, 0.16);
        _mat4.makeBasis(_tempFrame.right, _tempFrame.up, _tempFrame.tangent);
        _dummy.quaternion.setFromRotationMatrix(_mat4);
        _dummy.scale.set(1, 1, 0.85 + speedFactor * 3.0 + hyperFactor * 2.6);
      }
      _dummy.updateMatrix();
      pulseInst.setMatrixAt(i, _dummy.matrix);
    }
    pulseInst.instanceMatrix.needsUpdate = true;

    // 4. Live Multi-Car AI Maglev & Transit Trains gliding past along the entire parallel corridor!
    const aiTrackMax = Math.max(600, totalLengthM - 60);
    for (const ai of oncomingTrains) {
      ai.distM += ai.direction * ai.speedMps * dt;
      if (ai.distM < 40) ai.distM = aiTrackMax;
      if (ai.distM > aiTrackMax) ai.distM = 40;
      sampleTrack(ai.distM, 'left', _tempFrame);
      ai.mesh.position
        .copy(_tempFrame.position)
        .addScaledVector(_tempFrame.right, ai.lateralOffset)
        .addScaledVector(_tempFrame.up, 0.25);
      _mat4.makeBasis(_tempFrame.right, _tempFrame.up, _tempFrame.tangent);
      ai.mesh.quaternion.setFromRotationMatrix(_mat4);
    }

  };

  const dispose = () => {
    disposables.forEach((fn) => fn());
    group.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.InstancedMesh) {
        obj.geometry.dispose();
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        mats.forEach((m) => m.dispose());
      }
    });
  };

  return {
    group,
    totalLengthM,
    baseMslDatumM,
    resolvedStations,
    sampleTrack,
    updateAnimations,
    isDistanceInTunnel,
    isDistanceOnBridge,
    getSpeedLimitAt,
    advanceInfiniteEarthSector,
    getActiveEarthOrigin,
    localToGeo,
    initialEarthSectorName: initialEarthSector.name,
    dispose,
  };
}
