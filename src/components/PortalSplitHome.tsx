import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Award,
  Check,
  CheckCircle2,
  Copy,
  Cpu,
  Download,
  Flame,
  LogIn,
  LogOut,
  Moon,
  Share2,
  Sparkles,
  Sun,
  Trophy,
  User,
  X,
} from 'lucide-react';
import maglevArt from '../assets/images/portal_maglev_train_1796360486835.jpg';
import ymaxFlightArt from '../assets/images/portal_ymax_flight_1796344402654.jpg';
import { TRAINS } from '../maglev/data';
import { AIRCRAFT_PROGRESSION_ORDER } from '../data/worldData';
import { GraphicsTier, ThemeMode } from '../utils/fastMode';
import {
  EngagementGame,
  PlatformEngagementState,
  claimDailyChallenge,
  downloadYmaxShareCard,
  getFilteredLeaderboard,
  loadEngagementState,
} from '../utils/platformEngagement';

export interface PortalAuthUser {
  id: string;
  username: string;
  callsign: string;
  signedIn: boolean;
  suspended?: boolean;
}

interface PortalSplitHomeProps {
  flightLevel: number;
  flightAircraftCount: number;
  flightMoney: number;
  maglevLevel?: number;
  maglevXp?: number;
  maglevTrainsCount?: number;
  signedInUser?: PortalAuthUser | null;
  authError?: string | null;
  resetNotice?: string | null;
  onDismissResetNotice?: () => void;
  graphicsTier: GraphicsTier;
  onChangeGraphicsTier: (tier: GraphicsTier) => void;
  themeMode: ThemeMode;
  onToggleThemeMode: () => void;
  onOpenAuthModal?: (menu: 'login' | 'signup') => void;
  onSignOut?: () => Promise<void> | void;
  guestPlaysUsed?: number;
  isCloudSignedIn?: boolean;
  onSelectMaglev: () => void;
  onSelectYmaxFlight: () => void;
}

const UPDATE_BANNER_STORAGE_KEY = 'ymax_portal_update_banner_v5';

const GRAPHICS_TIERS: Array<{
  id: GraphicsTier;
  label: string;
  targetPc: string;
  detail: string;
}> = [
  {
    id: 'high',
    label: 'High',
    targetPc: 'Gaming PC / Full 3D',
    detail: 'Maximum detail, Google Earth 3D, dynamic shadows & full fleet visuals',
  },
  {
    id: 'medium',
    label: 'Medium',
    targetPc: 'Intel i3 / Budget GPU',
    detail: 'Balanced resolution with lighter shaders and smooth everyday frame rates',
  },
  {
    id: 'low',
    label: 'Low',
    targetPc: 'Intel Atom / Old PC',
    detail: 'No Google Earth, lighter physics, classic train models & zero extra animations',
  },
];

