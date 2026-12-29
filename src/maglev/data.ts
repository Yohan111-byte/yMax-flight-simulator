import {
  GeoWaypoint,
  JourneyDef,
  JourneyId,
  MaglevSaveData,
  MaglevSettings,
  SpeedLimitZone,
  StationDef,
  TrackSegmentFeature,
  TrainId,
  TrainSpec,
} from './types';
import { EXTRA_GLOBAL_TRAINS } from './extraTrains';

export const MAGLEV_SAVE_KEY = 'maglev_sim_save_v1';

// 15 Authentic NYC MTA Subway Lines (cheaper than Maglevs, realistic normal subway train speeds 88–112 km/h)
function makeNycSubwayTrain(cfg: {
  id: TrainId;
  bullet: string;
  route: string;
  color: string;
  maxSpeedKmh: number;
  price: number;
}): TrainSpec {
  return {
    id: cfg.id,
    code: `MTA-${cfg.bullet}`,
    name: `NYC SUBWAY (${cfg.bullet}) TRAIN`,
    subtitle: `MTA R211 Stainless Steel · ${cfg.route}`,
    maxSpeedKmh: cfg.maxSpeedKmh,
    accelRating: 38,
    brakeRating: 54,
    comfortRating: 60,
    maxAccelMps2: 1.9,
    serviceBrakeMps2: 3.1,
    emergencyBrakeMps2: 6.2,
    dragCoeff: 0.00024,
    carCount: 4,
    noseLength: 2.4,
    primaryColor: '#cbd5e1',
    secondaryColor: cfg.color,
    accentColor: cfg.color,
    cockpitTrimColor: '#1e293b',
    interiorPalette: {
      floor: '#475569',
      wall: '#e2e8f0',
      seat: '#1d4ed8',
      seatAccent: cfg.color,
      ceilingLight: '#f8fafc',
    },
    cockpitStyle: 'basic',
    usesCatenary: false,
    price: cfg.price,
    unlockLevel: 1,
    unlockXp: 0,
    unlockJourneys: 0,
    unlockSummary: `Buy for $${cfg.price} (${cfg.price} pts)`,
    description: `Classic New York City MTA R211 (${cfg.bullet}) Subway train serving ${cfg.route} — stainless-steel body, authentic colored MTA bullet sign, third-rail electric power, and smooth ${cfg.maxSpeedKmh} km/h commuter rail speed.`,
  };
}

// 10 Advanced TriMet Portland MAX Light Rail Trains (Siemens S700 Type 6 / S70 Type 5 — advanced specs, strictly below Sound Transit 2 Line!)
function makeTrimetPortlandTrain(cfg: {
  id: TrainId;
  code: string;
  name: string;
  subtitle: string;
  color: string;
  secondaryColor: string;
  maxSpeedKmh: number;
  accel: number;
  brake: number;
  price: number;
  description: string;
}): TrainSpec {
  return {
    id: cfg.id,
    code: cfg.code,
    name: cfg.name,
    subtitle: cfg.subtitle,
    maxSpeedKmh: cfg.maxSpeedKmh,
    accelRating: Math.min(97, Math.round(78 + (cfg.maxSpeedKmh - 310) * 0.11)),
    brakeRating: Math.min(97, Math.round(80 + (cfg.maxSpeedKmh - 310) * 0.1)),
    comfortRating: 94,
    maxAccelMps2: cfg.accel,
    serviceBrakeMps2: cfg.brake,
    emergencyBrakeMps2: cfg.brake * 1.75,
    dragCoeff: 0.000078,
    carCount: 4,
    noseLength: 2.9,
    primaryColor: '#f8fafc',
    secondaryColor: cfg.secondaryColor,
    accentColor: cfg.color,
    cockpitTrimColor: '#0c1c36',
    interiorPalette: {
      floor: '#475569',
      wall: '#f1f5f9',
      seat: '#0f2b5b',
      seatAccent: cfg.color,
      ceilingLight: '#e0f2fe',
    },
    cockpitStyle: 'premium',
    usesCatenary: true,
    price: cfg.price,
    unlockLevel: 1,
    unlockXp: 0,
    unlockJourneys: 0,
    unlockSummary: `Buy for $${cfg.price.toLocaleString()} (${cfg.price.toLocaleString()} pts)`,
    description: cfg.description,
  };
}

const TRIMET_PORTLAND_TRAINS: TrainSpec[] = [
  makeTrimetPortlandTrain({
    id: 'trimet_blue',
    code: 'TM-BLU',
    name: 'TRIMET MAX · BLUE LINE',
    subtitle: 'Portland Siemens S700 Type 6 · Hillsboro–Gresham Corridor',
    color: '#0069aa',
    secondaryColor: '#083566',
    maxSpeedKmh: 360,
    accel: 7.4,
    brake: 8.6,
    price: 2200,
    description: 'TriMet Portland MAX Blue Line Siemens S700 Type 6 — overhead catenary light rail linking Hillsboro, Beaverton, Downtown Portland & Gresham with curved S700 nose and high-precision braking.',
  }),
  makeTrimetPortlandTrain({
    id: 'trimet_red',
    code: 'TM-RED',
    name: 'TRIMET MAX · RED LINE',
    subtitle: 'Portland Airport PDX Express · Siemens S700 Type 6',
    color: '#d11241',
    secondaryColor: '#7f1d1d',
    maxSpeedKmh: 395,
    accel: 8.1,
    brake: 9.0,
    price: 2800,
    description: 'TriMet MAX Red Line PDX Airport Express — sleek crimson Portland Siemens S700 Type 6 engineered for rapid airport-to-city-center transit.',
  }),
  makeTrimetPortlandTrain({
    id: 'trimet_green',
    code: 'TM-GRN',
    name: 'TRIMET MAX · GREEN LINE',
    subtitle: 'Clackamas Town Center – PSU · Siemens S700',
    color: '#008752',
    secondaryColor: '#064e3b',
    maxSpeedKmh: 370,
    accel: 7.6,
    brake: 8.8,
    price: 2500,
    description: 'TriMet MAX Green Line I-205 Express — emerald Portland livery with dual overhead pantographs, modern glass cockpit, and fast Clackamas-to-Downtown cruise.',
  }),
  makeTrimetPortlandTrain({
    id: 'trimet_yellow',
    code: 'TM-YLW',
    name: 'TRIMET MAX · YELLOW LINE',
    subtitle: 'Expo Center – Interstate Ave · Siemens S700',
    color: '#f5b800',
    secondaryColor: '#0f2b5b',
    maxSpeedKmh: 355,
    accel: 7.3,
    brake: 8.5,
    price: 2400,
    description: 'TriMet MAX Yellow Line North Portland Express — signature TriMet navy & gold stripe S700 running Interstate Ave to Expo Center.',
  }),
  makeTrimetPortlandTrain({
    id: 'trimet_orange',
    code: 'TM-ORG',
    name: 'TRIMET MAX · ORANGE LINE',
    subtitle: 'Tilikum Crossing – Milwaukie · Siemens S700',
    color: '#e87722',
    secondaryColor: '#7c2d12',
    maxSpeedKmh: 385,
    accel: 7.9,
    brake: 8.9,
    price: 3000,
    description: 'TriMet MAX Orange Line — iconic Tilikum Crossing bridge runner in warm Portland sunset orange & TriMet navy trim.',
  }),
  makeTrimetPortlandTrain({
    id: 'trimet_type6',
    code: 'TM-T6',
    name: 'TRIMET TYPE 6 · NEXT-GEN S700',
    subtitle: '2026 Portland Fleet Flagship · 465 km/h Advanced LRV',
    color: '#0284c7',
    secondaryColor: '#0b3563',
    maxSpeedKmh: 465,
    accel: 9.8,
    brake: 10.4,
    price: 6200,
    description: 'TriMet’s newest 2026 Type 6 Siemens S700 flagship — advanced 465 km/h traction, panoramic curved cab glass, overhead pantographs, and sleek Portland navy/sky-blue livery (second only to Sound Transit 2 Line).',
  }),
  makeTrimetPortlandTrain({
    id: 'trimet_type5',
    code: 'TM-T5',
    name: 'TRIMET TYPE 5 · CASCADE EXPRESS',
    subtitle: 'Siemens S70 Modernized · Columbia Gorge Runner',
    color: '#0ea5e9',
    secondaryColor: '#0c4a6e',
    maxSpeedKmh: 410,
    accel: 8.5,
    brake: 9.3,
    price: 3500,
    description: 'Upgraded TriMet Type 5 Cascade Express — smooth articulated 4-car consist built for elevated riverfront bridges and steep Pacific Northwest grades.',
  }),
  makeTrimetPortlandTrain({
    id: 'trimet_wes',
    code: 'TM-WES',
    name: 'TRIMET WES · COMMUTER EXPRESS',
    subtitle: 'Beaverton – Wilsonville Rapid Rail',
    color: '#1d4ed8',
    secondaryColor: '#0f172a',
    maxSpeedKmh: 420,
    accel: 8.7,
    brake: 9.5,
    price: 3900,
    description: 'TriMet Westside Express Service (WES) High-Speed Commuter — bold cobalt & silver livery built for rapid suburban sprints across Washington County.',
  }),
  makeTrimetPortlandTrain({
    id: 'trimet_streetcar',
    code: 'PDX-SC',
    name: 'PORTLAND STREETCAR · LOOP A/B',
    subtitle: 'Pearl District – Waterfront Modern LRV',
    color: '#14b8a6',
    secondaryColor: '#134e4a',
    maxSpeedKmh: 330,
    accel: 7.2,
    brake: 8.4,
    price: 2000,
    description: 'Modernized Portland Streetcar Loop A/B Express — crisp teal-and-pearl urban rail vehicle with high-visibility curved windshield and whisper-quiet traction.',
  }),
  makeTrimetPortlandTrain({
    id: 'trimet_fx_express',
    code: 'TM-FX',
    name: 'TRIMET MAX · FOOTHILLS RAPID',
    subtitle: 'Mt. Hood Corridor High-Output S700 · 475 km/h',
    color: '#06b6d4',
    secondaryColor: '#082f49',
    maxSpeedKmh: 475,
    accel: 10.1,
    brake: 10.6,
    price: 7500,
    description: 'TriMet’s highest-output MAX Foothills Rapid S700 — 475 km/h twin-pantograph performance engineered for mountain passes and elevated viaducts (still below Sound Transit 2 Line’s 500 km/h & 10³⁰ Warp!).',
  }),
];

