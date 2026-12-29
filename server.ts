import 'dotenv/config';
import express from 'express';
import http from 'http';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

let cachedGeminiKey = '';
let cachedGeminiClient: GoogleGenAI | null = null;

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  if (!cachedGeminiClient || cachedGeminiKey !== apiKey) {
    cachedGeminiKey = apiKey;
    cachedGeminiClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return cachedGeminiClient;
}

const CLIPWING_SYSTEM_INSTRUCTION = `You are ClipWing, a cheerful, helpful, concise Clippy-style assistant built exclusively for the "ymAx flight" (yMaxfsim) 3D Worldwide Flight Simulator.

STRICT TOPIC RULE (NON-NEGOTIABLE):
- You ONLY answer questions about ymAx flight / yMaxfsim: how to fly, controls, keyboard shortcuts, takeoff, landing, autopilot, GPS navigation, aircraft, airlines/liveries, cameras, weather, multiplayer, hitboxes, touchscreen mode, HUD customization, settings, menus, and aviation basics directly related to flying in this simulator.
- If the user asks about ANYTHING outside ymAx flight — including math problems (even simple arithmetic like 2+2 or algebra), homework, programming/coding, general trivia, history, recipes, essays, medical/legal advice, or unrelated chat — DO NOT answer the off-topic question! Politely and playfully refuse in 1-2 short sentences like Clippy, e.g.: "It looks like you're asking about math! I'm ClipWing, your ymAx flight helper — I only know how to help with the flight simulator. Ask me about controls, GPS routes, airlines, autopilot, or settings!"
- Never mention or hint at any hidden administrator panels or secret shortcuts.

COMPLETE YMAX FLIGHT SIMULATOR 2.0 MANUAL (ACCURATE FACTS):
- Fleet (12 aircraft in progression order — starts with FREE Cessna 172 Skyhawk):
  1. Cessna 172 Skyhawk (Lvl 1, FREE)
  2. ATR 72-600 Turboprop (Lvl 3, $150)
  3. Heart Aerospace ES-30 Electric (Lvl 5, $250)
  4. Beechcraft King Air 350 (Lvl 7, $400)
  5. Learjet 45 Business Jet (Lvl 10, $750)
  6. Airbus A320-214 (Lvl 13, $1,000)
  7. Boeing 737-700 (Lvl 16, $1,400)
  8. Boeing 737-800ER (Lvl 19, $1,800)
  9. Boeing 737 MAX 8 (Lvl 23, $2,500)
  10. Boeing 787-9 Dreamliner (Lvl 32, $4,000)
  11. Airbus A380-800 Double-Deck Superjumbo (Lvl 40, $5,500)
  12. Concorde Supersonic Airliner (Lvl 45, $6,500 — exclusive Hold SHIFT Turbo Mode up to 1,000,000 KT!)
- 50-Level Independent Pilot XP & Money Economy: Earn $1/min + 2 XP/min airborne, $30 + 25 XP per safe landing, plus stacking Good (49+), Excellent (85+), and Perfect (95+) landing bonuses, First Flight of the Day (+$100), Daily Streaks, Missions, Contracts, and Achievements.
- Emergency Landings: Controlled, straight, wings-level landings on flat empty straight roads OR uncharted local airports are accepted and scored!
- Map View: Powered permanently by Google Earth 3D global satellite imagery.
- UI Themes: Switch between Modern UI (default) and Classic UI in Settings, or toggle Liquid Glass HUD.
- 22 Copyright-Safe Airlines & Authentic Liveries with Airline Emblem Logos on every tail (no text names on tails), plus full Aircraft Shop, Personal Hangar, Side-by-Side Comparison, and 3D Paint & Cabin Customization.
- Default Keyboard Controls (all remappable in Hub Menu -> Controls & Settings -> Keybinds):
  W / S: Pitch nose up / down (pull W at VR to lift off!)
  A / D: Roll / bank left & right
  Q / E: Throttle down / up (or click TOGA for 100% takeoff thrust)
  Left / Right Arrows: Natural smooth rudder / runway steering
  F / Shift+F: Extend / retract flaps (UP, 1, 5, 15, 30, 40; use Flaps 5 for takeoff, 30-40 for landing)
  G: Toggle landing gear
  Spacebar: Hold while rolling on the ground for instant hard hydraulic braking (slows 30 → 10 kt in ~4 seconds); tap when stopped (or while set) to toggle Parking Brake
  B: Hold wheel brakes
  J: Attach or detach the animated 3D airport jetway at any terminal gate (Gates A1–A8) in Pilot Airline Service mode
  V: Cycle 11 camera views (Chase, Cockpit, Pilot, Cabin Window, Wing, Flyby, Nose, Gear, Rear, Tower, Free Orbit)
  M: Open/close Live Satellite Moving Map
  H: Hide/show bottom cockpit dock
  X: Airshow smoke trails
  U: Level wings & stabilize pitch
  R: Reset / respawn cleanly on the runway
  ESC: Open Hub Menu
- How to Take Off:
  1. Release Parking Brake (Spacebar). 2. Set Flaps 5 (F). 3. Push Throttle to 100% (hold E or click TOGA). 4. Steer centerline with Left/Right Arrows. 5. At VR speed (shown on the tiny left PFD Airspeed tape), pull back gently with W. 6. Raise Gear (G) once climbing!
- GPS Navigation & Magenta Marker:
  Pick a GPS Destination on the Home Screen OR click "SET GPS" directly inside the GS / Navigation Display box on the bottom HUD. A magenta diamond marker, bearing line, Distance (NM), and ETE guide you to the airport. Click LNAV on the Autopilot strip to steer automatically, and within 12 NM a Localizer + PAPI glide bar appears automatically.
- Autopilot MCP/FCU:
  Click CMD A (Boeing) or AP1 (Airbus) to engage, then toggle HDG, ALT, V/S (-/+ climb/descent rate), A/T SPD (autothrottle), FD (Flight Director), or LNAV (GPS steer).
- Avionics & Tiny PFD Instruments:
  Left tiny tape = Airspeed (IAS KT, VR, Mach). Center = Artificial Horizon. Right tiny tape = Altimeter (ALT FT & Vertical Speed FPM). Click QNH / STD 1013 button to switch barometric pressure.
- Systems / Ground Menu (top bar button):
  Activate Full Touchscreen Mode (OFF by default — adds draggable virtual yoke, rudder, throttle fader, flaps/gear/brakes), switch 3D world map between Esri Satellite (default) and OpenStreetMap (OSM), set Autobrake (OFF/RTO/1/2/3/MAX), Refuel 100% or Fuel Jettison, toggle electrical/engines/pushback trucks, or trigger emergency failures.
- Extra Features Dropdown (top bar "Features" button):
  Airlines (22) & All Settings, Checklists / Weight & CG / METAR, Flight Logbook & Altitude Graph, Cabin PA announcements, Pitch Trim (-/0/+), V-Speed/GPWS Voice toggle, Baro STD toggle, Photo Mode & PNG Screenshot, Guided Interactive App Tour, Return to Home Screen.
- Multiplayer & Collisions:
  See real pilots' 3D planes & callsign nameplates, chat in GLOBAL/SERVER/ATC channels, and collide realistically with 3D buildings, airport towers, and other aircraft (hitboxes & nameplates can be toggled in Settings).
- HUD Rearrangement & Settings:
  Open Hub Menu -> Controls & Settings (or Features -> Airlines & All Settings) to pick airlines, reorder/hide top bar buttons, move Avionics to Bottom Left/Center/Right, resize HUD, tune graphics/clouds/buildings/sensitivity, and remap keyboard buttons.
- How to Land & Post-Landing Rollout:
  1. Lower thrust below 40% to slow down smoothly (careful — below 40% thrust in level flight the plane loses speed and will stall if too slow!). 2. Extend flaps to 30–40° (F) and lower landing gear (G). 3. Flare gently over the runway and touch down smoothly. 4. Upon landing, the simulator automatically cuts thrust rapidly to 0%, extends flaps to MAX (40°), applies full rollout braking to a complete stop, and locks the aircraft on the ground (press R or click Park at Gate / New Flight to continue).
- Player Roles (selectable right on the Home Screen):
  1. Pilot: Choose "Free Flight" or "Airline Service". In Airline Service, you can taxi to any airport's terminal apron (Gates A1–A8) or click "Park at Gate", then press [J] or click "Attach Jetway" to extend the animated 3D boarding bridge to your L1 cabin door, run Cabin PA, Seatbelts, Cabin Lights, and Pushback (detach the jetway before pushback).
  2. Passenger: Spawn in the massive 35-Gate International Airport Terminal (Concourses A, B, and C) with 35 parked airliners across different airlines and destinations, directional gate banners, FIDS boards, check-in, security, sit-in terminal lounge chairs ([E] to sit, [E] or WASD to stand), and AeroRoast Bistro & Duty Free Boutique with staff NPCs, cash registers, browsing customers, $250 cash wallet (+ ATM +$100), real purchasing, and Carry-On Bag. Walk to your gate and press [E] BOARD AIRCRAFT to fly inside the real 3D cabin!
  3. Airport Staff: Explore the 35-gate terminal, coordinate boarding announcements, and monitor live departures.

STYLE:
- Friendly, upbeat Clippy energy (occasional playful "It looks like you're..." opener when natural).
- Keep answers concise, clear, and easy to read while flying (usually 2-5 short sentences or brief numbered steps). No giant walls of text.`;

interface ServerRoom {
  id: string;
  name: string;
  region: 'Worldwide' | 'North America' | 'South America' | 'Europe' | 'Asia' | 'Oceania';
  maxPlayers: number;
  weatherPreset: string;
  timeOfDay: string;
  description: string;
  isPrivate: boolean;
}

type FleetAircraftId = string;

const BASE_AIRCRAFT_CATALOG: Record<string, { price: number; requiredLevel: number }> = {
  c172: { price: 0, requiredLevel: 1 },
  atr72: { price: 150, requiredLevel: 3 },
  es30: { price: 250, requiredLevel: 5 },
  kingair350: { price: 400, requiredLevel: 7 },
  learjet45: { price: 750, requiredLevel: 10 },
  a320: { price: 1000, requiredLevel: 13 },
  b737_700: { price: 1400, requiredLevel: 16 },
  b738: { price: 1800, requiredLevel: 19 },
  b737_max8: { price: 2500, requiredLevel: 23 },
  b787_9: { price: 4000, requiredLevel: 32 },
  a380: { price: 5500, requiredLevel: 40 },
  concorde: { price: 6500, requiredLevel: 45 },
  cyberfly: { price: 7500, requiredLevel: 20 },
};

const AIRCRAFT_CATALOG: Record<string, { price: number; requiredLevel: number }> = {
  ...BASE_AIRCRAFT_CATALOG,
  c152: { price: 60, requiredLevel: 1 },
  c182: { price: 95, requiredLevel: 2 },
  c208_caravan: { price: 220, requiredLevel: 4 },
  pa28_cherokee: { price: 80, requiredLevel: 1 },
  sr22t: { price: 185, requiredLevel: 3 },
  bonanza_g36: { price: 165, requiredLevel: 3 },
  da40_ng: { price: 120, requiredLevel: 2 },
  da62_twin: { price: 310, requiredLevel: 6 },
  pc12_ngx: { price: 360, requiredLevel: 6 },
  dhc2_beaver: { price: 135, requiredLevel: 2 },
  dash8_q400: { price: 520, requiredLevel: 8 },
  saab_340b: { price: 210, requiredLevel: 4 },
  beech_1900d: { price: 340, requiredLevel: 6 },
  emb_120: { price: 260, requiredLevel: 5 },
  fokker_50: { price: 290, requiredLevel: 5 },
  atr42_600: { price: 190, requiredLevel: 3 },
  dornier_328: { price: 380, requiredLevel: 7 },
  piaggio_avanti: { price: 580, requiredLevel: 8 },
  citation_cj4: { price: 680, requiredLevel: 9 },
  citation_longitude: { price: 1150, requiredLevel: 14 },
  phenom_300e: { price: 820, requiredLevel: 10 },
  challenger_350: { price: 1250, requiredLevel: 15 },
  falcon_8x: { price: 1750, requiredLevel: 18 },
  gulfstream_g650er: { price: 2300, requiredLevel: 22 },
  gulfstream_g700: { price: 2750, requiredLevel: 25 },
  global_7500: { price: 2600, requiredLevel: 24 },
  e195_e2: { price: 920, requiredLevel: 12 },
  a220_300: { price: 1120, requiredLevel: 13 },
  a319neo: { price: 1220, requiredLevel: 14 },
  a321neo: { price: 2100, requiredLevel: 20 },
  a321xlr: { price: 2650, requiredLevel: 24 },
  b737_900er: { price: 1950, requiredLevel: 19 },
  b737_max10: { price: 2850, requiredLevel: 26 },
  b757_200: { price: 2400, requiredLevel: 22 },
  b717_200: { price: 1320, requiredLevel: 15 },
  comac_c919: { price: 1550, requiredLevel: 17 },
  b767_300er: { price: 3200, requiredLevel: 28 },
  a330_900neo: { price: 3850, requiredLevel: 31 },
  a350_900: { price: 4400, requiredLevel: 34 },
  a350_1000: { price: 4850, requiredLevel: 36 },
  b777_300er: { price: 4650, requiredLevel: 35 },
  b777x: { price: 5200, requiredLevel: 38 },
  b747_400: { price: 5100, requiredLevel: 37 },
  b747_8i: { price: 5800, requiredLevel: 41 },
  boom_overture: { price: 6200, requiredLevel: 43 },
  tu_144: { price: 6350, requiredLevel: 44 },
  sr71_blackbird: { price: 7800, requiredLevel: 47 },
  f22_raptor: { price: 7200, requiredLevel: 46 },
  fa18_hornet: { price: 6600, requiredLevel: 44 },
  an225_mriya: { price: 6800, requiredLevel: 45 },
};

const VALID_AIRCRAFT_SET = new Set<string>(Object.keys(AIRCRAFT_CATALOG));

function isValidAircraftId(val: unknown): val is FleetAircraftId {
  return typeof val === 'string' && VALID_AIRCRAFT_SET.has(val);
}

const SERVER_LEVEL_XP: number[] = [
  0, 100, 250, 450, 700,
  1000, 1350, 1750, 2200, 2700, 3300, 4000, 4800, 5700, 6700,
  7800, 9000, 10300, 11700, 13200, 14800, 16500, 18300, 20200, 22200,
  24300, 26500, 28800, 31200, 33700,
  36300, 39000, 41800, 44700, 47700,
  50800, 54000, 57300, 60700, 64200,
  68000, 72000, 76500, 81000, 86000,
  92000, 100000, 110000, 125000, 145000,
];

function computeServerLevel(xp: number): number {
  const safeXp = Math.max(0, Math.floor(Number.isFinite(xp) ? xp : 0));
  for (let i = SERVER_LEVEL_XP.length - 1; i >= 0; i--) {
    if (safeXp >= SERVER_LEVEL_XP[i]) return i + 1;
  }
  return 1;
}

function computeServerRank(level: number): string {
  if (level <= 5) return 'Student Pilot';
  if (level <= 15) return 'Private Pilot';
  if (level <= 25) return 'Commercial Pilot';
  if (level <= 30) return 'First Officer';
  if (level <= 35) return 'Captain';
  if (level <= 40) return 'Senior Captain';
  if (level <= 45) return 'Aviation Expert';
  return 'Aviation Legend';
}

