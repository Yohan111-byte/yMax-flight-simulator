import { AirportData } from '../types/flight';
import { SUPPLEMENTAL_AIRPORTS } from './worldData';

export const EARTH_RADIUS_M = 6378137;
export const METERS_PER_DEG_LAT = 111320;
export const METERS_TO_FEET = 3.28084;
export const FEET_TO_METERS = 0.3048;
export const MS_TO_KNOTS = 1.943844;
export const KNOTS_TO_MS = 0.514444;
export const METERS_TO_NM = 1 / 1852;

export function latLonToLocalMeters(
  lat: number,
  lon: number,
  originLat: number,
  originLon: number
): { x: number; z: number } {
  const cosLat = Math.cos((originLat * Math.PI) / 180);
  const x = (lon - originLon) * METERS_PER_DEG_LAT * cosLat; // +X = East
  const z = -(lat - originLat) * METERS_PER_DEG_LAT; // -Z = North
  return { x, z };
}

export function localMetersToLatLon(
  x: number,
  z: number,
  originLat: number,
  originLon: number
): { lat: number; lon: number } {
  const cosLat = Math.max(0.05, Math.cos((originLat * Math.PI) / 180));
  const lat = originLat - z / METERS_PER_DEG_LAT;
  const lon = originLon + x / (METERS_PER_DEG_LAT * cosLat);
  return { lat, lon };
}

export function haversineNm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = Math.PI / 180;
  const dLat = (lat2 - lat1) * toRad;
  const dLon = (lon2 - lon1) * toRad;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * toRad) * Math.cos(lat2 * toRad) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return (EARTH_RADIUS_M * c) * METERS_TO_NM;
}

