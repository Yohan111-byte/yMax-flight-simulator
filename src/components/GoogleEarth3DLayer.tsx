import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import {
  APIProvider,
  GestureHandling,
  Map3D,
  Map3DClickEvent,
  Map3DRef,
  MapMode,
} from '@vis.gl/react-google-maps';

const GMP_ATTRIBUTION_IDS = ['gmp_mcp_codeassist_v1_aistudio'];

const elevationCache = new Map<string, number | null>();
const elevationInFlight = new Map<string, Promise<number | null>>();
let elevationServiceDisabled = false;

interface GoogleElevationResult {
  elevation: number;
}

interface GoogleElevationServiceLike {
  getElevationForLocations: (
    request: { locations: Array<{ lat: number; lng: number }> },
    callback: (results: GoogleElevationResult[] | null, status: string) => void
  ) => void;
}

interface GoogleMapsWindowGlobal {
  google?: {
    maps?: {
      ElevationService?: new () => GoogleElevationServiceLike;
    };
  };
}

/**
 * Queries real-world ground elevation (meters MSL) from Google Maps ElevationService
 * with ~110m grid cell caching so Google Earth 3D runway height matches the aircraft's wheels.
 */
export function queryGoogleGroundElevation(lat: number, lng: number): Promise<number | null> {
  if (elevationServiceDisabled) return Promise.resolve(null);
  const key = `${lat.toFixed(3)},${lng.toFixed(3)}`;
  if (elevationCache.has(key)) {
    return Promise.resolve(elevationCache.get(key) ?? null);
  }
  const existing = elevationInFlight.get(key);
  if (existing) return existing;

  const g = (window as unknown as GoogleMapsWindowGlobal).google;
  if (!g?.maps?.ElevationService) {
    return Promise.resolve(null);
  }

  const ElevationServiceCtor = g.maps.ElevationService;
  const promise = new Promise<number | null>((resolve) => {
    try {
      const svc = new ElevationServiceCtor();
      svc.getElevationForLocations(
        { locations: [{ lat, lng }] },
        (results: GoogleElevationResult[] | null, status: string) => {
          elevationInFlight.delete(key);
          if (status === 'OK' && results && results.length > 0 && Number.isFinite(results[0].elevation)) {
            const elev = results[0].elevation;
            elevationCache.set(key, elev);
            resolve(elev);
          } else {
            if (status === 'REQUEST_DENIED' || status === 'OVER_QUERY_LIMIT') {
              elevationServiceDisabled = true;
            }
            elevationCache.set(key, null);
            resolve(null);
          }
        }
      );
    } catch {
      elevationInFlight.delete(key);
      elevationServiceDisabled = true;
      resolve(null);
    }
  });

  elevationInFlight.set(key, promise);
  return promise;
}

let cachedRuntimeKey: string | null = null;
let keyFetchPromise: Promise<string> | null = null;

async function resolveRuntimeGoogleMapsKey(): Promise<string> {
  const buildKey = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '').trim();
  if (buildKey) return buildKey;
  if (cachedRuntimeKey !== null) return cachedRuntimeKey;
  if (!keyFetchPromise) {
    keyFetchPromise = fetch('/api/maps/config')
      .then((res) => (res.ok ? res.json() : { apiKey: '' }))
      .then((data: { apiKey?: string }) => {
        cachedRuntimeKey = (data.apiKey || '').trim();
        return cachedRuntimeKey;
      })
      .catch(() => {
        cachedRuntimeKey = '';
        return '';
      });
  }
  return keyFetchPromise;
}

export function useGoogleMapsApiKey(): { apiKey: string; loading: boolean } {
  const initialKey = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '').trim();
  const [apiKey, setApiKey] = useState<string>(initialKey || cachedRuntimeKey || '');
  const [loading, setLoading] = useState<boolean>(!initialKey && cachedRuntimeKey === null);

  useEffect(() => {
    if (apiKey) {
      setLoading(false);
      return;
    }
    let mounted = true;
    resolveRuntimeGoogleMapsKey().then((k) => {
      if (!mounted) return;
      setApiKey(k);
      setLoading(false);
    });
    return () => {
      mounted = false;
    };
  }, [apiKey]);

  return { apiKey, loading };
}

export interface GoogleEarth3DBackdropHandle {
  syncCamera: (params: {
    centerLat: number;
    centerLng: number;
    centerAltM: number;
    rangeM: number;
    headingDeg: number;
    tiltDeg: number;
    rollDeg: number;
    fovDeg?: number;
  }) => void;
}

interface GoogleEarth3DBackdropProps {
  active: boolean;
  initialLat: number;
  initialLng: number;
  initialAltM: number;
  initialHeadingDeg: number;
  onReadyChange?: (ready: boolean) => void;
}

