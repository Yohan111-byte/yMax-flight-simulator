import React, { useEffect, useState } from 'react';
import {
  Award,
  BarChart3,
  Check,
  CheckCircle2,
  Coins,
  Crown,
  Eye,
  Flame,
  Gift,
  Lock,
  Palette,
  Plane,
  RotateCcw,
  Save,
  Scale,
  ShoppingBag,
  Sparkles,
  Target,
  Trophy,
  User,
  Warehouse,
  X,
} from 'lucide-react';
import {
  AircraftCustomization,
  AircraftId,
  LiveryConfig,
  PilotProgressionState,
} from '../types/flight';
import { AIRCRAFT_FLEET, AIRCRAFT_PROGRESSION_ORDER } from '../data/worldData';
import { LIVERY_LIST } from '../data/liveries';
import {
  ACHIEVEMENTS_CATALOG,
  canPurchaseAircraft,
  computeFleetValue,
  DAILY_LOGIN_REWARDS,
  DAILY_WEEKLY_CHALLENGES,
  FLIGHT_CONTRACTS,
  getDefaultCustomization,
  getLevelInfoForXp,
  getMissionProgress,
  getTodayIsoDate,
  LEVEL_TABLE,
  PROGRESSION_MISSIONS,
} from '../data/progression';
import { Aircraft3DPreview } from './Aircraft3DPreview';

export type ProgressionHubTab =
  | 'shop'
  | 'hangar'
  | 'customize'
  | 'level'
  | 'missions'
  | 'achievements'
  | 'profile'
  | 'leaderboards';

interface LeaderboardRow {
  playerId: string;
  username: string;
  level: number;
  rank: string;
  xp: number;
  bestLandingScore: number;
  totalFlightHours: number;
  totalLandings: number;
  fleetValue: number;
  ownedCount: number;
}

interface LeaderboardPayload {
  topXp: LeaderboardRow[];
  bestLanding: LeaderboardRow[];
  flightHours: LeaderboardRow[];
  fleetValue: LeaderboardRow[];
  totalPlayers: number;
}

interface ProgressionHubModalProps {
  open: boolean;
  initialTab?: ProgressionHubTab;
  progression: PilotProgressionState;
  activeAircraftId: AircraftId;
  activeLivery: LiveryConfig;
  onSelectLivery: (liveryId: string) => void;
  onSelectAircraftForFlight: (aircraftId: AircraftId) => void;
  onBuyAircraft: (aircraftId: AircraftId) => Promise<{ ok: boolean; message: string }>;
  onSaveCustomization: (custom: AircraftCustomization) => void;
  onClaimDailyStreak: () => void;
  onClaimMission: (missionId: string) => void;
  onClaimAchievement: (achievementId: string) => void;
  onClaimChallenge: (challengeId: string) => void;
  onAcceptContract: (contractId: string) => void;
  onUpdateUsername: (name: string) => void;
  onClose: () => void;
}

