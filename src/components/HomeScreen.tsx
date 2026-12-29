import React, { useRef, useState } from 'react';
import {
  Award,
  Briefcase,
  Building2,
  Coins,
  Compass,
  Crown,
  Gauge,
  Home,
  KeyRound,
  LayoutGrid,
  Lock,
  LogIn,
  LogOut,
  MapPin,
  Moon,
  Navigation,
  Palette,
  Plane,
  Play,
  Radio,
  Search,
  Settings,
  ShoppingBag,
  Sparkles,
  Sun,
  Target,
  Ticket,
  Trophy,
  Unlock,
  User,
  UserCheck,
  Users,
  Warehouse,
} from 'lucide-react';
import {
  AircraftId,
  AirportData,
  LiveryId,
  PilotFlightMode,
  PilotProgressionState,
  PlayerRole,
  StaffJob,
} from '../types/flight';
import { AIRCRAFT_FLEET, AIRCRAFT_PROGRESSION_ORDER } from '../data/worldData';
import { WORLD_AIRPORTS } from '../data/airports';
import { LIVERIES, LIVERY_LIST } from '../data/liveries';
import { DlcRewardsState, isAircraftUnlocked } from '../data/dlcRewards';
import { getLevelInfoForXp } from '../data/progression';
import { ProgressionHubTab } from './ProgressionHubModal';
import { ClipWingMascot } from './SimClippyBot';

interface SignedInUser {
  id: string;
  username: string;
  callsign: string;
  signedIn: boolean;
}

interface DlcFeedbackMessage {
  type: 'success' | 'error' | 'info';
  text: string;
}

interface HomeScreenProps {
  role: PlayerRole;
  pilotFlightMode: PilotFlightMode;
  staffJob: StaffJob;
  aircraftId: AircraftId;
  liveryId: LiveryId;
  dlcState: DlcRewardsState;
  progression: PilotProgressionState;
  dlcFeedback: DlcFeedbackMessage | null;
  selectedAirport: AirportData;
  destinationAirport: AirportData | null;
  onlinePilotsCount: number;
  signedInUser: SignedInUser | null;
  authError: string | null;
  showClippy: boolean;
  onSelectRole: (role: PlayerRole) => void;
  onSelectPilotFlightMode: (mode: PilotFlightMode) => void;
  onSelectStaffJob: (job: StaffJob) => void;
  onSelectAircraft: (id: AircraftId) => void;
  onSelectLivery: (id: LiveryId) => void;
  onSelectAirport: (airport: AirportData) => void;
  onSelectDestination: (airport: AirportData | null) => void;
  onRedeemDlcCode: (code: string) => void;
  onOwnerUnlockAll: () => void;
  onDismissDlcFeedback: () => void;
  onOpenRewards: () => void;
  onOpenProgressionHub: (tab: ProgressionHubTab) => void;
  onSignIn: (username: string, callsign: string) => Promise<void>;
  onSignOut: () => Promise<void>;
  onStartFlying: () => void;
  onOpenTour: () => void;
  onOpenHub: () => void;
  onOpenSettings: () => void;
  onToggleClippy: () => void;
  onStartFlightTraining?: () => void;
  onFlyOverAddress?: (lat: number, lon: number, displayName: string) => void;
  onOpenPortal?: () => void;
  onOpenFirebaseAuth?: () => void;
  firebaseUser?: { displayName?: string | null; email?: string | null } | null;
  themeMode?: 'light' | 'dark';
  onToggleThemeMode?: () => void;
}

interface KeyFeatureItem {
  title: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
}

const SIM_KEY_FEATURES: KeyFeatureItem[] = [
  {
    title: '13 Aircraft (incl. THE CYBERFLY) & Ring Training',
    description:
      'Start free and unlock 13 planes including Limited Edition THE CYBERFLY, plus fly Ring & Obstacle Training courses over Google Earth 3D to earn cash and XP!',
    icon: Crown,
  },
  {
    title: 'Upgraded 35-Gate Airport & Diverse Fleet',
    description:
      'Free Passenger & Flight Attendant modes feature real multi-part aircraft across all 12 models with airline tail emblem logos, ATC radar, ground vehicles & smooth landings.',
    icon: Building2,
  },
  {
    title: 'Emergency Road & Local Airport Landings',
    description:
      'Touch down smoothly on any straight clear flat road OR uncharted local airport not on the map — accepted cleanly with full landing scoring, Money & XP!',
    icon: Gauge,
  },
  {
    title: 'Concorde SHIFT Turbo (1,000,000 KT)',
    description:
      'Hold SHIFT (or touch TURBO) exclusively on Concorde to blast past Mach 2 sonic boom all the way to 1,000,000 knots with plasma afterburners and zero camera glitches.',
    icon: Sparkles,
  },
  {
    title: '3D Hangar, Paint Shop & Comparison',
    description:
      'Orbit & zoom any aircraft in Exterior, Cockpit, or bespoke Cabin Interior views, compare stats side-by-side, and paint custom colors & registrations live.',
    icon: Palette,
  },
  {
    title: 'Google Earth 3D, Multiplayer & ClipWing AI',
    description:
      'Photorealistic Google Earth 3D world, authentic server leaderboards, VHF ATC radio, live multiplayer airspace, and on-demand ClipWing flight help.',
    icon: Radio,
  },
];

