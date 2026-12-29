import React, { useEffect, useRef, useState } from 'react';
import { AirportData, FlightPlan, FlightState, RemotePilotState, WorldLandmark } from '../types/flight';
import { WORLD_AIRPORTS } from '../data/airports';
import { WORLD_LANDMARKS } from '../data/worldData';
import { GoogleEarth3DInteractiveMap } from './GoogleEarth3DLayer';

interface RouteMapCanvasProps {
  flightState: FlightState;
  flightPlan: FlightPlan | null;
  departure: AirportData;
  destination: AirportData;
  remotePilots?: RemotePilotState[];
  showLandmarks?: boolean;
  onSelectAirport?: (airport: AirportData) => void;
  onSelectLandmark?: (landmark: WorldLandmark) => void;
  onSelectCoordinates?: (lat: number, lon: number) => void;
}

type MapLayerMode = 'satellite' | 'google-earth-3d' | 'hybrid' | 'vector';

const CONTINENTS: Array<Array<[number, number]>> = [
  [[-168, 66], [-140, 70], [-95, 70], [-65, 60], [-55, 50], [-70, 42], [-81, 25], [-97, 25], [-105, 20], [-85, 9], [-115, 32], [-125, 48], [-152, 60], [-168, 66]],
  [[-80, 10], [-62, 10], [-35, -6], [-42, -23], [-54, -34], [-68, -55], [-74, -46], [-71, -18], [-81, -4], [-80, 10]],
  [[-10, 36], [-9, 43], [2, 51], [10, 56], [28, 70], [42, 65], [40, 45], [26, 40], [14, 41], [5, 43], [-10, 36]],
  [[-17, 15], [-6, 35], [10, 37], [32, 31], [43, 12], [51, 11], [40, -12], [32, -26], [19, -35], [12, -16], [9, 4], [-17, 15]],
  [[42, 42], [45, 65], [105, 73], [170, 66], [160, 55], [142, 46], [128, 35], [121, 23], [108, 12], [100, 14], [90, 22], [77, 8], [67, 24], [55, 25], [35, 32], [42, 42]],
  [[130, 31], [141, 36], [145, 44], [139, 41], [130, 31]],
  [[114, -22], [130, -12], [142, -11], [153, -27], [147, -38], [131, -32], [115, -34], [114, -22]],
  [[166, -46], [174, -41], [178, -37], [173, -35], [170, -43], [166, -46]],
];

const MERC_Y_MIN = 0.08;
const MERC_Y_MAX = 0.89;

// Module-level Esri World Imagery Satellite z=2 tile cache (4x4 = 16 tiles)
const satelliteTileCache = new Map<string, HTMLImageElement>();

function lonToX(lon: number, width: number): number {
  return ((lon + 180) / 360) * width;
}

function latToY(lat: number, height: number): number {
  const clamped = Math.max(-76, Math.min(80, lat));
  const rad = (clamped * Math.PI) / 180;
  const mercY = (1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) * 0.5;
  return ((mercY - MERC_Y_MIN) / (MERC_Y_MAX - MERC_Y_MIN)) * height;
}

function yToLat(py: number, height: number): number {
  const mercY = MERC_Y_MIN + (py / height) * (MERC_Y_MAX - MERC_Y_MIN);
  const n = Math.PI - 2 * Math.PI * mercY;
  return (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)));
}