export const ProgressionHubModal: React.FC<ProgressionHubModalProps> = ({
  open,
  initialTab = 'shop',
  progression,
  activeAircraftId,
  activeLivery,
  onSelectLivery,
  onSelectAircraftForFlight,
  onBuyAircraft,
  onSaveCustomization,
  onClaimDailyStreak,
  onClaimMission,
  onClaimAchievement,
  onClaimChallenge,
  onAcceptContract,
  onUpdateUsername,
  onClose,
}) => {
  const [tab, setTab] = useState<ProgressionHubTab>(initialTab);
  const [inspectId, setInspectId] = useState<AircraftId>(activeAircraftId);
  const [compareA, setCompareA] = useState<AircraftId>(activeAircraftId);
  const [compareB, setCompareB] = useState<AircraftId>(
    activeAircraftId === 'concorde' ? 'b787_9' : 'concorde'
  );
  const [shopStatus, setShopStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const [buyingId, setBuyingId] = useState<AircraftId | null>(null);

  // Customization editor draft
  const [customDraft, setCustomDraft] = useState<AircraftCustomization>(() =>
    progression.customizations[activeAircraftId] || getDefaultCustomization(activeAircraftId)
  );
  const [savedToast, setSavedToast] = useState(false);

  // Username editor draft
  const [nameDraft, setNameDraft] = useState(progression.username);

  // Authentic server leaderboards
  const [lbCategory, setLbCategory] = useState<'topXp' | 'bestLanding' | 'flightHours' | 'fleetValue'>('topXp');
  const [lbData, setLbData] = useState<LeaderboardPayload | null>(null);
  const [lbLoading, setLbLoading] = useState(false);

  useEffect(() => {
    if (open) {
      setTab(initialTab);
      setInspectId(activeAircraftId);
      setNameDraft(progression.username);
    }
  }, [open, initialTab, activeAircraftId, progression.username]);

  useEffect(() => {
    setCustomDraft(
      progression.customizations[inspectId] || getDefaultCustomization(inspectId)
    );
  }, [inspectId, progression.customizations]);

  useEffect(() => {
    if (!open || tab !== 'leaderboards') return;
    let cancelled = false;
    setLbLoading(true);
    fetch('/api/leaderboards')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!cancelled && data) setLbData(data as LeaderboardPayload);
      })
      .catch(() => {
        // Ignore network errors cleanly
      })
      .finally(() => {
        if (!cancelled) setLbLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, tab]);

  if (!open) return null;

  const levelInfo = getLevelInfoForXp(progression.xp);
  const fleetValue = computeFleetValue(progression.ownedAircraft);
  const today = getTodayIsoDate();
  const canClaimDailyLogin = progression.lastDailyLoginClaimDate !== today;
  const nextStreakDay = canClaimDailyLogin
    ? (progression.dailyStreakDay % 7) + 1
    : progression.dailyStreakDay || 1;

  const handleBuy = async (id: AircraftId) => {
    setBuyingId(id);
    setShopStatus(null);
    const res = await onBuyAircraft(id);
    setShopStatus({ ok: res.ok, text: res.message });
    setBuyingId(null);
  };

  const tabs: Array<{ id: ProgressionHubTab; label: string; icon: React.ElementType }> = [
    { id: 'shop', label: 'SHOP', icon: ShoppingBag },
    { id: 'hangar', label: 'HANGAR', icon: Warehouse },
    { id: 'customize', label: 'CUSTOMIZE', icon: Palette },
    { id: 'level', label: 'PILOT LEVEL', icon: Crown },
    { id: 'missions', label: 'MISSIONS', icon: Target },
    { id: 'achievements', label: 'ACHIEVEMENTS', icon: Award },
    { id: 'profile', label: 'PROFILE', icon: User },
    { id: 'leaderboards', label: 'LEADERBOARDS', icon: Trophy },
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="ymAx 2.0 Aviation Career & Fleet Hub"
      className="ymax-light-surface fixed inset-0 z-[90] flex items-center justify-center bg-slate-900/60 dark:bg-slate-950/92 p-2 sm:p-4 overflow-y-auto"
    >
      <div className="relative my-auto flex h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 shadow-2xl dark:shadow-[0_24px_80px_rgba(2,6,23,0.95)]">
        {/* Top Career Status Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 bg-slate-900/95 px-4 sm:px-6 py-3 shrink-0">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-500/20 border border-sky-400/40 text-sky-300">
              <Plane className="w-5 h-5" />
            </div>
            <div>
              <div className="font-mono-num text-[10px] font-bold uppercase tracking-[0.2em] text-sky-400">
                ymAx Flight Simulator 2.0 · Aviation Career
              </div>
              <div className="font-display text-base sm:text-lg font-bold text-white">
                {progression.username} · <span className="text-sky-300">{levelInfo.rank}</span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* Money Balance */}
            <div className="flex items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-950/40 px-3 py-1.5">
              <Coins className="w-4 h-4 text-emerald-400" />
              <span className="font-mono-num text-sm font-bold text-emerald-300 tabular-nums">
                ${progression.money.toLocaleString()}
              </span>
            </div>

            {/* Level + XP Progress */}
            <div className="flex items-center gap-2 rounded-xl border border-sky-500/40 bg-sky-950/40 px-3 py-1.5">
              <span className="font-mono-num text-xs font-bold text-sky-300">
                LVL {levelInfo.level}
              </span>
              <div className="w-20 sm:w-28 h-2 rounded-full bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-sky-400 transition-all"
                  style={{ width: `${Math.round(levelInfo.progressFraction * 100)}%` }}
                />
              </div>
              <span className="font-mono-num text-[11px] text-slate-300 tabular-nums">
                {progression.xp.toLocaleString()} XP
              </span>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close Aviation Hub"
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-700 bg-slate-800 text-slate-300 hover:bg-slate-700 hover:text-white cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex items-center gap-1 overflow-x-auto border-b border-slate-800 bg-slate-900/70 px-3 sm:px-5 pt-2 shrink-0">
          {tabs.map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`flex items-center gap-1.5 rounded-t-lg px-3 py-2 font-mono-num text-[11px] font-bold tracking-wider whitespace-nowrap transition-colors cursor-pointer ${
                  active
                    ? 'bg-slate-950 text-sky-300 border-t border-x border-slate-700'
                    : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        {/* Main Content Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6">
          {/* ===================== SHOP TAB ===================== */}
          {tab === 'shop' && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                <div className="lg:col-span-7">
                  <Aircraft3DPreview
                    aircraftId={inspectId}
                    livery={activeLivery}
                    customization={progression.customizations[inspectId] || null}
                    heightClass="h-64 sm:h-72"
                  />
                </div>
                <div className="lg:col-span-5 rounded-xl border border-slate-800 bg-slate-900/80 p-4 flex flex-col justify-between gap-3">
                  {(() => {
                    const spec = AIRCRAFT_FLEET[inspectId];
                    const owned = progression.ownedAircraft.includes(inspectId);
                    const check = canPurchaseAircraft(inspectId, progression);
                    return (
                      <>
                        <div className="space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className="rounded bg-sky-500/15 border border-sky-400/40 px-2 py-0.5 font-mono-num text-[10px] font-bold text-sky-300 uppercase">
                              {spec.category}
                            </span>
                            <span className="font-mono-num text-xs font-bold text-amber-300">
                              REQ LVL {spec.requiredLevel}
                            </span>
                          </div>
                          <h3 className="font-display text-lg font-bold text-white">
                            {spec.name}
                          </h3>
                          <p className="text-xs text-slate-300 leading-relaxed">
                            {spec.description}
                          </p>
                          <div className="grid grid-cols-2 gap-2 pt-1 font-mono-num text-[11px]">
                            <div className="rounded-lg bg-slate-950 p-2 border border-slate-800">
                              <div className="text-[10px] text-slate-400">CRUISE SPEED</div>
                              <div className="font-bold text-white">{spec.cruiseSpeedKt} KT</div>
                            </div>
                            <div className="rounded-lg bg-slate-950 p-2 border border-slate-800">
                              <div className="text-[10px] text-slate-400">RANGE</div>
                              <div className="font-bold text-white">{spec.rangeNm.toLocaleString()} NM</div>
                            </div>
                            <div className="rounded-lg bg-slate-950 p-2 border border-slate-800">
                              <div className="text-[10px] text-slate-400">PASSENGERS</div>
                              <div className="font-bold text-white">{spec.maxPassengers} PAX</div>
                            </div>
                            <div className="rounded-lg bg-slate-950 p-2 border border-slate-800">
                              <div className="text-[10px] text-slate-400">PROPULSION</div>
                              <div className="font-bold text-sky-300 uppercase">
                                {spec.engineCount}× {spec.propulsion}
                              </div>
                            </div>
                          </div>
                          {inspectId === 'concorde' && (
                            <div className="rounded-lg border border-amber-500/40 bg-amber-950/30 px-2.5 py-1.5 text-[11px] text-amber-200 flex items-center gap-1.5">
                              <Flame className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                              <span>Exclusive Hold-SHIFT Turbo Mode up to 1,000,000 KT!</span>
                            </div>
                          )}
                        </div>

                        <div className="space-y-2 pt-2 border-t border-slate-800">
                          <div className="flex items-center justify-between">
                            <span className="text-xs text-slate-400">Purchase Price</span>
                            <span className="font-mono-num text-lg font-bold text-emerald-300 tabular-nums">
                              {spec.price === 0 ? 'FREE' : `$${spec.price.toLocaleString()}`}
                            </span>
                          </div>
                          {owned ? (
                            <div className="flex gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  onSelectAircraftForFlight(inspectId);
                                  onClose();
                                }}
                                className="flex-1 rounded-xl bg-emerald-500 py-2 font-display text-xs font-bold text-slate-950 hover:bg-emerald-400 cursor-pointer"
                              >
                                Select &amp; Fly Now
                              </button>
                              <button
                                type="button"
                                onClick={() => setTab('customize')}
                                className="rounded-xl border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-semibold text-white hover:border-sky-400 cursor-pointer"
                              >
                                Customize
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              disabled={!check.ok || buyingId === inspectId}
                              onClick={() => handleBuy(inspectId)}
                              className={`w-full rounded-xl py-2.5 font-display text-xs font-bold transition-colors ${
                                check.ok
                                  ? 'bg-sky-500 text-slate-950 hover:bg-sky-400 cursor-pointer'
                                  : 'bg-slate-800 text-slate-400 cursor-not-allowed'
                              }`}
                            >
                              {buyingId === inspectId
                                ? 'Validating Purchase…'
                                : check.ok
                                ? `Buy ${spec.shortName} for $${spec.price.toLocaleString()}`
                                : check.reason}
                            </button>
                          )}
                        </div>
                      </>
                    );
                  })()}
                </div>
              </div>

              {shopStatus && (
                <div
                  className={`rounded-xl border px-4 py-2.5 text-xs font-semibold ${
                    shopStatus.ok
                      ? 'border-emerald-500/40 bg-emerald-950/40 text-emerald-200'
                      : 'border-rose-500/40 bg-rose-950/40 text-rose-200'
                  }`}
                >
                  {shopStatus.text}
                </div>
              )}

              {/* 12-Aircraft Progression Catalog Grid */}
              <div>
                <div className="flex items-center justify-between mb-3">
                  <h4 className="font-display text-sm font-bold text-white">
                    Complete 12-Aircraft Progression Fleet
                  </h4>
                  <span className="font-mono-num text-[11px] text-slate-400">
                    Owned: {progression.ownedAircraft.length} / {AIRCRAFT_PROGRESSION_ORDER.length}
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {AIRCRAFT_PROGRESSION_ORDER.map((id) => {
                    const spec = AIRCRAFT_FLEET[id];
                    const owned = progression.ownedAircraft.includes(id);
                    const check = canPurchaseAircraft(id, progression);
                    const isSelected = inspectId === id;
                    return (
                      <div
                        key={id}
                        onClick={() => setInspectId(id)}
                        className={`rounded-xl border p-3.5 transition-all cursor-pointer ${
                          isSelected
                            ? 'border-sky-400 bg-sky-950/30 shadow-lg shadow-sky-950/50'
                            : 'border-slate-800 bg-slate-900/70 hover:border-slate-600'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="font-mono-num text-[10px] text-sky-400 uppercase font-semibold">
                              LVL {spec.requiredLevel} · {spec.category}
                            </div>
                            <div className="font-display text-sm font-bold text-white mt-0.5">
                              {spec.name}
                            </div>
                          </div>
                          {owned ? (
                            <span className="inline-flex items-center gap-1 rounded-md bg-emerald-500/20 border border-emerald-400/40 px-2 py-0.5 font-mono-num text-[10px] font-bold text-emerald-300">
                              <Check className="w-3 h-3" />
                              OWNED
                            </span>
                          ) : (
                            <span className="font-mono-num text-xs font-bold text-amber-300 tabular-nums">
                              ${spec.price.toLocaleString()}
                            </span>
                          )}
                        </div>
                        <div className="mt-2 flex items-center justify-between text-[11px] font-mono-num text-slate-400">
                          <span>{spec.cruiseSpeedKt} KT</span>
                          <span>{spec.maxPassengers} PAX</span>
                          <span>{spec.rangeNm.toLocaleString()} NM</span>
                        </div>
                        <div className="mt-3 flex items-center gap-2">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setInspectId(id);
                            }}
                            className="flex-1 inline-flex items-center justify-center gap-1 rounded-lg border border-slate-700 bg-slate-950 py-1.5 text-[11px] font-semibold text-slate-200 hover:border-sky-400 cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            Inspect 3D
                          </button>
                          {owned ? (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onSelectAircraftForFlight(id);
                                onClose();
                              }}
                              className="flex-1 rounded-lg bg-emerald-500/90 py-1.5 text-[11px] font-bold text-slate-950 hover:bg-emerald-400 cursor-pointer"
                            >
                              Fly
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={!check.ok || buyingId === id}
                              onClick={(e) => {
                                e.stopPropagation();
                                handleBuy(id);
                              }}
                              className={`flex-1 inline-flex items-center justify-center gap-1 rounded-lg py-1.5 text-[11px] font-bold ${
                                check.ok
                                  ? 'bg-sky-500 text-slate-950 hover:bg-sky-400 cursor-pointer'
                                  : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                              }`}
                            >
                              {!check.ok && <Lock className="w-3 h-3" />}
                              <span>{check.ok ? 'Buy' : `LVL ${spec.requiredLevel}`}</span>
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* ===================== HANGAR & COMPARISON TAB ===================== */}
          {tab === 'hangar' && (
            <div className="space-y-5">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono-num">
                <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-3">
                  <div className="text-[10px] text-slate-400">OWNED FLEET</div>
                  <div className="text-lg font-bold text-white mt-0.5">
                    {progression.ownedAircraft.length} / {AIRCRAFT_PROGRESSION_ORDER.length}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-3">
                  <div className="text-[10px] text-slate-400">FLEET VALUE</div>
                  <div className="text-lg font-bold text-emerald-300 mt-0.5 tabular-nums">
                    ${fleetValue.toLocaleString()}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-3">
                  <div className="text-[10px] text-slate-400">ACTIVE AIRCRAFT</div>
                  <div className="text-sm font-bold text-sky-300 mt-1 truncate">
                    {AIRCRAFT_FLEET[activeAircraftId]?.shortName}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-3">
                  <div className="text-[10px] text-slate-400">MAINTENANCE FEES</div>
                  <div className="text-lg font-bold text-emerald-400 mt-0.5">$0 FREE</div>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                <div className="lg:col-span-7">
                  <Aircraft3DPreview
                    aircraftId={inspectId}
                    livery={activeLivery}
                    customization={progression.customizations[inspectId] || null}
                    heightClass="h-72 sm:h-80"
                  />
                </div>
                <div className="lg:col-span-5 rounded-xl border border-slate-800 bg-slate-900/80 p-4 space-y-2.5 max-h-80 overflow-y-auto">
                  <div className="font-display text-sm font-bold text-white">
                    Your Owned Aircraft ({progression.ownedAircraft.length})
                  </div>
                  {progression.ownedAircraft.map((id) => {
                    const spec = AIRCRAFT_FLEET[id];
                    const isActive = id === activeAircraftId;
                    const isInspected = id === inspectId;
                    return (
                      <div
                        key={id}
                        onClick={() => setInspectId(id)}
                        className={`flex items-center justify-between gap-2 rounded-lg border p-2.5 cursor-pointer ${
                          isInspected
                            ? 'border-sky-400 bg-sky-950/35'
                            : 'border-slate-800 bg-slate-950/70 hover:border-slate-600'
                        }`}
                      >
                        <div>
                          <div className="text-xs font-bold text-white">{spec.name}</div>
                          <div className="font-mono-num text-[10px] text-slate-400">
                            {spec.cruiseSpeedKt} KT · {spec.maxPassengers} PAX · {spec.category}
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setInspectId(id);
                              setTab('customize');
                            }}
                            className="rounded-md border border-slate-700 bg-slate-800 px-2 py-1 text-[10px] font-semibold text-slate-200 hover:border-sky-400 cursor-pointer"
                          >
                            Paint
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onSelectAircraftForFlight(id);
                              onClose();
                            }}
                            className={`rounded-md px-2.5 py-1 text-[10px] font-bold cursor-pointer ${
                              isActive
                                ? 'bg-emerald-500 text-slate-950'
                                : 'bg-sky-500 text-slate-950 hover:bg-sky-400'
                            }`}
                          >
                            {isActive ? 'Active' : 'Fly'}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Side-by-Side Aircraft Comparison */}
              <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 font-display text-sm font-bold text-white">
                    <Scale className="w-4 h-4 text-sky-400" />
                    <span>Side-by-Side Aircraft Comparison</span>
                  </div>
                  <div className="flex items-center gap-2 text-xs">
                    <select
                      value={compareA}
                      onChange={(e) => setCompareA(e.target.value as AircraftId)}
                      className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1 text-white"
                    >
                      {AIRCRAFT_PROGRESSION_ORDER.map((id) => (
                        <option key={id} value={id}>
                          {AIRCRAFT_FLEET[id].name}
                        </option>
                      ))}
                    </select>
                    <span className="font-mono-num text-slate-400">VS</span>
                    <select
                      value={compareB}
                      onChange={(e) => setCompareB(e.target.value as AircraftId)}
                      className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1 text-white"
                    >
                      {AIRCRAFT_PROGRESSION_ORDER.map((id) => (
                        <option key={id} value={id}>
                          {AIRCRAFT_FLEET[id].name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {(() => {
                  const a = AIRCRAFT_FLEET[compareA];
                  const b = AIRCRAFT_FLEET[compareB];
                  const rows: Array<[string, string | number, string | number]> = [
                    ['Category', a.category, b.category],
                    ['Required Level', `Level ${a.requiredLevel}`, `Level ${b.requiredLevel}`],
                    [
                      'Price',
                      a.price === 0 ? 'FREE' : `$${a.price.toLocaleString()}`,
                      b.price === 0 ? 'FREE' : `$${b.price.toLocaleString()}`,
                    ],
                    ['Cruise Speed', `${a.cruiseSpeedKt} KT`, `${b.cruiseSpeedKt} KT`],
                    ['Range', `${a.rangeNm.toLocaleString()} NM`, `${b.rangeNm.toLocaleString()} NM`],
                    ['Passengers', `${a.maxPassengers} PAX`, `${b.maxPassengers} PAX`],
                    ['Engines', `${a.engineCount}× ${a.propulsion}`, `${b.engineCount}× ${b.propulsion}`],
                  ];
                  return (
                    <div className="overflow-x-auto">
                      <table className="w-full text-xs font-mono-num">
                        <thead>
                          <tr className="border-b border-slate-800 text-slate-400">
                            <th className="py-1.5 text-left">Metric</th>
                            <th className="py-1.5 text-left text-sky-300">{a.name}</th>
                            <th className="py-1.5 text-left text-amber-300">{b.name}</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-800/70">
                          {rows.map(([label, valA, valB]) => (
                            <tr key={label}>
                              <td className="py-1.5 text-slate-400">{label}</td>
                              <td className="py-1.5 text-white font-semibold">{valA}</td>
                              <td className="py-1.5 text-white font-semibold">{valB}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  );
                })()}
              </div>
            </div>
          )}

          {/* ===================== CUSTOMIZE TAB ===================== */}
          {tab === 'customize' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <div className="lg:col-span-7 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-semibold text-slate-300">
                    Customizing Aircraft:
                  </div>
                  <select
                    value={inspectId}
                    onChange={(e) => setInspectId(e.target.value as AircraftId)}
                    className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white"
                  >
                    {progression.ownedAircraft.map((id) => (
                      <option key={id} value={id}>
                        {AIRCRAFT_FLEET[id].name}
                      </option>
                    ))}
                  </select>
                </div>

                <Aircraft3DPreview
                  aircraftId={inspectId}
                  livery={activeLivery}
                  customization={customDraft}
                  heightClass="h-72 sm:h-96"
                />
              </div>

              <div className="lg:col-span-5 rounded-xl border border-slate-800 bg-slate-900/80 p-4 space-y-4">
                <div className="flex items-center justify-between">
                  <h4 className="font-display text-sm font-bold text-white">
                    Livery, Custom Paint &amp; Cabin Trim
                  </h4>
                  <label className="inline-flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={customDraft.useCustomPaint}
                      onChange={(e) =>
                        setCustomDraft((d) => ({ ...d, useCustomPaint: e.target.checked }))
                      }
                      className="rounded accent-sky-500"
                    />
                    <span>Enable Custom Paint</span>
                  </label>
                </div>

                {/* Quick Airline Presets */}
                <div>
                  <label className="block text-[11px] font-mono-num uppercase text-slate-400 mb-1.5">
                    Airline Livery Preset (22 Airlines with Tail Emblem Logos)
                  </label>
                  <select
                    value={activeLivery.id}
                    onChange={(e) => {
                      onSelectLivery(e.target.value);
                      setCustomDraft((d) => ({ ...d, useCustomPaint: false }));
                    }}
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
                  >
                    {LIVERY_LIST.map((liv) => (
                      <option key={liv.id} value={liv.id}>
                        {liv.name} · {liv.registration}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Color Pickers */}
                <div className="grid grid-cols-2 gap-3 text-xs">
                  {(
                    [
                      ['fuselageTop', 'Fuselage Top'],
                      ['fuselageBottom', 'Fuselage Belly'],
                      ['accentStripe', 'Cheatline Accent'],
                      ['tailColor', 'Tail Fin Base'],
                      ['engineColor', 'Engine Cowlings'],
                      ['wingletColor', 'Winglets'],
                    ] as Array<[keyof AircraftCustomization, string]>
                  ).map(([field, label]) => (
                    <label
                      key={field}
                      className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-950 px-2.5 py-2"
                    >
                      <span className="text-slate-300">{label}</span>
                      <input
                        type="color"
                        value={String(customDraft[field])}
                        onChange={(e) =>
                          setCustomDraft((d) => ({
                            ...d,
                            useCustomPaint: true,
                            [field]: e.target.value,
                          }))
                        }
                        className="h-6 w-8 rounded border-0 bg-transparent cursor-pointer"
                      />
                    </label>
                  ))}
                </div>

                {/* Registration & Cabin Mood */}
                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div>
                    <label className="block text-[10px] font-mono-num uppercase text-slate-400 mb-1">
                      Tail Registration
                    </label>
                    <input
                      type="text"
                      maxLength={10}
                      value={customDraft.registration}
                      onChange={(e) =>
                        setCustomDraft((d) => ({
                          ...d,
                          registration: e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, ''),
                        }))
                      }
                      className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono-num font-bold text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-mono-num uppercase text-slate-400 mb-1">
                      Cabin Lighting
                    </label>
                    <select
                      value={customDraft.cabinLighting}
                      onChange={(e) =>
                        setCustomDraft((d) => ({
                          ...d,
                          cabinLighting: e.target.value as 'sky' | 'warm' | 'night',
                        }))
                      }
                      className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-white"
                    >
                      <option value="sky">Sky Blue Day</option>
                      <option value="warm">Warm Sunset</option>
                      <option value="night">Night Blue Mood</option>
                    </select>
                  </div>
                </div>

                <div className="flex items-center gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      onSaveCustomization(customDraft);
                      setSavedToast(true);
                      window.setTimeout(() => setSavedToast(false), 2000);
                    }}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-sky-500 py-2.5 font-display text-xs font-bold text-slate-950 hover:bg-sky-400 cursor-pointer"
                  >
                    <Save className="w-4 h-4" />
                    <span>{savedToast ? 'Saved to Aircraft!' : 'Save & Apply Paint'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const def = getDefaultCustomization(inspectId);
                      setCustomDraft(def);
                      onSaveCustomization(def);
                    }}
                    className="inline-flex items-center gap-1 rounded-xl border border-slate-700 bg-slate-800 px-3 py-2.5 text-xs font-semibold text-slate-200 hover:bg-slate-700 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Reset</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* ===================== PILOT LEVEL (50 LEVELS) TAB ===================== */}
          {tab === 'level' && (
            <div className="space-y-5">
              <div className="rounded-xl border border-sky-500/40 bg-gradient-to-r from-sky-950/60 to-slate-900 p-5 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <div className="font-mono-num text-xs font-bold uppercase tracking-widest text-sky-400">
                    Current Pilot Standing
                  </div>
                  <div className="font-display text-2xl sm:text-3xl font-bold text-white mt-0.5">
                    Level {levelInfo.level} · {levelInfo.rank}
                  </div>
                  <div className="font-mono-num text-xs text-slate-300 mt-1">
                    Total XP: <strong className="text-white">{progression.xp.toLocaleString()}</strong>
                    {levelInfo.nextLevelXp !== null && (
                      <>
                        {' '}
                        · Next Level in{' '}
                        <strong className="text-sky-300">
                          {levelInfo.xpNeededForNext.toLocaleString()} XP
                        </strong>
                      </>
                    )}
                  </div>
                </div>
                <div className="w-full sm:w-64">
                  <div className="flex justify-between font-mono-num text-[11px] text-slate-300 mb-1">
                    <span>LVL {levelInfo.level}</span>
                    <span>
                      {levelInfo.nextLevelXp ? `LVL ${levelInfo.level + 1}` : 'MAX LEVEL 50'}
                    </span>
                  </div>
                  <div className="h-3 w-full rounded-full bg-slate-800 overflow-hidden">
                    <div
                      className="h-full bg-sky-400"
                      style={{ width: `${Math.round(levelInfo.progressFraction * 100)}%` }}
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 lg:grid-cols-10 gap-2">
                {LEVEL_TABLE.map((row) => {
                  const unlocked = progression.level >= row.level;
                  const current = progression.level === row.level;
                  const unlockedPlane = AIRCRAFT_PROGRESSION_ORDER.find(
                    (id) => AIRCRAFT_FLEET[id].requiredLevel === row.level
                  );
                  return (
                    <div
                      key={row.level}
                      className={`rounded-lg border p-2 text-center font-mono-num ${
                        current
                          ? 'border-sky-400 bg-sky-500/20 ring-1 ring-sky-400'
                          : unlocked
                          ? 'border-emerald-500/40 bg-emerald-950/25'
                          : 'border-slate-800 bg-slate-900/60 opacity-75'
                      }`}
                    >
                      <div className="text-xs font-bold text-white">LVL {row.level}</div>
                      <div className="text-[9px] text-slate-400 truncate">{row.rank}</div>
                      <div className="text-[10px] text-sky-300 mt-0.5 tabular-nums">
                        {row.xpRequired.toLocaleString()} XP
                      </div>
                      {unlockedPlane && (
                        <div className="mt-1 rounded bg-amber-500/20 px-1 py-0.5 text-[9px] font-bold text-amber-300 truncate">
                          {AIRCRAFT_FLEET[unlockedPlane].shortName}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* ===================== MISSIONS, STREAKS & CONTRACTS TAB ===================== */}
          {tab === 'missions' && (
            <div className="space-y-6">
              {/* 7-Day Daily Login Streak */}
              <div className="rounded-xl border border-amber-500/35 bg-amber-950/15 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 font-display text-sm font-bold text-amber-300">
                    <Gift className="w-4 h-4" />
                    <span>7-Day Daily Pilot Login Streak</span>
                  </div>
                  <button
                    type="button"
                    disabled={!canClaimDailyLogin}
                    onClick={onClaimDailyStreak}
                    className={`rounded-lg px-3.5 py-1.5 font-display text-xs font-bold ${
                      canClaimDailyLogin
                        ? 'bg-amber-400 text-slate-950 hover:bg-amber-300 cursor-pointer'
                        : 'bg-slate-800 text-slate-400 cursor-not-allowed'
                    }`}
                  >
                    {canClaimDailyLogin
                      ? `Claim Day ${nextStreakDay} Reward`
                      : `Day ${progression.dailyStreakDay || 1} Claimed Today`}
                  </button>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-7 gap-2 font-mono-num">
                  {DAILY_LOGIN_REWARDS.map((r) => {
                    const claimed = r.day <= progression.dailyStreakDay;
                    const isNext = canClaimDailyLogin && r.day === nextStreakDay;
                    return (
                      <div
                        key={r.day}
                        className={`rounded-lg border p-2 text-center ${
                          isNext
                            ? 'border-amber-400 bg-amber-500/20'
                            : claimed
                            ? 'border-emerald-500/40 bg-emerald-950/30'
                            : 'border-slate-800 bg-slate-950/80'
                        }`}
                      >
                        <div className="text-[10px] text-slate-400">{r.label}</div>
                        <div className="text-xs font-bold text-emerald-300 mt-0.5">${r.money}</div>
                        <div className="text-[10px] text-sky-300">+{r.xp} XP</div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Daily & Weekly Challenges */}
              <div className="space-y-2.5">
                <h4 className="font-display text-sm font-bold text-white">
                  Daily &amp; Weekly Challenges
                </h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {DAILY_WEEKLY_CHALLENGES.map((ch) => {
                    const cur = progression.dailyChallengeProgress[ch.id] || 0;
                    const done = cur >= ch.targetCount;
                    const claimed = progression.claimedChallengeIds.includes(ch.id);
                    return (
                      <div
                        key={ch.id}
                        className="rounded-xl border border-slate-800 bg-slate-900/80 p-3.5 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="font-mono-num text-[10px] uppercase text-sky-400 font-bold">
                            {ch.period} · {Math.min(cur, ch.targetCount)} / {ch.targetCount}
                          </div>
                          <div className="text-xs font-bold text-white">{ch.title}</div>
                          <div className="text-[11px] text-slate-400">{ch.description}</div>
                        </div>
                        <div className="shrink-0 text-right space-y-1">
                          <div className="font-mono-num text-[11px] font-bold text-emerald-300">
                            +${ch.rewardMoney} · +{ch.rewardXp} XP
                          </div>
                          {claimed ? (
                            <span className="inline-block rounded bg-emerald-500/20 px-2 py-1 font-mono-num text-[10px] font-bold text-emerald-300">
                              CLAIMED
                            </span>
                          ) : (
                            <button
                              type="button"
                              disabled={!done}
                              onClick={() => onClaimChallenge(ch.id)}
                              className={`rounded-lg px-3 py-1 text-[11px] font-bold ${
                                done
                                  ? 'bg-emerald-500 text-slate-950 hover:bg-emerald-400 cursor-pointer'
                                  : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                              }`}
                            >
                              {done ? 'Claim' : 'In Progress'}
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Flight Contracts */}
              <div className="space-y-2.5">
                <h4 className="font-display text-sm font-bold text-white">
                  Commercial Flight Contracts (6 Routes)
                </h4>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                  {FLIGHT_CONTRACTS.map((c) => {
                    const isActive = progression.activeContractId === c.id;
                    const isDone = progression.completedContractIds.includes(c.id);
                    return (
                      <div
                        key={c.id}
                        className={`rounded-xl border p-3.5 space-y-2 ${
                          isActive
                            ? 'border-sky-400 bg-sky-950/30'
                            : 'border-slate-800 bg-slate-900/75'
                        }`}
                      >
                        <div className="flex items-center justify-between text-[10px] font-mono-num">
                          <span className="text-sky-400 font-bold">{c.type}</span>
                          <span className="text-slate-400">{c.distanceNm} NM</span>
                        </div>
                        <div className="font-display text-sm font-bold text-white">{c.title}</div>
                        <div className="font-mono-num text-xs text-slate-300">
                          {c.departureIcao} ({c.departureName}) → {c.destinationIcao} ({c.destinationName})
                        </div>
                        <div className="flex items-center justify-between pt-1">
                          <span className="font-mono-num text-xs font-bold text-emerald-300">
                            +${c.rewardMoney} · +{c.rewardXp} XP
                          </span>
                          <button
                            type="button"
                            onClick={() => onAcceptContract(c.id)}
                            className={`rounded-lg px-2.5 py-1 text-[11px] font-bold cursor-pointer ${
                              isActive
                                ? 'bg-sky-500 text-slate-950'
                                : isDone
                                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                                : 'bg-slate-800 text-white hover:bg-slate-700'
                            }`}
                          >
                            {isActive ? 'Active Route' : isDone ? 'Fly Again' : 'Accept'}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* 14 Progression Missions */}
              <div className="space-y-2.5">
                <h4 className="font-display text-sm font-bold text-white">
                  Career Progression Missions (14 Milestones)
                </h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {PROGRESSION_MISSIONS.map((m) => {
                    const prog = getMissionProgress(m.id, progression);
                    const claimed = progression.claimedMissionIds.includes(m.id);
                    return (
                      <div
                        key={m.id}
                        className="rounded-xl border border-slate-800 bg-slate-900/75 p-3 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="font-mono-num text-[10px] uppercase text-amber-300 font-bold">
                            {m.tier} · {prog.current}/{prog.target}
                          </div>
                          <div className="text-xs font-bold text-white">{m.title}</div>
                          <div className="text-[11px] text-slate-400">{m.description}</div>
                        </div>
                        <div className="shrink-0 text-right space-y-1">
                          <div className="font-mono-num text-[11px] font-bold text-emerald-300">
                            +${m.rewardMoney} · +{m.rewardXp} XP
                          </div>
                          {claimed ? (
                            <span className="inline-flex items-center gap-1 text-[10px] font-mono-num font-bold text-emerald-400">
                              <CheckCircle2 className="w-3.5 h-3.5" /> DONE
                            </span>
                          ) : (
                            <button
                              type="button"
                              disabled={!prog.completed}
                              onClick={() => onClaimMission(m.id)}
                              className={`rounded-lg px-2.5 py-1 text-[11px] font-bold ${
                                prog.completed
                                  ? 'bg-emerald-500 text-slate-950 hover:bg-emerald-400 cursor-pointer'
                                  : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                              }`}
                            >
                              {prog.completed ? 'Claim Reward' : 'Locked'}
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* ===================== ACHIEVEMENTS TAB ===================== */}
          {tab === 'achievements' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {ACHIEVEMENTS_CATALOG.map((ach) => {
                const unlocked = progression.unlockedAchievementIds.includes(ach.id);
                const claimed = progression.claimedAchievementIds.includes(ach.id);
                return (
                  <div
                    key={ach.id}
                    className={`rounded-xl border p-4 flex flex-col justify-between gap-3 ${
                      unlocked
                        ? 'border-amber-400/50 bg-amber-950/20'
                        : 'border-slate-800 bg-slate-900/60 opacity-80'
                    }`}
                  >
                    <div className="space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="font-mono-num text-[10px] uppercase text-sky-400 font-bold">
                          {ach.category}
                        </span>
                        {unlocked ? (
                          <Sparkles className="w-4 h-4 text-amber-300" />
                        ) : (
                          <Lock className="w-3.5 h-3.5 text-slate-500" />
                        )}
                      </div>
                      <div className="font-display text-sm font-bold text-white">{ach.title}</div>
                      <div className="text-xs text-slate-400">{ach.description}</div>
                    </div>
                    <div className="flex items-center justify-between pt-2 border-t border-slate-800/80">
                      <span className="font-mono-num text-xs font-bold text-emerald-300">
                        +${ach.rewardMoney} · +{ach.rewardXp} XP
                      </span>
                      {claimed ? (
                        <span className="font-mono-num text-[10px] font-bold text-emerald-400">
                          CLAIMED
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={!unlocked}
                          onClick={() => onClaimAchievement(ach.id)}
                          className={`rounded-lg px-3 py-1 text-[11px] font-bold ${
                            unlocked
                              ? 'bg-amber-400 text-slate-950 hover:bg-amber-300 cursor-pointer'
                              : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                          }`}
                        >
                          {unlocked ? 'Claim' : 'Locked'}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* ===================== PROFILE TAB ===================== */}
          {tab === 'profile' && (
            <div className="space-y-5">
              <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-4 flex flex-wrap items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="font-mono-num text-[10px] uppercase text-sky-400 font-bold">
                    Pilot Callsign / Leaderboard Name
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      maxLength={24}
                      value={nameDraft}
                      onChange={(e) => setNameDraft(e.target.value)}
                      className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-sm font-semibold text-white"
                    />
                    <button
                      type="button"
                      onClick={() => onUpdateUsername(nameDraft)}
                      className="rounded-lg bg-sky-500 px-3.5 py-1.5 text-xs font-bold text-slate-950 hover:bg-sky-400 cursor-pointer"
                    >
                      Save Name
                    </button>
                  </div>
                </div>
                <div className="font-mono-num text-xs text-slate-400">
                  Pilot ID: <span className="text-slate-200">{progression.playerId}</span>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono-num">
                <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-3.5">
                  <div className="text-[10px] text-slate-400">FLIGHT HOURS</div>
                  <div className="text-xl font-bold text-white mt-0.5 tabular-nums">
                    {(progression.totalFlightTimeSec / 3600).toFixed(2)}h
                  </div>
                </div>
                <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-3.5">
                  <div className="text-[10px] text-slate-400">SAFE LANDINGS</div>
                  <div className="text-xl font-bold text-emerald-300 mt-0.5 tabular-nums">
                    {progression.totalLandings}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-3.5">
                  <div className="text-[10px] text-slate-400">BEST LANDING</div>
                  <div className="text-xl font-bold text-amber-300 mt-0.5 tabular-nums">
                    {progression.bestLandingScore}/100
                  </div>
                </div>
                <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-3.5">
                  <div className="text-[10px] text-slate-400">DISTANCE FLOWN</div>
                  <div className="text-xl font-bold text-sky-300 mt-0.5 tabular-nums">
                    {Math.round(progression.totalDistanceNm).toLocaleString()} NM
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-4 space-y-2.5">
                <div className="font-display text-sm font-bold text-white">
                  Recent Flight History ({progression.flightHistory.length})
                </div>
                {progression.flightHistory.length === 0 ? (
                  <div className="text-xs text-slate-400 py-4 text-center">
                    Complete your first flight and landing to build your career flight logbook.
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    {progression.flightHistory.slice(0, 15).map((item) => (
                      <div
                        key={item.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-950/80 px-3 py-2 text-xs font-mono-num"
                      >
                        <div>
                          <span className="font-bold text-white">
                            {item.departureIcao} → {item.arrivalIcao}
                          </span>
                          <span className="ml-2 text-sky-300">
                            {AIRCRAFT_FLEET[item.aircraftId]?.shortName || item.aircraftId}
                          </span>
                          <span className="ml-2 text-slate-400">
                            {Math.max(1, Math.round(item.durationSec / 60))}m · {Math.round(item.distanceNm)} NM
                          </span>
                        </div>
                        <div className="flex items-center gap-3">
                          <span className="text-amber-300 font-bold">
                            {item.landingScore}/100 ({item.landingGrade})
                          </span>
                          <span className="text-emerald-300 font-bold">
                            +${item.moneyEarned} · +{item.xpEarned} XP
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ===================== AUTHENTIC LEADERBOARDS TAB ===================== */}
          {tab === 'leaderboards' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <BarChart3 className="w-4 h-4 text-sky-400" />
                  <h4 className="font-display text-sm font-bold text-white">
                    Authentic Global Pilot Leaderboards
                  </h4>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      ['topXp', 'Top XP / Level'],
                      ['bestLanding', 'Best Landing'],
                      ['flightHours', 'Flight Hours'],
                      ['fleetValue', 'Fleet Value'],
                    ] as Array<[typeof lbCategory, string]>
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setLbCategory(id)}
                      className={`rounded-lg px-3 py-1.5 font-mono-num text-[11px] font-bold cursor-pointer ${
                        lbCategory === id
                          ? 'bg-sky-500 text-slate-950'
                          : 'border border-slate-700 bg-slate-900 text-slate-300 hover:text-white'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="rounded-xl border border-slate-800 bg-slate-900/80 overflow-hidden">
                {lbLoading ? (
                  <div className="p-8 text-center font-mono-num text-xs text-slate-400">
                    Loading live server rankings…
                  </div>
                ) : !lbData || lbData[lbCategory].length === 0 ? (
                  <div className="p-8 text-center space-y-1.5">
                    <div className="font-display text-sm font-bold text-white">
                      No Recorded Flights Yet
                    </div>
                    <p className="text-xs text-slate-400 max-w-md mx-auto">
                      ymAx Leaderboards display only verified real pilots — no synthetic or fake
                      entries. Complete a flight and landing to claim #1!
                    </p>
                  </div>
                ) : (
                  <table className="w-full text-xs font-mono-num">
                    <thead className="bg-slate-950 border-b border-slate-800 text-slate-400">
                      <tr>
                        <th className="px-4 py-2.5 text-left">#</th>
                        <th className="px-4 py-2.5 text-left">Pilot</th>
                        <th className="px-4 py-2.5 text-left">Rank</th>
                        <th className="px-4 py-2.5 text-right">XP</th>
                        <th className="px-4 py-2.5 text-right">Best Landing</th>
                        <th className="px-4 py-2.5 text-right">Hours</th>
                        <th className="px-4 py-2.5 text-right">Fleet Value</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/70">
                      {lbData[lbCategory].map((row, idx) => {
                        const isMe = row.playerId === progression.playerId;
                        return (
                          <tr
                            key={row.playerId}
                            className={isMe ? 'bg-sky-950/40 text-white' : 'text-slate-200'}
                          >
                            <td className="px-4 py-2.5 font-bold text-amber-300">#{idx + 1}</td>
                            <td className="px-4 py-2.5 font-semibold">
                              {row.username} {isMe && <span className="text-sky-400">(YOU)</span>}
                            </td>
                            <td className="px-4 py-2.5 text-slate-300">
                              LVL {row.level} · {row.rank}
                            </td>
                            <td className="px-4 py-2.5 text-right tabular-nums">
                              {row.xp.toLocaleString()}
                            </td>
                            <td className="px-4 py-2.5 text-right tabular-nums text-emerald-300">
                              {row.bestLandingScore}/100
                            </td>
                            <td className="px-4 py-2.5 text-right tabular-nums">
                              {row.totalFlightHours.toFixed(2)}h
                            </td>
                            <td className="px-4 py-2.5 text-right tabular-nums text-amber-300">
                              ${row.fleetValue.toLocaleString()}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
