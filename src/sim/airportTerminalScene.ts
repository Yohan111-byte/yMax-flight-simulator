import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  AircraftId,
  AirportData,
  AirportZoneId,
  LiveryConfig,
  WeatherState,
} from '../types/flight';
import { LIVERIES } from '../data/liveries';
import { AIRCRAFT_FLEET } from '../data/worldData';
import { resolveCoreAircraftId } from '../data/extraAircraft';
import {
  TERMINAL_GATE_SPACING,
  TerminalGateConfig,
} from '../data/terminalGates';
import {
  AirportPassengerSimulation,
  TerminalObstacleBox,
  TerminalSeatSpot,
} from './passengerAI';
import {
  createAirlineLogoTailTexture,
  createParkedAirlinerFuselageTexture,
} from './airlineTailLogo';

export interface TerminalFlightBoardRow {
  flightNumber: string;
  airline: string;
  destination: string;
  destinationIcao: string;
  gate: string;
  time: string;
  status: 'ON TIME' | 'CHECK-IN' | 'BOARDING' | 'FINAL CALL' | 'ARRIVED';
  liveryId?: LiveryConfig['id'];
  aircraftId?: AircraftId;
  isPlayerFlight?: boolean;
}

export interface TerminalInteractionPrompt {
  id:
    | 'board-aircraft'
    | 'fids-board'
    | 'checkin-desk'
    | 'security-lane'
    | 'bistro'
    | 'duty-free'
    | 'baggage-claim'
    | 'sit-chair'
    | 'stand-chair';
  label: string;
  sublabel: string;
  keyHint: string;
  primary?: boolean;
  gateConfig?: TerminalGateConfig;
}

interface StaffNpcAnim {
  head: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  phase: number;
}

const TERMINAL_HALF_W = 290; // 580m wide international concourse for all 35 gates!
const TERMINAL_NORTH_Z = -24;
const TERMINAL_SOUTH_Z = 26;

function createTerrazzoFloorTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#dde3ea';
  ctx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 2200; i++) {
    const x = (i * 97 + (i % 7) * 31) % 512;
    const y = (i * 151 + (i % 11) * 19) % 512;
    const r = 1 + (i % 3);
    ctx.fillStyle =
      i % 4 === 0
        ? 'rgba(148,163,184,0.28)'
        : i % 4 === 1
        ? 'rgba(255,255,255,0.45)'
        : i % 4 === 2
        ? 'rgba(100,116,139,0.18)'
        : 'rgba(203,213,225,0.35)';
    ctx.fillRect(x, y, r, r);
  }

  ctx.strokeStyle = 'rgba(100, 116, 139, 0.24)';
  ctx.lineWidth = 2;
  for (let p = 0; p <= 512; p += 128) {
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, 512);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(512, p);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(145, 16);
  tex.anisotropy = 8;
  return tex;
}

function createDirectionalSignTexture(
  title: string,
  subtitle: string,
  accentHex = '#f59e0b',
  bgHex = '#0f172a'
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 512, 128);
  ctx.fillStyle = accentHex;
  ctx.fillRect(0, 0, 512, 10);

  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 30px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, 256, 52);

  ctx.fillStyle = '#cbd5e1';
  ctx.font = '600 18px sans-serif';
  ctx.fillText(subtitle, 256, 94);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function createGateScreenTexture(
  gate: TerminalGateConfig,
  isBoarding: boolean
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 320;
  const ctx = canvas.getContext('2d')!;

  const liv = LIVERIES[gate.liveryId] || LIVERIES['southeast-air'];
  ctx.fillStyle = '#070d19';
  ctx.fillRect(0, 0, 256, 320);

  ctx.fillStyle = liv.tailPrimary || '#0284c7';
  ctx.fillRect(0, 0, 256, 74);

  ctx.fillStyle = liv.tailTextColor || '#ffffff';
  ctx.textAlign = 'center';
  ctx.font = 'bold 34px sans-serif';
  ctx.fillText(`GATE ${gate.gate}`, 128, 36);
  ctx.font = 'bold 13px monospace';
  ctx.fillText(gate.airline.toUpperCase(), 128, 60);

  ctx.fillStyle = '#94a3b8';
  ctx.font = 'bold 11px monospace';
  ctx.fillText('FLIGHT · AIRCRAFT', 128, 98);

  ctx.fillStyle = '#38bdf8';
  ctx.font = 'bold 28px monospace';
  ctx.fillText(gate.flightNumber, 128, 128);

  ctx.fillStyle = '#cbd5e1';
  ctx.font = '600 13px monospace';
  const acLabel = (AIRCRAFT_FLEET[gate.aircraftId]?.name || 'BOEING 737-800ER').toUpperCase();
  ctx.fillText(acLabel.slice(0, 22), 128, 150);

  ctx.fillStyle = '#94a3b8';
  ctx.font = 'bold 11px monospace';
  ctx.fillText('DESTINATION', 128, 178);

  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 18px sans-serif';
  const shortDest =
    gate.destination.length > 18 ? gate.destination.slice(0, 17) + '…' : gate.destination;
  ctx.fillText(shortDest, 128, 202);
  ctx.fillStyle = '#fbbf24';
  ctx.font = 'bold 14px monospace';
  ctx.fillText(`${gate.destinationIcao}  ·  ${gate.time}`, 128, 224);

  const badgeCol =
    isBoarding || gate.status === 'BOARDING' || gate.status === 'FINAL CALL'
      ? '#16a34a'
      : gate.status === 'CHECK-IN'
      ? '#0284c7'
      : '#334155';
  ctx.fillStyle = badgeCol;
  ctx.fillRect(22, 244, 212, 42);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 17px monospace';
  ctx.fillText(isBoarding ? 'NOW BOARDING' : gate.status, 128, 270);

  ctx.fillStyle = '#94a3b8';
  ctx.font = '600 11px sans-serif';
  ctx.fillText('Press [E] to Board Flight', 128, 304);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function drawFidsCanvas(
  ctx: CanvasRenderingContext2D,
  mode: 'DEPARTURES' | 'ARRIVALS',
  airport: AirportData,
  rows: TerminalFlightBoardRow[]
) {
  const W = 1024;
  const H = 512;
  ctx.fillStyle = '#070c16';
  ctx.fillRect(0, 0, W, H);

  ctx.fillStyle = mode === 'DEPARTURES' ? '#0ea5e9' : '#10b981';
  ctx.fillRect(0, 0, W, 62);
  ctx.fillStyle = '#020617';
  ctx.font = 'bold 28px sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(
    `${mode}  ·  ${airport.icao} INTERNATIONAL · 35 GATES (A1–C11)`,
    24,
    32
  );

  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 62, W, 38);
  ctx.fillStyle = '#94a3b8';
  ctx.font = 'bold 16px monospace';
  ctx.fillText('TIME', 24, 82);
  ctx.fillText('FLIGHT', 115, 82);
  ctx.fillText('AIRLINE', 235, 82);
  ctx.fillText(mode === 'DEPARTURES' ? 'DESTINATION' : 'ORIGIN', 415, 82);
  ctx.fillText('GATE', 735, 82);
  ctx.fillText('STATUS', 835, 82);

  rows.slice(0, 8).forEach((row, idx) => {
    const y = 104 + idx * 50;
    ctx.fillStyle = row.isPlayerFlight
      ? 'rgba(14, 165, 233, 0.22)'
      : idx % 2 === 0
      ? '#0b1220'
      : '#0f172a';
    ctx.fillRect(12, y, W - 24, 44);

    if (row.isPlayerFlight) {
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2;
      ctx.strokeRect(12, y, W - 24, 44);
    }

    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 19px monospace';
    ctx.fillText(row.time, 24, y + 23);

    ctx.fillStyle = '#38bdf8';
    ctx.fillText(row.flightNumber, 115, y + 23);

    ctx.fillStyle = '#cbd5e1';
    ctx.font = '600 17px sans-serif';
    ctx.fillText(row.airline.slice(0, 15), 235, y + 23);

    ctx.fillStyle = '#f8fafc';
    ctx.font = '600 19px sans-serif';
    ctx.fillText(`${row.destination.slice(0, 18)} (${row.destinationIcao})`, 415, y + 23);

    ctx.fillStyle = '#fbbf24';
    ctx.font = 'bold 20px monospace';
    ctx.fillText(row.gate, 735, y + 23);

    const statusColor =
      row.status === 'BOARDING' || row.status === 'FINAL CALL'
        ? '#22c55e'
        : row.status === 'CHECK-IN'
        ? '#38bdf8'
        : '#94a3b8';
    ctx.fillStyle = statusColor;
    ctx.font = 'bold 18px monospace';
    ctx.fillText(row.status, 835, y + 23);
  });
}

/**
 * Mega 35-Gate International Airport Terminal 3D World.
 *
 * Features:
 * - 580m-wide international concourse spanning Concourse A (A1–A12), Concourse B (B1–B12),
 *   and Concourse C (C1–C11) = 35 unique interactive gates!
 * - 35 real multi-part parked commercial airliners outside the monumental panoramic glass wall
 *   (all 22 airlines, B737-800 / A320 / double-deck 4-engine A380 widebodies, blinking beacons)
 * - Overhead illuminated wayfinding banners pointing clearly to all 35 gates
 * - Interactive Terminal Chairs (140+ lounge seats — walk up & press [E] to sit, look around, stand up)
 * - AeroRoast Bistro & Café + Duty Free Travel Boutique with articulated staff NPCs, 3D POS cash
 *   registers, displayed products, customer NPCs, and interactive purchasing
 * - High-speed Airport Moving Walkways (Travelators) along Concourses A & C
 */
export class AirportTerminalWorld {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private envRT: THREE.WebGLRenderTarget;
  private isSoftwareGl: boolean;

  private passengerSim: AirportPassengerSimulation | null = null;
  private gates: TerminalGateConfig[];
  private seats: TerminalSeatSpot[] = [];
  private obstacles: TerminalObstacleBox[] = [];
  private baggageSuitcases: Array<{ mesh: THREE.Group; angle: number }> = [];
  private beaconMeshes: Array<{ mesh: THREE.Mesh; offset: number }> = [];
  private staffNpcs: StaffNpcAnim[] = [];

  // Dynamic FIDS canvases
  private depFidsCtx: CanvasRenderingContext2D;
  private depFidsTex: THREE.CanvasTexture;
  private arrFidsCtx: CanvasRenderingContext2D;
  private arrFidsTex: THREE.CanvasTexture;

  // Player first-person & chair-sitting state
  private playerX = 0;
  private playerZ = 21.2;
  private playerYaw = 0; // Facing North (-Z)
  private playerPitch = -0.02;
  private currentEyeY = 1.66;
  private walkBobPhase = 0;
  private seatedChair: TerminalSeatSpot | null = null;
  private preSitPos = { x: 0, z: -12 };

  private keys = new Set<string>();
  private touchMove = { x: 0, y: 0 };
  private dragging = false;
  private lastPtrX = 0;
  private lastPtrY = 0;

  private boardingReady = false;
  private activeFlightNumber = 'YMX247';
  private activeDestinationLabel = 'London Heathrow';
  private activeGate = 'B6';

  private lastPromptSig = '';
  private lastZone: AirportZoneId = 'checkin';
  private posSampleAccum = 0;
  private elapsedSec = 0;
  private disposed = false;
  private frameId = 0;
  private lastTimeMs = performance.now();

  private onZoneChange: (zone: AirportZoneId) => void;
  private onPromptChange: (prompt: TerminalInteractionPrompt | null) => void;
  private onInteract: (prompt: TerminalInteractionPrompt) => void;
  private onPositionUpdate: (x: number, z: number, yaw: number) => void;

  private currentPrompt: TerminalInteractionPrompt | null = null;
  private texturesToDispose: THREE.Texture[] = [];
  private resizeObserver: ResizeObserver | null = null;
  private atcRadarDish: THREE.Object3D | null = null;
  private parkedPropHubs: THREE.Object3D[] = [];
  private runwayTrafficPlane: THREE.Group | null = null;
  private runwayTrafficCycleSec = 0;

  constructor(
    container: HTMLElement,
    airport: AirportData,
    livery: LiveryConfig,
    gates: TerminalGateConfig[],
    callbacks: {
      onZoneChange: (zone: AirportZoneId) => void;
      onPromptChange: (prompt: TerminalInteractionPrompt | null) => void;
      onInteract: (prompt: TerminalInteractionPrompt) => void;
      onPositionUpdate: (x: number, z: number, yaw: number) => void;
    }
  ) {
    this.container = container;
    this.gates = gates;
    this.onZoneChange = callbacks.onZoneChange;
    this.onPromptChange = callbacks.onPromptChange;
    this.onInteract = callbacks.onInteract;
    this.onPositionUpdate = callbacks.onPositionUpdate;

    this.isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas');
        const gl = probe.getContext('webgl2');
        if (!gl) return true;
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        const gpu = String(gl.getParameter(param));
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    const initW = Math.max(1, container.clientWidth || window.innerWidth);
    const initH = Math.max(1, container.clientHeight || window.innerHeight);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(initW, initH);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x9ecae8);
    this.scene.fog = new THREE.FogExp2(0xcde3f5, 0.00145);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.envRT.texture;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(64, initW / initH, 0.12, 1100);
    this.camera.position.set(this.playerX, 1.66, this.playerZ);
    this.camera.rotation.order = 'YXZ';
    this.camera.rotation.y = this.playerYaw;
    this.camera.rotation.x = this.playerPitch;

    // Dynamic FIDS canvases
    const depCanvas = document.createElement('canvas');
    depCanvas.width = 1024;
    depCanvas.height = 512;
    this.depFidsCtx = depCanvas.getContext('2d')!;
    this.depFidsTex = new THREE.CanvasTexture(depCanvas);
    this.depFidsTex.colorSpace = THREE.SRGBColorSpace;
    this.depFidsTex.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
    this.texturesToDispose.push(this.depFidsTex);