const BackdropInner = forwardRef<
  GoogleEarth3DBackdropHandle,
  Omit<GoogleEarth3DBackdropProps, 'active'>
>(({ initialLat, initialLng, initialAltM, initialHeadingDeg, onReadyChange }, ref) => {
  const map3dRef = useRef<Map3DRef>(null);
  const readyReportedRef = useRef(false);
  const lastAppliedRef = useRef<{
    centerLat: number;
    centerLng: number;
    centerAltM: number;
    rangeM: number;
    headingDeg: number;
    tiltDeg: number;
    rollDeg: number;
    fovDeg: number;
    ts: number;
  } | null>(null);

  const reportReady = useCallback(
    (ready: boolean) => {
      if (readyReportedRef.current !== ready) {
        readyReportedRef.current = ready;
        onReadyChange?.(ready);
      }
    },
    [onReadyChange]
  );

  useEffect(() => {
    const id = window.setInterval(() => {
      if (map3dRef.current?.map3d) {
        reportReady(true);
        window.clearInterval(id);
      }
    }, 180);
    return () => {
      window.clearInterval(id);
      reportReady(false);
    };
  }, [reportReady]);

  useImperativeHandle(ref, () => ({
    syncCamera({
      centerLat,
      centerLng,
      centerAltM,
      rangeM,
      headingDeg,
      tiltDeg,
      rollDeg,
      fovDeg = 54,
    }) {
      const el = map3dRef.current?.map3d;
      if (!el) return;
      reportReady(true);

      const clampedFov = Math.max(20, Math.min(78, fovDeg));
      const now = performance.now();
      const prev = lastAppliedRef.current;

      if (prev) {
        const dLat = Math.abs(centerLat - prev.centerLat);
        const dLng = Math.abs(centerLng - prev.centerLng);
        const dAlt = Math.abs(centerAltM - prev.centerAltM);
        const dRange = Math.abs(rangeM - prev.rangeM);
        let dHdg = Math.abs(headingDeg - prev.headingDeg);
        if (dHdg > 180) dHdg = 360 - dHdg;
        const dTilt = Math.abs(tiltDeg - prev.tiltDeg);
        const dRoll = Math.abs(rollDeg - prev.rollDeg);
        const dFov = Math.abs(clampedFov - prev.fovDeg);

        // Skip writes ONLY when truly stationary so Photorealistic 3D Tiles refine cleanly,
        // while keeping 60 FPS lockstep sync with zero lag whenever dragging or flying!
        const isNegligible =
          dLat < 1e-7 &&
          dLng < 1e-7 &&
          dAlt < 0.015 &&
          dRange < 0.04 &&
          dHdg < 0.015 &&
          dTilt < 0.015 &&
          dRoll < 0.02 &&
          dFov < 0.04;
        if (isNegligible) return;
      }

      try {
        el.center = {
          lat: centerLat,
          lng: centerLng,
          altitude: centerAltM,
        };
        el.range = rangeM;
        el.heading = headingDeg;
        el.tilt = tiltDeg;
        el.roll = rollDeg;
        el.fov = clampedFov;
        lastAppliedRef.current = {
          centerLat,
          centerLng,
          centerAltM,
          rangeM,
          headingDeg,
          tiltDeg,
          rollDeg,
          fovDeg: clampedFov,
          ts: now,
        };
      } catch {
        // Ignore transient WebGL/custom-element init states
      }
    },
  }));

  return (
    <Map3D
      ref={map3dRef}
      id="ymax-google-earth-3d-backdrop"
      internalUsageAttributionIds={GMP_ATTRIBUTION_IDS}
      mode={MapMode.SATELLITE}
      qualityMode="FIDELITY"
      maxMemoryMegabytes={1536}
      defaultUIHidden={true}
      defaultLabelsDisabled={true}
      gestureHandling={GestureHandling.AUTO}
      fov={54}
      defaultCenter={{
        lat: initialLat,
        lng: initialLng,
        altitude: Math.max(0, initialAltM),
      }}
      defaultRange={220}
      defaultHeading={initialHeadingDeg}
      defaultTilt={74}
      defaultRoll={0}
      onError={() => reportReady(false)}
      style={{ width: '100%', height: '100%' }}
    />
  );
});

BackdropInner.displayName = 'GoogleEarth3DBackdropInner';

/**
 * Full-screen synchronized Google Earth Photorealistic 3D Satellite backdrop
 * mounted behind the transparent Three.js aircraft viewport when Google Earth 3D is active.
 */
export const GoogleEarth3DBackdrop = forwardRef<
  GoogleEarth3DBackdropHandle,
  GoogleEarth3DBackdropProps