const KeyFeaturesShowcase: React.FC<{
  selectedAirport: AirportData;
  destinationAirport: AirportData | null;
}> = ({ selectedAirport, destinationAirport }) => {
  return (
    <section
      aria-label="Simulator Key Features"
      className="w-full max-w-[660px] flex flex-col gap-5"
    >
      <div className="space-y-2">
        <div className="font-mono-num text-[11px] font-semibold uppercase tracking-[0.16em] text-[#3b82b6] dark:text-[#5fa4dc]">
          yMax flight simulator · Architectural Edition
        </div>
        <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#1e242a] dark:text-white [text-wrap:balance]">
          Commercial Aviation, Terminal to Touchdown
        </h2>
        <p className="text-xs sm:text-sm text-[#53606c] dark:text-[#8f9eae] leading-relaxed">
          {destinationAirport
            ? `Route locked: ${selectedAirport.icao} (${selectedAirport.city}) to ${destinationAirport.icao} (${destinationAirport.city}).`
            : `Ready at ${selectedAirport.icao} · ${selectedAirport.name}.`}
        </p>
      </div>

      {/* 4-Column Tabular Spec Proof Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 border-y border-[#b8c3cd] dark:border-[#273342] py-3.5 gap-y-3 sm:gap-y-0 sm:divide-x sm:divide-[#b8c3cd] sm:dark:divide-[#273342]">
        <div className="sm:pr-4">
          <div className="font-mono-num text-lg font-bold text-[#1e242a] dark:text-white tabular-nums">63</div>
          <div className="text-[11px] text-[#53606c] dark:text-[#8f9eae]">Unique 3D Aircraft</div>
        </div>
        <div className="sm:px-4">
          <div className="font-mono-num text-lg font-bold text-[#3b82b6] dark:text-[#5fa4dc] tabular-nums">50 LVL</div>
          <div className="text-[11px] text-[#53606c] dark:text-[#8f9eae]">Pilot XP Career</div>
        </div>
        <div className="sm:px-4">
          <div className="font-mono-num text-lg font-bold text-[#1e242a] dark:text-white tabular-nums">35</div>
          <div className="text-[11px] text-[#53606c] dark:text-[#8f9eae]">Airport Gates</div>
        </div>
        <div className="sm:pl-4">
          <div className="font-mono-num text-lg font-bold text-[#3b82b6] dark:text-[#5fa4dc] tabular-nums">22</div>
          <div className="text-[11px] text-[#53606c] dark:text-[#8f9eae]">Airline Tail Logos</div>
        </div>
      </div>

      {/* 2x3 Feature Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {SIM_KEY_FEATURES.map((feat) => {
          const Icon = feat.icon;
          return (
            <div key={feat.title} className="ymx-card p-4 flex flex-col gap-2">
              <div className="flex items-center gap-2.5">
                <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-[#e2edf6] dark:bg-[#172d42] text-[#3b82b6] dark:text-[#5fa4dc]">
                  <Icon className="w-3.5 h-3.5" />
                </div>
                <h3 className="font-display text-xs sm:text-sm font-bold text-[#1e242a] dark:text-white leading-snug">
                  {feat.title}
                </h3>
              </div>
              <p className="text-xs text-[#53606c] dark:text-[#8f9eae] leading-relaxed">{feat.description}</p>
            </div>
          );
        })}
      </div>

      {/* Compact Flight Controls Quick Reference */}
      <div className="ymx-well px-4 py-3">
        <div className="text-[11px] font-bold text-[#1e242a] dark:text-[#eff3f7] mb-1.5">
          Flight Deck &amp; Terminal Controls
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono-num text-[11px] text-[#53606c] dark:text-[#8f9eae] tabular-nums">
          <span>
            <strong className="text-[#1e242a] dark:text-white">W/S</strong> Pitch
          </span>
          <span aria-hidden="true">·</span>
          <span>
            <strong className="text-[#1e242a] dark:text-white">A/D</strong> Roll
          </span>
          <span aria-hidden="true">·</span>
          <span>
            <strong className="text-[#1e242a] dark:text-white">Q/E</strong> Throttle
          </span>
          <span aria-hidden="true">·</span>
          <span>
            <strong className="text-[#1e242a] dark:text-white">←/→</strong> Rudder
          </span>
          <span aria-hidden="true">·</span>
          <span>
            <strong className="text-[#3b82b6] dark:text-[#5fa4dc]">SPACE</strong> Brake
          </span>
          <span aria-hidden="true">·</span>
          <span>
            <strong className="text-[#1e242a] dark:text-white">J</strong> Jetway
          </span>
          <span aria-hidden="true">·</span>
          <span>
            <strong className="text-[#1e242a] dark:text-white">G</strong> Gear
          </span>
          <span aria-hidden="true">·</span>
          <span>
            <strong className="text-[#1e242a] dark:text-white">F</strong> Flaps
          </span>
        </div>
      </div>
    </section>
  );
};

const FlyOverHouseBox: React.FC<{
  onFlyOverAddress: (lat: number, lon: number, displayName: string) => void;
}> = ({ onFlyOverAddress }) => {
  const [address, setAddress] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = address.trim();
    if (q.length < 2) {
      setError('Enter your street address, city, or landmark.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/geocode?q=${encodeURIComponent(q)}`);
      const data = (await res.json()) as {
        found?: boolean;
        lat?: number;
        lon?: number;
        displayName?: string;
        error?: string;
      };
      if (!res.ok || !data.found || typeof data.lat !== 'number' || typeof data.lon !== 'number') {
        setError(data.error || 'Address not found. Try adding your city or ZIP code.');
        return;
      }
      onFlyOverAddress(data.lat, data.lon, data.displayName || q);
    } catch {
      setError('Could not reach address search. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <form
      onSubmit={(e) => void handleSubmit(e)}
      className="ymx-well p-2.5 space-y-1.5"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 text-[10px] font-mono-num uppercase tracking-wider text-[#3b82b6] dark:text-[#5fa4dc] font-bold">
          <Home className="w-3.5 h-3.5" />
          Fly Over Your House (3D Map)
        </span>
      </div>
      <div className="flex items-center gap-1.5">
        <input
          type="text"
          value={address}
          onChange={(e) => {
            setAddress(e.target.value);
            if (error) setError(null);
          }}
          placeholder="Enter any address (e.g. 400 Broad St, Seattle)..."
          className="ymx-input flex-1 min-w-0 px-2.5 py-1.5 text-xs"
        />
        <button
          type="submit"
          disabled={loading}
          className="ymx-btn-accent shrink-0 inline-flex items-center gap-1 disabled:opacity-60 px-3 py-1.5 text-xs"
        >
          <Search className="w-3.5 h-3.5" />
          <span>{loading ? 'Finding...' : 'Fly Over'}</span>
        </button>
      </div>
      {error && <div className="text-[11px] text-[#b4233c] dark:text-rose-300 font-medium">{error}</div>}
    </form>
  );
};

export const HomeScreen: React.FC<HomeScreenProps> = ({
  role,
  pilotFlightMode,
  staffJob,
  aircraftId,
  liveryId,
  dlcState,
  progression,
  dlcFeedback,
  selectedAirport,
  destinationAirport,
  onlinePilotsCount,
  signedInUser,
  authError,
  showClippy,
  onSelectRole,
  onSelectPilotFlightMode,
  onSelectStaffJob,
  onSelectAircraft,
  onSelectLivery,
  onSelectAirport,
  onSelectDestination,
  onRedeemDlcCode,
  onOwnerUnlockAll,
  onDismissDlcFeedback,
  onOpenRewards,
  onOpenProgressionHub,
  onSignIn,
  onSignOut,
  onStartFlying,
  onOpenTour,
  onOpenHub,
  onOpenSettings,
  onToggleClippy,
  onStartFlightTraining,
  onFlyOverAddress,
  onOpenPortal,
  onOpenFirebaseAuth,
  firebaseUser,
  themeMode = 'dark',
  onToggleThemeMode,
}) => {
  const activeLivery = LIVERIES[liveryId] || LIVERIES['southeast-air'];
  const levelInfo = getLevelInfoForXp(progression.xp);
  const headerCtaLabel =
    role === 'pilot'
      ? pilotFlightMode === 'passenger'
        ? 'Launch Airline Flight'
        : 'Launch Cockpit'
      : 'Enter Terminal';
  const primaryCtaLabel =
    role === 'pilot'
      ? pilotFlightMode === 'passenger'
        ? `Runway Departure · ${activeLivery.airline} (${selectedAirport.icao})`
        : `Fly ${activeLivery.airline} from ${selectedAirport.icao} Runway`
      : role === 'passenger'
      ? `Enter ${selectedAirport.icao} International Terminal`
      : `Enter ${selectedAirport.icao} Terminal (${
          staffJob === 'checkin'
            ? 'Check-In'
            : staffJob === 'gate'
            ? 'Boarding Desk'
            : staffJob === 'baggage'
            ? 'Baggage'
            : 'Operations'
        })`;

  const [showSignInBox, setShowSignInBox] = useState(false);
  const [usernameInput, setUsernameInput] = useState('');
  const [callsignInput, setCallsignInput] = useState('YMX738');
  const [signingIn, setSigningIn] = useState(false);
  const [dlcCodeInput, setDlcCodeInput] = useState('');
  const dlcInputRef = useRef<HTMLInputElement | null>(null);

  const handleDlcSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onRedeemDlcCode(dlcCodeInput);
    setDlcCodeInput('');
  };

  const handleDlcKeyDown = (_e: React.KeyboardEvent<HTMLInputElement>) => {
    // Leaked unlock shortcuts intentionally removed
  };

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!usernameInput.trim()) return;
    setSigningIn(true);
    try {
      await onSignIn(usernameInput.trim(), callsignInput.trim());
      setShowSignInBox(false);
    } finally {
      setSigningIn(false);
    }
  };

  return (
    <div className="fixed inset-0 z-30 flex flex-col bg-[#d9dfe5] dark:bg-[#0d131a] text-[#1e242a] dark:text-[#eff3f7] overflow-y-auto">
      {/* Top Architectural Bar */}
      <header className="relative w-full border-b border-[#b8c3cd] dark:border-[#273342] bg-[#edf1f4] dark:bg-[#101720] px-4 sm:px-6 py-3">
        <div className="mx-auto max-w-7xl flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 shrink-0">
            <div className="flex h-8 w-8 items-center justify-center rounded-md bg-[#222930] dark:bg-[#4e93c9] text-white dark:text-[#08131e]">
              <Plane className="w-4 h-4" />
            </div>
            <div>
              <div className="font-display text-base font-bold tracking-tight text-[#1e242a] dark:text-white leading-none">
                yMax flight
              </div>
              <div className="font-mono-num text-[10px] text-[#3b82b6] dark:text-[#5fa4dc] tracking-wider mt-0.5">
                WORLDWIDE 3D FLIGHT SIM
              </div>
            </div>
          </div>

          <nav className="hidden xl:flex items-center gap-5 text-xs font-semibold text-[#53606c] dark:text-[#8f9eae]">
            <button
              onClick={onOpenRewards}
              className="flex items-center gap-1.5 hover:text-[#3b82b6] dark:hover:text-[#5fa4dc] transition-colors whitespace-nowrap cursor-pointer"
            >
              <Award className="w-3.5 h-3.5" />
              <span>Rewards</span>
            </button>
            <button
              onClick={onOpenTour}
              className="flex items-center gap-1.5 hover:text-[#3b82b6] dark:hover:text-[#5fa4dc] transition-colors whitespace-nowrap cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Tour</span>
            </button>
            <button
              onClick={onOpenSettings}
              className="flex items-center gap-1.5 hover:text-[#3b82b6] dark:hover:text-[#5fa4dc] transition-colors whitespace-nowrap cursor-pointer"
            >
              <Settings className="w-3.5 h-3.5" />
              <span>Settings</span>
            </button>
            <button
              onClick={onOpenHub}
              className="hover:text-[#3b82b6] dark:hover:text-[#5fa4dc] transition-colors whitespace-nowrap cursor-pointer"
            >
              Flight Hub
            </button>
            <span className="flex items-center gap-1.5 font-mono-num text-[#1e242a] dark:text-[#eff3f7] whitespace-nowrap">
              <Users className="w-3.5 h-3.5 text-[#3b82b6] dark:text-[#5fa4dc]" />
              {onlinePilotsCount} Live
            </span>
          </nav>

          {/* DLC Code Box + Training + Portal + Theme */}
          <div className="flex flex-wrap items-center gap-2">
            <form
              onSubmit={handleDlcSubmit}
              className="ymx-input flex items-center gap-1.5 px-2 py-1"
            >
              <KeyRound className="w-3.5 h-3.5 text-[#3b82b6] dark:text-[#5fa4dc] shrink-0" />
              <label htmlFor="home-dlc-code-input" className="sr-only">
                Enter DLC Code
              </label>
              <input
                ref={dlcInputRef}
                id="home-dlc-code-input"
                type="text"
                value={dlcCodeInput}
                onChange={(e) => setDlcCodeInput(e.target.value)}
                onKeyDown={handleDlcKeyDown}
                placeholder="DLC Code"
                aria-label="Enter DLC Code"
                autoComplete="off"
                className="w-24 sm:w-28 bg-transparent text-xs font-mono-num text-[#1e242a] dark:text-white placeholder:text-[#73808c] focus:outline-none"
              />
              <button
                type="submit"
                className="ymx-btn-primary px-2.5 py-1 text-[11px] whitespace-nowrap"
              >
                Redeem
              </button>
            </form>

            {onStartFlightTraining && (
              <button
                onClick={onStartFlightTraining}
                className="ymx-btn-secondary flex items-center gap-1.5 px-3 py-1.5 text-xs whitespace-nowrap"
                title="Fly through glowing aerial rings & dodge obstacles to earn money!"
              >
                <Sparkles className="w-3.5 h-3.5 text-[#3b82b6] dark:text-[#5fa4dc]" />
                <span>Ring Training</span>
              </button>
            )}

            {onOpenPortal && (
              <button
                onClick={onOpenPortal}
                className="ymx-btn-secondary flex items-center gap-1.5 px-3 py-1.5 text-xs whitespace-nowrap"
                title="Switch between MAGLEV and yMax flight"
              >
                <LayoutGrid className="w-3.5 h-3.5 text-[#3b82b6] dark:text-[#5fa4dc]" />
                <span>Portal</span>
              </button>
            )}

            {onToggleThemeMode && (
              <button
                type="button"
                onClick={onToggleThemeMode}
                className="ymx-btn-secondary flex items-center gap-1.5 px-2.5 py-1.5 text-xs"
                title={themeMode === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
              >
                {themeMode === 'dark' ? (
                  <Sun className="w-3.5 h-3.5 text-[#5fa4dc]" />
                ) : (
                  <Moon className="w-3.5 h-3.5 text-[#3b82b6]" />
                )}
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={onOpenRewards}
              className="xl:hidden ymx-btn-secondary flex items-center gap-1 px-2.5 py-1.5 text-xs whitespace-nowrap"
              title="yMax Rewards"
            >
              <Award className="w-3.5 h-3.5 text-[#3b82b6]" />
              <span className="hidden sm:inline">Rewards</span>
            </button>

            <button
              onClick={onToggleClippy}
              className={`flex items-center gap-1.5 px-2.5 py-1.5 text-xs whitespace-nowrap ${
                showClippy ? 'ymx-btn-accent' : 'ymx-btn-secondary'
              }`}
              title="Ask ClipWing — Sim Helper"
            >
              <ClipWingMascot size={16} />
              <span className="hidden sm:inline">Sim AI</span>
            </button>

            {onOpenFirebaseAuth ? (
              <button
                onClick={onOpenFirebaseAuth}
                className="ymx-btn-secondary flex items-center gap-1.5 px-2.5 py-1.5 text-xs whitespace-nowrap"
                title="Cloud Account & Saved Flight Levels"
              >
                <UserCheck className="w-3.5 h-3.5 text-[#3b82b6] dark:text-[#5fa4dc]" />
                <span className="max-w-[110px] truncate">
                  {firebaseUser ? firebaseUser.displayName || 'Cloud Saved' : 'Cloud Sign In'}
                </span>
              </button>
            ) : signedInUser ? (
              <div className="ymx-well flex items-center gap-2 px-3 py-1.5 text-xs">
                <UserCheck className="w-3.5 h-3.5 text-[#3b82b6]" />
                <span className="font-bold">{signedInUser.username}</span>
                <span className="font-mono-num text-[10px] text-[#53606c] dark:text-[#8f9eae]">
                  [{signedInUser.callsign}]
                </span>
                <button
                  onClick={onSignOut}
                  className="ml-1 text-[#53606c] hover:text-[#b4233c] cursor-pointer"
                  title="Sign Out"
                >
                  <LogOut className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <button
                onClick={() => setShowSignInBox((v) => !v)}
                className="ymx-btn-secondary flex items-center gap-1.5 px-2.5 py-1.5 text-xs whitespace-nowrap"
              >
                <LogIn className="w-3.5 h-3.5 text-[#3b82b6]" />
                <span className="hidden sm:inline">Sign In</span>
              </button>
            )}

            <button
              onClick={onStartFlying}
              className="ymx-btn-primary flex items-center gap-1.5 px-3.5 py-1.5 text-xs whitespace-nowrap"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>{headerCtaLabel}</span>
            </button>
          </div>
        </div>

        {/* Career Navigation & Balance Strip */}
        <div className="mx-auto max-w-7xl mt-2.5 pt-2.5 border-t border-[#c4ced7] dark:border-[#24303e] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
            {(
              [
                ['shop', 'Shop', ShoppingBag],
                ['hangar', 'Hangar', Warehouse],
                ['customize', 'Customize', Palette],
                ['level', 'Pilot Level', Crown],
                ['missions', 'Missions', Target],
                ['achievements', 'Achievements', Award],
                ['profile', 'Profile', User],
                ['leaderboards', 'Leaderboards', Trophy],
              ] as Array<[ProgressionHubTab, string, React.ElementType]>
            ).map(([tId, label, Icon]) => (
              <button
                key={tId}
                type="button"
                onClick={() => onOpenProgressionHub(tId)}
                className="ymx-btn-secondary inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] whitespace-nowrap"
              >
                <Icon className="w-3 h-3 text-[#3b82b6] dark:text-[#5fa4dc]" />
                <span>{label}</span>
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onOpenProgressionHub('shop')}
              className="ymx-btn-secondary flex items-center gap-1.5 px-2.5 py-1 font-mono-num text-xs font-bold tabular-nums"
              title="Pilot Balance — Open Aircraft Shop"
            >
              <Coins className="w-3.5 h-3.5 text-[#3b82b6] dark:text-[#5fa4dc]" />
              <span>${progression.money.toLocaleString()}</span>
            </button>
            <button
              type="button"
              onClick={() => onOpenProgressionHub('level')}
              className="ymx-btn-secondary flex items-center gap-2 px-2.5 py-1 font-mono-num text-[11px] font-bold"
              title={`${levelInfo.rank} · ${progression.xp.toLocaleString()} XP`}
            >
              <span>
                LVL {levelInfo.level} · {levelInfo.rank}
              </span>
              <span className="hidden sm:inline-block w-14 h-1.5 rounded-sm bg-[#cdd5dc] dark:bg-[#24303e] overflow-hidden">
                <span
                  className="block h-full bg-[#3b82b6]"
                  style={{ width: `${Math.round(levelInfo.progressFraction * 100)}%` }}
                />
              </span>
            </button>
          </div>
        </div>

        {/* DLC Redemption Feedback Banner */}
        {dlcFeedback && (
          <div className="mx-auto max-w-7xl mt-2">
            <div
              className={`ymx-card flex items-center justify-between gap-3 px-3 py-1.5 text-xs font-semibold ${
                dlcFeedback.type === 'success'
                  ? 'border-[#3b82b6] text-[#1c4c70] dark:text-[#cfe6f8]'
                  : dlcFeedback.type === 'error'
                  ? 'border-[#dca6b0] text-[#b4233c] dark:text-rose-300'
                  : 'border-[#b89b6e] text-[#7a5216] dark:text-amber-200'
              }`}
            >
              <span>{dlcFeedback.text}</span>
              <button
                type="button"
                onClick={onDismissDlcFeedback}
                className="text-[11px] font-bold underline opacity-80 hover:opacity-100 cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          </div>
        )}
      </header>

      {/* Main Two-Column Launch Layout */}
      <div className="mx-auto flex w-full max-w-7xl flex-1 flex-col lg:flex-row items-center justify-between gap-8 px-5 sm:px-8 py-5 lg:py-7">
        {/* Left Column: Headline, Fleet Selector, Liveries, Route & Launch CTA */}
        <div className="w-full lg:w-[490px] shrink-0 flex flex-col gap-4">
          <div>
            <h1 className="font-display text-4xl sm:text-5xl font-bold tracking-tight leading-[1.02] text-[#1e242a] dark:text-white">
              Fly the real <span className="text-[#3b82b6] dark:text-[#5fa4dc]">Earth.</span>
            </h1>
            <p className="mt-2.5 text-sm text-[#53606c] dark:text-[#8f9eae] leading-relaxed max-w-md">
              Satellite airports, spinning turbofans, reworked interiors, and the complete yMaxAir fleet.
            </p>
          </div>

          {showSignInBox && !signedInUser && (
            <form onSubmit={handleAuthSubmit} className="ymx-card p-3.5 space-y-2.5">
              <div className="flex items-center justify-between text-xs font-bold text-[#3b82b6] dark:text-[#5fa4dc]">
                <span>Sign In to yMaxAir Pilot Network</span>
                <button
                  type="button"
                  onClick={() => setShowSignInBox(false)}
                  className="text-[#53606c] hover:text-[#1e242a] dark:hover:text-white text-[11px] cursor-pointer"
                >
                  Cancel
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={24}
                  value={usernameInput}
                  onChange={(e) => setUsernameInput(e.target.value)}
                  placeholder="Pilot Username"
                  className="ymx-input px-3 py-2 text-xs"
                />
                <input
                  type="text"
                  maxLength={10}
                  value={callsignInput}
                  onChange={(e) => setCallsignInput(e.target.value.toUpperCase())}
                  placeholder="Callsign (YMX738)"
                  className="ymx-input px-3 py-2 font-mono-num text-xs"
                />
              </div>
              {authError && (
                <div className="text-[11px] text-[#b4233c] dark:text-rose-300 font-medium">{authError}</div>
              )}
              <button
                type="submit"
                disabled={signingIn}
                className="ymx-btn-primary w-full py-2 text-xs disabled:opacity-50"
              >
                {signingIn ? 'Signing In...' : 'Sign In & Join Airspace'}
              </button>
            </form>
          )}

          {/* Launch Deck Card */}
          <div
            data-tour="home-launch-deck"
            className="ymx-card p-4 space-y-3.5"
          >
            {/* Step 1: Choose Player Role */}
            <div data-tour="home-roles" className="space-y-2">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-[11px] font-mono-num uppercase tracking-wider text-[#53606c] dark:text-[#8f9eae]">
                  <span className="font-bold text-[#3b82b6] dark:text-[#5fa4dc]">01</span>
                  <span>Choose Your Role</span>
                </div>
                <span className="font-mono-num text-[10px] font-bold text-[#3b82b6] dark:text-[#5fa4dc]">
                  LIVE SYNC
                </span>
              </div>

              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    ['pilot', 'Pilot', 'Runway flight deck', Plane],
                    ['passenger', 'Passenger', 'Terminal & cabin', Ticket],
                    ['staff', 'Staff', 'Terminal & PA ops', Briefcase],
                  ] as const
                ).map(([rId, label, sub, Icon]) => {
                  const active = role === rId;
                  return (
                    <button
                      key={rId}
                      type="button"
                      onClick={() => onSelectRole(rId)}
                      className={`flex flex-col items-start rounded-md border px-2.5 py-2 text-left cursor-pointer ${
                        active
                          ? 'border-[#222930] dark:border-[#5fa4dc] bg-[#222930] dark:bg-[#4e93c9] text-white dark:text-[#08131e]'
                          : 'border-[#b8c3cd] dark:border-[#273342] bg-[#edf1f4] dark:bg-[#101720] text-[#1e242a] dark:text-[#eff3f7] hover:border-[#3b82b6]'
                      }`}
                    >
                      <div className="flex items-center gap-1.5">
                        <Icon className={`w-3.5 h-3.5 ${active ? '' : 'text-[#3b82b6] dark:text-[#5fa4dc]'}`} />
                        <span className="font-display text-xs font-bold">{label}</span>
                      </div>
                      <span
                        className={`text-[10px] mt-0.5 leading-tight ${
                          active ? 'opacity-85' : 'text-[#53606c] dark:text-[#8f9eae]'
                        }`}
                      >
                        {sub}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Pilot Sub-Mode */}
              {role === 'pilot' && (
                <div className="ymx-well grid grid-cols-2 gap-1 p-1">
                  <button
                    type="button"
                    onClick={() => onSelectPilotFlightMode('free')}
                    className={`rounded-sm px-2.5 py-1.5 text-left cursor-pointer ${
                      pilotFlightMode === 'free'
                        ? 'bg-[#222930] dark:bg-[#4e93c9] text-white dark:text-[#08131e]'
                        : 'text-[#53606c] dark:text-[#8f9eae] hover:text-[#1e242a] dark:hover:text-white'
                    }`}
                  >
                    <div className="text-[11px] font-bold">Free Flight</div>
                    <div className="text-[9px] opacity-80">Runway takeoff worldwide</div>
                  </button>
                  <button
                    type="button"
                    onClick={() => onSelectPilotFlightMode('passenger')}
                    className={`rounded-sm px-2.5 py-1.5 text-left cursor-pointer ${
                      pilotFlightMode === 'passenger'
                        ? 'bg-[#3b82b6] text-white'
                        : 'text-[#53606c] dark:text-[#8f9eae] hover:text-[#1e242a] dark:hover:text-white'
                    }`}
                  >
                    <div className="text-[11px] font-bold">Airline Service</div>
                    <div className="text-[9px] opacity-80">Gates, jetways &amp; cabin PA</div>
                  </button>
                </div>
              )}

              {/* Airport Staff Duty Selector */}
              {role === 'staff' && (
                <div className="ymx-well grid grid-cols-4 gap-1 p-1">
                  {(
                    [
                      ['checkin', 'Check-In'],
                      ['gate', 'Boarding'],
                      ['baggage', 'Baggage'],
                      ['ground', 'Ops'],
                    ] as Array<[StaffJob, string]>
                  ).map(([jId, label]) => (
                    <button
                      key={jId}
                      type="button"
                      onClick={() => onSelectStaffJob(jId)}
                      className={`rounded-sm px-1.5 py-1.5 text-[10px] font-bold cursor-pointer ${
                        staffJob === jId
                          ? 'bg-[#222930] dark:bg-[#4e93c9] text-white dark:text-[#08131e]'
                          : 'text-[#53606c] dark:text-[#8f9eae] hover:text-[#1e242a] dark:hover:text-white'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              )}

              {role === 'passenger' && (
                <div className="ymx-well px-3 py-2 text-[11px] text-[#394450] dark:text-[#cbd5df] leading-snug">
                  Spawn inside <span className="font-bold text-[#1e242a] dark:text-white">{selectedAirport.icao} International Terminal</span>: explore check-in, security &amp; lounge, listen for boarding, press <span className="font-mono-num font-bold text-[#3b82b6] dark:text-[#5fa4dc]">[E]</span> to board the cabin, and fly.
                </div>
              )}
            </div>

            {/* Step 2: Select Aircraft */}
            {role === 'pilot' && (
              <div className="border-t border-[#c4ced7] dark:border-[#24303e] pt-3">
                <div className="flex items-center justify-between gap-2 text-[11px] font-mono-num uppercase tracking-wider text-[#53606c] dark:text-[#8f9eae] mb-2">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-[#3b82b6] dark:text-[#5fa4dc]">02</span>
                    <span>
                      Aircraft ({progression.ownedAircraft.length}/{AIRCRAFT_PROGRESSION_ORDER.length})
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onOpenProgressionHub('shop')}
                    className="text-[10px] font-bold text-[#3b82b6] dark:text-[#5fa4dc] hover:underline cursor-pointer"
                  >
                    Open Shop →
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-1.5 max-h-52 overflow-y-auto pr-1">
                  {AIRCRAFT_PROGRESSION_ORDER.map((id) => {
                    const ac = AIRCRAFT_FLEET[id];
                    const owned =
                      progression.ownedAircraft.includes(ac.id) ||
                      isAircraftUnlocked(ac.id, dlcState);
                    const active = aircraftId === ac.id && owned;
                    return (
                      <button
                        key={ac.id}
                        type="button"
                        onClick={() => {
                          if (!owned) {
                            onOpenProgressionHub('shop');
                            return;
                          }
                          onSelectAircraft(ac.id);
                        }}
                        className={`w-full flex flex-col justify-between rounded-md border px-2.5 py-2 text-left cursor-pointer ${
                          active
                            ? 'border-[#3b82b6] dark:border-[#5fa4dc] bg-[#e2edf6] dark:bg-[#172d42]'
                            : owned
                            ? 'border-[#b8c3cd] dark:border-[#273342] bg-[#edf1f4] dark:bg-[#101720] hover:border-[#3b82b6]'
                            : 'border-[#c8d1d9] dark:border-[#222d3a] bg-[#e5eaef] dark:bg-[#0e141c] opacity-75 hover:border-[#3b82b6]'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-1">
                          <span className="font-display text-[11px] font-bold text-[#1e242a] dark:text-white leading-tight">
                            {ac.shortName}
                          </span>
                          {owned ? (
                            <span className="inline-flex items-center gap-0.5 font-mono-num text-[8px] font-bold text-[#3b82b6] dark:text-[#5fa4dc] shrink-0">
                              <Unlock className="w-2.5 h-2.5" />
                              OWNED
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-0.5 font-mono-num text-[8px] font-bold text-[#53606c] dark:text-[#8f9eae] shrink-0">
                              <Lock className="w-2.5 h-2.5" />
                              ${ac.price.toLocaleString()}
                            </span>
                          )}
                        </div>
                        <div className="mt-1 flex items-center justify-between text-[9px] text-[#53606c] dark:text-[#8f9eae] font-mono-num tabular-nums">
                          <span>LVL {ac.requiredLevel}</span>
                          <span className="text-[#1e242a] dark:text-[#dbe4ec]">{ac.cruiseSpeedKt} KT</span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Step 3: Airline Livery Selector */}
            <div
              data-tour="home-airline"
              className="border-t border-[#c4ced7] dark:border-[#24303e] pt-2.5"
            >
              <div className="flex items-center justify-between mb-1.5">
                <div className="flex items-center gap-1.5 text-[11px] font-mono-num uppercase tracking-wider text-[#53606c] dark:text-[#8f9eae]">
                  <span className="font-bold text-[#3b82b6] dark:text-[#5fa4dc]">
                    {role === 'pilot' ? '03' : '02'}
                  </span>
                  <Palette className="w-3 h-3 text-[#3b82b6] dark:text-[#5fa4dc]" />
                  <span>Livery ({LIVERY_LIST.length})</span>
                </div>
                <span className="font-mono-num text-[10px] font-bold text-[#3b82b6] dark:text-[#5fa4dc]">
                  {activeLivery.registration}
                </span>
              </div>

              <div className="flex items-center gap-2">
                <div
                  className="flex h-8 w-12 shrink-0 overflow-hidden rounded-sm border border-[#b8c3cd] dark:border-[#273342]"
                  title={`${activeLivery.airline} Livery Colors`}
                >
                  <div className="flex-1 flex flex-col">
                    <div className="flex-1" style={{ backgroundColor: activeLivery.fuselageTop }} />
                    <div className="h-1" style={{ backgroundColor: activeLivery.accentStripe }} />
                    <div className="h-2" style={{ backgroundColor: activeLivery.fuselageBottom }} />
                  </div>
                  <div
                    className="w-3 flex flex-col"
                    style={{ backgroundColor: activeLivery.tailPrimary }}
                  >
                    <div
                      className="h-2 w-full mt-auto"
                      style={{ backgroundColor: activeLivery.tailAccent }}
                    />
                  </div>
                </div>

                <select
                  value={activeLivery.id}
                  onChange={(e) => onSelectLivery(e.target.value as LiveryId)}
                  aria-label="Select Airline Livery"
                  className="ymx-input flex-1 px-2.5 py-1.5 text-xs font-semibold"
                >
                  {LIVERY_LIST.map((liv) => (
                    <option key={liv.id} value={liv.id}>
                      {liv.airline} ({liv.registration})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Departure & GPS Destination */}
            <div className="grid grid-cols-2 gap-2.5 border-t border-[#c4ced7] dark:border-[#24303e] pt-3">
              <div>
                <label className="flex items-center gap-1 text-[10px] font-mono-num uppercase tracking-wider text-[#53606c] dark:text-[#8f9eae] mb-1">
                  <MapPin className="w-3 h-3 text-[#3b82b6] dark:text-[#5fa4dc]" />
                  Departure
                </label>
                <select
                  value={selectedAirport.icao}
                  onChange={(e) => {
                    const ap = WORLD_AIRPORTS.find((a) => a.icao === e.target.value);
                    if (ap) onSelectAirport(ap);
                  }}
                  className="ymx-input w-full px-2.5 py-2 text-xs font-medium"
                >
                  {WORLD_AIRPORTS.map((ap) => (
                    <option key={ap.icao} value={ap.icao}>
                      {ap.icao} — {ap.city}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="flex items-center gap-1 text-[10px] font-mono-num uppercase tracking-wider text-[#53606c] dark:text-[#8f9eae] mb-1">
                  <Navigation className="w-3 h-3 text-[#3b82b6] dark:text-[#5fa4dc]" />
                  Destination
                </label>
                <select
                  value={destinationAirport?.icao || ''}
                  onChange={(e) => {
                    const ap = WORLD_AIRPORTS.find((a) => a.icao === e.target.value) || null;
                    onSelectDestination(ap);
                  }}
                  className="ymx-input w-full px-2.5 py-2 text-xs font-medium"
                >
                  <option value="">Free Flight (None)</option>
                  {WORLD_AIRPORTS.filter((a) => a.icao !== selectedAirport.icao).map((ap) => (
                    <option key={ap.icao} value={ap.icao}>
                      {ap.icao} — {ap.city}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {onFlyOverAddress && (
              <FlyOverHouseBox onFlyOverAddress={onFlyOverAddress} />
            )}

            {/* Primary Launch CTA */}
            <button
              onClick={onStartFlying}
              className="ymx-btn-primary w-full flex items-center justify-center gap-2 py-3 font-display text-sm sm:text-base font-bold tracking-tight"
            >
              {role === 'passenger' ? (
                <Ticket className="w-4 h-4" />
              ) : role === 'staff' ? (
                <Briefcase className="w-4 h-4" />
              ) : (
                <Plane className="w-4 h-4" />
              )}
              <span>{primaryCtaLabel}</span>
            </button>

            <div className="flex items-center justify-between pt-0.5 text-[11px] text-[#53606c] dark:text-[#8f9eae]">
              <button
                onClick={onOpenTour}
                className="flex items-center gap-1 text-[#3b82b6] dark:text-[#5fa4dc] hover:underline font-semibold cursor-pointer"
              >
                <Compass className="w-3.5 h-3.5" />
                Take Guided Tour
              </button>
              <button
                onClick={onOpenSettings}
                className="flex items-center gap-1 hover:text-[#1e242a] dark:hover:text-white font-semibold cursor-pointer"
              >
                <Settings className="w-3.5 h-3.5" />
                Settings &amp; Controls
              </button>
            </div>
          </div>
        </div>

        {/* Right Column: Key Features Showcase */}
        <div
          data-tour="home-globe"
          className="flex-1 flex flex-col items-center justify-center w-full"
        >
          <KeyFeaturesShowcase
            selectedAirport={selectedAirport}
            destinationAirport={destinationAirport}
          />
        </div>
      </div>
    </div>
  );
};