const NYC_SUBWAY_TRAINS: TrainSpec[] = [
  makeNycSubwayTrain({ id: 'nyc_1', bullet: '1', route: 'Broadway–7th Ave Local', color: '#ee352e', maxSpeedKmh: 88, price: 20 }),
  makeNycSubwayTrain({ id: 'nyc_2', bullet: '2', route: '7th Ave Express', color: '#ee352e', maxSpeedKmh: 98, price: 25 }),
  makeNycSubwayTrain({ id: 'nyc_3', bullet: '3', route: '7th Ave Express', color: '#ee352e', maxSpeedKmh: 96, price: 30 }),
  makeNycSubwayTrain({ id: 'nyc_4', bullet: '4', route: 'Lexington Ave Express', color: '#00933c', maxSpeedKmh: 102, price: 35 }),
  makeNycSubwayTrain({ id: 'nyc_5', bullet: '5', route: 'Lexington Ave Express', color: '#00933c', maxSpeedKmh: 100, price: 40 }),
  makeNycSubwayTrain({ id: 'nyc_6', bullet: '6', route: 'Lexington Ave Local', color: '#00933c', maxSpeedKmh: 90, price: 45 }),
  makeNycSubwayTrain({ id: 'nyc_7', bullet: '7', route: 'Flushing Express', color: '#b933ad', maxSpeedKmh: 105, price: 50 }),
  makeNycSubwayTrain({ id: 'nyc_a', bullet: 'A', route: '8th Ave Express', color: '#0039a6', maxSpeedKmh: 112, price: 55 }),
  makeNycSubwayTrain({ id: 'nyc_c', bullet: 'C', route: '8th Ave Local', color: '#0039a6', maxSpeedKmh: 92, price: 60 }),
  makeNycSubwayTrain({ id: 'nyc_e', bullet: 'E', route: '8th Ave Express', color: '#0039a6', maxSpeedKmh: 106, price: 65 }),
  makeNycSubwayTrain({ id: 'nyc_b', bullet: 'B', route: '6th Ave Express', color: '#ff6319', maxSpeedKmh: 100, price: 70 }),
  makeNycSubwayTrain({ id: 'nyc_d', bullet: 'D', route: '6th Ave Express', color: '#ff6319', maxSpeedKmh: 108, price: 75 }),
  makeNycSubwayTrain({ id: 'nyc_f', bullet: 'F', route: 'Queens Blvd Express', color: '#ff6319', maxSpeedKmh: 104, price: 80 }),
  makeNycSubwayTrain({ id: 'nyc_n', bullet: 'N', route: 'Broadway Express', color: '#fccc0a', maxSpeedKmh: 106, price: 85 }),
  makeNycSubwayTrain({ id: 'nyc_q', bullet: 'Q', route: 'Second Ave / Broadway Express', color: '#fccc0a', maxSpeedKmh: 110, price: 90 }),
];

// Rebalanced Speeds: Link Line 2 = 500 km/h KING; ALL other trains slower!
export const TRAINS: TrainSpec[] = [
  {
    id: 'starter',
    code: 'MLV-01',
    name: 'MAGLEV STARTER',
    subtitle: 'Aero Commuter Levitation Series',
    maxSpeedKmh: 180,
    accelRating: 45,
    brakeRating: 56,
    comfortRating: 66,
    maxAccelMps2: 2.6,
    serviceBrakeMps2: 3.8,
    emergencyBrakeMps2: 7.8,
    dragCoeff: 0.00018,
    carCount: 3,
    noseLength: 5.8,
    primaryColor: '#e2e8f0',
    secondaryColor: '#1d4ed8',
    accentColor: '#38bdf8',
    cockpitTrimColor: '#1e293b',
    interiorPalette: {
      floor: '#334155',
      wall: '#e2e8f0',
      seat: '#1d4ed8',
      seatAccent: '#60a5fa',
      ceilingLight: '#e0f2fe',
    },
    cockpitStyle: 'basic',
    price: 0,
    unlockLevel: 1,
    unlockXp: 0,
    unlockJourneys: 0,
    unlockSummary: 'Free Starter Train',
    description:
      'Sleek commuter maglev with a seamless curved glass nose, bright urban transit cabin, and smooth 180 km/h electromagnetic cruise.',
  },
  ...NYC_SUBWAY_TRAINS,
  {
    id: 'express',
    code: 'MLV-02',
    name: 'MAGLEV EXPRESS',
    subtitle: 'JR L0-Series Duckbill Flyer',
    maxSpeedKmh: 230,
    accelRating: 58,
    brakeRating: 66,
    comfortRating: 75,
    maxAccelMps2: 3.3,
    serviceBrakeMps2: 4.5,
    emergencyBrakeMps2: 9.0,
    dragCoeff: 0.000155,
    carCount: 3,
    noseLength: 7.4,
    primaryColor: '#f8fafc',
    secondaryColor: '#0f3f8c',
    accentColor: '#06b6d4',
    cockpitTrimColor: '#0f2544',
    interiorPalette: {
      floor: '#1e293b',
      wall: '#f1f5f9',
      seat: '#0f766e',
      seatAccent: '#2dd4bf',
      ceilingLight: '#cffafe',
    },
    cockpitStyle: 'modern',
    price: 100,
    unlockLevel: 2,
    unlockXp: 400,
    unlockJourneys: 1,
    unlockSummary: 'Buy for $100 (100 pts)',
    description:
      'Long sweeping parabolic duckbill nose with royal blue side livery, panoramic business-class cabin, and 230 km/h intercity cruise.',
  },
  {
    id: 'velocity',
    code: 'MLV-03',
    name: 'MAGLEV VELOCITY',
    subtitle: 'CRRC Dolphin Carbon Interceptor',
    maxSpeedKmh: 280,
    accelRating: 70,
    brakeRating: 76,
    comfortRating: 82,
    maxAccelMps2: 4.1,
    serviceBrakeMps2: 5.4,
    emergencyBrakeMps2: 10.4,
    dragCoeff: 0.000135,
    carCount: 3,
    noseLength: 8.6,
    primaryColor: '#cbd5e1',
    secondaryColor: '#2563eb',
    accentColor: '#22d3ee',
    cockpitTrimColor: '#111827',
    interiorPalette: {
      floor: '#0f172a',
      wall: '#1e293b',
      seat: '#1d4ed8',
      seatAccent: '#38bdf8',
      ceilingLight: '#7dd3fc',
    },
    cockpitStyle: 'advanced',
    price: 200,
    unlockLevel: 3,
    unlockXp: 950,
    unlockJourneys: 2,
    unlockSummary: 'Buy for $200 (200 pts)',
    description:
      'Sculpted glossy dolphin prow in obsidian, silver, and electric cobalt with sport-recliner neon lounge and 280 km/h sprint.',
  },
  {
    id: 'apex',
    code: 'MLV-04',
    name: 'MAGLEV APEX',
    subtitle: 'Alpine Panoramic Glass-Dome Flyer',
    maxSpeedKmh: 330,
    accelRating: 80,
    brakeRating: 86,
    comfortRating: 89,
    maxAccelMps2: 4.9,
    serviceBrakeMps2: 6.4,
    emergencyBrakeMps2: 11.8,
    dragCoeff: 0.000118,
    carCount: 4,
    noseLength: 9.4,
    primaryColor: '#cbd5e1',
    secondaryColor: '#0284c7',
    accentColor: '#38bdf8',
    cockpitTrimColor: '#0c1d36',
    interiorPalette: {
      floor: '#1e293b',
      wall: '#e2e8f0',
      seat: '#0369a1',
      seatAccent: '#bae6fd',
      ceilingLight: '#e0f2fe',
    },
    cockpitStyle: 'premium',
    price: 400,
    unlockLevel: 5,
    unlockXp: 1900,
    unlockJourneys: 3,
    unlockSummary: 'Buy for $400 (400 pts)',
    description:
      'Aero-wedge prow with full panoramic glass skylight roof, superconducting alpine brakes, and 330 km/h high-speed precision.',
  },
  {
    id: 'hyperion',
    code: 'MLV-05',
    name: 'MAGLEV HYPERION',
    subtitle: 'Imperial Rail Coachworks · 440 km/h Needle Flagship',
    maxSpeedKmh: 440,
    accelRating: 88,
    brakeRating: 92,
    comfortRating: 96,
    maxAccelMps2: 6.4,
    serviceBrakeMps2: 7.8,
    emergencyBrakeMps2: 13.4,
    dragCoeff: 0.000095,
    carCount: 4,
    noseLength: 10.4,
    primaryColor: '#111827',
    secondaryColor: '#d97706',
    accentColor: '#fbbf24',
    cockpitTrimColor: '#1c1917',
    interiorPalette: {
      floor: '#292524',
      wall: '#f5f5f4',
      seat: '#78350f',
      seatAccent: '#fbbf24',
      ceilingLight: '#fef3c7',
    },
    cockpitStyle: 'luxury',
    price: 800,
    unlockLevel: 7,
    unlockXp: 3200,
    unlockJourneys: 5,
    unlockSummary: 'Buy for $800 (800 pts)',
    description:
      'Sweeping needle-prow executive flagship by Imperial Rail Coachworks adorned in brushed gold, walnut lounge cabin, and 440 km/h glide.',
  },
  {
    id: 'titan',
    code: 'MLV-06',
    name: 'MAGLEV TITAN',
    subtitle: 'YMAX SkunkWorks · 560 km/h Stealth Plasma Arrow',
    maxSpeedKmh: 560,
    accelRating: 97,
    brakeRating: 97,
    comfortRating: 98,
    maxAccelMps2: 9.2,
    serviceBrakeMps2: 10.2,
    emergencyBrakeMps2: 15.8,
    dragCoeff: 0.000072,
    carCount: 4,
    noseLength: 11.4,
    primaryColor: '#071124',
    secondaryColor: '#0891b2',
    accentColor: '#00f0ff',
    cockpitTrimColor: '#061529',
    interiorPalette: {
      floor: '#040b18',
      wall: '#0f172a',
      seat: '#0e7490',
      seatAccent: '#00f0ff',
      ceilingLight: '#67e8f9',
    },
    cockpitStyle: 'futuristic',
    price: 1500,
    unlockLevel: 9,
    unlockXp: 4800,
    unlockJourneys: 6,
    unlockSummary: 'Buy for $1,500 (1,500 pts)',
    description:
      'Faceted stealth wedge prow by YMAX SkunkWorks with dorsal aero fin, wide levitation apron, and blistering 560 km/h speed — faster than 2 Line!',
  },
  {
    id: 'link_line_1',
    code: 'ST-S3-1',
    name: '1 LINE · SOUND TRANSIT SERIES 3',
    subtitle: 'Sound Transit Series 3 · 450 km/h Sleek Twin-Stripe Express',
    maxSpeedKmh: 450,
    accelRating: 96,
    brakeRating: 96,
    comfortRating: 98,
    maxAccelMps2: 10.2,
    serviceBrakeMps2: 10.6,
    emergencyBrakeMps2: 18.5,
    dragCoeff: 0.000068,
    carCount: 4,
    noseLength: 3.1,
    primaryColor: '#eef3f8',
    secondaryColor: '#1e4ea3',
    accentColor: '#22c55e',
    cockpitTrimColor: '#0c2340',
    interiorPalette: {
      floor: '#475569',
      wall: '#f1f5f9',
      seat: '#1e4ea3',
      seatAccent: '#22c55e',
      ceilingLight: '#e0f2fe',
    },
    cockpitStyle: 'futuristic',
    isSpecialEdition: true,
    usesCatenary: true,
    price: 5000,
    unlockLevel: 1,
    unlockXp: 0,
    unlockJourneys: 0,
    unlockSummary: 'Buy for $5,000 (5,000 pts)',
    description:
      'Next-generation Sound Transit Series 3 (1 Line) — sleek sloped panoramic black nose, arched pearl-white frame, twin diagonal royal-blue stripes, recessed LED projectors & 450 km/h express speed!',
  },
  {
    id: 'link_line_2',
    code: 'ST-S3-2',
    name: '2 LINE · SOUND TRANSIT SERIES 3',
    subtitle: 'Sound Transit Series 3 Flagship · 500 km/h (Shift Warp up to 10³⁰ km/h!)',
    maxSpeedKmh: 500,
    accelRating: 100,
    brakeRating: 100,
    comfortRating: 100,
    maxAccelMps2: 11.5,
    serviceBrakeMps2: 11.5,
    emergencyBrakeMps2: 20.0,
    dragCoeff: 0.000062,
    carCount: 4,
    noseLength: 3.1,
    primaryColor: '#eef3f8',
    secondaryColor: '#1e4ea3',
    accentColor: '#38bdf8',
    cockpitTrimColor: '#0c2340',
    interiorPalette: {
      floor: '#475569',
      wall: '#f1f5f9',
      seat: '#1e4ea3',
      seatAccent: '#38bdf8',
      ceilingLight: '#e0f2fe',
    },
    cockpitStyle: 'futuristic',
    isSpecialEdition: true,
    usesCatenary: true,
    price: 100_000_000_000,
    unlockLevel: 1,
    unlockXp: 0,
    unlockJourneys: 0,
    unlockSummary: 'Buy for $100,000,000,000 (+ Roller Coaster Ride)',
    description:
      'The ultimate Sound Transit Series 3 (2 Line) flagship — sleek sloped panoramic nose, brushed-silver chin, twin diagonal royal-blue stripes & MOST EXPENSIVE train! Hold SHIFT exclusively on 2 Line to hyper-warp up to 10³⁰ km/h, and includes access to the Roller Coaster Ride!',
  },
  {
    id: 'link_line_3',
    code: 'ST-S3-3',
    name: '3 LINE · SOUND TRANSIT SERIES 3',
    subtitle: 'Sound Transit Series 3 Teardrop Silver Bezel · 470 km/h Express',
    maxSpeedKmh: 470,
    accelRating: 97,
    brakeRating: 97,
    comfortRating: 99,
    maxAccelMps2: 10.6,
    serviceBrakeMps2: 10.9,
    emergencyBrakeMps2: 19.0,
    dragCoeff: 0.000066,
    carCount: 4,
    noseLength: 3.25,
    primaryColor: '#d8e0ea',
    secondaryColor: '#1b4594',
    accentColor: '#e11d74',
    cockpitTrimColor: '#0c2340',
    interiorPalette: {
      floor: '#475569',
      wall: '#f1f5f9',
      seat: '#1b4594',
      seatAccent: '#ec4899',
      ceilingLight: '#e0f2fe',
    },
    cockpitStyle: 'futuristic',
    isSpecialEdition: true,
    usesCatenary: true,
    price: 7000,
    unlockLevel: 1,
    unlockXp: 0,
    unlockJourneys: 0,
    unlockSummary: 'Buy for $7,000 (7,000 pts)',
    description:
      'Sound Transit Series 3 (3 Line) — ultra-sleek brushed-silver teardrop horseshoe bezel sweeping around the raked black windshield with deep royal cobalt lower body & 470 km/h cruise!',
  },
  {
    id: 'link_line_4',
    code: 'ST-S3-4',
    name: '4 LINE · SOUND TRANSIT SERIES 3',
    subtitle: 'Sound Transit Series 3 Cobalt Wrap · 485 km/h Express',
    maxSpeedKmh: 485,
    accelRating: 99,
    brakeRating: 98,
    comfortRating: 99,
    maxAccelMps2: 11.1,
    serviceBrakeMps2: 11.2,
    emergencyBrakeMps2: 19.5,
    dragCoeff: 0.000064,
    carCount: 4,
    noseLength: 3.12,
    primaryColor: '#1e4ea3',
    secondaryColor: '#16387c',
    accentColor: '#8b5cf6',
    cockpitTrimColor: '#0c2340',
    interiorPalette: {
      floor: '#475569',
      wall: '#f1f5f9',
      seat: '#1e4ea3',
      seatAccent: '#a78bfa',
      ceilingLight: '#e0f2fe',
    },
    cockpitStyle: 'futuristic',
    isSpecialEdition: true,
    usesCatenary: true,
    price: 8500,
    unlockLevel: 1,
    unlockXp: 0,
    unlockJourneys: 0,
    unlockSummary: 'Buy for $8,500 (8,500 pts)',
    description:
      'Sound Transit Series 3 (4 Line) — full royal cobalt-blue aerodynamic wrap frame, sculpted curved chin, smoked panoramic glass nose, 4-dot amber pillar LEDs & 485 km/h express traction!',
  },
  ...TRIMET_PORTLAND_TRAINS,
  ...EXTRA_GLOBAL_TRAINS,
];

