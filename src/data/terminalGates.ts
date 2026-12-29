import { AircraftId, AirportData, LiveryId } from '../types/flight';
import { WORLD_AIRPORTS } from './airports';
import { LIVERIES } from './liveries';
import { SUPPLEMENTAL_AIRPORTS } from './worldData';

export interface TerminalGateConfig {
  index: number;
  gate: string;
  concourse: 'A' | 'B' | 'C';
  x: number;
  flightNumber: string;
  liveryId: LiveryId;
  airline: string;
  aircraftId: AircraftId;
  destination: string;
  destinationIcao: string;
  time: string;
  status: 'ON TIME' | 'CHECK-IN' | 'BOARDING' | 'FINAL CALL' | 'ARRIVED';
  isPlayerFlight?: boolean;
}

export interface TerminalShopItem {
  id: string;
  shop: 'bistro' | 'duty-free';
  name: string;
  subtitle: string;
  price: number;
  category: string;
  consumable?: boolean;
  consumeMessage?: string;
}

export interface CarryOnBagItem {
  id: string;
  itemId: string;
  name: string;
  shop: 'bistro' | 'duty-free';
  price: number;
  consumable?: boolean;
  consumeMessage?: string;
  purchasedAt: string;
}

export const BISTRO_CATALOG: TerminalShopItem[] = [
  {
    id: 'bistro-espresso',
    shop: 'bistro',
    name: 'Double Espresso Shot',
    subtitle: 'Fresh dark-roast pull from the La Marzocco bar',
    price: 5,
    category: 'Coffee',
    consumable: true,
    consumeMessage: 'You sip the rich double espresso — wide awake for departure!',
  },
  {
    id: 'bistro-latte',
    shop: 'bistro',
    name: 'Caramel Oat Latte',
    subtitle: 'Steamed oat milk, Madagascar vanilla & caramel drizzle',
    price: 7,
    category: 'Coffee',
    consumable: true,
    consumeMessage: 'Warm caramel oat latte enjoyed overlooking the parked airliners.',
  },
  {
    id: 'bistro-croissant',
    shop: 'bistro',
    name: 'Warm Butter Croissant',
    subtitle: 'Flaky French laminated pastry baked every hour',
    price: 6,
    category: 'Bakery',
    consumable: true,
    consumeMessage: 'Flaky warm butter croissant eaten — delicious!',
  },
  {
    id: 'bistro-sandwich',
    shop: 'bistro',
    name: 'Artisan Club Panini',
    subtitle: 'Roasted turkey, smoked gouda & pesto on sourdough',
    price: 13,
    category: 'Hot Food',
    consumable: true,
    consumeMessage: 'You finish the hot Artisan Club Panini. Ready for a long-haul flight!',
  },
  {
    id: 'bistro-bento',
    shop: 'bistro',
    name: 'First-Class Sky Bento',
    subtitle: 'Teriyaki salmon, jasmine rice & sesame edamame',
    price: 16,
    category: 'Hot Food',
    consumable: true,
    consumeMessage: 'First-Class Sky Bento finished — top-tier airport dining!',
  },
  {
    id: 'bistro-water',
    shop: 'bistro',
    name: 'Alpine Mineral Water',
    subtitle: 'Chilled 750ml glass bottle for the cabin',
    price: 4,
    category: 'Drinks',
    consumable: true,
    consumeMessage: 'Refreshed with chilled Alpine Mineral Water.',
  },
];

export const DUTY_FREE_CATALOG: TerminalShopItem[] = [
  {
    id: 'df-sunglasses',
    shop: 'duty-free',
    name: 'Polarized Aviator Shades',
    subtitle: 'Titanium frame UV400 pilot sunglasses',
    price: 45,
    category: 'Eyewear',
    consumable: false,
  },
  {
    id: 'df-headphones',
    shop: 'duty-free',
    name: 'ANC Studio Headphones',
    subtitle: 'Active noise cancelling wireless cabin headset',
    price: 120,
    category: 'Electronics',
    consumable: false,
  },
  {
    id: 'df-parfum',
    shop: 'duty-free',
    name: 'Paris Eau de Parfum (100ml)',
    subtitle: 'Tax-free luxury travel edition fragrance',
    price: 85,
    category: 'Fragrance',
    consumable: false,
  },
  {
    id: 'df-chocolate',
    shop: 'duty-free',
    name: 'Swiss Gold Chocolate Box',
    subtitle: 'Assorted Zurich pralines & dark truffles',
    price: 18,
    category: 'Sweets',
    consumable: true,
    consumeMessage: 'You enjoy a velvety Swiss praline from your Duty Free box!',
  },
  {
    id: 'df-pillow',
    shop: 'duty-free',
    name: 'Memory Foam Neck Pillow',
    subtitle: 'Ergonomic charcoal travel pillow with snap clip',
    price: 22,
    category: 'Travel Gear',
    consumable: false,
  },
  {
    id: 'df-model',
    shop: 'duty-free',
    name: 'Die-Cast 1:200 Airliner Model',
    subtitle: 'Collector metal aircraft desk replica with stand',
    price: 35,
    category: 'Souvenirs',
    consumable: false,
  },
  {
    id: 'df-carryon',
    shop: 'duty-free',
    name: 'Polycarbonate Spinner Carry-On',
    subtitle: 'Lightweight cabin roller bag with TSA lock',
    price: 95,
    category: 'Luggage',
    consumable: false,
  },
];

