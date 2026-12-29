import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { Eye, RotateCcw, Sofa, Gauge, Plane } from 'lucide-react';
import { AircraftCustomization, AircraftId, LiveryConfig } from '../types/flight';
import { Boeing737Model, createBoeing737 } from '../sim/aircraft737';
import { AIRCRAFT_FLEET } from '../data/worldData';
import { getExtraAircraftMeta, resolveCoreAircraftId } from '../data/extraAircraft';

export type PreviewViewMode = 'exterior' | 'cockpit' | 'interior';

interface Aircraft3DPreviewProps {
  aircraftId: AircraftId;
  livery: LiveryConfig;
  customization?: AircraftCustomization | null;
  heightClass?: string;
  initialView?: PreviewViewMode;
  showViewControls?: boolean;
}

function getExteriorDistance(aircraftId: AircraftId): { dist: number; targetY: number } {
  const coreId = resolveCoreAircraftId(aircraftId);
  const scale = getExtraAircraftMeta(aircraftId)?.visualScale ?? 1.0;
  let base: { dist: number; targetY: number };
  switch (coreId) {
    case 'c172':
      base = { dist: 16, targetY: 1.5 };
      break;
    case 'es30':
      base = { dist: 24, targetY: 2.2 };
      break;
    case 'kingair350':
      base = { dist: 21, targetY: 2.0 };
      break;
    case 'learjet45':
      base = { dist: 23, targetY: 2.1 };
      break;
    case 'atr72':
      base = { dist: 31, targetY: 2.8 };
      break;
    case 'b737_700':
      base = { dist: 39, targetY: 3.4 };
      break;
    case 'a320':
    case 'b738':
    case 'b737_max8':
      base = { dist: 44, targetY: 3.6 };
      break;
    case 'b787_9':
      base = { dist: 62, targetY: 4.8 };
      break;
    case 'concorde':
      base = { dist: 64, targetY: 4.2 };
      break;
    case 'a380':
      base = { dist: 76, targetY: 6.2 };
      break;
    case 'cyberfly':
      base = { dist: 14.5, targetY: 0.4 };
      break;
    default:
      base = { dist: 44, targetY: 3.6 };
      break;
  }
  return { dist: base.dist * scale, targetY: base.targetY * scale };
}