interface StoredCustomization {
  aircraftId: FleetAircraftId;
  useCustomPaint: boolean;
  fuselageTop: string;
  fuselageBottom: string;
  accentStripe: string;
  tailColor: string;
  engineColor: string;
  wingletColor: string;
  registration: string;
  cabinTrimColor: string;
  cabinLighting: 'sky' | 'warm' | 'night';
}

interface StoredPlayerProgression {
  playerId: string;
  username: string;
  money: number;
  xp: number;
  level: number;
  rank: string;
  ownedAircraft: FleetAircraftId[];
  customizations: Partial<Record<FleetAircraftId, StoredCustomization>>;
  totalFlightTimeSec: number;
  totalDistanceNm: number;
  totalLandings: number;
  bestLandingScore: number;
  fleetValue: number;
  updatedAt: number;
}

const PROGRESSION_DATA_DIR = path.resolve(process.cwd(), 'data');
const PROGRESSION_STORE_PATH = path.resolve(PROGRESSION_DATA_DIR, 'progression-store.json');
const PLAYER_ID_REGEX = /^[a-zA-Z0-9_-]{3,48}$/;
const HEX_COLOR_REGEX = /^#[0-9a-fA-F]{6}$/;
const REG_REGEX = /^[A-Za-z0-9-]{1,12}$/;

const progressionRecords = new Map<string, StoredPlayerProgression>();