export const TERMINAL_GATE_SPACING = 16; // 16m per gate × 35 gates = 560m concourse!
export const TERMINAL_GATE_COUNT = 35;

interface RoutePreset {
  city: string;
  icao: string;
  liveryId: LiveryId;
  code: string;
  aircraftId: AircraftId;
}

export interface PassengerAircraftWeight {
  id: AircraftId;
  weight: number;
  rarity: 'common' | 'uncommon' | 'rare' | 'ultra-rare';
}

// Weighted Passenger Mode aircraft pool:
// Common regional/narrowbody airliners (737 family, ATR 72, A320, ES-30) make up ~80% of flights,
// Uncommon widebody/turboprop/bizjets make up ~16%, and Rare exotic jets (A380, Concorde, CyberFly)
// make up ~4% so they still spawn in, just rarely!
export const PASSENGER_AIRCRAFT_WEIGHTS: PassengerAircraftWeight[] = [
  { id: 'b738', weight: 25, rarity: 'common' },
  { id: 'atr72', weight: 18, rarity: 'common' },
  { id: 'a320', weight: 17, rarity: 'common' },
  { id: 'b737_max8', weight: 13, rarity: 'common' },
  { id: 'b737_700', weight: 10, rarity: 'common' },
  { id: 'es30', weight: 6, rarity: 'common' },
  { id: 'b787_9', weight: 7, rarity: 'uncommon' },
  { id: 'kingair350', weight: 4, rarity: 'uncommon' },
  { id: 'c172', weight: 2.5, rarity: 'uncommon' },
  { id: 'learjet45', weight: 2.5, rarity: 'uncommon' },
  { id: 'a380', weight: 2.2, rarity: 'rare' },
  { id: 'concorde', weight: 1.2, rarity: 'ultra-rare' },
  { id: 'cyberfly', weight: 0.6, rarity: 'ultra-rare' },
];

const TOTAL_PASSENGER_AIRCRAFT_WEIGHT = PASSENGER_AIRCRAFT_WEIGHTS.reduce(
  (sum, item) => sum + item.weight,
  0
);

export function pickWeightedPassengerAircraftId(rng: () => number = Math.random): AircraftId {
  let roll = rng() * TOTAL_PASSENGER_AIRCRAFT_WEIGHT;
  for (const item of PASSENGER_AIRCRAFT_WEIGHTS) {
    roll -= item.weight;
    if (roll <= 0) return item.id;
  }
  return 'b738';
}