    const arrCanvas = document.createElement('canvas');
    arrCanvas.width = 1024;
    arrCanvas.height = 512;
    this.arrFidsCtx = arrCanvas.getContext('2d')!;
    this.arrFidsTex = new THREE.CanvasTexture(arrCanvas);
    this.arrFidsTex.colorSpace = THREE.SRGBColorSpace;
    this.arrFidsTex.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
    this.texturesToDispose.push(this.arrFidsTex);

    this.setupLighting();
    this.buildAirfieldExteriorAnd35Planes();
    this.buildMega35GateTerminal(airport, livery);

    const primaryGate = this.gates.find((g) => g.isPlayerFlight) || this.gates[17];
    this.activeGate = primaryGate?.gate || 'B6';

    this.passengerSim = new AirportPassengerSimulation(
      this.seats,
      this.obstacles,
      primaryGate?.x ?? 0
    );
    this.scene.add(this.passengerSim.group);

    this.updateFlightBoards(
      airport,
      this.gates.map((g) => ({
        flightNumber: g.flightNumber,
        airline: g.airline,
        destination: g.destination,
        destinationIcao: g.destinationIcao,
        gate: g.gate,
        time: g.time,
        status: g.status,
        liveryId: g.liveryId,
        aircraftId: g.aircraftId,
        isPlayerFlight: g.isPlayerFlight,
      })),
      primaryGate?.flightNumber || 'YMX247',
      primaryGate?.airline || livery.airline,
      primaryGate?.destination || 'London Heathrow',
      primaryGate?.gate || 'B6',
      false
    );

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.bindEvents();
    this.renderer.render(this.scene, this.camera);
    this.frameId = requestAnimationFrame(this.tick);
  }

  private setupLighting() {
    const hemi = new THREE.HemisphereLight(0xdbeafe, 0xcbd5e1, 1.25);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xfff4df, 2.0);
    sun.position.set(45, 65, -75);
    if (!this.isSoftwareGl) {
      sun.castShadow = true;
      sun.shadow.mapSize.set(2048, 2048);
      sun.shadow.camera.left = -90;
      sun.shadow.camera.right = 90;
      sun.shadow.camera.top = 55;
      sun.shadow.camera.bottom = -55;
      sun.shadow.camera.near = 10;
      sun.shadow.camera.far = 220;
      sun.shadow.bias = -0.0004;
      sun.shadow.normalBias = 0.02;
    }
    this.scene.add(sun);

    // Architectural fill lights along Central Plaza & Wings (kept modest for smooth GPU/software perf)
    const lightPositions: Array<[number, number, number, number]> = [
      [-18, 9.2, 12, 0xfff5e4],
      [18, 9.2, 12, 0xfff5e4],
      [-22, 8.8, -6, 0xfff2dc],
      [22, 8.8, -6, 0xeef6ff],
      [0, 9.2, -14, 0xeef6ff],
    ];
    for (const [lx, ly, lz, col] of lightPositions) {
      const pl = new THREE.PointLight(col, 24, 48, 1.6);
      pl.position.set(lx, ly, lz);
      this.scene.add(pl);
    }
  }

  /**
   * Builds the massive exterior international airfield + 35 distinct parked commercial airliners
   * outside the 580m panoramic north glass curtain wall (one plane parked at each of the 35 gates!).
   */
  private buildAirfieldExteriorAnd35Planes() {
    const skyMat = new THREE.ShaderMaterial({
      uniforms: {
        topColor: { value: new THREE.Color(0x2563a8) },
        horizonColor: { value: new THREE.Color(0xcce4f7) },
        groundColor: { value: new THREE.Color(0x94a3b8) },
      },
      vertexShader: `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 topColor;
        uniform vec3 horizonColor;
        uniform vec3 groundColor;
        varying vec3 vDir;
        void main() {
          float h = vDir.y;
          vec3 col = h >= 0.0
            ? mix(horizonColor, topColor, pow(clamp(h, 0.0, 1.0), 0.55))
            : mix(horizonColor, groundColor, clamp(-h * 5.0, 0.0, 1.0));
          gl_FragColor = vec4(col, 1.0);
        }
      `,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    });
    this.scene.add(new THREE.Mesh(new THREE.SphereGeometry(920, 28, 16), skyMat));

    // Expansive grassy airfield landscape extending smoothly to horizon fog
    const infield = new THREE.Mesh(
      new THREE.PlaneGeometry(1800, 1400),
      new THREE.MeshStandardMaterial({ color: 0x4b6b4d, roughness: 0.96, metalness: 0.0 })
    );
    infield.rotation.x = -Math.PI / 2;
    infield.position.set(0, -0.09, -240);
    this.scene.add(infield);

    // Massive concrete airside apron spanning all 35 gates (720m wide × 135m deep)
    const apron = new THREE.Mesh(
      new THREE.PlaneGeometry(760, 135),
      new THREE.MeshStandardMaterial({ color: 0x8b95a2, roughness: 0.88, metalness: 0.04 })
    );
    apron.rotation.x = -Math.PI / 2;
    apron.position.set(0, -0.02, -92);
    this.scene.add(apron);

    // Parallel yellow taxiway centerline behind the 35 parking stands
    const yellowPaintMat = new THREE.MeshBasicMaterial({ color: 0xeab308 });
    const whitePaintMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });

    const taxiLine = new THREE.Mesh(new THREE.PlaneGeometry(720, 0.5), yellowPaintMat);
    taxiLine.rotation.x = -Math.PI / 2;
    taxiLine.position.set(0, 0.01, -104);
    this.scene.add(taxiLine);

    // Distant active parallel runway (1200m long!)
    const runway = new THREE.Mesh(
      new THREE.PlaneGeometry(1200, 36),
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.9 })
    );
    runway.rotation.x = -Math.PI / 2;
    runway.position.set(0, 0.02, -230);
    this.scene.add(runway);

    // Instanced runway centerline dashes
    const dashGeo = new THREE.PlaneGeometry(16, 0.75);
    const dashCount = 41;
    const dashInst = new THREE.InstancedMesh(dashGeo, whitePaintMat, dashCount);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < dashCount; i++) {
      dummy.position.set(-560 + i * 28, 0.04, -230);
      dummy.rotation.set(-Math.PI / 2, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      dashInst.setMatrixAt(i, dummy.matrix);
    }
    dashInst.instanceMatrix.needsUpdate = true;
    dashInst.computeBoundingSphere();
    this.scene.add(dashInst);

    // Distant airport control tower silhouette & horizon ridges
    const ridgeMat = new THREE.MeshStandardMaterial({ color: 0x5c776b, roughness: 0.95 });
    for (let i = -5; i <= 5; i++) {
      const hill = new THREE.Mesh(
        new THREE.ConeGeometry(110, 26 + (Math.abs(i) % 3) * 10, 7),
        ridgeMat
      );
      hill.scale.set(1.8, 1, 0.7);
      hill.position.set(i * 150, 10, -450);
      this.scene.add(hill);
    }

    // Arrival roadway outside south entrance
    const road = new THREE.Mesh(
      new THREE.PlaneGeometry(240, 28),
      new THREE.MeshStandardMaterial({ color: 0x3b434f, roughness: 0.9 })
    );
    road.rotation.x = -Math.PI / 2;
    road.position.set(0, -0.02, 40);
    this.scene.add(road);

    // --- INSTANCED APRON LEAD-IN LINES & STOP BARS FOR ALL 35 GATES ---
    const leadLineGeo = new THREE.PlaneGeometry(0.32, 68);
    const stopBarGeo = new THREE.PlaneGeometry(3.4, 0.36);
    const leadInst = new THREE.InstancedMesh(leadLineGeo, yellowPaintMat, this.gates.length);
    const stopInst = new THREE.InstancedMesh(stopBarGeo, whitePaintMat, this.gates.length);

    this.gates.forEach((gate, i) => {
      dummy.position.set(gate.x, 0.015, -66);
      dummy.rotation.set(-Math.PI / 2, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      leadInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(gate.x, 0.018, -34);
      dummy.updateMatrix();
      stopInst.setMatrixAt(i, dummy.matrix);
    });
    leadInst.instanceMatrix.needsUpdate = true;
    leadInst.computeBoundingSphere();
    stopInst.instanceMatrix.needsUpdate = true;
    stopInst.computeBoundingSphere();
    this.scene.add(leadInst);
    this.scene.add(stopInst);

    // --- 35 REAL DETAILED MULTI-PART PARKED AIRCRAFT ACROSS ALL 12 MODELS (WITH WINDOWS & TAIL LOGOS!) ---
    const sharedAcGeos = {
      fuselage: new THREE.CylinderGeometry(1.0, 1.0, 1.0, 20),
      nose: new THREE.SphereGeometry(1.0, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.55),
      tailCone: new THREE.ConeGeometry(1.0, 1.0, 16),
      upperDeck: new THREE.CapsuleGeometry(0.86, 1.0, 6, 14),
      cockpitGlass: new THREE.BoxGeometry(1.0, 0.42, 0.85),
      wing: new THREE.BoxGeometry(1.0, 0.22, 2.2),
      winglet: new THREE.BoxGeometry(0.14, 1.55, 0.85),
      tailFin: new THREE.BoxGeometry(0.24, 1.0, 1.0),
      hStab: new THREE.BoxGeometry(1.0, 0.14, 1.45),
      enginePod: new THREE.CylinderGeometry(0.62, 0.56, 2.5, 14),
      engineIntake: new THREE.CylinderGeometry(0.52, 0.52, 0.15, 14),
      propBlade: new THREE.BoxGeometry(0.11, 2.2, 0.03),
      gearStrut: new THREE.CylinderGeometry(0.11, 0.11, 2.1, 8),
      wheel: new THREE.CylinderGeometry(0.36, 0.36, 0.26, 10),
      beacon: new THREE.SphereGeometry(0.18, 8, 8),
      jetBridgeTube: new THREE.BoxGeometry(2.6, 3.0, 11.5),
      jetBridgeLeg: new THREE.CylinderGeometry(0.22, 0.26, 3.8, 8),
    };

    const wingMat = new THREE.MeshStandardMaterial({
      color: 0xdbe2ea,
      roughness: 0.34,
      metalness: 0.35,
    });
    const darkGlassMat = new THREE.MeshStandardMaterial({
      color: 0x0b1526,
      roughness: 0.14,
      metalness: 0.84,
    });
    const metalGearMat = new THREE.MeshStandardMaterial({
      color: 0x475569,
      roughness: 0.38,
      metalness: 0.78,
    });
    const propMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.35,
      metalness: 0.4,
    });
    const tireMat = new THREE.MeshStandardMaterial({
      color: 0x18181b,
      roughness: 0.9,
    });
    const bridgeMat = new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      roughness: 0.42,
      metalness: 0.32,
    });
    const bridgeStripeMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.4,
      metalness: 0.5,
    });

    const liveryMatCache = new Map<
      string,
      {
        body: THREE.MeshStandardMaterial;
        solidBody: THREE.MeshStandardMaterial;
        belly: THREE.MeshStandardMaterial;
        tail: THREE.MeshStandardMaterial;
        engine: THREE.MeshStandardMaterial;
        winglet: THREE.MeshStandardMaterial;
        stripe: THREE.MeshStandardMaterial;
      }
    >();

    const getLiveryMats = (liveryId: LiveryConfig['id'], aircraftId: AircraftId) => {
      const cacheKey = `${liveryId}|${aircraftId}`;
      const existing = liveryMatCache.get(cacheKey);
      if (existing) return existing;
      const liv = LIVERIES[liveryId] || LIVERIES['southeast-air'];
      const fuseTex = createParkedAirlinerFuselageTexture(liv, aircraftId);
      const tailLogoTex = createAirlineLogoTailTexture(liv);
      this.texturesToDispose.push(fuseTex, tailLogoTex);

      const mats = {
        body: new THREE.MeshStandardMaterial({
          map: fuseTex,
          roughness: 0.25,
          metalness: 0.18,
        }),
        solidBody: new THREE.MeshStandardMaterial({
          color: new THREE.Color(liv.fuselageTop || '#f8fafc'),
          roughness: 0.26,
          metalness: 0.18,
        }),
        belly: new THREE.MeshStandardMaterial({
          color: new THREE.Color(liv.fuselageBottom || '#cbd5e1'),
          roughness: 0.34,
          metalness: 0.24,
        }),
        tail: new THREE.MeshStandardMaterial({
          map: tailLogoTex,
          roughness: 0.26,
          metalness: 0.15,
        }),
        engine: new THREE.MeshStandardMaterial({
          color: new THREE.Color(liv.engineCowling || liv.tailPrimary || '#1e293b'),
          roughness: 0.28,
          metalness: 0.35,
        }),
        winglet: new THREE.MeshStandardMaterial({
          color: new THREE.Color(liv.wingletColor || liv.tailPrimary || '#0ea5e9'),
          roughness: 0.28,
          metalness: 0.22,
        }),
        stripe: new THREE.MeshStandardMaterial({
          color: new THREE.Color(liv.accentStripe || '#f59e0b'),
          roughness: 0.32,
          metalness: 0.15,
        }),
      };
      liveryMatCache.set(cacheKey, mats);
      return mats;
    };

    const buildDetailedAircraftMesh = (
      aircraftId: AircraftId,
      liveryId: LiveryConfig['id'],
      beaconOffset: number,
      spinProps = false
    ): THREE.Group => {
      const coreId = resolveCoreAircraftId(aircraftId);
      const mats = getLiveryMats(liveryId, aircraftId);
      const isA380 = coreId === 'a380';
      const isB787 = coreId === 'b787_9';
      const isConcorde = coreId === 'concorde';
      const isC172 = coreId === 'c172';
      const isAtr = coreId === 'atr72';
      const isEs30 = coreId === 'es30';
      const isKingAir = coreId === 'kingair350';
      const isLearjet = coreId === 'learjet45';
      const isMax8 = coreId === 'b737_max8';
      const is737700 = coreId === 'b737_700';
      const isA320 = coreId === 'a320';
      const isHighWing = isC172 || isAtr || isEs30;
      const isTTail = isAtr || isEs30 || isKingAir || isLearjet;

      const radius = isA380
        ? 2.15
        : isB787
        ? 1.78
        : isConcorde
        ? 1.12
        : isC172
        ? 0.56
        : isKingAir || isLearjet
        ? 0.72
        : isEs30
        ? 0.86
        : isAtr
        ? 1.02
        : 1.38;
      const bodyLen = isA380
        ? 23.0
        : isB787
        ? 20.5
        : isConcorde
        ? 22.0
        : isC172
        ? 6.4
        : isKingAir
        ? 10.2
        : isLearjet
        ? 11.4
        : isEs30
        ? 12.2
        : isAtr
        ? 14.4
        : is737700
        ? 14.8
        : isA320
        ? 15.6
        : 16.6;
      const halfSpan = isA380
        ? 7.2
        : isB787
        ? 6.9
        : isConcorde
        ? 5.5
        : isC172
        ? 4.4
        : isKingAir
        ? 5.2
        : isLearjet
        ? 4.6
        : isEs30
        ? 5.5
        : isAtr
        ? 5.9
        : 6.2;
      const bodyY = isA380
        ? 3.85
        : isB787
        ? 3.45
        : isConcorde
        ? 3.4
        : isC172
        ? 1.38
        : isKingAir || isLearjet || isEs30
        ? 1.75
        : isAtr
        ? 2.15
        : 2.92;
      const engScale = isA380 ? 1.05 : isB787 ? 0.96 : isConcorde ? 0.62 : isMax8 ? 0.88 : 0.76;

      const plane = new THREE.Group();

      // Textured Fuselage with REAL individual passenger windows, doors, cheatlines & airline name!
      const fuselage = new THREE.Mesh(sharedAcGeos.fuselage, mats.body);
      fuselage.rotation.x = Math.PI / 2;
      fuselage.scale.set(radius, bodyLen, radius);
      fuselage.position.y = bodyY;
      plane.add(fuselage);

      // Double-deck upper hump on A380 superjumbos!
      if (isA380) {
        const upper = new THREE.Mesh(sharedAcGeos.upperDeck, mats.solidBody);
        upper.rotation.x = Math.PI / 2;
        upper.scale.set(radius * 0.92, bodyLen * 0.42, radius * 0.86);
        upper.position.set(0, bodyY + radius * 0.56, 0.8);
        plane.add(upper);
      }

      // Nose radome pointing toward +Z
      const nose = new THREE.Mesh(isConcorde ? sharedAcGeos.tailCone : sharedAcGeos.nose, mats.solidBody);
      nose.rotation.x = Math.PI / 2;
      nose.scale.set(radius, isConcorde ? radius * 5.8 : radius * 1.95, radius);
      nose.position.set(
        0,
        bodyY - (isConcorde ? 0.04 : 0.06),
        bodyLen * 0.5 + (isConcorde ? radius * 2.85 : 0)
      );
      plane.add(nose);

      // Single Nose Propeller on Cessna 172 Skyhawk!
      if (isC172) {
        const hub = new THREE.Group();
        hub.position.set(0, bodyY, bodyLen * 0.5 + radius * 2.0);
        const blade = new THREE.Mesh(sharedAcGeos.propBlade, propMat);
        blade.scale.set(0.75, 0.72, 1);
        hub.add(blade);
        plane.add(hub);
        if (spinProps) this.parkedPropHubs.push(hub);
      }

      // Cockpit windshield visor
      const cockpit = new THREE.Mesh(sharedAcGeos.cockpitGlass, darkGlassMat);
      cockpit.scale.set(radius * 1.38, Math.max(0.55, radius * 0.65), Math.max(0.65, radius * 0.72));
      cockpit.position.set(0, bodyY + radius * 0.4, bodyLen * 0.5 + radius * 0.65);
      plane.add(cockpit);

      // Tapered tail cone (-Z)
      const tailCone = new THREE.Mesh(sharedAcGeos.tailCone, mats.belly);
      tailCone.rotation.x = -Math.PI / 2;
      tailCone.scale.set(radius, isConcorde ? radius * 4.5 : radius * 3.0, radius);
      tailCone.position.set(0, bodyY + radius * 0.12, -bodyLen * 0.5 - radius * (isConcorde ? 2.2 : 1.48));
      plane.add(tailCone);

      // Wings, Winglets & Propulsion per aircraft silhouette
      const wingY = isHighWing ? bodyY + radius * 0.78 : bodyY - radius * 0.34;
      for (const side of [-1, 1]) {
        const wing = new THREE.Mesh(sharedAcGeos.wing, wingMat);
        if (isConcorde) {
          wing.scale.set(halfSpan * 1.08, 0.72, 3.6);
          wing.position.set(side * (halfSpan * 0.46 + radius * 0.35), bodyY - radius * 0.4, -3.6);
          wing.rotation.y = side * 0.62;
        } else if (isHighWing) {
          wing.scale.set(halfSpan, 0.78, isC172 ? 0.62 : 0.85);
          wing.position.set(side * (halfSpan * 0.5 + radius * 0.35), wingY, 0.2);
          wing.rotation.y = side * (isC172 ? 0.02 : 0.08);
          wing.rotation.z = side * (isC172 ? 0.03 : -0.02);
        } else {
          wing.scale.set(halfSpan, 1, isA380 ? 1.55 : isB787 ? 1.28 : isLearjet ? 0.76 : 1.02);
          wing.position.set(side * (halfSpan * 0.5 + radius * 0.52), wingY, isLearjet ? -0.6 : -0.4);
          wing.rotation.y = side * (isB787 ? 0.44 : isKingAir ? 0.12 : 0.36);
          wing.rotation.z = side * (isB787 ? 0.1 : 0.06);
        }
        plane.add(wing);

        // C172 Wing Struts
        if (isC172) {
          const strut = new THREE.Mesh(sharedAcGeos.gearStrut, metalGearMat);
          strut.scale.set(0.32, 0.9, 0.32);
          strut.position.set(side * 1.5, bodyY + 0.18, 0.2);
          strut.rotation.z = -side * 1.15;
          plane.add(strut);
        }

        // Winglets (Split-tip on MAX 8, clean raked on 787-9, tailless clean on Concorde, none on C172/ATR)
        if (!isConcorde && !isB787 && !isC172 && !isAtr) {
          const winglet = new THREE.Mesh(sharedAcGeos.winglet, mats.winglet);
          winglet.scale.setScalar(isLearjet || isKingAir || isEs30 ? 0.62 : 1.0);
          winglet.position.set(
            side * (halfSpan + radius * 0.38),
            wingY + (isLearjet ? 0.52 : 0.65),
            isKingAir ? -0.5 : -1.75
          );
          winglet.rotation.z = -side * 0.2;
          plane.add(winglet);

          if (isMax8) {
            const lowerWlet = new THREE.Mesh(sharedAcGeos.winglet, mats.winglet);
            lowerWlet.scale.set(0.85, 0.58, 0.75);
            lowerWlet.position.set(side * (halfSpan + radius * 0.36), wingY - 0.35, -1.75);
            lowerWlet.rotation.z = side * 0.32;
            plane.add(lowerWlet);
          }
        }

        // Propulsion Units
        if (isLearjet) {
          // Twin rear fuselage-mounted turbofan pods!
          const pod = new THREE.Mesh(sharedAcGeos.enginePod, mats.engine);
          pod.rotation.x = Math.PI / 2;
          pod.scale.setScalar(0.56);
          pod.position.set(side * (radius + 0.45), bodyY + 0.15, -bodyLen * 0.35);
          plane.add(pod);
        } else if (isAtr || isKingAir || isEs30) {
          // Wing-mounted Turboprop / Electric Propulsors with visible propellers!
          const propOffsets = isEs30 ? [0.34, 0.66] : [0.4];
          for (const frac of propOffsets) {
            const px = side * (radius + halfSpan * frac);
            const py = isHighWing ? wingY - 0.38 : wingY + 0.16;
            const pz = 0.7;
            const nac = new THREE.Mesh(sharedAcGeos.enginePod, mats.engine);
            nac.rotation.x = Math.PI / 2;
            nac.scale.setScalar(isEs30 ? 0.44 : 0.56);
            nac.position.set(px, py, pz);
            plane.add(nac);

            const hub = new THREE.Group();
            hub.position.set(px, py, pz + (isEs30 ? 0.72 : 0.92));
            const b1 = new THREE.Mesh(sharedAcGeos.propBlade, propMat);
            b1.scale.set(0.8, isEs30 ? 0.75 : 1.0, 1);
            const b2 = new THREE.Mesh(sharedAcGeos.propBlade, propMat);
            b2.scale.set(0.8, isEs30 ? 0.75 : 1.0, 1);
            b2.rotation.z = Math.PI / 2;
            hub.add(b1, b2);
            plane.add(hub);
            if (spinProps) this.parkedPropHubs.push(hub);
          }
        } else if (!isC172) {
          // Underwing Turbofan / Olympus Engines
          const engineOffsets = isConcorde ? [0.32, 0.48] : isA380 ? [0.36, 0.68] : [0.44];
          for (const frac of engineOffsets) {
            const engX = side * (radius + halfSpan * frac);
            const engZ = isConcorde ? -4.8 : 0.7 - frac * 2.1;
            const eng = new THREE.Mesh(sharedAcGeos.enginePod, mats.engine);
            eng.rotation.x = Math.PI / 2;
            eng.scale.setScalar(engScale);
            eng.position.set(engX, bodyY - radius * 0.8, engZ);
            plane.add(eng);

            const intake = new THREE.Mesh(sharedAcGeos.engineIntake, darkGlassMat);
            intake.rotation.x = Math.PI / 2;
            intake.scale.setScalar(engScale);
            intake.position.set(engX, bodyY - radius * 0.8, engZ + 1.24 * engScale);
            plane.add(intake);
          }
        }
      }

      // Tall Airline-LOGO Vertical Tail Fin (ZERO text — pure geometric emblem logo!)
      const finH = isA380 ? 6.6 : isB787 ? 5.6 : isConcorde ? 5.1 : isC172 ? 2.1 : isKingAir || isLearjet ? 2.9 : isEs30 ? 3.2 : 4.4;
      const finLen = isA380 ? 4.4 : isB787 ? 3.8 : isConcorde ? 4.1 : isC172 ? 1.5 : 3.0;
      const tailFin = new THREE.Mesh(sharedAcGeos.tailFin, mats.tail);
      tailFin.scale.set(1, finH, finLen);
      tailFin.position.set(0, bodyY + radius * 0.48 + finH * 0.45, -bodyLen * 0.5 - 0.65);
      tailFin.rotation.x = isConcorde ? -0.44 : -0.32;
      plane.add(tailFin);

      // Horizontal Tail Stabilizers (High T-Tail on ATR/ES-30/KingAir/Learjet; omitted on Concorde!)
      if (!isConcorde) {
        const hStab = new THREE.Mesh(sharedAcGeos.hStab, wingMat);
        hStab.scale.set(isA380 ? 6.4 : isB787 ? 5.6 : isC172 ? 2.6 : 4.4, 1, isC172 ? 0.65 : 1);
        hStab.position.set(
          0,
          isTTail ? bodyY + radius * 0.48 + finH * 0.88 : bodyY + radius * 0.34,
          -bodyLen * 0.5 - (isTTail ? 1.55 : 1.35)
        );
        plane.add(hStab);
      }

      // Landing Gear flush on concrete apron (y = 0)
      const gearCoords: Array<[number, number]> = [
        [0, bodyLen * 0.4],
        [-radius * 1.15, -0.5],
        [radius * 1.15, -0.5],
      ];
      for (const [gx, gz] of gearCoords) {
        const strut = new THREE.Mesh(sharedAcGeos.gearStrut, metalGearMat);
        strut.scale.set(isC172 ? 0.55 : 1, bodyY / 2.6, isC172 ? 0.55 : 1);
        strut.position.set(gx, bodyY * 0.36, gz);
        plane.add(strut);

        const tire = new THREE.Mesh(sharedAcGeos.wheel, tireMat);
        tire.rotation.z = Math.PI / 2;
        tire.scale.setScalar(isC172 ? 0.62 : 1.0);
        tire.position.set(gx, isC172 ? 0.22 : 0.36, gz);
        plane.add(tire);
      }

      // Blinking Red Anti-Collision Beacon
      const beaconMat = new THREE.MeshBasicMaterial({ color: 0xff2222 });
      const beacon = new THREE.Mesh(sharedAcGeos.beacon, beaconMat);
      beacon.position.set(0, bodyY + radius + (isA380 ? 1.1 : 0.22), 0.5);
      plane.add(beacon);
      this.beaconMeshes.push({ mesh: beacon, offset: beaconOffset });

      return plane;
    };

    // Ground support vehicle materials (tugs, fuel trucks, GPUs, apron light poles)
    const gseYellowMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.4, metalness: 0.2 });
    const gseWhiteMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.38, metalness: 0.25 });
    const gseRedMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.42, metalness: 0.2 });
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.45, metalness: 0.6 });
    const floodLampMat = new THREE.MeshBasicMaterial({ color: 0xfef9c3 });

    for (let i = 0; i < this.gates.length; i++) {
      const gate = this.gates[i];
      const gateCoreId = resolveCoreAircraftId(gate.aircraftId);
      const isHeavy = gateCoreId === 'a380' || gateCoreId === 'b787_9';
      const isConcorde = gateCoreId === 'concorde';

      const plane = buildDetailedAircraftMesh(gate.aircraftId, gate.liveryId, i * 0.47, false);
      const parkZ = isHeavy ? -53.5 : isConcorde ? -52.5 : -46.5;
      plane.position.set(gate.x + (i % 2 === 0 ? 0.3 : -0.3), 0, parkZ);
      plane.rotation.y = i % 2 === 0 ? 0.32 : -0.32;
      this.scene.add(plane);

      // Boarding Jet Bridge connecting terminal glass rotunda to aircraft
      const bridge = new THREE.Group();
      bridge.position.set(gate.x - 3.6, 0, TERMINAL_NORTH_Z - 6.2);
      const tube = new THREE.Mesh(sharedAcGeos.jetBridgeTube, bridgeMat);
      tube.position.set(0, 3.65, 0);
      bridge.add(tube);
      const bStripe = new THREE.Mesh(
        new THREE.BoxGeometry(2.68, 0.42, 11.55),
        bridgeStripeMat
      );
      bStripe.position.set(0, 3.65, 0);
      bridge.add(bStripe);
      const leg = new THREE.Mesh(sharedAcGeos.jetBridgeLeg, metalGearMat);
      leg.position.set(0, 1.9, -3.5);
      bridge.add(leg);
      this.scene.add(bridge);

      // Airside Ground Support Vehicles beside alternating gates (Pushback Tug, Fuel Truck, Baggage Carts)
      if (i % 2 === 0) {
        const tug = new THREE.Group();
        tug.position.set(gate.x + 3.4, 0, parkZ + 7.2);
        tug.rotation.y = -0.35;
        const tugBody = new THREE.Mesh(new THREE.BoxGeometry(1.9, 1.0, 3.6), gseYellowMat);
        tugBody.position.y = 0.72;
        const tugCab = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.75, 1.4), darkGlassMat);
        tugCab.position.set(0, 1.45, 0.6);
        tug.add(tugBody, tugCab);
        this.scene.add(tug);
      } else {
        const fuelTruck = new THREE.Group();
        fuelTruck.position.set(gate.x + 4.8, 0, parkZ - 1.8);
        fuelTruck.rotation.y = 0.22;
        const cab = new THREE.Mesh(new THREE.BoxGeometry(2.1, 1.8, 2.2), gseWhiteMat);
        cab.position.set(0, 1.2, 2.5);
        const tank = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.05, 5.2, 14), gseRedMat);
        tank.rotation.x = Math.PI / 2;
        tank.position.set(0, 1.45, -1.2);
        fuelTruck.add(cab, tank);
        this.scene.add(fuelTruck);
      }

      // Tall Illuminated Apron Floodlight Masts every 4 gates
      if (i % 4 === 0) {
        const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.28, 16, 8), poleMat);
        mast.position.set(gate.x + 7.6, 8, TERMINAL_NORTH_Z - 3.2);
        this.scene.add(mast);
        const lampHead = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.45, 0.7), floodLampMat);
        lampHead.position.set(gate.x + 7.6, 16.1, TERMINAL_NORTH_Z - 3.5);
        this.scene.add(lampHead);
      }
    }

    // --- ICONIC MODERN AIR TRAFFIC CONTROL (ATC) TOWER WITH ROTATING RADAR ---
    const atcTower = new THREE.Group();
    atcTower.position.set(42, 0, -118);
    const towerBase = new THREE.Mesh(
      new THREE.CylinderGeometry(5.6, 7.2, 10, 16),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.45, metalness: 0.2 })
    );
    towerBase.position.y = 5;
    const towerShaft = new THREE.Mesh(
      new THREE.CylinderGeometry(3.4, 4.6, 36, 16),
      new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.4, metalness: 0.25 })
    );
    towerShaft.position.y = 28;
    const cabFloor = new THREE.Mesh(
      new THREE.CylinderGeometry(7.2, 4.2, 3.2, 16),
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.4, metalness: 0.5 })
    );
    cabFloor.position.y = 47.4;
    const cabGlass = new THREE.Mesh(
      new THREE.CylinderGeometry(7.6, 6.9, 4.6, 16),
      new THREE.MeshStandardMaterial({ color: 0x0f766e, roughness: 0.12, metalness: 0.8, transparent: true, opacity: 0.85 })
    );
    cabGlass.position.y = 51.2;
    const cabRoof = new THREE.Mesh(
      new THREE.CylinderGeometry(8.4, 8.2, 1.4, 16),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4, metalness: 0.5 })
    );
    cabRoof.position.y = 54.1;
    const radarMast = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.6, 4.2, 10), poleMat);
    radarMast.position.y = 56.8;
    const radarDish = new THREE.Group();
    radarDish.position.y = 59.2;
    const dishBar = new THREE.Mesh(
      new THREE.BoxGeometry(5.8, 1.25, 0.55),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35 })
    );
    const dishStripe = new THREE.Mesh(new THREE.BoxGeometry(5.85, 0.35, 0.6), gseRedMat);
    radarDish.add(dishBar, dishStripe);
    this.atcRadarDish = radarDish;
    atcTower.add(towerBase, towerShaft, cabFloor, cabGlass, cabRoof, radarMast, radarDish);
    this.scene.add(atcTower);

    // --- ACTIVE RUNWAY PAPI LIGHTS + LIVE SMOOTH-LANDING ARRIVAL TRAFFIC ---
    const papiRedMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
    const papiWhiteMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
    for (let p = 0; p < 4; p++) {
      const papi = new THREE.Mesh(
        new THREE.BoxGeometry(0.9, 0.55, 0.9),
        p < 2 ? papiWhiteMat : papiRedMat
      );
      papi.position.set(-140 + p * 2.2, 0.45, -148);
      this.scene.add(papi);
    }

    // Live Arriving Dreamliner that descends cleanly on a 3° glidepath, flares, touches down on runway, & rolls out smoothly!
    const arrivalPlane = buildDetailedAircraftMesh('b787_9', 'singaporrair', 0.15, false);
    arrivalPlane.rotation.y = Math.PI / 2; // Flies west-to-east (+X) along the visible runway at Z = -168!
    arrivalPlane.position.set(-420, 42, -168);
    this.scene.add(arrivalPlane);
    this.runwayTrafficPlane = arrivalPlane;
  }

  private addObstacle(minX: number, maxX: number, minZ: number, maxZ: number) {
    this.obstacles.push({ minX, maxX, minZ, maxZ });
  }

  /**
   * Builds a composite articulated staff NPC (Barista or Duty Free Cashier) using local
   * geometries (separate from passengerAI shared geos) so dispose() stays 100% safe.
   */
  private createStaffNpc(
    x: number,
    z: number,
    yaw: number,
    skinHex: number,
    hairHex: number,
    shirtHex: number,
    apronOrAccentHex: number,
    hatHex: number | null
  ) {
    const group = new THREE.Group();
    group.position.set(x, 0, z);
    group.rotation.y = yaw;

    const skinMat = new THREE.MeshStandardMaterial({ color: skinHex, roughness: 0.65 });
    const hairMat = new THREE.MeshStandardMaterial({ color: hairHex, roughness: 0.85 });
    const shirtMat = new THREE.MeshStandardMaterial({ color: shirtHex, roughness: 0.72 });
    const accentMat = new THREE.MeshStandardMaterial({ color: apronOrAccentHex, roughness: 0.68 });
    const pantsMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85 });

    // Legs
    for (const side of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.062, 0.68, 6, 8), pantsMat);
      leg.position.set(side * 0.095, 0.44, 0);
      group.add(leg);
    }

    // Torso
    const chest = new THREE.Mesh(new THREE.CapsuleGeometry(0.15, 0.34, 6, 10), shirtMat);
    chest.scale.set(1.22, 1.0, 0.75);
    chest.position.set(0, 1.14, 0);
    group.add(chest);

    // Apron / Uniform Vest front panel + gold name tag
    const apron = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.52, 0.04), accentMat);
    apron.position.set(0, 1.03, 0.13);
    group.add(apron);

    const badge = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 0.04, 0.02),
      new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.3, metalness: 0.8 })
    );
    badge.position.set(0.08, 1.22, 0.16);
    group.add(badge);

    // Head group
    const head = new THREE.Group();
    head.position.set(0, 1.44, 0);
    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 12), skinMat);
    skull.position.y = 0.13;
    head.add(skull);
    const hair = new THREE.Mesh(
      new THREE.SphereGeometry(0.118, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.56),
      hairMat
    );
    hair.position.set(0, 0.145, -0.01);
    head.add(hair);

    if (hatHex !== null) {
      const hatMat = new THREE.MeshStandardMaterial({ color: hatHex, roughness: 0.7 });
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.12, 0.07, 12), hatMat);
      cap.position.set(0, 0.22, 0);
      head.add(cap);
      const brim = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.018, 0.1), hatMat);
      brim.position.set(0, 0.19, 0.11);
      head.add(brim);
    }
    group.add(head);

    // Arms
    const buildStaffArm = (side: -1 | 1) => {
      const shoulder = new THREE.Group();
      shoulder.position.set(side * 0.22, 1.32, 0);
      const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.045, 0.24, 6, 8), shirtMat);
      upper.position.y = -0.15;
      shoulder.add(upper);
      const lower = new THREE.Mesh(new THREE.CapsuleGeometry(0.036, 0.22, 6, 8), skinMat);
      lower.position.set(0, -0.35, 0.06);
      lower.rotation.x = -0.45;
      shoulder.add(lower);
      group.add(shoulder);
      return shoulder;
    };

    const leftArm = buildStaffArm(-1);
    const rightArm = buildStaffArm(1);

    this.scene.add(group);
    this.staffNpcs.push({
      head,
      leftArm,
      rightArm,
      phase: x * 0.3,
    });
  }

  /**
   * Builds a detailed 3D POS Cash Register with cash drawer, glowing LCD display, and card reader.
   */
  private createPosCashRegister(x: number, y: number, z: number, rotY: number, screenHex: number) {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.y = rotY;

    const casingMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.32,
      metalness: 0.55,
    });
    const metalMat = new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      roughness: 0.28,
      metalness: 0.82,
    });

    // Cash drawer base
    const drawer = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.11, 0.42), casingMat);
    drawer.position.y = 0.055;
    g.add(drawer);

    const drawerHandle = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.025, 0.03), metalMat);
    drawerHandle.position.set(0, 0.055, 0.22);
    g.add(drawerHandle);

    // Cash bills peeking slightly inside tray / receipt printer roll
    const receiptRoll = new THREE.Mesh(
      new THREE.CylinderGeometry(0.032, 0.032, 0.08, 10),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.8 })
    );
    receiptRoll.rotation.z = Math.PI / 2;
    receiptRoll.position.set(-0.15, 0.17, -0.04);
    g.add(receiptRoll);

    // Tilted touchscreen POS monitor
    const stand = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.18, 0.08), metalMat);
    stand.position.set(0.05, 0.19, -0.02);
    g.add(stand);

    const monitor = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.24, 0.035), casingMat);
    monitor.position.set(0.05, 0.31, -0.01);
    monitor.rotation.x = -0.28;
    g.add(monitor);

    const screen = new THREE.Mesh(
      new THREE.PlaneGeometry(0.3, 0.2),
      new THREE.MeshBasicMaterial({ color: screenHex })
    );
    screen.position.set(0.05, 0.31, 0.012);
    screen.rotation.x = -0.28;
    g.add(screen);

    // Customer-facing contactless card tap terminal
    const cardPad = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.05, 0.17), casingMat);
    cardPad.position.set(0.34, 0.03, 0.08);
    cardPad.rotation.x = 0.25;
    g.add(cardPad);

    const tapLed = new THREE.Mesh(
      new THREE.BoxGeometry(0.09, 0.015, 0.05),
      new THREE.MeshBasicMaterial({ color: 0x22c55e })
    );
    tapLed.position.set(0.34, 0.065, 0.06);
    g.add(tapLed);

    this.scene.add(g);
  }

  private buildMega35GateTerminal(airport: AirportData, livery: LiveryConfig) {
    const totalW = TERMINAL_HALF_W * 2; // 580m!
    const ceilingHeight = 11.0;

    const terrazzoTex = createTerrazzoFloorTexture();
    this.texturesToDispose.push(terrazzoTex);

    const floorMat = new THREE.MeshStandardMaterial({
      map: terrazzoTex,
      roughness: 0.24,
      metalness: 0.08,
    });
    const wallPlasterMat = new THREE.MeshStandardMaterial({
      color: 0xeef2f6,
      roughness: 0.62,
      metalness: 0.04,
    });
    const warmOakMat = new THREE.MeshStandardMaterial({
      color: 0xb08256,
      roughness: 0.56,
      metalness: 0.04,
    });
    const darkSteelMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.34,
      metalness: 0.78,
    });
    const brushedMetalMat = new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      roughness: 0.26,
      metalness: 0.85,
    });
    const travertineMat = new THREE.MeshStandardMaterial({
      color: 0xd9d2c5,
      roughness: 0.68,
      metalness: 0.02,
    });
    const leatherSeatMat = new THREE.MeshStandardMaterial({
      color: 0x1e2d42,
      roughness: 0.52,
      metalness: 0.08,
    });
    const glassCurtainMat = new THREE.MeshPhysicalMaterial({
      color: 0xdbeafe,
      roughness: 0.08,
      metalness: 0.1,
      transparent: true,
      opacity: 0.17,
      clearcoat: 1.0,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const accentBrandMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(livery.tailPrimary || '#0284c7'),
      roughness: 0.36,
      metalness: 0.18,
    });

    // --- 1. GRAND POLISHED TERRAZZO FLOOR (580m wide × 50m deep) ---
    const mainFloor = new THREE.Mesh(new THREE.PlaneGeometry(totalW, 50), floorMat);
    mainFloor.rotation.x = -Math.PI / 2;
    mainFloor.position.set(0, 0, 1);
    mainFloor.receiveShadow = true;
    this.scene.add(mainFloor);

    // Concourse slate boulevard pathway running all 580m past all 35 gates
    const pathwayMat = new THREE.MeshStandardMaterial({ color: 0xb9c5d4, roughness: 0.32 });
    const mainBoulevard = new THREE.Mesh(new THREE.PlaneGeometry(totalW - 8, 4.2), pathwayMat);
    mainBoulevard.rotation.x = -Math.PI / 2;
    mainBoulevard.position.set(0, 0.008, -10.2);
    this.scene.add(mainBoulevard);

    const centralAxisStrip = new THREE.Mesh(new THREE.PlaneGeometry(4.8, 36), pathwayMat);
    centralAxisStrip.rotation.x = -Math.PI / 2;
    centralAxisStrip.position.set(0, 0.008, 7.2);
    this.scene.add(centralAxisStrip);

    // --- 2. MOVING WALKWAYS (TRAVELATORS) ALONG WEST (CONCOURSE A) & EAST (CONCOURSE C) ---
    const beltMat = new THREE.MeshStandardMaterial({ color: 0x263142, roughness: 0.6, metalness: 0.35 });
    const safetyEdgeMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b });
    for (const [xStart, xEnd] of [
      [-265, -42],
      [42, 265],
    ]) {
      const len = xEnd - xStart;
      const midX = (xStart + xEnd) * 0.5;
      const belt = new THREE.Mesh(new THREE.BoxGeometry(len, 0.04, 1.8), beltMat);
      belt.position.set(midX, 0.02, -10.2);
      this.scene.add(belt);
      for (const ez of [-11.15, -9.25]) {
        const edge = new THREE.Mesh(new THREE.BoxGeometry(len, 0.05, 0.08), safetyEdgeMat);
        edge.position.set(midX, 0.03, ez);
        this.scene.add(edge);
        const rail = new THREE.Mesh(new THREE.BoxGeometry(len, 0.85, 0.07), glassCurtainMat);
        rail.position.set(midX, 0.45, ez);
        this.scene.add(rail);
        const topRail = new THREE.Mesh(new THREE.BoxGeometry(len, 0.07, 0.1), darkSteelMat);
        topRail.position.set(midX, 0.9, ez);
        this.scene.add(topRail);
      }
    }

    // --- 3. ARCHITECTURAL VAULTED SKYLIGHT ROOF & INSTANCED COLUMNS/TRUSSES ---
    for (let z = -22; z <= 24; z += 10) {
      const deck = new THREE.Mesh(new THREE.BoxGeometry(totalW, 0.38, 6.2), wallPlasterMat);
      deck.position.set(0, ceilingHeight, z);
      this.scene.add(deck);

      const oakStrip = new THREE.Mesh(new THREE.BoxGeometry(totalW - 4, 0.16, 1.4), warmOakMat);
      oakStrip.position.set(0, ceilingHeight - 0.24, z);
      this.scene.add(oakStrip);

      const led = new THREE.Mesh(
        new THREE.BoxGeometry(totalW - 8, 0.05, 0.18),
        new THREE.MeshBasicMaterial({ color: 0xfff9eb })
      );
      led.position.set(0, ceilingHeight - 0.22, z + 1.8);
      this.scene.add(led);
    }

    // Instanced structural columns spaced every 16m along the entire 580m concourse
    const colPositions: Array<[number, number]> = [];
    for (let x = -280; x <= 280; x += 16) {
      colPositions.push([x, -22.8]);
      colPositions.push([x, -0.5]);
      if (Math.abs(x) <= 48) {
        colPositions.push([x, 14.2]);
      }
    }
    const colGeo = new THREE.CylinderGeometry(0.34, 0.42, ceilingHeight - 0.4, 12);
    const colInst = new THREE.InstancedMesh(colGeo, brushedMetalMat, colPositions.length);
    const dummy = new THREE.Object3D();
    colPositions.forEach(([cx, cz], i) => {
      dummy.position.set(cx, (ceilingHeight - 0.4) * 0.5, cz);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      colInst.setMatrixAt(i, dummy.matrix);
      this.addObstacle(cx - 0.5, cx + 0.5, cz - 0.5, cz + 0.5);
    });
    colInst.instanceMatrix.needsUpdate = true;
    colInst.computeBoundingSphere();
    this.scene.add(colInst);

    // --- 4. MONUMENTAL 580m PANORAMIC NORTH GLASS CURTAIN WALL (z = -24) ---
    const northGlass = new THREE.Mesh(
      new THREE.PlaneGeometry(totalW, ceilingHeight),
      glassCurtainMat
    );
    northGlass.position.set(0, ceilingHeight * 0.5, TERMINAL_NORTH_Z);
    northGlass.renderOrder = 8;
    this.scene.add(northGlass);

    // Instanced vertical steel mullions across all 580m
    const mullionXs: number[] = [];
    for (let x = -TERMINAL_HALF_W; x <= TERMINAL_HALF_W; x += 4) mullionXs.push(x);
    const mullionGeo = new THREE.BoxGeometry(0.14, ceilingHeight, 0.28);
    const mullionInst = new THREE.InstancedMesh(mullionGeo, darkSteelMat, mullionXs.length);
    mullionXs.forEach((mx, i) => {
      dummy.position.set(mx, ceilingHeight * 0.5, TERMINAL_NORTH_Z + 0.05);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      mullionInst.setMatrixAt(i, dummy.matrix);
    });
    mullionInst.instanceMatrix.needsUpdate = true;
    mullionInst.computeBoundingSphere();
    this.scene.add(mullionInst);

    for (const ty of [0.35, 3.8, 7.4, ceilingHeight - 0.2]) {
      const transom = new THREE.Mesh(new THREE.BoxGeometry(totalW, 0.16, 0.24), darkSteelMat);
      transom.position.set(0, ty, TERMINAL_NORTH_Z + 0.05);
      this.scene.add(transom);
    }

    // South wall (central glass entrance + wing plaster walls) & West/East End Walls
    const southGlass = new THREE.Mesh(new THREE.PlaneGeometry(96, ceilingHeight), glassCurtainMat);
    southGlass.position.set(0, ceilingHeight * 0.5, TERMINAL_SOUTH_Z);
    southGlass.rotation.y = Math.PI;
    this.scene.add(southGlass);

    const southWestWall = new THREE.Mesh(
      new THREE.BoxGeometry(TERMINAL_HALF_W - 48, ceilingHeight, 0.5),
      wallPlasterMat
    );
    southWestWall.position.set(-(48 + (TERMINAL_HALF_W - 48) * 0.5), ceilingHeight * 0.5, 4.5);
    this.scene.add(southWestWall);
    this.addObstacle(-TERMINAL_HALF_W, -48, 4.0, 5.2);

    const southEastWall = new THREE.Mesh(
      new THREE.BoxGeometry(TERMINAL_HALF_W - 48, ceilingHeight, 0.5),
      wallPlasterMat
    );
    southEastWall.position.set(48 + (TERMINAL_HALF_W - 48) * 0.5, ceilingHeight * 0.5, 4.5);
    this.scene.add(southEastWall);
    this.addObstacle(48, TERMINAL_HALF_W, 4.0, 5.2);

    const westEndWall = new THREE.Mesh(new THREE.BoxGeometry(0.6, ceilingHeight, 32), wallPlasterMat);
    westEndWall.position.set(-TERMINAL_HALF_W, ceilingHeight * 0.5, -9);
    this.scene.add(westEndWall);
    const eastEndWall = new THREE.Mesh(new THREE.BoxGeometry(0.6, ceilingHeight, 32), wallPlasterMat);
    eastEndWall.position.set(TERMINAL_HALF_W, ceilingHeight * 0.5, -9);
    this.scene.add(eastEndWall);

    // Side walls framing the Central South Check-In / Baggage Hall (x = ±48, z = 4..26)
    for (const side of [-1, 1]) {
      const hallWall = new THREE.Mesh(new THREE.BoxGeometry(0.5, ceilingHeight, 22), wallPlasterMat);
      hallWall.position.set(side * 48, ceilingHeight * 0.5, 15);
      this.scene.add(hallWall);
      this.addObstacle(side * 48 - 0.5, side * 48 + 0.5, 4.5, 26);
    }

    // --- 5. CHECK-IN COUNTERS & SELF-SERVICE KIOSKS (Central Landside) ---
    const counterBase = new THREE.Mesh(new THREE.BoxGeometry(16.5, 1.05, 1.5), travertineMat);
    counterBase.position.set(-14.5, 0.525, 14.2);
    this.scene.add(counterBase);
    const counterTop = new THREE.Mesh(new THREE.BoxGeometry(16.8, 0.1, 1.7), warmOakMat);
    counterTop.position.set(-14.5, 1.08, 14.2);
    this.scene.add(counterTop);
    const checkInBackdrop = new THREE.Mesh(new THREE.BoxGeometry(16.8, 3.8, 0.35), darkSteelMat);
    checkInBackdrop.position.set(-14.5, 1.9, 11.4);
    this.scene.add(checkInBackdrop);
    const brandBand = new THREE.Mesh(new THREE.BoxGeometry(16.4, 0.85, 0.38), accentBrandMat);
    brandBand.position.set(-14.5, 3.25, 11.45);
    this.scene.add(brandBand);
    this.addObstacle(-23.0, -6.0, 11.1, 15.2);

    // Check-In Agent NPC behind counter
    this.createStaffNpc(-14.5, 13.0, 0, 0xe8bc9a, 0x2c1e16, 0x0f294a, 0x0284c7, null);

    // --- 6. SECURITY CHECKPOINT (3 Screening Lanes at z = 5.2) ---
    for (const [x0, x1] of [
      [-47.5, -8.5],
      [9.0, 47.5],
    ]) {
      const w = x1 - x0;
      const midX = (x0 + x1) * 0.5;
      const base = new THREE.Mesh(new THREE.BoxGeometry(w, 0.9, 0.25), travertineMat);
      base.position.set(midX, 0.45, 5.2);
      this.scene.add(base);
      const glassDiv = new THREE.Mesh(new THREE.BoxGeometry(w, 2.8, 0.08), glassCurtainMat);
      glassDiv.position.set(midX, 2.3, 5.2);
      this.scene.add(glassDiv);
      this.addObstacle(x0, x1, 4.9, 5.5);
    }

    for (const lx of [-6.0, 0.0, 6.0]) {
      const leftPost = new THREE.Mesh(new THREE.BoxGeometry(0.26, 2.35, 0.55), brushedMetalMat);
      leftPost.position.set(lx - 0.85, 1.175, 5.2);
      this.scene.add(leftPost);
      const rightPost = new THREE.Mesh(new THREE.BoxGeometry(0.26, 2.35, 0.55), brushedMetalMat);
      rightPost.position.set(lx + 0.85, 1.175, 5.2);
      this.scene.add(rightPost);
      const archTop = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.28, 0.6), darkSteelMat);
      archTop.position.set(lx, 2.42, 5.2);
      this.scene.add(archTop);

      const xrayBelt = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.85, 4.4), brushedMetalMat);
      xrayBelt.position.set(lx + 1.85, 0.425, 5.2);
      this.scene.add(xrayBelt);
      const xrayHood = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.35, 1.75), darkSteelMat);
      xrayHood.position.set(lx + 1.85, 0.95, 5.2);
      this.scene.add(xrayHood);
      this.addObstacle(lx + 1.25, lx + 2.45, 2.9, 7.5);
    }

    // --- 7. LIVE DEPARTURE & ARRIVAL FIDS MONOLITHS ---
    const buildFidsMonolith = (x: number, z: number, tex: THREE.CanvasTexture, rotY = 0) => {
      const mGroup = new THREE.Group();
      mGroup.position.set(x, 0, z);
      mGroup.rotation.y = rotY;
      const pedestal = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.45, 0.55), darkSteelMat);
      pedestal.position.y = 0.225;
      mGroup.add(pedestal);
      for (const sx of [-2.4, 2.4]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.1, 0.22), brushedMetalMat);
        leg.position.set(sx, 1.25, 0);
        mGroup.add(leg);
      }
      const casing = new THREE.Mesh(new THREE.BoxGeometry(5.6, 2.85, 0.24), darkSteelMat);
      casing.position.y = 3.1;
      mGroup.add(casing);
      const frontScreen = new THREE.Mesh(
        new THREE.PlaneGeometry(5.32, 2.66),
        new THREE.MeshBasicMaterial({ map: tex })
      );
      frontScreen.position.set(0, 3.1, 0.13);
      mGroup.add(frontScreen);
      const backScreen = new THREE.Mesh(
        new THREE.PlaneGeometry(5.32, 2.66),
        new THREE.MeshBasicMaterial({ map: tex })
      );
      backScreen.position.set(0, 3.1, -0.13);
      backScreen.rotation.y = Math.PI;
      mGroup.add(backScreen);
      this.scene.add(mGroup);
      this.addObstacle(x - 3.0, x + 3.0, z - 0.5, z + 0.5);
    };

    buildFidsMonolith(0, 12.8, this.depFidsTex, 0);
    buildFidsMonolith(-7.5, -5.2, this.depFidsTex, 0);
    buildFidsMonolith(7.5, -5.2, this.depFidsTex, 0);
    buildFidsMonolith(24.5, 11.2, this.arrFidsTex, -Math.PI * 0.22);

    // --- 8. AEROROAST BISTRO & CAFÉ (Central West Airside Plaza: x = -28..-16, z = -7.8..-1.2) ---
    // Visible immediately upon walking through Security!
    const bistroCounter = new THREE.Mesh(new THREE.BoxGeometry(10.2, 1.08, 1.6), warmOakMat);
    bistroCounter.position.set(-22.0, 0.54, -4.6);
    this.scene.add(bistroCounter);

    const bistroBackWall = new THREE.Mesh(new THREE.BoxGeometry(10.8, 4.0, 0.36), darkSteelMat);
    bistroBackWall.position.set(-22.0, 2.0, -7.2);
    this.scene.add(bistroBackWall);

    const bistroSignTex = createDirectionalSignTexture(
      'AEROROAST BISTRO & CAFÉ',
      'Fresh Espresso · Pastries · Hot Meals · [E] Order & Pay',
      '#f59e0b'
    );
    this.texturesToDispose.push(bistroSignTex);
    const bistroSign = new THREE.Mesh(
      new THREE.PlaneGeometry(8.6, 1.6),
      new THREE.MeshBasicMaterial({ map: bistroSignTex })
    );
    bistroSign.position.set(-22.0, 3.4, -7.0);
    this.scene.add(bistroSign);

    // Articulated Barista Staff NPC behind Bistro counter (facing South toward customers!)
    this.createStaffNpc(-22.2, -5.85, 0, 0xd9a47b, 0x2c1e16, 0xf8fafc, 0x451a03, 0x292524);

    // 3D POS Cash Register on Bistro counter
    this.createPosCashRegister(-21.2, 1.09, -4.35, 0, 0x22c55e);

    // Espresso machine & Glass Pastry Case filled with 3D pastries and coffee cups
    const espresso = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.62, 0.68), brushedMetalMat);
    espresso.position.set(-24.8, 1.39, -4.75);
    this.scene.add(espresso);

    const pastryCase = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.68, 0.82), glassCurtainMat);
    pastryCase.position.set(-18.6, 1.42, -4.45);
    this.scene.add(pastryCase);

    const pastryMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.72 });
    const cupMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35 });
    for (let p = 0; p < 5; p++) {
      const croissant = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.045, 6, 10, Math.PI * 1.25), pastryMat);
      croissant.position.set(-19.5 + p * 0.45, 1.2, -4.45);
      croissant.rotation.x = Math.PI / 2;
      this.scene.add(croissant);
    }
    for (let c = 0; c < 4; c++) {
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.042, 0.14, 10), cupMat);
      cup.position.set(-23.6 + c * 0.16, 1.16, -4.45);
      this.scene.add(cup);
    }

    this.addObstacle(-27.4, -16.6, -7.6, -3.7);

    // Café round bistro tables right beside the Bistro
    for (const tx of [-25.5, -22.0, -18.5]) {
      const tableTop = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.06, 14), warmOakMat);
      tableTop.position.set(tx, 0.78, -0.6);
      this.scene.add(tableTop);
      const tablePost = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.24, 0.76, 10), darkSteelMat);
      tablePost.position.set(tx, 0.38, -0.6);
      this.scene.add(tablePost);
      this.addObstacle(tx - 0.65, tx + 0.65, -1.25, 0.05);
    }

    // --- 9. DUTY FREE · TRAVEL BOUTIQUE (Central East Airside Plaza: x = +16..+28, z = -7.8..-1.2) ---
    const dfCounter = new THREE.Mesh(new THREE.BoxGeometry(10.2, 1.08, 1.6), travertineMat);
    dfCounter.position.set(22.0, 0.54, -4.6);
    this.scene.add(dfCounter);

    const dfTop = new THREE.Mesh(new THREE.BoxGeometry(10.4, 0.09, 1.72), darkSteelMat);
    dfTop.position.set(22.0, 1.1, -4.6);
    this.scene.add(dfTop);

    const dfBackWall = new THREE.Mesh(new THREE.BoxGeometry(10.8, 4.0, 0.36), darkSteelMat);
    dfBackWall.position.set(22.0, 2.0, -7.2);
    this.scene.add(dfBackWall);

    const dfSignTex = createDirectionalSignTexture(
      'DUTY FREE · TRAVEL BOUTIQUE',
      'Headphones · Fragrances · Luggage · Chocolates · [E] Shop',
      '#38bdf8'
    );
    this.texturesToDispose.push(dfSignTex);
    const dfSign = new THREE.Mesh(
      new THREE.PlaneGeometry(8.6, 1.6),
      new THREE.MeshBasicMaterial({ map: dfSignTex })
    );
    dfSign.position.set(22.0, 3.4, -7.0);
    this.scene.add(dfSign);

    // Articulated Duty Free Cashier NPC behind the checkout counter (facing South!)
    this.createStaffNpc(22.2, -5.85, 0, 0xf5d0b5, 0x4a3122, 0x0f172a, 0x0284c7, null);

    // 3D POS Cash Register on Duty Free counter
    this.createPosCashRegister(21.2, 1.15, -4.35, 0, 0x38bdf8);

    // Luxury Duty Free Merchandise on display counters & shelves (fragrance bottles, headphones, bags, chocolates)
    const perfumeColors = [0xf59e0b, 0xec4899, 0x38bdf8, 0xa855f7, 0x10b981];
    for (let i = 0; i < 5; i++) {
      const bottle = new THREE.Mesh(
        new THREE.BoxGeometry(0.11, 0.22, 0.09),
        new THREE.MeshStandardMaterial({
          color: perfumeColors[i],
          roughness: 0.15,
          metalness: 0.35,
        })
      );
      bottle.position.set(17.8 + i * 0.42, 1.26, -4.45);
      this.scene.add(bottle);
    }
    // Display boxes & gold chocolate boxes on right end of Duty Free counter
    for (let i = 0; i < 4; i++) {
      const giftBox = new THREE.Mesh(
        new THREE.BoxGeometry(0.28, 0.14, 0.22),
        new THREE.MeshStandardMaterial({
          color: i % 2 === 0 ? 0xd97706 : 0x1e3a8a,
          roughness: 0.4,
          metalness: 0.25,
        })
      );
      giftBox.position.set(24.0 + i * 0.48, 1.22, -4.45);
      this.scene.add(giftBox);
    }
    // Duty Free rolling luggage display right beside boutique
    for (let s = 0; s < 3; s++) {
      const lug = new THREE.Mesh(
        new THREE.BoxGeometry(0.42, 0.68, 0.26),
        new THREE.MeshStandardMaterial({
          color: [0x0f172a, 0x1d4ed8, 0xb91c1c][s],
          roughness: 0.35,
          metalness: 0.25,
        })
      );
      lug.position.set(18.5 + s * 2.8, 0.34, -0.8);
      this.scene.add(lug);
      this.addObstacle(18.1 + s * 2.8, 18.9 + s * 2.8, -1.2, -0.4);
    }
    this.addObstacle(16.6, 27.4, -7.6, -3.7);

    // --- 10. BAGGAGE CLAIM CAROUSEL HALL (Central East Landside: x = 24..34, z = 13..22) ---
    const carouselOuter = new THREE.Mesh(
      new THREE.CylinderGeometry(3.8, 4.1, 0.52, 24),
      brushedMetalMat
    );
    carouselOuter.scale.set(1.35, 1, 0.75);
    carouselOuter.position.set(29.2, 0.26, 17.8);
    this.scene.add(carouselOuter);

    const carouselBelt = new THREE.Mesh(
      new THREE.CylinderGeometry(3.5, 3.5, 0.56, 24),
      darkSteelMat
    );
    carouselBelt.scale.set(1.32, 1, 0.72);
    carouselBelt.position.set(29.2, 0.28, 17.8);
    this.scene.add(carouselBelt);

    const carouselCenter = new THREE.Mesh(
      new THREE.CylinderGeometry(2.1, 2.3, 0.78, 20),
      travertineMat
    );
    carouselCenter.scale.set(1.28, 1, 0.68);
    carouselCenter.position.set(29.2, 0.39, 17.8);
    this.scene.add(carouselCenter);
    this.addObstacle(23.5, 34.8, 14.5, 21.2);

    const bagColors = [0x1e3a8a, 0x991b1b, 0x0f172a, 0x065f46, 0x475569, 0x92400e];
    for (let b = 0; b < 7; b++) {
      const bagGroup = new THREE.Group();
      const bagMesh = new THREE.Mesh(
        new THREE.BoxGeometry(0.68, 0.34, 0.46),
        new THREE.MeshStandardMaterial({ color: bagColors[b % bagColors.length], roughness: 0.45 })
      );
      bagMesh.position.y = 0.74;
      bagGroup.add(bagMesh);
      this.scene.add(bagGroup);
      this.baggageSuitcases.push({ mesh: bagGroup, angle: (b / 7) * Math.PI * 2 });
    }

    // --- 11. HANGING OVERHEAD DIRECTIONAL GATE BANNERS (POINTING TO ALL 35 GATES!) ---
    const addHangingBanner = (
      x: number,
      z: number,
      title: string,
      subtitle: string,
      accent = '#f59e0b',
      width = 6.2,
      y = 6.4,
      rotY = 0
    ) => {
      const sTex = createDirectionalSignTexture(title, subtitle, accent);
      this.texturesToDispose.push(sTex);
      const signGroup = new THREE.Group();
      signGroup.position.set(x, y, z);
      signGroup.rotation.y = rotY;

      const box = new THREE.Mesh(new THREE.BoxGeometry(width, 1.32, 0.16), darkSteelMat);
      signGroup.add(box);

      const faceMat = new THREE.MeshBasicMaterial({ map: sTex });
      const faceF = new THREE.Mesh(new THREE.PlaneGeometry(width - 0.18, 1.18), faceMat);
      faceF.position.z = 0.09;
      signGroup.add(faceF);
      const faceB = new THREE.Mesh(new THREE.PlaneGeometry(width - 0.18, 1.18), faceMat);
      faceB.position.z = -0.09;
      faceB.rotation.y = Math.PI;
      signGroup.add(faceB);

      for (const rx of [-width * 0.38, width * 0.38]) {
        const rod = new THREE.Mesh(
          new THREE.CylinderGeometry(0.024, 0.024, ceilingHeight - y, 6),
          brushedMetalMat
        );
        rod.position.set(rx, (ceilingHeight - y) * 0.5, 0);
        signGroup.add(rod);
      }
      this.scene.add(signGroup);
    };

    // Grand Central Wayfinding Banners pointing to all 35 Gates + Bistro + Duty Free
    addHangingBanner(
      0,
      18.6,
      '↑ SECURITY & ALL 35 GATES (A1–C11)',
      '← Check-In Counters   ·   Baggage Claim →',
      '#f59e0b',
      7.4
    );
    addHangingBanner(
      0,
      -2.2,
      '← GATES A1–A12  |  ↑ B1–B12  |  GATES C1–C11 →',
      '← AeroRoast Bistro   ·   Duty Free Boutique →',
      '#38bdf8',
      9.4,
      6.6
    );
    addHangingBanner(
      -22,
      -9.8,
      '← GATES A1–A12 & B1–B5',
      'Moving Walkway Ahead · International West Pier',
      '#f59e0b',
      6.4,
      6.2
    );
    addHangingBanner(
      22,
      -9.8,
      'GATES B7–B12 & C1–C11 →',
      'Moving Walkway Ahead · International East Pier',
      '#f59e0b',
      6.4,
      6.2
    );
    addHangingBanner(28.5, 13.0, 'BAGGAGE CLAIM', 'Carousel 1 · International Arrivals', '#10b981', 5.6);

    // Repeating Concourse Directional Gate-Range Banners along Concourses A, B, and C!
    const wayfindingBanners: Array<[number, string, string, string]> = [
      [-240, '← GATES A1–A3', 'GATES A4–A12 & CENTRAL →', '#f59e0b'],
      [-192, '← GATES A1–A6', 'GATES A7–A12 & B1–B12 →', '#f59e0b'],
      [-144, '← GATES A1–A9', 'GATES A10–A12 & B1–B12 →', '#f59e0b'],
      [-96, '← CONCOURSE A (A1–A12)', 'CONCOURSE B (B1–B12) →', '#38bdf8'],
      [-48, '← GATES A1–A12 · B1–B3', 'BISTRO · CENTRAL GATES B4–B12 →', '#f59e0b'],
      [48, '← DUTY FREE · GATES B1–B9', 'GATES B10–B12 · C1–C11 →', '#f59e0b'],
      [96, '← CONCOURSE B (B1–B12)', 'CONCOURSE C (C1–C11) →', '#38bdf8'],
      [144, '← GATES B1–B12 · C1–C3', 'GATES C4–C11 →', '#f59e0b'],
      [192, '← GATES C1–C6', 'GATES C7–C11 →', '#f59e0b'],
      [240, '← GATES C1–C9', 'GATES C10–C11 →', '#f59e0b'],
    ];
    for (const [bx, title, sub, accent] of wayfindingBanners) {
      addHangingBanner(bx, -10.2, title, sub, accent, 6.2, 6.2, Math.PI / 2);
    }

    // --- 12. ALL 35 INTERACTIVE BOARDING GATES (PODIUMS, LIVE SCREENS, OVERHEAD GATE BANNERS & LOUNGE CHAIRS) ---
    // Instanced podium bases, oak tops, screen frames, and 140+ interactive lounge chairs for silky 60fps!
    const nGates = this.gates.length;
    const podiumBaseGeo = new THREE.BoxGeometry(2.4, 1.1, 1.15);
    const podiumTopGeo = new THREE.BoxGeometry(2.55, 0.08, 1.3);
    const screenFrameGeo = new THREE.BoxGeometry(2.1, 2.7, 0.18);
    const floorRingGeo = new THREE.RingGeometry(1.15, 1.32, 24);
    const bannerBoxGeo = new THREE.BoxGeometry(5.6, 1.05, 0.14);

    const podiumBaseInst = new THREE.InstancedMesh(podiumBaseGeo, travertineMat, nGates);
    const podiumTopInst = new THREE.InstancedMesh(podiumTopGeo, warmOakMat, nGates);
    const screenFrameInst = new THREE.InstancedMesh(screenFrameGeo, darkSteelMat, nGates);
    const floorRingInst = new THREE.InstancedMesh(
      floorRingGeo,
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide }),
      nGates
    );
    const bannerBoxInst = new THREE.InstancedMesh(bannerBoxGeo, darkSteelMat, nGates);

    // Prepare 140 interactive lounge chairs (4 chairs per gate × 35 gates = 140 chairs!)
    const seatsPerGate = 4;
    const totalSeats = nGates * seatsPerGate;
    const seatCushionGeo = new THREE.BoxGeometry(0.56, 0.09, 0.52);
    const seatBackGeo = new THREE.BoxGeometry(0.56, 0.52, 0.09);
    const seatArmGeo = new THREE.BoxGeometry(0.06, 0.24, 0.44);
    const seatBeamGeo = new THREE.BoxGeometry(seatsPerGate * 0.68, 0.08, 0.1);
    const seatLegGeo = new THREE.BoxGeometry(0.08, 0.38, 0.42);

    const cushionInst = new THREE.InstancedMesh(seatCushionGeo, leatherSeatMat, totalSeats);
    const backInst = new THREE.InstancedMesh(seatBackGeo, leatherSeatMat, totalSeats);
    const armInst = new THREE.InstancedMesh(seatArmGeo, brushedMetalMat, totalSeats);
    const beamInst = new THREE.InstancedMesh(seatBeamGeo, brushedMetalMat, nGates);
    const legInst = new THREE.InstancedMesh(seatLegGeo, darkSteelMat, nGates * 2);

    let seatIdx = 0;

    this.gates.forEach((gate, i) => {
      const gx = gate.x;
      const podiumX = gx - 2.6;
      const podiumZ = -19.2;

      // Podium base & top
      dummy.position.set(podiumX, 0.55, podiumZ);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      podiumBaseInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(podiumX, 1.13, podiumZ);
      dummy.updateMatrix();
      podiumTopInst.setMatrixAt(i, dummy.matrix);

      // Vertical gate screen housing behind podium
      dummy.position.set(podiumX, 2.35, -21.4);
      dummy.updateMatrix();
      screenFrameInst.setMatrixAt(i, dummy.matrix);

      // Floor boarding zone ring in front of podium
      dummy.position.set(podiumX, 0.015, -17.2);
      dummy.rotation.set(-Math.PI / 2, 0, 0);
      dummy.updateMatrix();
      floorRingInst.setMatrixAt(i, dummy.matrix);

      // Overhead Gate Banner housing
      dummy.position.set(gx, 4.95, -21.2);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      bannerBoxInst.setMatrixAt(i, dummy.matrix);

      // Per-gate unique digital status display face
      const screenTex = createGateScreenTexture(gate, Boolean(gate.isPlayerFlight && this.boardingReady));
      this.texturesToDispose.push(screenTex);
      const screenFace = new THREE.Mesh(
        new THREE.PlaneGeometry(1.94, 2.52),
        new THREE.MeshBasicMaterial({ map: screenTex })
      );
      screenFace.position.set(podiumX, 2.35, -21.29);
      this.scene.add(screenFace);

      // Per-gate overhead banner face pointing straight to the gate & showing airline + destination!
      const liv = LIVERIES[gate.liveryId] || LIVERIES['southeast-air'];
      const gateBannerTex = createDirectionalSignTexture(
        `GATE ${gate.gate}  ·  ${gate.airline.toUpperCase()}`,
        `${gate.flightNumber} → ${gate.destination} (${gate.destinationIcao})`,
        liv.accentStripe || '#38bdf8',
        liv.tailPrimary || '#0f172a'
      );
      this.texturesToDispose.push(gateBannerTex);
      const bannerFace = new THREE.Mesh(
        new THREE.PlaneGeometry(5.4, 0.94),
        new THREE.MeshBasicMaterial({ map: gateBannerTex })
      );
      bannerFace.position.set(gx, 4.95, -21.11);
      this.scene.add(bannerFace);

      this.addObstacle(podiumX - 1.35, podiumX + 1.35, -21.8, -18.5);

      // 4-Seat Interactive Lounge Chair Bank right next to every gate (facing North out the glass at the parked jet!)
      const bankCenterX = gx + 3.4;
      const bankZ = -16.8;
      const pitch = 0.68;
      const totalBankW = seatsPerGate * pitch;

      dummy.position.set(bankCenterX, 0.36, bankZ);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      beamInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(bankCenterX - totalBankW * 0.38, 0.19, bankZ);
      dummy.updateMatrix();
      legInst.setMatrixAt(i * 2, dummy.matrix);
      dummy.position.set(bankCenterX + totalBankW * 0.38, 0.19, bankZ);
      dummy.updateMatrix();
      legInst.setMatrixAt(i * 2 + 1, dummy.matrix);

      for (let s = 0; s < seatsPerGate; s++) {
        const sx = bankCenterX - totalBankW * 0.5 + (s + 0.5) * pitch;

        dummy.position.set(sx, 0.44, bankZ);
        dummy.rotation.set(0, 0, 0);
        dummy.updateMatrix();
        cushionInst.setMatrixAt(seatIdx, dummy.matrix);

        dummy.position.set(sx, 0.72, bankZ + 0.24);
        dummy.rotation.set(0.12, 0, 0);
        dummy.updateMatrix();
        backInst.setMatrixAt(seatIdx, dummy.matrix);

        dummy.position.set(sx - pitch * 0.48, 0.55, bankZ);
        dummy.rotation.set(0, 0, 0);
        dummy.updateMatrix();
        armInst.setMatrixAt(seatIdx, dummy.matrix);

        this.seats.push({
          id: `chair-${gate.gate}-${s + 1}`,
          x: sx,
          z: bankZ,
          facingYaw: Math.PI, // For NPC rigs (+Z forward -> Math.PI faces North -Z)
          occupiedBy: null,
        });
        seatIdx++;
      }

      this.addObstacle(
        bankCenterX - totalBankW * 0.5 - 0.15,
        bankCenterX + totalBankW * 0.5 + 0.15,
        bankZ - 0.45,
        bankZ + 0.45
      );
    });

    for (const inst of [
      podiumBaseInst,
      podiumTopInst,
      screenFrameInst,
      floorRingInst,
      bannerBoxInst,
      cushionInst,
      backInst,
      armInst,
      beamInst,
      legInst,
    ]) {
      inst.instanceMatrix.needsUpdate = true;
      inst.computeBoundingSphere();
      this.scene.add(inst);
    }

    // Also add 2 extra central lounge seating banks right near Bistro & Duty Free (facing North toward Gate B6!)
    const extraBanks: Array<[number, number]> = [
      [-11.5, -13.6],
      [11.5, -13.6],
    ];
    for (const [bx, bz] of extraBanks) {
      const count = 4;
      const pitch = 0.68;
      const bw = count * pitch;
      const beam = new THREE.Mesh(new THREE.BoxGeometry(bw, 0.08, 0.1), brushedMetalMat);
      beam.position.set(bx, 0.36, bz);
      this.scene.add(beam);
      for (let s = 0; s < count; s++) {
        const sx = bx - bw * 0.5 + (s + 0.5) * pitch;
        const c = new THREE.Mesh(seatCushionGeo, leatherSeatMat);
        c.position.set(sx, 0.44, bz);
        this.scene.add(c);
        const b = new THREE.Mesh(seatBackGeo, leatherSeatMat);
        b.position.set(sx, 0.72, bz + 0.24);
        b.rotation.x = 0.12;
        this.scene.add(b);
        this.seats.push({
          id: `chair-plaza-${bx > 0 ? 'E' : 'W'}-${s + 1}`,
          x: sx,
          z: bz,
          facingYaw: Math.PI,
          occupiedBy: null,
        });
      }
      this.addObstacle(bx - bw * 0.5 - 0.15, bx + bw * 0.5 + 0.15, bz - 0.45, bz + 0.45);
    }
  }

  public updateFlightBoards(
    airport: AirportData,
    departures: TerminalFlightBoardRow[],
    activeFlightNumber: string,
    activeAirline: string,
    activeDestination: string,
    activeGate: string,
    boardingReady: boolean
  ) {
    this.boardingReady = boardingReady;
    this.activeFlightNumber = activeFlightNumber;
    this.activeDestinationLabel = activeDestination;
    this.activeGate = activeGate;

    const gateObj = this.gates.find((g) => g.gate === activeGate);
    if (gateObj) {
      this.passengerSim?.setActiveGateX(gateObj.x);
    }

    // Show the player's selected flight first, followed by 7 varied worldwide departures on the 3D FIDS boards
    const selectedRow = departures.find((r) => r.flightNumber === activeFlightNumber);
    const otherRows = departures.filter((r) => r.flightNumber !== activeFlightNumber);
    const boardRows: TerminalFlightBoardRow[] = selectedRow
      ? [selectedRow, ...otherRows.slice(0, 7)]
      : departures.length > 0
      ? departures.slice(0, 8)
      : [
          {
            flightNumber: activeFlightNumber,
            airline: activeAirline,
            destination: activeDestination,
            destinationIcao: 'EGLL',
            gate: activeGate,
            time: '14:40',
            status: boardingReady ? 'BOARDING' : 'CHECK-IN',
            isPlayerFlight: true,
          },
        ];

    const arrRows: TerminalFlightBoardRow[] = [
      {
        flightNumber: 'SE 118',
        airline: 'SouthEast Air',
        destination: 'San Francisco',
        destinationIcao: 'KSFO',
        gate: 'CAR 1',
        time: '14:15',
        status: 'ARRIVED',
      },
      {
        flightNumber: 'AL 309',
        airline: 'Alaskaa',
        destination: 'Anchorage',
        destinationIcao: 'PANC',
        gate: 'CAR 1',
        time: '14:28',
        status: 'ARRIVED',
      },
      {
        flightNumber: 'DL 542',
        airline: 'Deltaah',
        destination: 'New York JFK',
        destinationIcao: 'KJFK',
        gate: 'CAR 2',
        time: '14:55',
        status: 'ON TIME',
      },
      {
        flightNumber: 'EK 204',
        airline: 'Emiratz',
        destination: 'Dubai Intl',
        destinationIcao: 'OMDB',
        gate: 'CAR 3',
        time: '15:10',
        status: 'ON TIME',
      },
      {
        flightNumber: 'BA 115',
        airline: 'BritisshAir',
        destination: 'London Heathrow',
        destinationIcao: 'EGLL',
        gate: 'CAR 2',
        time: '15:25',
        status: 'ON TIME',
      },
      {
        flightNumber: 'SQ 028',
        airline: 'SingaporrAir',
        destination: 'Singapore',
        destinationIcao: 'WSSS',
        gate: 'CAR 4',
        time: '15:40',
        status: 'ON TIME',
      },
    ];

    drawFidsCanvas(this.depFidsCtx, 'DEPARTURES', airport, boardRows);
    this.depFidsTex.needsUpdate = true;

    drawFidsCanvas(this.arrFidsCtx, 'ARRIVALS', airport, arrRows);
    this.arrFidsTex.needsUpdate = true;

    this.passengerSim?.setBoardingActive(boardingReady);
  }

  public updateWeather(_weather: WeatherState) {
    // Keep terminal daylight crisp and bright
  }

  private standUpFromChair() {
    if (!this.seatedChair) return;
    if (this.seatedChair.occupiedBy === -1) {
      this.seatedChair.occupiedBy = null;
    }
    // Step smoothly right in front of the chair (or restore pre-sit spot)
    this.playerX = this.preSitPos.x;
    this.playerZ = this.preSitPos.z;
    this.seatedChair = null;
  }

  private sitOnChair(chair: TerminalSeatSpot) {
    if (this.seatedChair) this.standUpFromChair();
    if (chair.occupiedBy !== null) return;
    this.preSitPos = { x: this.playerX, z: this.playerZ };
    chair.occupiedBy = -1; // Reserved by player so NPCs never sit on you
    this.seatedChair = chair;
    this.playerX = chair.x;
    this.playerZ = chair.z - 0.05;
    this.playerYaw = 0; // Face North toward panoramic glass & parked aircraft!
    this.playerPitch = -0.02;
  }

  public triggerPromptAction(prompt: TerminalInteractionPrompt) {
    if (prompt.id === 'sit-chair') {
      const nearest = this.findNearestAvailableChair(2.25);
      if (nearest) this.sitOnChair(nearest);
      return;
    }
    if (prompt.id === 'stand-chair') {
      this.standUpFromChair();
      return;
    }
    this.onInteract(prompt);
  }

  private findNearestAvailableChair(maxDist: number): TerminalSeatSpot | null {
    let best: TerminalSeatSpot | null = null;
    let bestDist = maxDist;
    for (const s of this.seats) {
      if (s.occupiedBy !== null) continue;
      const d = Math.hypot(this.playerX - s.x, this.playerZ - s.z);
      if (d < bestDist) {
        bestDist = d;
        best = s;
      }
    }
    return best;
  }

  public teleportToGate(gateName: string) {
    this.standUpFromChair();
    const g =
      this.gates.find((item) => item.gate.toUpperCase() === gateName.toUpperCase()) ||
      this.gates[17];
    if (!g) return;
    this.playerX = g.x - 2.4;
    this.playerZ = -14.2;
    this.playerYaw = 0; // Face North straight at gate screen & parked airliner!
    this.playerPitch = -0.02;
  }

  public teleportToZone(zone: AirportZoneId) {
    this.standUpFromChair();
    const activeGateObj =
      this.gates.find((g) => g.gate === this.activeGate) || this.gates[17];

    const spots: Record<AirportZoneId, { x: number; z: number; yaw: number }> = {
      checkin: { x: -13.5, z: 18.2, yaw: 0 },
      security: { x: 0, z: 9.2, yaw: 0 },
      concourse: { x: 0, z: -10.2, yaw: 0 },
      shops: { x: -21.5, z: -2.0, yaw: 0 }, // Faces AeroRoast Bistro counter!
      lounge: { x: 11.5, z: -11.5, yaw: 0 },
      restrooms: { x: 21.5, z: -2.0, yaw: 0 }, // Faces Duty Free Boutique counter!
      baggage: { x: 22.5, z: 17.5, yaw: -Math.PI / 2 },
      gate: { x: (activeGateObj?.x ?? 0) - 2.4, z: -14.2, yaw: 0 },
      jetway: { x: (activeGateObj?.x ?? 0) - 2.4, z: -14.2, yaw: 0 },
      cabin: { x: (activeGateObj?.x ?? 0) - 2.4, z: -14.2, yaw: 0 },
      cockpit: { x: (activeGateObj?.x ?? 0) - 2.4, z: -14.2, yaw: 0 },
      apron: { x: 0, z: -20.5, yaw: 0 },
    };
    const s = spots[zone] || spots.concourse;
    this.playerX = s.x;
    this.playerZ = s.z;
    this.playerYaw = s.yaw;
    this.playerPitch = -0.02;
  }

  public setTouchMove(x: number, y: number) {
    this.touchMove.x = x;
    this.touchMove.y = y;
  }

  public getBoardingQueueCount(): number {
    return this.passengerSim?.getBoardingCount() ?? 0;
  }

  private evaluateZoneAndPrompt() {
    let zone: AirportZoneId = 'concourse';
    if (this.playerZ > 10 && this.playerX > 16) zone = 'baggage';
    else if (this.playerZ > 10) zone = 'checkin';
    else if (this.playerZ > 2) zone = 'security';
    else if (Math.abs(this.playerX + 22) < 7 && this.playerZ > -8 && this.playerZ < 2) zone = 'shops';
    else if (Math.abs(this.playerX - 22) < 7 && this.playerZ > -8 && this.playerZ < 2) zone = 'restrooms';
    else if (this.playerZ < -15) zone = 'gate';
    else if (this.playerZ < -11) zone = 'lounge';

    if (zone !== this.lastZone) {
      this.lastZone = zone;
      this.onZoneChange(zone);
    }

    let prompt: TerminalInteractionPrompt | null = null;

    if (this.seatedChair) {
      prompt = {
        id: 'stand-chair',
        label: 'STAND UP FROM CHAIR',
        sublabel: 'Mouse drag to look at parked planes · Press [E] or WASD to stand',
        keyHint: 'E',
      };
    } else {
      // Check nearest of all 35 gates!
      const nearestGateIdx = Math.round(this.playerX / TERMINAL_GATE_SPACING + 17);
      let nearGate: TerminalGateConfig | null = null;
      if (nearestGateIdx >= 0 && nearestGateIdx < this.gates.length) {
        const g = this.gates[nearestGateIdx];
        const distPodium = Math.hypot(this.playerX - (g.x - 2.6), this.playerZ - -17.6);
        if (distPodium < 3.9) nearGate = g;
      }

      const distBistro = Math.hypot(this.playerX - -22.0, this.playerZ - -2.9);
      const distDutyFree = Math.hypot(this.playerX - 22.0, this.playerZ - -2.9);
      const distFids1 = Math.hypot(this.playerX - 0, this.playerZ - 14.5);
      const distFids2 = Math.hypot(this.playerX - -7.5, this.playerZ - -3.2);
      const distFids3 = Math.hypot(this.playerX - 7.5, this.playerZ - -3.2);
      const distCheckin = Math.hypot(this.playerX - -14.5, this.playerZ - 16.5);
      const distBaggage = Math.hypot(this.playerX - 23.0, this.playerZ - 17.8);
      const nearChair = this.findNearestAvailableChair(2.05);

      if (nearGate) {
        prompt = {
          id: 'board-aircraft',
          label: `BOARD ${nearGate.flightNumber} · GATE ${nearGate.gate}`,
          sublabel: `${nearGate.airline} to ${nearGate.destination} (${nearGate.destinationIcao})`,
          keyHint: 'E',
          primary: true,
          gateConfig: nearGate,
        };
      } else if (distBistro < 4.0) {
        prompt = {
          id: 'bistro',
          label: 'ORDER AT AEROROAST BISTRO',
          sublabel: 'Buy espresso, lattes, pastries & hot meals with Cash',
          keyHint: 'E',
        };
      } else if (distDutyFree < 4.0) {
        prompt = {
          id: 'duty-free',
          label: 'SHOP AT DUTY FREE BOUTIQUE',
          sublabel: 'Buy sunglasses, headphones, fragrances & travel gear with Cash',
          keyHint: 'E',
        };
      } else if (nearChair) {
        prompt = {
          id: 'sit-chair',
          label: 'SIT IN TERMINAL CHAIR',
          sublabel: 'Take a seat overlooking the parked airliners',
          keyHint: 'E',
        };
      } else if (distFids1 < 4.2 || distFids2 < 3.6 || distFids3 < 3.6) {
        prompt = {
          id: 'fids-board',
          label: 'VIEW ALL 35 DEPARTURES',
          sublabel: 'Browse 35 flights across Concourses A, B & C',
          keyHint: 'E',
        };
      } else if (distCheckin < 4.2) {
        prompt = {
          id: 'checkin-desk',
          label: 'CHECK IN FOR FLIGHT',
          sublabel: 'Select any of 35 flights & confirm boarding pass',
          keyHint: 'E',
        };
      } else if (distBaggage < 4.2) {
        prompt = {
          id: 'baggage-claim',
          label: 'BAGGAGE CLAIM CAROUSEL 1',
          sublabel: 'Inspect arriving luggage carousel',
          keyHint: 'E',
        };
      }
    }

    const sig = prompt
      ? `${prompt.id}|${prompt.gateConfig?.gate || ''}|${this.boardingReady}`
      : '';
    if (sig !== this.lastPromptSig) {
      this.lastPromptSig = sig;
      this.currentPrompt = prompt;
      this.onPromptChange(prompt);
    }
  }

  private bindEvents() {
    window.addEventListener('resize', this.onResize);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    this.renderer.domElement.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    this.renderer.domElement.addEventListener('webglcontextlost', this.onContextLost, false);
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.onResize());
      this.resizeObserver.observe(this.container);
    }
  }

  private onContextLost = (e: Event) => {
    e.preventDefault();
  };

  private onResize = () => {
    if (this.disposed) return;
    const w = Math.max(1, this.container.clientWidth || window.innerWidth);
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private onPointerDown = (e: PointerEvent) => {
    this.dragging = true;
    this.lastPtrX = e.clientX;
    this.lastPtrY = e.clientY;
  };

  private onPointerMove = (e: PointerEvent) => {
    if (!this.dragging) return;
    const dx = e.clientX - this.lastPtrX;
    const dy = e.clientY - this.lastPtrY;
    this.lastPtrX = e.clientX;
    this.lastPtrY = e.clientY;
    this.playerYaw -= dx * 0.0046;
    this.playerPitch = THREE.MathUtils.clamp(this.playerPitch - dy * 0.0042, -0.78, 0.72);
  };

  private onPointerUp = () => {
    this.dragging = false;
  };

  private onKeyDown = (e: KeyboardEvent) => {
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

    if (!e.repeat && e.code === 'KeyE' && this.currentPrompt) {
      e.preventDefault();
      this.triggerPromptAction(this.currentPrompt);
      return;
    }
    this.keys.add(e.code);
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  private updatePlayerMovement(dt: number) {
    let fwd = -this.touchMove.y;
    let strafe = this.touchMove.x;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) fwd += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) fwd -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) strafe += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) strafe -= 1;

    const moving = Math.abs(fwd) > 0.01 || Math.abs(strafe) > 0.01;

    // Pressing any movement key while seated smoothly stands you up!
    if (this.seatedChair && moving) {
      this.standUpFromChair();
    }

    if (moving && !this.seatedChair) {
      const sprint = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') ? 2.15 : 1.0;
      // Moving Walkway speed boost when strolling down West/East piers!
      const onTravelator =
        Math.abs(this.playerX) > 42 &&
        Math.abs(this.playerX) < 266 &&
        this.playerZ > -11.3 &&
        this.playerZ < -9.1;
      const baseSpeed = onTravelator ? 12.5 : 5.4;
      const spd = baseSpeed * sprint;

      const sinY = Math.sin(this.playerYaw);
      const cosY = Math.cos(this.playerYaw);
      const fx = -sinY;
      const fz = -cosY;
      const rx = cosY;
      const rz = -sinY;

      let vx = fx * fwd + rx * strafe;
      let vz = fz * fwd + rz * strafe;
      const len = Math.hypot(vx, vz) || 1;
      vx /= len;
      vz /= len;

      let nx = THREE.MathUtils.clamp(
        this.playerX + vx * spd * dt,
        -(TERMINAL_HALF_W - 2.5),
        TERMINAL_HALF_W - 2.5
      );
      const maxZ = Math.abs(nx) > 47.2 ? 3.5 : 24.6;
      let nz = THREE.MathUtils.clamp(this.playerZ + vz * spd * dt, -22.6, maxZ);

      const pad = 0.52;
      for (const b of this.obstacles) {
        if (nx > b.minX - pad && nx < b.maxX + pad && nz > b.minZ - pad && nz < b.maxZ + pad) {
          const dL = Math.abs(nx - (b.minX - pad));
          const dR = Math.abs(b.maxX + pad - nx);
          const dT = Math.abs(nz - (b.minZ - pad));
          const dB = Math.abs(b.maxZ + pad - nz);
          const m = Math.min(dL, dR, dT, dB);
          if (m === dL) nx = b.minX - pad;
          else if (m === dR) nx = b.maxX + pad;
          else if (m === dT) nz = b.minZ - pad;
          else nz = b.maxZ + pad;
        }
      }

      this.playerX = nx;
      this.playerZ = nz;
      this.walkBobPhase += dt * (sprint > 1.2 ? 11.5 : 8.2);
    }

    const targetEyeY = this.seatedChair
      ? 1.15
      : 1.66 + (moving ? Math.sin(this.walkBobPhase) * 0.032 : 0);
    this.currentEyeY = THREE.MathUtils.damp(this.currentEyeY, targetEyeY, 10, dt);

    this.camera.position.set(this.playerX, this.currentEyeY, this.playerZ);
    this.camera.rotation.order = 'YXZ';
    this.camera.rotation.y = this.playerYaw;
    this.camera.rotation.x = this.playerPitch;
  }

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const status = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
      if (status === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick = () => {
    if (this.disposed) return;

    const nowMs = performance.now();
    const dt = Math.min(0.05, Math.max(0.001, (nowMs - this.lastTimeMs) / 1000));
    this.lastTimeMs = nowMs;
    this.elapsedSec += dt;

    this.updatePlayerMovement(dt);
    this.passengerSim?.update(dt, this.playerX, this.playerZ);

    // Animate suitcases orbiting the baggage carousel
    for (const bag of this.baggageSuitcases) {
      bag.angle += dt * 0.38;
      bag.mesh.position.set(
        29.2 + Math.cos(bag.angle) * 4.4,
        0,
        17.8 + Math.sin(bag.angle) * 2.4
      );
      bag.mesh.rotation.y = -bag.angle;
    }

    // Animate parked airliner red anti-collision beacons
    for (const b of this.beaconMeshes) {
      const pulse = (this.elapsedSec * 1.15 + b.offset) % 1.0;
      b.mesh.visible = pulse < 0.16;
    }

    // Rotate ATC Tower Airport Surveillance Radar
    if (this.atcRadarDish) {
      this.atcRadarDish.rotation.y += dt * 1.35;
    }

    // Animate Live Arriving Airliner: 3° glideslope -> gentle flare -> clean runway touchdown -> smooth braking rollout!
    if (this.runwayTrafficPlane) {
      this.runwayTrafficCycleSec = (this.runwayTrafficCycleSec + dt) % 34;
      const t = this.runwayTrafficCycleSec;
      if (t < 11) {
        // Stabilized 3-degree final approach into touchdown zone (x = -460 -> -110, y = 26 -> 0.6)
        const frac = t / 11;
        const x = THREE.MathUtils.lerp(-460, -110, frac);
        const y = THREE.MathUtils.lerp(26, 0.6, frac);
        this.runwayTrafficPlane.position.set(x, y, -168);
        this.runwayTrafficPlane.rotation.set(0, Math.PI / 2, frac > 0.82 ? -0.055 : 0.025);
      } else if (t < 24) {
        // Touchdown & smooth braking deceleration right down the centerline (x = -110 -> +205, never overshoots!)
        const frac = (t - 11) / 13;
        const decelCurve = 1 - Math.pow(1 - frac, 2.15);
        const x = THREE.MathUtils.lerp(-110, 205, decelCurve);
        this.runwayTrafficPlane.position.set(x, 0, -168);
        this.runwayTrafficPlane.rotation.set(0, Math.PI / 2, frac < 0.14 ? -0.04 * (1 - frac / 0.14) : 0);
      } else {
        // Clean taxi vacating runway onto parallel taxiway
        const frac = (t - 24) / 10;
        const x = THREE.MathUtils.lerp(205, 290, frac);
        const z = THREE.MathUtils.lerp(-168, -118, Math.min(1, frac * 1.4));
        this.runwayTrafficPlane.position.set(x, 0, z);
        this.runwayTrafficPlane.rotation.set(0, Math.PI / 2 - Math.min(0.65, frac * 1.2), 0);
      }
    }

    // Gentle friendly idle animation for Bistro barista, Duty Free cashier, & Check-In agent
    for (const npc of this.staffNpcs) {
      const t = this.elapsedSec + npc.phase;
      npc.head.rotation.y = Math.sin(t * 0.85) * 0.24;
      npc.head.rotation.x = Math.sin(t * 0.5) * 0.06;
      npc.leftArm.rotation.x = -0.18 + Math.sin(t * 1.2) * 0.08;
      npc.rightArm.rotation.x = -0.22 + Math.cos(t * 1.1) * 0.1;
    }

    this.evaluateZoneAndPrompt();

    this.posSampleAccum += dt;
    if (this.posSampleAccum >= 0.16) {
      this.posSampleAccum = 0;
      this.onPositionUpdate(this.playerX, this.playerZ, this.playerYaw);
    }

    this.renderer.render(this.scene, this.camera);

    if (this.isSoftwareGl) this.afterDraw(this.tick);
    else this.frameId = requestAnimationFrame(this.tick);
  };

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    this.renderer.domElement.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.onContextLost);

    if (this.passengerSim) {
      this.scene.remove(this.passengerSim.group);
      this.passengerSim.dispose();
    }

    const disposedGeos = new Set<THREE.BufferGeometry>();
    const disposedMats = new Set<THREE.Material>();
    this.texturesToDispose.forEach((t) => t.dispose());
    this.scene.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        if (mesh.geometry && !disposedGeos.has(mesh.geometry)) {
          disposedGeos.add(mesh.geometry);
          mesh.geometry.dispose();
        }
        const m = mesh.material;
        if (Array.isArray(m)) {
          m.forEach((mat) => {
            if (!disposedMats.has(mat)) {
              disposedMats.add(mat);
              mat.dispose();
            }
          });
        } else if (m && !disposedMats.has(m)) {
          disposedMats.add(m);
          m.dispose();
        }
      }
    });
    this.envRT.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