export const TRAIN_BY_ID: Record<TrainId, TrainSpec> = TRAINS.reduce(
  (acc, train) => {
    acc[train.id] = train;
    return acc;
  },
  {} as Record<TrainId, TrainSpec>
);

// Helper: compute Haversine distance in meters between two GPS coordinates
function haversineMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371000;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function buildGeoJourney(config: {
  id: JourneyId;
  name: string;
  lineCode: string;
  lineColorHex: string;
  regionId: JourneyDef['regionId'];
  regionName: string;
  difficulty: JourneyDef['difficulty'];
  recommendedSpeedKmh: number;
  maxTrackLimitKmh: number;
  xpReward: number;
  description: string;
  highlights: string[];
  skyTopHex: string;
  skyHorizonHex: string;
  fogHex: string;
  sunColorHex: string;
  waypoints: GeoWaypoint[];
  splitFraction?: number;
  leftBranchLabel?: string;
  rightBranchLabel?: string;
}): JourneyDef {
  const wps = config.waypoints;
  const stations: StationDef[] = [];
  const features: TrackSegmentFeature[] = [];
  const speedZones: SpeedLimitZone[] = [];

  let cumM = 0;
  const wpDistances: number[] = [0];
  for (let i = 1; i < wps.length; i++) {
    cumM += haversineMeters(wps[i - 1].lat, wps[i - 1].lng, wps[i].lat, wps[i].lng);
    wpDistances.push(cumM);
  }
  const totalLengthM = Math.max(2400, Math.round(cumM));

  // Extract real GPS stations
  let stIdx = 0;
  for (let i = 0; i < wps.length; i++) {
    const wp = wps[i];
    if (wp.stationName) {
      stations.push({
        id: `${config.id}_st_${stIdx}`,
        name: wp.stationName,
        distanceM: Math.round(wpDistances[i]),
        platformLengthM: i === 0 || i === wps.length - 1 ? 210 : 185,
        isStart: i === 0,
        isTerminal: i === wps.length - 1,
        lat: wp.lat,
        lng: wp.lng,
        lineBadge: config.lineCode,
      });
      stIdx++;
    }
  }

  // Extract tunnels, bridges, viaducts
  let curFeat: TrackSegmentFeature | null = null;
  for (let i = 0; i < wps.length; i++) {
    const wp = wps[i];
    const kind: TrackSegmentFeature['type'] | null = wp.isTunnel
      ? 'tunnel'
      : wp.isBridge
      ? 'bridge'
      : wp.isViaduct
      ? 'viaduct'
      : null;

    if (kind && (!curFeat || curFeat.type !== kind)) {
      if (curFeat) {
        curFeat.endM = Math.round(wpDistances[i]);
        features.push(curFeat);
      }
      curFeat = {
        startM: Math.max(120, Math.round(wpDistances[i] - 80)),
        endM: Math.min(totalLengthM - 120, Math.round(wpDistances[i] + 350)),
        type: kind,
        label: wp.stationName
          ? `${wp.stationName} ${kind === 'tunnel' ? 'Transit Tunnel' : kind === 'bridge' ? 'Bridge' : 'Viaduct'}`
          : `${config.regionName} ${kind}`,
      };
    } else if (kind && curFeat && curFeat.type === kind) {
      curFeat.endM = Math.min(totalLengthM - 120, Math.round(wpDistances[i] + 180));
    } else if (!kind && curFeat) {
      curFeat.endM = Math.min(totalLengthM - 120, Math.round(wpDistances[i] - 60));
      if (curFeat.endM > curFeat.startM + 100) features.push(curFeat);
      curFeat = null;
    }
  }
  if (curFeat) features.push(curFeat);

  // Speed zones
  speedZones.push(
    { startM: 0, endM: 320, limitKmh: Math.min(220, config.maxTrackLimitKmh), label: 'Terminal Departure' },
    {
      startM: 320,
      endM: Math.max(600, totalLengthM - 420),
      limitKmh: config.maxTrackLimitKmh,
      label: `${config.name} High-Speed Corridor`,
    },
    {
      startM: Math.max(600, totalLengthM - 420),
      endM: totalLengthM + 200,
      limitKmh: Math.min(220, config.maxTrackLimitKmh),
      label: 'Terminal Approach',
    }
  );

  // Real siding/express track separator mid-route
  const splitFrac = config.splitFraction ?? 0.36;
  const splitStartM = Math.round(totalLengthM * splitFrac);
  const splitSpan = Math.min(2600, Math.round(totalLengthM * 0.16));
  const midSt = stations[Math.floor(stations.length * splitFrac)] ?? stations[1] ?? stations[0];

  return {
    id: config.id,
    name: config.name,
    lineCode: config.lineCode,
    lineColorHex: config.lineColorHex,
    regionId: config.regionId,
    regionName: config.regionName,
    startStation: stations[0]?.name ?? 'Origin Terminal',
    endStation: stations[stations.length - 1]?.name ?? 'Destination Terminal',
    distanceKm: Number((totalLengthM / 1000).toFixed(1)),
    totalLengthM,
    isInfinite: false,
    recommendedSpeedKmh: config.recommendedSpeedKmh,
    maxTrackLimitKmh: config.maxTrackLimitKmh,
    xpReward: config.xpReward,
    difficulty: config.difficulty,
    description: config.description,
    highlights: config.highlights,
    skyTopHex: config.skyTopHex,
    skyHorizonHex: config.skyHorizonHex,
    fogHex: config.fogHex,
    sunColorHex: config.sunColorHex,
    originLat: wps[0].lat,
    originLng: wps[0].lng,
    geoWaypoints: wps,
    stations,
    trackSplit: {
      id: `${config.id}_split`,
      splitStartM,
      fullDivergeM: splitStartM + Math.round(splitSpan * 0.25),
      mergeStartM: splitStartM + Math.round(splitSpan * 0.75),
      mergeEndM: splitStartM + splitSpan,
      lateralOffsetM: 28,
      leftLabel: config.leftBranchLabel ?? 'Local Station Track',
      leftStationName: midSt?.name ?? 'Midline Station',
      rightLabel: config.rightBranchLabel ?? 'Express Bypass Track',
      rightStationName: `${midSt?.name ?? 'Midline'} Express`,
    },
    speedZones,
    features,
  };
}

