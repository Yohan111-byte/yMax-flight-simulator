import { AircraftId } from '../types/flight';
import { AIRCRAFT_PROGRESSION_ORDER } from './worldData';

export const FREE_AIRCRAFT_IDS: AircraftId[] = ['c172'];

export const SPECIAL_UNLOCKABLE_AIRCRAFT_IDS: AircraftId[] = [
  'concorde',
  'a380',
  'atr72',
  'es30',
  'cyberfly',
];

export const ALL_FLEET_AIRCRAFT_IDS: AircraftId[] = [...AIRCRAFT_PROGRESSION_ORDER];

export interface DlcCodeEntry {
  code: string;
  aircraftId: AircraftId;
  aircraftName: string;
  description: string;
}

export const DLC_CODE_CATALOG: DlcCodeEntry[] = [
  {
    code: 'yMax362',
    aircraftId: 'concorde',
    aircraftName: 'Concorde',
    description: 'Supersonic Mach 2+ delta-wing airliner with Mach 2 sonic boom.',
  },
  {
    code: 'yMax318',
    aircraftId: 'a380',
    aircraftName: 'Airbus A380',
    description: 'Double-deck 4-engine widebody superjumbo.',
  },
  {
    code: 'yMax817',
    aircraftId: 'es30',
    aircraftName: 'Heart Aerospace ES-30',
    description: 'Compact all-electric regional aircraft with near-silent 4-motor propulsion.',
  },
  {
    code: 'yMax984',
    aircraftId: 'atr72',
    aircraftName: 'ATR 72',
    description: 'Regional twin-turboprop airliner with open engine cowling details.',
  },
  {
    code: 'yMaxCYBER',
    aircraftId: 'cyberfly',
    aircraftName: 'THE CYBERFLY (Limited Edition)',
    description: 'Winged stainless-steel Cybertruck that drives on runways and flies across the globe in Flight Sim!',
  },
];

export interface DlcRewardsState {
  unlockedAircraft: AircraftId[];
  redeemedCodes: string[];
  advancedModeUnlocked: boolean;
  ownerUnlocked: boolean;
}

const STORAGE_KEY = 'ymax_dlc_rewards_v1';

export function getDefaultDlcRewardsState(): DlcRewardsState {
  return {
    unlockedAircraft: [...FREE_AIRCRAFT_IDS],
    redeemedCodes: [],
    advancedModeUnlocked: false,
    ownerUnlocked: false,
  };
}

export function loadDlcRewardsState(): DlcRewardsState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return getDefaultDlcRewardsState();
    const parsed = JSON.parse(raw) as Partial<DlcRewardsState>;
    const validIds = new Set<AircraftId>(ALL_FLEET_AIRCRAFT_IDS);
    const unlockedSet = new Set<AircraftId>(FREE_AIRCRAFT_IDS);
    if (Array.isArray(parsed.unlockedAircraft)) {
      for (const id of parsed.unlockedAircraft) {
        if (validIds.has(id as AircraftId)) {
          unlockedSet.add(id as AircraftId);
        }
      }
    }
    const redeemedCodes = Array.isArray(parsed.redeemedCodes)
      ? parsed.redeemedCodes.filter((c): c is string => typeof c === 'string')
      : [];
    return {
      unlockedAircraft: Array.from(unlockedSet),
      redeemedCodes,
      advancedModeUnlocked: Boolean(parsed.advancedModeUnlocked),
      ownerUnlocked: Boolean(parsed.ownerUnlocked),
    };
  } catch {
    return getDefaultDlcRewardsState();
  }
}

export function saveDlcRewardsState(state: DlcRewardsState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
}

export function isAircraftUnlocked(
  aircraftId: AircraftId,
  state: DlcRewardsState
): boolean {
  if (FREE_AIRCRAFT_IDS.includes(aircraftId)) return true;
  if (state.ownerUnlocked) return true;
  return state.unlockedAircraft.includes(aircraftId);
}

export interface DlcRedeemResult {
  ok: boolean;
  duplicate?: boolean;
  message: string;
  unlockedAircraftId?: AircraftId;
  nextState: DlcRewardsState;
}

export function redeemDlcCode(
  rawInput: string,
  prevState: DlcRewardsState
): DlcRedeemResult {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return {
      ok: false,
      message: 'Please enter a DLC code.',
      nextState: prevState,
    };
  }

  const normalized = trimmed.toLowerCase();
  const match = DLC_CODE_CATALOG.find((entry) => entry.code.toLowerCase() === normalized);

  if (!match) {
    return {
      ok: false,
      message: `Invalid DLC code "${trimmed}". Check your code and try again.`,
      nextState: prevState,
    };
  }

  const alreadyRedeemed = prevState.redeemedCodes.some(
    (c) => c.toLowerCase() === match.code.toLowerCase()
  );
  const alreadyUnlocked = prevState.unlockedAircraft.includes(match.aircraftId);

  if (alreadyRedeemed || alreadyUnlocked) {
    return {
      ok: false,
      duplicate: true,
      message: `Code ${match.code} has already been redeemed — ${match.aircraftName} is already unlocked.`,
      unlockedAircraftId: match.aircraftId,
      nextState: prevState,
    };
  }

  const nextState: DlcRewardsState = {
    ...prevState,
    unlockedAircraft: Array.from(new Set([...prevState.unlockedAircraft, match.aircraftId])),
    redeemedCodes: Array.from(new Set([...prevState.redeemedCodes, match.code])),
  };
  saveDlcRewardsState(nextState);

  return {
    ok: true,
    message: `Success! ${match.aircraftName} unlocked permanently (${match.code}).`,
    unlockedAircraftId: match.aircraftId,
    nextState,
  };
}

/**
 * Owner Instant-Unlock Shortcut (Ctrl+Alt+1 inside the DLC Code box):
 * Unlocks all special-access aircraft, Advanced Mode, and rewards permanently without password.
 */
export function unlockAllOwnerAccess(prevState: DlcRewardsState): DlcRedeemResult {
  const nextState: DlcRewardsState = {
    unlockedAircraft: [...ALL_FLEET_AIRCRAFT_IDS],
    redeemedCodes: Array.from(
      new Set([
        ...prevState.redeemedCodes,
        ...DLC_CODE_CATALOG.map((entry) => entry.code),
      ])
    ),
    advancedModeUnlocked: true,
    ownerUnlocked: true,
  };
  saveDlcRewardsState(nextState);

  return {
    ok: true,
    message: `Owner Special Access Unlocked: All ${ALL_FLEET_AIRCRAFT_IDS.length} Aircraft, DLC Rewards & Advanced Mode are now active!`,
    nextState,
  };
}
