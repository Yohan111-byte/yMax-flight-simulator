import React, { useEffect, useRef, useState } from 'react';
import {
  Compass,
  Flame,
  Fuel,
  MessageSquare,
  Minus,
  Play,
  Plus,
  Power,
  Radio,
  RotateCcw,
  Send,
  ShieldAlert,
  Square,
  Truck,
  X,
} from 'lucide-react';
import {
  ATCMessage,
  AirportData,
  AutobrakeMode,
  ChatMessageItem,
  CrashReport,
  FlightPlan,
  FlightReplayFrame,
  FlightState,
  GroundOpsState,
  OverheadSystemsState,
  TerrainProvider,
} from '../types/flight';
import { computeGPSReadout } from '../sim/GPSSystem';
import { getAirportFrequencies } from '../sim/ATCSystem';
import { WORLD_AIRPORTS } from '../data/airports';
import { GoogleEarth3DInteractiveMap } from './GoogleEarth3DLayer';

type MiniMapLayer = 'google-earth-3d' | 'google-sat' | 'satellite' | 'streets' | 'topo';

const miniMapTileCache = new Map<string, HTMLImageElement>();

function miniMapTileUrl(layer: MiniMapLayer, z: number, x: number, y: number): string {
  if (layer === 'google-sat') {
    return `/api/maps/tile/${z}/${x}/${y}`;
  }
  if (layer === 'satellite') {
    return `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${x}`;
  }
  if (layer === 'streets') {
    return `https://tile.openstreetmap.org/${z}/${x}/${y}.png`;
  }
  return `https://a.tile.opentopomap.org/${z}/${x}/${y}.png`;
}

