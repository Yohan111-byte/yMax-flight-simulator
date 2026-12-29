import {
  AirportData,
  FlightPlan,
  FlightState,
  FlightWaypoint,
} from '../types/flight';
import {
  WORLD_AIRPORTS,
  haversineNm,
  initialBearingDeg,
} from '../data/airports';

export interface GPSNavigationReadout {
  latFormatted: string;
  lonFormatted: string;
  trueHeadingDeg: number;
  magneticHeadingDeg: number;
  magneticVariationDeg: number;
  activeWaypointLabel: string | null;
  distanceToActiveWaypointNm: number | null;
  bearingToActiveWaypointDeg: number | null;
  destinationIcao: string | null;
  distanceToDestinationNm: number | null;
  bearingToDestinationDeg: number | null;
  etaMinutes: number | null;
  nearestAirports: Array<{
    airport: AirportData;
    distanceNm: number;
    bearingDeg: number;
  }>;
}

export function estimateMagneticVariationDeg(lat: number, lon: number): number {
  // Smooth world magnetic declination approximation based on latitude/longitude
  if (lon < -100 && lat > 30) return 14; // US West Coast (~14°E)
  if (lon < -60 && lat > 25) return -11; // US East Coast (~11°W)
  if (lon > -15 && lon < 30 && lat > 35) return 2; // Western/Central Europe
  if (lon > 120 && lat > 20) return -7; // Japan / East Asia
  return Math.round(Math.sin((lon * Math.PI) / 180) * 9);
}

export function formatLatDMS(lat: number): string {
  const dir = lat >= 0 ? 'N' : 'S';
  const abs = Math.abs(lat);
  const deg = Math.floor(abs);
  const minFloat = (abs - deg) * 60;
  const min = Math.floor(minFloat);
  const sec = Math.round((minFloat - min) * 60);
  return `${dir} ${deg.toString().padStart(2, '0')}°${min
    .toString()
    .padStart(2, '0')}'${sec.toString().padStart(2, '0')}"`;
}

export function formatLonDMS(lon: number): string {
  const dir = lon >= 0 ? 'E' : 'W';
  const abs = Math.abs(lon);
  const deg = Math.floor(abs);
  const minFloat = (abs - deg) * 60;
  const min = Math.floor(minFloat);
  const sec = Math.round((minFloat - min) * 60);
  return `${dir} ${deg.toString().padStart(3, '0')}°${min
    .toString()
    .padStart(2, '0')}'${sec.toString().padStart(2, '0')}"`;
}

export function generateRouteWaypoints(
  dep: AirportData,
  dst: AirportData,
  cruiseAltitudeFt: number
): FlightWaypoint[] {
  const distNm = haversineNm(dep.lat, dep.lon, dst.lat, dst.lon);
  const waypoints: FlightWaypoint[] = [
    {
      id: dep.icao,
      label: `${dep.icao} (${dep.city})`,
      lat: dep.lat,
      lon: dep.lon,
      altitudeFt: dep.elevationFt + 1500,
    },
  ];

  // Insert intermediate RNAV fix waypoints along the route
  const numIntermediate = distNm > 600 ? 3 : distNm > 120 ? 2 : 1;
  for (let i = 1; i <= numIntermediate; i++) {
    const t = i / (numIntermediate + 1);
    const lat = dep.lat + (dst.lat - dep.lat) * t;
    const lon = dep.lon + (dst.lon - dep.lon) * t;
    const fixLabel =
      i === 1
        ? 'TOC-WPT1'
        : i === numIntermediate
        ? 'TOD-WPT' + i
        : `RNAV-WPT${i}`;
    waypoints.push({
      id: `wpt-${i}`,
      label: fixLabel,
      lat: Number(lat.toFixed(4)),
      lon: Number(lon.toFixed(4)),
      altitudeFt: cruiseAltitudeFt,
    });
  }

  waypoints.push({
    id: dst.icao,
    label: `${dst.icao} (${dst.city})`,
    lat: dst.lat,
    lon: dst.lon,
    altitudeFt: dst.elevationFt + 2000,
  });

  return waypoints;
}

export function computeGPSReadout(
  state: FlightState,
  flightPlan: FlightPlan | null
): GPSNavigationReadout {
  const trueHdg = Math.round(((state.headingRad * 180) / Math.PI + 360) % 360);
  const magVar = estimateMagneticVariationDeg(state.lat, state.lon);
  const magHdg = Math.round((trueHdg - magVar + 360) % 360);

  // Nearest 4 airports sorted by distance
  const nearestAirports = WORLD_AIRPORTS.map((airport) => ({
    airport,
    distanceNm: haversineNm(state.lat, state.lon, airport.lat, airport.lon),
    bearingDeg: Math.round(initialBearingDeg(state.lat, state.lon, airport.lat, airport.lon)),
  }))
    .sort((a, b) => a.distanceNm - b.distanceNm)
    .slice(0, 4);

  let activeWaypointLabel: string | null = null;
  let distanceToActiveWaypointNm: number | null = null;
  let bearingToActiveWaypointDeg: number | null = null;
  let destinationIcao: string | null = null;
  let distanceToDestinationNm: number | null = null;
  let bearingToDestinationDeg: number | null = null;
  let etaMinutes: number | null = null;

  if (flightPlan && flightPlan.waypoints.length > 0) {
    const activeIdx = Math.min(
      flightPlan.activeWaypointIndex,
      flightPlan.waypoints.length - 1
    );
    const activeWpt = flightPlan.waypoints[activeIdx];
    activeWaypointLabel = activeWpt.label;
    distanceToActiveWaypointNm = haversineNm(
      state.lat,
      state.lon,
      activeWpt.lat,
      activeWpt.lon
    );
    bearingToActiveWaypointDeg = Math.round(
      initialBearingDeg(state.lat, state.lon, activeWpt.lat, activeWpt.lon)
    );

    const destWpt = flightPlan.waypoints[flightPlan.waypoints.length - 1];
    destinationIcao = flightPlan.destinationIcao;
    distanceToDestinationNm = haversineNm(
      state.lat,
      state.lon,
      destWpt.lat,
      destWpt.lon
    );
    bearingToDestinationDeg = Math.round(
      initialBearingDeg(state.lat, state.lon, destWpt.lat, destWpt.lon)
    );

    const effectiveGs = Math.max(140, state.groundSpeedKt);
    etaMinutes = Math.round((distanceToDestinationNm / effectiveGs) * 60);
  }

  return {
    latFormatted: formatLatDMS(state.lat),
    lonFormatted: formatLonDMS(state.lon),
    trueHeadingDeg: trueHdg,
    magneticHeadingDeg: magHdg,
    magneticVariationDeg: magVar,
    activeWaypointLabel,
    distanceToActiveWaypointNm,
    bearingToActiveWaypointDeg,
    destinationIcao,
    distanceToDestinationNm,
    bearingToDestinationDeg,
    etaMinutes,
    nearestAirports,
  };
}