export const RouteMapCanvas: React.FC<RouteMapCanvasProps> = ({
  flightState,
  flightPlan,
  departure,
  destination,
  remotePilots = [],
  showLandmarks = true,
  onSelectAirport,
  onSelectLandmark,
  onSelectCoordinates,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [mapMode, setMapMode] = useState<MapLayerMode>('google-earth-3d');
  const [tilesLoadedCount, setTilesLoadedCount] = useState<number>(0);

  // Preload Esri World Imagery real-world satellite tiles (z=2, 4x4 grid)
  useEffect(() => {
    let active = true;
    const z = 2;
    const grid = 4;

    for (let ty = 0; ty < grid; ty++) {
      for (let tx = 0; tx < grid; tx++) {
        const key = `${z}/${ty}/${tx}`;
        if (satelliteTileCache.has(key)) continue;

        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => {
          satelliteTileCache.set(key, img);
          if (active) setTilesLoadedCount((c) => c + 1);
        };
        img.src = `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${ty}/${tx}`;
      }
    }

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;

    ctx.fillStyle = '#061529';
    ctx.fillRect(0, 0, w, h);

    // 1. Real-World Satellite Base Layer (Esri World Imagery)
    let drewSatellite = false;
    if (mapMode === 'satellite' || mapMode === 'hybrid') {
      const grid = 4;
      for (let ty = 0; ty < grid; ty++) {
        const y0 = ((ty / grid - MERC_Y_MIN) / (MERC_Y_MAX - MERC_Y_MIN)) * h;
        const y1 = (((ty + 1) / grid - MERC_Y_MIN) / (MERC_Y_MAX - MERC_Y_MIN)) * h;
        for (let tx = 0; tx < grid; tx++) {
          const img = satelliteTileCache.get(`2/${ty}/${tx}`);
          if (img && img.complete && img.naturalWidth > 0) {
            const x0 = (tx / grid) * w;
            const x1 = ((tx + 1) / grid) * w;
            ctx.drawImage(img, x0, y0, x1 - x0 + 0.6, y1 - y0 + 0.6);
            drewSatellite = true;
          }
        }
      }
      if (drewSatellite) {
        // Subtle contrast glaze so flight routes, airports & aircraft stay crisp over bright clouds/deserts
        ctx.fillStyle = mapMode === 'hybrid' ? 'rgba(4, 12, 24, 0.28)' : 'rgba(4, 12, 24, 0.14)';
        ctx.fillRect(0, 0, w, h);
      }
    }

    // Fallback or Vector Mode Continents
    if (!drewSatellite || mapMode === 'vector') {
      ctx.fillStyle = '#12263f';
      ctx.strokeStyle = '#2b4d77';
      ctx.lineWidth = 1.2;
      for (const poly of CONTINENTS) {
        ctx.beginPath();
        poly.forEach(([lon, lat], idx) => {
          const x = lonToX(lon, w);
          const y = latToY(lat, h);
          if (idx === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        });
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
    }

    // Lat/Lon graticule (stronger in hybrid/vector, subtle in pure satellite)
    ctx.strokeStyle =
      mapMode === 'satellite' ? 'rgba(226, 232, 240, 0.12)' : 'rgba(148, 163, 184, 0.2)';
    ctx.lineWidth = 1;
    for (let lon = -150; lon <= 150; lon += 30) {
      const x = lonToX(lon, w);
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let lat = -60; lat <= 60; lat += 30) {
      const y = latToY(lat, h);
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    // Great-circle arc between departure & destination
    const depX = lonToX(departure.lon, w);
    const depY = latToY(departure.lat, h);
    const dstX = lonToX(destination.lon, w);
    const dstY = latToY(destination.lat, h);

    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2.4;
    ctx.setLineDash([7, 4]);
    ctx.beginPath();
    const steps = 48;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const lat = departure.lat + (destination.lat - departure.lat) * t + Math.sin(t * Math.PI) * 5;
      const lon = departure.lon + (destination.lon - departure.lon) * t;
      const x = lonToX(lon, w);
      const y = latToY(Math.max(-75, Math.min(79, lat)), h);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.setLineDash([]);

    if (flightPlan) {
      ctx.fillStyle = 'rgba(56, 189, 248, 0.22)';
      ctx.beginPath();
      ctx.arc(depX, depY, 10, 0, Math.PI * 2);
      ctx.arc(dstX, dstY, 10, 0, Math.PI * 2);
      ctx.fill();
    }

    // World Landmarks (amber diamonds)
    if (showLandmarks) {
      for (const lm of WORLD_LANDMARKS) {
        const lx = lonToX(lm.lon, w);
        const ly = latToY(lm.lat, h);
        ctx.fillStyle = '#fbbf24';
        ctx.strokeStyle = '#020617';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(lx, ly - 4.5);
        ctx.lineTo(lx + 4.5, ly);
        ctx.lineTo(lx, ly + 4.5);
        ctx.lineTo(lx - 4.5, ly);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
    }

    // All global airports
    for (const ap of WORLD_AIRPORTS) {
      const ax = lonToX(ap.lon, w);
      const ay = latToY(ap.lat, h);
      const isDep = ap.icao === departure.icao;
      const isDst = ap.icao === destination.icao;

      ctx.fillStyle = isDep ? '#22c55e' : isDst ? '#f59e0b' : '#38bdf8';
      ctx.strokeStyle = '#020617';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(ax, ay, isDep || isDst ? 5.5 : 2.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      if (isDep || isDst || mapMode === 'hybrid') {
        ctx.fillStyle = '#020617';
        ctx.font = isDep || isDst ? 'bold 11px monospace' : 'bold 9px monospace';
        if (isDep || isDst) {
          ctx.fillText(ap.icao, ax + 9, ay + 5);
          ctx.fillStyle = '#ffffff';
          ctx.fillText(ap.icao, ax + 8, ay + 4);
        }
      }
    }

    // Remote Multiplayer Pilots
    for (const pilot of remotePilots) {
      const rx = lonToX(pilot.lon, w);
      const ry = latToY(pilot.lat, h);
      ctx.fillStyle = '#34d399';
      ctx.beginPath();
      ctx.arc(rx, ry, 3.8, 0, Math.PI * 2);
      ctx.fill();
    }

    // Live Moving Aircraft Marker
    const px = lonToX(flightState.lon, w);
    const py = latToY(flightState.lat, h);
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(flightState.headingRad);
    ctx.fillStyle = '#e879f9';
    ctx.strokeStyle = '#020617';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(0, -9);
    ctx.lineTo(6.5, 6.5);
    ctx.lineTo(0, 3);
    ctx.lineTo(-6.5, 6.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }, [flightState, flightPlan, departure, destination, remotePilots, showLandmarks, mapMode, tilesLoadedCount]);

  const handleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!canvasRef.current) return;
    const rect = canvasRef.current.getBoundingClientRect();
    const clickX = ((e.clientX - rect.left) / rect.width) * canvasRef.current.width;
    const clickY = ((e.clientY - rect.top) / rect.height) * canvasRef.current.height;

    if (showLandmarks && onSelectLandmark) {
      for (const lm of WORLD_LANDMARKS) {
        const lx = lonToX(lm.lon, canvasRef.current.width);
        const ly = latToY(lm.lat, canvasRef.current.height);
        if (Math.hypot(lx - clickX, ly - clickY) < 11) {
          onSelectLandmark(lm);
          return;
        }
      }
    }

    let closest: AirportData | null = null;
    let bestD = 14;
    for (const ap of WORLD_AIRPORTS) {
      const ax = lonToX(ap.lon, canvasRef.current.width);
      const ay = latToY(ap.lat, canvasRef.current.height);
      const d = Math.hypot(ax - clickX, ay - clickY);
      if (d < bestD) {
        bestD = d;
        closest = ap;
      }
    }
    if (closest && onSelectAirport) {
      onSelectAirport(closest);
      return;
    }

    if (onSelectCoordinates) {
      const lon = (clickX / canvasRef.current.width) * 360 - 180;
      const lat = yToLat(clickY, canvasRef.current.height);
      onSelectCoordinates(Number(lat.toFixed(4)), Number(lon.toFixed(4)));
    }
  };

  const hdgDeg = Math.round(((flightState.headingRad * 180) / Math.PI + 360) % 360);

  return (
    <div className="relative">
      <div className="w-full h-[360px] rounded-lg border border-slate-700/80 overflow-hidden bg-slate-950">
        <GoogleEarth3DInteractiveMap
          lat={flightState.lat}
          lng={flightState.lon}
          altitudeM={Math.max(120, flightState.altitudeMeters)}
          headingDeg={hdgDeg}
          rangeM={6500}
          tiltDeg={62}
          onSelectCoordinates={onSelectCoordinates}
        />
      </div>
      <div className="absolute top-2.5 right-2.5 z-10 rounded-md border border-emerald-500/40 bg-slate-950/90 px-2.5 py-1 text-[10px] font-mono-num font-bold text-emerald-300">
        GOOGLE EARTH 3D
      </div>
      <div className="absolute bottom-2 left-2.5 z-10 rounded bg-slate-950/85 px-2 py-0.5 font-mono-num text-[10px] text-slate-300 border border-slate-800">
        Google Earth Photorealistic 3D Satellite View (Click anywhere to set spawn)
      </div>
    </div>
  );
};