function latLonToMercWorld(lat: number, lon: number, zoom: number): { x: number; y: number } {
  const scale = 256 * Math.pow(2, zoom);
  const x = ((lon + 180) / 360) * scale;
  const clampedLat = Math.max(-84, Math.min(84, lat));
  const rad = (clampedLat * Math.PI) / 180;
  const y = ((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) * scale;
  return { x, y };
}

const SatelliteMiniMap: React.FC<{
  state: FlightState;
  flightPlan: FlightPlan | null;
}> = ({ state, flightPlan }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const trailRef = useRef<Array<{ lat: number; lon: number }>>([]);
  const [zoom, setZoom] = useState<number>(13);
  const [layer, setLayer] = useState<MiniMapLayer>('google-earth-3d');
  const [tileRev, setTileRev] = useState<number>(0);

  // Record aircraft breadcrumb trail
  useEffect(() => {
    const trail = trailRef.current;
    const last = trail[trail.length - 1];
    if (
      !last ||
      Math.hypot(state.lat - last.lat, state.lon - last.lon) > 0.0005
    ) {
      if (last && Math.hypot(state.lat - last.lat, state.lon - last.lon) > 0.8) {
        trail.length = 0; // Reset trail on long teleport
      }
      trail.push({ lat: state.lat, lon: state.lon });
      if (trail.length > 260) trail.shift();
    }
  }, [state.lat, state.lon]);

  useEffect(() => {
    if (layer === 'google-earth-3d') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    const center = latLonToMercWorld(state.lat, state.lon, zoom);
    const maxTile = Math.pow(2, zoom);

    ctx.fillStyle = '#071426';
    ctx.fillRect(0, 0, w, h);

    const minTx = Math.floor((center.x - w * 0.5) / 256);
    const maxTx = Math.floor((center.x + w * 0.5) / 256);
    const minTy = Math.floor((center.y - h * 0.5) / 256);
    const maxTy = Math.floor((center.y + h * 0.5) / 256);

    for (let tx = minTx; tx <= maxTx; tx++) {
      for (let ty = minTy; ty <= maxTy; ty++) {
        if (ty < 0 || ty >= maxTile) continue;
        const wrappedTx = ((tx % maxTile) + maxTile) % maxTile;
        const key = `${layer}/${zoom}/${wrappedTx}/${ty}`;
        let img = miniMapTileCache.get(key);
        if (!img) {
          img = new Image();
          img.crossOrigin = 'anonymous';
          img.onload = () => setTileRev((r) => r + 1);
          img.src = miniMapTileUrl(layer, zoom, wrappedTx, ty);
          miniMapTileCache.set(key, img);
        }
        const drawX = Math.floor(tx * 256 - center.x + w * 0.5);
        const drawY = Math.floor(ty * 256 - center.y + h * 0.5);
        if (img.complete && img.naturalWidth > 0) {
          ctx.drawImage(img, drawX, drawY, 256, 256);
        } else {
          ctx.fillStyle = '#0d1d34';
          ctx.fillRect(drawX, drawY, 256, 256);
          ctx.strokeStyle = 'rgba(56, 189, 248, 0.14)';
          ctx.strokeRect(drawX, drawY, 256, 256);
        }
      }
    }

    const toScreen = (lat: number, lon: number) => {
      const pt = latLonToMercWorld(lat, lon, zoom);
      return {
        x: pt.x - center.x + w * 0.5,
        y: pt.y - center.y + h * 0.5,
      };
    };

    // Active flight plan route
    if (flightPlan && flightPlan.waypoints.length > 0) {
      ctx.strokeStyle = '#e879f9';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      flightPlan.waypoints.forEach((wp, idx) => {
        const p = toScreen(wp.lat, wp.lon);
        if (idx === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      });
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Recorded flight trail
    const trail = trailRef.current;
    if (trail.length > 1) {
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      trail.forEach((pt, idx) => {
        const p = toScreen(pt.lat, pt.lon);
        if (idx === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      });
      ctx.stroke();
    }

    // Nearby airports within view
    ctx.font = 'bold 10px monospace';
    for (const ap of WORLD_AIRPORTS) {
      const p = toScreen(ap.lat, ap.lon);
      if (p.x < -30 || p.x > w + 30 || p.y < -20 || p.y > h + 20) continue;
      ctx.fillStyle = '#22c55e';
      ctx.strokeStyle = '#020617';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = 'rgba(2, 6, 23, 0.8)';
      ctx.fillRect(p.x + 6, p.y - 8, 34, 13);
      ctx.fillStyle = '#f8fafc';
      ctx.fillText(ap.icao, p.x + 8, p.y + 2);
    }

    // Heading vector line
    const hdgSin = Math.sin(state.headingRad);
    const hdgCos = Math.cos(state.headingRad);
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.9)';
    ctx.lineWidth = 1.6;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.moveTo(w * 0.5, h * 0.5);
    ctx.lineTo(w * 0.5 + hdgSin * 68, h * 0.5 - hdgCos * 68);
    ctx.stroke();
    ctx.setLineDash([]);

    // Rotating aircraft marker at map center
    ctx.save();
    ctx.translate(w * 0.5, h * 0.5);
    ctx.rotate(state.headingRad);
    ctx.fillStyle = '#facc15';
    ctx.strokeStyle = '#020617';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, -10);
    ctx.lineTo(2.4, -2);
    ctx.lineTo(10, 2.5);
    ctx.lineTo(10, 4.5);
    ctx.lineTo(2.2, 2.8);
    ctx.lineTo(1.8, 7.5);
    ctx.lineTo(4.8, 9.5);
    ctx.lineTo(4.8, 11);
    ctx.lineTo(0, 9.6);
    ctx.lineTo(-4.8, 11);
    ctx.lineTo(-4.8, 9.5);
    ctx.lineTo(-1.8, 7.5);
    ctx.lineTo(-2.2, 2.8);
    ctx.lineTo(-10, 4.5);
    ctx.lineTo(-10, 2.5);
    ctx.lineTo(-2.4, -2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }, [state.lat, state.lon, state.headingRad, flightPlan, zoom, layer, tileRev]);

  const hdgDeg = Math.round(((state.headingRad * 180) / Math.PI + 360) % 360);
  const earthRangeM = Math.max(400, Math.round(Math.pow(2, 18 - zoom) * 85));

  return (
    <div className="relative mt-2 overflow-hidden rounded-lg border border-slate-700/90 bg-slate-950">
      <div className="w-full h-[210px]">
        <GoogleEarth3DInteractiveMap
          lat={state.lat}
          lng={state.lon}
          altitudeM={Math.max(40, state.altitudeMeters)}
          headingDeg={hdgDeg}
          rangeM={earthRangeM}
          tiltDeg={64}
          followLive={true}
        />
      </div>

      {/* Top-Right Range Zoom Controls */}
      <div className="absolute right-1.5 top-1.5 z-10 flex items-center gap-1 rounded bg-slate-950/90 p-0.5 border border-slate-700/80">
        <button
          onClick={() => setZoom((z) => Math.max(8, z - 1))}
          className="rounded p-1 text-slate-200 hover:bg-slate-800"
          title="Zoom Out"
        >
          <Minus className="w-3 h-3" />
        </button>
        <span className="font-mono-num text-[10px] text-emerald-300 px-0.5">Z{zoom}</span>
        <button
          onClick={() => setZoom((z) => Math.min(16, z + 1))}
          className="rounded p-1 text-slate-200 hover:bg-slate-800"
          title="Zoom In"
        >
          <Plus className="w-3 h-3" />
        </button>
      </div>

      <div className="absolute bottom-1.5 left-1.5 z-10 rounded bg-slate-950/85 px-1.5 py-0.5 font-mono-num text-[9px] text-emerald-300 border border-slate-800">
        GOOGLE EARTH 3D SATELLITE
      </div>
    </div>
  );
};

interface OverheadPanelModalProps {
  overhead: OverheadSystemsState;
  groundOps: GroundOpsState;
  onGround: boolean;
  terrainProvider: TerrainProvider;
  touchscreenMode: boolean;
  autobrake: AutobrakeMode;
  onChangeTerrainProvider: (provider: TerrainProvider) => void;
  onToggleTouchscreenMode: () => void;
  onChangeAutobrake: (mode: AutobrakeMode) => void;
  onJettisonFuel: () => void;
  onRefuelFull: () => void;
  onUpdateOverhead: (patch: Partial<OverheadSystemsState>) => void;
  onUpdateGroundOps: (patch: Partial<GroundOpsState>) => void;
  onClose: () => void;
}

export const OverheadPanelModal: React.FC<OverheadPanelModalProps> = ({
  overhead,
  groundOps,
  onGround,
  terrainProvider,
  touchscreenMode,
  autobrake,
  onChangeTerrainProvider,
  onToggleTouchscreenMode,
  onChangeAutobrake,
  onJettisonFuel,
  onRefuelFull,
  onUpdateOverhead,
  onUpdateGroundOps,
  onClose,
}) => {
  const toggleBtn = (
    label: string,
    sub: string,
    active: boolean,
    onClick: () => void,
    danger = false
  ) => (
    <button
      onClick={onClick}
      className={`flex flex-col items-start justify-between rounded-lg border p-2.5 text-left transition-colors ${
        danger
          ? active
            ? 'border-red-500 bg-red-950/80 text-red-200'
            : 'border-slate-800 bg-slate-900/90 text-slate-400 hover:border-red-500/50'
          : active
          ? 'border-emerald-500/70 bg-emerald-950/50 text-emerald-200'
          : 'border-slate-800 bg-slate-900/90 text-slate-400 hover:border-slate-700'
      }`}
    >
      <div className="flex w-full items-center justify-between">
        <span className="text-[10px] font-mono-num uppercase tracking-wider text-slate-400">
          {sub}
        </span>
        <span
          className={`px-1.5 py-0.5 rounded text-[10px] font-mono-num font-bold ${
            danger
              ? active
                ? 'bg-red-500 text-slate-950'
                : 'bg-slate-800 text-slate-400'
              : active
              ? 'bg-emerald-500 text-slate-950'
              : 'bg-amber-500/20 text-amber-300'
          }`}
        >
          {danger ? (active ? 'FAULT' : 'NORM') : active ? 'ON' : 'OFF'}
        </span>
      </div>
      <div className="mt-1.5 font-display text-xs font-semibold text-white">{label}</div>
    </button>
  );

  return (
    <div
      data-tour="panel-overhead"
      className="pointer-events-auto fixed right-4 top-16 z-20 w-[450px] max-w-[calc(100vw-2rem)] max-h-[calc(100vh-5.5rem)] overflow-y-auto rounded-xl border border-slate-700/90 bg-slate-950/96 p-4 shadow-2xl"
    >
      <div className="flex items-center justify-between border-b border-slate-800 pb-2.5">
        <div className="flex items-center gap-2">
          <Power className="w-4 h-4 text-sky-400" />
          <h3 className="font-display text-sm font-bold tracking-wide text-white">
            SYSTEMS, GROUND OPS & CONTROLS
          </h3>
        </div>
        <button
          onClick={onClose}
          className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Touchscreen Cockpit Mode (Default OFF) & 3D World Map Switcher (Esri Default vs OpenStreetMap) */}
      <div data-tour="panel-overhead-map-touch" className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2">
        <button
          onClick={onToggleTouchscreenMode}
          className={`flex flex-col items-start justify-between rounded-lg border p-2.5 text-left transition-colors ${
            touchscreenMode
              ? 'border-sky-400 bg-sky-950/60 text-white'
              : 'border-slate-800 bg-slate-900/90 text-slate-300 hover:border-slate-700'
          }`}
        >
          <div className="flex w-full items-center justify-between">
            <span className="text-[10px] font-mono-num uppercase tracking-wider text-slate-400">
              COCKPIT INPUT
            </span>
            <span
              className={`px-1.5 py-0.5 rounded text-[10px] font-mono-num font-bold ${
                touchscreenMode
                  ? 'bg-sky-400 text-slate-950'
                  : 'bg-slate-800 text-slate-400'
              }`}
            >
              {touchscreenMode ? 'ACTIVE' : 'OFF'}
            </span>
          </div>
          <div className="mt-1 font-display text-xs font-bold text-white">
            Touchscreen Mode
          </div>
          <div className="text-[10px] text-slate-400 mt-0.5">
            Full virtual yoke, throttle & pedals
          </div>
        </button>

        <div className="rounded-lg border border-emerald-500/35 bg-emerald-950/20 p-2.5 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] font-mono-num uppercase tracking-wider text-emerald-400">
              3D WORLD MAP
            </span>
            <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 font-mono-num text-[9px] font-bold text-emerald-300">
              ACTIVE
            </span>
          </div>
          <div className="mt-1 font-display text-xs font-bold text-white">
            Google Earth 3D
          </div>
          <div className="text-[10px] text-slate-400 mt-0.5">
            Photorealistic worldwide 3D satellite Earth
          </div>
        </div>
      </div>

      {/* Autobrake Selector & Fuel Emergency Controls */}
      <div className="mt-3 border-t border-slate-800 pt-2.5">
        <div className="flex items-center justify-between mb-1.5">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-amber-300">
            Autobrake & Fuel Control
          </span>
          <div className="flex gap-1.5">
            <button
              onClick={onJettisonFuel}
              className="rounded border border-amber-500/40 bg-amber-950/35 px-2 py-0.5 text-[10px] font-mono-num font-bold text-amber-300 hover:bg-amber-500 hover:text-slate-950"
            >
              Jettison -15%
            </button>
            <button
              onClick={onRefuelFull}
              className="rounded border border-emerald-500/40 bg-emerald-950/35 px-2 py-0.5 text-[10px] font-mono-num font-bold text-emerald-300 hover:bg-emerald-500 hover:text-slate-950"
            >
              Quick Refuel 100%
            </button>
          </div>
        </div>
        <div className="grid grid-cols-6 gap-1">
          {(['off', 'rto', '1', '2', '3', 'max'] as AutobrakeMode[]).map((mode) => (
            <button
              key={mode}
              onClick={() => onChangeAutobrake(mode)}
              className={`rounded-md py-1.5 font-mono-num text-[11px] font-bold uppercase transition-colors ${
                autobrake === mode
                  ? 'bg-amber-500 text-slate-950'
                  : 'bg-slate-900 border border-slate-800 text-slate-300 hover:text-white'
              }`}
            >
              {mode}
            </button>
          ))}
        </div>
      </div>

      {/* Electrical, APU & Engines */}
      <div className="mt-3">
        <div className="text-[11px] font-semibold uppercase tracking-wider text-sky-400 mb-1.5">
          Electrical, APU & Engine Master
        </div>
        <div className="grid grid-cols-3 gap-2">
          {toggleBtn('BATT MASTER', 'DC BUS', overhead.batteryMaster, () =>
            onUpdateOverhead({ batteryMaster: !overhead.batteryMaster })
          )}
          {toggleBtn('APU MASTER', 'BLEED/GEN', overhead.apuMaster, () =>
            onUpdateOverhead({
              apuMaster: !overhead.apuMaster,
              apuBleed: !overhead.apuMaster,
            })
          )}
          {toggleBtn('SEATBELT SIGN', 'CABIN', overhead.seatbeltSigns, () =>
            onUpdateOverhead({ seatbeltSigns: !overhead.seatbeltSigns })
          )}
          {toggleBtn('ENGINE 1 RUN', 'LEFT GEN', overhead.engine1Running, () =>
            onUpdateOverhead({
              engine1Running: !overhead.engine1Running,
              gen1: !overhead.engine1Running,
            })
          )}
          {toggleBtn('ENGINE 2 RUN', 'RIGHT GEN', overhead.engine2Running, () =>
            onUpdateOverhead({
              engine2Running: !overhead.engine2Running,
              gen2: !overhead.engine2Running,
            })
          )}
          {toggleBtn('ANTI-ICE', 'WING + ENG', overhead.wingAntiIce, () =>
            onUpdateOverhead({
              wingAntiIce: !overhead.wingAntiIce,
              engAntiIce: !overhead.wingAntiIce,
            })
          )}
        </div>
      </div>

      {/* Fuel Pumps & Hydraulics */}
      <div className="mt-3">
        <div className="text-[11px] font-semibold uppercase tracking-wider text-sky-400 mb-1.5">
          Fuel Pumps, Hydraulics & Cabin Air
        </div>
        <div className="grid grid-cols-3 gap-2">
          {toggleBtn('FUEL PUMP L', 'AFT/FWD', overhead.fuelPumpLeft, () =>
            onUpdateOverhead({ fuelPumpLeft: !overhead.fuelPumpLeft })
          )}
          {toggleBtn('FUEL PUMP CTR', 'CENTER TANK', overhead.fuelPumpCenter, () =>
            onUpdateOverhead({ fuelPumpCenter: !overhead.fuelPumpCenter })
          )}
          {toggleBtn('FUEL PUMP R', 'AFT/FWD', overhead.fuelPumpRight, () =>
            onUpdateOverhead({ fuelPumpRight: !overhead.fuelPumpRight })
          )}
          {toggleBtn('HYD SYS A', '3000 PSI', overhead.hydElecA, () =>
            onUpdateOverhead({ hydElecA: !overhead.hydElecA })
          )}
          {toggleBtn('HYD SYS B', '3000 PSI', overhead.hydElecB, () =>
            onUpdateOverhead({ hydElecB: !overhead.hydElecB })
          )}
          {toggleBtn('APU BLEED', 'CABIN AIR', overhead.apuBleed, () =>
            onUpdateOverhead({
              apuBleed: !overhead.apuBleed,
            })
          )}
        </div>
      </div>

      {/* Airport Ground Services */}
      <div className="mt-3 border-t border-slate-800 pt-2.5">
        <div className="flex items-center justify-between mb-1.5">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-emerald-400 flex items-center gap-1.5">
            <Truck className="w-3.5 h-3.5" /> Airport Ground Services
          </span>
          <span className="text-[10px] text-slate-400">
            {onGround ? 'Aircraft on Ground — Services Available' : 'Available on Ground Only'}
          </span>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <button
            disabled={!onGround}
            onClick={() => onUpdateGroundOps({ pushbackActive: !groundOps.pushbackActive })}
            className={`flex items-center justify-between rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${
              groundOps.pushbackActive
                ? 'border-amber-400 bg-amber-500 text-slate-950'
                : 'border-slate-800 bg-slate-900 text-slate-200 hover:bg-slate-800 disabled:opacity-40'
            }`}
          >
            <span>Pushback Tug</span>
            <span className="font-mono-num text-[10px]">
              {groundOps.pushbackActive ? 'ACTIVE' : 'CALL'}
            </span>
          </button>

          <button
            disabled={!onGround}
            onClick={() =>
              onUpdateGroundOps({ fuelTruckConnected: !groundOps.fuelTruckConnected })
            }
            className={`flex items-center justify-between rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${
              groundOps.fuelTruckConnected
                ? 'border-emerald-400 bg-emerald-500 text-slate-950'
                : 'border-slate-800 bg-slate-900 text-slate-200 hover:bg-slate-800 disabled:opacity-40'
            }`}
          >
            <span className="flex items-center gap-1">
              <Fuel className="w-3.5 h-3.5" /> Fuel Truck Refuel
            </span>
            <span className="font-mono-num text-[10px]">
              {groundOps.fuelTruckConnected ? 'PUMPING' : 'CALL'}
            </span>
          </button>
        </div>
      </div>

      {/* Emergency & System Failure Simulation */}
      <div className="mt-3 border-t border-slate-800 pt-2.5">
        <div className="text-[11px] font-semibold uppercase tracking-wider text-red-400 mb-1.5 flex items-center gap-1.5">
          <Flame className="w-3.5 h-3.5" /> Emergency & Failure Training Simulator
        </div>
        <div className="grid grid-cols-3 gap-2">
          {toggleBtn(
            'ENG 1 FIRE',
            'FAIL SIM',
            overhead.simEngine1Fire,
            () =>
              onUpdateOverhead({
                simEngine1Fire: !overhead.simEngine1Fire,
                engine1Running: overhead.simEngine1Fire,
              }),
            true
          )}
          {toggleBtn(
            'HYD PRESS LOW',
            'FAIL SIM',
            overhead.simHydraulicLeak,
            () =>
              onUpdateOverhead({
                simHydraulicLeak: !overhead.simHydraulicLeak,
                hydElecA: overhead.simHydraulicLeak,
                hydElecB: overhead.simHydraulicLeak,
              }),
            true
          )}
          {toggleBtn(
            'GEAR JAMMED',
            'FAIL SIM',
            overhead.simGearJam,
            () => onUpdateOverhead({ simGearJam: !overhead.simGearJam }),
            true
          )}
        </div>
      </div>
    </div>
  );
};

interface ATCPanelModalProps {
  messages: ATCMessage[];
  departure: AirportData;
  onSendAction: (
    action:
      | 'REQUEST_IFR_CLEARANCE'
      | 'REQUEST_TAXI'
      | 'REQUEST_TAKEOFF'
      | 'REQUEST_VECTORS'
      | 'REQUEST_LANDING'
  ) => void;
  onClose: () => void;
}

export const ATCPanelModal: React.FC<ATCPanelModalProps> = ({
  messages,
  departure,
  onSendAction,
  onClose,
}) => {
  const freqs = getAirportFrequencies(departure);

  return (
    <div
      data-tour="panel-atc"
      className="pointer-events-auto fixed left-4 top-16 z-20 w-[410px] max-w-[calc(100vw-2rem)] rounded-xl border border-slate-700/90 bg-slate-950/96 p-4 shadow-2xl"
    >
      <div className="flex items-center justify-between border-b border-slate-800 pb-2.5">
        <div className="flex items-center gap-2">
          <Radio className="w-4 h-4 text-emerald-400" />
          <div>
            <h3 className="font-display text-sm font-bold tracking-wide text-white">
              VHF ATC COMMUNICATIONS — {departure.icao}
            </h3>
            <p className="text-[10px] font-mono-num text-slate-400">
              TWR {freqs.tower} · GND {freqs.ground} · APP {freqs.approach} · CTR {freqs.center}
            </p>
          </div>
        </div>
        <button
          onClick={onClose}
          className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="mt-2.5 h-48 overflow-y-auto rounded-lg border border-slate-800 bg-slate-900/90 p-2.5 space-y-2 text-xs">
        {messages.map((m) => (
          <div
            key={m.id}
            className={`rounded-lg p-2 ${
              m.sender === 'PILOT'
                ? 'bg-sky-950/60 border border-sky-800/60 text-sky-200 ml-4'
                : 'bg-slate-950/90 border border-slate-800 text-emerald-300 mr-4'
            }`}
          >
            <div className="flex items-center justify-between text-[10px] font-mono-num text-slate-400 mb-0.5">
              <span>
                {m.station} · {m.frequency} MHz
              </span>
              <span>{m.timestamp}</span>
            </div>
            <div className="leading-snug">{m.text}</div>
          </div>
        ))}
      </div>

      <div className="mt-3 grid grid-cols-2 gap-1.5">
        <button
          onClick={() => onSendAction('REQUEST_IFR_CLEARANCE')}
          className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-2 text-left text-xs font-medium text-slate-200 hover:border-sky-500 hover:bg-slate-800"
        >
          <div className="text-[10px] font-mono-num text-sky-400">{freqs.clearance} MHz</div>
          <div>1. Req IFR Clearance</div>
        </button>
        <button
          onClick={() => onSendAction('REQUEST_TAXI')}
          className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-2 text-left text-xs font-medium text-slate-200 hover:border-sky-500 hover:bg-slate-800"
        >
          <div className="text-[10px] font-mono-num text-sky-400">{freqs.ground} MHz</div>
          <div>2. Req Taxi to Runway</div>
        </button>
        <button
          onClick={() => onSendAction('REQUEST_TAKEOFF')}
          className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-2 text-left text-xs font-medium text-slate-200 hover:border-emerald-500 hover:bg-slate-800"
        >
          <div className="text-[10px] font-mono-num text-emerald-400">{freqs.tower} MHz</div>
          <div>3. Ready for Takeoff</div>
        </button>
        <button
          onClick={() => onSendAction('REQUEST_VECTORS')}
          className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-2 text-left text-xs font-medium text-slate-200 hover:border-sky-500 hover:bg-slate-800"
        >
          <div className="text-[10px] font-mono-num text-sky-400">{freqs.center} MHz</div>
          <div>4. Req Nav Vectors</div>
        </button>
        <button
          onClick={() => onSendAction('REQUEST_LANDING')}
          className="col-span-2 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-2 text-left text-xs font-medium text-slate-200 hover:border-amber-500 hover:bg-slate-800"
        >
          <div className="text-[10px] font-mono-num text-amber-400">{freqs.approach} MHz</div>
          <div>5. Inbound Final — Request Landing Clearance</div>
        </button>
      </div>
    </div>
  );
};

interface GPSAndChatFloatingProps {
  showGps: boolean;
  showChat: boolean;
  state: FlightState;
  flightPlan: FlightPlan | null;
  chatMessages: ChatMessageItem[];
  onlineCount: number;
  serverName: string;
  onDirectToAirport: (airport: AirportData) => void;
  onSendChat: (text: string, channel: 'GLOBAL' | 'SERVER' | 'ATC') => void;
  onCloseGps: () => void;
  onCloseChat: () => void;
}

export const GPSAndChatFloating: React.FC<GPSAndChatFloatingProps> = ({
  showGps,
  showChat,
  state,
  flightPlan,
  chatMessages,
  onlineCount,
  serverName,
  onDirectToAirport,
  onSendChat,
  onCloseGps,
  onCloseChat,
}) => {
  const [chatInput, setChatInput] = useState('');
  const [channel, setChannel] = useState<'GLOBAL' | 'SERVER' | 'ATC'>('GLOBAL');
  const [viewFilter, setViewFilter] = useState<'ALL' | 'GLOBAL' | 'SERVER' | 'ATC'>('ALL');
  const chatScrollRef = useRef<HTMLDivElement | null>(null);
  const chatInputRef = useRef<HTMLInputElement | null>(null);

  const navSummary = computeGPSReadout(state, flightPlan);

  const filteredMessages =
    viewFilter === 'ALL'
      ? chatMessages
      : chatMessages.filter((m) => m.channel === viewFilter);

  useEffect(() => {
    if (showChat && chatScrollRef.current) {
      chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
    }
  }, [showChat, filteredMessages.length]);

  useEffect(() => {
    if (showChat) {
      const id = window.setTimeout(() => chatInputRef.current?.focus(), 60);
      return () => window.clearTimeout(id);
    }
  }, [showChat]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = chatInput.trim();
    if (!trimmed) return;
    onSendChat(trimmed, channel);
    setChatInput('');
  };

  const formatChatTime = (ts: string) => {
    if (!ts) return '';
    if (/^\d{2}:\d{2}(:\d{2})?Z?$/.test(ts)) return ts.slice(0, 5);
    const d = new Date(ts);
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };

  return (
    <>
      {showGps && (
        <div
          data-tour="panel-gps"
          className="pointer-events-auto fixed right-4 bottom-24 z-20 w-[348px] rounded-xl border border-slate-700/90 bg-slate-950/96 p-3.5 shadow-2xl"
        >
          <div className="flex items-center justify-between border-b border-slate-800 pb-2">
            <div className="flex items-center gap-1.5">
              <Compass className="w-4 h-4 text-emerald-400" />
              <span className="font-display text-xs font-bold tracking-wider text-white">
                LIVE SATELLITE MOVING MAP & FMS
              </span>
            </div>
            <button onClick={onCloseGps} className="text-slate-400 hover:text-white">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <SatelliteMiniMap state={state} flightPlan={flightPlan} />

          <div className="mt-2 rounded-lg bg-slate-900/90 p-2 font-mono-num text-xs">
            <div className="text-[10px] text-slate-400">LIVE WGS84 POSITION</div>
            <div className="text-sky-300 font-semibold">
              {navSummary.latFormatted} · {navSummary.lonFormatted}
            </div>
            <div className="mt-1 flex items-center justify-between text-[11px]">
              <span>TRUE {navSummary.trueHeadingDeg.toString().padStart(3, '0')}°</span>
              <span className="text-amber-300">
                MAG {navSummary.magneticHeadingDeg.toString().padStart(3, '0')}°
              </span>
              <span className="text-emerald-400">
                WPT {navSummary.activeWaypointLabel || 'DIRECT'}
              </span>
            </div>
          </div>

          <div className="mt-2.5">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 mb-1">
              Nearest Airports (1-Click Direct-To)
            </div>
            <div className="space-y-1">
              {navSummary.nearestAirports.map((item) => (
                <div
                  key={item.airport.icao}
                  className="flex items-center justify-between rounded bg-slate-900/80 px-2 py-1 text-xs"
                >
                  <div>
                    <span className="font-mono-num font-bold text-white mr-1.5">
                      {item.airport.icao}
                    </span>
                    <span className="text-slate-400 text-[11px]">{item.airport.city}</span>
                  </div>
                  <div className="flex items-center gap-2 font-mono-num text-[11px]">
                    <span className="text-sky-300">{item.distanceNm.toFixed(1)}NM</span>
                    <span className="text-amber-300">{item.bearingDeg}°</span>
                    <button
                      onClick={() => onDirectToAirport(item.airport)}
                      className="rounded bg-fuchsia-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-fuchsia-300 hover:bg-fuchsia-500 hover:text-slate-950"
                    >
                      DTO
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {showChat && (
        <div
          data-tour="panel-chat"
          onKeyDown={(e) => e.stopPropagation()}
          onKeyUp={(e) => e.stopPropagation()}
          className="pointer-events-auto fixed left-4 bottom-24 z-40 w-[340px] max-w-[calc(100vw-2rem)] rounded-xl border border-slate-700/90 bg-slate-950/96 p-3.5 shadow-2xl"
        >
          <div className="flex items-center justify-between border-b border-slate-800 pb-2">
            <div className="flex items-center gap-1.5">
              <MessageSquare className="w-4 h-4 text-sky-400" />
              <div>
                <div className="font-display text-xs font-bold tracking-wider text-white">
                  MULTIPLAYER RADIO CHAT
                </div>
                <div className="text-[10px] text-emerald-400 font-mono-num">
                  {serverName} · {onlineCount} {onlineCount === 1 ? 'Pilot' : 'Pilots'} Online
                </div>
              </div>
            </div>
            <button
              onClick={onCloseChat}
              className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
              title="Close Radio Chat"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="mt-2 flex gap-1">
            {(['ALL', 'GLOBAL', 'SERVER', 'ATC'] as const).map((tab) => (
              <button
                key={tab}
                onClick={() => {
                  setViewFilter(tab);
                  if (tab !== 'ALL') setChannel(tab);
                }}
                className={`flex-1 rounded py-1 text-[10px] font-mono-num font-semibold transition-colors ${
                  viewFilter === tab
                    ? 'bg-sky-500 text-slate-950'
                    : 'bg-slate-900 text-slate-400 hover:text-white'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>

          <div
            ref={chatScrollRef}
            className="mt-2 h-40 overflow-y-auto rounded bg-slate-900/90 p-2 space-y-1.5 text-xs border border-slate-800/80"
          >
            {filteredMessages.length === 0 ? (
              <div className="text-[11px] text-slate-500 italic py-4 text-center">
                No radio transmissions on {viewFilter} yet. Transmit below!
              </div>
            ) : (
              filteredMessages.map((msg) => (
                <div key={msg.id} className="leading-snug break-words">
                  <span className="font-mono-num text-[9px] text-slate-500 mr-1">
                    {formatChatTime(msg.timestamp)}
                  </span>
                  <span
                    className={`font-mono-num text-[9px] px-1 py-0.5 rounded mr-1 font-bold ${
                      msg.channel === 'ATC'
                        ? 'bg-emerald-950 text-emerald-300'
                        : msg.channel === 'SERVER'
                        ? 'bg-amber-950 text-amber-300'
                        : 'bg-sky-950 text-sky-300'
                    }`}
                  >
                    {msg.channel}
                  </span>
                  <span className="font-mono-num text-[10px] text-sky-400 font-bold mr-1">
                    [{msg.callsign}]
                  </span>
                  <span className="text-slate-200">{msg.text}</span>
                </div>
              ))
            )}
          </div>

          <div className="mt-1.5 flex flex-wrap gap-1">
            {['Ready for takeoff', 'On final approach', 'Any traffic nearby?'].map((quick) => (
              <button
                key={quick}
                type="button"
                onClick={() => onSendChat(quick, channel)}
                className="rounded border border-slate-800 bg-slate-900/90 px-2 py-0.5 text-[10px] text-slate-300 hover:border-sky-500/60 hover:text-white transition-colors"
              >
                {quick}
              </button>
            ))}
          </div>

          <form onSubmit={handleSubmit} className="mt-2 flex gap-1.5">
            <select
              value={channel}
              onChange={(e) => setChannel(e.target.value as 'GLOBAL' | 'SERVER' | 'ATC')}
              className="rounded border border-slate-700 bg-slate-900 px-1.5 py-1.5 font-mono-num text-[10px] font-bold text-sky-300 focus:border-sky-500 focus:outline-none"
              aria-label="Transmit Channel"
            >
              <option value="GLOBAL">GLB</option>
              <option value="SERVER">SRV</option>
              <option value="ATC">ATC</option>
            </select>
            <input
              ref={chatInputRef}
              type="text"
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              placeholder={`Transmit on ${channel}...`}
              className="flex-1 rounded border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white placeholder-slate-500 focus:border-sky-500 focus:outline-none"
            />
            <button
              type="submit"
              className="rounded bg-sky-500 px-2.5 py-1.5 text-slate-950 hover:bg-sky-400"
              title="Send Radio Message"
            >
              <Send className="w-3.5 h-3.5" />
            </button>
          </form>
        </div>
      )}
    </>
  );
};

interface CrashModalProps {
  report: CrashReport;
  airport: AirportData;
  onRespawnRunway: () => void;
  onRespawnAirborne: () => void;
  onOpenMenu: () => void;
}

export const CrashModal: React.FC<CrashModalProps> = ({
  report,
  airport,
  onRespawnRunway,
  onRespawnAirborne,
  onOpenMenu,
}) => {
  return (
    <div className="pointer-events-auto fixed right-4 bottom-5 z-40 w-[430px] max-w-[calc(100vw-2rem)]">
      <div className="w-full rounded-2xl border border-red-500/80 bg-slate-950/94 p-4 shadow-2xl">
        <div className="flex items-center gap-2.5 text-red-400">
          <ShieldAlert className="w-6 h-6 shrink-0" />
          <div>
            <div className="text-[10px] font-mono-num uppercase tracking-widest text-red-400">
              FLIGHT TERMINATED — INCIDENT REPORT
            </div>
            <h2 className="font-display text-lg font-bold text-white leading-tight">
              AIRCRAFT IMPACT & BREAKUP
            </h2>
          </div>
        </div>

        <div className="mt-3 rounded-xl border border-red-500/40 bg-red-950/35 p-2.5">
          <div className="text-xs text-red-300 font-semibold">{report.cause}</div>
          <div className="mt-0.5 text-[11px] text-slate-200">{report.details}</div>
        </div>

        <div className="mt-3 grid grid-cols-4 gap-2 font-mono-num text-xs">
          <div className="rounded-lg bg-slate-900 p-2">
            <div className="text-[9px] text-slate-400">IMPACT V/S</div>
            <div className="mt-0.5 text-xs font-bold text-red-400">
              {Math.round(report.verticalSpeedFpm)}
            </div>
          </div>
          <div className="rounded-lg bg-slate-900 p-2">
            <div className="text-[9px] text-slate-400">AIRSPEED</div>
            <div className="mt-0.5 text-xs font-bold text-white">
              {Math.round(report.airspeedKt)} KT
            </div>
          </div>
          <div className="rounded-lg bg-slate-900 p-2">
            <div className="text-[9px] text-slate-400">G-LOAD</div>
            <div className="mt-0.5 text-xs font-bold text-amber-300">
              {report.gForce.toFixed(1)}G
            </div>
          </div>
          <div className="rounded-lg bg-slate-900 p-2">
            <div className="text-[9px] text-slate-400">ALTITUDE</div>
            <div className="mt-0.5 text-xs font-bold text-sky-300">
              {Math.round(report.altitudeFt)}FT
            </div>
          </div>
        </div>

        <div className="mt-3.5 flex flex-wrap items-center justify-end gap-2">
          <button
            onClick={onOpenMenu}
            className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-800"
          >
            Menu
          </button>
          <button
            onClick={onRespawnAirborne}
            className="rounded-lg border border-sky-500/60 bg-sky-950/60 px-3 py-2 text-xs font-semibold text-sky-300 hover:bg-sky-900/60"
          >
            Final Approach
          </button>
          <button
            onClick={onRespawnRunway}
            className="flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3.5 py-2 text-xs font-bold text-slate-950 hover:bg-emerald-400"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Respawn {airport.icao} (R)</span>
          </button>
        </div>
      </div>
    </div>
  );
};

interface ReplayBarProps {
  frames: FlightReplayFrame[];
  activeIndex: number | null;
  isPlaying: boolean;
  onScrub: (index: number) => void;
  onTogglePlay: () => void;
  onExitReplay: () => void;
}

export const ReplayControlBar: React.FC<ReplayBarProps> = ({
  frames,
  activeIndex,
  isPlaying,
  onScrub,
  onTogglePlay,
  onExitReplay,
}) => {
  if (frames.length === 0) return null;
  const idx = activeIndex ?? frames.length - 1;
  const current = frames[Math.min(frames.length - 1, Math.max(0, idx))];

  return (
    <div className="pointer-events-auto fixed top-16 left-1/2 -translate-x-1/2 z-20 flex items-center gap-3 rounded-xl border border-amber-500/70 bg-slate-950/95 px-4 py-2 shadow-2xl">
      <span className="rounded bg-amber-500 px-2 py-0.5 font-mono-num text-[10px] font-bold text-slate-950">
        FLIGHT REPLAY
      </span>

      <button
        onClick={onTogglePlay}
        className="rounded bg-slate-800 p-1.5 text-white hover:bg-slate-700"
      >
        {isPlaying ? <Square className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
      </button>

      <input
        type="range"
        min={0}
        max={Math.max(0, frames.length - 1)}
        value={idx}
        onChange={(e) => onScrub(Number(e.target.value))}
        className="sim-slider w-48 sm:w-64"
      />

      <span className="font-mono-num text-xs text-slate-300">
        {current ? `${Math.round(current.iasKt)}KT · ${Math.round(current.altitudeMeters * 3.28084)}FT` : ''}
      </span>

      <button
        onClick={onExitReplay}
        className="rounded bg-red-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-red-500"
      >
        Resume Live Flight
      </button>
    </div>
  );
};