>(({ active, onReadyChange, ...rest }, ref) => {
  const { apiKey } = useGoogleMapsApiKey();
  const [quotaBlocked, setQuotaBlocked] = useState(false);

  useEffect(() => {
    const onQuota = () => {
      setQuotaBlocked(true);
      onReadyChange?.(false);
    };
    window.addEventListener('gmp-quota-exceeded', onQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuota);
  }, [onReadyChange]);

  useEffect(() => {
    if (!active || !apiKey || quotaBlocked) {
      onReadyChange?.(false);
    }
  }, [active, apiKey, quotaBlocked, onReadyChange]);

  if (!active || !apiKey || quotaBlocked) return null;

  return (
    <div
      className="fixed inset-0 z-0 w-full h-full pointer-events-none select-none overflow-hidden"
      aria-hidden="true"
    >
      <APIProvider apiKey={apiKey} version="beta" language="en" region="US">
        <BackdropInner ref={ref} {...rest} onReadyChange={onReadyChange} />
      </APIProvider>
    </div>
  );
});

GoogleEarth3DBackdrop.displayName = 'GoogleEarth3DBackdrop';

interface GoogleEarth3DInteractiveMapProps {
  lat: number;
  lng: number;
  altitudeM?: number;
  headingDeg?: number;
  rangeM?: number;
  tiltDeg?: number;
  followLive?: boolean;
  className?: string;
  onSelectCoordinates?: (lat: number, lon: number) => void;
}

/**
 * Interactive Photorealistic 3D Google Earth Satellite Map for the
 * Live Moving Map (M) and World Map & Landmarks explorer.
 */
export const GoogleEarth3DInteractiveMap: React.FC<GoogleEarth3DInteractiveMapProps> = ({
  lat,
  lng,
  altitudeM = 120,
  headingDeg = 0,
  rangeM = 2800,
  tiltDeg = 62,
  followLive = false,
  className = 'w-full h-full',
  onSelectCoordinates,
}) => {
  const { apiKey, loading } = useGoogleMapsApiKey();
  const map3dRef = useRef<Map3DRef>(null);
  const [quotaBlocked, setQuotaBlocked] = useState(false);
  const [mapError, setMapError] = useState(false);

  useEffect(() => {
    const onQuota = () => setQuotaBlocked(true);
    window.addEventListener('gmp-quota-exceeded', onQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuota);
  }, []);

  useEffect(() => {
    if (!followLive) return;
    const el = map3dRef.current?.map3d;
    if (!el) return;
    try {
      el.center = { lat, lng, altitude: Math.max(20, altitudeM) };
      el.heading = headingDeg;
    } catch {
      // Ignore while element initializes
    }
  }, [followLive, lat, lng, altitudeM, headingDeg]);

  const handleClick = useCallback(
    (ev: Map3DClickEvent) => {
      const pos = ev.detail?.position;
      if (pos && typeof pos.lat === 'number' && typeof pos.lng === 'number' && onSelectCoordinates) {
        onSelectCoordinates(pos.lat, pos.lng);
      }
    },
    [onSelectCoordinates]
  );

  if (loading) {
    return (
      <div className={`flex items-center justify-center bg-slate-950 text-xs text-sky-300 ${className}`}>
        Loading Google Earth 3D Satellite View...
      </div>
    );
  }

  if (!apiKey || quotaBlocked || mapError) {
    return (
      <div className={`flex flex-col items-center justify-center gap-1.5 bg-slate-950/95 p-4 text-center ${className}`}>
        <div className="text-xs font-semibold text-amber-300">
          Google Earth 3D Satellite Unavailable
        </div>
        <div className="text-[11px] text-slate-400 max-w-xs">
          {quotaBlocked
            ? 'Google Earth 3D Satellite quota has been temporarily reached.'
            : 'WebGL 3D Maps or Google Earth service is currently unavailable in this browser session.'}
        </div>
      </div>
    );
  }

  return (
    <div className={`relative overflow-hidden ${className}`}>
      <APIProvider apiKey={apiKey} version="beta" language="en" region="US">
        <Map3D
          ref={map3dRef}
          internalUsageAttributionIds={GMP_ATTRIBUTION_IDS}
          mode={MapMode.SATELLITE}
          qualityMode="FIDELITY"
          maxMemoryMegabytes={512}
          defaultUIHidden={true}
          gestureHandling={GestureHandling.GREEDY}
          defaultCenter={{ lat, lng, altitude: Math.max(20, altitudeM) }}
          defaultRange={rangeM}
          defaultHeading={headingDeg}
          defaultTilt={tiltDeg}
          defaultRoll={0}
          onClick={handleClick}
          onError={() => setMapError(true)}
          style={{ width: '100%', height: '100%' }}
        />
      </APIProvider>
    </div>
  );
};