// REAL SOUND TRANSIT LINK LINE 2 WAYPOINTS (Exact GPS + Real MSL Terrain Elevations: Downtown Redmond -> Bellevue -> Mercer Island -> Seattle -> UW -> Lynnwood -> Paine Field -> Everett Station!)
const LINK_2_LINE_FULL_WAYPOINTS: GeoWaypoint[] = [
  { lat: 47.6740, lng: -122.1215, elevM: 22, stationName: 'Downtown Redmond', isViaduct: true },
  { lat: 47.6656, lng: -122.1172, elevM: 28, stationName: 'Marymoor Village (S.E. Redmond)', isViaduct: true },
  { lat: 47.6540, lng: -122.1285, elevM: 88, isViaduct: true },
  { lat: 47.6431, lng: -122.1391, elevM: 122, stationName: 'Redmond Technology', isViaduct: true },
  { lat: 47.6322, lng: -122.1404, elevM: 118, stationName: 'Overlake Village', isViaduct: true },
  { lat: 47.6263, lng: -122.1642, elevM: 68, stationName: 'Bel-Red / 130th Ave NE' },
  { lat: 47.6211, lng: -122.1786, elevM: 62, stationName: 'Spring District / 120th' },
  { lat: 47.6180, lng: -122.1897, elevM: 76, stationName: 'Wilburton', isViaduct: true },
  { lat: 47.6156, lng: -122.1966, elevM: 94, stationName: 'Bellevue Downtown', isViaduct: true },
  { lat: 47.6095, lng: -122.1959, elevM: 66, stationName: 'East Main' },
  { lat: 47.5892, lng: -122.1912, elevM: 32, stationName: 'South Bellevue', isBridge: true },
  { lat: 47.5885, lng: -122.2120, elevM: 24, isBridge: true }, // East Channel Bridge over Lake Washington
  { lat: 47.5880, lng: -122.2315, elevM: 72, stationName: 'Mercer Island', isBridge: true },
  { lat: 47.5898, lng: -122.2625, elevM: 20, isBridge: true }, // I-90 Homer Hadley Floating Bridge across Lake Washington!
  { lat: 47.5905, lng: -122.2977, elevM: 68, stationName: 'Judkins Park' },
  { lat: 47.5942, lng: -122.3130, elevM: 86, isTunnel: true }, // Mount Baker Ridge Tunnel!
  { lat: 47.5983, lng: -122.3279, elevM: 46, stationName: 'Intl. District / Chinatown', isTunnel: true },
  { lat: 47.6021, lng: -122.3316, elevM: 62, stationName: 'Pioneer Square', isTunnel: true },
  { lat: 47.6072, lng: -122.3358, elevM: 88, stationName: 'Symphony / University St.', isTunnel: true },
  { lat: 47.6114, lng: -122.3375, elevM: 96, stationName: 'Westlake', isTunnel: true },
  { lat: 47.6196, lng: -122.3204, elevM: 136, stationName: 'Capitol Hill', isTunnel: true },
  { lat: 47.6497, lng: -122.3037, elevM: 42, stationName: 'University of Washington' },
  { lat: 47.6604, lng: -122.3142, elevM: 72, stationName: 'U District' },
  { lat: 47.6764, lng: -122.3175, elevM: 94, stationName: 'Roosevelt' },
  { lat: 47.7022, lng: -122.3279, elevM: 108, stationName: 'Northgate', isViaduct: true },
  { lat: 47.7235, lng: -122.3237, elevM: 124, stationName: 'Pinehurst / NE 130th', isViaduct: true },
  { lat: 47.7367, lng: -122.3232, elevM: 142, stationName: 'Shoreline South / 148th', isViaduct: true },
  { lat: 47.7627, lng: -122.3227, elevM: 148, stationName: 'Shoreline North / 185th', isViaduct: true },
  { lat: 47.7867, lng: -122.3118, elevM: 152, stationName: 'Mountlake Terrace', isViaduct: true },
  { lat: 47.8152, lng: -122.2950, elevM: 146, stationName: 'Lynnwood City Center', isViaduct: true },
  { lat: 47.8328, lng: -122.2750, elevM: 156, stationName: 'West Alderwood', isViaduct: true },
  { lat: 47.8565, lng: -122.2660, elevM: 162, stationName: 'Ash Way', isViaduct: true },
  { lat: 47.8820, lng: -122.2565, elevM: 168, stationName: 'Mariner', isViaduct: true },
  { lat: 47.9082, lng: -122.2680, elevM: 184, stationName: 'S.R. 99 / Paine Field', isViaduct: true },
  { lat: 47.9265, lng: -122.2610, elevM: 162, stationName: 'S.W. Everett Industrial Ctr.' },
  { lat: 47.9756, lng: -122.1977, elevM: 48, stationName: 'Everett Station', isViaduct: true },
];

// Full East Link + Northgate + Shoreline + Lynnwood 2 Line Corridor (~52 km, 26 real stations!)
const LINK_2_LINE_EASTSIDE_WAYPOINTS: GeoWaypoint[] = LINK_2_LINE_FULL_WAYPOINTS.slice(0, 30);

// REAL SOUND TRANSIT LINK LINE 1 FULL SPINE (ALL 35 Real Stations: Tacoma Dome -> Federal Way -> SeaTac -> Downtown Seattle -> UW -> Lynnwood -> Everett Station, ~110 km!)
const LINK_1_LINE_WAYPOINTS: GeoWaypoint[] = [
  { lat: 47.2392, lng: -122.4281, elevM: 28, stationName: 'Tacoma Dome Station', isViaduct: true },
  { lat: 47.2394, lng: -122.4112, elevM: 32, stationName: 'Portland Ave (Tacoma)', isViaduct: true },
  { lat: 47.2430, lng: -122.3612, elevM: 24, stationName: 'Fife', isBridge: true },
  { lat: 47.2912, lng: -122.3095, elevM: 112, stationName: 'South Federal Way', isViaduct: true },
  { lat: 47.3175, lng: -122.3045, elevM: 138, stationName: 'Federal Way Downtown', isViaduct: true },
  { lat: 47.3596, lng: -122.2995, elevM: 126, stationName: 'Star Lake', isViaduct: true },
  { lat: 47.3865, lng: -122.2988, elevM: 134, stationName: 'Kent / Des Moines', isViaduct: true },
  { lat: 47.4227, lng: -122.2977, elevM: 132, stationName: 'Angle Lake', isViaduct: true },
  { lat: 47.4448, lng: -122.2966, elevM: 138, stationName: 'SeaTac / Airport', isViaduct: true },
  { lat: 47.4643, lng: -122.2884, elevM: 76, stationName: 'Tukwila Intl. Blvd', isViaduct: true },
  { lat: 47.4930, lng: -122.2760, elevM: 28, isBridge: true }, // Duwamish River Valley crossing
  { lat: 47.5223, lng: -122.2794, elevM: 44, stationName: 'Rainier Beach' },
  { lat: 47.5375, lng: -122.2815, elevM: 52, stationName: 'Othello' },
  { lat: 47.5590, lng: -122.2923, elevM: 48, stationName: 'Columbia City' },
  { lat: 47.5764, lng: -122.2977, elevM: 56, stationName: 'Mount Baker', isViaduct: true },
  { lat: 47.5792, lng: -122.3112, elevM: 112, stationName: 'Beacon Hill', isTunnel: true },
  { lat: 47.5800, lng: -122.3274, elevM: 24, stationName: 'SODO' },
  { lat: 47.5914, lng: -122.3274, elevM: 24, stationName: 'Stadium' },
  { lat: 47.5983, lng: -122.3279, elevM: 46, stationName: 'Intl. District / Chinatown', isTunnel: true },
  { lat: 47.6021, lng: -122.3316, elevM: 62, stationName: 'Pioneer Square', isTunnel: true },
  { lat: 47.6072, lng: -122.3358, elevM: 88, stationName: 'Symphony / University St.', isTunnel: true },
  { lat: 47.6114, lng: -122.3375, elevM: 96, stationName: 'Westlake', isTunnel: true },
  { lat: 47.6196, lng: -122.3204, elevM: 136, stationName: 'Capitol Hill', isTunnel: true },
  { lat: 47.6497, lng: -122.3037, elevM: 42, stationName: 'University of Washington' },
  { lat: 47.6604, lng: -122.3142, elevM: 72, stationName: 'U District' },
  { lat: 47.6764, lng: -122.3175, elevM: 94, stationName: 'Roosevelt' },
  { lat: 47.7022, lng: -122.3279, elevM: 108, stationName: 'Northgate', isViaduct: true },
  { lat: 47.7235, lng: -122.3237, elevM: 124, stationName: 'Pinehurst / NE 130th', isViaduct: true },
  { lat: 47.7367, lng: -122.3232, elevM: 142, stationName: 'Shoreline South / 148th', isViaduct: true },
  { lat: 47.7627, lng: -122.3227, elevM: 148, stationName: 'Shoreline North / 185th', isViaduct: true },
  { lat: 47.7867, lng: -122.3118, elevM: 152, stationName: 'Mountlake Terrace', isViaduct: true },
  { lat: 47.8152, lng: -122.2950, elevM: 146, stationName: 'Lynnwood City Center', isViaduct: true },
  { lat: 47.8328, lng: -122.2750, elevM: 156, stationName: 'West Alderwood', isViaduct: true },
  { lat: 47.8565, lng: -122.2660, elevM: 162, stationName: 'Ash Way', isViaduct: true },
  { lat: 47.8820, lng: -122.2565, elevM: 168, stationName: 'Mariner', isViaduct: true },
  { lat: 47.9756, lng: -122.1977, elevM: 48, stationName: 'Everett Station', isViaduct: true },
];

// REAL SOUND TRANSIT LINK LINE 3 FULL CORRIDOR (West Seattle -> SODO -> Downtown -> SLU -> Seattle Center -> Ballard -> Northgate -> Lynnwood -> Paine Field -> Everett -> Marysville, ~78 km, 27 real stations!)
const LINK_3_LINE_WAYPOINTS: GeoWaypoint[] = [
  { lat: 47.5612, lng: -122.3868, elevM: 118, stationName: 'Alaska Junction (West Seattle)', isViaduct: true },
  { lat: 47.5685, lng: -122.3712, elevM: 88, stationName: 'S.W. Avalon Way', isBridge: true },
  { lat: 47.5712, lng: -122.3578, elevM: 58, stationName: 'Delridge / West Seattle Bridge', isBridge: true },
  { lat: 47.5800, lng: -122.3274, elevM: 28, stationName: 'SODO' },
  { lat: 47.5914, lng: -122.3274, elevM: 26, stationName: 'Stadium' },
  { lat: 47.5983, lng: -122.3279, elevM: 46, stationName: 'Intl. District / Chinatown', isTunnel: true },
  { lat: 47.6042, lng: -122.3335, elevM: 74, stationName: 'Midtown / Pioneer Square', isTunnel: true },
  { lat: 47.6114, lng: -122.3375, elevM: 96, stationName: 'Westlake', isTunnel: true },
  { lat: 47.6184, lng: -122.3388, elevM: 78, stationName: 'Denny', isTunnel: true },
  { lat: 47.6248, lng: -122.3386, elevM: 44, stationName: 'South Lake Union', isTunnel: true },
  { lat: 47.6215, lng: -122.3509, elevM: 52, stationName: 'Seattle Center', isTunnel: true },
  { lat: 47.6378, lng: -122.3768, elevM: 32, stationName: 'Smith Cove', isViaduct: true },
  { lat: 47.6512, lng: -122.3782, elevM: 28, stationName: 'Interbay', isBridge: true },
  { lat: 47.6687, lng: -122.3843, elevM: 46, stationName: 'Ballard', isViaduct: true },
  { lat: 47.7022, lng: -122.3279, elevM: 108, stationName: 'Northgate', isViaduct: true },
  { lat: 47.7235, lng: -122.3237, elevM: 124, stationName: 'Pinehurst / NE 130th', isViaduct: true },
  { lat: 47.7367, lng: -122.3232, elevM: 142, stationName: 'Shoreline South / 148th', isViaduct: true },
  { lat: 47.7627, lng: -122.3227, elevM: 148, stationName: 'Shoreline North / 185th', isViaduct: true },
  { lat: 47.7867, lng: -122.3118, elevM: 152, stationName: 'Mountlake Terrace', isViaduct: true },
  { lat: 47.8152, lng: -122.2950, elevM: 146, stationName: 'Lynnwood City Center', isViaduct: true },
  { lat: 47.8328, lng: -122.2750, elevM: 156, stationName: 'West Alderwood', isViaduct: true },
  { lat: 47.8565, lng: -122.2660, elevM: 162, stationName: 'Ash Way', isViaduct: true },
  { lat: 47.8820, lng: -122.2565, elevM: 168, stationName: 'Mariner', isViaduct: true },
  { lat: 47.9082, lng: -122.2680, elevM: 184, stationName: 'S.R. 99 / Paine Field Airport Rd', isViaduct: true },
  { lat: 47.9265, lng: -122.2610, elevM: 162, stationName: 'S.W. Everett Industrial Ctr.' },
  { lat: 47.9756, lng: -122.1977, elevM: 48, stationName: 'Everett Station', isViaduct: true },
  { lat: 48.0518, lng: -122.1771, elevM: 32, stationName: 'Marysville Station', isBridge: true },
];