export function initialBearingDeg(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = Math.PI / 180;
  const phi1 = lat1 * toRad;
  const phi2 = lat2 * toRad;
  const dLon = (lon2 - lon1) * toRad;
  const y = Math.sin(dLon) * Math.cos(phi2);
  const x = Math.cos(phi1) * Math.sin(phi2) - Math.sin(phi1) * Math.cos(phi2) * Math.cos(dLon);
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

export function destinationPoint(
  lat: number,
  lon: number,
  bearingDeg: number,
  distanceMeters: number
): { lat: number; lon: number } {
  const brng = (bearingDeg * Math.PI) / 180;
  const dx = Math.sin(brng) * distanceMeters;
  const dz = -Math.cos(brng) * distanceMeters;
  return localMetersToLatLon(dx, dz, lat, lon);
}

export const WORLD_AIRPORTS: AirportData[] = [
  {
    icao: 'KSEA',
    iata: 'SEA',
    name: 'Seattle-Tacoma International Airport',
    city: 'Seattle',
    country: 'United States',
    region: 'North America',
    lat: 47.449,
    lon: -122.3093,
    elevationFt: 433,
    runways: [
      { ident: '16L', headingDeg: 180.0, lengthFt: 11901, widthFt: 150, surface: 'Concrete', thresholdLat: 47.463756, thresholdLon: -122.307752, thresholdElevationFt: 386 },
      { ident: '34R', headingDeg: 360.0, lengthFt: 11901, widthFt: 150, surface: 'Concrete', thresholdLat: 47.431072, thresholdLon: -122.307755, thresholdElevationFt: 349 },
      { ident: '16R', headingDeg: 180.0, lengthFt: 8500, widthFt: 150, surface: 'Concrete', thresholdLat: 47.460197, thresholdLon: -122.31772, thresholdElevationFt: 382 },
    ],
    gates: ['C12', 'N4', 'S7', 'D3'],
    parkingStands: ['Cargo Ramp 1', 'North Hardstand 2'],
  },
  {
    icao: 'KJFK',
    iata: 'JFK',
    name: 'John F. Kennedy International Airport',
    city: 'New York',
    country: 'United States',
    region: 'North America',
    lat: 40.6413,
    lon: -73.7781,
    elevationFt: 13,
    runways: [
      { ident: '31L', headingDeg: 300.6, lengthFt: 14511, widthFt: 200, surface: 'Concrete', thresholdLat: 40.62535, thresholdLon: -73.7703, thresholdElevationFt: 12 },
      { ident: '13R', headingDeg: 120.6, lengthFt: 14511, widthFt: 200, surface: 'Concrete', thresholdLat: 40.64616, thresholdLon: -73.81523, thresholdElevationFt: 11 },
      { ident: '04R', headingDeg: 31.1, lengthFt: 8400, widthFt: 200, surface: 'Asphalt', thresholdLat: 40.62199, thresholdLon: -73.78564, thresholdElevationFt: 12 },
    ],
    gates: ['T4-B22', 'T5-14', 'T8-36'],
    parkingStands: ['Cargo Area B', 'East Apron 4'],
  },
  {
    icao: 'KLAX',
    iata: 'LAX',
    name: 'Los Angeles International Airport',
    city: 'Los Angeles',
    country: 'United States',
    region: 'North America',
    lat: 33.9416,
    lon: -118.4085,
    elevationFt: 128,
    runways: [
      { ident: '25R', headingDeg: 262.9, lengthFt: 12091, widthFt: 150, surface: 'Concrete', thresholdLat: 33.937342, thresholdLon: -118.382756, thresholdElevationFt: 125 },
      { ident: '07L', headingDeg: 82.9, lengthFt: 12091, widthFt: 150, surface: 'Concrete', thresholdLat: 33.93334, thresholdLon: -118.42248, thresholdElevationFt: 98 },
      { ident: '24R', headingDeg: 262.9, lengthFt: 8926, widthFt: 150, surface: 'Concrete', thresholdLat: 33.9521, thresholdLon: -118.40193, thresholdElevationFt: 117 },
    ],
    gates: ['TBIT-134', 'T6-64B', 'T3-32'],
    parkingStands: ['West Remote 204', 'Imperial Cargo 2'],
  },
  {
    icao: 'KSFO',
    iata: 'SFO',
    name: 'San Francisco International Airport',
    city: 'San Francisco',
    country: 'United States',
    region: 'North America',
    lat: 37.6213,
    lon: -122.379,
    elevationFt: 13,
    runways: [
      { ident: '28R', headingDeg: 297.9, lengthFt: 11870, widthFt: 200, surface: 'Asphalt', thresholdLat: 37.61353, thresholdLon: -122.35714, thresholdElevationFt: 11 },
      { ident: '28L', headingDeg: 297.9, lengthFt: 11381, widthFt: 200, surface: 'Asphalt', thresholdLat: 37.61169, thresholdLon: -122.3584, thresholdElevationFt: 11 },
      { ident: '01R', headingDeg: 27.9, lengthFt: 8650, widthFt: 200, surface: 'Asphalt', thresholdLat: 37.60692, thresholdLon: -122.3837, thresholdElevationFt: 12 },
    ],
    gates: ['Intl-G4', 'T2-D8', 'T3-E6'],
    parkingStands: ['Plot 40 Stand 1', 'North Cargo 3'],
  },
  {
    icao: 'KDEN',
    iata: 'DEN',
    name: 'Denver International Airport',
    city: 'Denver',
    country: 'United States',
    region: 'North America',
    lat: 39.8561,
    lon: -104.6737,
    elevationFt: 5434,
    runways: [
      { ident: '16R', headingDeg: 180, lengthFt: 16000, widthFt: 200, surface: 'Concrete', thresholdLat: 39.9035, thresholdLon: -104.6968 },
      { ident: '34L', headingDeg: 360, lengthFt: 16000, widthFt: 200, surface: 'Concrete', thresholdLat: 39.8596, thresholdLon: -104.6968 },
    ],
    gates: ['B38', 'C24', 'A18'],
    parkingStands: ['South Cargo 5', 'West De-Ice Pad'],
  },
  {
    icao: 'KORD',
    iata: 'ORD',
    name: "Chicago O'Hare International Airport",
    city: 'Chicago',
    country: 'United States',
    region: 'North America',
    lat: 41.9742,
    lon: -87.9073,
    elevationFt: 680,
    runways: [
      { ident: '28R', headingDeg: 270, lengthFt: 13000, widthFt: 150, surface: 'Concrete', thresholdLat: 41.9691, thresholdLon: -87.8781 },
      { ident: '10L', headingDeg: 90, lengthFt: 13000, widthFt: 150, surface: 'Concrete', thresholdLat: 41.9691, thresholdLon: -87.9261 },
    ],
    gates: ['T1-C16', 'T3-K8', 'T5-M12'],
    parkingStands: ['Northeast Cargo 2'],
  },
  {
    icao: 'KMIA',
    iata: 'MIA',
    name: 'Miami International Airport',
    city: 'Miami',
    country: 'United States',
    region: 'North America',
    lat: 25.7959,
    lon: -80.287,
    elevationFt: 9,
    runways: [
      { ident: '09', headingDeg: 86, lengthFt: 13016, widthFt: 150, surface: 'Asphalt', thresholdLat: 25.786, thresholdLon: -80.3081 },
      { ident: '27', headingDeg: 266, lengthFt: 13016, widthFt: 150, surface: 'Asphalt', thresholdLat: 25.7885, thresholdLon: -80.2686 },
    ],
    gates: ['D24', 'J12', 'E8'],
    parkingStands: ['West Cargo Ramp 7'],
  },
  {
    icao: 'KLAS',
    iata: 'LAS',
    name: 'Harry Reid International Airport',
    city: 'Las Vegas',
    country: 'United States',
    region: 'North America',
    lat: 36.084,
    lon: -115.1537,
    elevationFt: 2181,
    runways: [
      { ident: '26L', headingDeg: 271, lengthFt: 14515, widthFt: 150, surface: 'Asphalt', thresholdLat: 36.0749, thresholdLon: -115.1186 },
      { ident: '08R', headingDeg: 91, lengthFt: 14515, widthFt: 150, surface: 'Asphalt', thresholdLat: 36.0741, thresholdLon: -115.1675 },
    ],
    gates: ['D14', 'C22', 'E6'],
    parkingStands: ['South General Ramp'],
  },
  {
    icao: 'PHNL',
    iata: 'HNL',
    name: 'Daniel K. Inouye International Airport',
    city: 'Honolulu',
    country: 'United States',
    region: 'North America',
    lat: 21.3187,
    lon: -157.9225,
    elevationFt: 13,
    runways: [
      { ident: '08L', headingDeg: 90, lengthFt: 12312, widthFt: 150, surface: 'Asphalt', thresholdLat: 21.3248, thresholdLon: -157.9434 },
      { ident: '08R', headingDeg: 90, lengthFt: 12000, widthFt: 200, surface: 'Asphalt', thresholdLat: 21.3046, thresholdLon: -157.9348 },
    ],
    gates: ['C4', 'E2', 'G1'],
    parkingStands: ['South Reef Stand 3'],
  },
  {
    icao: 'CYVR',
    iata: 'YVR',
    name: 'Vancouver International Airport',
    city: 'Vancouver',
    country: 'Canada',
    region: 'North America',
    lat: 49.1967,
    lon: -123.1815,
    elevationFt: 14,
    runways: [
      { ident: '26L', headingDeg: 279, lengthFt: 11500, widthFt: 200, surface: 'Asphalt', thresholdLat: 49.1856, thresholdLon: -123.1544 },
      { ident: '08R', headingDeg: 99, lengthFt: 11500, widthFt: 200, surface: 'Asphalt', thresholdLat: 49.1904, thresholdLon: -123.2019 },
    ],
    gates: ['B18', 'D52', 'E76'],
    parkingStands: ['South Cargo Apron'],
  },
  {
    icao: 'CYYZ',
    iata: 'YYZ',
    name: 'Toronto Pearson International Airport',
    city: 'Toronto',
    country: 'Canada',
    region: 'North America',
    lat: 43.6777,
    lon: -79.6248,
    elevationFt: 569,
    runways: [
      { ident: '23', headingDeg: 237, lengthFt: 11120, widthFt: 200, surface: 'Asphalt', thresholdLat: 43.6912, thresholdLon: -79.6075 },
      { ident: '05', headingDeg: 57, lengthFt: 11120, widthFt: 200, surface: 'Asphalt', thresholdLat: 43.6745, thresholdLon: -79.6426 },
    ],
    gates: ['T1-D24', 'T3-B16'],
    parkingStands: ['Infield Cargo 4'],
  },
  {
    icao: 'EGLL',
    iata: 'LHR',
    name: 'London Heathrow Airport',
    city: 'London',
    country: 'United Kingdom',
    region: 'Europe',
    lat: 51.47,
    lon: -0.4543,
    elevationFt: 83,
    runways: [
      { ident: '27R', headingDeg: 269.7, lengthFt: 12802, widthFt: 164, surface: 'Asphalt', thresholdLat: 51.477675, thresholdLon: -0.433261, thresholdElevationFt: 78 },
      { ident: '09L', headingDeg: 89.7, lengthFt: 12802, widthFt: 164, surface: 'Asphalt', thresholdLat: 51.4775, thresholdLon: -0.4894, thresholdElevationFt: 79 },
      { ident: '27L', headingDeg: 269.7, lengthFt: 12008, widthFt: 164, surface: 'Asphalt', thresholdLat: 51.464933, thresholdLon: -0.4341, thresholdElevationFt: 77 },
    ],
    gates: ['T5-A12', 'T5-B36', 'T2-B42'],
    parkingStands: ['Stand 556', 'Cargo Stand 612'],
  },
  {
    icao: 'LFPG',
    iata: 'CDG',
    name: 'Paris Charles de Gaulle Airport',
    city: 'Paris',
    country: 'France',
    region: 'Europe',
    lat: 49.0097,
    lon: 2.5479,
    elevationFt: 392,
    runways: [
      { ident: '26R', headingDeg: 266, lengthFt: 13829, widthFt: 148, surface: 'Asphalt', thresholdLat: 48.9996, thresholdLon: 2.5965 },
      { ident: '08L', headingDeg: 86, lengthFt: 13829, widthFt: 148, surface: 'Asphalt', thresholdLat: 48.9968, thresholdLon: 2.5391 },
    ],
    gates: ['T2E-K32', 'T2F-F44', 'T1-42'],
    parkingStands: ['Cargo Zone 4'],
  },
  {
    icao: 'EDDF',
    iata: 'FRA',
    name: 'Frankfurt Airport',
    city: 'Frankfurt',
    country: 'Germany',
    region: 'Europe',
    lat: 50.0379,
    lon: 8.5622,
    elevationFt: 364,
    runways: [
      { ident: '25C', headingDeg: 249, lengthFt: 13123, widthFt: 148, surface: 'Asphalt', thresholdLat: 50.0451, thresholdLon: 8.587 },
      { ident: '07C', headingDeg: 69, lengthFt: 13123, widthFt: 148, surface: 'Asphalt', thresholdLat: 50.0326, thresholdLon: 8.5346 },
    ],
    gates: ['A26', 'Z54', 'B42'],
    parkingStands: ['Cargo City South 12'],
  },
  {
    icao: 'EHAM',
    iata: 'AMS',
    name: 'Amsterdam Airport Schiphol',
    city: 'Amsterdam',
    country: 'Netherlands',
    region: 'Europe',
    lat: 52.3105,
    lon: 4.7683,
    elevationFt: -11,
    runways: [
      { ident: '18R', headingDeg: 183, lengthFt: 12467, widthFt: 197, surface: 'Asphalt', thresholdLat: 52.3627, thresholdLon: 4.7119 },
      { ident: '36L', headingDeg: 3, lengthFt: 12467, widthFt: 197, surface: 'Asphalt', thresholdLat: 52.3286, thresholdLon: 4.7119 },
    ],
    gates: ['D42', 'E18', 'C10'],
    parkingStands: ['R-Apron 78'],
  },
  {
    icao: 'LSZH',
    iata: 'ZRH',
    name: 'Zurich Airport',
    city: 'Zurich',
    country: 'Switzerland',
    region: 'Europe',
    lat: 47.4647,
    lon: 8.5492,
    elevationFt: 1417,
    runways: [
      { ident: '16', headingDeg: 155, lengthFt: 12139, widthFt: 197, surface: 'Concrete', thresholdLat: 47.4791, thresholdLon: 8.5378 },
      { ident: '34', headingDeg: 335, lengthFt: 12139, widthFt: 197, surface: 'Concrete', thresholdLat: 47.4488, thresholdLon: 8.5582 },
    ],
    gates: ['E34', 'A62', 'B38'],
    parkingStands: ['Whiskey Stand 5'],
  },
  {
    icao: 'LOWI',
    iata: 'INN',
    name: 'Innsbruck Kranebitten Airport',
    city: 'Innsbruck',
    country: 'Austria',
    region: 'Europe',
    lat: 47.2602,
    lon: 11.344,
    elevationFt: 1906,
    runways: [
      { ident: '26', headingDeg: 258, lengthFt: 6562, widthFt: 148, surface: 'Asphalt', thresholdLat: 47.2621, thresholdLon: 11.3568 },
      { ident: '08', headingDeg: 78, lengthFt: 6562, widthFt: 148, surface: 'Asphalt', thresholdLat: 47.2584, thresholdLon: 11.3309 },
    ],
    gates: ['Stand 4', 'Stand 7'],
    parkingStands: ['West Apron 2'],
  },
  {
    icao: 'LEMD',
    iata: 'MAD',
    name: 'Adolfo Suárez Madrid–Barajas Airport',
    city: 'Madrid',
    country: 'Spain',
    region: 'Europe',
    lat: 40.4983,
    lon: -3.5676,
    elevationFt: 2001,
    runways: [
      { ident: '32R', headingDeg: 323, lengthFt: 11483, widthFt: 197, surface: 'Asphalt', thresholdLat: 40.469, thresholdLon: -3.5396 },
      { ident: '14L', headingDeg: 143, lengthFt: 11483, widthFt: 197, surface: 'Asphalt', thresholdLat: 40.4945, thresholdLon: -3.5646 },
    ],
    gates: ['T4-H14', 'T4S-S22'],
    parkingStands: ['Remote Stand 314'],
  },
  {
    icao: 'LIRF',
    iata: 'FCO',
    name: 'Leonardo da Vinci–Fiumicino Airport',
    city: 'Rome',
    country: 'Italy',
    region: 'Europe',
    lat: 41.8003,
    lon: 12.2389,
    elevationFt: 15,
    runways: [
      { ident: '16R', headingDeg: 162, lengthFt: 12795, widthFt: 197, surface: 'Asphalt', thresholdLat: 41.845, thresholdLon: 12.2266 },
      { ident: '34L', headingDeg: 342, lengthFt: 12795, widthFt: 197, surface: 'Asphalt', thresholdLat: 41.8116, thresholdLon: 12.2414 },
    ],
    gates: ['E32', 'A42'],
    parkingStands: ['Apron 700 Stand 4'],
  },
  {
    icao: 'RJTT',
    iata: 'HND',
    name: 'Tokyo Haneda Airport',
    city: 'Tokyo',
    country: 'Japan',
    region: 'Asia-Pacific',
    lat: 35.5494,
    lon: 139.7798,
    elevationFt: 35,
    runways: [
      { ident: '34R', headingDeg: 337, lengthFt: 11024, widthFt: 197, surface: 'Asphalt', thresholdLat: 35.5378, thresholdLon: 139.7975 },
      { ident: '16L', headingDeg: 157, lengthFt: 11024, widthFt: 197, surface: 'Asphalt', thresholdLat: 35.5656, thresholdLon: 139.7834 },
      { ident: '34L', headingDeg: 337, lengthFt: 9843, widthFt: 197, surface: 'Asphalt', thresholdLat: 35.5349, thresholdLon: 139.7755 },
    ],
    gates: ['T3-112', 'T2-64', 'T1-18'],
    parkingStands: ['Spot 504', 'Cargo Spot 208'],
  },
  {
    icao: 'VHHH',
    iata: 'HKG',
    name: 'Hong Kong International Airport',
    city: 'Hong Kong',
    country: 'China',
    region: 'Asia-Pacific',
    lat: 22.308,
    lon: 113.9185,
    elevationFt: 28,
    runways: [
      { ident: '07R', headingDeg: 73, lengthFt: 12467, widthFt: 197, surface: 'Asphalt', thresholdLat: 22.2974, thresholdLon: 113.8961 },
      { ident: '25L', headingDeg: 253, lengthFt: 12467, widthFt: 197, surface: 'Asphalt', thresholdLat: 22.3075, thresholdLon: 113.9314 },
    ],
    gates: ['G34', 'G62', 'M208'],
    parkingStands: ['Cargo Stand C14'],
  },
  {
    icao: 'WSSS',
    iata: 'SIN',
    name: 'Singapore Changi Airport',
    city: 'Singapore',
    country: 'Singapore',
    region: 'Asia-Pacific',
    lat: 1.3644,
    lon: 103.9915,
    elevationFt: 22,
    runways: [
      { ident: '02L', headingDeg: 23, lengthFt: 13123, widthFt: 197, surface: 'Asphalt', thresholdLat: 1.3455, thresholdLon: 103.9746 },
      { ident: '20R', headingDeg: 203, lengthFt: 13123, widthFt: 197, surface: 'Asphalt', thresholdLat: 1.3788, thresholdLon: 103.9888 },
    ],
    gates: ['T3-B4', 'T1-D38', 'T2-E12'],
    parkingStands: ['Cargo Bay 506'],
  },
  {
    icao: 'RKSI',
    iata: 'ICN',
    name: 'Incheon International Airport',
    city: 'Seoul',
    country: 'South Korea',
    region: 'Asia-Pacific',
    lat: 37.4602,
    lon: 126.4407,
    elevationFt: 23,
    runways: [
      { ident: '33L', headingDeg: 332, lengthFt: 12303, widthFt: 197, surface: 'Asphalt', thresholdLat: 37.4508, thresholdLon: 126.4375 },
      { ident: '15R', headingDeg: 152, lengthFt: 12303, widthFt: 197, surface: 'Asphalt', thresholdLat: 37.4807, thresholdLon: 126.4176 },
    ],
    gates: ['T2-248', 'T1-34'],
    parkingStands: ['Cargo Stand 604'],
  },
  {
    icao: 'OMDB',
    iata: 'DXB',
    name: 'Dubai International Airport',
    city: 'Dubai',
    country: 'United Arab Emirates',
    region: 'Middle East',
    lat: 25.2532,
    lon: 55.3657,
    elevationFt: 62,
    runways: [
      { ident: '30R', headingDeg: 301, lengthFt: 13123, widthFt: 197, surface: 'Asphalt', thresholdLat: 25.2455, thresholdLon: 55.3886 },
      { ident: '12L', headingDeg: 121, lengthFt: 13123, widthFt: 197, surface: 'Asphalt', thresholdLat: 25.2638, thresholdLon: 55.3547 },
    ],
    gates: ['A14', 'B22', 'C18'],
    parkingStands: ['Stand F12', 'Cargo Apron D4'],
  },
  {
    icao: 'YSSY',
    iata: 'SYD',
    name: 'Sydney Kingsford Smith Airport',
    city: 'Sydney',
    country: 'Australia',
    region: 'Asia-Pacific',
    lat: -33.9461,
    lon: 151.1772,
    elevationFt: 21,
    runways: [
      { ident: '34L', headingDeg: 348, lengthFt: 12999, widthFt: 148, surface: 'Asphalt', thresholdLat: -33.9639, thresholdLon: 151.1795 },
      { ident: '16R', headingDeg: 168, lengthFt: 12999, widthFt: 148, surface: 'Asphalt', thresholdLat: -33.9288, thresholdLon: 151.1705 },
    ],
    gates: ['T1-32', 'T2-44'],
    parkingStands: ['Southeast Freight 4'],
  },
  {
    icao: 'NZQN',
    iata: 'ZQN',
    name: 'Queenstown Airport',
    city: 'Queenstown',
    country: 'New Zealand',
    region: 'Asia-Pacific',
    lat: -45.0211,
    lon: 168.7392,
    elevationFt: 1171,
    runways: [
      { ident: '05', headingDeg: 67, lengthFt: 6204, widthFt: 148, surface: 'Asphalt', thresholdLat: -45.0242, thresholdLon: 168.7285 },
      { ident: '23', headingDeg: 247, lengthFt: 6204, widthFt: 148, surface: 'Asphalt', thresholdLat: -45.0177, thresholdLon: 168.7501 },
    ],
    gates: ['Gate 3', 'Gate 6'],
    parkingStands: ['Apron Stand 2'],
  },
  {
    icao: 'SBGL',
    iata: 'GIG',
    name: 'Rio de Janeiro Galeão International Airport',
    city: 'Rio de Janeiro',
    country: 'Brazil',
    region: 'South America',
    lat: -22.8099,
    lon: -43.2506,
    elevationFt: 28,
    runways: [
      { ident: '10', headingDeg: 78, lengthFt: 13123, widthFt: 148, surface: 'Concrete', thresholdLat: -22.8114, thresholdLon: -43.2689 },
      { ident: '28', headingDeg: 258, lengthFt: 13123, widthFt: 148, surface: 'Concrete', thresholdLat: -22.8038, thresholdLon: -43.2305 },
    ],
    gates: ['T2-C42', 'T2-B18'],
    parkingStands: ['Cargo Patio 3'],
  },
  {
    icao: 'TNCM',
    iata: 'SXM',
    name: 'Princess Juliana International Airport',
    city: 'Philipsburg',
    country: 'Sint Maarten',
    region: 'Caribbean',
    lat: 18.041,
    lon: -63.1089,
    elevationFt: 14,
    runways: [
      { ident: '10', headingDeg: 85, lengthFt: 7546, widthFt: 148, surface: 'Asphalt', thresholdLat: 18.0398, thresholdLon: -63.1197 },
      { ident: '28', headingDeg: 265, lengthFt: 7546, widthFt: 148, surface: 'Asphalt', thresholdLat: 18.0419, thresholdLon: -63.0982 },
    ],
    gates: ['A2', 'B4'],
    parkingStands: ['Maho Apron 3'],
  },
];

export function findAirportByIcao(icao: string): AirportData | undefined {
  return WORLD_AIRPORTS.find((a) => a.icao.toUpperCase() === icao.toUpperCase());
}

export function findNearestAirport(
  lat: number,
  lon: number
): { airport: AirportData; distanceNm: number } {
  let best = WORLD_AIRPORTS[0];
  let bestDist = Infinity;
  for (const airport of WORLD_AIRPORTS) {
    const d = haversineNm(lat, lon, airport.lat, airport.lon);
    if (d < bestDist) {
      bestDist = d;
      best = airport;
    }
  }
  return { airport: best, distanceNm: bestDist };
}