export const Aircraft3DPreview: React.FC<Aircraft3DPreviewProps> = ({
  aircraftId,
  livery,
  customization = null,
  heightClass = 'h-72 sm:h-80',
  initialView = 'exterior',
  showViewControls = true,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [viewMode, setViewMode] = useState<PreviewViewMode>(initialView);
  const [contextLost, setContextLost] = useState(false);

  const modelRef = useRef<Boeing737Model | null>(null);
  const viewModeRef = useRef<PreviewViewMode>(initialView);
  const aircraftIdRef = useRef<AircraftId>(aircraftId);

  // Orbit state ref
  const orbitRef = useRef({
    yaw: 0.65,
    pitch: 0.22,
    distance: getExteriorDistance(aircraftId).dist,
    autoSpin: true,
    dragging: false,
    lastX: 0,
    lastY: 0,
  });

  useEffect(() => {
    viewModeRef.current = viewMode;
    const model = modelRef.current;
    if (!model) return;
    if (viewMode === 'exterior') {
      model.exteriorGroup.visible = true;
      model.cockpitGroup.visible = false;
      model.cabinGroup.visible = false;
      const fit = getExteriorDistance(aircraftIdRef.current);
      orbitRef.current.distance = fit.dist;
      orbitRef.current.pitch = 0.22;
      orbitRef.current.autoSpin = true;
    } else if (viewMode === 'cockpit') {
      model.exteriorGroup.visible = false;
      model.cockpitGroup.visible = true;
      model.cabinGroup.visible = false;
      orbitRef.current.yaw = 0;
      orbitRef.current.pitch = -0.05;
      orbitRef.current.autoSpin = false;
    } else {
      model.exteriorGroup.visible = false;
      model.cockpitGroup.visible = false;
      model.cabinGroup.visible = true;
      orbitRef.current.yaw = 0;
      orbitRef.current.pitch = -0.06;
      orbitRef.current.autoSpin = false;
    }
  }, [viewMode]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const width = Math.max(240, container.clientWidth);
    const height = Math.max(200, container.clientHeight);

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    });
    const gl = renderer.getContext();
    let isSoftwareGpu = false;
    try {
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      const rStr = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : '';
      isSoftwareGpu = /swiftshader|llvmpipe|software|angle.*warp/i.test(rStr);
    } catch {
      isSoftwareGpu = false;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isSoftwareGpu ? 1 : 2));
    renderer.setSize(width, height);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#091322');
    scene.fog = new THREE.Fog('#091322', 90, 260);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;

    const camera = new THREE.PerspectiveCamera(44, width / height, 0.12, 420);

    // Studio Hangar 3-Point Lighting
    const hemiLight = new THREE.HemisphereLight('#c7e2ff', '#1e293b', 0.9);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight('#fff7ed', 1.85);
    keyLight.position.set(28, 42, 34);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight('#38bdf8', 0.95);
    rimLight.position.set(-34, 18, -28);
    scene.add(rimLight);

    const fillLight = new THREE.DirectionalLight('#94a3b8', 0.55);
    fillLight.position.set(0, -10, 20);
    scene.add(fillLight);

    // Hangar turntable floor disc & subtle technical grid ring
    const floorGeo = new THREE.CircleGeometry(64, 64);
    const floorMat = new THREE.MeshStandardMaterial({
      color: '#0f1c2e',
      roughness: 0.55,
      metalness: 0.25,
    });
    const floorMesh = new THREE.Mesh(floorGeo, floorMat);
    floorMesh.rotation.x = -Math.PI / 2;
    floorMesh.position.y = -0.05;
    scene.add(floorMesh);

    const ringGeo = new THREE.RingGeometry(18, 18.25, 64);
    const ringMat = new THREE.MeshBasicMaterial({
      color: '#38bdf8',
      transparent: true,
      opacity: 0.25,
      side: THREE.DoubleSide,
    });
    const ringMesh = new THREE.Mesh(ringGeo, ringMat);
    ringMesh.rotation.x = -Math.PI / 2;
    ringMesh.position.y = 0.01;
    scene.add(ringMesh);

    const outerRingGeo = new THREE.RingGeometry(36, 36.25, 64);
    const outerRingMesh = new THREE.Mesh(outerRingGeo, ringMat);
    outerRingMesh.rotation.x = -Math.PI / 2;
    outerRingMesh.position.y = 0.01;
    scene.add(outerRingMesh);

    // Build actual 3D aircraft model
    const model = createBoeing737(livery, aircraftId);
    if (customization) {
      model.applyCustomization(customization);
      model.setCabinLighting(customization.cabinLighting);
    }
    scene.add(model.root);
    modelRef.current = model;
    aircraftIdRef.current = aircraftId;

    const applyVisibility = () => {
      const mode = viewModeRef.current;
      model.exteriorGroup.visible = mode === 'exterior';
      model.cockpitGroup.visible = mode === 'cockpit';
      model.cabinGroup.visible = mode === 'interior';
      floorMesh.visible = mode === 'exterior';
      ringMesh.visible = mode === 'exterior';
      outerRingMesh.visible = mode === 'exterior';
    };
    applyVisibility();

    const fit = getExteriorDistance(aircraftId);
    orbitRef.current.distance = fit.dist;

    // Context lost/restored safety
    const onContextLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const onContextRestored = () => {
      setContextLost(false);
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    // ResizeObserver for responsive canvas
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(200, Math.floor(entry.contentRect.width));
        const h = Math.max(160, Math.floor(entry.contentRect.height));
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
      }
    });
    ro.observe(container);

    // Pointer orbit & wheel zoom
    const domEl = renderer.domElement;
    const onPointerDown = (e: PointerEvent) => {
      orbitRef.current.dragging = true;
      orbitRef.current.autoSpin = false;
      orbitRef.current.lastX = e.clientX;
      orbitRef.current.lastY = e.clientY;
      domEl.setPointerCapture(e.pointerId);
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!orbitRef.current.dragging) return;
      const dx = e.clientX - orbitRef.current.lastX;
      const dy = e.clientY - orbitRef.current.lastY;
      orbitRef.current.lastX = e.clientX;
      orbitRef.current.lastY = e.clientY;
      orbitRef.current.yaw -= dx * 0.0085;
      orbitRef.current.pitch = Math.max(
        -0.55,
        Math.min(1.15, orbitRef.current.pitch + dy * 0.0065)
      );
    };
    const onPointerUp = (e: PointerEvent) => {
      orbitRef.current.dragging = false;
      try {
        domEl.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore
      }
    };
    const onWheel = (e: WheelEvent) => {
      if (viewModeRef.current !== 'exterior') return;
      e.preventDefault();
      const baseDist = getExteriorDistance(aircraftIdRef.current).dist;
      orbitRef.current.distance = Math.max(
        baseDist * 0.42,
        Math.min(baseDist * 2.1, orbitRef.current.distance + e.deltaY * 0.03)
      );
    };

    domEl.addEventListener('pointerdown', onPointerDown);
    domEl.addEventListener('pointermove', onPointerMove);
    domEl.addEventListener('pointerup', onPointerUp);
    domEl.addEventListener('pointercancel', onPointerUp);
    domEl.addEventListener('wheel', onWheel, { passive: false });

    let rafId = 0;
    let lastTime = performance.now();
    const frameIntervalMs = isSoftwareGpu ? 66 : 0; // throttle on software WebGL
    let lastRenderMs = 0;

    const animate = (now: number) => {
      rafId = requestAnimationFrame(animate);
      if (frameIntervalMs > 0 && now - lastRenderMs < frameIntervalMs) return;
      lastRenderMs = now;
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      applyVisibility();
      const mode = viewModeRef.current;

      if (mode === 'exterior') {
        if (orbitRef.current.autoSpin && !orbitRef.current.dragging) {
          orbitRef.current.yaw += dt * 0.28;
        }
        const fitCur = getExteriorDistance(aircraftIdRef.current);
        const r = orbitRef.current.distance;
        const p = Math.max(0.04, Math.min(1.1, orbitRef.current.pitch));
        const y = orbitRef.current.yaw;
        camera.fov = 44;
        camera.updateProjectionMatrix();
        camera.position.set(
          Math.sin(y) * Math.cos(p) * r,
          fitCur.targetY + Math.sin(p) * r,
          Math.cos(y) * Math.cos(p) * r
        );
        camera.lookAt(0, fitCur.targetY, 0);
      } else if (mode === 'cockpit') {
        camera.fov = 66;
        camera.updateProjectionMatrix();
        camera.position.set(-0.42, 0.92, -16.15);
        const lookX = -0.42 + Math.sin(orbitRef.current.yaw) * 4.0;
        const lookY = 0.72 - Math.sin(orbitRef.current.pitch) * 2.2;
        const lookZ = -16.15 - Math.cos(orbitRef.current.yaw) * 4.0;
        camera.lookAt(lookX, lookY, lookZ);
      } else {
        // Interior passenger cabin view centered inside the active cabin
        camera.fov = 68;
        camera.updateProjectionMatrix();
        const meta = model.getCabinLayoutMeta();
        const deck = meta.decks[0];
        const eyeY = deck ? deck.eyeY : 1.7;
        const eyeZ = deck ? (deck.zMin + deck.zMax) * 0.5 + 1.8 : 2.0;
        camera.position.set(0, eyeY, eyeZ);
        const lookX = Math.sin(orbitRef.current.yaw) * 6.0;
        const lookY = eyeY - Math.sin(orbitRef.current.pitch) * 2.4;
        const lookZ = eyeZ - Math.cos(orbitRef.current.yaw) * 6.0;
        camera.lookAt(lookX, lookY, lookZ);
      }

      renderer.render(scene, camera);
    };
    rafId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      domEl.removeEventListener('pointerdown', onPointerDown);
      domEl.removeEventListener('pointermove', onPointerMove);
      domEl.removeEventListener('pointerup', onPointerUp);
      domEl.removeEventListener('pointercancel', onPointerUp);
      domEl.removeEventListener('wheel', onWheel);
      domEl.removeEventListener('webglcontextlost', onContextLost);
      domEl.removeEventListener('webglcontextrestored', onContextRestored);
      model.dispose();
      modelRef.current = null;
      floorGeo.dispose();
      floorMat.dispose();
      ringGeo.dispose();
      outerRingGeo.dispose();
      ringMat.dispose();
      envTex.dispose();
      pmrem.dispose();
      renderer.dispose();
    };
    // Mount WebGL canvas once; variant/livery/customization update live via effects below!
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Live variant switching without recreating WebGL context
  useEffect(() => {
    aircraftIdRef.current = aircraftId;
    const model = modelRef.current;
    if (!model) return;
    model.setAircraftVariant(aircraftId);
    const fit = getExteriorDistance(aircraftId);
    if (viewModeRef.current === 'exterior') {
      orbitRef.current.distance = fit.dist;
    }
  }, [aircraftId]);

  // Live livery sync
  useEffect(() => {
    const model = modelRef.current;
    if (!model) return;
    model.applyLivery(livery);
  }, [livery]);

  // Live customization sync
  useEffect(() => {
    const model = modelRef.current;
    if (!model) return;
    model.applyCustomization(customization ?? null);
    if (customization) {
      model.setCabinLighting(customization.cabinLighting);
    }
  }, [customization]);

  const spec = AIRCRAFT_FLEET[aircraftId];

  const handleResetView = () => {
    const fit = getExteriorDistance(aircraftId);
    orbitRef.current.yaw = 0.65;
    orbitRef.current.pitch = 0.22;
    orbitRef.current.distance = fit.dist;
    orbitRef.current.autoSpin = viewMode === 'exterior';
  };

  return (
    <div
      className={`relative w-full ${heightClass} rounded-xl border border-slate-700/80 bg-[#091322] overflow-hidden select-none`}
    >
      <div ref={containerRef} className="h-full w-full cursor-grab active:cursor-grabbing" />

      {contextLost && (
        <div className="absolute inset-0 flex items-center justify-center bg-slate-950/90 text-xs text-amber-300 font-mono-num">
          Restoring 3D Hangar WebGL Context…
        </div>
      )}

      {/* Top-Left Spec Label */}
      <div className="pointer-events-none absolute left-3 top-3 rounded-lg border border-slate-700/80 bg-slate-950/85 px-2.5 py-1.5">
        <div className="font-display text-xs font-bold text-white leading-tight">
          {spec?.name || aircraftId.toUpperCase()}
        </div>
        <div className="font-mono-num text-[10px] text-sky-300">
          {spec?.category} · Drag to Orbit{viewMode === 'exterior' ? ' · Scroll to Zoom' : ''}
        </div>
      </div>

      {/* View Mode Switcher */}
      {showViewControls && (
        <div className="absolute bottom-3 left-3 right-3 flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex rounded-lg border border-slate-700/80 bg-slate-950/90 p-1 gap-1">
            <button
              type="button"
              onClick={() => setViewMode('exterior')}
              className={`flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                viewMode === 'exterior'
                  ? 'bg-sky-500 text-slate-950'
                  : 'text-slate-300 hover:bg-slate-800 hover:text-white'
              }`}
            >
              <Plane className="w-3.5 h-3.5" />
              <span>Exterior</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('cockpit')}
              className={`flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                viewMode === 'cockpit'
                  ? 'bg-sky-500 text-slate-950'
                  : 'text-slate-300 hover:bg-slate-800 hover:text-white'
              }`}
            >
              <Gauge className="w-3.5 h-3.5" />
              <span>Cockpit</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('interior')}
              className={`flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                viewMode === 'interior'
                  ? 'bg-sky-500 text-slate-950'
                  : 'text-slate-300 hover:bg-slate-800 hover:text-white'
              }`}
            >
              <Sofa className="w-3.5 h-3.5" />
              <span>Cabin Interior</span>
            </button>
          </div>

          <button
            type="button"
            onClick={handleResetView}
            title="Reset Camera Orbit"
            className="inline-flex items-center gap-1 rounded-lg border border-slate-700/80 bg-slate-950/90 px-2.5 py-1.5 text-[11px] font-semibold text-slate-300 hover:border-sky-400 hover:text-white cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Reset View</span>
          </button>
        </div>
      )}

      {!showViewControls && (
        <div className="pointer-events-none absolute bottom-2.5 right-3 flex items-center gap-1 rounded bg-slate-950/80 px-2 py-0.5 text-[10px] font-mono-num text-slate-300">
          <Eye className="w-3 h-3 text-sky-400" />
          <span>3D Interactive</span>
        </div>
      )}
    </div>
  );
};