// REAL SOUND TRANSIT LINK LINE 4 REGIONAL CORRIDOR (Woodinville -> Totem Lake -> Kirkland -> Bellevue -> Eastgate -> Issaquah -> Snoqualmie -> North Bend, ~64 km, 15 real stations!)
const LINK_4_LINE_WAYPOINTS: GeoWaypoint[] = [
  { lat: 47.7543, lng: -122.1635, elevM: 32, stationName: 'Woodinville', isViaduct: true },
  { lat: 47.7115, lng: -122.1825, elevM: 76, stationName: 'Totem Lake / Kirkland', isViaduct: true },
  { lat: 47.6435, lng: -122.1995, elevM: 72, stationName: 'South Kirkland', isViaduct: true },
  { lat: 47.6180, lng: -122.1897, elevM: 76, stationName: 'Wilburton', isViaduct: true },
  { lat: 47.6156, lng: -122.1966, elevM: 94, stationName: 'Bellevue Downtown', isViaduct: true },
  { lat: 47.6095, lng: -122.1959, elevM: 66, stationName: 'East Main' },
  { lat: 47.5892, lng: -122.1912, elevM: 34, stationName: 'South Bellevue', isViaduct: true },
  { lat: 47.5815, lng: -122.1670, elevM: 58, stationName: 'Richards Rd.' },
  { lat: 47.5798, lng: -122.1482, elevM: 118, stationName: 'Eastgate', isViaduct: true },
  { lat: 47.5625, lng: -122.1045, elevM: 155, stationName: 'Lakemont', isBridge: true },
  { lat: 47.5301, lng: -122.0326, elevM: 52, stationName: 'Issaquah' },
  { lat: 47.5425, lng: -121.9990, elevM: 148, stationName: 'Issaquah Highlands', isViaduct: true },
  { lat: 47.5262, lng: -121.9362, elevM: 172, stationName: 'Preston', isBridge: true },
  { lat: 47.5287, lng: -121.8254, elevM: 218, stationName: 'Snoqualmie Ridge', isViaduct: true },
  { lat: 47.4957, lng: -121.7868, elevM: 146, stationName: 'North Bend Station' },
];

// REAL JR TOKAIDO / SHINKANSEN MEGA-CORRIDOR (Omiya -> Ueno -> Tokyo Station -> Shinagawa -> Yokohama -> Fujisawa -> Odawara -> Atami, ~142 km, 16 real Japanese train stations!)
const TOKYO_YOKOHAMA_WAYPOINTS: GeoWaypoint[] = [
  { lat: 35.9062, lng: 139.6240, elevM: 34, stationName: 'Omiya Station', isViaduct: true },
  { lat: 35.7776, lng: 139.7210, elevM: 28, stationName: 'Akabane Station', isViaduct: true },
  { lat: 35.7141, lng: 139.7774, elevM: 32, stationName: 'Ueno Station', isViaduct: true },
  { lat: 35.6812, lng: 139.7671, elevM: 42, stationName: 'Tokyo Station', isViaduct: true },
  { lat: 35.6664, lng: 139.7583, elevM: 44, stationName: 'Shimbashi Station', isViaduct: true },
  { lat: 35.6554, lng: 139.7571, elevM: 48, stationName: 'Hamamatsucho / Tokyo Tower', isViaduct: true },
  { lat: 35.6285, lng: 139.7387, elevM: 46, stationName: 'Shinagawa Station', isViaduct: true },
  { lat: 35.5314, lng: 139.6969, elevM: 34, stationName: 'Kawasaki Station', isBridge: true },
  { lat: 35.4658, lng: 139.6223, elevM: 44, stationName: 'Yokohama Station', isViaduct: true },
  { lat: 35.4009, lng: 139.5342, elevM: 52, stationName: 'Totsuka Station' },
  { lat: 35.3541, lng: 139.5313, elevM: 38, stationName: 'Ofuna Station' },
  { lat: 35.3388, lng: 139.4875, elevM: 34, stationName: 'Fujisawa Station' },
  { lat: 35.3303, lng: 139.4068, elevM: 30, stationName: 'Chigasaki Station' },
  { lat: 35.3276, lng: 139.3504, elevM: 28, stationName: 'Hiratsuka Station', isBridge: true },
  { lat: 35.2562, lng: 139.1556, elevM: 56, stationName: 'Odawara Station', isViaduct: true },
  { lat: 35.1820, lng: 139.1180, elevM: 98, isTunnel: true }, // Izu Coastal Mountain Tunnel
  { lat: 35.1032, lng: 139.0777, elevM: 88, stationName: 'Atami Station', isViaduct: true },
];

// REAL BAY AREA CALTRAIN + SAN FRANCISCO + GOLDEN GATE + SMART RAIL CORRIDOR (San Jose Diridon -> Palo Alto -> SFO -> SF 4th & King -> Salesforce -> Golden Gate -> San Rafael -> Santa Rosa, ~165 km, 19 real stations!)
const SF_BAY_GOLDEN_GATE_WAYPOINTS: GeoWaypoint[] = [
  { lat: 37.3297, lng: -121.9020, elevM: 38, stationName: 'San Jose Diridon Station', isViaduct: true },
  { lat: 37.3532, lng: -121.9361, elevM: 34, stationName: 'Santa Clara Station' },
  { lat: 37.3784, lng: -122.0307, elevM: 44, stationName: 'Sunnyvale Station' },
  { lat: 37.3944, lng: -122.0760, elevM: 42, stationName: 'Mountain View Station' },
  { lat: 37.4431, lng: -122.1649, elevM: 36, stationName: 'Palo Alto Station' },
  { lat: 37.4855, lng: -122.2319, elevM: 28, stationName: 'Redwood City Station' },
  { lat: 37.5681, lng: -122.3239, elevM: 30, stationName: 'San Mateo Station', isViaduct: true },
  { lat: 37.6003, lng: -122.3867, elevM: 32, stationName: 'Millbrae / SFO Transit Center', isViaduct: true },
  { lat: 37.6559, lng: -122.4049, elevM: 36, stationName: 'South San Francisco Station' },
  { lat: 37.7764, lng: -122.3943, elevM: 32, stationName: 'San Francisco 4th & King', isViaduct: true },
  { lat: 37.7897, lng: -122.3965, elevM: 58, stationName: 'Salesforce Transit Center SF', isViaduct: true },
  { lat: 37.8065, lng: -122.4165, elevM: 36, stationName: 'Fisherman’s Wharf', isViaduct: true },
  { lat: 37.8080, lng: -122.4765, elevM: 94, stationName: 'Presidio / Golden Gate South', isBridge: true },
  { lat: 37.8199, lng: -122.4783, elevM: 112, isBridge: true }, // Golden Gate Bridge span!
  { lat: 37.8591, lng: -122.4853, elevM: 44, stationName: 'Sausalito Marin Terminal' },
  { lat: 37.9465, lng: -122.5095, elevM: 28, stationName: 'Larkspur SMART Station', isViaduct: true },
  { lat: 37.9718, lng: -122.5227, elevM: 36, stationName: 'San Rafael Transit Center' },
  { lat: 38.1052, lng: -122.5677, elevM: 34, stationName: 'Novato Downtown SMART' },
  { lat: 38.2374, lng: -122.6335, elevM: 32, stationName: 'Petaluma Downtown SMART' },
  { lat: 38.4366, lng: -122.7219, elevM: 64, stationName: 'Santa Rosa Downtown SMART', isViaduct: true },
];

// REAL SBB SWISS FEDERAL RAILWAYS TRANS-ALPINE CORRIDOR (Zürich HB -> Zug -> Arth-Goldau -> Lucerne -> Stans -> Sarnen -> Lungern -> Meiringen -> Brienz -> Interlaken Ost -> Spiez -> Thun -> Bern HB, ~175 km, 15 real Swiss stations!)
const SWISS_ALPS_WAYPOINTS: GeoWaypoint[] = [
  { lat: 47.3779, lng: 8.5402, elevM: 422, stationName: 'Zürich HB (Hauptbahnhof)', isViaduct: true },
  { lat: 47.2957, lng: 8.5646, elevM: 445, stationName: 'Thalwil' },
  { lat: 47.2320, lng: 8.5420, elevM: 472, isTunnel: true }, // Zimmerberg Base Tunnel
  { lat: 47.1736, lng: 8.5153, elevM: 442, stationName: 'Zug', isViaduct: true },
  { lat: 47.0489, lng: 8.5495, elevM: 525, stationName: 'Arth-Goldau' },
  { lat: 47.0502, lng: 8.3093, elevM: 455, stationName: 'Lucerne (Luzern Bahnhof)', isViaduct: true },
  { lat: 46.9570, lng: 8.3662, elevM: 475, stationName: 'Stans', isTunnel: true },
  { lat: 46.8963, lng: 8.2455, elevM: 505, stationName: 'Sarnen' },
  { lat: 46.8350, lng: 8.1835, elevM: 540, stationName: 'Giswil', isTunnel: true },
  { lat: 46.8080, lng: 8.1720, elevM: 685, isTunnel: true }, // Brünig Alpine Mountain Bore
  { lat: 46.7848, lng: 8.1602, elevM: 760, stationName: 'Lungern', isBridge: true },
  { lat: 46.7280, lng: 8.1852, elevM: 625, stationName: 'Meiringen', isTunnel: true },
  { lat: 46.7549, lng: 8.0378, elevM: 585, stationName: 'Brienz', isBridge: true },
  { lat: 46.6905, lng: 7.8691, elevM: 590, stationName: 'Interlaken Ost', isViaduct: true },
  { lat: 46.6865, lng: 7.6801, elevM: 642, stationName: 'Spiez' },
  { lat: 46.7548, lng: 7.6296, elevM: 575, stationName: 'Thun', isViaduct: true },
  { lat: 46.9488, lng: 7.4391, elevM: 558, stationName: 'Bern HB (Hauptbahnhof)', isViaduct: true },
];