export const PortalSplitHome: React.FC<PortalSplitHomeProps> = ({
  flightLevel,
  flightAircraftCount,
  flightMoney,
  maglevLevel = 1,
  maglevXp = 0,
  maglevTrainsCount = 1,
  signedInUser,
  authError,
  resetNotice,
  onDismissResetNotice,
  graphicsTier,
  onChangeGraphicsTier,
  themeMode,
  onToggleThemeMode,
  onOpenAuthModal,
  onSignOut,
  guestPlaysUsed = 0,
  isCloudSignedIn = false,
  onSelectMaglev,
  onSelectYmaxFlight,
}) => {
  const [showUpdateBanner, setShowUpdateBanner] = useState<boolean>(() => {
    try {
      return localStorage.getItem(UPDATE_BANNER_STORAGE_KEY) !== 'dismissed';
    } catch {
      return true;
    }
  });
  const [showChangelogModal, setShowChangelogModal] = useState(false);
  const [showDailyHub, setShowDailyHub] = useState(false);
  const [hubTab, setHubTab] = useState<'challenges' | 'leaderboard' | 'share'>('share');
  const [lbScope, setLbScope] = useState<'weekly' | 'all_time'>('weekly');
  const [lbGame, setLbGame] = useState<'all' | EngagementGame>('all');
  const [engagement, setEngagement] = useState<PlatformEngagementState>(() => loadEngagementState());
  const [copiedInvite, setCopiedInvite] = useState(false);

  const totalMaglevTrains = TRAINS.length;
  const totalFlightAircraft = AIRCRAFT_PROGRESSION_ORDER.length;

  const claimableCount = useMemo(
    () => engagement.dailyChallenges.filter((c) => !c.claimed && c.progress >= c.target).length,
    [engagement.dailyChallenges]
  );

  const filteredLeaderboard = useMemo(
    () => getFilteredLeaderboard(engagement, lbScope, lbGame),
    [engagement, lbScope, lbGame]
  );

  const handleDismissUpdateBanner = () => {
    setShowUpdateBanner(false);
    try {
      localStorage.setItem(UPDATE_BANNER_STORAGE_KEY, 'dismissed');
    } catch {
      // ignore storage errors
    }
  };

  const handleOpenYmaxCards = (tab: 'share' | 'challenges' | 'leaderboard' = 'share') => {
    setEngagement(loadEngagementState());
    setHubTab(tab);
    setShowDailyHub(true);
  };

  const handleClaimChallenge = (challengeId: string) => {
    const res = claimDailyChallenge(challengeId);
    if (res) {
      setEngagement(res.state);
    }
  };

  const handleDownloadCard = () => {
    downloadYmaxShareCard({
      playerName: signedInUser?.username || 'YMAX Player',
      headline: 'YMAX FSIM',
      subtitle: `${maglevTrainsCount}/${totalMaglevTrains} Trains · LVL ${maglevLevel} Rail · LVL ${flightLevel} Flight`,
      streakDays: engagement.streakDays,
      stats: [
        { label: 'MAGLEV', value: `LVL ${maglevLevel}` },
        { label: 'Rail Fleet', value: `${maglevTrainsCount}/${totalMaglevTrains}` },
        { label: 'yMax flight', value: `LVL ${flightLevel}` },
        { label: 'Aircraft', value: `${flightAircraftCount}/${totalFlightAircraft}` },
      ],
    });
  };

  const handleCopyInvite = async () => {
    const player = signedInUser?.username || 'A YMAX player';
    const text = `${player} invited you to YMAX FSim (MAGLEV & yMax flight) — ${maglevTrainsCount}/${totalMaglevTrains} trains, ${flightAircraftCount}/${totalFlightAircraft} planes, ${engagement.streakDays}-day streak! ${window.location.href}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedInvite(true);
      window.setTimeout(() => setCopiedInvite(false), 2400);
    } catch {
      setCopiedInvite(false);
    }
  };

  const gameLabel = (game: EngagementGame) => (game === 'maglev' ? 'MAGLEV' : 'yMax flight');
  const activeTierMeta = GRAPHICS_TIERS.find((g) => g.id === graphicsTier) ?? GRAPHICS_TIERS[0];

  return (
    <div className="fixed inset-0 z-50 flex flex-col w-screen h-screen overflow-y-auto bg-[#dde3e8] dark:bg-[#0e141c] text-[#252c33] dark:text-[#eef2f6] select-none">
      {/* ARCHITECTURAL TOP BAR */}
      <header className="shrink-0 sticky top-0 z-30 border-b border-[#b7c2cb] dark:border-[#24303e] bg-[#e9eef2]/95 dark:bg-[#121923]/95">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          <div className="font-display text-lg font-bold tracking-tight text-[#252c33] dark:text-white whitespace-nowrap shrink-0">
            yMax flight simulator
          </div>

          <nav className="hidden md:flex items-center gap-6 text-xs font-semibold uppercase tracking-wider text-[#4d5966] dark:text-[#98a6b4]">
            <button
              type="button"
              onClick={onSelectMaglev}
              className="hover:text-[#3b82b6] dark:hover:text-[#7fb8e8] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              MAGLEV
            </button>
            <button
              type="button"
              onClick={onSelectYmaxFlight}
              className="hover:text-[#3b82b6] dark:hover:text-[#7fb8e8] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              yMax flight
            </button>
            <button
              type="button"
              onClick={() => handleOpenYmaxCards('share')}
              className="hover:text-[#3b82b6] dark:hover:text-[#7fb8e8] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Cards
            </button>
            <button
              type="button"
              onClick={() => setShowChangelogModal(true)}
              className="hover:text-[#3b82b6] dark:hover:text-[#7fb8e8] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Release Notes
            </button>
          </nav>

          {/* Zone 3: Theme Switch & Account */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onToggleThemeMode}
              className="ymx-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs whitespace-nowrap shrink-0"
              title={themeMode === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            >
              {themeMode === 'dark' ? (
                <>
                  <Sun className="w-3.5 h-3.5 text-[#5fa4dc]" />
                  <span className="hidden sm:inline">Light</span>
                </>
              ) : (
                <>
                  <Moon className="w-3.5 h-3.5 text-[#3b82b6]" />
                  <span className="hidden sm:inline">Dark</span>
                </>
              )}
            </button>

            {signedInUser ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onOpenAuthModal?.('login')}
                  className="ymx-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs whitespace-nowrap shrink-0"
                >
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#3b82b6] shrink-0" />
                  <span className="max-w-[110px] truncate">{signedInUser.username}</span>
                </button>
                {onSignOut && (
                  <button
                    type="button"
                    onClick={() => void onSignOut()}
                    className="ymx-btn-danger inline-flex items-center gap-1.5 px-3 py-1.5 text-xs whitespace-nowrap shrink-0"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Sign Out</span>
                  </button>
                )}
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onOpenAuthModal?.('login')}
                  className="ymx-btn-secondary inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs whitespace-nowrap shrink-0"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  <span>Log In</span>
                </button>
                <button
                  type="button"
                  onClick={() => onOpenAuthModal?.('signup')}
                  className="ymx-btn-primary inline-flex items-center gap-1.5 px-4 py-1.5 text-xs whitespace-nowrap shrink-0"
                >
                  <User className="w-3.5 h-3.5" />
                  <span>Sign Up</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* MAIN CONTENT */}
      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-8 flex flex-col gap-6">
        {/* ACCOUNT RESET OR ERROR NOTICES */}
        {resetNotice && (
          <div className="ymx-card flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs sm:text-sm font-medium border-[#b89b6e] dark:border-[#6e5633]">
            <span>{resetNotice}</span>
            <div className="flex items-center gap-2 shrink-0">
              {!signedInUser && (
                <button
                  type="button"
                  onClick={() => onOpenAuthModal?.('signup')}
                  className="ymx-btn-primary px-3.5 py-1.5 text-xs whitespace-nowrap"
                >
                  Sign Up Now
                </button>
              )}
              {onDismissResetNotice && (
                <button
                  type="button"
                  onClick={onDismissResetNotice}
                  className="ymx-btn-ghost p-1.5"
                  aria-label="Dismiss notice"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        )}

        {authError && (
          <div className="ymx-card px-4 py-3 text-xs font-semibold text-[#b4233c] dark:text-rose-300 border-[#dca6b0] dark:border-[#7f293b]">
            {authError}
          </div>
        )}

        {/* HERO HEADER & RELEASE CALLOUT */}
        <section className="flex flex-col lg:flex-row lg:items-end justify-between gap-5 pb-5 border-b border-[#b8c3cd] dark:border-[#273342]">
          <div className="space-y-2 max-w-2xl">
            <div className="font-mono-num text-[11px] font-semibold uppercase tracking-[0.16em] text-[#3b82b6] dark:text-[#5fa4dc]">
              yMax flight simulator
            </div>
            <h1
              className="font-display text-3xl sm:text-4xl lg:text-[44px] font-bold tracking-tight text-[#1e242a] dark:text-white leading-[1.06]"
              style={{ textWrap: 'balance' }}
            >
              Drive real rail networks or fly worldwide skies.
            </h1>
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs sm:text-sm text-[#53606c] dark:text-[#8f9eae] font-medium">
              <span className="font-mono-num tabular-nums font-bold text-[#1e242a] dark:text-[#eff3f7]">
                {totalMaglevTrains} Unique Trains
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-num tabular-nums font-bold text-[#1e242a] dark:text-[#eff3f7]">
                {totalFlightAircraft} Aircraft
              </span>
              <span aria-hidden="true">·</span>
              <span>Up to 780 km/h Maglev</span>
              <span aria-hidden="true">·</span>
              <span>Unrestricted Flight</span>
            </div>
          </div>

          {showUpdateBanner && (
            <div className="ymx-card inline-flex items-center justify-between gap-2 pl-4 pr-2 py-2 self-start lg:self-end">
              <button
                type="button"
                onClick={() => setShowChangelogModal(true)}
                className="flex items-center gap-2 text-xs font-bold text-[#1e242a] dark:text-[#eff3f7] hover:text-[#3b82b6] dark:hover:text-[#5fa4dc] whitespace-nowrap cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5 text-[#3b82b6] dark:text-[#5fa4dc] shrink-0" />
                <span>Release Notes · Major Rework</span>
                <ArrowRight className="w-3.5 h-3.5 text-[#3b82b6] dark:text-[#5fa4dc] shrink-0" />
              </button>
              <button
                type="button"
                onClick={handleDismissUpdateBanner}
                className="ymx-btn-ghost p-1"
                aria-label="Dismiss update announcement"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </section>

        {/* CLOUD ACCOUNT STATUS NOTICE FOR GUESTS */}
        {!isCloudSignedIn && (
          <div className="ymx-card px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="text-xs sm:text-sm text-[#394450] dark:text-[#cbd5df] leading-relaxed">
              {guestPlaysUsed < 1 ? (
                <span>
                  <strong className="font-bold text-[#1e242a] dark:text-white">1 Free Guest Play Available:</strong> Try either simulator once right now, then create a free Cloud Account to save all your planes, trains, money &amp; XP.
                </span>
              ) : (
                <span>
                  <strong className="font-bold text-[#1e242a] dark:text-white">Cloud Account Required:</strong> You&apos;ve used your 1 free guest play. Sign in or create a free Cloud Account to save your progress and keep playing.
                </span>
              )}
            </div>
            {onOpenAuthModal && (
              <button
                type="button"
                onClick={() => onOpenAuthModal('signup')}
                className="ymx-btn-accent inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs whitespace-nowrap shrink-0"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>Sign In / Create Account</span>
              </button>
            )}
          </div>
        )}

        {/* TWO SIMULATOR SHOWCASE CARDS (EQUAL HEIGHT, CLEAN FULL-FRAME ARTWORK) */}
        <section className="grid grid-cols-1 md:grid-cols-2 gap-6 items-stretch">
          {/* SIMULATOR 1: MAGLEV */}
          <article
            role="button"
            tabIndex={0}
            onClick={onSelectMaglev}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onSelectMaglev();
              }
            }}
            className="group flex flex-col justify-between overflow-hidden rounded-xl border border-[#bcc6cf] dark:border-[#2a3646] bg-[#f5f7f9] dark:bg-[#151e29] hover:border-[#3b82b6] dark:hover:border-[#63a4db] transition-colors cursor-pointer text-left"
          >
            <div>
              {/* Full-frame fitted artwork box — zero cropping, zero text covering artwork */}
              <div className="p-3 pb-0">
                <div className="relative aspect-[16/9] w-full overflow-hidden rounded-lg bg-[#0e141c] border border-[#c6cfd7] dark:border-[#263241] flex items-center justify-center">
                  <img
                    src={maglevArt}
                    alt="MAGLEV 3D Railway Simulator"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-contain object-center transition-transform duration-300 group-hover:scale-[1.02]"
                  />
                </div>
              </div>

              <div className="px-6 pt-4 pb-3">
                <div className="font-mono-num text-[11px] font-semibold uppercase tracking-wider text-[#3b82b6] dark:text-[#7fb8e8]">
                  High-Speed Rail · {totalMaglevTrains} Unique Builders
                </div>
                <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#252c33] dark:text-white mt-0.5">
                  MAGLEV
                </h2>
                <p className="text-xs sm:text-sm text-[#54616e] dark:text-[#96a4b3] mt-1 line-clamp-2">
                  Shinkansen, TGV Duplex, Transrapid, Sound Transit, NYC Subway &amp; 90° roller coaster drops up to 780 km/h.
                </p>
              </div>

              <div className="px-6 pt-3 pb-4 grid grid-cols-3 gap-4 border-y border-[#c8d1d9] dark:border-[#263241]">
                <div>
                  <div className="text-[11px] text-[#5c6875] dark:text-[#8f9cab] font-medium">Driver Level</div>
                  <div className="font-mono-num tabular-nums text-lg font-bold text-[#252c33] dark:text-white mt-0.5">
                    LVL {maglevLevel}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-[#5c6875] dark:text-[#8f9cab] font-medium">Fleet Owned</div>
                  <div className="font-mono-num tabular-nums text-lg font-bold text-[#2e6f9f] dark:text-[#7fb8e8] mt-0.5">
                    {maglevTrainsCount}/{totalMaglevTrains}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-[#5c6875] dark:text-[#8f9cab] font-medium">Total XP</div>
                  <div className="font-mono-num tabular-nums text-lg font-bold text-[#252c33] dark:text-white mt-0.5">
                    {maglevXp.toLocaleString()}
                  </div>
                </div>
              </div>
            </div>

            <div className="px-6 py-4 flex items-center justify-between gap-4">
              <span className="text-xs text-[#5c6875] dark:text-[#8f9cab] font-medium truncate">
                12 corridors · Smooth rounded noses · 40° &amp; 90° drops
              </span>
              <span className="inline-flex items-center gap-2 rounded-lg bg-[#2f363e] dark:bg-[#3b82b6] group-hover:bg-[#3b82b6] dark:group-hover:bg-[#5396c9] px-4 py-2 text-xs font-bold text-white whitespace-nowrap shrink-0 transition-colors">
                <span>{!isCloudSignedIn && guestPlaysUsed >= 1 ? 'Sign In to Drive' : 'Drive MAGLEV'}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </span>
            </div>
          </article>

          {/* SIMULATOR 2: YMAX FLIGHT */}
          <article
            role="button"
            tabIndex={0}
            onClick={onSelectYmaxFlight}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onSelectYmaxFlight();
              }
            }}
            className="group flex flex-col justify-between overflow-hidden rounded-xl border border-[#bcc6cf] dark:border-[#2a3646] bg-[#f5f7f9] dark:bg-[#151e29] hover:border-[#3b82b6] dark:hover:border-[#63a4db] transition-colors cursor-pointer text-left"
          >
            <div>
              {/* Full-frame fitted artwork box — zero cropping, zero text covering artwork */}
              <div className="p-3 pb-0">
                <div className="relative aspect-[16/9] w-full overflow-hidden rounded-lg bg-[#0e141c] border border-[#c6cfd7] dark:border-[#263241] flex items-center justify-center">
                  <img
                    src={ymaxFlightArt}
                    alt="yMax flight Worldwide 3D Flight Simulator"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-contain object-center transition-transform duration-300 group-hover:scale-[1.02]"
                  />
                </div>
              </div>

              <div className="px-6 pt-4 pb-3">
                <div className="font-mono-num text-[11px] font-semibold uppercase tracking-wider text-[#3b82b6] dark:text-[#7fb8e8]">
                  Worldwide 3D Flight Sim · {totalFlightAircraft} Aircraft
                </div>
                <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#252c33] dark:text-white mt-0.5">
                  yMax flight
                </h2>
                <p className="text-xs sm:text-sm text-[#54616e] dark:text-[#96a4b3] mt-1 line-clamp-2">
                  Spinning turbofans, detailed cabins with baggage &amp; lavatories, Mach boost jets, transparent glass &amp; satellite airports.
                </p>
              </div>

              <div className="px-6 pt-3 pb-4 grid grid-cols-3 gap-4 border-y border-[#c8d1d9] dark:border-[#263241]">
                <div>
                  <div className="text-[11px] text-[#5c6875] dark:text-[#8f9cab] font-medium">Pilot Level</div>
                  <div className="font-mono-num tabular-nums text-lg font-bold text-[#252c33] dark:text-white mt-0.5">
                    LVL {flightLevel}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-[#5c6875] dark:text-[#8f9cab] font-medium">Hangar</div>
                  <div className="font-mono-num tabular-nums text-lg font-bold text-[#2e6f9f] dark:text-[#7fb8e8] mt-0.5">
                    {flightAircraftCount}/{totalFlightAircraft}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-[#5c6875] dark:text-[#8f9cab] font-medium">Balance</div>
                  <div className="font-mono-num tabular-nums text-lg font-bold text-[#0e6f54] dark:text-emerald-400 mt-0.5">
                    ${flightMoney.toLocaleString()}
                  </div>
                </div>
              </div>
            </div>

            <div className="px-6 py-4 flex items-center justify-between gap-4">
              <span className="text-xs text-[#5c6875] dark:text-[#8f9cab] font-medium truncate">
                Satellite airports · Mach boost · Detailed interiors
              </span>
              <span className="inline-flex items-center gap-2 rounded-lg bg-[#2f363e] dark:bg-[#3b82b6] group-hover:bg-[#3b82b6] dark:group-hover:bg-[#5396c9] px-4 py-2 text-xs font-bold text-white whitespace-nowrap shrink-0 transition-colors">
                <span>{!isCloudSignedIn && guestPlaysUsed >= 1 ? 'Sign In to Fly' : 'Fly yMax flight'}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </span>
            </div>
          </article>
        </section>

        {/* GRAPHICS PERFORMANCE & CARDS CONTROL BAR */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Graphics Quality Selector (High / Medium / Low) */}
          <div className="lg:col-span-8 rounded-xl border border-[#bcc6cf] dark:border-[#2a3646] bg-[#f5f7f9] dark:bg-[#151e29] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3 min-w-0">
              <div className="w-9 h-9 rounded-lg bg-[#e3edf6] dark:bg-[#193047] text-[#3b82b6] dark:text-[#7fb8e8] flex items-center justify-center shrink-0">
                <Cpu className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-sm font-bold text-[#252c33] dark:text-white">
                  Graphics Quality · {activeTierMeta.label}
                </div>
                <p className="text-xs text-[#54616e] dark:text-[#96a4b3] mt-0.5 leading-relaxed">
                  {activeTierMeta.detail}
                </p>
              </div>
            </div>

            <div
              className="grid grid-cols-3 gap-1 rounded-lg bg-[#e4ebf0] dark:bg-[#0e141c] p-1 border border-[#c0cad3] dark:border-[#263241] shrink-0"
              role="radiogroup"
              aria-label="Graphics quality tier"
            >
              {GRAPHICS_TIERS.map((tier) => {
                const active = graphicsTier === tier.id;
                return (
                  <button
                    key={tier.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => onChangeGraphicsTier(tier.id)}
                    className={`px-3.5 py-2 rounded-md text-center transition-colors whitespace-nowrap cursor-pointer ${
                      active
                        ? 'bg-[#2f363e] dark:bg-[#3b82b6] text-white'
                        : 'text-[#44505c] dark:text-[#98a6b4] hover:bg-[#d5dde4] dark:hover:bg-[#1b2634]'
                    }`}
                  >
                    <div className="text-xs font-bold leading-none">{tier.label}</div>
                    <div
                      className={`text-[10px] mt-1 leading-none ${
                        active ? 'text-[#d8e6f2]' : 'text-[#606d7a] dark:text-[#7f8e9e]'
                      }`}
                    >
                      {tier.id === 'high' ? 'Full 3D' : tier.id === 'medium' ? 'Intel i3' : 'Intel Atom'}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Streak & Daily Challenges Entry */}
          <div className="lg:col-span-4 rounded-xl border border-[#bcc6cf] dark:border-[#2a3646] bg-[#f5f7f9] dark:bg-[#151e29] p-5 flex items-center justify-between gap-4">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-sm font-bold text-[#252c33] dark:text-white">
                <Flame className="w-4 h-4 text-[#3b82b6] shrink-0" />
                <span className="font-mono-num tabular-nums">{engagement.streakDays}-Day Streak</span>
              </div>
              <p className="text-xs text-[#54616e] dark:text-[#96a4b3] mt-0.5 truncate">
                {claimableCount > 0
                  ? `${claimableCount} daily reward${claimableCount > 1 ? 's' : ''} ready`
                  : 'Profile card & rankings'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => handleOpenYmaxCards(claimableCount > 0 ? 'challenges' : 'share')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#b7c2cb] dark:border-[#324052] bg-white dark:bg-[#1b2634] hover:border-[#3b82b6] px-3.5 py-2 text-xs font-bold text-[#252c33] dark:text-[#eef2f6] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Trophy className="w-3.5 h-3.5 text-[#3b82b6]" />
              <span>Cards</span>
            </button>
          </div>
        </section>
      </main>

      {/* QUIET FOOTER */}
      <footer className="shrink-0 border-t border-[#b7c2cb] dark:border-[#24303e] bg-[#e9eef2] dark:bg-[#121923] py-4 px-4 sm:px-6 text-xs text-[#54616e] dark:text-[#8f9cab]">
        <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <span>yMax flight simulator · MAGLEV &amp; yMax flight</span>
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => setShowChangelogModal(true)}
              className="hover:text-[#252c33] dark:hover:text-white cursor-pointer"
            >
              Release Notes
            </button>
            <button
              type="button"
              onClick={() => handleOpenYmaxCards('leaderboard')}
              className="hover:text-[#252c33] dark:hover:text-white cursor-pointer"
            >
              Leaderboard
            </button>
          </div>
        </div>
      </footer>

      {/* CLEAN PUBLIC CHANGELOG MODAL (NO SUPERBRICKS, NO ADMIN SHORTCUTS!) */}
      {showChangelogModal && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/65 p-4"
          onClick={() => setShowChangelogModal(false)}
        >
          <div
            className="w-full max-w-xl max-h-[85vh] overflow-y-auto rounded-xl border border-[#bcc6cf] dark:border-[#2a3646] bg-[#f5f7f9] dark:bg-[#151e29] p-6 shadow-2xl text-[#252c33] dark:text-white"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 pb-4 border-b border-[#cbd4dc] dark:border-[#24303e]">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-lg bg-[#e3edf6] dark:bg-[#193047] text-[#3b82b6] dark:text-[#7fb8e8] flex items-center justify-center">
                  <Sparkles className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-display text-lg font-bold tracking-tight">
                    What&apos;s New in yMax
                  </h3>
                  <p className="text-xs text-[#54616e] dark:text-[#96a4b3]">
                    Redesigned UI · Spinning Turbofans · Full Interiors
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowChangelogModal(false)}
                className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-400 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="mt-4 space-y-2.5 text-xs sm:text-sm text-[#394450] dark:text-[#cbd5df]">
              <div className="ymx-well p-4">
                <div className="font-bold text-[#1e242a] dark:text-white mb-1">
                  {totalMaglevTrains} Unique Trains · Up to 780 km/h
                </div>
                <p>
                  Every train features its own manufacturer silhouette, cab glazing, roof hardware,
                  headlight signature, and speed class — from urban metros to double-deck bi-levels
                  and hyper-maglevs faster than 2 Line 500.
                </p>
              </div>

              <div className="ymx-well p-4">
                <div className="font-bold text-[#1e242a] dark:text-white mb-1">
                  {totalFlightAircraft} Aircraft · Spinning Fans &amp; Exterior Glass
                </div>
                <p>
                  All 50 new aircraft feature hollow open-ended turbofan nacelles with visible spinning
                  dark fan blades and spiral cones, dark-tinted exterior cockpit windshields with
                  mullion frames, and full reworked cabin interiors with baggage and lavatories.
                </p>
              </div>

              <div className="ymx-well p-4">
                <div className="font-bold text-[#1e242a] dark:text-white mb-1">
                  Complete Architectural UI Overhaul
                </div>
                <p>
                  Every screen, button, dock, modal, and control bar has been rebuilt with a clean
                  mist-grey, charcoal, and sky-blue layout supporting both Light and Dark modes plus
                  High / Medium / Low graphics tiers.
                </p>
              </div>
            </div>

            <div className="mt-5 flex justify-end">
              <button
                type="button"
                onClick={() => setShowChangelogModal(false)}
                className="ymx-btn-primary px-6 py-2 text-xs"
              >
                Got It
              </button>
            </div>
          </div>
        </div>
      )}

      {/* YMAX CARDS, DAILY CHALLENGES & LEADERBOARD MODAL */}
      {showDailyHub && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/65 p-4"
          onClick={() => setShowDailyHub(false)}
        >
          <div
            className="ymx-card w-full max-w-2xl max-h-[86vh] flex flex-col overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-6 py-4 border-b border-[#b8c3cd] dark:border-[#273342]">
              <div className="flex items-center gap-2.5">
                <Trophy className="w-4 h-4 text-[#3b82b6]" />
                <h3 className="font-display text-base font-bold">YMAX Cards &amp; Daily Hub</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowDailyHub(false)}
                className="ymx-btn-ghost p-1.5"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center gap-1.5 px-6 py-2.5 border-b border-[#b8c3cd] dark:border-[#273342] bg-[#edf1f4] dark:bg-[#101720]">
              {(
                [
                  { id: 'share', label: 'YMAX Card', icon: Share2 },
                  { id: 'challenges', label: 'Daily Challenges', icon: Award },
                  { id: 'leaderboard', label: 'Leaderboard', icon: Trophy },
                ] as const
              ).map((t) => {
                const Icon = t.icon;
                const active = hubTab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setHubTab(t.id)}
                    className={`flex items-center gap-1.5 px-3.5 py-1.5 text-xs whitespace-nowrap ${
                      active ? 'ymx-btn-primary' : 'ymx-btn-ghost'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{t.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-4">
              {hubTab === 'share' && (
                <div className="space-y-4">
                  <div className="rounded-lg border border-[#2a3848] bg-[#141d27] text-white p-5">
                    <div className="flex items-center justify-between text-xs font-medium text-[#7fb8e8]">
                      <span>yMax flight simulator · MAGLEV &amp; yMax flight</span>
                      <span className="font-mono-num tabular-nums">{engagement.streakDays}D Streak</span>
                    </div>
                    <div className="mt-2 font-display text-2xl font-bold">
                      {signedInUser?.username || 'YMAX Player'}
                    </div>
                    <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-3 pt-4 border-t border-white/10">
                      <div>
                        <div className="text-[11px] text-[#9aa8b8]">MAGLEV</div>
                        <div className="font-mono-num tabular-nums text-lg font-bold">LVL {maglevLevel}</div>
                      </div>
                      <div>
                        <div className="text-[11px] text-[#9aa8b8]">Rail Fleet</div>
                        <div className="font-mono-num tabular-nums text-lg font-bold">
                          {maglevTrainsCount}/{totalMaglevTrains}
                        </div>
                      </div>
                      <div>
                        <div className="text-[11px] text-[#9aa8b8]">yMax flight</div>
                        <div className="font-mono-num tabular-nums text-lg font-bold">LVL {flightLevel}</div>
                      </div>
                      <div>
                        <div className="text-[11px] text-[#9aa8b8]">Aircraft</div>
                        <div className="font-mono-num tabular-nums text-lg font-bold">
                          {flightAircraftCount}/{totalFlightAircraft}
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2.5">
                    <button
                      type="button"
                      onClick={handleDownloadCard}
                      className="ymx-btn-primary inline-flex items-center gap-2 px-5 py-2 text-xs"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Download PNG Card</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleCopyInvite()}
                      className="ymx-btn-secondary inline-flex items-center gap-2 px-5 py-2 text-xs"
                    >
                      {copiedInvite ? <Check className="w-3.5 h-3.5 text-[#3b82b6]" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copiedInvite ? 'Copied Invite!' : 'Copy Invite Link'}</span>
                    </button>
                  </div>
                </div>
              )}

              {hubTab === 'challenges' && (
                <div className="space-y-2.5">
                  {engagement.dailyChallenges.map((c) => {
                    const pct = Math.min(100, Math.round((c.progress / Math.max(1, c.target)) * 100));
                    const ready = !c.claimed && c.progress >= c.target;
                    return (
                      <div
                        key={c.id}
                        className="ymx-well p-4 flex items-center justify-between gap-4"
                      >
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 text-xs text-[#53606c] dark:text-[#8f9eae]">
                            <span className="font-bold text-[#3b82b6] dark:text-[#5fa4dc]">
                              {gameLabel(c.game)}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="text-sm font-bold text-[#1e242a] dark:text-white truncate">
                              {c.title}
                            </span>
                          </div>
                          <p className="text-xs text-[#53606c] dark:text-[#8f9eae] mt-1">
                            {c.description}
                          </p>
                          <div className="mt-2.5 h-1.5 w-full rounded-sm bg-[#cdd5dc] dark:bg-[#24303e] overflow-hidden">
                            <div className="h-full bg-[#3b82b6]" style={{ width: `${pct}%` }} />
                          </div>
                        </div>
                        <div className="shrink-0 text-right">
                          <div className="font-mono-num tabular-nums text-xs font-bold">
                            {c.progress}/{c.target}
                          </div>
                          {c.claimed ? (
                            <span className="inline-block mt-1.5 text-xs font-bold text-[#0e6f54] dark:text-emerald-400">
                              Claimed
                            </span>
                          ) : ready ? (
                            <button
                              type="button"
                              onClick={() => handleClaimChallenge(c.id)}
                              className="ymx-btn-accent mt-1.5 px-3 py-1.5 text-xs"
                            >
                              Claim +{c.rewardXp} XP
                            </button>
                          ) : (
                            <span className="inline-block mt-1.5 text-xs text-[#53606c] dark:text-[#8f9eae] font-mono-num tabular-nums">
                              +{c.rewardXp} XP
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {hubTab === 'leaderboard' && (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex gap-1.5">
                      {(['weekly', 'all_time'] as const).map((s) => (
                        <button
                          key={s}
                          type="button"
                          onClick={() => setLbScope(s)}
                          className={`px-3 py-1.5 text-xs ${
                            lbScope === s ? 'ymx-btn-primary' : 'ymx-btn-secondary'
                          }`}
                        >
                          {s === 'weekly' ? 'This Week' : 'All Time'}
                        </button>
                      ))}
                    </div>
                    <div className="flex gap-1.5">
                      {(['all', 'maglev', 'flight'] as const).map((g) => (
                        <button
                          key={g}
                          type="button"
                          onClick={() => setLbGame(g)}
                          className={`px-3 py-1.5 text-xs ${
                            lbGame === g ? 'ymx-btn-accent' : 'ymx-btn-secondary'
                          }`}
                        >
                          {g === 'all' ? 'All' : gameLabel(g)}
                        </button>
                      ))}
                    </div>
                  </div>

                  {filteredLeaderboard.length === 0 ? (
                    <div className="rounded-md border border-dashed border-[#b8c3cd] dark:border-[#2a3646] p-8 text-center text-xs text-[#53606c] dark:text-[#8f9eae]">
                      Complete a MAGLEV journey or yMax flight landing to post your first score.
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      {filteredLeaderboard.map((entry, idx) => (
                        <div
                          key={entry.id}
                          className="ymx-well flex items-center justify-between px-4 py-2.5 text-xs"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <span className="font-mono-num tabular-nums font-bold text-[#53606c] dark:text-[#8f9eae] w-6">
                              #{idx + 1}
                            </span>
                            <div className="min-w-0">
                              <div className="font-bold text-[#1e242a] dark:text-white truncate">
                                {entry.playerName}
                              </div>
                              <div className="text-[11px] text-[#53606c] dark:text-[#8f9eae] truncate">
                                {gameLabel(entry.game)} · {entry.label}
                              </div>
                            </div>
                          </div>
                          <div className="font-mono-num tabular-nums font-bold text-[#3b82b6] dark:text-[#5fa4dc] shrink-0">
                            {entry.metricDisplay}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