function createSeededTerminalRng(seed: number): () => number {
  let s = (seed >>> 0) || 1337;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// 38 diverse worldwide routes; aircraft types are assigned dynamically using realistic rarity weights
const GLOBAL_ROUTE_PRESETS: RoutePreset[] = [
  { city: 'London Heathrow', icao: 'EGLL', liveryId: 'britisshair', code: 'BA 001', aircraftId: 'b738' },
  { city: 'Tokyo Haneda', icao: 'RJTT', liveryId: 'singaporrair', code: 'SQ 634', aircraftId: 'b787_9' },
  { city: 'Paris Charles de Gaulle', icao: 'LFPG', liveryId: 'airfrancc', code: 'AF 002', aircraftId: 'a320' },
  { city: 'Dubai International', icao: 'OMDB', liveryId: 'emiratz', code: 'EK 001', aircraftId: 'b787_9' },
  { city: 'Frankfurt', icao: 'EDDF', liveryId: 'lufthanxa', code: 'LH 491', aircraftId: 'a320' },
  { city: 'Amsterdam Schiphol', icao: 'EHAM', liveryId: 'klmm', code: 'KL 605', aircraftId: 'b737_max8' },
  { city: 'Singapore Changi', icao: 'WSSS', liveryId: 'singaporrair', code: 'SQ 027', aircraftId: 'b787_9' },
  { city: 'Sydney', icao: 'YSSY', liveryId: 'qantass', code: 'QF 012', aircraftId: 'b787_9' },
  { city: 'New York JFK', icao: 'KJFK', liveryId: 'britisshair', code: 'BA 003', aircraftId: 'b738' },
  { city: 'Los Angeles', icao: 'KLAX', liveryId: 'alaskaa', code: 'AS 318', aircraftId: 'b737_max8' },
  { city: 'San Francisco', icao: 'KSFO', liveryId: 'southeast-air', code: 'SE 214', aircraftId: 'b737_700' },
  { city: "Chicago O'Hare", icao: 'KORD', liveryId: 'unitted', code: 'UA 883', aircraftId: 'b738' },
  { city: 'Miami', icao: 'KMIA', liveryId: 'amerikanair', code: 'AA 947', aircraftId: 'b737_max8' },
  { city: 'Las Vegas', icao: 'KLAS', liveryId: 'sperit', code: 'NK 619', aircraftId: 'a320' },
  { city: 'Honolulu', icao: 'PHNL', liveryId: 'aurorahawaiyaan', code: 'HA 021', aircraftId: 'b738' },
  { city: 'Denver', icao: 'KDEN', liveryId: 'southeast-air', code: 'SE 512', aircraftId: 'b737_700' },
  { city: 'Vancouver', icao: 'CYVR', liveryId: 'alaskaa', code: 'AS 204', aircraftId: 'atr72' },
  { city: 'Toronto Pearson', icao: 'CYYZ', liveryId: 'jettbloo', code: 'B6 742', aircraftId: 'a320' },
  { city: 'Seoul Incheon', icao: 'RKSI', liveryId: '67air', code: '67 808', aircraftId: 'b738' },
  { city: 'Hong Kong', icao: 'VHHH', liveryId: 'flydxb', code: 'FX 516', aircraftId: 'b787_9' },
  { city: 'Zurich', icao: 'LSZH', liveryId: 'lufthanxa', code: 'LH 774', aircraftId: 'a320' },
  { city: 'Rome Fiumicino', icao: 'LIRF', liveryId: 'turkisshair', code: 'TK 194', aircraftId: 'a320' },
  { city: 'Madrid Barajas', icao: 'LEMD', liveryId: 'ryannair', code: 'FR 482', aircraftId: 'b738' },
  { city: 'Innsbruck', icao: 'LOWI', liveryId: 'ryannair', code: 'FR 291', aircraftId: 'atr72' },
  { city: 'Rio de Janeiro', icao: 'SBGL', liveryId: 'wfs-house', code: 'YM 905', aircraftId: 'b738' },
  { city: 'Queenstown', icao: 'NZQN', liveryId: 'qantass', code: 'QF 149', aircraftId: 'atr72' },
  { city: 'Sint Maarten', icao: 'TNCM', liveryId: 'jettbloo', code: 'B6 787', aircraftId: 'atr72' },
  { city: 'Doha Hamad', icao: 'OTHH', liveryId: 'qatarrair', code: 'QR 720', aircraftId: 'b787_9' },
  { city: 'Istanbul', icao: 'LTFM', liveryId: 'turkisshair', code: 'TK 078', aircraftId: 'b738' },
  { city: 'New Delhi', icao: 'VIDP', liveryId: 'indiaair', code: 'AI 174', aircraftId: 'a320' },
  { city: 'Mumbai', icao: 'VABB', liveryId: 'indiaair', code: 'AI 102', aircraftId: 'a320' },
  { city: 'Boston Logan', icao: 'KBOS', liveryId: 'jettbloo', code: 'B6 416', aircraftId: 'es30' },
  { city: 'Atlanta', icao: 'KATL', liveryId: 'deltaah', code: 'DL 118', aircraftId: 'b737_700' },
  { city: 'Dallas Fort Worth', icao: 'KDFW', liveryId: 'amerikanair', code: 'AA 334', aircraftId: 'b738' },
  { city: 'Seattle-Tacoma', icao: 'KSEA', liveryId: 'alaskaa', code: 'AS 101', aircraftId: 'atr72' },
  { city: 'Anchorage', icao: 'PANC', liveryId: 'alaskaa', code: 'AS 099', aircraftId: 'b737_max8' },
  { city: 'Bangkok Suvarnabhumi', icao: 'VTBS', liveryId: 'flydxb', code: 'FX 622', aircraftId: 'b787_9' },
  { city: 'Dublin', icao: 'EIDW', liveryId: 'ryannair', code: 'FR 550', aircraftId: 'atr72' },
];

export const GATE_LABELS_35: string[] = [
  // Concourse A (West Wing: 12 gates)
  'A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'A7', 'A8', 'A9', 'A10', 'A11', 'A12',
  // Concourse B (Central Wing: 12 gates, B6 is dead-center x = 0!)
  'B1', 'B2', 'B3', 'B4', 'B5', 'B6', 'B7', 'B8', 'B9', 'B10', 'B11', 'B12',
  // Concourse C (East Wing: 11 gates)
  'C1', 'C2', 'C3', 'C4', 'C5', 'C6', 'C7', 'C8', 'C9', 'C10', 'C11',
];

export function getGateXCoordinate(index: number): number {
  // Index 17 is Gate B6 -> x = 0!
  // Index 0 (A1) -> x = -272m; Index 34 (C11) -> x = +272m
  return (index - 17) * TERMINAL_GATE_SPACING;
}

export function buildAll35TerminalGates(
  departureAirport: AirportData,
  playerLiveryId: LiveryId,
  playerAircraftId: AircraftId,
  preferredDest: AirportData | null,
  boardingReady: boolean,
  selectedFlightNumber?: string,
  sessionSeed = 202605
): TerminalGateConfig[] {
  const depIcao = departureAirport.icao.toUpperCase();
  const available = GLOBAL_ROUTE_PRESETS.filter((r) => r.icao !== depIcao);

  // Also grab any real airport from WORLD_AIRPORTS + SUPPLEMENTAL_AIRPORTS if needed
  const allRealAirports = [...WORLD_AIRPORTS, ...SUPPLEMENTAL_AIRPORTS];
  const primaryDestAp =
    (preferredDest && preferredDest.icao !== depIcao ? preferredDest : null) ||
    allRealAirports.find((a) => a.icao === 'EGLL' && a.icao !== depIcao) ||
    allRealAirports.find((a) => a.icao !== depIcao) ||
    WORLD_AIRPORTS[1];

  // Filter primary destination out of the pool so all 35 gates go to 35 DIFFERENT places
  const filteredPool = available.filter((r) => r.icao !== primaryDestAp.icao);
  const playerLiv = LIVERIES[playerLiveryId] || LIVERIES['southeast-air'];

  let depHash = sessionSeed;
  for (let k = 0; k < depIcao.length; k++) {
    depHash = (depHash * 31 + depIcao.charCodeAt(k)) >>> 0;
  }
  const rng = createSeededTerminalRng(depHash);

  const gates: TerminalGateConfig[] = [];
  let poolCursor = 0;

  for (let i = 0; i < TERMINAL_GATE_COUNT; i++) {
    const gateName = GATE_LABELS_35[i];
    const concourse = gateName[0] as 'A' | 'B' | 'C';
    const x = getGateXCoordinate(i);

    // Format staggered departure time starting at 14:20
    const totalMin = 14 * 60 + 20 + i * 9;
    const hh = String(Math.floor(totalMin / 60) % 24).padStart(2, '0');
    const mm = String(totalMin % 60).padStart(2, '0');
    const timeStr = `${hh}:${mm}`;

    if (i === 17) {
      // Gate B6 (center concourse right in front of Security): Player's primary assigned flight!
      const fNum = 'YMX247';
      const isSelected = !selectedFlightNumber || selectedFlightNumber === fNum;
      gates.push({
        index: i,
        gate: gateName,
        concourse,
        x,
        flightNumber: fNum,
        liveryId: playerLiv.id,
        airline: playerLiv.airline,
        aircraftId: playerAircraftId,
        destination: primaryDestAp.icao === 'EGLL' ? 'London Heathrow' : primaryDestAp.city,
        destinationIcao: primaryDestAp.icao,
        time: '14:40',
        status: boardingReady ? 'BOARDING' : 'CHECK-IN',
        isPlayerFlight: isSelected,
      });
      continue;
    }

    const preset = filteredPool[poolCursor % filteredPool.length];
    poolCursor++;
    const liv = LIVERIES[preset.liveryId] || LIVERIES['southeast-air'];
    const statusCycle: TerminalGateConfig['status'][] = [
      'BOARDING',
      'CHECK-IN',
      'ON TIME',
      'FINAL CALL',
      'ON TIME',
    ];
    const defaultStatus = statusCycle[i % statusCycle.length];
    const isSelected = selectedFlightNumber === preset.code;

    // Assign each gate's aircraft using weighted rarity (common 737/ATR/A320 very frequent; Concorde/CyberFly/A380 rare!)
    const weightedAircraftId = pickWeightedPassengerAircraftId(rng);

    gates.push({
      index: i,
      gate: gateName,
      concourse,
      x,
      flightNumber: preset.code,
      liveryId: liv.id,
      airline: liv.airline,
      aircraftId: weightedAircraftId,
      destination: preset.city,
      destinationIcao: preset.icao,
      time: timeStr,
      status: isSelected && boardingReady ? 'BOARDING' : defaultStatus,
      isPlayerFlight: isSelected,
    });
  }

  return gates;
}