// REAL NYC SUBWAY + METRO-NORTH HUDSON LINE CORRIDOR (Coney Island -> Brooklyn -> Wall St -> WTC -> Penn Station -> Grand Central -> Harlem -> Yankee Stadium -> Yonkers -> Tarrytown -> Croton-Harmon -> Peekskill, ~88 km, 20 real stations!)
const MANHATTAN_NYC_WAYPOINTS: GeoWaypoint[] = [
  { lat: 40.5774, lng: -73.9812, elevM: 24, stationName: 'Coney Island – Stillwell Av', isViaduct: true },
  { lat: 40.6844, lng: -73.9777, elevM: 42, stationName: 'Atlantic Av – Barclays Ctr', isTunnel: true },
  { lat: 40.6924, lng: -73.9901, elevM: 48, stationName: 'Borough Hall (Brooklyn)', isTunnel: true },
  { lat: 40.7069, lng: -74.0091, elevM: 56, stationName: 'Wall Street', isTunnel: true },
  { lat: 40.7115, lng: -74.0113, elevM: 72, stationName: 'World Trade Center Oculus', isTunnel: true },
  { lat: 40.7195, lng: -74.0017, elevM: 68, stationName: 'Canal Street', isTunnel: true },
  { lat: 40.7357, lng: -73.9906, elevM: 78, stationName: '14 St – Union Square', isTunnel: true },
  { lat: 40.7506, lng: -73.9935, elevM: 92, stationName: 'New York Penn Station (34 St)', isTunnel: true },
  { lat: 40.7559, lng: -73.9870, elevM: 96, stationName: 'Times Sq – 42 St', isTunnel: true },
  { lat: 40.7527, lng: -73.9772, elevM: 94, stationName: 'Grand Central Terminal (42 St)', isTunnel: true },
  { lat: 40.7681, lng: -73.9819, elevM: 86, stationName: 'Columbus Circle – 59 St', isTunnel: true },
  { lat: 40.8052, lng: -73.9391, elevM: 64, stationName: 'Harlem – 125 St', isViaduct: true },
  { lat: 40.8257, lng: -73.9301, elevM: 42, stationName: 'Yankees – E 153 St', isViaduct: true },
  { lat: 40.8789, lng: -73.9227, elevM: 28, stationName: 'Spuyten Duyvil', isBridge: true },
  { lat: 40.9356, lng: -73.9023, elevM: 32, stationName: 'Yonkers Station', isViaduct: true },
  { lat: 41.0124, lng: -73.8794, elevM: 26, stationName: 'Dobbs Ferry' },
  { lat: 41.0756, lng: -73.8655, elevM: 28, stationName: 'Tarrytown', isBridge: true },
  { lat: 41.1560, lng: -73.8698, elevM: 26, stationName: 'Ossining' },
  { lat: 41.1897, lng: -73.8825, elevM: 26, stationName: 'Croton-Harmon', isViaduct: true },
  { lat: 41.2852, lng: -73.9306, elevM: 30, stationName: 'Peekskill Station', isViaduct: true },
];

// REAL MT. FUJI / TOKAIDO SHINKANSEN LONG CORRIDOR (Shizuoka -> Shimizu -> Fuji -> Shin-Fuji -> Mt. Fuji Mountain Tunnels -> Gotemba -> Hakone Tunnel -> Odawara -> Shin-Yokohama -> Shinagawa -> Tokyo Station, ~185 km, 11 real Japanese stations!)
const MT_FUJI_SHINKANSEN_WAYPOINTS: GeoWaypoint[] = [
  { lat: 34.9717, lng: 138.3891, elevM: 36, stationName: 'Shizuoka Station', isViaduct: true },
  { lat: 35.0235, lng: 138.4889, elevM: 32, stationName: 'Shimizu Station', isViaduct: true },
  { lat: 35.1514, lng: 138.6512, elevM: 42, stationName: 'Fuji Station', isViaduct: true },
  { lat: 35.1422, lng: 138.6634, elevM: 48, stationName: 'Shin-Fuji Station', isViaduct: true },
  { lat: 35.1880, lng: 138.7120, elevM: 165, isTunnel: true }, // Mt. Fuji West Foothills Mountain Tunnel!
  { lat: 35.2260, lng: 138.7580, elevM: 285, stationName: 'Fuji Foothills Portal', isTunnel: true },
  { lat: 35.2650, lng: 138.8460, elevM: 390, isTunnel: true }, // Mt. Fuji Deep Volcanic Ridge Tunnel!
  { lat: 35.3005, lng: 138.9344, elevM: 480, stationName: 'Gotemba Station', isBridge: true },
  { lat: 35.2790, lng: 139.0420, elevM: 280, isTunnel: true }, // Hakone Mountain Pass Tunnel!
  { lat: 35.2562, lng: 139.1556, elevM: 75, stationName: 'Odawara Station', isViaduct: true },
  { lat: 35.3276, lng: 139.3504, elevM: 42, stationName: 'Hiratsuka Station', isBridge: true },
  { lat: 35.5075, lng: 139.6176, elevM: 58, stationName: 'Shin-Yokohama Station', isViaduct: true },
  { lat: 35.6285, lng: 139.7387, elevM: 48, stationName: 'Shinagawa Station', isViaduct: true },
  { lat: 35.6812, lng: 139.7671, elevM: 44, stationName: 'Tokyo Station', isViaduct: true },
];