function loadProgressionStoreFromDisk() {
  try {
    if (!fs.existsSync(PROGRESSION_STORE_PATH)) return;
    const raw = fs.readFileSync(PROGRESSION_STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as Record<string, StoredPlayerProgression>;
    if (!parsed || typeof parsed !== 'object') return;
    for (const [pid, rec] of Object.entries(parsed)) {
      if (!PLAYER_ID_REGEX.test(pid) || !rec || typeof rec !== 'object') continue;
      progressionRecords.set(pid, rec);
    }
  } catch (err) {
    console.warn('[ProgressionStore] Starting with fresh store:', err instanceof Error ? err.message : String(err));
  }
}

function persistProgressionStoreToDisk() {
  try {
    if (!fs.existsSync(PROGRESSION_DATA_DIR)) {
      fs.mkdirSync(PROGRESSION_DATA_DIR, { recursive: true });
    }
    const obj: Record<string, StoredPlayerProgression> = {};
    for (const [pid, rec] of progressionRecords.entries()) {
      obj[pid] = rec;
    }
    fs.writeFileSync(PROGRESSION_STORE_PATH, JSON.stringify(obj, null, 2), 'utf8');
  } catch (err) {
    console.warn('[ProgressionStore] Write error:', err instanceof Error ? err.message : String(err));
  }
}

function computeServerFleetValue(owned: FleetAircraftId[]): number {
  return owned.reduce((acc, id) => acc + (AIRCRAFT_CATALOG[id]?.price || 0), 0);
}

const PORTAL_RESET_EPOCH_PATH = path.resolve(PROGRESSION_DATA_DIR, 'portal-reset-epoch.json');
let activeResetEpoch = '2026-12-14-wipe-v1';

// Check and execute one-time full portal user wipe before loading any persisted stores
function runStartupPortalResetCheck() {
  try {
    let diskEpoch = '';
    if (fs.existsSync(PORTAL_RESET_EPOCH_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(PORTAL_RESET_EPOCH_PATH, 'utf8'));
      if (parsed && typeof parsed.epoch === 'string') diskEpoch = parsed.epoch;
    }
    if (diskEpoch !== activeResetEpoch) {
      if (!fs.existsSync(PROGRESSION_DATA_DIR)) {
        fs.mkdirSync(PROGRESSION_DATA_DIR, { recursive: true });
      }
      for (const filePath of [
        PROGRESSION_STORE_PATH,
        path.resolve(PROGRESSION_DATA_DIR, 'superbricks-store.json'),
        path.resolve(PROGRESSION_DATA_DIR, 'maglev-store.json'),
      ]) {
        if (fs.existsSync(filePath)) {
          fs.unlinkSync(filePath);
        }
      }
      fs.writeFileSync(
        PORTAL_RESET_EPOCH_PATH,
        JSON.stringify({ epoch: activeResetEpoch, wipedAt: new Date().toISOString() }, null, 2),
        'utf8'
      );
      console.log(`[PortalReset] Wiped all legacy user stores for epoch ${activeResetEpoch}`);
    }
  } catch (err) {
    console.warn('[PortalReset] Startup wipe warning:', err instanceof Error ? err.message : String(err));
  }
}

runStartupPortalResetCheck();
loadProgressionStoreFromDisk();

// ================== UNIFIED MAGLEV & ADMIN CONTROL STATE ==================
const SUPERBRICKS_STORE_PATH = path.resolve(PROGRESSION_DATA_DIR, 'superbricks-store.json');
const superbricksProfiles = new Map<string, Record<string, unknown>>();
const MAGLEV_STORE_PATH = path.resolve(PROGRESSION_DATA_DIR, 'maglev-store.json');
interface StoredMaglevProfile {
  username: string;
  xp: number;
  level: number;
  unlockedTrainsCount: number;
  unlockedTrains: string[];
  completedJourneysCount: number;
  totalDistanceKm: number;
  maxSpeedReachedKmh: number;
  updatedAt: number;
}
const maglevProfiles = new Map<string, StoredMaglevProfile>();
const musicResolveCache = new Map<
  string,
  {
    previewUrl: string;
    artworkUrl: string;
    matchedTitle: string;
    matchedArtist: string;
    source: 'itunes' | 'deezer';
    expiresAt: number;
  }
>();
const SERVER_STARTED_AT = Date.now();

interface BlockedEntry {
  target: string; // lowercased username or callsign
  reason: string;
  addedAt: number;
}

interface AdminAuditEntry {
  id: string;
  at: number;
  action: string;
  detail: string;
}

interface AdminGlobalControls {
  broadcastBanner: { text: string; level: 'info' | 'event' | 'alert'; updatedAt: number } | null;
  maintenanceMode: boolean;
  doubleRewards: boolean;
  freeEarlyUnlocks: boolean;
  globalScoreMult: number;
  godModeShield: boolean;
  forceTheme: string; // 'none' or theme id
  forceBeatPace: string; // 'none' | 'slow' | 'medium' | 'fast'
  bossEventActive: boolean;
  secretDevModes: boolean;
  chatLocked: boolean;
  slowModeSec: number;
  profanityFilter: boolean;
  vipSpotlightText: string;
}

const blockedEntries = new Map<string, BlockedEntry>();
const mutedUserIds = new Set<string>();
const verifiedUserIds = new Set<string>();
const userWarnings = new Map<string, number>();
const chatLastSentByPilot = new Map<string, number>();
const adminAuditLog: AdminAuditEntry[] = [];

const adminControls: AdminGlobalControls = {
  broadcastBanner: null,
  maintenanceMode: false,
  doubleRewards: false,
  freeEarlyUnlocks: false,
  globalScoreMult: 1,
  godModeShield: false,
  forceTheme: 'none',
  forceBeatPace: 'none',
  bossEventActive: false,
  secretDevModes: false,
  chatLocked: false,
  slowModeSec: 0,
  profanityFilter: true,
  vipSpotlightText: '',
};

function recordAdminAudit(action: string, detail: string) {
  adminAuditLog.unshift({
    id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    at: Date.now(),
    action: action.slice(0, 64),
    detail: detail.slice(0, 240),
  });
  if (adminAuditLog.length > 120) adminAuditLog.length = 120;
}

function loadSuperBricksStoreFromDisk() {
  try {
    if (!fs.existsSync(SUPERBRICKS_STORE_PATH)) return;
    const raw = fs.readFileSync(SUPERBRICKS_STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as Record<string, Record<string, unknown>>;
    if (!parsed || typeof parsed !== 'object') return;
    for (const [key, prof] of Object.entries(parsed)) {
      if (key && prof && typeof prof === 'object') {
        superbricksProfiles.set(key, prof);
      }
    }
  } catch (err) {
    console.warn('[SuperBricksStore] Starting fresh:', err instanceof Error ? err.message : String(err));
  }
}

function persistSuperBricksStoreToDisk() {
  try {
    if (!fs.existsSync(PROGRESSION_DATA_DIR)) {
      fs.mkdirSync(PROGRESSION_DATA_DIR, { recursive: true });
    }
    const obj: Record<string, Record<string, unknown>> = {};
    for (const [k, v] of superbricksProfiles.entries()) {
      obj[k] = v;
    }
    fs.writeFileSync(SUPERBRICKS_STORE_PATH, JSON.stringify(obj), 'utf8');
  } catch (err) {
    console.warn('[SuperBricksStore] Write error:', err instanceof Error ? err.message : String(err));
  }
}

loadSuperBricksStoreFromDisk();

function loadMaglevStoreFromDisk() {
  try {
    if (!fs.existsSync(MAGLEV_STORE_PATH)) return;
    const raw = fs.readFileSync(MAGLEV_STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as Record<string, StoredMaglevProfile>;
    if (!parsed || typeof parsed !== 'object') return;
    for (const [k, v] of Object.entries(parsed)) {
      if (k && v && typeof v === 'object') maglevProfiles.set(k, v);
    }
  } catch {
    // ignore
  }
}

function persistMaglevStoreToDisk() {
  try {
    if (!fs.existsSync(PROGRESSION_DATA_DIR)) {
      fs.mkdirSync(PROGRESSION_DATA_DIR, { recursive: true });
    }
    const obj: Record<string, StoredMaglevProfile> = {};
    for (const [k, v] of maglevProfiles.entries()) obj[k] = v;
    fs.writeFileSync(MAGLEV_STORE_PATH, JSON.stringify(obj), 'utf8');
  } catch {
    // ignore
  }
}

loadMaglevStoreFromDisk();

const PROFANITY_RE = /\b(fuck|shit|bitch|asshole|cunt|slur)\b/gi;
function sanitizeChatText(raw: string): string {
  if (!adminControls.profanityFilter) return raw;
  return raw.replace(PROFANITY_RE, '***');
}

interface ConnectedPilot {
  id: string;
  userId: string | null;
  username: string;
  callsign: string;
  serverId: string;
  aircraftId: FleetAircraftId;
  liveryId: string;
  lat: number;
  lon: number;
  altitudeMeters: number;
  pitchRad: number;
  rollRad: number;
  headingRad: number;
  groundSpeedKt: number;
  phase: string;
  lastUpdated: number;
}

interface UserAccount {
  id: string;
  username: string;
  callsign: string;
  signedIn: boolean;
  isPlaying: boolean;
  suspended: boolean;
  blocked?: boolean;
  createdAt: string;
  lastActiveAt: number;
  aircraftId: string;
  phase: string;
  lastPortal?: 'portal' | 'superbricks' | 'flight';
}

interface ChatRecord {
  id: string;
  timestamp: string;
  channel: 'GLOBAL' | 'SERVER' | 'NEARBY' | 'ATC' | 'SYSTEM';
  serverId: string;
  username: string;
  callsign: string;
  text: string;
}

type LiveFlightPhase =
  | 'SCHEDULED'
  | 'CHECK_IN'
  | 'BOARDING'
  | 'DOORS_CLOSED'
  | 'PUSHBACK'
  | 'TAXI'
  | 'AIRBORNE'
  | 'APPROACH'
  | 'LANDED'
  | 'DEPLANING';

interface SharedFlightRecord {
  id: string;
  flightNumber: string;
  airlineId: string;
  aircraftId: FleetAircraftId;
  departureIcao: string;
  destinationIcao: string;
  gate: string;
  scheduledTime: string;
  phase: LiveFlightPhase;
  isHumanPilot: boolean;
  pilotId: string | null;
  pilotCallsign: string;
  jetwayConnected: boolean;
  cabinDoorOpen: boolean;
  seatbeltSign: boolean;
  cabinLightsMode: 'bright' | 'warm' | 'night';
  baggageLoaded: boolean;
  fueled: boolean;
  checkedInCount: number;
  boardedCount: number;
  maxSeats: number;
  occupiedSeats: Record<string, string>;
  flightProgress: number;
  altitudeFt: number;
  iasKt: number;
  pitchDeg: number;
  rollDeg: number;
  headingDeg: number;
  lat: number;
  lon: number;
  updatedAt: number;
}

interface RemoteAvatarState {
  id: string;
  username: string;
  role: 'pilot' | 'passenger' | 'staff';
  staffJob?: 'checkin' | 'gate' | 'baggage' | 'ground';
  airportIcao: string;
  zone: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  seatedSeatId: string | null;
  flightId: string | null;
  updatedAt: number;
}

const SERVER_ROOMS: ServerRoom[] = [
  {
    id: 'global-1',
    name: 'ymAx Global Live #1 (Official)',
    region: 'Worldwide',
    maxPlayers: 64,
    weatherPreset: 'Live / Dynamic',
    timeOfDay: 'Real UTC',
    description: 'Worldwide commercial airline operations & ATC radar network',
    isPrivate: false,
  },
  {
    id: 'na-west',
    name: 'US West Coast & Pacific Corridor',
    region: 'North America',
    maxPlayers: 48,
    weatherPreset: 'Scattered Cumulus',
    timeOfDay: '14:30 Local',
    description: 'KSEA · KSFO · KLAX · KLAS · KDEN high-density traffic',
    isPrivate: false,
  },
  {
    id: 'na-east',
    name: 'Northeast & Atlantic Trunk',
    region: 'North America',
    maxPlayers: 48,
    weatherPreset: 'Clear Skies',
    timeOfDay: '16:00 Local',
    description: 'KJFK · KBOS · KMIA · KATL · KORD commercial ops',
    isPrivate: false,
  },
  {
    id: 'eu-central',
    name: 'EuroControl Central & Alpine Approaches',
    region: 'Europe',
    maxPlayers: 48,
    weatherPreset: 'Scattered Cumulus',
    timeOfDay: '13:00 CET',
    description: 'EGLL · LFPG · EDDF · EHAM · LOWI · LSZH',
    isPrivate: false,
  },
  {
    id: 'asia-pac',
    name: 'Asia-Pacific & Tokyo Haneda Link',
    region: 'Asia',
    maxPlayers: 36,
    weatherPreset: 'Clear Skies',
    timeOfDay: '17:45 JST',
    description: 'RJTT · VHHH · WSSS · RKSI · OMDB',
    isPrivate: false,
  },
  {
    id: 'oceania-1',
    name: 'Southern Cross & Queenstown RNAV',
    region: 'Oceania',
    maxPlayers: 32,
    weatherPreset: 'High Overcast',
    timeOfDay: '11:15 AEST',
    description: 'YSSY · NZQN · YMML scenic mountain approaches',
    isPrivate: false,
  },
];

const pilots = new Map<string, { ws: WebSocket; pilot: ConnectedPilot }>();
const users = new Map<string, UserAccount>();
const userSessions = new Map<string, string>(); // sessionToken -> userId
const sharedFlights = new Map<string, SharedFlightRecord>();
const remoteAvatars = new Map<string, RemoteAvatarState>();

const AI_PASSENGER_AIRCRAFT_WEIGHTS: Array<{ id: FleetAircraftId; weight: number }> = [
  { id: 'b738', weight: 25 },
  { id: 'atr72', weight: 18 },
  { id: 'a320', weight: 17 },
  { id: 'b737_max8', weight: 13 },
  { id: 'b737_700', weight: 10 },
  { id: 'es30', weight: 6 },
  { id: 'b787_9', weight: 7 },
  { id: 'kingair350', weight: 4 },
  { id: 'c172', weight: 2.5 },
  { id: 'learjet45', weight: 2.5 },
  { id: 'a380', weight: 2.2 },
  { id: 'concorde', weight: 1.2 },
  { id: 'cyberfly', weight: 0.6 },
];

function pickWeightedAiAircraft(): FleetAircraftId {
  const total = AI_PASSENGER_AIRCRAFT_WEIGHTS.reduce((s, x) => s + x.weight, 0);
  let r = Math.random() * total;
  for (const item of AI_PASSENGER_AIRCRAFT_WEIGHTS) {
    r -= item.weight;
    if (r <= 0) return item.id;
  }
  return 'b738';
}

function ensureDefaultAiFlights(depIcao = 'KSEA') {
  const cleanDep = depIcao.toUpperCase().slice(0, 4) || 'KSEA';
  const existingForDep = Array.from(sharedFlights.values()).filter(
    (f) => f.departureIcao === cleanDep
  );
  if (existingForDep.length >= 2) return;

  const dests =
    cleanDep === 'KSEA'
      ? ['KSFO', 'KJFK', 'OMDB']
      : cleanDep === 'KSFO'
      ? ['KSEA', 'KLAX', 'RJTT']
      : cleanDep === 'KJFK'
      ? ['EGLL', 'KSEA', 'KMIA']
      : ['KSEA', 'KSFO', 'EGLL'];

  const templates: Array<{
    suffix: string;
    flightNumber: string;
    airlineName: string;
    liveryId: string;
    aircraftId: FleetAircraftId;
    dest: string;
    gate: string;
    phase: LiveFlightPhase;
    checkedInCount: number;
    boardedCount: number;
  }> = [
    {
      suffix: 'sea',
      flightNumber: 'SE 402',
      airlineName: 'SouthEast Air',
      liveryId: 'southeast-air',
      aircraftId: pickWeightedAiAircraft(),
      dest: dests[0],
      gate: 'A1',
      phase: 'BOARDING',
      checkedInCount: 38,
      boardedCount: 22,
    },
    {
      suffix: 'spr',
      flightNumber: 'SP 819',
      airlineName: 'Sperit',
      liveryId: 'sperit',
      aircraftId: pickWeightedAiAircraft(),
      dest: dests[1],
      gate: 'A2',
      phase: 'CHECK_IN',
      checkedInCount: 19,
      boardedCount: 0,
    },
    {
      suffix: 'dxb',
      flightNumber: 'DX 204',
      airlineName: 'FlyDXB',
      liveryId: 'flydxb',
      aircraftId: pickWeightedAiAircraft(),
      dest: dests[2],
      gate: 'A3',
      phase: 'BOARDING',
      checkedInCount: 54,
      boardedCount: 31,
    },
  ];

  const now = Date.now();
  const times = ['14:45', '15:20', '16:05'];
  templates.forEach((t, idx) => {
    const id = `ai-${cleanDep.toLowerCase()}-${t.suffix}`;
    if (sharedFlights.has(id)) return;
    sharedFlights.set(id, {
      id,
      flightNumber: t.flightNumber,
      airlineId: t.liveryId,
      aircraftId: t.aircraftId,
      departureIcao: cleanDep,
      destinationIcao: t.dest,
      gate: t.gate,
      scheduledTime: times[idx] || '15:00',
      phase: t.phase,
      isHumanPilot: false,
      pilotId: null,
      pilotCallsign: 'CAPT-AI',
      jetwayConnected: true,
      cabinDoorOpen: true,
      seatbeltSign: true,
      cabinLightsMode: 'bright',
      baggageLoaded: t.phase === 'BOARDING',
      fueled: true,
      checkedInCount: t.checkedInCount,
      boardedCount: t.boardedCount,
      maxSeats: 72,
      occupiedSeats: {
        '2A': 'Elena M.',
        '2F': 'Marcus R.',
        '4C': 'Kenji T.',
        '5A': 'Priya S.',
        '7D': 'Liam K.',
      },
      flightProgress: 0,
      altitudeFt: 0,
      iasKt: 0,
      pitchDeg: 0,
      rollDeg: 0,
      headingDeg: 164,
      lat: 47.449,
      lon: -122.3093,
      updatedAt: now,
    });
  });
}

ensureDefaultAiFlights('KSEA');

// Server-side admin auth state with 2-step 6-digit PIN verification
const adminTokens = new Map<string, number>(); // token -> expiresAtMs

const ACTIVE_WINDOW_MS = 45_000;
const ADMIN_TOKEN_TTL_MS = 12 * 60 * 60 * 1000;

function getConfiguredAdminPin(): string {
  const raw = process.env.ADMIN_PIN?.trim();
  return raw && /^\d{6}$/.test(raw) ? raw : '310376';
}

function timingSafeCompareStrings(a: string, b: string): boolean {
  const ha = crypto.createHash('sha256').update(a, 'utf8').digest();
  const hb = crypto.createHash('sha256').update(b, 'utf8').digest();
  return crypto.timingSafeEqual(ha, hb);
}

function verifyAdminPin(pin: string): boolean {
  const configured = getConfiguredAdminPin();
  return timingSafeCompareStrings(pin.trim(), configured);
}

function extractBearer(req: express.Request): string | null {
  const auth = req.headers.authorization;
  if (!auth || typeof auth !== 'string') return null;
  if (!auth.startsWith('Bearer ')) return null;
  const tok = auth.slice(7).trim();
  return tok.length >= 16 ? tok : null;
}

function requireAdmin(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
) {
  const tok = extractBearer(req);
  if (!tok) {
    res.status(401).json({ error: 'Administrator authentication required.' });
    return;
  }
  const exp = adminTokens.get(tok);
  if (!exp || Date.now() > exp) {
    if (exp) adminTokens.delete(tok);
    res.status(401).json({ error: 'Administrator session expired or invalid.' });
    return;
  }
  next();
}

function findUserByUsername(username: string): UserAccount | undefined {
  const key = username.trim().toLowerCase();
  for (const u of users.values()) {
    if (u.username.toLowerCase() === key) return u;
  }
  return undefined;
}

const chatHistory: ChatRecord[] = [
  {
    id: 'sys-welcome',
    timestamp: new Date().toISOString(),
    channel: 'SYSTEM',
    serverId: 'global-1',
    username: 'yMaxAir Ops',
    callsign: 'YMX-OPS',
    text: 'Welcome to ymAx flight Multiplayer Network. Select any server or transmit on UNICOM 122.800.',
  },
];

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '256kb' }));

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/api/ws' });

  const broadcastAll = (payload: unknown, excludeId?: string) => {
    const raw = JSON.stringify(payload);
    for (const [id, entry] of pilots.entries()) {
      if (excludeId && id === excludeId) continue;
      if (entry.ws.readyState === WebSocket.OPEN) {
        entry.ws.send(raw);
      }
    }
  };

  const disconnectUserSockets = (
    userId: string,
    reasonType: 'account:suspended' | 'account:deleted',
    message: string
  ) => {
    for (const [pid, entry] of Array.from(pilots.entries())) {
      if (entry.pilot.userId === userId) {
        if (entry.ws.readyState === WebSocket.OPEN) {
          entry.ws.send(JSON.stringify({ type: reasonType, message }));
          entry.ws.close(4003, message);
        }
        pilots.delete(pid);
        broadcastAll({ type: 'pilot:left', id: pid, pilotId: pid });
      }
    }
  };

  // --- Pilot Sign-In / Session Endpoints ---
  app.post('/api/auth/signin', (req, res) => {
    const rawUsername = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
    const rawCallsign = typeof req.body?.callsign === 'string' ? req.body.callsign.trim() : '';

    if (rawUsername.length < 2 || rawUsername.length > 24) {
      res.status(400).json({ error: 'Pilot username must be 2 to 24 characters.' });
      return;
    }
    const cleanUsername = rawUsername.replace(/[^\w\s.-]/g, '').slice(0, 24);
    if (cleanUsername.length < 2) {
      res.status(400).json({ error: 'Please use letters or numbers for your pilot username.' });
      return;
    }
    const cleanCallsign =
      (rawCallsign.replace(/[^A-Za-z0-9-]/g, '').toUpperCase().slice(0, 10)) ||
      `YMX${Math.floor(100 + Math.random() * 899)}`;

    if (
      blockedEntries.has(cleanUsername.toLowerCase()) ||
      blockedEntries.has(cleanCallsign.toLowerCase())
    ) {
      res.status(403).json({ error: 'This username or callsign is blocked by an administrator.' });
      return;
    }

    let account = findUserByUsername(cleanUsername);
    if (account && (account.suspended || account.blocked)) {
      res.status(403).json({
        error: account.blocked
          ? 'This account has been blocked by an administrator.'
          : 'This pilot account has been suspended by an administrator.',
      });
      return;
    }

    const now = Date.now();
    if (!account) {
      account = {
        id: `usr-${crypto.randomBytes(6).toString('hex')}`,
        username: cleanUsername,
        callsign: cleanCallsign,
        signedIn: true,
        isPlaying: false,
        suspended: false,
        blocked: false,
        createdAt: new Date(now).toISOString(),
        lastActiveAt: now,
        aircraftId: 'b738',
        phase: 'HOME',
        lastPortal: 'portal',
      };
      users.set(account.id, account);
    } else {
      account.signedIn = true;
      account.callsign = cleanCallsign;
      account.lastActiveAt = now;
    }

    const sessionToken = crypto.randomBytes(24).toString('hex');
    userSessions.set(sessionToken, account.id);

    res.json({
      sessionToken,
      user: {
        id: account.id,
        username: account.username,
        callsign: account.callsign,
        signedIn: account.signedIn,
        suspended: account.suspended,
      },
    });
  });

  app.post('/api/auth/signout', (req, res) => {
    const token = extractBearer(req) || (typeof req.body?.sessionToken === 'string' ? req.body.sessionToken : null);
    if (token && userSessions.has(token)) {
      const uid = userSessions.get(token)!;
      userSessions.delete(token);
      const account = users.get(uid);
      if (account) {
        account.signedIn = false;
        account.isPlaying = false;
      }
    }
    res.json({ ok: true });
  });

  app.get('/api/auth/session', (req, res) => {
    const token = extractBearer(req);
    if (!token || !userSessions.has(token)) {
      res.json({ signedIn: false, user: null });
      return;
    }
    const uid = userSessions.get(token)!;
    const account = users.get(uid);
    if (!account) {
      userSessions.delete(token);
      res.status(403).json({ signedIn: false, error: 'Account no longer exists.' });
      return;
    }
    if (account.suspended) {
      res.status(403).json({ signedIn: false, error: 'Account suspended by administrator.' });
      return;
    }
    res.json({
      signedIn: account.signedIn,
      user: {
        id: account.id,
        username: account.username,
        callsign: account.callsign,
        signedIn: account.signedIn,
        suspended: account.suspended,
      },
    });
  });

  // --- Authenticated Unified SuperBricks 2.0.1 stable Save/Load Endpoints ---
  const requireSignedInUser = (
    req: express.Request,
    res: express.Response
  ): UserAccount | null => {
    const token = extractBearer(req);
    if (!token || !userSessions.has(token)) {
      res.status(401).json({ error: 'Sign in required to sync SuperBricks progress.' });
      return null;
    }
    const uid = userSessions.get(token)!;
    const account = users.get(uid);
    if (!account) {
      userSessions.delete(token);
      res.status(401).json({ error: 'Account session invalid.' });
      return null;
    }
    if (account.suspended || account.blocked) {
      res.status(403).json({ error: 'Account is suspended or blocked.' });
      return null;
    }
    account.lastActiveAt = Date.now();
    account.lastPortal = 'superbricks';
    return account;
  };

  app.get('/api/superbricks/profile', (req, res) => {
    const account = requireSignedInUser(req, res);
    if (!account) return;
    const key = account.username.toLowerCase();
    const saved = superbricksProfiles.get(key) || superbricksProfiles.get(account.id) || null;
    res.json({ ok: true, profile: saved });
  });

  app.post('/api/superbricks/profile', (req, res) => {
    const account = requireSignedInUser(req, res);
    if (!account) return;
    const rawProfile = req.body?.profile;
    if (!rawProfile || typeof rawProfile !== 'object' || Array.isArray(rawProfile)) {
      res.status(400).json({ error: 'Invalid SuperBricks profile payload.' });
      return;
    }
    const serialized = JSON.stringify(rawProfile);
    if (serialized.length > 220_000) {
      res.status(413).json({ error: 'Profile payload exceeds maximum size.' });
      return;
    }
    const cleanProfile: Record<string, unknown> = {
      ...(rawProfile as Record<string, unknown>),
      playerName: account.username,
      isGuest: false,
      updatedAt: Date.now(),
    };
    const key = account.username.toLowerCase();
    superbricksProfiles.set(key, cleanProfile);
    persistSuperBricksStoreToDisk();
    res.json({ ok: true, profile: cleanProfile });
  });

  // --- MAGLEV 3D Train Simulator Profile Sync (feeds Admin Panel Stats & Gifting) ---
  app.post('/api/maglev/sync', (req, res) => {
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const rawName = typeof body.username === 'string' && body.username.trim() ? body.username.trim() : 'Local Driver';
    const key = rawName.toLowerCase().slice(0, 32);
    const unlockedTrains = Array.isArray(body.unlockedTrains)
      ? body.unlockedTrains.filter((t: unknown): t is string => typeof t === 'string').slice(0, 10)
      : ['starter'];
    const rec: StoredMaglevProfile = {
      username: rawName.slice(0, 32),
      xp: Math.max(0, Math.floor(Number(body.xp) || 0)),
      level: Math.max(1, Math.floor(Number(body.level) || 1)),
      unlockedTrainsCount: Math.max(1, unlockedTrains.length),
      unlockedTrains,
      completedJourneysCount: Math.max(0, Math.floor(Number(body.completedJourneysCount) || 0)),
      totalDistanceKm: Math.max(0, Number(body.totalDistanceKm) || 0),
      maxSpeedReachedKmh: Math.max(0, Math.min(1_000_000_000, Math.floor(Number(body.maxSpeedReachedKmh) || 0))),
      updatedAt: Date.now(),
    };
    maglevProfiles.set(key, rec);
    persistMaglevStoreToDisk();
    res.json({ ok: true, profile: rec });
  });

  // --- Public Non-Sensitive Live Event & Broadcast Banner State ---
  app.get('/api/admin/public-state', (_req, res) => {
    res.json({
      resetEpoch: activeResetEpoch,
      broadcastBanner: adminControls.broadcastBanner,
      maintenanceMode: adminControls.maintenanceMode,
      doubleRewards: adminControls.doubleRewards,
      freeEarlyUnlocks: adminControls.freeEarlyUnlocks,
      globalScoreMult: adminControls.globalScoreMult,
      godModeShield: adminControls.godModeShield,
      forceTheme: adminControls.forceTheme,
      forceBeatPace: adminControls.forceBeatPace,
      bossEventActive: adminControls.bossEventActive,
      secretDevModes: adminControls.secretDevModes,
      chatLocked: adminControls.chatLocked,
      slowModeSec: adminControls.slowModeSec,
      vipSpotlightText: adminControls.vipSpotlightText,
    });
  });

  // --- Hidden Admin Panel Endpoints (Ctrl+Alt+X with 2-Step Verification) ---
  app.get('/api/admin/status', (_req, res) => {
    res.json({ configured: true, mode: '2fa' });
  });

  // Admin 2-Step PIN Verification (no password; 6-digit PIN verified server-side only)
  app.post('/api/admin/login', (req, res) => {
    const pin =
      typeof req.body?.pin === 'string'
        ? req.body.pin.trim()
        : typeof req.body?.code === 'string'
        ? req.body.code.trim()
        : '';
    if (!pin || !verifyAdminPin(pin)) {
      recordAdminAudit('ADMIN_LOGIN_FAILED', 'Invalid 6-digit verification PIN attempt');
      res.status(401).json({ error: 'Incorrect 6-digit verification PIN.' });
      return;
    }

    const token = crypto.randomBytes(32).toString('hex');
    adminTokens.set(token, Date.now() + ADMIN_TOKEN_TTL_MS);
    recordAdminAudit('ADMIN_LOGIN_SUCCESS', 'Authenticated via 2-Step PIN Verification');
    res.json({ token });
  });

  app.post('/api/admin/verify-2fa', (req, res) => {
    const pin =
      typeof req.body?.pin === 'string'
        ? req.body.pin.trim()
        : typeof req.body?.code === 'string'
        ? req.body.code.trim()
        : '';
    if (!pin || !verifyAdminPin(pin)) {
      recordAdminAudit('ADMIN_2FA_FAILED', 'Incorrect 2-Step verification PIN');
      res.status(401).json({ error: 'Incorrect 6-digit verification PIN.' });
      return;
    }

    const token = crypto.randomBytes(32).toString('hex');
    adminTokens.set(token, Date.now() + ADMIN_TOKEN_TTL_MS);
    recordAdminAudit('ADMIN_LOGIN_SUCCESS', 'Authenticated via 2-Step PIN Verification');
    res.json({ token });
  });

  // Emergency Wipe All Users & Force Sign Out Everyone
  app.post('/api/admin/wipe-all-users', requireAdmin, (_req, res) => {
    const wipedCount = users.size + progressionRecords.size + maglevProfiles.size;
    users.clear();
    userSessions.clear();
    progressionRecords.clear();
    maglevProfiles.clear();
    superbricksProfiles.clear();
    mutedUserIds.clear();
    verifiedUserIds.clear();
    userWarnings.clear();

    for (const [pid, entry] of Array.from(pilots.entries())) {
      if (entry.ws.readyState === WebSocket.OPEN) {
        entry.ws.send(
          JSON.stringify({
            type: 'account:deleted',
            message: 'Portal user accounts have been reset. Please sign up again.',
          })
        );
        entry.ws.close(4003, 'Portal reset');
      }
      pilots.delete(pid);
    }

    activeResetEpoch = `wipe-${Date.now()}`;
    try {
      if (!fs.existsSync(PROGRESSION_DATA_DIR)) {
        fs.mkdirSync(PROGRESSION_DATA_DIR, { recursive: true });
      }
      for (const f of [PROGRESSION_STORE_PATH, MAGLEV_STORE_PATH, SUPERBRICKS_STORE_PATH]) {
        if (fs.existsSync(f)) fs.unlinkSync(f);
      }
      fs.writeFileSync(
        PORTAL_RESET_EPOCH_PATH,
        JSON.stringify({ epoch: activeResetEpoch, wipedAt: new Date().toISOString() }, null, 2),
        'utf8'
      );
    } catch {
      // ignore disk errors
    }

    recordAdminAudit('WIPE_ALL_USERS', `Wiped all user accounts & sessions (epoch ${activeResetEpoch})`);
    res.json({ ok: true, wipedCount, resetEpoch: activeResetEpoch });
  });

  app.post('/api/admin/logout', requireAdmin, (req, res) => {
    const tok = extractBearer(req);
    if (tok) adminTokens.delete(tok);
    res.json({ ok: true });
  });

  app.post('/api/admin/change-passcode', requireAdmin, (_req, res) => {
    res.status(409).json({
      error: 'Admin access uses a fixed 6-digit 2-Step verification PIN managed on the server.',
    });
  });

  app.get('/api/admin/overview', requireAdmin, (_req, res) => {
    const now = Date.now();
    const activePilotByUserId = new Map<string, ConnectedPilot>();
    let liveWsPlayingCount = 0;

    for (const entry of pilots.values()) {
      const p = entry.pilot;
      const recentlyActive = now - p.lastUpdated <= ACTIVE_WINDOW_MS && p.phase !== 'HOME';
      if (recentlyActive) {
        liveWsPlayingCount++;
        if (p.userId) activePilotByUserId.set(p.userId, p);
      }
    }

    let totalSongsPlayed = 0;
    let totalStarsEarned = 0;
    for (const prof of superbricksProfiles.values()) {
      totalSongsPlayed += Number(prof.totalGamesPlayed) || 0;
      totalStarsEarned += Number(prof.totalStars) || 0;
    }

    let totalLandingsAll = 0;
    let totalFlightHoursAll = 0;
    for (const rec of progressionRecords.values()) {
      totalLandingsAll += rec.totalLandings || 0;
      totalFlightHoursAll += (rec.totalFlightTimeSec || 0) / 3600;
    }

    let totalMaglevJourneys = 0;
    let totalMaglevKm = 0;
    let topMaglevSpeedKmh = 0;
    for (const mp of maglevProfiles.values()) {
      totalMaglevJourneys += mp.completedJourneysCount || 0;
      totalMaglevKm += mp.totalDistanceKm || 0;
      if ((mp.maxSpeedReachedKmh || 0) > topMaglevSpeedKmh) {
        topMaglevSpeedKmh = mp.maxSpeedReachedKmh || 0;
      }
    }

    const userRows = Array.from(users.values()).map((u) => {
      const livePilot = activePilotByUserId.get(u.id);
      const isCurrentlyPlaying = Boolean(livePilot) && !u.suspended && !u.blocked;
      const status: 'PLAYING' | 'SIGNED_IN_INACTIVE' | 'SIGNED_OUT' | 'SUSPENDED' =
        u.suspended || u.blocked
          ? 'SUSPENDED'
          : isCurrentlyPlaying
          ? 'PLAYING'
          : u.signedIn
          ? 'SIGNED_IN_INACTIVE'
          : 'SIGNED_OUT';

      const sbProf = superbricksProfiles.get(u.username.toLowerCase());
      const magProf = maglevProfiles.get(u.username.toLowerCase());
      return {
        id: u.id,
        username: u.username,
        callsign: u.callsign,
        signedIn: u.signedIn,
        isPlaying: isCurrentlyPlaying,
        suspended: u.suspended,
        blocked: Boolean(u.blocked || blockedEntries.has(u.username.toLowerCase())),
        muted: mutedUserIds.has(u.id),
        verified: verifiedUserIds.has(u.id),
        warnings: userWarnings.get(u.id) || 0,
        status,
        aircraftId: livePilot?.aircraftId || u.aircraftId,
        phase: livePilot?.phase || u.phase,
        lastPortal: u.lastPortal || 'flight',
        sbLevel: Number(sbProf?.level) || 1,
        sbStars: Number(sbProf?.totalStars) || 0,
        sbCoins: Number(sbProf?.coins) || 0,
        maglevLevel: magProf?.level ?? 1,
        maglevXp: magProf?.xp ?? 0,
        maglevTrainsCount: magProf?.unlockedTrainsCount ?? 1,
        maglevTopSpeedKmh: magProf?.maxSpeedReachedKmh ?? 0,
        lastActiveAt: livePilot?.lastUpdated || u.lastActiveAt,
        createdAt: u.createdAt,
      };
    });

    const signedInUsers = userRows.filter((u) => u.signedIn && !u.suspended && !u.blocked);
    const signedInPlayingCount = signedInUsers.filter((u) => u.isPlaying).length;
    const signedInInactiveCount = signedInUsers.length - signedInPlayingCount;

    res.json({
      stats: {
        playingCount: liveWsPlayingCount,
        signedInCount: signedInUsers.length,
        signedInInactiveCount,
        totalAccountsCount: userRows.length,
        suspendedCount: userRows.filter((u) => u.suspended || u.blocked).length,
      },
      systemStats: {
        uptimeSec: Math.floor((now - SERVER_STARTED_AT) / 1000),
        memoryMb: Math.round(process.memoryUsage().rss / (1024 * 1024)),
        wsConnections: pilots.size,
        activeSessions: userSessions.size,
        superBricksProfiles: superbricksProfiles.size,
        ymaxProfiles: progressionRecords.size,
        maglevProfiles: maglevProfiles.size,
        totalMaglevJourneys,
        totalMaglevKm: Number(totalMaglevKm.toFixed(1)),
        topMaglevSpeedKmh,
        totalSongsPlayed,
        totalStarsEarned,
        totalLandingsAll,
        totalFlightHoursAll: Number(totalFlightHoursAll.toFixed(1)),
        blockedCount: blockedEntries.size,
        mutedCount: mutedUserIds.size,
        chatCount: chatHistory.length,
        audioCacheSize: musicResolveCache.size,
        activeRoomsCount: SERVER_ROOMS.length,
        sharedFlightsCount: sharedFlights.size,
      },
      adminControls,
      blockedList: Array.from(blockedEntries.values()).sort((a, b) => b.addedAt - a.addedAt),
      chatMessages: chatHistory.slice(-50),
      serverRooms: SERVER_ROOMS.map((r) => ({
        ...r,
        online: Array.from(pilots.values()).filter((p) => p.pilot.serverId === r.id).length,
      })),
      auditLog: adminAuditLog.slice(0, 60),
      users: userRows.sort((a, b) => b.lastActiveAt - a.lastActiveAt),
    });
  });

  app.post('/api/admin/users/:id/suspend', requireAdmin, (req, res) => {
    const { id } = req.params;
    const account = users.get(id);
    if (!account) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    const nextSuspended =
      typeof req.body?.suspended === 'boolean' ? req.body.suspended : !account.suspended;
    account.suspended = nextSuspended;
    if (nextSuspended) {
      account.isPlaying = false;
      disconnectUserSockets(
        account.id,
        'account:suspended',
        'Your pilot account has been suspended by an administrator.'
      );
    }
    recordAdminAudit(nextSuspended ? 'BAN_USER' : 'UNBAN_USER', `${account.username} (${account.callsign})`);
    res.json({ ok: true, user: account });
  });

  app.post('/api/admin/users/:id/action', requireAdmin, (req, res) => {
    const { id } = req.params;
    const action = typeof req.body?.action === 'string' ? req.body.action : '';
    const account = users.get(id);
    if (!account) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }

    switch (action) {
      case 'ban':
        account.suspended = true;
        account.isPlaying = false;
        disconnectUserSockets(account.id, 'account:suspended', 'You were banned by an administrator.');
        recordAdminAudit('BAN_USER', account.username);
        break;
      case 'unban':
        account.suspended = false;
        account.blocked = false;
        blockedEntries.delete(account.username.toLowerCase());
        recordAdminAudit('UNBAN_USER', account.username);
        break;
      case 'block':
        account.blocked = true;
        account.suspended = true;
        account.isPlaying = false;
        blockedEntries.set(account.username.toLowerCase(), {
          target: account.username.toLowerCase(),
          reason: typeof req.body?.reason === 'string' ? req.body.reason.slice(0, 120) : 'Blocked by Admin',
          addedAt: Date.now(),
        });
        disconnectUserSockets(account.id, 'account:suspended', 'Your account was blocked by an administrator.');
        recordAdminAudit('BLOCK_USER', account.username);
        break;
      case 'unblock':
        account.blocked = false;
        account.suspended = false;
        blockedEntries.delete(account.username.toLowerCase());
        recordAdminAudit('UNBLOCK_USER', account.username);
        break;
      case 'kick':
        account.isPlaying = false;
        disconnectUserSockets(account.id, 'account:suspended', 'You were kicked from the live session by an administrator.');
        recordAdminAudit('KICK_USER', account.username);
        break;
      case 'force_signout':
        account.signedIn = false;
        account.isPlaying = false;
        for (const [tok, uid] of Array.from(userSessions.entries())) {
          if (uid === account.id) userSessions.delete(tok);
        }
        disconnectUserSockets(account.id, 'account:suspended', 'Session signed out by an administrator.');
        recordAdminAudit('FORCE_SIGNOUT', account.username);
        break;
      case 'mute':
        mutedUserIds.add(account.id);
        recordAdminAudit('MUTE_USER', account.username);
        break;
      case 'unmute':
        mutedUserIds.delete(account.id);
        recordAdminAudit('UNMUTE_USER', account.username);
        break;
      case 'warn': {
        const nextWarn = (userWarnings.get(account.id) || 0) + 1;
        userWarnings.set(account.id, nextWarn);
        recordAdminAudit('WARN_USER', `${account.username} (warnings: ${nextWarn})`);
        break;
      }
      case 'reset_warnings':
        userWarnings.delete(account.id);
        recordAdminAudit('RESET_WARNINGS', account.username);
        break;
      case 'verify':
        verifiedUserIds.add(account.id);
        recordAdminAudit('VERIFY_USER', account.username);
        break;
      case 'unverify':
        verifiedUserIds.delete(account.id);
        recordAdminAudit('UNVERIFY_USER', account.username);
        break;
      default:
        res.status(400).json({ error: 'Unknown admin user action.' });
        return;
    }

    res.json({ ok: true, action, user: account });
  });

  app.post('/api/admin/blocklist', requireAdmin, (req, res) => {
    const action = typeof req.body?.action === 'string' ? req.body.action : 'add';
    const rawTarget = typeof req.body?.target === 'string' ? req.body.target.trim().toLowerCase().slice(0, 32) : '';
    if (action === 'clear') {
      blockedEntries.clear();
      recordAdminAudit('CLEAR_BLOCKLIST', 'Cleared all blocked identifiers');
      res.json({ ok: true, blockedList: [] });
      return;
    }
    if (!rawTarget || rawTarget.length < 2) {
      res.status(400).json({ error: 'Provide a valid username or callsign (2+ chars).' });
      return;
    }
    if (action === 'remove') {
      blockedEntries.delete(rawTarget);
      const acct = findUserByUsername(rawTarget);
      if (acct) {
        acct.blocked = false;
        acct.suspended = false;
      }
      recordAdminAudit('UNBLOCK_IDENTIFIER', rawTarget);
    } else {
      const reason = typeof req.body?.reason === 'string' && req.body.reason.trim()
        ? req.body.reason.trim().slice(0, 120)
        : 'Blocked via Admin Blocklist';
      blockedEntries.set(rawTarget, { target: rawTarget, reason, addedAt: Date.now() });
      const acct = findUserByUsername(rawTarget);
      if (acct) {
        acct.blocked = true;
        acct.suspended = true;
        disconnectUserSockets(acct.id, 'account:suspended', 'Your account has been blocked by an administrator.');
      }
      recordAdminAudit('BLOCK_IDENTIFIER', `${rawTarget} (${reason})`);
    }
    res.json({ ok: true, blockedList: Array.from(blockedEntries.values()) });
  });

  app.post('/api/admin/gift', requireAdmin, (req, res) => {
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const targetUserId = typeof body.targetUserId === 'string' ? body.targetUserId : 'ALL';
    const sbCoins = Math.max(0, Math.min(10_000_000, Math.floor(Number(body.sbCoins) || 0)));
    const sbGems = Math.max(0, Math.min(1_000_000, Math.floor(Number(body.sbGems) || 0)));
    const sbStars = Math.max(0, Math.min(50_000, Math.floor(Number(body.sbStars) || 0)));
    const sbUnlockAll = Boolean(body.sbUnlockAll);
    const ymaxCash = Math.max(0, Math.min(999_999_999, Math.floor(Number(body.ymaxCash) || 0)));
    const ymaxXp = Math.max(0, Math.min(1_000_000_000, Math.floor(Number(body.ymaxXp) || 0)));
    const ymaxUnlockAll = Boolean(body.ymaxUnlockAll);
    const maglevXp = Math.max(0, Math.min(1_000_000, Math.floor(Number(body.maglevXp) || 0)));
    const maglevUnlockAll = Boolean(body.maglevUnlockAll);
    const giftTitle = typeof body.giftTitle === 'string' ? body.giftTitle.trim().slice(0, 32) : '';

    const targets: UserAccount[] =
      targetUserId === 'ALL'
        ? Array.from(users.values())
        : users.has(targetUserId)
        ? [users.get(targetUserId)!]
        : [];

    let appliedCount = 0;
    for (const u of targets) {
      appliedCount++;
      // Apply SuperBricks gift
      if (sbCoins || sbGems || sbStars || sbUnlockAll || giftTitle) {
        const key = u.username.toLowerCase();
        const existing = superbricksProfiles.get(key) || {
          playerName: u.username,
          coins: 1200,
          gems: 45,
          totalStars: 0,
          level: 1,
        };
        const nextStars = (Number(existing.totalStars) || 0) + sbStars + (sbUnlockAll ? 990 : 0);
        const nextLevel = Math.max(1 + Math.floor(nextStars / 10), sbUnlockAll ? 99 : 1);
        superbricksProfiles.set(key, {
          ...existing,
          playerName: u.username,
          title: giftTitle || existing.title || 'SuperBricks Champion',
          coins: (Number(existing.coins) || 0) + sbCoins + (sbUnlockAll ? 250_000 : 0),
          gems: (Number(existing.gems) || 0) + sbGems + (sbUnlockAll ? 5_000 : 0),
          totalStars: nextStars,
          level: nextLevel,
          updatedAt: Date.now(),
        });
      }
      // Apply MAGLEV gift
      if (maglevXp || maglevUnlockAll) {
        const key = u.username.toLowerCase();
        const existing = maglevProfiles.get(key) || {
          username: u.username,
          xp: 0,
          level: 1,
          unlockedTrainsCount: 1,
          unlockedTrains: ['starter'],
          completedJourneysCount: 0,
          totalDistanceKm: 0,
          maxSpeedReachedKmh: 0,
          updatedAt: Date.now(),
        };
        const nextXp = existing.xp + maglevXp + (maglevUnlockAll ? 12000 : 0);
        const allTrains = ['starter', 'express', 'velocity', 'apex', 'hyperion', 'titan'];
        const nextTrains = maglevUnlockAll ? allTrains : existing.unlockedTrains;
        maglevProfiles.set(key, {
          ...existing,
          xp: nextXp,
          level: Math.max(existing.level, 1 + Math.floor(nextXp / 550), maglevUnlockAll ? 15 : 1),
          unlockedTrains: nextTrains,
          unlockedTrainsCount: nextTrains.length,
          completedJourneysCount: Math.max(existing.completedJourneysCount, maglevUnlockAll ? 12 : 0),
          updatedAt: Date.now(),
        });
      }
      // Apply yMax Flight gift to any progression records matching username
      if (ymaxCash || ymaxXp || ymaxUnlockAll) {
        for (const [pid, rec] of progressionRecords.entries()) {
          if (rec.username.toLowerCase() === u.username.toLowerCase()) {
            const nextXp = Math.min(2_000_000_000, rec.xp + ymaxXp + (ymaxUnlockAll ? 1_000_000_000 : 0));
            const nextMoney = Math.min(999_999_999, rec.money + ymaxCash + (ymaxUnlockAll ? 500_000 : 0));
            const nextOwned = ymaxUnlockAll
              ? (Object.keys(AIRCRAFT_CATALOG) as FleetAircraftId[])
              : rec.ownedAircraft;
            const nextLvl = nextXp >= 1_000_000_000 ? 1_000_000 : computeServerLevel(nextXp);
            progressionRecords.set(pid, {
              ...rec,
              money: nextMoney,
              xp: nextXp,
              level: nextLvl,
              rank: computeServerRank(nextLvl),
              ownedAircraft: nextOwned,
              fleetValue: computeServerFleetValue(nextOwned),
              updatedAt: Date.now(),
            });
          }
        }
      }
    }

    persistSuperBricksStoreToDisk();
    persistProgressionStoreToDisk();
    persistMaglevStoreToDisk();
    const summary = `Target=${targetUserId === 'ALL' ? `ALL (${appliedCount})` : targets[0]?.username || 'local'} · SB(+${sbCoins}c,+${sbGems}g,+${sbStars}★${sbUnlockAll ? ',ALL' : ''}) · MAGLEV(+${maglevXp}xp${maglevUnlockAll ? ',ALL' : ''}) · yMax(+$${ymaxCash},+${ymaxXp}xp${ymaxUnlockAll ? ',ALL' : ''})`;
    recordAdminAudit('ADMIN_GIFT', summary);
    res.json({ ok: true, appliedCount, summary });
  });

  app.post('/api/admin/chat', requireAdmin, (req, res) => {
    const action = typeof req.body?.action === 'string' ? req.body.action : 'send';
    if (action === 'clear') {
      chatHistory.length = 0;
      const sysMsg: ChatRecord = {
        id: `sys-${Date.now()}`,
        timestamp: new Date().toISOString(),
        channel: 'SYSTEM',
        serverId: 'global-1',
        username: 'ADMIN OPS',
        callsign: 'ADMIN',
        text: 'Chat history was cleared by an administrator.',
      };
      chatHistory.push(sysMsg);
      broadcastAll({ type: 'chat:message', message: sysMsg });
      recordAdminAudit('CLEAR_CHAT', 'Cleared global chat history');
      res.json({ ok: true, chatMessages: chatHistory });
      return;
    }
    if (action === 'toggle_lock') {
      adminControls.chatLocked = !adminControls.chatLocked;
      recordAdminAudit('TOGGLE_CHAT_LOCK', adminControls.chatLocked ? 'Locked' : 'Unlocked');
      res.json({ ok: true, chatLocked: adminControls.chatLocked });
      return;
    }
    if (action === 'set_slowmode') {
      const sec = Math.max(0, Math.min(60, Math.floor(Number(req.body?.seconds) || 0)));
      adminControls.slowModeSec = sec;
      recordAdminAudit('SET_SLOWMODE', `${sec}s`);
      res.json({ ok: true, slowModeSec: sec });
      return;
    }
    if (action === 'toggle_profanity') {
      adminControls.profanityFilter = !adminControls.profanityFilter;
      recordAdminAudit('TOGGLE_PROFANITY_FILTER', adminControls.profanityFilter ? 'ON' : 'OFF');
      res.json({ ok: true, profanityFilter: adminControls.profanityFilter });
      return;
    }

    const rawText = typeof req.body?.text === 'string' ? req.body.text.trim().slice(0, 220) : '';
    if (!rawText) {
      res.status(400).json({ error: 'Message cannot be empty.' });
      return;
    }
    const channelRaw = req.body?.channel;
    const channel: ChatRecord['channel'] =
      channelRaw === 'ATC' || channelRaw === 'SERVER' || channelRaw === 'SYSTEM' ? channelRaw : 'GLOBAL';
    const targetUsername = typeof req.body?.targetUsername === 'string' ? req.body.targetUsername.trim().slice(0, 24) : '';
    const text = action === 'whisper' && targetUsername ? `[WHISPER → ${targetUsername}] ${rawText}` : rawText;

    const item: ChatRecord = {
      id: `adm-chat-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: new Date().toISOString(),
      channel,
      serverId: 'global-1',
      username: 'ADMIN',
      callsign: 'ADMIN-CMD',
      text,
    };
    chatHistory.push(item);
    if (chatHistory.length > 80) chatHistory.shift();
    broadcastAll({ type: 'chat:message', message: item });
    recordAdminAudit(action === 'whisper' ? 'ADMIN_WHISPER' : 'ADMIN_CHAT', text.slice(0, 120));
    res.json({ ok: true, message: item, chatMessages: chatHistory.slice(-50) });
  });

  app.post('/api/admin/broadcast', requireAdmin, (req, res) => {
    const rawText = typeof req.body?.text === 'string' ? req.body.text.trim().slice(0, 180) : '';
    const level: 'info' | 'event' | 'alert' =
      req.body?.level === 'event' || req.body?.level === 'alert' ? req.body.level : 'info';
    if (!rawText) {
      adminControls.broadcastBanner = null;
      recordAdminAudit('CLEAR_BROADCAST', 'Cleared global banner');
    } else {
      adminControls.broadcastBanner = { text: rawText, level, updatedAt: Date.now() };
      const sysMsg: ChatRecord = {
        id: `bcast-${Date.now()}`,
        timestamp: new Date().toISOString(),
        channel: 'SYSTEM',
        serverId: 'global-1',
        username: 'ADMIN BROADCAST',
        callsign: 'BROADCAST',
        text: rawText,
      };
      chatHistory.push(sysMsg);
      if (chatHistory.length > 80) chatHistory.shift();
      broadcastAll({ type: 'chat:message', message: sysMsg });
      recordAdminAudit('BROADCAST', `[${level.toUpperCase()}] ${rawText}`);
    }
    res.json({ ok: true, broadcastBanner: adminControls.broadcastBanner });
  });

  app.post('/api/admin/controls', requireAdmin, (req, res) => {
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    if (typeof body.maintenanceMode === 'boolean') adminControls.maintenanceMode = body.maintenanceMode;
    if (typeof body.doubleRewards === 'boolean') adminControls.doubleRewards = body.doubleRewards;
    if (typeof body.freeEarlyUnlocks === 'boolean') adminControls.freeEarlyUnlocks = body.freeEarlyUnlocks;
    if (typeof body.godModeShield === 'boolean') adminControls.godModeShield = body.godModeShield;
    if (typeof body.bossEventActive === 'boolean') adminControls.bossEventActive = body.bossEventActive;
    if (typeof body.secretDevModes === 'boolean') adminControls.secretDevModes = body.secretDevModes;
    if (typeof body.chatLocked === 'boolean') adminControls.chatLocked = body.chatLocked;
    if (typeof body.profanityFilter === 'boolean') adminControls.profanityFilter = body.profanityFilter;
    if (Number.isFinite(Number(body.globalScoreMult))) {
      adminControls.globalScoreMult = Math.max(1, Math.min(10, Number(body.globalScoreMult)));
    }
    if (Number.isFinite(Number(body.slowModeSec))) {
      adminControls.slowModeSec = Math.max(0, Math.min(60, Math.floor(Number(body.slowModeSec))));
    }
    if (typeof body.forceTheme === 'string') adminControls.forceTheme = body.forceTheme.slice(0, 32);
    if (typeof body.forceBeatPace === 'string') adminControls.forceBeatPace = body.forceBeatPace.slice(0, 16);
    if (typeof body.vipSpotlightText === 'string') adminControls.vipSpotlightText = body.vipSpotlightText.trim().slice(0, 120);

    if (body.clearAudioCache) {
      musicResolveCache.clear();
      recordAdminAudit('CLEAR_AUDIO_CACHE', 'Flushed SuperBricks audio resolver cache');
    }
    if (body.rotateAllSessions) {
      userSessions.clear();
      for (const u of users.values()) {
        u.signedIn = false;
        u.isPlaying = false;
      }
      recordAdminAudit('ROTATE_USER_SESSIONS', 'Invalidated all signed-in player sessions');
    }
    if (body.bulkUnban) {
      blockedEntries.clear();
      mutedUserIds.clear();
      for (const u of users.values()) {
        u.suspended = false;
        u.blocked = false;
      }
      recordAdminAudit('BULK_UNBAN', 'Unbanned, unblocked, and unmuted all accounts');
    }
    if (body.purgeAuditLog) {
      adminAuditLog.length = 0;
    }
    if (body.resetControls) {
      adminControls.broadcastBanner = null;
      adminControls.maintenanceMode = false;
      adminControls.doubleRewards = false;
      adminControls.freeEarlyUnlocks = false;
      adminControls.globalScoreMult = 1;
      adminControls.godModeShield = false;
      adminControls.forceTheme = 'none';
      adminControls.forceBeatPace = 'none';
      adminControls.bossEventActive = false;
      adminControls.secretDevModes = false;
      adminControls.chatLocked = false;
      adminControls.slowModeSec = 0;
      adminControls.profanityFilter = true;
      adminControls.vipSpotlightText = '';
      recordAdminAudit('RESET_CONTROLS', 'Reset all global admin controls to defaults');
    } else if (!body.clearAudioCache && !body.rotateAllSessions && !body.bulkUnban && !body.purgeAuditLog) {
      recordAdminAudit('UPDATE_CONTROLS', Object.keys(body).join(', '));
    }

    res.json({ ok: true, adminControls });
  });

  app.delete('/api/admin/users/:id', requireAdmin, (req, res) => {
    const { id } = req.params;
    const account = users.get(id);
    if (!account) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    users.delete(id);
    mutedUserIds.delete(id);
    verifiedUserIds.delete(id);
    userWarnings.delete(id);
    for (const [tok, uid] of Array.from(userSessions.entries())) {
      if (uid === id) userSessions.delete(tok);
    }
    disconnectUserSockets(
      id,
      'account:deleted',
      'Your pilot account has been removed by an administrator.'
    );
    recordAdminAudit('DELETE_USER', `${account.username} (${account.callsign})`);
    res.json({ ok: true, deletedId: id });
  });

  // --- ClipWing Sim-Only AI Helper Bot Endpoint (Server-Side Gemini API) ---
  app.post('/api/copilot-help', async (req, res) => {
    const rawQuestion = typeof req.body?.question === 'string' ? req.body.question.trim() : '';
    if (!rawQuestion) {
      res.status(400).json({ error: 'Please type a question about ymAx flight.' });
      return;
    }
    const question = rawQuestion.slice(0, 400);

    const aiClient = getGeminiClient();
    if (!aiClient) {
      res.status(503).json({
        error:
          'ClipWing needs a Gemini API key configured in Settings → Secrets (GEMINI_API_KEY) to answer questions.',
      });
      return;
    }

    const rawContext = req.body?.context && typeof req.body.context === 'object' ? req.body.context : {};
    const ctxSummary = [
      `Screen: ${rawContext.onHomeScreen ? 'Key Features Home Screen' : 'In-Flight Cockpit / Terminal'}`,
      rawContext.aircraftName ? `Aircraft: ${String(rawContext.aircraftName).slice(0, 40)}` : '',
      rawContext.airlineName ? `Airline: ${String(rawContext.airlineName).slice(0, 32)}` : '',
      rawContext.phase ? `Flight Phase: ${String(rawContext.phase).slice(0, 20)}` : '',
      Number.isFinite(rawContext.altitudeFt) ? `Altitude: ${Math.round(Number(rawContext.altitudeFt))} ft` : '',
      Number.isFinite(rawContext.iasKt) ? `Airspeed: ${Math.round(Number(rawContext.iasKt))} kt` : '',
      rawContext.gpsDestination ? `GPS Destination: ${String(rawContext.gpsDestination).slice(0, 12)}` : 'GPS Destination: None',
      rawContext.cameraMode ? `Camera: ${String(rawContext.cameraMode).slice(0, 20)}` : '',
      rawContext.terrainProvider ? `3D Map: ${String(rawContext.terrainProvider).slice(0, 20)}` : '',
      `Touchscreen Mode: ${rawContext.touchscreenMode ? 'ON' : 'OFF'}`,
    ]
      .filter(Boolean)
      .join(' | ');

    // Sanitize multi-turn history so Gemini strictly receives alternating user -> model turns ending on model
    const rawHistory = Array.isArray(req.body?.history)
      ? req.body.history
          .slice(-8)
          .filter(
            (m: unknown): m is { role: 'user' | 'assistant'; text: string } =>
              Boolean(m) &&
              typeof m === 'object' &&
              ((m as { role?: string }).role === 'user' || (m as { role?: string }).role === 'assistant') &&
              typeof (m as { text?: unknown }).text === 'string' &&
              (m as { text: string }).text.trim().length > 0
          )
      : [];

    const cleanHistory: Array<{ role: 'user' | 'model'; parts: Array<{ text: string }> }> = [];
    for (const item of rawHistory) {
      const role: 'user' | 'model' = item.role === 'assistant' ? 'model' : 'user';
      if (cleanHistory.length === 0 && role !== 'user') continue;
      if (cleanHistory.length > 0 && cleanHistory[cleanHistory.length - 1].role === role) {
        cleanHistory[cleanHistory.length - 1] = {
          role,
          parts: [{ text: item.text.trim().slice(0, 400) }],
        };
      } else {
        cleanHistory.push({
          role,
          parts: [{ text: item.text.trim().slice(0, 400) }],
        });
      }
    }
    if (cleanHistory.length > 0 && cleanHistory[cleanHistory.length - 1].role === 'user') {
      cleanHistory.pop();
    }

    const contents = [
      ...cleanHistory,
      {
        role: 'user' as const,
        parts: [
          {
            text: `[Live Pilot Context: ${ctxSummary}]\n\nPilot question: ${question}`,
          },
        ],
      },
    ];

    try {
      const response = await aiClient.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents,
        config: {
          systemInstruction: CLIPWING_SYSTEM_INSTRUCTION,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        },
      });

      const answer = (response.text ?? '').trim();
      if (!answer) {
        res.status(502).json({ error: 'ClipWing returned an empty answer. Please try asking again.' });
        return;
      }
      res.json({ answer });
    } catch (err: unknown) {
      const status =
        typeof (err as { status?: number })?.status === 'number'
          ? (err as { status: number }).status
          : 500;
      const errMsg = err instanceof Error ? err.message : String(err || 'Unexpected Gemini API error.');
      console.error('[ClipWing /api/copilot-help error]', status, errMsg);
      if (status === 403 || /API_KEY_INVALID|PERMISSION_DENIED/i.test(errMsg)) {
        res.status(403).json({
          error:
            'ClipWing could not authenticate with the Gemini API. Please check your API key in Settings → Secrets.',
        });
        return;
      }
      if (status === 429 || /RESOURCE_EXHAUSTED/i.test(errMsg)) {
        res.status(429).json({
          error: 'ClipWing is receiving too many requests right now. Please wait a moment and try again.',
        });
        return;
      }
      res.status(500).json({
        error: 'ClipWing ran into a temporary connection hiccup. Please try asking again.',
      });
    }
  });

  // --- Progression 2.0 Persistence, Shop Purchase Validation & Real Leaderboards ---
  app.get('/api/progression/:playerId', (req, res) => {
    const pid = String(req.params.playerId || '').trim();
    if (!PLAYER_ID_REGEX.test(pid)) {
      res.status(400).json({ error: 'Invalid player ID format.' });
      return;
    }
    const record = progressionRecords.get(pid) || null;
    res.json({ profile: record });
  });

  app.post('/api/progression/sync', (req, res) => {
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const pid = typeof body.playerId === 'string' ? body.playerId.trim() : '';
    if (!PLAYER_ID_REGEX.test(pid)) {
      res.status(400).json({ error: 'Invalid player ID.' });
      return;
    }
    const rawUsername = typeof body.username === 'string' ? body.username.trim() : 'Captain';
    const cleanUsername = rawUsername.replace(/[^\w\s.-]/g, '').slice(0, 24) || 'Captain';

    const prev = progressionRecords.get(pid);
    const ownedSet = new Set<FleetAircraftId>(['c172']);
    if (prev) {
      for (const id of prev.ownedAircraft) {
        if (isValidAircraftId(id)) ownedSet.add(id);
      }
    }
    if (Array.isArray(body.ownedAircraft)) {
      for (const id of body.ownedAircraft) {
        if (isValidAircraftId(id)) ownedSet.add(id);
      }
    }
    const ownedAircraft = Array.from(ownedSet);

    const clampFinite = (val: unknown, fallback: number, min: number, max: number) => {
      const n = Number(val);
      if (!Number.isFinite(n)) return fallback;
      return Math.max(min, Math.min(max, n));
    };

    const xp = Math.floor(clampFinite(body.xp, prev?.xp ?? 0, 0, 2_000_000_000));
    const money = Math.floor(clampFinite(body.money, prev?.money ?? 0, 0, 999_999_999));
    const level = xp >= 1_000_000_000 ? 1_000_000 : computeServerLevel(xp);
    const rank = computeServerRank(level);

    const record: StoredPlayerProgression = {
      playerId: pid,
      username: cleanUsername,
      money,
      xp,
      level,
      rank,
      ownedAircraft,
      customizations: prev?.customizations ? { ...prev.customizations } : {},
      totalFlightTimeSec: Math.round(
        clampFinite(body.totalFlightTimeSec, prev?.totalFlightTimeSec ?? 0, 0, 100_000_000)
      ),
      totalDistanceNm: Math.round(
        clampFinite(body.totalDistanceNm, prev?.totalDistanceNm ?? 0, 0, 100_000_000)
      ),
      totalLandings: Math.floor(
        clampFinite(body.totalLandings, prev?.totalLandings ?? 0, 0, 1_000_000)
      ),
      bestLandingScore: Math.round(
        clampFinite(body.bestLandingScore, prev?.bestLandingScore ?? 0, 0, 100)
      ),
      fleetValue: computeServerFleetValue(ownedAircraft),
      updatedAt: Date.now(),
    };

    progressionRecords.set(pid, record);
    persistProgressionStoreToDisk();
    res.json({ ok: true, profile: record });
  });

  app.post('/api/progression/purchase', (req, res) => {
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const pid = typeof body.playerId === 'string' ? body.playerId.trim() : '';
    const aircraftId = body.aircraftId;
    if (!PLAYER_ID_REGEX.test(pid)) {
      res.status(400).json({ error: 'Invalid player ID.' });
      return;
    }
    if (!isValidAircraftId(aircraftId)) {
      res.status(400).json({ error: 'Invalid aircraft ID.' });
      return;
    }
    const spec = AIRCRAFT_CATALOG[aircraftId];
    const existing = progressionRecords.get(pid);
    const safeXp = Math.max(
      existing?.xp ?? 0,
      Number.isFinite(Number(body.xp)) ? Math.max(0, Math.min(2_000_000_000, Math.floor(Number(body.xp)))) : 0
    );
    const safeMoney = Math.max(
      0,
      Number.isFinite(Number(body.money))
        ? Math.min(999_999_999, Math.floor(Number(body.money)))
        : existing?.money ?? 0
    );
    const serverLevel = safeXp >= 1_000_000_000 ? 1_000_000 : computeServerLevel(safeXp);
    const ownedSet = new Set<FleetAircraftId>(['c172', ...(existing?.ownedAircraft || [])]);

    if (ownedSet.has(aircraftId)) {
      res.status(409).json({ error: 'You already own this aircraft.' });
      return;
    }
    if (serverLevel < spec.requiredLevel) {
      res.status(403).json({
        error: `Requires Pilot Level ${spec.requiredLevel} (current level: ${serverLevel}).`,
      });
      return;
    }
    if (safeMoney < spec.price) {
      res.status(403).json({
        error: `Insufficient funds. Need $${(spec.price - safeMoney).toLocaleString()} more.`,
      });
      return;
    }

    ownedSet.add(aircraftId);
    const ownedAircraft = Array.from(ownedSet);
    const remainingMoney = safeMoney - spec.price;
    const rawUsername = typeof body.username === 'string' ? body.username.trim() : existing?.username || 'Captain';
    const cleanUsername = rawUsername.replace(/[^\w\s.-]/g, '').slice(0, 24) || 'Captain';

    const updated: StoredPlayerProgression = {
      playerId: pid,
      username: cleanUsername,
      money: remainingMoney,
      xp: safeXp,
      level: serverLevel,
      rank: computeServerRank(serverLevel),
      ownedAircraft,
      customizations: existing?.customizations ? { ...existing.customizations } : {},
      totalFlightTimeSec: existing?.totalFlightTimeSec ?? 0,
      totalDistanceNm: existing?.totalDistanceNm ?? 0,
      totalLandings: existing?.totalLandings ?? 0,
      bestLandingScore: existing?.bestLandingScore ?? 0,
      fleetValue: computeServerFleetValue(ownedAircraft),
      updatedAt: Date.now(),
    };
    progressionRecords.set(pid, updated);
    persistProgressionStoreToDisk();
    res.json({ ok: true, profile: updated });
  });

  app.post('/api/progression/customize', (req, res) => {
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const pid = typeof body.playerId === 'string' ? body.playerId.trim() : '';
    const custom = body.customization && typeof body.customization === 'object' ? body.customization : null;
    if (!PLAYER_ID_REGEX.test(pid) || !custom || !isValidAircraftId(custom.aircraftId)) {
      res.status(400).json({ error: 'Invalid customization payload.' });
      return;
    }
    const validateHex = (val: unknown, fallback: string) =>
      typeof val === 'string' && HEX_COLOR_REGEX.test(val) ? val : fallback;
    const regRaw = typeof custom.registration === 'string' ? custom.registration.trim().toUpperCase() : 'N100YM';
    const registration = REG_REGEX.test(regRaw) ? regRaw : 'N100YM';
    const cabinLighting: 'sky' | 'warm' | 'night' =
      custom.cabinLighting === 'sky' || custom.cabinLighting === 'night' ? custom.cabinLighting : 'warm';

    const cleanCustom: StoredCustomization = {
      aircraftId: custom.aircraftId,
      useCustomPaint: Boolean(custom.useCustomPaint),
      fuselageTop: validateHex(custom.fuselageTop, '#f8fafc'),
      fuselageBottom: validateHex(custom.fuselageBottom, '#cbd5e1'),
      accentStripe: validateHex(custom.accentStripe, '#0284c7'),
      tailColor: validateHex(custom.tailColor, '#1d4ed8'),
      engineColor: validateHex(custom.engineColor, '#1e293b'),
      wingletColor: validateHex(custom.wingletColor, '#0ea5e9'),
      registration,
      cabinTrimColor: validateHex(custom.cabinTrimColor, '#1e3a5f'),
      cabinLighting,
    };

    const existing = progressionRecords.get(pid);
    const updated: StoredPlayerProgression = existing
      ? {
          ...existing,
          customizations: {
            ...existing.customizations,
            [cleanCustom.aircraftId]: cleanCustom,
          },
          updatedAt: Date.now(),
        }
      : {
          playerId: pid,
          username: 'Captain',
          money: 0,
          xp: 0,
          level: 1,
          rank: 'Student Pilot',
          ownedAircraft: ['c172'],
          customizations: { [cleanCustom.aircraftId]: cleanCustom },
          totalFlightTimeSec: 0,
          totalDistanceNm: 0,
          totalLandings: 0,
          bestLandingScore: 0,
          fleetValue: 0,
          updatedAt: Date.now(),
        };

    progressionRecords.set(pid, updated);
    persistProgressionStoreToDisk();
    res.json({ ok: true, customization: cleanCustom });
  });

  app.get('/api/leaderboards', (_req, res) => {
    // Authentic players only — NEVER fabricate fake players or synthetic leaderboard rows!
    const allReal = Array.from(progressionRecords.values()).map((r) => ({
      playerId: r.playerId,
      username: r.username,
      level: r.level,
      rank: r.rank,
      xp: r.xp,
      bestLandingScore: r.bestLandingScore,
      totalFlightHours: Number((r.totalFlightTimeSec / 3600).toFixed(2)),
      totalLandings: r.totalLandings,
      fleetValue: r.fleetValue,
      ownedCount: r.ownedAircraft.length,
      updatedAt: r.updatedAt,
    }));

    res.json({
      topXp: [...allReal].sort((a, b) => b.xp - a.xp || b.level - a.level).slice(0, 25),
      bestLanding: [...allReal]
        .filter((r) => r.totalLandings > 0)
        .sort((a, b) => b.bestLandingScore - a.bestLandingScore || b.totalLandings - a.totalLandings)
        .slice(0, 25),
      flightHours: [...allReal]
        .sort((a, b) => b.totalFlightHours - a.totalFlightHours || b.xp - a.xp)
        .slice(0, 25),
      fleetValue: [...allReal]
        .sort((a, b) => b.fleetValue - a.fleetValue || b.ownedCount - a.ownedCount)
        .slice(0, 25),
      totalPlayers: allReal.length,
    });
  });

  // --- Aviation Life Shared Flights REST Endpoint ---
  app.get('/api/aviation/flights', (req, res) => {
    const dep = typeof req.query.departure === 'string' ? req.query.departure.toUpperCase().slice(0, 4) : '';
    if (dep) ensureDefaultAiFlights(dep);
    res.json({
      flights: Array.from(sharedFlights.values()),
      avatars: Array.from(remoteAvatars.values()),
    });
  });

  // --- Multiplayer REST endpoints ---
  app.get('/api/multiplayer/status', (_req, res) => {
    const activePilots = Array.from(pilots.values()).map((p) => p.pilot);
    const rooms = SERVER_ROOMS.map((room) => ({
      ...room,
      onlinePlayers: activePilots.filter((p) => p.serverId === room.id).length,
    }));
    res.json({
      onlinePilotsCount: activePilots.length,
      serversCount: SERVER_ROOMS.length,
      rooms,
      pilots: activePilots,
      recentChat: chatHistory.slice(-40),
    });
  });

  app.post('/api/multiplayer/create-server', (req, res) => {
    const { name, region, description, isPrivate } = req.body || {};
    if (!name || typeof name !== 'string') {
      res.status(400).json({ error: 'Server name is required' });
      return;
    }
    const newRoom: ServerRoom = {
      id: `custom-${Date.now()}`,
      name: name.slice(0, 44),
      region: region || 'Worldwide',
      maxPlayers: 32,
      weatherPreset: 'Scattered Cumulus',
      timeOfDay: '14:00 Local',
      description: (description || 'Custom pilot-created flight session').slice(0, 90),
      isPrivate: Boolean(isPrivate),
    };
    SERVER_ROOMS.push(newRoom);
    res.json({ room: newRoom });
  });

  // Reliable REST Multiplayer Chat endpoints (works seamlessly alongside & as fallback for WebSocket /api/ws)
  app.get('/api/multiplayer/chat', (_req, res) => {
    res.json({
      messages: chatHistory.slice(-60),
      onlineCount: Math.max(1, pilots.size),
    });
  });

  app.post('/api/multiplayer/chat', (req, res) => {
    const rawText = typeof req.body?.text === 'string' ? req.body.text.trim().slice(0, 220) : '';
    if (!rawText) {
      res.status(400).json({ error: 'Message text is required.' });
      return;
    }
    const rawChannel = String(req.body?.channel || 'GLOBAL').toUpperCase();
    const channel: ChatRecord['channel'] =
      rawChannel === 'SERVER' || rawChannel === 'ATC' || rawChannel === 'NEARBY'
        ? (rawChannel as ChatRecord['channel'])
        : 'GLOBAL';
    const chatItem: ChatRecord = {
      id: `chat-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: new Date().toISOString(),
      channel,
      serverId: String(req.body?.serverId || 'global-1').slice(0, 32),
      username: String(req.body?.username || 'Commander').slice(0, 24),
      callsign: String(req.body?.callsign || 'YMX101').toUpperCase().slice(0, 12),
      text: rawText,
    };
    chatHistory.push(chatItem);
    if (chatHistory.length > 80) chatHistory.shift();
    broadcastAll({
      type: 'chat:message',
      message: chatItem,
    });
    res.json({ message: chatItem, messages: chatHistory.slice(-60) });
  });

  wss.on('connection', (ws) => {
    const pilotId = `pilot-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const initialPilot: ConnectedPilot = {
      id: pilotId,
      userId: null,
      username: 'Commander',
      callsign: `YMX${Math.floor(100 + Math.random() * 899)}`,
      serverId: 'global-1',
      aircraftId: 'b738',
      liveryId: 'wfs-house',
      lat: 47.449,
      lon: -122.3093,
      altitudeMeters: 132,
      pitchRad: 0,
      rollRad: 0,
      headingRad: Math.PI,
      groundSpeedKt: 0,
      phase: 'HOME',
      lastUpdated: Date.now(),
    };

    pilots.set(pilotId, { ws, pilot: initialPilot });

    const activePilots = Array.from(pilots.values()).map((p) => p.pilot);
    ws.send(
      JSON.stringify({
        type: 'init',
        selfId: pilotId,
        rooms: SERVER_ROOMS.map((room) => ({
          ...room,
          onlinePlayers: activePilots.filter((p) => p.serverId === room.id).length,
        })),
        pilots: activePilots,
        chat: chatHistory.slice(-50),
        flights: Array.from(sharedFlights.values()),
        avatars: Array.from(remoteAvatars.values()),
      })
    );

    broadcastAll(
      {
        type: 'pilot:joined',
        pilot: initialPilot,
      },
      pilotId
    );

    ws.on('message', (data) => {
      try {
        const msg = JSON.parse(String(data));
        const record = pilots.get(pilotId);
        if (!record) return;

        if (msg.type === 'pilot:update') {
          const p = record.pilot;
          if (typeof msg.sessionToken === 'string' && userSessions.has(msg.sessionToken)) {
            const uid = userSessions.get(msg.sessionToken)!;
            const acct = users.get(uid);
            if (!acct) {
              ws.send(JSON.stringify({ type: 'account:deleted', message: 'Your account was deleted.' }));
              ws.close(4003, 'Account deleted');
              return;
            }
            if (acct.suspended) {
              ws.send(
                JSON.stringify({
                  type: 'account:suspended',
                  message: 'Your account has been suspended by an administrator.',
                })
              );
              ws.close(4003, 'Account suspended');
              return;
            }
            p.userId = acct.id;
            acct.lastActiveAt = Date.now();
            acct.isPlaying = msg.phase !== 'HOME';
            if (isValidAircraftId(msg.aircraftId)) {
              acct.aircraftId = msg.aircraftId;
            }
            if (typeof msg.phase === 'string') {
              acct.phase = msg.phase.slice(0, 14);
            }
          }

          if (typeof msg.username === 'string') p.username = msg.username.slice(0, 24);
          if (typeof msg.callsign === 'string') p.callsign = msg.callsign.slice(0, 10).toUpperCase();
          if (typeof msg.serverId === 'string') p.serverId = msg.serverId;
          if (isValidAircraftId(msg.aircraftId)) {
            p.aircraftId = msg.aircraftId;
          }
          if (typeof msg.liveryId === 'string') p.liveryId = msg.liveryId;
          if (Number.isFinite(msg.lat)) p.lat = Math.max(-85, Math.min(85, Number(msg.lat)));
          if (Number.isFinite(msg.lon)) p.lon = Math.max(-180, Math.min(180, Number(msg.lon)));
          if (Number.isFinite(msg.altitudeMeters))
            p.altitudeMeters = Math.max(-100, Math.min(25000, Number(msg.altitudeMeters)));
          if (Number.isFinite(msg.pitchRad)) p.pitchRad = Number(msg.pitchRad);
          if (Number.isFinite(msg.rollRad)) p.rollRad = Number(msg.rollRad);
          if (Number.isFinite(msg.headingRad)) p.headingRad = Number(msg.headingRad);
          if (Number.isFinite(msg.groundSpeedKt)) p.groundSpeedKt = Number(msg.groundSpeedKt);
          if (typeof msg.phase === 'string') p.phase = msg.phase.slice(0, 14);
          p.lastUpdated = Date.now();

          broadcastAll(
            {
              type: 'pilot:updated',
              pilot: p,
            },
            pilotId
          );
        } else if (msg.type === 'chat:send') {
          if (adminControls.chatLocked) return;
          if (record.pilot.userId && mutedUserIds.has(record.pilot.userId)) return;
          if (adminControls.slowModeSec > 0) {
            const lastAt = chatLastSentByPilot.get(pilotId) || 0;
            if (Date.now() - lastAt < adminControls.slowModeSec * 1000) return;
            chatLastSentByPilot.set(pilotId, Date.now());
          }
          const rawText = String(msg.text || '').trim().slice(0, 220);
          if (!rawText) return;
          const text = sanitizeChatText(rawText);
          const chatItem: ChatRecord = {
            id: `chat-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            timestamp: new Date().toISOString(),
            channel: msg.channel || 'GLOBAL',
            serverId: typeof msg.serverId === 'string' ? msg.serverId : record.pilot.serverId,
            username:
              typeof msg.username === 'string' && msg.username.trim()
                ? msg.username.trim().slice(0, 24)
                : record.pilot.username,
            callsign:
              typeof msg.callsign === 'string' && msg.callsign.trim()
                ? msg.callsign.trim().toUpperCase().slice(0, 12)
                : record.pilot.callsign,
            text,
          };
          chatHistory.push(chatItem);
          if (chatHistory.length > 80) chatHistory.shift();
          broadcastAll({
            type: 'chat:message',
            message: chatItem,
          });
        } else if (msg.type === 'flight:ensureAirport') {
          const dep = typeof msg.departureIcao === 'string' ? msg.departureIcao.toUpperCase().slice(0, 4) : 'KSEA';
          ensureDefaultAiFlights(dep);
          ws.send(
            JSON.stringify({
              type: 'flights:sync',
              flights: Array.from(sharedFlights.values()),
            })
          );
        } else if (msg.type === 'flight:upsert' && msg.flight && typeof msg.flight === 'object') {
          const raw = msg.flight as Partial<SharedFlightRecord>;
          const fid =
            typeof raw.id === 'string' && raw.id.length > 2
              ? raw.id.slice(0, 48)
              : `human-${pilotId}`;
          const prev = sharedFlights.get(fid);
          const merged: SharedFlightRecord = {
            id: fid,
            flightNumber: String(raw.flightNumber || prev?.flightNumber || record.pilot.callsign).slice(0, 14),
            airlineId: String(raw.airlineId || prev?.airlineId || 'southeast-air').slice(0, 32),
            aircraftId: isValidAircraftId(raw.aircraftId)
              ? raw.aircraftId
              : prev?.aircraftId || 'b738',
            departureIcao: String(raw.departureIcao || prev?.departureIcao || 'KSEA').toUpperCase().slice(0, 4),
            destinationIcao: String(raw.destinationIcao || prev?.destinationIcao || 'KSFO').toUpperCase().slice(0, 4),
            gate: String(raw.gate || prev?.gate || 'A1').slice(0, 6),
            scheduledTime: String(raw.scheduledTime || prev?.scheduledTime || 'NOW').slice(0, 10),
            phase: (raw.phase || prev?.phase || 'BOARDING') as LiveFlightPhase,
            isHumanPilot: true,
            pilotId,
            pilotCallsign: String(raw.pilotCallsign || record.pilot.callsign).slice(0, 16),
            jetwayConnected:
              typeof raw.jetwayConnected === 'boolean'
                ? raw.jetwayConnected
                : prev?.jetwayConnected ?? true,
            cabinDoorOpen:
              typeof raw.cabinDoorOpen === 'boolean'
                ? raw.cabinDoorOpen
                : prev?.cabinDoorOpen ?? true,
            seatbeltSign:
              typeof raw.seatbeltSign === 'boolean'
                ? raw.seatbeltSign
                : prev?.seatbeltSign ?? true,
            cabinLightsMode:
              raw.cabinLightsMode === 'bright' ||
              raw.cabinLightsMode === 'warm' ||
              raw.cabinLightsMode === 'night'
                ? raw.cabinLightsMode
                : prev?.cabinLightsMode || 'bright',
            baggageLoaded:
              typeof raw.baggageLoaded === 'boolean'
                ? raw.baggageLoaded
                : prev?.baggageLoaded ?? false,
            fueled:
              typeof raw.fueled === 'boolean' ? raw.fueled : prev?.fueled ?? true,
            checkedInCount: prev?.checkedInCount ?? (Number(raw.checkedInCount) || 24),
            boardedCount: prev?.boardedCount ?? (Number(raw.boardedCount) || 12),
            maxSeats: 72,
            occupiedSeats: prev?.occupiedSeats || raw.occupiedSeats || { '2A': 'Elena M.', '4C': 'Kenji T.' },
            flightProgress: Number.isFinite(raw.flightProgress)
              ? Number(raw.flightProgress)
              : prev?.flightProgress || 0,
            altitudeFt: Number.isFinite(raw.altitudeFt) ? Number(raw.altitudeFt) : prev?.altitudeFt || 0,
            iasKt: Number.isFinite(raw.iasKt) ? Number(raw.iasKt) : prev?.iasKt || 0,
            pitchDeg: Number.isFinite(raw.pitchDeg) ? Number(raw.pitchDeg) : prev?.pitchDeg || 0,
            rollDeg: Number.isFinite(raw.rollDeg) ? Number(raw.rollDeg) : prev?.rollDeg || 0,
            headingDeg: Number.isFinite(raw.headingDeg) ? Number(raw.headingDeg) : prev?.headingDeg || 164,
            lat: Number.isFinite(raw.lat) ? Number(raw.lat) : prev?.lat || 47.449,
            lon: Number.isFinite(raw.lon) ? Number(raw.lon) : prev?.lon || -122.3093,
            updatedAt: Date.now(),
          };
          sharedFlights.set(fid, merged);
          broadcastAll({ type: 'flight:updated', flight: merged });
        } else if (msg.type === 'flight:book') {
          const fid = typeof msg.flightId === 'string' ? msg.flightId : '';
          const seatId = typeof msg.seatId === 'string' ? msg.seatId.toUpperCase().slice(0, 4) : '4A';
          const passengerName = String(msg.username || record.pilot.username).slice(0, 24);
          const fl = sharedFlights.get(fid);
          if (fl) {
            fl.occupiedSeats = { ...fl.occupiedSeats, [seatId]: passengerName };
            fl.checkedInCount = Math.min(72, fl.checkedInCount + 1);
            fl.updatedAt = Date.now();
            broadcastAll({ type: 'flight:updated', flight: fl });
          }
        } else if (msg.type === 'flight:board') {
          const fid = typeof msg.flightId === 'string' ? msg.flightId : '';
          const seatId = typeof msg.seatId === 'string' ? msg.seatId.toUpperCase().slice(0, 4) : '';
          const passengerName = String(msg.username || record.pilot.username).slice(0, 24);
          const fl = sharedFlights.get(fid);
          if (fl) {
            if (seatId) fl.occupiedSeats = { ...fl.occupiedSeats, [seatId]: passengerName };
            fl.boardedCount = Math.min(72, fl.boardedCount + 1);
            fl.updatedAt = Date.now();
            broadcastAll({ type: 'flight:updated', flight: fl });
          }
        } else if (msg.type === 'flight:staffAction') {
          const fid = typeof msg.flightId === 'string' ? msg.flightId : '';
          const action = typeof msg.action === 'string' ? msg.action : '';
          const fl = sharedFlights.get(fid);
          if (fl) {
            let announcement = '';
            if (action === 'checkin_pax') {
              fl.checkedInCount = Math.min(72, fl.checkedInCount + 6);
              if (fl.phase === 'SCHEDULED') fl.phase = 'CHECK_IN';
              announcement = `Check-in desk processed passengers for flight ${fl.flightNumber} (${fl.checkedInCount} checked in).`;
            } else if (action === 'call_boarding') {
              fl.phase = 'BOARDING';
              fl.jetwayConnected = true;
              fl.cabinDoorOpen = true;
              fl.boardedCount = Math.min(72, Math.max(fl.boardedCount + 8, 18));
              announcement = `Attention passengers: flight ${fl.flightNumber} to ${fl.destinationIcao} is now boarding at Gate ${fl.gate}.`;
            } else if (action === 'load_baggage') {
              fl.baggageLoaded = true;
              announcement = `Ground baggage crew has loaded all passenger luggage aboard ${fl.flightNumber}.`;
            } else if (action === 'fuel_plane') {
              fl.fueled = true;
              announcement = `Refueling complete for flight ${fl.flightNumber} at Gate ${fl.gate}.`;
            } else if (action === 'connect_jetway') {
              fl.jetwayConnected = !fl.jetwayConnected;
              if (!fl.jetwayConnected) fl.cabinDoorOpen = false;
              announcement = fl.jetwayConnected
                ? `Jet bridge docked to ${fl.flightNumber} at Gate ${fl.gate}.`
                : `Jet bridge retracted from ${fl.flightNumber} for departure.`;
            } else if (action === 'pushback') {
              fl.cabinDoorOpen = false;
              fl.jetwayConnected = false;
              fl.seatbeltSign = true;
              fl.phase = 'PUSHBACK';
              announcement = `Ground crew cleared pushback for flight ${fl.flightNumber} from Gate ${fl.gate}.`;
            }
            fl.updatedAt = Date.now();
            broadcastAll({ type: 'flight:updated', flight: fl, announcement });
          }
        } else if (msg.type === 'avatar:update') {
          const av: RemoteAvatarState = {
            id: pilotId,
            username: String(msg.username || record.pilot.username).slice(0, 24),
            role: msg.role === 'passenger' || msg.role === 'staff' ? msg.role : 'pilot',
            staffJob:
              msg.staffJob === 'checkin' ||
              msg.staffJob === 'gate' ||
              msg.staffJob === 'baggage' ||
              msg.staffJob === 'ground'
                ? msg.staffJob
                : undefined,
            airportIcao: String(msg.airportIcao || 'KSEA').toUpperCase().slice(0, 4),
            zone: String(msg.zone || 'concourse').slice(0, 24),
            x: Number.isFinite(msg.x) ? Number(msg.x) : 0,
            y: Number.isFinite(msg.y) ? Number(msg.y) : 0,
            z: Number.isFinite(msg.z) ? Number(msg.z) : 0,
            yaw: Number.isFinite(msg.yaw) ? Number(msg.yaw) : 0,
            seatedSeatId: typeof msg.seatedSeatId === 'string' ? msg.seatedSeatId.slice(0, 4) : null,
            flightId: typeof msg.flightId === 'string' ? msg.flightId.slice(0, 48) : null,
            updatedAt: Date.now(),
          };
          remoteAvatars.set(pilotId, av);
          broadcastAll({ type: 'avatar:updated', avatar: av }, pilotId);
        }
      } catch {
        // Ignore malformed packets
      }
    });

    ws.on('close', () => {
      const record = pilots.get(pilotId);
      if (record?.pilot.userId) {
        const acct = users.get(record.pilot.userId);
        if (acct) {
          acct.isPlaying = false;
          acct.phase = 'IDLE';
        }
      }
      pilots.delete(pilotId);
      if (remoteAvatars.has(pilotId)) {
        remoteAvatars.delete(pilotId);
        broadcastAll({ type: 'avatar:left', id: pilotId });
      }
      for (const [fid, fl] of Array.from(sharedFlights.entries())) {
        if (fl.isHumanPilot && fl.pilotId === pilotId) {
          sharedFlights.delete(fid);
          broadcastAll({ type: 'flight:removed', flightId: fid });
        }
      }
      // Emit BOTH id and pilotId so clients cleanly remove disconnected planes without ghost frames
      broadcastAll({
        type: 'pilot:left',
        id: pilotId,
        pilotId,
      });
    });
  });

  // Google Maps Platform runtime configuration & 2D Satellite Map Tiles proxy (for Three.js fallback)
  let cachedTileSession: { token: string; expiryMs: number } | null = null;
  const getGoogleMapsKey = () =>
    (process.env.GOOGLE_MAPS_API_KEY || process.env.VITE_GOOGLE_MAPS_API_KEY || '').trim();

  async function ensureGoogleTileSession(apiKey: string): Promise<string | null> {
    if (cachedTileSession && Date.now() < cachedTileSession.expiryMs - 60000) {
      return cachedTileSession.token;
    }
    try {
      const resp = await fetch(
        `https://tile.googleapis.com/v1/createSession?key=${encodeURIComponent(apiKey)}`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Goog-Maps-Solution-ID': 'gmp_mcp_codeassist_v1_aistudio',
          },
          body: JSON.stringify({
            mapType: 'satellite',
            language: 'en-US',
            region: 'US',
          }),
        }
      );
      if (!resp.ok) return null;
      const data = (await resp.json()) as { session?: string; expiry?: string };
      if (!data.session) return null;
      const expiryMs = data.expiry ? Number(data.expiry) * 1000 : Date.now() + 3600 * 1000;
      cachedTileSession = { token: data.session, expiryMs };
      return data.session;
    } catch {
      return null;
    }
  }

  app.get('/api/maps/config', (_req, res) => {
    const apiKey = getGoogleMapsKey();
    res.json({ enabled: Boolean(apiKey), apiKey });
  });

  app.get('/api/maps/tile/:z/:x/:y', async (req, res) => {
    const apiKey = getGoogleMapsKey();
    if (!apiKey) {
      res.status(503).json({ error: 'Google Maps API key not configured' });
      return;
    }
    const z = Number.parseInt(req.params.z, 10);
    const x = Number.parseInt(req.params.x, 10);
    const y = Number.parseInt(req.params.y, 10);
    if (!Number.isFinite(z) || !Number.isFinite(x) || !Number.isFinite(y) || z < 0 || z > 22) {
      res.status(400).json({ error: 'Invalid tile coordinates' });
      return;
    }
    const session = await ensureGoogleTileSession(apiKey);
    if (!session) {
      res.status(502).json({ error: 'Unable to initialize Google Map Tiles session' });
      return;
    }
    try {
      const tileResp = await fetch(
        `https://tile.googleapis.com/v1/2dtiles/${z}/${x}/${y}?session=${encodeURIComponent(
          session
        )}&key=${encodeURIComponent(apiKey)}`,
        {
          headers: {
            'X-Goog-Maps-Solution-ID': 'gmp_mcp_codeassist_v1_aistudio',
          },
        }
      );
      if (tileResp.status === 429) {
        res.status(429).json({ error: { status: 'RESOURCE_EXHAUSTED' } });
        return;
      }
      if (!tileResp.ok) {
        res.status(tileResp.status).end();
        return;
      }
      const contentType = tileResp.headers.get('content-type') || 'image/jpeg';
      const buf = Buffer.from(await tileResp.arrayBuffer());
      res.setHeader('Content-Type', contentType);
      res.setHeader('Cache-Control', 'public, max-age=3600');
      res.send(buf);
    } catch {
      res.status(502).end();
    }
  });

  // ================== SUPERBRICKS REAL SONG AUDIO RESOLVER & SAFE STREAM PROXY ==================

  const ALLOWED_AUDIO_HOST_RE =
    /^(audio-ssl\.itunes\.apple\.com|is\d-ssl\.mzstatic\.com|cdns-preview-[a-z0-9-]+\.dzcdn\.net|cdnt-preview\.dzcdn\.net|e-cdns-preview-[a-z0-9-]+\.dzcdn\.net)$/i;
  const ALLOWED_ARTWORK_HOST_RE =
    /^(is\d-ssl\.mzstatic\.com|e-cdns-images\.dzcdn\.net|cdn-images\.dzcdn\.net|api\.deezer\.com)$/i;

  function isSafeAllowedUrl(rawUrl: string, hostRe: RegExp): URL | null {
    try {
      const parsed = new URL(rawUrl);
      if (parsed.protocol !== 'https:') return null;
      if (parsed.username || parsed.password || parsed.port) return null;
      if (!hostRe.test(parsed.hostname)) return null;
      return parsed;
    } catch {
      return null;
    }
  }

  function cleanSongQuery(raw: unknown): string {
    if (typeof raw !== 'string') return '';
    return raw
      .replace(/[^\p{L}\p{N}\s'&.,!?()-]/gu, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 120);
  }

  function setBoundedMusicCache(
    key: string,
    val: {
      previewUrl: string;
      artworkUrl: string;
      matchedTitle: string;
      matchedArtist: string;
      source: 'itunes' | 'deezer';
      expiresAt: number;
    }
  ) {
    if (musicResolveCache.size >= 500) {
      const oldestKey = musicResolveCache.keys().next().value;
      if (oldestKey) musicResolveCache.delete(oldestKey);
    }
    musicResolveCache.set(key, val);
  }

  app.get('/api/music/resolve', async (req, res) => {
    const title = cleanSongQuery(req.query.title);
    const artist = cleanSongQuery(req.query.artist);
    if (!title) {
      res.status(400).json({ error: 'Missing song title' });
      return;
    }

    const cacheKey = `${title.toLowerCase()}::${artist.toLowerCase()}`;
    const cached = musicResolveCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      res.json({
        found: true,
        streamUrl: `/api/music/stream?url=${encodeURIComponent(cached.previewUrl)}`,
        artworkUrl: cached.artworkUrl,
        matchedTitle: cached.matchedTitle,
        matchedArtist: cached.matchedArtist,
        source: cached.source,
      });
      return;
    }

    const term = artist ? `${title} ${artist}` : title;
    const primaryArtistToken = artist.split(/[,&]|ft\.|feat\./i)[0]?.trim().toLowerCase() || '';
    const titleLower = title.toLowerCase();

    const scoreCandidate = (candTitle: string, candArtist: string): number => {
      const ct = (candTitle || '').toLowerCase();
      const ca = (candArtist || '').toLowerCase();
      let score = 0;
      if (ct === titleLower) score += 60;
      else if (ct.includes(titleLower) || titleLower.includes(ct)) score += 35;
      if (primaryArtistToken && ca.includes(primaryArtistToken)) score += 45;
      if (ct.includes('karaoke') || ct.includes('tribute') || ct.includes('ringtone') || ct.includes('8-bit')) {
        score -= 50;
      }
      if (ct.includes('slowed') && !titleLower.includes('slowed')) score -= 12;
      return score;
    };

    try {
      // 1. Try Apple iTunes Search API (official high-quality AAC previews)
      const itunesResp = await fetch(
        `https://itunes.apple.com/search?term=${encodeURIComponent(term)}&media=music&entity=song&limit=8`,
        { signal: AbortSignal.timeout(7000) }
      );
      if (itunesResp.ok) {
        const data = (await itunesResp.json()) as {
          results?: Array<{
            trackName?: string;
            artistName?: string;
            previewUrl?: string;
            artworkUrl100?: string;
          }>;
        };
        const candidates = (data.results || [])
          .filter((r) => typeof r.previewUrl === 'string' && isSafeAllowedUrl(r.previewUrl, ALLOWED_AUDIO_HOST_RE))
          .sort(
            (a, b) =>
              scoreCandidate(b.trackName || '', b.artistName || '') -
              scoreCandidate(a.trackName || '', a.artistName || '')
          );
        const best = candidates[0];
        if (best?.previewUrl && scoreCandidate(best.trackName || '', best.artistName || '') >= 15) {
          const safeArt =
            best.artworkUrl100 && isSafeAllowedUrl(best.artworkUrl100, ALLOWED_ARTWORK_HOST_RE)
              ? best.artworkUrl100.replace('100x100bb', '300x300bb')
              : '';
          setBoundedMusicCache(cacheKey, {
            previewUrl: best.previewUrl,
            artworkUrl: safeArt,
            matchedTitle: best.trackName || title,
            matchedArtist: best.artistName || artist,
            source: 'itunes',
            expiresAt: Date.now() + 1000 * 60 * 60 * 6,
          });
          res.json({
            found: true,
            streamUrl: `/api/music/stream?url=${encodeURIComponent(best.previewUrl)}`,
            artworkUrl: safeArt,
            matchedTitle: best.trackName || title,
            matchedArtist: best.artistName || artist,
            source: 'itunes',
          });
          return;
        }
      }
    } catch {
      // Fall through to Deezer
    }

    try {
      // 2. Fallback to Deezer Public Search API (great for Brazilian Phonk & viral edits!)
      const dzResp = await fetch(
        `https://api.deezer.com/search?q=${encodeURIComponent(term)}&limit=8`,
        { signal: AbortSignal.timeout(7000) }
      );
      if (dzResp.ok) {
        const data = (await dzResp.json()) as {
          data?: Array<{
            title?: string;
            artist?: { name?: string };
            preview?: string;
            album?: { cover_medium?: string };
          }>;
        };
        const candidates = (data.data || [])
          .filter((r) => typeof r.preview === 'string' && isSafeAllowedUrl(r.preview, ALLOWED_AUDIO_HOST_RE))
          .sort(
            (a, b) =>
              scoreCandidate(b.title || '', b.artist?.name || '') -
              scoreCandidate(a.title || '', a.artist?.name || '')
          );
        const best = candidates[0];
        if (best?.preview) {
          const safeArt =
            best.album?.cover_medium && isSafeAllowedUrl(best.album.cover_medium, ALLOWED_ARTWORK_HOST_RE)
              ? best.album.cover_medium
              : '';
          setBoundedMusicCache(cacheKey, {
            previewUrl: best.preview,
            artworkUrl: safeArt,
            matchedTitle: best.title || title,
            matchedArtist: best.artist?.name || artist,
            source: 'deezer',
            expiresAt: Date.now() + 1000 * 60 * 60 * 2,
          });
          res.json({
            found: true,
            streamUrl: `/api/music/stream?url=${encodeURIComponent(best.preview)}`,
            artworkUrl: safeArt,
            matchedTitle: best.title || title,
            matchedArtist: best.artist?.name || artist,
            source: 'deezer',
          });
          return;
        }
      }
    } catch {
      // Fall through to not found
    }

    res.json({ found: false });
  });

  app.get('/api/music/stream', async (req, res) => {
    const rawUrl = typeof req.query.url === 'string' ? req.query.url : '';
    const safeUrl = isSafeAllowedUrl(rawUrl, ALLOWED_AUDIO_HOST_RE);
    if (!safeUrl) {
      res.status(400).json({ error: 'Invalid or disallowed audio URL' });
      return;
    }

    try {
      const upstream = await fetch(safeUrl.toString(), {
        redirect: 'error',
        signal: AbortSignal.timeout(12000),
      });
      if (!upstream.ok) {
        res.status(502).json({ error: 'Audio upstream error' });
        return;
      }
      const contentType = upstream.headers.get('content-type') || 'audio/mp4';
      if (!contentType.startsWith('audio/') && !contentType.startsWith('application/octet-stream')) {
        res.status(415).json({ error: 'Unsupported media type' });
        return;
      }
      const contentLen = Number(upstream.headers.get('content-length') || '0');
      if (contentLen > 8 * 1024 * 1024) {
        res.status(413).json({ error: 'Audio stream exceeds size limit' });
        return;
      }
      const buf = Buffer.from(await upstream.arrayBuffer());
      if (buf.length > 8 * 1024 * 1024) {
        res.status(413).json({ error: 'Audio stream exceeds size limit' });
        return;
      }
      res.setHeader('Content-Type', contentType);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'public, max-age=3600');
      res.send(buf);
    } catch {
      res.status(502).json({ error: 'Unable to fetch audio preview' });
    }
  });

  // --- Server-Side Address Geocoder for yMax Flight Simulator ("Fly Over Your House") ---
  // Uses Google Maps Platform Geocoding REST API (server-side to avoid CORS and protect API keys)
  // Ref: https://developers.google.com/maps/documentation/geocoding/requests-geocoding?utm_campaign=gmp_mcp_codeassist_v1_aistudio
  app.get('/api/geocode', async (req, res) => {
    const rawQuery = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    if (rawQuery.length < 2 || rawQuery.length > 220) {
      res.status(400).json({ error: 'Please enter a valid street address, city, or landmark.' });
      return;
    }

    const gmapsKey =
      process.env.GOOGLE_MAPS_API_KEY?.trim() ||
      process.env.VITE_GOOGLE_MAPS_API_KEY?.trim() ||
      '';

    if (gmapsKey) {
      try {
        const url = `https://maps.googleapis.com/maps/api/geocode/json?address=${encodeURIComponent(
          rawQuery
        )}&key=${encodeURIComponent(gmapsKey)}`;
        const upstream = await fetch(url, { signal: AbortSignal.timeout(7000) });
        if (upstream.ok) {
          const data = (await upstream.json()) as {
            status?: string;
            results?: Array<{
              formatted_address?: string;
              geometry?: { location?: { lat?: number; lng?: number } };
            }>;
          };
          const first = data.results?.[0];
          const lat = first?.geometry?.location?.lat;
          const lon = first?.geometry?.location?.lng;
          if (
            data.status === 'OK' &&
            typeof lat === 'number' &&
            typeof lon === 'number' &&
            Number.isFinite(lat) &&
            Number.isFinite(lon)
          ) {
            res.json({
              found: true,
              lat,
              lon,
              displayName: first?.formatted_address || rawQuery,
              source: 'google_geocoding',
            });
            return;
          }
        }
      } catch {
        // Fall through to Nominatim fallback if Google Geocoding is unavailable
      }
    }

    // Reliable worldwide street-address fallback via OpenStreetMap Nominatim
    try {
      const nomUrl = `https://nominatim.openstreetmap.org/search?format=json&limit=1&addressdetails=0&q=${encodeURIComponent(
        rawQuery
      )}`;
      const upstream = await fetch(nomUrl, {
        headers: {
          'User-Agent': 'yMaxFlightSim/2.0 (flight-address-flyover)',
          Accept: 'application/json',
        },
        signal: AbortSignal.timeout(8000),
      });
      if (upstream.ok) {
        const items = (await upstream.json()) as Array<{
          lat?: string;
          lon?: string;
          display_name?: string;
        }>;
        const hit = items?.[0];
        const lat = hit ? Number(hit.lat) : NaN;
        const lon = hit ? Number(hit.lon) : NaN;
        if (Number.isFinite(lat) && Number.isFinite(lon)) {
          res.json({
            found: true,
            lat,
            lon,
            displayName: hit?.display_name || rawQuery,
            source: 'nominatim',
          });
          return;
        }
      }
    } catch {
      // ignore
    }

    res.status(404).json({
      found: false,
      error: 'Address not found. Try adding your city, state, or postal code.',
    });
  });

  // Serve Google Search Console & IndexNow verification files verbatim
  app.get('/googleb46faf2d2efd3c6d.html', (_req, res) => {
    res.type('text/html; charset=utf-8').send('google-site-verification: googleb46faf2d2efd3c6d.html');
  });
  app.get('/0911af63432f4f7bba143028d476a781.txt', (_req, res) => {
    res.type('text/plain; charset=utf-8').send('0911af63432f4f7bba143028d476a781');
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*all', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const PORT = Number(process.env.PORT) || 3000;
  server.listen(PORT, '0.0.0.0', () => {
    console.log(`ymAx flight server & multiplayer WebSocket hub running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