export const JOURNEYS: JourneyDef[] = [
  buildGeoJourney({
    id: 'seattle_link_line_1_ballard',
    name: '1 LINE · TACOMA DOME – SEATAC – EVERETT (FULL)',
    lineCode: '1',
    lineColorHex: '#28a745',
    regionId: 'seattle_link',
    regionName: 'Seattle · Sound Transit 1 Line',
    difficulty: 'Real Transit',
    recommendedSpeedKmh: 450,
    maxTrackLimitKmh: 500,
    xpReward: 2400,
    description:
      'The complete 100+ km Sound Transit 1 Line Puget Sound spine on live Google Earth 3D! Depart Tacoma Dome through Federal Way, Angle Lake, SeaTac Airport, Rainier Valley, Beacon Hill Tunnel, SODO, Downtown Seattle, Capitol Hill, UW, Northgate, Shoreline, and Lynnwood all the way to Everett Station!',
    highlights: [
      'ALL 35 Real Sound Transit 1 Line Stations (Tacoma Dome → Everett Station)',
      'SeaTac Airport → Rainier Valley → Downtown Seattle Tunnel → UW → Lynnwood',
      'Full 500 km/h Express Clearance across Puget Sound',
    ],
    skyTopHex: '#15528a',
    skyHorizonHex: '#a3d5f5',
    fogHex: '#b7dff5',
    sunColorHex: '#fff9ea',
    waypoints: LINK_1_LINE_WAYPOINTS,
    splitFraction: 0.45,
    leftBranchLabel: 'Rainier Valley Local',
    rightBranchLabel: 'Airport Express Track',
  }),
  buildGeoJourney({
    id: 'seattle_link_line_2_full',
    name: '2 LINE · REDMOND – SEATTLE – EVERETT (FULL)',
    lineCode: '2',
    lineColorHex: '#0072ce',
    regionId: 'seattle_link',
    regionName: 'Seattle · Sound Transit 2 Line',
    difficulty: 'Real Transit',
    recommendedSpeedKmh: 500,
    maxTrackLimitKmh: 500,
    xpReward: 2200,
    description:
      'The complete extended Sound Transit Link 2 Line on live Google Maps 3D! Depart Downtown Redmond through Bellevue Downtown, cross Lake Washington on the I-90 Floating Bridge via Mercer Island, dive into the Downtown Seattle Westlake Tunnel, and surge north past UW, Northgate, Shoreline, Lynnwood, Mariner, and Paine Field to Everett Station!',
    highlights: [
      'ALL 32 Real Sound Transit 2 Line Stations (Downtown Redmond → Everett Station)',
      'Cross Lake Washington I-90 Floating Bridge & Downtown Seattle Tunnel',
      'Full 500 km/h High-Speed Clearance for the 2 Line Flagship',
    ],
    skyTopHex: '#15528a',
    skyHorizonHex: '#a3d5f5',
    fogHex: '#b7dff5',
    sunColorHex: '#fff9ea',
    waypoints: LINK_2_LINE_FULL_WAYPOINTS,
    splitFraction: 0.34,
    leftBranchLabel: 'Bellevue / Mercer Local',
    rightBranchLabel: 'I-90 Express Track',
  }),
  buildGeoJourney({
    id: 'seattle_link_line_2_eastside',
    name: '2 LINE · REDMOND – BELLEVUE – LYNNWOOD',
    lineCode: '2',
    lineColorHex: '#0072ce',
    regionId: 'seattle_link',
    regionName: 'Seattle · East Link 2 Line',
    difficulty: 'Real Transit',
    recommendedSpeedKmh: 500,
    maxTrackLimitKmh: 500,
    xpReward: 1650,
    description:
      'Full Eastside-to-Lynnwood Link 2 Line run over live Google Earth 3D! Race from Downtown Redmond past Microsoft Redmond Tech, Bellevue skyscrapers, Mercer Island, Lake Washington I-90 Floating Bridge, Downtown Seattle Westlake Tunnel, Capitol Hill, UW, Northgate, and Shoreline all the way to Lynnwood City Center!',
    highlights: [
      '26 Real Stations: Downtown Redmond → Bellevue → Westlake → UW → Lynnwood',
      'Real Google Maps 3D Bellevue Skyline, Lake Washington & Downtown Seattle',
      '500 km/h Express Clearance + Downtown Seattle Transit Tunnel',
    ],
    skyTopHex: '#15528a',
    skyHorizonHex: '#a3d5f5',
    fogHex: '#b7dff5',
    sunColorHex: '#fff9ea',
    waypoints: LINK_2_LINE_EASTSIDE_WAYPOINTS,
    splitFraction: 0.42,
    leftBranchLabel: 'Mercer Island Local',
    rightBranchLabel: 'Lake Washington Express',
  }),
  buildGeoJourney({
    id: 'seattle_link_line_3_everett',
    name: '3 LINE · WEST SEATTLE – BALLARD – MARYSVILLE',
    lineCode: '3',
    lineColorHex: '#e11d74',
    regionId: 'seattle_link',
    regionName: 'Seattle · Sound Transit 3 Line',
    difficulty: 'Real Transit',
    recommendedSpeedKmh: 450,
    maxTrackLimitKmh: 500,
    xpReward: 2100,
    description:
      'Complete Sound Transit 3 Line (Pink): Launch from Alaska Junction in West Seattle, cross the West Seattle Bridge, thread through SODO, Downtown Seattle, South Lake Union, Seattle Center, Interbay, Ballard, Northgate, Lynnwood, Paine Field, and Everett Station all the way to Marysville!',
    highlights: [
      '27 Real Stations: West Seattle → Downtown → Ballard → Lynnwood → Everett → Marysville',
      'Real Google Earth 3D West Seattle Bridge, Seattle Center & Boeing Everett Corridor',
      'Full 500 km/h clearance north of Northgate',
    ],
    skyTopHex: '#15528a',
    skyHorizonHex: '#a3d5f5',
    fogHex: '#b7dff5',
    sunColorHex: '#fff9ea',
    waypoints: LINK_3_LINE_WAYPOINTS,
    splitFraction: 0.48,
    leftBranchLabel: 'Ballard / Lynnwood Local',
    rightBranchLabel: 'Paine Field Express',
  }),
  buildGeoJourney({
    id: 'seattle_link_line_4_issaquah',
    name: '4 LINE · WOODINVILLE – BELLEVUE – NORTH BEND',
    lineCode: '4',
    lineColorHex: '#7c3aed',
    regionId: 'seattle_link',
    regionName: 'Seattle · Sound Transit 4 Line',
    difficulty: 'Real Transit',
    recommendedSpeedKmh: 400,
    maxTrackLimitKmh: 500,
    xpReward: 1800,
    description:
      'Extended Sound Transit 4 Line (Purple): Glide from Woodinville and Totem Lake through Kirkland, Bellevue Downtown, Eastgate, Issaquah, Issaquah Highlands, and Snoqualmie Ridge into North Bend along the Cascade foothills on live Google Earth 3D!',
    highlights: [
      '15 Real Stations: Woodinville → Kirkland → Bellevue → Issaquah → Snoqualmie → North Bend',
      'Real Google Earth 3D Lake Sammamish & Cascade Foothills scenery',
      'Elevated Eastside & Snoqualmie Valley Rail Corridor',
    ],
    skyTopHex: '#15528a',
    skyHorizonHex: '#a3d5f5',
    fogHex: '#b7dff5',
    sunColorHex: '#fff9ea',
    waypoints: LINK_4_LINE_WAYPOINTS,
    splitFraction: 0.45,
    leftBranchLabel: 'Bellevue East Main',
    rightBranchLabel: 'I-90 Express Bypass',
  }),
  buildGeoJourney({
    id: 'metropolis_express',
    name: 'TOKAIDO EXPRESS · OMIYA – TOKYO – ATAMI',
    lineCode: 'JP',
    lineColorHex: '#0ea5e9',
    regionId: 'metropolis',
    regionName: 'Tokyo – Atami · Japan 3D',
    difficulty: 'Standard',
    recommendedSpeedKmh: 420,
    maxTrackLimitKmh: 500,
    xpReward: 2600,
    description:
      'Full 140+ km Japanese JR Tokaido Rail Mega-Corridor on Google Earth 3D! Depart Omiya through Akabane, Ueno, Tokyo Station, Shimbashi, Hamamatsucho, Shinagawa, Kawasaki, Yokohama, Totsuka, Ofuna, Fujisawa, Chigasaki, Hiratsuka, and Odawara all the way to Atami!',
    highlights: [
      '16 Real Japanese Stations: Omiya → Ueno → Tokyo → Shinagawa → Yokohama → Odawara → Atami',
      'Real Google Earth 3D Tokyo Skyline, Yokohama Bay & Shonan Pacific Coast',
      '500 km/h Express Shinkansen Corridor Clearance',
    ],
    skyTopHex: '#0a2244',
    skyHorizonHex: '#7cc4e8',
    fogHex: '#9bd0ea',
    sunColorHex: '#fff4dc',
    waypoints: TOKYO_YOKOHAMA_WAYPOINTS,
    splitFraction: 0.4,
    leftBranchLabel: 'Yokohama Local',
    rightBranchLabel: 'Tokaido Express',
  }),
  buildGeoJourney({
    id: 'coastline_run',
    name: 'BAY AREA RAIL · SAN JOSE – SF – SANTA ROSA',
    lineCode: 'SF',
    lineColorHex: '#f97316',
    regionId: 'coastline',
    regionName: 'San Francisco Bay · 3D',
    difficulty: 'Scenic',
    recommendedSpeedKmh: 440,
    maxTrackLimitKmh: 500,
    xpReward: 2800,
    description:
      'Epic 165+ km Northern California Caltrain + Golden Gate + SMART Rail Corridor! Depart San Jose Diridon through Palo Alto, Redwood City, San Mateo, Millbrae SFO, San Francisco 4th & King, Salesforce Transit Center, across the Golden Gate Bridge, through San Rafael, Novato, and Petaluma to Santa Rosa!',
    highlights: [
      '19 Real Stations: San Jose Diridon → Palo Alto → SFO → SF → Golden Gate → Santa Rosa',
      'Real Google Earth 3D Silicon Valley, Downtown SF, Golden Gate Bridge & Wine Country',
      'High-Speed Peninsula & Coastal Viaducts',
    ],
    skyTopHex: '#0a3a66',
    skyHorizonHex: '#93dcf5',
    fogHex: '#a5dff2',
    sunColorHex: '#fff7e6',
    waypoints: SF_BAY_GOLDEN_GATE_WAYPOINTS,
    splitFraction: 0.42,
    leftBranchLabel: 'Peninsula Local',
    rightBranchLabel: 'Golden Gate Express',
  }),
  buildGeoJourney({
    id: 'mountain_express',
    name: 'SWISS ALPS · ZÜRICH HB – LUCERNE – BERN HB',
    lineCode: 'CH',
    lineColorHex: '#dc2626',
    regionId: 'mountain',
    regionName: 'Swiss Alps · 3D',
    difficulty: 'Technical',
    recommendedSpeedKmh: 420,
    maxTrackLimitKmh: 500,
    xpReward: 2900,
    description:
      'Grand 175+ km SBB Swiss Trans-Alpine Corridor on live Google Earth 3D! Depart Zürich HB through Zug, Arth-Goldau, Lucerne, Stans, Sarnen, Giswil, Brünig Pass Tunnel, Lungern, Meiringen, Brienz, Interlaken Ost, Spiez, and Thun all the way to Bern HB!',
    highlights: [
      '15 Real Swiss Stations: Zürich HB → Zug → Lucerne → Interlaken Ost → Thun → Bern HB',
      'Real Alpine Mountain Tunnels, Turquoise Glacial Lakes & Snow-Capped Peaks',
      'Scenic High-Elevation Rail Banking',
    ],
    skyTopHex: '#102c52',
    skyHorizonHex: '#b8d7f0',
    fogHex: '#c4def2',
    sunColorHex: '#f8fbff',
    waypoints: SWISS_ALPS_WAYPOINTS,
    splitFraction: 0.42,
    leftBranchLabel: 'Lake Vista Track',
    rightBranchLabel: 'Alpine Express Track',
  }),
  buildGeoJourney({
    id: 'financial_district',
    name: 'NEW YORK · CONEY ISLAND – MANHATTAN – PEEKSKILL',
    lineCode: 'NY',
    lineColorHex: '#eab308',
    regionId: 'financial',
    regionName: 'New York Metro · 3D',
    difficulty: 'High-Speed',
    recommendedSpeedKmh: 420,
    maxTrackLimitKmh: 500,
    xpReward: 2300,
    description:
      'Full 88+ km NYC Subway & Metro-North Hudson Line Mega-Run! Depart Coney Island through Brooklyn, Wall St, World Trade Center Oculus, Union Sq, Penn Station, Times Sq, Grand Central Terminal, Harlem 125 St, Yankee Stadium, Yonkers, Tarrytown, and Croton-Harmon all the way to Peekskill!',
    highlights: [
      '20 Real Stations: Coney Island → WTC → Penn Station → Grand Central → Yonkers → Peekskill',
      'Real Google Earth 3D Manhattan Skyline, Subway Tunnels & Hudson River Valley',
      '500 km/h Regional Express Corridor',
    ],
    skyTopHex: '#09162e',
    skyHorizonHex: '#5988b8',
    fogHex: '#5f8bb8',
    sunColorHex: '#ffe2b8',
    waypoints: MANHATTAN_NYC_WAYPOINTS,
    splitFraction: 0.4,
    leftBranchLabel: 'Midtown Local',
    rightBranchLabel: 'Hudson Express',
  }),
  buildGeoJourney({
    id: 'countryside_express',
    name: 'MT. FUJI SHINKANSEN · SHIZUOKA – TOKYO',
    lineCode: 'FJ',
    lineColorHex: '#14b8a6',
    regionId: 'countryside',
    regionName: 'Mt. Fuji – Tokyo · Japan 3D',
    difficulty: 'Ultra-Express',
    recommendedSpeedKmh: 500,
    maxTrackLimitKmh: 500,
    xpReward: 3000,
    description:
      'Epic 185+ km Shinkansen run from Shizuoka and Shimizu through Fuji, Shin-Fuji, deep concrete Mt. Fuji volcanic ridge tunnels, Gotemba, Hakone Pass Tunnel, Odawara, Hiratsuka, Shin-Yokohama, and Shinagawa straight into Tokyo Station at 500 km/h!',
    highlights: [
      '11 Real Stations: Shizuoka → Shin-Fuji → Gotemba → Odawara → Shin-Yokohama → Tokyo',
      'Real Concrete Mountain Tunnels through Mt. Fuji Foothills & Hakone Pass',
      'Unrestricted 500 km/h High-Speed Shinkansen Corridor',
    ],
    skyTopHex: '#154b80',
    skyHorizonHex: '#a9dcf5',
    fogHex: '#b4e1f5',
    sunColorHex: '#fff8e2',
    waypoints: MT_FUJI_SHINKANSEN_WAYPOINTS,
    splitFraction: 0.44,
    leftBranchLabel: 'Fuji Foothills Track',
    rightBranchLabel: 'Shinkansen 500 Track',
  }),
  // Backward-compatible ID alias pointing to real Link Line 2 Everett -> Redmond (Southbound Express!)
  buildGeoJourney({
    id: 'seattle_link_line_2_infinite',
    name: '2 LINE · EVERETT → REDMOND SOUTHBOUND',
    lineCode: '2',
    lineColorHex: '#0284c7',
    regionId: 'seattle_link',
    regionName: 'Seattle · 2 Line Southbound',
    difficulty: 'Real Transit',
    recommendedSpeedKmh: 500,
    maxTrackLimitKmh: 500,
    xpReward: 2200,
    description:
      'Full Southbound Sound Transit 2 Line from Everett Station through Paine Field, Mariner, Lynnwood, Shoreline, Northgate, UW, Downtown Seattle Westlake Tunnel, Mercer Island I-90 Bridge, and Bellevue into Downtown Redmond on Google Earth 3D!',
    highlights: [
      'ALL 32 Real 2 Line Stations Southbound (Everett Station → Downtown Redmond)',
      '100% Authentic Puget Sound GPS Geography & Real Train Stations',
      '500 km/h Full Clearance',
    ],
    skyTopHex: '#15528a',
    skyHorizonHex: '#a3d5f5',
    fogHex: '#b7dff5',
    sunColorHex: '#fff9ea',
    waypoints: [...LINK_2_LINE_FULL_WAYPOINTS].reverse(),
    splitFraction: 0.45,
    leftBranchLabel: 'Downtown Seattle Local',
    rightBranchLabel: 'Eastside Express Track',
  }),
  // SPECIAL $100B BUNDLE RIDE: ROLLER COASTER RIDE (Long Extreme Up-and-Down Hyper Coaster passing real Seattle-area stations!)
  {
    ...buildGeoJourney({
      id: 'roller_coaster_ride',
      name: 'ROLLER COASTER RIDE · PUGET HYPER COASTER',
      lineCode: 'RC',
      lineColorHex: '#f43f5e',
      regionId: 'seattle_link',
      regionName: 'Hyper-Coaster · Seattle Skyway',
      difficulty: 'Roller Coaster',
      recommendedSpeedKmh: 500,
      maxTrackLimitKmh: 999_999,
      xpReward: 5000,
      description:
        'Extended 55+ km Maglev Hyper-Coaster launching from Bellevue Downtown across Mercer Island, King Street Station, Westlake, Seattle Center, Ballard, Northgate, and Shoreline all the way to Lynnwood City Center with engineered 40° thrill drops and straight-down 90° vertical plunges!',
      highlights: [
        '10 Real Seattle-Area Skyway Stations: Bellevue → King St → Westlake → Ballard → Lynnwood',
        'True 40° Hyper-Drops & 90° Straight-Down Vertical Plunges (+210m Sky Towers)',
        '$100B Bundle with 2 Line Express',
      ],
      skyTopHex: '#0f172a',
      skyHorizonHex: '#38bdf8',
      fogHex: '#7dd3fc',
      sunColorHex: '#fef08a',
      waypoints: [
        { lat: 47.6156, lng: -122.1966, elevM: 94, stationName: 'Bellevue Downtown Station', isViaduct: true },
        { lat: 47.6020, lng: -122.2140, elevM: 145, isViaduct: true },
        { lat: 47.5880, lng: -122.2315, elevM: 76, stationName: 'Mercer Island Station', isBridge: true },
        { lat: 47.5892, lng: -122.2640, elevM: 138, isBridge: true },
        { lat: 47.5905, lng: -122.2977, elevM: 68, stationName: 'Judkins Park Station', isViaduct: true },
        { lat: 47.5984, lng: -122.3299, elevM: 120, stationName: 'King Street Station', isViaduct: true },
        { lat: 47.6114, lng: -122.3375, elevM: 96, stationName: 'Westlake Station', isViaduct: true },
        { lat: 47.6215, lng: -122.3509, elevM: 152, stationName: 'Seattle Center Monorail Station', isViaduct: true },
        { lat: 47.6450, lng: -122.3710, elevM: 78, isBridge: true },
        { lat: 47.6687, lng: -122.3843, elevM: 136, stationName: 'Ballard Skyway Station', isViaduct: true },
        { lat: 47.6855, lng: -122.3560, elevM: 84, isViaduct: true },
        { lat: 47.7022, lng: -122.3279, elevM: 148, stationName: 'Northgate Station', isViaduct: true },
        { lat: 47.7367, lng: -122.3232, elevM: 98, isViaduct: true },
        { lat: 47.7627, lng: -122.3227, elevM: 162, stationName: 'Shoreline North / 185th Station', isViaduct: true },
        { lat: 47.7880, lng: -122.3100, elevM: 105, isViaduct: true },
        { lat: 47.8152, lng: -122.2950, elevM: 146, stationName: 'Lynnwood City Center Station', isViaduct: true },
      ],
      splitFraction: 0.44,
      leftBranchLabel: 'Mega Drop Track',
      rightBranchLabel: 'Double Airtime Track',
    }),
    isRollerCoaster: true,
    price: 100_000_000_000,
  },
];

export const JOURNEY_BY_ID: Record<JourneyId, JourneyDef> = JOURNEYS.reduce(
  (acc, j) => {
    acc[j.id] = j;
    return acc;
  },
  {} as Record<JourneyId, JourneyDef>
);

export const DEFAULT_MAGLEV_SETTINGS: MaglevSettings = {
  graphicsQuality: 'medium',
  touchscreenMode: false, // OFF by default
  masterVolume: 0.72,
  motorVolume: 0.78,
  ambienceVolume: 0.65,
  uiVolume: 0.8,
  speedEffectsEnabled: true,
  cameraSensitivity: 1.0,
  voiceAnnouncements: true,
  weather: 'clear',
  timeOfDay: 'day',
  atcSpeedGuard: false,
  tiltMode: 'sport',
  googleEarth3DEnabled: true,
  customHeadsign: '',
  customAccentColor: '',
  customCarCount: 0,
};

export const LEVEL_XP_THRESHOLDS = [
  0, 380, 900, 1400, 1900, 2500, 3200, 3950, 4800, 5800, 7000, 8400, 10000, 12000, 14500,
  17500, 21000, 25000, 30000, 36000,
];

export function computeLevelFromXp(xp: number): {
  level: number;
  currentLevelXp: number;
  nextLevelXp: number;
  progressPct: number;
} {
  let level = 1;
  for (let i = 0; i < LEVEL_XP_THRESHOLDS.length; i++) {
    if (xp >= LEVEL_XP_THRESHOLDS[i]) {
      level = i + 1;
    } else {
      break;
    }
  }
  const currentThreshold = LEVEL_XP_THRESHOLDS[level - 1] ?? 0;
  const nextThreshold = LEVEL_XP_THRESHOLDS[level] ?? currentThreshold + 4000;
  const span = Math.max(1, nextThreshold - currentThreshold);
  const progressPct = Math.min(100, Math.max(0, ((xp - currentThreshold) / span) * 100));
  return {
    level,
    currentLevelXp: xp - currentThreshold,
    nextLevelXp: nextThreshold - currentThreshold,
    progressPct,
  };
}

export function formatSpeedKmh(kmh: number, compact = false): string {
  const safe = Number.isFinite(kmh) ? Math.max(0, kmh) : 0;
  if (safe >= 1e30) return compact ? '10³⁰' : '1.00 × 10³⁰';
  if (safe >= 1e12) {
    const exp = Math.floor(Math.log10(safe));
    const mantissa = safe / Math.pow(10, exp);
    const sup = String(exp)
      .split('')
      .map((d) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[Number(d)] ?? d)
      .join('');
    return compact ? `${mantissa.toFixed(1)}×10${sup}` : `${mantissa.toFixed(2)} × 10${sup}`;
  }
  const rounded = Math.round(safe);
  if (compact) {
    if (rounded >= 1_000_000_000) return `${(rounded / 1_000_000_000).toFixed(1)}B`;
    if (rounded >= 1_000_000) return `${(rounded / 1_000_000).toFixed(1)}M`;
    if (rounded >= 10_000) return `${Math.round(rounded / 1000)}K`;
  }
  return rounded.toLocaleString('en-US');
}

export function formatDistanceLabel(meters: number): string {
  const m = Math.max(0, meters);
  if (m >= 1000) return `${(m / 1000).toFixed(2)} km`;
  return `${Math.round(m)} m`;
}

export function evaluateUnlockedTrains(
  _xp: number,
  _completedJourneysCount: number,
  existingUnlocked: TrainId[]
): TrainId[] {
  const set = new Set<TrainId>(existingUnlocked);
  set.add('starter');
  return TRAINS.map((t) => t.id).filter((id) => set.has(id));
}

export function createDefaultMaglevSave(): MaglevSaveData {
  return {
    xp: 0,
    points: 0,
    level: 1,
    unlockedTrains: ['starter'],
    unlockedJourneys: [],
    selectedTrainId: 'starter',
    selectedJourneyId: 'seattle_link_line_2_full',
    completedJourneysCount: 0,
    journeyRecords: {},
    totalDistanceKm: 0,
    perfectStops: 0,
    maxSpeedReachedKmh: 0,
    settings: { ...DEFAULT_MAGLEV_SETTINGS },
    hasPlayedBefore: false,
    economyV2: true,
    adminUnlockedAll: false,
    upgrades: {},
    claimedMissions: [],
  };
}

export function loadMaglevSave(): MaglevSaveData {
  try {
    const raw = localStorage.getItem(MAGLEV_SAVE_KEY);
    if (!raw) return createDefaultMaglevSave();
    const parsed = JSON.parse(raw) as Partial<MaglevSaveData>;
    const base = createDefaultMaglevSave();
    const xp = Math.max(0, Number(parsed.xp) || 0);
    const points = Math.max(0, Math.floor(Number(parsed.points) || 0));
    const completedJourneysCount = Math.max(0, Number(parsed.completedJourneysCount) || 0);
    const adminUnlockedAll = Boolean(parsed.adminUnlockedAll);

    let rawUnlocked: TrainId[] = Array.isArray(parsed.unlockedTrains)
      ? (parsed.unlockedTrains.filter((id) => Boolean(TRAIN_BY_ID[id as TrainId])) as TrainId[])
      : ['starter'];

    if (adminUnlockedAll) {
      rawUnlocked = TRAINS.map((t) => t.id);
    } else if (!parsed.economyV2) {
      rawUnlocked = rawUnlocked.filter((id) => id !== 'link_line_2');
    }

    const unlockedTrains = evaluateUnlockedTrains(xp, completedJourneysCount, rawUnlocked);
    const unlockedJourneys: JourneyId[] = adminUnlockedAll
      ? JOURNEYS.map((j) => j.id)
      : Array.isArray(parsed.unlockedJourneys)
      ? (parsed.unlockedJourneys.filter((id) => Boolean(JOURNEY_BY_ID[id as JourneyId])) as JourneyId[])
      : [];
    const selectedTrainId =
      parsed.selectedTrainId && unlockedTrains.includes(parsed.selectedTrainId)
        ? parsed.selectedTrainId
        : 'starter';
    const selectedJourneyId =
      parsed.selectedJourneyId && JOURNEY_BY_ID[parsed.selectedJourneyId]
        ? parsed.selectedJourneyId
        : 'seattle_link_line_2_full';

    return {
      ...base,
      ...parsed,
      xp,
      points,
      level: computeLevelFromXp(xp).level,
      unlockedTrains,
      unlockedJourneys,
      selectedTrainId,
      selectedJourneyId,
      completedJourneysCount,
      journeyRecords: parsed.journeyRecords || {},
      totalDistanceKm: Math.max(0, Number(parsed.totalDistanceKm) || 0),
      perfectStops: Math.max(0, Number(parsed.perfectStops) || 0),
      maxSpeedReachedKmh: Math.min(1200, Math.max(0, Number(parsed.maxSpeedReachedKmh) || 0)),
      settings: {
        ...DEFAULT_MAGLEV_SETTINGS,
        ...(parsed.settings || {}),
        touchscreenMode: Boolean(parsed.settings?.touchscreenMode ?? false),
        googleEarth3DEnabled: parsed.settings?.googleEarth3DEnabled !== false,
      },
      hasPlayedBefore: Boolean(parsed.hasPlayedBefore),
      economyV2: true,
      adminUnlockedAll,
      upgrades: parsed.upgrades || {},
      claimedMissions: Array.isArray(parsed.claimedMissions) ? parsed.claimedMissions : [],
    };
  } catch {
    return createDefaultMaglevSave();
  }
}

export function saveMaglevSave(data: MaglevSaveData): void {
  try {
    localStorage.setItem(MAGLEV_SAVE_KEY, JSON.stringify(data));
  } catch {
    // ignore quota issues
  }
}
