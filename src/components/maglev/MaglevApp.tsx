import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Award,
  Camera,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  Flame,
  Gauge,
  GitFork,
  Hand,
  LayoutGrid,
  Lock,
  LogIn,
  Map,
  Moon,
  OctagonAlert,
  Pause,
  Play,
  RotateCcw,
  Settings,
  Share2,
  Sliders,
  Sun,
  TrainFront,
  Trophy,
  Volume2,
  Zap,
} from 'lucide-react';
import {
  computeLevelFromXp,
  createDefaultMaglevSave,
  evaluateUnlockedTrains,
  formatDistanceLabel,
  formatSpeedKmh,
  JOURNEY_BY_ID,
  JOURNEYS,
  loadMaglevSave,
  saveMaglevSave,
  TRAIN_BY_ID,
  TRAINS,
} from '../../maglev/data';
import {
  CameraMode,
  GraphicsQuality,
  JourneyCompletionReport,
  JourneyId,
  MaglevSaveData,
  MaglevSettings,
  TelemetrySnapshot,
  TrackBranch,
  TrainId,
} from '../../maglev/types';
import { MaglevViewport, MaglevViewportHandle } from './MaglevViewport';
import { TrainPreviewCanvas } from './TrainPreviewCanvas';
import {
  claimDailyChallenge,
  downloadYmaxShareCard,
  getFilteredLeaderboard,
  loadEngagementState,
  PlatformEngagementState,
  recordMaglevRunEngagement,
} from '../../utils/platformEngagement';

type MaglevScreen =
  | 'menu'
  | 'trains'
  | 'journeys'
  | 'progression'
  | 'settings'
  | 'driving';

type FleetCategory = 'all' | 'link' | 'trimet' | 'maglev' | 'nyc';

import { GraphicsTier, ThemeMode } from '../../utils/fastMode';

interface MaglevAppProps {
  onReturnToPortal: () => void;
  signedInUser?: { username: string; callsign: string } | null;
  cloudSyncStatus?: 'idle' | 'syncing' | 'synced' | 'error';
  onOpenAuthModal?: (menu: 'login' | 'signup') => void;
  externalSaveNonce?: number;
  onSaveChanged?: (save: MaglevSaveData) => void;
  fastMode?: boolean;
  graphicsTier?: GraphicsTier;
  themeMode?: ThemeMode;
  onToggleThemeMode?: () => void;
}

const CAMERA_LABELS: Array<{ id: CameraMode; label: string; keyHint: string }> = [
  { id: 'cockpit', label: 'Cockpit', keyHint: '1' },
  { id: 'front', label: 'Front', keyHint: '2' },
  { id: 'chase', label: 'Chase', keyHint: '3' },
  { id: 'side', label: 'Side', keyHint: '4' },
  { id: 'free', label: 'Free', keyHint: '5' },
];

function formatDuration(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${String(rem).padStart(2, '0')}`;
}

export const MaglevApp: React.FC<MaglevAppProps> = ({
  onReturnToPortal,
  signedInUser,
  cloudSyncStatus = 'idle',
  onOpenAuthModal,
  externalSaveNonce = 0,
  onSaveChanged,
  fastMode = false,
  graphicsTier = 'high',
  themeMode,
  onToggleThemeMode,
}) => {
  const viewportRef = useRef<MaglevViewportHandle | null>(null);

  const [save, setSave] = useState<MaglevSaveData>(() => loadMaglevSave());
  const [screen, setScreen] = useState<MaglevScreen>('menu');
  const [previewTrainId, setPreviewTrainId] = useState<TrainId>(save.selectedTrainId);
  const [cameraMode, setCameraMode] = useState<CameraMode>('cockpit');
  const [paused, setPaused] = useState(false);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [stationToast, setStationToast] = useState<string | null>(null);
  const [completionReport, setCompletionReport] = useState<JourneyCompletionReport | null>(null);
  const [trainCategoryFilter, setTrainCategoryFilter] = useState<FleetCategory>('all');
  const [hubTab, setHubTab] = useState<'career' | 'challenges' | 'leaderboards'>('career');
  const [lbScope, setLbScope] = useState<'weekly' | 'all_time'>('weekly');
  const [engagement, setEngagement] = useState<PlatformEngagementState>(() => loadEngagementState());
  const [copiedShare, setCopiedShare] = useState(false);
  const [journeyPicker, setJourneyPicker] = useState<{
    open: boolean;
    trainId?: TrainId;
  } | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const isLight = (themeMode ?? save.settings.theme) === 'light';

  // Keep MAGLEV graphics quality synced with Portal High/Medium/Low tier
  useEffect(() => {
    setSave((prev) => {
      if (prev.settings.graphicsQuality === graphicsTier) return prev;
      return {
        ...prev,
        settings: { ...prev.settings, graphicsQuality: graphicsTier },
      };
    });
  }, [graphicsTier]);

  // yMax Architectural Design Tokens (Adaptive Light & Dark)
  const m3 = useMemo(
    () => ({
      bgPage: isLight
        ? 'bg-[#d9dfe5] text-[#1e242a]'
        : 'bg-[#0d131a] text-[#eff3f7]',
      bgHeader: isLight
        ? 'bg-[#f7f9fb] border-[#b8c3cd]'
        : 'bg-[#121a24] border-[#263240]',
      surface: isLight
        ? 'bg-[#f7f9fb] border-[#b8c3cd] text-[#1e242a]'
        : 'bg-[#141c26] border-[#263240] text-[#eff3f7]',
      surfaceContainer: isLight
        ? 'bg-[#ecf0f4] border-[#c4ced7] text-[#1e242a]'
        : 'bg-[#1a2430] border-[#2a3747] text-[#eff3f7]',
      surfaceElevated: isLight
        ? 'bg-[#f7f9fb] border-[#b8c3cd] shadow-[0_8px_24px_rgba(30,36,42,0.08)]'
        : 'bg-[#141c26] border-[#2c3949] shadow-[0_12px_32px_rgba(0,0,0,0.45)]',
      textMuted: isLight ? 'text-[#55616d]' : 'text-[#9aa7b4]',
      textAccent: isLight ? 'text-[#2c6693]' : 'text-[#7fb8e8]',
      primaryBtn: isLight
        ? 'bg-[#222930] hover:bg-[#14191e] text-[#f7f9fb] border border-[#222930]'
        : 'bg-[#4e93c9] hover:bg-[#64a5d8] text-[#08131d] border border-[#4e93c9]',
      tonalBtn: isLight
        ? 'bg-[#e2edf6] hover:bg-[#d3e4f2] text-[#1d4e73] border border-[#aac6dc]'
        : 'bg-[#1c2e40] hover:bg-[#243a50] text-[#b9d9f3] border border-[#32506d]',
      outlineBtn: isLight
        ? 'bg-[#f7f9fb] hover:bg-[#ecf0f4] text-[#1e242a] border border-[#b8c3cd]'
        : 'bg-[#161f2b] hover:bg-[#1f2b3a] text-[#e1e8f0] border border-[#2d3a49]',
      hudPanel: isLight
        ? 'bg-[#f7f9fb]/95 border-[#b8c3cd] text-[#1e242a] shadow-[0_8px_24px_rgba(30,36,42,0.14)]'
        : 'bg-[#111821]/95 border-[#2c3949] text-[#eff3f7] shadow-[0_12px_32px_rgba(0,0,0,0.52)]',
      menuBackdrop: isLight
        ? 'bg-[#d9dfe5]'
        : 'bg-[#0d131a]',
    }),
    [isLight]
  );

  const [telemetry, setTelemetry] = useState<TelemetrySnapshot>(() => {
    const train = TRAIN_BY_ID[save.selectedTrainId];
    const journey = JOURNEY_BY_ID[save.selectedJourneyId];
    return {
      speedKmh: 0,
      maxTrainSpeedKmh: train.maxSpeedKmh,
      speedLimitKmh: journey.speedZones[0]?.limitKmh ?? 160,
      overspeed: false,
      atMaxSpeedZone: false,
      throttle: 0,
      brake: 0,
      emergencyBrake: false,
      distanceTraveledM: 0,
      cumulativeDistanceM: 0,
      totalDistanceM: journey.totalLengthM,
      isInfiniteRoute: Boolean(journey.isInfinite),
      infiniteLaps: 0,
      progressPct: 0,
      currentRegionLabel: journey.regionName,
      nextStationName: journey.stations[1]?.name ?? journey.endStation,
      distanceToNextStationM: journey.stations[1]?.distanceM ?? journey.totalLengthM,
      inStationZone: false,
      stationStopState: 'driving',
      boardingCountdownSec: 0,
      inTunnel: false,
      onBridge: false,
      elapsedSec: 0,
      cameraMode: 'cockpit',
      playMode: 'driver',
      passengerPhase: 'platform_start',
      canBoardOrExit: false,
      selectedBranch: 'left',
      approachingSplit: false,
      distanceToSplitM: journey.trackSplit.splitStartM,
      inSplitSection: false,
      splitLeftLabel: journey.trackSplit.leftLabel,
      splitRightLabel: journey.trackSplit.rightLabel,
      tiltDeg: 0,
      fps: 60,
      stoppedStationsCount: 0,
      totalStopsCount: 2,
      overspeedPenaltySec: 0,
      doorsOpen: true,
      seatedSeatId: null,
      earthSectorName: journey.regionName,
    };
  });

  // Sync external save updates (e.g. Firebase cloud hydration or Ctrl+Alt+3 unlock)
  useEffect(() => {
    if (externalSaveNonce <= 0) return;
    const fresh = loadMaglevSave();
    setSave(fresh);
    setPreviewTrainId(fresh.selectedTrainId);
  }, [externalSaveNonce]);

  const updateSave = useCallback(
    (updater: (prev: MaglevSaveData) => MaglevSaveData) => {
      setSave((prev) => {
        const rawNext = updater(prev);
        const levelInfo = computeLevelFromXp(rawNext.xp);
        const unlockedTrains = evaluateUnlockedTrains(
          rawNext.xp,
          rawNext.completedJourneysCount,
          rawNext.unlockedTrains
        );
        const next: MaglevSaveData = {
          ...rawNext,
          level: levelInfo.level,
          unlockedTrains,
        };
        saveMaglevSave(next);
        onSaveChanged?.(next);
        return next;
      });
    },
    [onSaveChanged]
  );

  // Earn +1 point ($1) every second while actively driving MAGLEV 2.0
  useEffect(() => {
    if (screen !== 'driving' || paused || completionReport) return;
    const id = window.setInterval(() => {
      updateSave((prev) => ({
        ...prev,
        points: (prev.points || 0) + 1,
      }));
    }, 1000);
    return () => window.clearInterval(id);
  }, [screen, paused, completionReport, updateSave]);

  // Keyboard shortcut H to collapse/expand bottom HUD dock while driving
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (screen !== 'driving') return;
      if (
        e.target instanceof HTMLElement &&
        ['input', 'textarea', 'select'].includes(e.target.tagName.toLowerCase())
      ) {
        return;
      }
      if (e.code === 'KeyH') {
        setDockCollapsed((c) => !c);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [screen]);

  const showToast = useCallback((msg: string) => {
    setStationToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setStationToast(null), 4200);
  }, []);

  const isJourneyUnlocked = useCallback(
    (journeyId: JourneyId) => {
      const j = JOURNEY_BY_ID[journeyId];
      if (!j || !j.price) return true;
      if (save.adminUnlockedAll) return true;
      if ((save.unlockedJourneys || []).includes(journeyId)) return true;
      if (journeyId === 'roller_coaster_ride' && save.unlockedTrains.includes('link_line_2')) return true;
      return false;
    },
    [save.adminUnlockedAll, save.unlockedJourneys, save.unlockedTrains]
  );

  const handleBuyTrain = useCallback(
    (trainId: TrainId) => {
      const target = TRAIN_BY_ID[trainId];
      if (!target) return;
      if (save.unlockedTrains.includes(trainId)) return;
      const effectivePrice = save.adminUnlockedAll ? 0 : target.price;
      if (save.points < effectivePrice) {
        showToast(
          `Need $${(effectivePrice - save.points).toLocaleString()} more points to buy ${target.name}.`
        );
        return;
      }
      updateSave((prev) => {
        const price = prev.adminUnlockedAll ? 0 : target.price;
        if (prev.unlockedTrains.includes(trainId) || prev.points < price) return prev;
        const nextJourneys = new Set<JourneyId>(prev.unlockedJourneys || []);
        if (trainId === 'link_line_2') {
          nextJourneys.add('roller_coaster_ride');
        }
        return {
          ...prev,
          points: prev.points - price,
          unlockedTrains: [...prev.unlockedTrains, trainId],
          unlockedJourneys: Array.from(nextJourneys),
          selectedTrainId: trainId,
        };
      });
      showToast(
        effectivePrice === 0
          ? `Admin Unlocked ${target.name} FREE!`
          : trainId === 'link_line_2'
          ? `Purchased ${target.name} + Roller Coaster Ride Bundle!`
          : `Purchased ${target.name} for $${effectivePrice.toLocaleString()}!`
      );
    },
    [save.adminUnlockedAll, save.points, save.unlockedTrains, showToast, updateSave]
  );

  const handleBuyJourney = useCallback(
    (journeyId: JourneyId) => {
      const target = JOURNEY_BY_ID[journeyId];
      if (!target || !target.price) return;
      if (isJourneyUnlocked(journeyId)) return;
      const effectivePrice = save.adminUnlockedAll ? 0 : target.price;
      if (save.points < effectivePrice) {
        showToast(
          `Need $${(effectivePrice - save.points).toLocaleString()} more to unlock this bundle.`
        );
        return;
      }
      updateSave((prev) => {
        const price = prev.adminUnlockedAll ? 0 : target.price || 0;
        if (prev.points < price) return prev;
        const nextTrains = new Set<TrainId>(prev.unlockedTrains);
        if (journeyId === 'roller_coaster_ride') {
          nextTrains.add('link_line_2');
        }
        const nextJourneys = new Set<JourneyId>(prev.unlockedJourneys || []);
        nextJourneys.add(journeyId);
        return {
          ...prev,
          points: prev.points - price,
          unlockedTrains: Array.from(nextTrains),
          unlockedJourneys: Array.from(nextJourneys),
          selectedJourneyId: journeyId,
          selectedTrainId: journeyId === 'roller_coaster_ride' ? 'link_line_2' : prev.selectedTrainId,
        };
      });
      showToast(
        effectivePrice === 0
          ? `Admin Unlocked ${target.name} FREE!`
          : `Unlocked ${target.name} + 2 Line Express Bundle!`
      );
    },
    [isJourneyUnlocked, save.adminUnlockedAll, save.points, showToast, updateSave]
  );

  const startDriving = useCallback(
    (journeyOverride?: JourneyId, trainOverride?: TrainId) => {
      const targetTrain = trainOverride ?? save.selectedTrainId;
      const targetJourney = journeyOverride ?? save.selectedJourneyId;
      updateSave((prev) => ({
        ...prev,
        selectedTrainId: targetTrain,
        selectedJourneyId: targetJourney,
        hasPlayedBefore: true,
      }));
      setCameraMode('cockpit');
      setPaused(false);
      setCompletionReport(null);
      setScreen('driving');
      window.setTimeout(() => {
        viewportRef.current?.unlockAudio();
        viewportRef.current?.resetRun();
      }, 45);
    },
    [save.selectedJourneyId, save.selectedTrainId, updateSave]
  );

  const handleJourneyComplete = useCallback(
    (summary: {
      elapsedSec: number;
      maxSpeedKmh: number;
      stopAccuracyM: number;
      stoppedIntermediateCount: number;
      overspeedPenaltySec: number;
      branchTaken: TrackBranch;
      playMode: 'driver' | 'passenger';
    }) => {
      const journey = JOURNEY_BY_ID[save.selectedJourneyId];
      const train = TRAIN_BY_ID[save.selectedTrainId];
      const perfectStop = summary.stopAccuracyM <= 28;
      const baseXp = journey.xpReward;
      const stopBonusXp = (perfectStop ? 160 : 75) + summary.stoppedIntermediateCount * 90;
      const safetyBonusXp = summary.overspeedPenaltySec < 3 ? 120 : 30;
      const totalXpEarned = baseXp + stopBonusXp + safetyBonusXp;
      const pointsEarned = 50;

      const prevLevel = save.level;
      const prevUnlocked = new Set<TrainId>(save.unlockedTrains);
      const nextXp = save.xp + totalXpEarned;
      const nextPoints = (save.points || 0) + pointsEarned;
      const nextCompletedCount = save.completedJourneysCount + 1;
      const nextLevel = computeLevelFromXp(nextXp).level;
      const nextUnlocked = evaluateUnlockedTrains(nextXp, nextCompletedCount, save.unlockedTrains);
      const newlyUnlockedTrains = nextUnlocked.filter((id) => !prevUnlocked.has(id));

      updateSave((prev) => {
        const prevRec = prev.journeyRecords[journey.id];
        return {
          ...prev,
          xp: nextXp,
          points: nextPoints,
          level: nextLevel,
          unlockedTrains: nextUnlocked,
          completedJourneysCount: nextCompletedCount,
          totalDistanceKm: Number((prev.totalDistanceKm + journey.distanceKm).toFixed(2)),
          perfectStops: prev.perfectStops + (perfectStop ? 1 : 0),
          maxSpeedReachedKmh: Math.max(prev.maxSpeedReachedKmh, Math.round(summary.maxSpeedKmh)),
          hasPlayedBefore: true,
          journeyRecords: {
            ...prev.journeyRecords,
            [journey.id]: {
              journeyId: journey.id,
              completions: (prevRec?.completions ?? 0) + 1,
              bestTimeSec: prevRec
                ? Math.min(prevRec.bestTimeSec, summary.elapsedSec)
                : summary.elapsedSec,
              bestStopAccuracyM: prevRec
                ? Math.min(prevRec.bestStopAccuracyM, summary.stopAccuracyM)
                : summary.stopAccuracyM,
              lastPlayedAt: Date.now(),
            },
          },
        };
      });

      // Record real gameplay run in unified Daily Challenges & Weekly/All-Time Leaderboards
      const nextEngagement = recordMaglevRunEngagement({
        playerName: signedInUser?.username || 'Engineer',
        journeyName: journey.name,
        trainName: train.name,
        maxSpeedKmh: summary.maxSpeedKmh,
        perfectStop,
        xpEarned: totalXpEarned,
        elapsedSec: summary.elapsedSec,
      });
      setEngagement(nextEngagement);

      setCompletionReport({
        journeyId: journey.id,
        journeyName: journey.name,
        trainId: train.id,
        trainName: train.name,
        playMode: 'driver',
        branchTaken: summary.branchTaken,
        elapsedSec: summary.elapsedSec,
        maxSpeedKmh: Math.round(summary.maxSpeedKmh),
        stopAccuracyM: Math.round(summary.stopAccuracyM),
        perfectStop,
        baseXp,
        stopBonusXp,
        safetyBonusXp,
        totalXpEarned,
        pointsEarned,
        previousLevel: prevLevel,
        newLevel: nextLevel,
        newlyUnlockedTrains,
      });
    },
    [save, signedInUser?.username, updateSave]
  );

  const handleClaimChallenge = useCallback(
    (challengeId: string) => {
      const result = claimDailyChallenge(challengeId);
      if (!result) return;
      setEngagement(result.state);
      updateSave((prev) => ({
        ...prev,
        xp: prev.xp + result.rewardXp,
        points: (prev.points || 0) + result.rewardPoints,
      }));
      showToast(`Challenge Claimed! +${result.rewardXp} XP & +$${result.rewardPoints}`);
    },
    [showToast, updateSave]
  );

  const updateSettings = useCallback(
    (patch: Partial<MaglevSettings>) => {
      updateSave((prev) => ({
        ...prev,
        settings: { ...prev.settings, ...patch },
      }));
    },
    [updateSave]
  );

  const toggleTheme = useCallback(() => {
    if (onToggleThemeMode) {
      onToggleThemeMode();
    } else {
      updateSettings({ theme: isLight ? 'dark' : 'light' });
    }
  }, [isLight, onToggleThemeMode, updateSettings]);

  const selectedTrain = TRAIN_BY_ID[save.selectedTrainId];
  const selectedJourney = JOURNEY_BY_ID[save.selectedJourneyId];
  const levelInfo = useMemo(() => computeLevelFromXp(save.xp), [save.xp]);
  const previewTrain = TRAIN_BY_ID[previewTrainId];
  const isPreviewUnlocked = save.unlockedTrains.includes(previewTrainId);
  const nextLockedTrain = useMemo(
    () => TRAINS.find((t) => !save.unlockedTrains.includes(t.id)) ?? null,
    [save.unlockedTrains]
  );

  const claimableChallengesCount = useMemo(
    () =>
      engagement.dailyChallenges.filter((c) => !c.claimed && c.progress >= c.target).length,
    [engagement.dailyChallenges]
  );

  const filteredTrains = useMemo(
    () =>
      TRAINS.filter((t) => {
        if (trainCategoryFilter === 'link') return t.id.startsWith('link_line_');
        if (trainCategoryFilter === 'trimet') return t.id.startsWith('trimet_');
        if (trainCategoryFilter === 'nyc') return t.id.startsWith('nyc_');
        if (trainCategoryFilter === 'maglev')
          return (
            !t.id.startsWith('nyc_') &&
            !t.id.startsWith('link_line_') &&
            !t.id.startsWith('trimet_')
          );
        return true;
      }),
    [trainCategoryFilter]
  );

  const leaderboardRows = useMemo(
    () => getFilteredLeaderboard(engagement, lbScope, 'maglev'),
    [engagement, lbScope]
  );

  const handleCopyShareSummary = useCallback(() => {
    const text = `YMAX FSim · MAGLEV | ${signedInUser?.username || 'Engineer'} · Level ${levelInfo.level} · ${save.unlockedTrains.length}/${TRAINS.length} Trains · Top Speed ${formatSpeedKmh(save.maxSpeedReachedKmh, true)} km/h · Streak ${engagement.streakDays}d!`;
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedShare(true);
    window.setTimeout(() => setCopiedShare(false), 2400);
  }, [engagement.streakDays, levelInfo.level, save.maxSpeedReachedKmh, save.unlockedTrains.length, signedInUser?.username]);

  return (
    <div className={`relative w-screen h-screen overflow-hidden select-none ${m3.bgPage}`}>
      {/* LIVE 3D WORLD VIEWPORT — Only mounted while actively driving (0% GPU usage on Main Menu!) */}
      {screen === 'driving' && (
        <MaglevViewport
          ref={viewportRef}
          trainId={save.selectedTrainId}
          journeyId={save.selectedJourneyId}
          playMode="driver"
          cameraMode={cameraMode}
          paused={paused || Boolean(completionReport)}
          demoMode={false}
          fastMode={fastMode || graphicsTier === 'low'}
          settings={{ ...save.settings, graphicsQuality: graphicsTier }}
          onTelemetry={setTelemetry}
          onCameraModeChange={setCameraMode}
          onTogglePause={() => {
            if (screen === 'driving' && !completionReport) {
              setPaused((p) => !p);
            }
          }}
          onJourneyComplete={handleJourneyComplete}
          onStationToast={showToast}
        />
      )}

      {/* =====================================================================
          SCREEN 1: MATERIAL 3 EXPRESSIVE MAIN MENU
         ===================================================================== */}
      {screen === 'menu' && (
        <div
          className={`fixed inset-0 z-20 flex flex-col justify-between ${m3.menuBackdrop} p-6 sm:p-10 lg:p-14 overflow-y-auto`}
        >
          {/* Top App Bar */}
          <header className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={onReturnToPortal}
                className={`inline-flex items-center gap-2 rounded-md px-4 py-2 text-xs font-bold transition cursor-pointer whitespace-nowrap ${m3.outlineBtn}`}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                <span>All Portals</span>
              </button>
              <div
                className={`hidden sm:flex items-center gap-2.5 rounded-md border px-4 py-2 text-xs font-mono-num ${m3.surface}`}
              >
                <span className="font-bold text-emerald-500">${save.points.toLocaleString()}</span>
                <span className={m3.textMuted}>·</span>
                <span className="font-semibold">Lvl {levelInfo.level}</span>
                <span className={m3.textMuted}>·</span>
                <span>
                  {save.unlockedTrains.length}/{TRAINS.length} Fleet
                </span>
                <span className={m3.textMuted}>·</span>
                <span className="inline-flex items-center gap-1 font-semibold text-amber-500">
                  <Flame className="w-3.5 h-3.5" />
                  {engagement.streakDays}d
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={toggleTheme}
                aria-label="Toggle Light or Dark Theme"
                className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-bold transition cursor-pointer ${m3.tonalBtn}`}
              >
                {isLight ? <Moon className="w-3.5 h-3.5" /> : <Sun className="w-3.5 h-3.5" />}
                <span>{isLight ? 'Dark' : 'Light'}</span>
              </button>

              {onOpenAuthModal && (
                <button
                  type="button"
                  onClick={() => onOpenAuthModal(signedInUser ? 'login' : 'signup')}
                  className={`inline-flex items-center gap-2 rounded-md px-4 py-2 text-xs font-bold transition cursor-pointer whitespace-nowrap ${m3.tonalBtn}`}
                >
                  {signedInUser ? (
                    <>
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                      <span>{signedInUser.username}</span>
                      <span className={`hidden md:inline text-[11px] ${m3.textMuted}`}>
                        · {cloudSyncStatus === 'syncing' ? 'Syncing' : 'Synced'}
                      </span>
                    </>
                  ) : (
                    <>
                      <LogIn className="w-3.5 h-3.5" />
                      <span>Sign In</span>
                    </>
                  )}
                </button>
              )}
            </div>
          </header>

          {/* Hero & Expressive Action Stack */}
          <div className="my-auto py-6 max-w-xl">
            <div className={`text-xs font-bold tracking-[0.24em] uppercase ${m3.textAccent}`}>
              YMAX FSIM · 35-TRAIN FLEET{fastMode ? ' · FAST MODE' : ''}
            </div>
            <h1 className="mt-2 font-display text-6xl sm:text-7xl lg:text-8xl font-bold tracking-tight leading-none">
              MAGLEV
            </h1>
            <p className={`mt-4 text-sm sm:text-base leading-relaxed max-w-md ${m3.textMuted}`}>
              Drive authentic Sound Transit Series 3, 10 TriMet Portland MAX trains, 15 NYC Subway R211s &amp; global SCMaglevs through Mt. Fuji tunnels, overhead catenary lines &amp; modern terminals.
            </p>

            {/* Primary Material 3 Navigation Stack */}
            <nav className="mt-7 flex flex-col gap-3 max-w-sm" aria-label="Main Menu">
              <button
                type="button"
                onClick={() => setJourneyPicker({ open: true })}
                className={`flex items-center justify-between rounded-md px-6 py-4 font-display text-base font-bold transition cursor-pointer ${m3.primaryBtn}`}
              >
                <span className="flex items-center gap-2.5">
                  <Play className="w-4 h-4 fill-current" />
                  {save.hasPlayedBefore ? 'Choose Journey & Drive' : 'Start Driving'}
                </span>
                <span className="font-mono-num text-xs font-bold opacity-85">
                  {selectedTrain.code} · {formatSpeedKmh(selectedTrain.maxSpeedKmh, true)} km/h
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setPreviewTrainId(save.selectedTrainId);
                  setScreen('trains');
                }}
                className={`flex items-center justify-between rounded-[22px] border px-5 py-3.5 text-sm font-bold transition cursor-pointer ${m3.surfaceElevated}`}
              >
                <span className="flex items-center gap-2.5">
                  <TrainFront className={`w-4 h-4 ${m3.textAccent}`} />
                  Train Dealership &amp; Fleet
                </span>
                <span className={`font-mono-num text-xs ${m3.textMuted}`}>
                  {save.unlockedTrains.length} / {TRAINS.length}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setScreen('journeys')}
                className={`flex items-center justify-between rounded-[22px] border px-5 py-3.5 text-sm font-bold transition cursor-pointer ${m3.surfaceElevated}`}
              >
                <span className="flex items-center gap-2.5">
                  <Map className={`w-4 h-4 ${m3.textAccent}`} />
                  Routes &amp; Mountain Tunnels
                </span>
                <span className={`font-mono-num text-xs ${m3.textMuted}`}>
                  {JOURNEYS.length} Routes
                </span>
              </button>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setEngagement(loadEngagementState());
                    setScreen('progression');
                  }}
                  className={`flex items-center justify-between rounded-[22px] border px-4 py-3.5 text-sm font-bold transition cursor-pointer ${m3.surfaceElevated}`}
                >
                  <span className="flex items-center gap-2">
                    <Trophy className={`w-4 h-4 ${m3.textAccent}`} />
                    <span>Hub &amp; Rank</span>
                  </span>
                  {claimableChallengesCount > 0 ? (
                    <span className="rounded-md bg-emerald-500 text-white px-2 py-0.5 text-[10px] font-bold">
                      {claimableChallengesCount}
                    </span>
                  ) : (
                    <span className={`font-mono-num text-xs ${m3.textAccent}`}>L{levelInfo.level}</span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => setScreen('settings')}
                  className={`flex items-center justify-between rounded-[22px] border px-4 py-3.5 text-sm font-bold transition cursor-pointer ${m3.surfaceElevated}`}
                >
                  <span className="flex items-center gap-2">
                    <Settings className={`w-4 h-4 ${m3.textAccent}`} />
                    <span>Settings</span>
                  </span>
                  <span className={`font-mono-num text-[11px] uppercase ${m3.textMuted}`}>
                    {save.settings.graphicsQuality}
                  </span>
                </button>
              </div>
            </nav>
          </div>

          {/* Bottom Loadout Footer */}
          <footer
            className={`flex flex-wrap items-center justify-between gap-4 border-t pt-4 text-xs ${
              isLight ? 'border-slate-300/80' : 'border-white/10'
            }`}
          >
            <div className="flex flex-wrap items-center gap-3">
              <span className="font-bold">{selectedTrain.name}</span>
              <span className={m3.textMuted}>·</span>
              <span className={`font-mono-num font-semibold ${m3.textAccent}`}>
                Top {formatSpeedKmh(selectedTrain.maxSpeedKmh)} km/h
              </span>
              <span className={m3.textMuted}>·</span>
              <span className={m3.textMuted}>
                {selectedTrain.usesCatenary ? 'Overhead Catenary' : selectedTrain.id.startsWith('nyc_') ? 'Third-Rail Subway' : 'Superconducting Maglev'}
              </span>
              <span className={m3.textMuted}>·</span>
              <span>{selectedJourney.name}</span>
            </div>
            <div className={`font-mono-num ${m3.textMuted}`}>
              E/Q Throttle · S Brake · Shift Boost · A/D Track Switch · 1-5 Camera
            </div>
          </footer>
        </div>
      )}

      {/* =====================================================================
          SCREEN 2: TRAIN DEALERSHIP & 3D SHOWROOM (35 Trains + TriMet MAX Tab)
         ===================================================================== */}
      {screen === 'trains' && (
        <div className={`fixed inset-0 z-30 flex flex-col overflow-hidden ${m3.bgPage}`}>
          <header
            className={`flex items-center justify-between gap-4 px-6 py-4 border-b shrink-0 ${m3.bgHeader}`}
          >
            <button
              type="button"
              onClick={() => setScreen('menu')}
              className={`inline-flex items-center gap-2 rounded-md px-4 py-2 text-xs font-bold cursor-pointer ${m3.outlineBtn}`}
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back to Menu
            </button>
            <h2 className="font-display text-lg font-bold tracking-tight">
              Fleet Dealership ({TRAINS.length} Trains)
            </h2>
            <div className="font-mono-num text-xs flex items-center gap-2.5">
              <span className="rounded-md bg-emerald-500/15 border border-emerald-500/40 px-3.5 py-1.5 font-bold text-emerald-500">
                ${save.points.toLocaleString()}
              </span>
              <button
                type="button"
                onClick={toggleTheme}
                className={`p-2 rounded-md cursor-pointer ${m3.tonalBtn}`}
                aria-label="Toggle Theme"
              >
                {isLight ? <Moon className="w-3.5 h-3.5" /> : <Sun className="w-3.5 h-3.5" />}
              </button>
            </div>
          </header>

          <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 min-h-0 overflow-y-auto lg:overflow-hidden">
            {/* Left: Interactive 3D Showroom + Technical Specifications */}
            <div
              className={`lg:col-span-7 flex flex-col border-b lg:border-b-0 lg:border-r min-h-[380px] ${
                isLight ? 'border-slate-200' : 'border-white/10'
              }`}
            >
              <div className="relative flex-1 min-h-[270px] bg-[#08101e]">
                <TrainPreviewCanvas trainId={previewTrainId} locked={!isPreviewUnlocked} />
                <div className="pointer-events-none absolute top-4 left-5">
                  <div className="font-mono-num text-xs text-cyan-300 font-semibold">
                    {previewTrain.code} · {previewTrain.carCount}-Car Consist ·{' '}
                    {previewTrain.usesCatenary
                      ? 'Overhead Catenary Pantograph'
                      : previewTrain.id.startsWith('nyc_')
                      ? 'Third-Rail Subway'
                      : 'SCMaglev Guideway'}
                  </div>
                  <h3 className="font-display text-2xl sm:text-3xl font-bold text-white mt-0.5">
                    {previewTrain.name}
                  </h3>
                  <div className="text-xs text-slate-300 mt-0.5">{previewTrain.subtitle}</div>
                </div>
                <div className="pointer-events-none absolute bottom-3 left-5 text-[11px] text-slate-400">
                  Drag to orbit 3D model · Scroll to zoom
                </div>
                {!isPreviewUnlocked && (
                  <div className="pointer-events-none absolute top-4 right-5 rounded-md border border-amber-400/60 bg-[#1a1207]/90 px-3.5 py-1.5 text-xs font-bold text-amber-200 flex items-center gap-1.5 font-mono-num">
                    <Lock className="w-3.5 h-3.5" />
                    ${previewTrain.price.toLocaleString()}
                  </div>
                )}
              </div>

              {/* Specifications Surface */}
              <div className={`p-5 sm:p-6 border-t space-y-4 ${m3.surface}`}>
                <p className={`text-sm leading-relaxed ${m3.textMuted}`}>
                  {previewTrain.description}
                </p>

                <div className="grid grid-cols-3 gap-4">
                  <div>
                    <div className="flex justify-between text-xs mb-1.5">
                      <span className={m3.textMuted}>Top Speed</span>
                      <span className={`font-mono-num font-bold ${m3.textAccent}`}>
                        {formatSpeedKmh(previewTrain.maxSpeedKmh)} km/h
                      </span>
                    </div>
                    <div className={`h-2 rounded-full overflow-hidden ${isLight ? 'bg-slate-200' : 'bg-slate-800'}`}>
                      <div
                        className="h-full bg-[#3b82b6] rounded-full"
                        style={{ width: `${Math.min(100, (previewTrain.maxSpeedKmh / 500) * 100)}%` }}
                      />
                    </div>
                  </div>
                  <div>
                    <div className="flex justify-between text-xs mb-1.5">
                      <span className={m3.textMuted}>Acceleration</span>
                      <span className="font-mono-num font-bold">{previewTrain.accelRating}/100</span>
                    </div>
                    <div className={`h-2 rounded-full overflow-hidden ${isLight ? 'bg-slate-200' : 'bg-slate-800'}`}>
                      <div
                        className="h-full bg-sky-500 rounded-full"
                        style={{ width: `${previewTrain.accelRating}%` }}
                      />
                    </div>
                  </div>
                  <div>
                    <div className="flex justify-between text-xs mb-1.5">
                      <span className={m3.textMuted}>Braking</span>
                      <span className="font-mono-num font-bold">{previewTrain.brakeRating}/100</span>
                    </div>
                    <div className={`h-2 rounded-full overflow-hidden ${isLight ? 'bg-slate-200' : 'bg-slate-800'}`}>
                      <div
                        className="h-full bg-emerald-500 rounded-full"
                        style={{ width: `${previewTrain.brakeRating}%` }}
                      />
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <div className="text-xs">
                    {isPreviewUnlocked ? (
                      <span className="text-emerald-500 font-bold">
                        Owned · Ready for Service · 3D Glass Cockpit
                      </span>
                    ) : (
                      <span className="text-amber-500 font-bold font-mono-num">
                        Price: ${previewTrain.price.toLocaleString()} · Earn +$1/sec &amp; +$50/run
                      </span>
                    )}
                  </div>
                  {isPreviewUnlocked ? (
                    <div className="flex items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() =>
                          updateSave((prev) => ({ ...prev, selectedTrainId: previewTrain.id }))
                        }
                        className={`rounded-md px-4 py-2 text-xs font-bold cursor-pointer ${m3.tonalBtn}`}
                      >
                        {save.selectedTrainId === previewTrain.id ? 'Selected' : 'Select Train'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setJourneyPicker({ open: true, trainId: previewTrain.id })}
                        className={`rounded-md px-5 py-2 text-xs font-bold cursor-pointer ${m3.primaryBtn}`}
                      >
                        Choose Journey &amp; Drive
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleBuyTrain(previewTrain.id)}
                      disabled={!save.adminUnlockedAll && save.points < previewTrain.price}
                      className={`rounded-md px-5 py-2.5 text-xs font-bold font-mono-num transition ${
                        save.adminUnlockedAll || save.points >= previewTrain.price
                          ? 'bg-emerald-500 hover:bg-emerald-400 text-white cursor-pointer'
                          : 'bg-amber-500/15 border border-amber-500/40 text-amber-500 cursor-not-allowed'
                      }`}
                    >
                      {save.adminUnlockedAll
                        ? 'Unlock FREE (Admin)'
                        : save.points >= previewTrain.price
                        ? `Buy · $${previewTrain.price.toLocaleString()}`
                        : `Need $${(previewTrain.price - save.points).toLocaleString()} More`}
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Right: Material 3 Segmented Fleet List */}
            <div className="lg:col-span-5 p-5 sm:p-6 overflow-y-auto space-y-3">
              <div className="flex flex-wrap items-center gap-1.5 mb-2">
                {(
                  [
                    { id: 'all', label: `All (${TRAINS.length})` },
                    { id: 'link', label: 'Series 3 (4)' },
                    { id: 'trimet', label: 'TriMet MAX (10)' },
                    { id: 'maglev', label: 'Maglev (6)' },
                    { id: 'nyc', label: 'NYC (15)' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setTrainCategoryFilter(tab.id)}
                    className={`rounded-md px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                      trainCategoryFilter === tab.id ? m3.primaryBtn : m3.outlineBtn
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {filteredTrains.map((train) => {
                const unlocked = save.unlockedTrains.includes(train.id);
                const isSelected = save.selectedTrainId === train.id;
                const isViewing = previewTrainId === train.id;
                const canAfford = save.adminUnlockedAll || save.points >= train.price;
                return (
                  <button
                    key={train.id}
                    type="button"
                    onClick={() => setPreviewTrainId(train.id)}
                    className={`w-full text-left rounded-[22px] p-4 border transition cursor-pointer ${
                      isViewing
                        ? isLight
                          ? 'bg-[#e3f2fc] border-[#00618a]'
                          : 'bg-[#192b47] border-[#5cd6f5]'
                        : train.isSpecialEdition
                        ? isLight
                          ? 'bg-[#edf9f7] border-teal-500/60'
                          : 'bg-[#102533] border-teal-400/50'
                        : m3.surface
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className="w-3.5 h-3.5 rounded-full shrink-0"
                          style={{ backgroundColor: train.accentColor }}
                        />
                        <span className="font-display font-bold text-sm truncate">
                          {train.name}
                        </span>
                      </div>
                      <span className={`font-mono-num text-xs font-bold shrink-0 ${m3.textAccent}`}>
                        {formatSpeedKmh(train.maxSpeedKmh, true)} km/h
                      </span>
                    </div>
                    <div className={`mt-1.5 flex items-center justify-between text-xs ${m3.textMuted}`}>
                      <span className="font-mono-num">
                        {train.usesCatenary ? 'Catenary · ' : ''}
                        {unlocked
                          ? isSelected
                            ? 'Owned · Active'
                            : 'Owned'
                          : `$${train.price.toLocaleString()}`}
                      </span>
                      {!unlocked ? (
                        <span
                          className={`inline-flex items-center gap-1 font-bold ${
                            canAfford ? 'text-emerald-500' : 'text-amber-500'
                          }`}
                        >
                          <Lock className="w-3.5 h-3.5" />
                          {save.adminUnlockedAll ? 'FREE' : canAfford ? 'Can Buy' : 'Locked'}
                        </span>
                      ) : isSelected ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                      ) : null}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          SCREEN 3: JOURNEY SELECTION (Driver Only — Passenger Mode Removed)
         ===================================================================== */}
      {screen === 'journeys' && (
        <div className={`fixed inset-0 z-30 flex flex-col overflow-hidden ${m3.bgPage}`}>
          <header
            className={`flex items-center justify-between gap-4 px-6 py-4 border-b shrink-0 ${m3.bgHeader}`}
          >
            <button
              type="button"
              onClick={() => setScreen('menu')}
              className={`inline-flex items-center gap-2 rounded-md px-4 py-2 text-xs font-bold cursor-pointer ${m3.outlineBtn}`}
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back to Menu
            </button>
            <h2 className="font-display text-lg font-bold tracking-tight">Route Selection</h2>
            <div className="flex items-center gap-2.5 text-xs font-mono-num">
              <span className={m3.textMuted}>
                Train: <strong className={isLight ? 'text-slate-900' : 'text-white'}>{selectedTrain.name}</strong>
              </span>
              <button
                type="button"
                onClick={toggleTheme}
                className={`p-2 rounded-md cursor-pointer ${m3.tonalBtn}`}
                aria-label="Toggle Theme"
              >
                {isLight ? <Moon className="w-3.5 h-3.5" /> : <Sun className="w-3.5 h-3.5" />}
              </button>
            </div>
          </header>

          <div className="flex-1 overflow-y-auto p-6 sm:p-8">
            <div className="max-w-6xl mx-auto grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {JOURNEYS.map((j) => {
                const record = save.journeyRecords[j.id];
                const isActive = save.selectedJourneyId === j.id;
                const unlocked = isJourneyUnlocked(j.id);
                return (
                  <div
                    key={j.id}
                    className={`rounded-lg border p-5 flex flex-col justify-between transition ${
                      isActive
                        ? isLight
                          ? 'bg-[#e6f3fc] border-[#00618a]'
                          : 'bg-[#172844] border-[#5cd6f5]'
                        : m3.surfaceElevated
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between text-xs mb-2">
                        <span className={`font-bold ${m3.textAccent}`}>{j.regionName}</span>
                        <span className={`font-mono-num ${m3.textMuted}`}>
                          {j.isInfinite ? '∞ Infinite' : `${j.distanceKm} km`} · +{j.xpReward} XP
                        </span>
                      </div>
                      <h3 className="font-display text-xl font-bold">{j.name}</h3>
                      <div className={`mt-1 text-xs ${m3.textMuted}`}>
                        {j.startStation} → {j.endStation}
                      </div>
                      <p className={`mt-3 text-xs leading-relaxed ${m3.textMuted}`}>
                        {j.description}
                      </p>

                      <div
                        className={`mt-4 space-y-1.5 border-t pt-3 ${
                          isLight ? 'border-slate-200' : 'border-white/10'
                        }`}
                      >
                        {j.highlights.map((h) => (
                          <div key={h} className="text-xs">
                            · {h}
                          </div>
                        ))}
                      </div>
                    </div>

                    <div
                      className={`mt-5 pt-3 border-t space-y-3 ${
                        isLight ? 'border-slate-200' : 'border-white/10'
                      }`}
                    >
                      <div className={`flex items-center justify-between text-xs font-mono-num ${m3.textMuted}`}>
                        <span>
                          Limit:{' '}
                          {j.maxTrackLimitKmh >= 1_000_000_000
                            ? '∞ WARP'
                            : `${j.maxTrackLimitKmh} km/h`}
                        </span>
                        <span>
                          {record
                            ? `Done ${record.completions}x · Best ${formatDuration(record.bestTimeSec)}`
                            : j.difficulty}
                        </span>
                      </div>
                      {unlocked ? (
                        <button
                          type="button"
                          onClick={() => startDriving(j.id)}
                          className={`w-full rounded-md font-display text-xs font-bold py-3 transition cursor-pointer ${m3.primaryBtn}`}
                        >
                          Drive Route
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleBuyJourney(j.id)}
                          className="w-full rounded-md border border-rose-500/60 bg-rose-500/15 hover:bg-rose-500/25 text-rose-500 font-display text-xs font-bold py-3 transition cursor-pointer"
                        >
                          Unlock Bundle ($100B)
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

      {/* =====================================================================
          SCREEN 4: PROGRESSION, DAILY CHALLENGES, LEADERBOARDS & SHARE HUB
         ===================================================================== */}
      {screen === 'progression' && (
        <div className={`fixed inset-0 z-30 flex flex-col overflow-hidden ${m3.bgPage}`}>
          <header
            className={`flex items-center justify-between gap-4 px-6 py-4 border-b shrink-0 ${m3.bgHeader}`}
          >
            <button
              type="button"
              onClick={() => setScreen('menu')}
              className={`inline-flex items-center gap-2 rounded-md px-4 py-2 text-xs font-bold cursor-pointer ${m3.outlineBtn}`}
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back to Menu
            </button>
            <h2 className="font-display text-lg font-bold tracking-tight">
              Driver Hub · Challenges &amp; Rank
            </h2>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  downloadYmaxShareCard({
                    playerName: signedInUser?.username || 'Engineer',
                    headline: `MAGLEV · Level ${levelInfo.level}`,
                    subtitle: `${save.unlockedTrains.length}/${TRAINS.length} Trains Unlocked`,
                    streakDays: engagement.streakDays,
                    stats: [
                      { label: 'Total XP', value: save.xp.toLocaleString() },
                      { label: 'Journeys', value: String(save.completedJourneysCount) },
                      { label: 'Top Speed', value: `${formatSpeedKmh(save.maxSpeedReachedKmh, true)}` },
                      { label: 'Distance', value: `${save.totalDistanceKm.toFixed(0)} km` },
                    ],
                  })
                }
                className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-bold cursor-pointer ${m3.tonalBtn}`}
              >
                <Download className="w-3.5 h-3.5" />
                <span>Share Card</span>
              </button>
              <button
                type="button"
                onClick={handleCopyShareSummary}
                className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-bold cursor-pointer ${m3.outlineBtn}`}
              >
                <Copy className="w-3.5 h-3.5" />
                <span>{copiedShare ? 'Copied!' : 'Copy Stats'}</span>
              </button>
            </div>
          </header>

          <div className="flex-1 overflow-y-auto p-6 sm:p-8">
            <div className="max-w-5xl mx-auto space-y-6">
              {/* Segmented M3 Tabs */}
              <div className="flex flex-wrap items-center gap-2">
                {(
                  [
                    { id: 'career', label: 'Career & Fleet' },
                    { id: 'challenges', label: `Daily Challenges (${claimableChallengesCount} ready)` },
                    { id: 'leaderboards', label: 'Leaderboards' },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setHubTab(t.id)}
                    className={`rounded-md px-5 py-2.5 text-xs font-bold transition cursor-pointer ${
                      hubTab === t.id ? m3.primaryBtn : m3.outlineBtn
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              {hubTab === 'career' && (
                <>
                  <div className={`rounded-lg border p-6 ${m3.surfaceElevated}`}>
                    <div className="flex flex-wrap items-end justify-between gap-4">
                      <div>
                        <div className={`text-xs font-bold uppercase tracking-wider ${m3.textAccent}`}>
                          Maglev Engineer Rank · {engagement.streakDays}-Day Streak
                        </div>
                        <div className="font-display text-4xl font-bold mt-1">
                          Level {levelInfo.level}
                        </div>
                      </div>
                      <div className="text-right font-mono-num">
                        <div className={`text-lg font-bold ${m3.textAccent}`}>
                          {save.xp.toLocaleString()} Total XP
                        </div>
                        <div className={`text-xs ${m3.textMuted}`}>
                          {levelInfo.currentLevelXp.toLocaleString()} /{' '}
                          {levelInfo.nextLevelXp.toLocaleString()} XP to Level {levelInfo.level + 1}
                        </div>
                      </div>
                    </div>
                    <div
                      className={`mt-4 h-3 rounded-full overflow-hidden ${
                        isLight ? 'bg-slate-200' : 'bg-slate-800'
                      }`}
                    >
                      <div
                        className="h-full bg-gradient-to-r from-[#2f6f9f] to-[#5fa4dc] rounded-full transition-all"
                        style={{ width: `${levelInfo.progressPct}%` }}
                      />
                    </div>

                    <div
                      className={`mt-6 grid grid-cols-2 sm:grid-cols-4 gap-4 border-t pt-5 ${
                        isLight ? 'border-slate-200' : 'border-white/10'
                      }`}
                    >
                      <div>
                        <div className={`text-xs ${m3.textMuted}`}>Completed Journeys</div>
                        <div className="font-mono-num text-2xl font-bold mt-1">
                          {save.completedJourneysCount}
                        </div>
                      </div>
                      <div>
                        <div className={`text-xs ${m3.textMuted}`}>Distance Driven</div>
                        <div className="font-mono-num text-2xl font-bold mt-1">
                          {save.totalDistanceKm.toFixed(1)} km
                        </div>
                      </div>
                      <div>
                        <div className={`text-xs ${m3.textMuted}`}>Top Speed Reached</div>
                        <div className={`font-mono-num text-xl font-bold mt-1 ${m3.textAccent}`}>
                          {formatSpeedKmh(save.maxSpeedReachedKmh, true)} km/h
                        </div>
                      </div>
                      <div>
                        <div className={`text-xs ${m3.textMuted}`}>Points Balance</div>
                        <div className="font-mono-num text-2xl font-bold text-emerald-500 mt-1">
                          ${save.points.toLocaleString()}
                        </div>
                      </div>
                    </div>
                  </div>

                  {nextLockedTrain && (
                    <div
                      className={`rounded-lg border p-5 flex flex-wrap items-center justify-between gap-4 ${m3.surfaceContainer}`}
                    >
                      <div>
                        <div className={`text-xs font-bold ${m3.textAccent}`}>Next Train Available</div>
                        <div className="font-display text-xl font-bold mt-0.5">
                          {nextLockedTrain.name} ({formatSpeedKmh(nextLockedTrain.maxSpeedKmh, true)} km/h)
                        </div>
                        <div className={`text-xs mt-1 ${m3.textMuted}`}>
                          {nextLockedTrain.unlockSummary}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setPreviewTrainId(nextLockedTrain.id);
                          setScreen('trains');
                        }}
                        className={`rounded-md font-bold text-xs px-5 py-2.5 cursor-pointer ${m3.primaryBtn}`}
                      >
                        Open Dealership
                      </button>
                    </div>
                  )}

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                    {TRAINS.map((t) => {
                      const unlocked = save.unlockedTrains.includes(t.id);
                      return (
                        <div
                          key={t.id}
                          className={`rounded-[20px] border p-4 flex items-center justify-between gap-3 ${m3.surface}`}
                        >
                          <div>
                            <div className="font-display font-bold text-sm">
                              {t.name} · {formatSpeedKmh(t.maxSpeedKmh, true)} km/h
                            </div>
                            <div className={`text-xs mt-0.5 ${m3.textMuted}`}>{t.unlockSummary}</div>
                          </div>
                          {unlocked ? (
                            <span className="text-xs font-bold text-emerald-500 flex items-center gap-1 shrink-0">
                              <CheckCircle2 className="w-4 h-4" /> Owned
                            </span>
                          ) : (
                            <span className="text-xs font-bold text-amber-500 flex items-center gap-1 shrink-0 font-mono-num">
                              <Lock className="w-3.5 h-3.5" /> ${t.price.toLocaleString()}
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </>
              )}

              {hubTab === 'challenges' && (
                <div className="space-y-4">
                  <div className={`rounded-lg border p-5 ${m3.surfaceContainer}`}>
                    <div className="flex items-center justify-between">
                      <div>
                        <div className={`text-xs font-bold uppercase tracking-wider ${m3.textAccent}`}>
                          Daily Rotation · {engagement.dayKey}
                        </div>
                        <h3 className="font-display text-xl font-bold mt-0.5">
                          Real Gameplay Challenges
                        </h3>
                      </div>
                      <div className="inline-flex items-center gap-1.5 rounded-md bg-amber-500/15 border border-amber-500/40 px-3.5 py-1.5 text-xs font-bold text-amber-500">
                        <Flame className="w-4 h-4" />
                        {engagement.streakDays}-Day Streak
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {engagement.dailyChallenges.map((c) => {
                      const pct = Math.min(100, Math.round((c.progress / Math.max(1, c.target)) * 100));
                      const complete = c.progress >= c.target;
                      return (
                        <div
                          key={c.id}
                          className={`rounded-lg border p-5 flex flex-col justify-between gap-4 ${m3.surfaceElevated}`}
                        >
                          <div>
                            <div className="flex items-center justify-between text-xs mb-1.5">
                              <span className={`font-bold uppercase ${m3.textAccent}`}>
                                {c.game === 'maglev' ? 'MAGLEV' : 'yMax flight'}
                              </span>
                              <span className="font-mono-num font-bold text-emerald-500">
                                +{c.rewardXp} XP · +${c.rewardPoints}
                              </span>
                            </div>
                            <h4 className="font-display text-base font-bold">{c.title}</h4>
                            <p className={`text-xs mt-1 ${m3.textMuted}`}>{c.description}</p>
                          </div>

                          <div className="space-y-2.5">
                            <div className="flex justify-between text-xs font-mono-num">
                              <span className={m3.textMuted}>Progress</span>
                              <span className="font-bold">
                                {c.progress.toLocaleString()} / {c.target.toLocaleString()} {c.unit}
                              </span>
                            </div>
                            <div
                              className={`h-2 rounded-full overflow-hidden ${
                                isLight ? 'bg-slate-200' : 'bg-slate-800'
                              }`}
                            >
                              <div
                                className="h-full bg-emerald-500 rounded-full transition-all"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                            {c.claimed ? (
                              <div className="text-xs font-bold text-emerald-500 flex items-center gap-1.5">
                                <CheckCircle2 className="w-4 h-4" /> Reward Claimed
                              </div>
                            ) : complete ? (
                              <button
                                type="button"
                                onClick={() => handleClaimChallenge(c.id)}
                                className={`w-full rounded-md py-2.5 text-xs font-bold cursor-pointer ${m3.primaryBtn}`}
                              >
                                Claim +{c.rewardXp} XP &amp; +${c.rewardPoints}
                              </button>
                            ) : (
                              <div className={`text-xs ${m3.textMuted}`}>
                                Play real runs to progress this challenge.
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {hubTab === 'leaderboards' && (
                <div className={`rounded-lg border p-6 space-y-4 ${m3.surfaceElevated}`}>
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="font-display text-xl font-bold">MAGLEV Leaderboards</h3>
                      <p className={`text-xs ${m3.textMuted}`}>
                        Recorded automatically from completed runs (no fake entries).
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setLbScope('weekly')}
                        className={`rounded-md px-3.5 py-1.5 text-xs font-bold cursor-pointer ${
                          lbScope === 'weekly' ? m3.primaryBtn : m3.outlineBtn
                        }`}
                      >
                        This Week
                      </button>
                      <button
                        type="button"
                        onClick={() => setLbScope('all_time')}
                        className={`rounded-md px-3.5 py-1.5 text-xs font-bold cursor-pointer ${
                          lbScope === 'all_time' ? m3.primaryBtn : m3.outlineBtn
                        }`}
                      >
                        All-Time
                      </button>
                    </div>
                  </div>

                  {leaderboardRows.length === 0 ? (
                    <div className={`rounded-[20px] border p-8 text-center text-sm ${m3.surfaceContainer}`}>
                      Complete your first MAGLEV journey to post a verified score on the{' '}
                      {lbScope === 'weekly' ? 'weekly' : 'all-time'} leaderboard!
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {leaderboardRows.map((row, idx) => (
                        <div
                          key={row.id}
                          className={`flex items-center justify-between gap-4 rounded-[18px] border px-4 py-3 text-xs ${m3.surface}`}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <span
                              className={`w-7 h-7 rounded-md flex items-center justify-center font-mono-num font-bold shrink-0 ${
                                idx === 0
                                  ? 'bg-amber-400 text-slate-950'
                                  : idx === 1
                                  ? 'bg-slate-300 text-slate-950'
                                  : idx === 2
                                  ? 'bg-amber-700 text-white'
                                  : m3.surfaceContainer
                              }`}
                            >
                              {idx + 1}
                            </span>
                            <div className="min-w-0">
                              <div className="font-bold truncate">{row.playerName}</div>
                              <div className={`text-[11px] truncate ${m3.textMuted}`}>{row.label}</div>
                            </div>
                          </div>
                          <span className={`font-mono-num font-bold shrink-0 ${m3.textAccent}`}>
                            {row.metricDisplay}
                          </span>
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

      {/* =====================================================================
          SCREEN 5: SETTINGS (Material 3 Dark/Light Theme, Graphics, Audio)
         ===================================================================== */}
      {screen === 'settings' && (
        <div className={`fixed inset-0 z-30 flex flex-col overflow-hidden ${m3.bgPage}`}>
          <header
            className={`flex items-center justify-between gap-4 px-6 py-4 border-b shrink-0 ${m3.bgHeader}`}
          >
            <button
              type="button"
              onClick={() => setScreen('menu')}
              className={`inline-flex items-center gap-2 rounded-md px-4 py-2 text-xs font-bold cursor-pointer ${m3.outlineBtn}`}
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back to Menu
            </button>
            <h2 className="font-display text-lg font-bold tracking-tight">Simulator Settings</h2>
            <div className={`text-xs ${m3.textMuted}`}>Auto-saved</div>
          </header>

          <div className="flex-1 overflow-y-auto p-6 sm:p-8">
            <div className="max-w-2xl mx-auto space-y-5">
              {/* Material 3 Appearance */}
              <div className={`rounded-lg border p-6 space-y-4 ${m3.surfaceElevated}`}>
                <div className="flex items-center gap-2 text-sm font-bold">
                  {isLight ? <Sun className="w-4 h-4 text-amber-500" /> : <Moon className="w-4 h-4 text-cyan-400" />}
                  Material 3 Theme
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => updateSettings({ theme: 'dark' })}
                    className={`rounded-md py-3 text-xs font-bold flex items-center justify-center gap-2 cursor-pointer transition ${
                      !isLight ? m3.primaryBtn : m3.outlineBtn
                    }`}
                  >
                    <Moon className="w-4 h-4" /> Dark Theme
                  </button>
                  <button
                    type="button"
                    onClick={() => updateSettings({ theme: 'light' })}
                    className={`rounded-md py-3 text-xs font-bold flex items-center justify-center gap-2 cursor-pointer transition ${
                      isLight ? m3.primaryBtn : m3.outlineBtn
                    }`}
                  >
                    <Sun className="w-4 h-4" /> Light Theme
                  </button>
                </div>
              </div>

              {/* Graphics Preset */}
              <div className={`rounded-lg border p-6 space-y-4 ${m3.surfaceElevated}`}>
                <div className="flex items-center gap-2 text-sm font-bold">
                  <Sliders className={`w-4 h-4 ${m3.textAccent}`} />
                  Graphics &amp; Performance
                </div>
                <div className="grid grid-cols-3 gap-2.5">
                  {(['low', 'medium', 'high'] as GraphicsQuality[]).map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => updateSettings({ graphicsQuality: q })}
                      className={`rounded-md py-2.5 text-xs font-bold uppercase tracking-wider transition cursor-pointer ${
                        save.settings.graphicsQuality === q ? m3.primaryBtn : m3.outlineBtn
                      }`}
                    >
                      {q}
                    </button>
                  ))}
                </div>

                <label className="flex items-center justify-between pt-2 text-sm cursor-pointer">
                  <span>3D High-Speed Slipstream &amp; Mach Ring Animations</span>
                  <input
                    type="checkbox"
                    checked={save.settings.speedEffectsEnabled}
                    onChange={(e) => updateSettings({ speedEffectsEnabled: e.target.checked })}
                    className="h-4 w-4 accent-cyan-500"
                  />
                </label>

                <label
                  className={`flex items-center justify-between pt-3 border-t text-sm cursor-pointer ${
                    isLight ? 'border-slate-200' : 'border-white/10'
                  }`}
                >
                  <div>
                    <div className="flex items-center gap-2 font-semibold">
                      <Hand className={`w-4 h-4 ${m3.textAccent}`} />
                      <span>Touchscreen Controls Mode</span>
                    </div>
                    <div className={`text-xs ${m3.textMuted}`}>
                      On-screen touch throttle, brake &amp; track-switch buttons.
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={Boolean(save.settings.touchscreenMode)}
                    onChange={(e) => updateSettings({ touchscreenMode: e.target.checked })}
                    className="h-4 w-4 accent-cyan-500 shrink-0"
                  />
                </label>

                <div className="space-y-1.5">
                  <div className={`flex justify-between text-xs ${m3.textMuted}`}>
                    <span>Free Camera Sensitivity</span>
                    <span className="font-mono-num font-bold">
                      {save.settings.cameraSensitivity.toFixed(1)}x
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.4}
                    max={2.0}
                    step={0.1}
                    value={save.settings.cameraSensitivity}
                    onChange={(e) => updateSettings({ cameraSensitivity: Number(e.target.value) })}
                    className="w-full sim-slider"
                  />
                </div>
              </div>

              {/* Audio Mixer */}
              <div className={`rounded-lg border p-6 space-y-4 ${m3.surfaceElevated}`}>
                <div className="flex items-center gap-2 text-sm font-bold">
                  <Volume2 className={`w-4 h-4 ${m3.textAccent}`} />
                  Audio Mixer
                </div>
                {(
                  [
                    ['masterVolume', 'Master Volume'],
                    ['motorVolume', 'Motor & Braking Hum'],
                    ['ambienceVolume', 'Wind, Track & Tunnel Ambience'],
                    ['uiVolume', 'Station Chimes & Alerts'],
                  ] as const
                ).map(([key, label]) => (
                  <div key={key} className="space-y-1">
                    <div className={`flex justify-between text-xs ${m3.textMuted}`}>
                      <span>{label}</span>
                      <span className="font-mono-num font-bold">
                        {Math.round(save.settings[key] * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={save.settings[key]}
                      onChange={(e) => updateSettings({ [key]: Number(e.target.value) })}
                      className="w-full sim-slider"
                    />
                  </div>
                ))}

                <label className="flex items-center justify-between pt-2 text-sm cursor-pointer">
                  <span>Spoken Station Announcements</span>
                  <input
                    type="checkbox"
                    checked={save.settings.voiceAnnouncements}
                    onChange={(e) => updateSettings({ voiceAnnouncements: e.target.checked })}
                    className="h-4 w-4 accent-cyan-500"
                  />
                </label>
              </div>

              {/* Reset Local Progress */}
              <div
                className={`rounded-lg border p-6 flex items-center justify-between gap-4 ${m3.surfaceElevated}`}
              >
                <div>
                  <div className="text-sm font-bold">Reset MAGLEV Progress</div>
                  <div className={`text-xs ${m3.textMuted}`}>
                    Resets level, XP, and unlocked trains back to MAGLEV STARTER.
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const fresh = createDefaultMaglevSave();
                    saveMaglevSave(fresh);
                    setSave(fresh);
                    onSaveChanged?.(fresh);
                  }}
                  className="rounded-md border border-rose-500/50 bg-rose-500/10 hover:bg-rose-500/20 px-4 py-2 text-xs font-bold text-rose-500 cursor-pointer"
                >
                  Reset Save
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          SCREEN 6: DRIVER COCKPIT HUD (Material 3 Expressive, Pure Driver Mode)
         ===================================================================== */}
      {screen === 'driving' && (
        <>
          {/* MATERIAL 3 EXPRESSIVE TOP TELEMETRY STRIP */}
          <div className="fixed top-3 left-3 right-3 z-20 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
            {/* Left: Corridor & Next Station Pill */}
            <div
              className={`pointer-events-auto flex items-center gap-3.5 rounded-lg border px-4 py-2 text-xs shadow-sm ${m3.hudPanel}`}
            >
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-2xl bg-[#3b82b6] text-white flex items-center justify-center shrink-0">
                  <TrainFront className="w-4 h-4" />
                </div>
                <div>
                  <div className="font-display font-extrabold text-xs sm:text-sm leading-tight">
                    {selectedJourney.name}
                  </div>
                  <div className={`text-[11px] ${m3.textMuted}`}>
                    {selectedTrain.name}
                    {telemetry.inTunnel ? ' · Tunnel' : telemetry.onBridge ? ' · Bridge' : ''}
                  </div>
                </div>
              </div>
              <div className={`hidden sm:block h-7 w-px ${isLight ? 'bg-slate-300' : 'bg-white/15'}`} />
              <div className="hidden sm:block">
                <div className={`text-[10px] font-bold uppercase tracking-wider ${m3.textMuted}`}>
                  Next Station
                </div>
                <div className="font-bold flex items-center gap-2">
                  <span className={m3.textAccent}>{telemetry.nextStationName}</span>
                  <span className="font-mono-num">
                    {telemetry.distanceToNextStationM >= 1000
                      ? `${(telemetry.distanceToNextStationM / 1000).toFixed(2)} km`
                      : `${Math.round(telemetry.distanceToNextStationM)} m`}
                  </span>
                </div>
              </div>
            </div>

            {/* Center: Signal Speed Limit & Active Alerts */}
            <div className="flex items-center gap-2">
              <div
                className={`rounded-2xl border px-3.5 py-1.5 text-center font-mono-num shadow-sm ${
                  telemetry.overspeed
                    ? 'border-rose-500 bg-rose-600 text-white'
                    : m3.hudPanel
                }`}
              >
                <div className="text-[9px] font-bold uppercase tracking-wider opacity-75">
                  Track Limit
                </div>
                <div className="text-sm font-black leading-tight">
                  {telemetry.speedLimitKmh >= 1_000_000_000
                    ? '∞ WARP'
                    : `${telemetry.speedLimitKmh} km/h`}
                </div>
              </div>
              {telemetry.overspeed && (
                <div className="rounded-md bg-rose-600 px-3.5 py-1.5 text-xs font-extrabold text-white flex items-center gap-1.5 shadow-md">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>OVERSPEED — BRAKE (S)</span>
                </div>
              )}
              {telemetry.inStationZone && telemetry.stationStopState !== 'boarding' && (
                <div className="rounded-md bg-emerald-600 px-3.5 py-1.5 text-xs font-extrabold text-white shadow-md">
                  STATION ZONE — BRAKE TO STOP (S)
                </div>
              )}
              {telemetry.stationStopState === 'boarding' && (
                <div className="rounded-md bg-[#3b82b6] px-3.5 py-1.5 text-xs font-extrabold text-white shadow-md">
                  BOARDING · {Math.ceil(telemetry.boardingCountdownSec)}s
                </div>
              )}
            </div>

            {/* Right: Elevation, Route Progress, Theme & Pause */}
            <div
              className={`pointer-events-auto flex items-center gap-2 rounded-lg border px-3.5 py-1.5 shadow-sm ${m3.hudPanel}`}
            >
              <div className="hidden lg:flex items-center gap-2 font-mono-num text-[11px] whitespace-nowrap">
                <span className={m3.textMuted}>ALT {telemetry.elevationM ?? 38}m</span>
                <span
                  className={
                    (telemetry.gradePct ?? 0) > 0.4
                      ? 'text-amber-500 font-bold'
                      : (telemetry.gradePct ?? 0) < -0.4
                      ? 'text-emerald-500 font-bold'
                      : m3.textMuted
                  }
                >
                  {(telemetry.gradePct ?? 0) > 0.4
                    ? `↗ +${telemetry.gradePct}%`
                    : (telemetry.gradePct ?? 0) < -0.4
                    ? `↘ ${telemetry.gradePct}%`
                    : 'LEVEL'}
                </span>
              </div>
              <div className="hidden sm:block w-24">
                <div className={`flex justify-between text-[10px] font-mono-num mb-0.5 ${m3.textMuted}`}>
                  <span>{telemetry.isInfiniteRoute ? `∞ L${telemetry.infiniteLaps + 1}` : 'Route'}</span>
                  <span>
                    {telemetry.isInfiniteRoute
                      ? formatDistanceLabel(telemetry.cumulativeDistanceM)
                      : `${Math.round(telemetry.progressPct)}%`}
                  </span>
                </div>
                <div className={`h-1.5 rounded-full overflow-hidden ${isLight ? 'bg-slate-200' : 'bg-slate-800'}`}>
                  <div
                    className="h-full bg-[#3b82b6] rounded-full"
                    style={{ width: `${telemetry.progressPct}%` }}
                  />
                </div>
              </div>
              <button
                type="button"
                onClick={toggleTheme}
                className={`rounded-md p-2 cursor-pointer ${m3.outlineBtn}`}
                title={isLight ? 'Dark Mode' : 'Light Mode'}
              >
                {isLight ? <Moon className="w-3.5 h-3.5" /> : <Sun className="w-3.5 h-3.5 text-amber-400" />}
              </button>
              <button
                type="button"
                onClick={() => setPaused((p) => !p)}
                className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-extrabold cursor-pointer ${m3.tonalBtn}`}
              >
                <Pause className="w-3.5 h-3.5" />
                <span>Pause</span>
              </button>
            </div>
          </div>

          {/* Track Separator Interactive Banner */}
          {(telemetry.approachingSplit || telemetry.inSplitSection) && (
            <div
              className={`fixed top-20 left-1/2 -translate-x-1/2 z-20 flex items-center gap-2 rounded-md border px-4 py-2 text-xs shadow-md ${m3.hudPanel}`}
            >
              <GitFork className={`w-4 h-4 shrink-0 ${m3.textAccent}`} />
              <div className={`font-mono-num text-[11px] hidden sm:block ${m3.textMuted}`}>
                {telemetry.inSplitSection
                  ? 'SPLIT ACTIVE'
                  : `JUNCTION ${Math.round(telemetry.distanceToSplitM)}m`}
              </div>
              <button
                type="button"
                onClick={() => viewportRef.current?.selectBranch('left')}
                className={`inline-flex items-center gap-1 rounded-md px-3 py-1 text-xs font-bold cursor-pointer ${
                  telemetry.selectedBranch === 'left' ? m3.primaryBtn : m3.outlineBtn
                }`}
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>A: {telemetry.splitLeftLabel}</span>
              </button>
              <button
                type="button"
                onClick={() => viewportRef.current?.selectBranch('right')}
                className={`inline-flex items-center gap-1 rounded-md px-3 py-1 text-xs font-bold cursor-pointer ${
                  telemetry.selectedBranch === 'right'
                    ? 'bg-emerald-600 text-white'
                    : m3.outlineBtn
                }`}
              >
                <span>D: {telemetry.splitRightLabel}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Toast Notification */}
          {stationToast && (
            <div
              className={`fixed top-24 left-1/2 -translate-x-1/2 z-20 rounded-md border px-5 py-2 text-xs font-extrabold shadow-md ${m3.hudPanel}`}
            >
              {stationToast}
            </div>
          )}

          {/* Optional Touchscreen Controls */}
          {save.settings.touchscreenMode && (
            <>
              <div className="fixed left-3 bottom-40 z-20 flex flex-col gap-2">
                <button
                  type="button"
                  onPointerDown={() => viewportRef.current?.selectBranch('left')}
                  className={`rounded-md border px-4 py-3 text-xs font-bold flex items-center gap-1.5 ${m3.hudPanel}`}
                >
                  <ArrowLeft className="w-4 h-4" /> LEFT
                </button>
                <button
                  type="button"
                  onPointerDown={() => viewportRef.current?.selectBranch('right')}
                  className={`rounded-md border px-4 py-3 text-xs font-bold flex items-center gap-1.5 ${m3.hudPanel}`}
                >
                  RIGHT <ArrowRight className="w-4 h-4" />
                </button>
              </div>
              <div className="fixed right-3 bottom-40 z-20 flex flex-col gap-2">
                <button
                  type="button"
                  onPointerDown={() => viewportRef.current?.setAccelHeld(true)}
                  onPointerUp={() => viewportRef.current?.setAccelHeld(false)}
                  onPointerLeave={() => viewportRef.current?.setAccelHeld(false)}
                  className={`rounded-md px-5 py-3.5 text-xs font-bold ${m3.primaryBtn}`}
                >
                  + ACCEL (E)
                </button>
                <button
                  type="button"
                  onPointerDown={() => viewportRef.current?.setDecelHeld(true)}
                  onPointerUp={() => viewportRef.current?.setDecelHeld(false)}
                  onPointerLeave={() => viewportRef.current?.setDecelHeld(false)}
                  className={`rounded-md border px-5 py-3 text-xs font-bold ${m3.hudPanel}`}
                >
                  - THROTTLE (Q)
                </button>
                <button
                  type="button"
                  onPointerDown={() => viewportRef.current?.setBrakeHeld(true)}
                  onPointerUp={() => viewportRef.current?.setBrakeHeld(false)}
                  onPointerLeave={() => viewportRef.current?.setBrakeHeld(false)}
                  className="rounded-md bg-amber-500 text-slate-950 px-5 py-3.5 text-xs font-black"
                >
                  BRAKE (S)
                </button>
              </div>
            </>
          )}

          {/* UPGRADED MATERIAL 3 DRIVER COCKPIT CONSOLE DOCK */}
          <div
            className={`fixed bottom-3 left-1/2 -translate-x-1/2 z-20 w-[min(1040px,96vw)] ${
              dockCollapsed ? 'translate-y-[calc(100%-30px)]' : 'translate-y-0'
            }`}
          >
            <div className="flex justify-center mb-1">
              <button
                type="button"
                onClick={() => setDockCollapsed((c) => !c)}
                className={`inline-flex items-center gap-1.5 rounded-md border px-3.5 py-0.5 text-[11px] font-bold cursor-pointer shadow-xs ${m3.hudPanel}`}
              >
                {dockCollapsed ? (
                  <>
                    <ChevronUp className="w-3.5 h-3.5" /> Show Cockpit Desk (H)
                  </>
                ) : (
                  <>
                    <ChevronDown className="w-3.5 h-3.5" /> Hide Cockpit Desk (H)
                  </>
                )}
              </button>
            </div>

            <div className={`rounded-lg border px-5 py-3.5 shadow-xl space-y-3 ${m3.hudPanel}`}>
              {/* Top Row: Speedometer + Visual Speed Gauge + Primary Driving Controls + Camera Switcher */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                {/* Digital Speedometer Card */}
                <div
                  className={`flex items-center gap-3 rounded-2xl border px-3.5 py-2 min-w-[200px] ${
                    isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-900/90 border-white/10'
                  }`}
                >
                  <Gauge className={`w-6 h-6 shrink-0 ${telemetry.overspeed ? 'text-rose-500' : m3.textAccent}`} />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-baseline gap-1.5">
                      <span
                        className={`font-mono-num font-black leading-none ${
                          telemetry.speedKmh >= 1e12
                            ? 'text-lg'
                            : telemetry.speedKmh >= 10_000_000
                            ? 'text-xl'
                            : telemetry.speedKmh >= 10_000
                            ? 'text-2xl'
                            : 'text-3xl'
                        } ${telemetry.overspeed ? 'text-rose-500' : ''}`}
                      >
                        {formatSpeedKmh(telemetry.speedKmh)}
                      </span>
                      <span className={`text-[11px] font-bold ${m3.textMuted}`}>km/h</span>
                    </div>
                    {/* Live Speed-to-Limit Gauge Bar */}
                    <div className={`mt-1.5 h-1.5 w-full rounded-full overflow-hidden ${isLight ? 'bg-slate-200' : 'bg-slate-800'}`}>
                      <div
                        className={`h-full rounded-full ${
                          telemetry.overspeed ? 'bg-rose-500' : 'bg-[#3b82b6]'
                        }`}
                        style={{
                          width: `${Math.min(
                            100,
                            Math.round(
                              (telemetry.speedKmh / Math.max(1, telemetry.maxTrainSpeedKmh)) * 100
                            )
                          )}%`,
                        }}
                      />
                    </div>
                    <div className={`font-mono-num text-[10px] mt-1 flex items-center justify-between ${m3.textMuted}`}>
                      <span>
                        MAX {selectedTrain.id === 'link_line_2' ? '10³⁰' : formatSpeedKmh(telemetry.maxTrainSpeedKmh, true)}
                      </span>
                      <span className={telemetry.overspeed ? 'text-rose-500 font-bold' : m3.textAccent}>
                        {telemetry.overspeed ? 'OVERSPEED' : `TILT ${telemetry.tiltDeg.toFixed(1)}°`}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Center: Throttle Fader + Track Switch + Service Brake + Emergency Brake */}
                <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[280px]">
                  <div className="flex-1 min-w-[140px] space-y-1">
                    <div className="flex items-center justify-between text-[11px] font-mono-num">
                      <span className={`font-bold ${m3.textMuted}`}>POWER (E / Q)</span>
                      <span className={`font-extrabold ${m3.textAccent}`}>
                        {Math.round(telemetry.throttle * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={Math.round(telemetry.throttle * 100)}
                      onChange={(e) =>
                        viewportRef.current?.setThrottleTarget(Number(e.target.value) / 100)
                      }
                      className="w-full sim-slider"
                      aria-label="Throttle Control"
                    />
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => viewportRef.current?.selectBranch('left')}
                      title="Switch Left (A)"
                      className={`rounded-md px-2.5 py-2 text-xs font-bold cursor-pointer ${
                        telemetry.selectedBranch === 'left' ? m3.primaryBtn : m3.outlineBtn
                      }`}
                    >
                      ← L
                    </button>
                    <button
                      type="button"
                      onClick={() => viewportRef.current?.selectBranch('right')}
                      title="Switch Right (D)"
                      className={`rounded-md px-2.5 py-2 text-xs font-bold cursor-pointer ${
                        telemetry.selectedBranch === 'right'
                          ? 'bg-emerald-600 text-white'
                          : m3.outlineBtn
                      }`}
                    >
                      R →
                    </button>
                  </div>

                  <button
                    type="button"
                    onPointerDown={() => viewportRef.current?.setBrakeHeld(true)}
                    onPointerUp={() => viewportRef.current?.setBrakeHeld(false)}
                    onPointerLeave={() => viewportRef.current?.setBrakeHeld(false)}
                    className={`rounded-md px-3.5 py-2 text-xs font-extrabold cursor-pointer whitespace-nowrap ${
                      telemetry.brake > 0.1
                        ? 'bg-amber-500 text-slate-950'
                        : m3.outlineBtn
                    }`}
                  >
                    Brake (S) {Math.round(telemetry.brake * 100)}%
                  </button>

                  <button
                    type="button"
                    onClick={() => viewportRef.current?.toggleEmergencyBrake()}
                    className={`rounded-md px-3.5 py-2 text-xs font-extrabold flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                      telemetry.emergencyBrake
                        ? 'bg-rose-600 text-white'
                        : 'border border-rose-500/50 bg-rose-500/15 text-rose-500 hover:bg-rose-500/25'
                    }`}
                  >
                    <OctagonAlert className="w-3.5 h-3.5" />
                    <span>{telemetry.emergencyBrake ? 'EMERG' : 'E-Brake'}</span>
                  </button>
                </div>

                {/* Right: 5-Camera Segmented Switcher */}
                <div
                  className={`flex items-center gap-0.5 rounded-md border p-1 ${
                    isLight ? 'bg-slate-100 border-slate-300' : 'bg-slate-900/90 border-white/10'
                  }`}
                >
                  <Camera className={`w-3.5 h-3.5 mx-1.5 hidden sm:block ${m3.textMuted}`} />
                  {CAMERA_LABELS.map((cam) => (
                    <button
                      key={cam.id}
                      type="button"
                      onClick={() => setCameraMode(cam.id)}
                      className={`rounded-md px-2.5 py-1.5 text-[11px] font-bold cursor-pointer whitespace-nowrap ${
                        cameraMode === cam.id ? m3.primaryBtn : m3.textMuted
                      }`}
                    >
                      {cam.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Bottom Row: Compact Cabin Systems Controls */}
              <div
                className={`flex flex-wrap items-center justify-between gap-1.5 pt-2.5 border-t text-[11px] font-mono-num ${
                  isLight ? 'border-slate-200' : 'border-white/10'
                }`}
              >
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => viewportRef.current?.toggleHeadlights()}
                    className={`rounded-md px-3 py-1 font-bold cursor-pointer whitespace-nowrap ${
                      telemetry.headlights === 'high' ? m3.primaryBtn : m3.outlineBtn
                    }`}
                  >
                    Lights (L): {(telemetry.headlights || 'low').toUpperCase()}
                  </button>
                  <button
                    type="button"
                    onClick={() => viewportRef.current?.toggleWipers()}
                    className={`rounded-md px-3 py-1 font-bold cursor-pointer whitespace-nowrap ${
                      telemetry.wipersOn ? m3.primaryBtn : m3.outlineBtn
                    }`}
                  >
                    Wipers (V): {telemetry.wipersOn ? 'ON' : 'OFF'}
                  </button>
                  <button
                    type="button"
                    onClick={() => viewportRef.current?.toggleDoors()}
                    className={`rounded-md px-3 py-1 font-bold cursor-pointer whitespace-nowrap ${
                      telemetry.doorsOpen ? 'bg-emerald-600 text-white' : m3.outlineBtn
                    }`}
                  >
                    Doors (O): {telemetry.doorsOpen ? 'OPEN' : 'SHUT'}
                  </button>
                  {selectedTrain.usesCatenary && (
                    <button
                      type="button"
                      onClick={() => viewportRef.current?.togglePantograph()}
                      className={`rounded-md px-3 py-1 font-bold cursor-pointer whitespace-nowrap ${
                        telemetry.pantographUp !== false ? m3.tonalBtn : m3.outlineBtn
                      }`}
                    >
                      Panto (U): {telemetry.pantographUp !== false ? 'UP' : 'DOWN'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => viewportRef.current?.toggleCabLight()}
                    className={`rounded-md px-3 py-1 font-bold cursor-pointer whitespace-nowrap ${
                      telemetry.cabLightOn !== false ? m3.tonalBtn : m3.outlineBtn
                    }`}
                  >
                    Cab (K)
                  </button>
                  <button
                    type="button"
                    onClick={() => viewportRef.current?.toggleCruiseControl()}
                    className={`rounded-md px-3 py-1 font-bold cursor-pointer whitespace-nowrap ${
                      telemetry.cruiseControlOn ? 'bg-emerald-600 text-white' : m3.outlineBtn
                    }`}
                  >
                    Cruise (T){telemetry.cruiseControlOn ? ` ${telemetry.cruiseTargetKmh}` : ''}
                  </button>
                  <button
                    type="button"
                    onClick={() => viewportRef.current?.soundHorn()}
                    className={`rounded-md px-3 py-1 font-bold cursor-pointer whitespace-nowrap ${m3.outlineBtn}`}
                  >
                    Horn (B)
                  </button>
                  <button
                    type="button"
                    onClick={() => viewportRef.current?.soundBell()}
                    className={`rounded-md px-3 py-1 font-bold cursor-pointer whitespace-nowrap ${m3.outlineBtn}`}
                  >
                    Bell (G)
                  </button>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      const next = !save.settings.speedEffectsEnabled;
                      updateSettings({ speedEffectsEnabled: next });
                      showToast(
                        next
                          ? 'Hyperwarp Animation ON (subtle on Roller Coaster)'
                          : 'No Animation Mode ON — clear scenic view!'
                      );
                    }}
                    className={`rounded-md px-3 py-1 font-bold cursor-pointer whitespace-nowrap ${
                      save.settings.speedEffectsEnabled
                        ? m3.outlineBtn
                        : 'bg-emerald-600 text-white'
                    }`}
                    title="Toggle hyperwarp screen streaks, tunnel rings, FOV warp, and shake"
                  >
                    {save.settings.speedEffectsEnabled ? 'Warp FX: ON' : 'No Anim (Clear View)'}
                  </button>
                  <button
                    type="button"
                    onPointerDown={() => viewportRef.current?.setShiftBoostHeld(true)}
                    onPointerUp={() => viewportRef.current?.setShiftBoostHeld(false)}
                    onPointerLeave={() => viewportRef.current?.setShiftBoostHeld(false)}
                    className={`rounded-md px-3.5 py-1 font-bold cursor-pointer whitespace-nowrap ${
                      selectedTrain.id === 'link_line_2' ? m3.primaryBtn : m3.tonalBtn
                    }`}
                  >
                    {selectedTrain.id === 'link_line_2' ? 'SHIFT · 10³⁰ WARP' : 'SHIFT · +20 Boost'}
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* POST-DERAILMENT RECOVERY MODAL */}
          {telemetry.derailed && !completionReport && (
            <div
              className={`fixed bottom-8 left-1/2 -translate-x-1/2 z-40 w-[min(460px,92vw)] rounded-lg border border-rose-500/70 p-6 shadow-2xl text-center space-y-3 ${
                isLight ? 'bg-white text-slate-900' : 'bg-[#1a0a10]/96 text-white'
              }`}
            >
              <div className="text-xs font-mono uppercase tracking-[0.2em] text-rose-500 font-bold">
                Derailment Event
              </div>
              <h3 className="font-display text-2xl font-bold">Train Left the Track!</h3>
              <p className={`text-xs ${m3.textMuted}`}>
                The consist ran off the rails and plummeted off the guideway. Slow down on curves—or drive the{' '}
                <strong className={m3.textAccent}>Sound Transit 2 Line</strong> (never derails on turns!).
              </p>
              <div className="grid grid-cols-2 gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => viewportRef.current?.resetRun()}
                  className="rounded-md bg-rose-600 hover:bg-rose-500 text-white font-display font-bold text-xs py-3 cursor-pointer"
                >
                  Restart Run
                </button>
                <button
                  type="button"
                  onClick={() => {
                    viewportRef.current?.resetRun();
                    setScreen('menu');
                  }}
                  className={`rounded-md font-bold text-xs py-3 cursor-pointer ${m3.outlineBtn}`}
                >
                  Main Menu
                </button>
              </div>
            </div>
          )}

          {/* PAUSE MODAL */}
          {paused && !completionReport && (
            <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/70 p-4">
              <div className={`w-full max-w-md rounded-lg border p-6 space-y-5 ${m3.surfaceElevated}`}>
                <div>
                  <div className={`text-xs font-bold uppercase tracking-wider ${m3.textAccent}`}>
                    Simulation Paused
                  </div>
                  <h2 className="font-display text-2xl font-bold mt-1">{selectedJourney.name}</h2>
                  <p className={`text-xs mt-1 ${m3.textMuted}`}>
                    {selectedTrain.name} ·{' '}
                    {telemetry.isInfiniteRoute
                      ? `∞ Lap ${telemetry.infiniteLaps + 1} · ${formatDistanceLabel(telemetry.cumulativeDistanceM)}`
                      : `${Math.round(telemetry.progressPct)}% Complete`}
                  </p>
                </div>

                <div className={`rounded-[20px] border p-4 text-xs space-y-1.5 font-mono-num ${m3.surfaceContainer}`}>
                  <div>E / Q — Increase / decrease throttle</div>
                  <div>S — Service brake · Space — Emergency brake</div>
                  <div>Shift — Boost (2 Line: up to 10³⁰ km/h)</div>
                  <div>A / D — Track junction switch · 1-5 / C — Camera</div>
                </div>

                <div className="flex flex-col gap-2.5">
                  <button
                    type="button"
                    onClick={() => setPaused(false)}
                    className={`w-full rounded-md font-display font-bold text-sm py-3 cursor-pointer ${m3.primaryBtn}`}
                  >
                    Resume Driving
                  </button>
                  {telemetry.isInfiniteRoute && (
                    <button
                      type="button"
                      onClick={() => {
                        setPaused(false);
                        viewportRef.current?.finishInfiniteRun();
                      }}
                      className={`w-full rounded-md font-bold text-sm py-2.5 cursor-pointer ${m3.tonalBtn}`}
                    >
                      Finish Infinite Run &amp; Claim XP
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      viewportRef.current?.resetRun();
                      setPaused(false);
                    }}
                    className={`w-full rounded-md font-bold text-sm py-2.5 flex items-center justify-center gap-2 cursor-pointer ${m3.outlineBtn}`}
                  >
                    <RotateCcw className="w-4 h-4" />
                    Restart Journey
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPaused(false);
                      setScreen('menu');
                    }}
                    className={`w-full rounded-md font-bold text-sm py-2.5 cursor-pointer ${m3.outlineBtn}`}
                  >
                    Return to Main Menu
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* JOURNEY COMPLETION & SHAREABLE CARD REPORT MODAL */}
          {completionReport && (
            <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/78 p-4">
              <div className={`w-full max-w-lg rounded-lg border p-6 sm:p-7 space-y-5 ${m3.surfaceElevated}`}>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-xs font-bold uppercase tracking-wider text-emerald-500">
                      Journey Complete
                    </div>
                    <h2 className="font-display text-2xl sm:text-3xl font-bold mt-1">
                      {completionReport.journeyName}
                    </h2>
                    <div className={`text-xs mt-0.5 ${m3.textMuted}`}>
                      Driven with {completionReport.trainName}
                    </div>
                  </div>
                  <Award className={`w-9 h-9 shrink-0 ${m3.textAccent}`} />
                </div>

                <div className={`grid grid-cols-3 gap-3 rounded-[20px] border p-4 text-center font-mono-num ${m3.surfaceContainer}`}>
                  <div>
                    <div className={`text-[11px] ${m3.textMuted}`}>Time</div>
                    <div className="text-lg font-bold mt-0.5">
                      {formatDuration(completionReport.elapsedSec)}
                    </div>
                  </div>
                  <div>
                    <div className={`text-[11px] ${m3.textMuted}`}>Peak Speed</div>
                    <div className={`text-base font-bold mt-0.5 ${m3.textAccent}`}>
                      {formatSpeedKmh(completionReport.maxSpeedKmh, true)} km/h
                    </div>
                  </div>
                  <div>
                    <div className={`text-[11px] ${m3.textMuted}`}>Stop Accuracy</div>
                    <div className="text-lg font-bold text-emerald-500 mt-0.5">
                      ±{completionReport.stopAccuracyM}m
                    </div>
                  </div>
                </div>

                <div
                  className={`space-y-1.5 text-xs font-mono-num border-t border-b py-3.5 ${
                    isLight ? 'border-slate-200' : 'border-white/10'
                  }`}
                >
                  <div className="flex justify-between">
                    <span className={m3.textMuted}>Route Completion Reward</span>
                    <span>+{completionReport.baseXp} XP</span>
                  </div>
                  <div className="flex justify-between">
                    <span className={m3.textMuted}>
                      Station Stop Bonus {completionReport.perfectStop ? '(Precision!)' : ''}
                    </span>
                    <span>+{completionReport.stopBonusXp} XP</span>
                  </div>
                  <div className="flex justify-between">
                    <span className={m3.textMuted}>Speed Compliance Bonus</span>
                    <span>+{completionReport.safetyBonusXp} XP</span>
                  </div>
                  <div className={`flex justify-between text-base font-bold pt-2 ${m3.textAccent}`}>
                    <span>Total XP Earned</span>
                    <span>+{completionReport.totalXpEarned} XP</span>
                  </div>
                  <div className="flex justify-between text-base font-bold text-emerald-500 pt-1">
                    <span>Run Points Earned</span>
                    <span>+${completionReport.pointsEarned}</span>
                  </div>
                </div>

                {completionReport.newLevel > completionReport.previousLevel && (
                  <div className="rounded-2xl bg-[#3b82b6]/15 border border-cyan-500/40 px-4 py-2.5 text-xs font-bold text-cyan-500">
                    LEVEL UP! Engineer Level {completionReport.newLevel} reached!
                  </div>
                )}

                <div className="grid grid-cols-3 gap-2.5">
                  <button
                    type="button"
                    onClick={() =>
                      downloadYmaxShareCard({
                        playerName: signedInUser?.username || 'Engineer',
                        headline: completionReport.journeyName,
                        subtitle: `Completed with ${completionReport.trainName}`,
                        streakDays: engagement.streakDays,
                        stats: [
                          { label: 'Time', value: formatDuration(completionReport.elapsedSec) },
                          { label: 'Peak Speed', value: `${formatSpeedKmh(completionReport.maxSpeedKmh, true)}` },
                          { label: 'Stop', value: `±${completionReport.stopAccuracyM}m` },
                          { label: 'XP Earned', value: `+${completionReport.totalXpEarned}` },
                        ],
                      })
                    }
                    className={`rounded-md py-2.5 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer ${m3.tonalBtn}`}
                  >
                    <Share2 className="w-3.5 h-3.5" /> Share Card
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setCompletionReport(null);
                      setScreen('trains');
                    }}
                    className={`rounded-md py-2.5 text-xs font-bold cursor-pointer ${m3.outlineBtn}`}
                  >
                    Dealership
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setCompletionReport(null);
                      setScreen('journeys');
                    }}
                    className={`rounded-md py-2.5 text-xs font-bold cursor-pointer ${m3.primaryBtn}`}
                  >
                    Next Route
                  </button>
                </div>
              </div>
            </div>
          )}
        </>
      )}

      {/* PRE-DEPARTURE JOURNEY PICKER MODAL (Pure Driver Dispatch) */}
      {journeyPicker?.open && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/75 backdrop-blur-md p-4 sm:p-6">
          <div
            className={`w-full max-w-4xl max-h-[86vh] flex flex-col rounded-lg border shadow-2xl overflow-hidden ${m3.surfaceElevated}`}
          >
            <div
              className={`flex items-center justify-between gap-4 px-6 py-4 border-b shrink-0 ${
                isLight ? 'border-slate-200' : 'border-white/10'
              }`}
            >
              <div>
                <div className={`text-[11px] font-mono uppercase tracking-[0.2em] font-bold ${m3.textAccent}`}>
                  MAGLEV Driver Dispatch
                </div>
                <h2 className="font-display text-xl font-bold mt-0.5">Choose Your Journey</h2>
              </div>
              <div className="flex items-center gap-3">
                <div className="hidden sm:block text-right text-xs">
                  <div className="font-bold">
                    {TRAIN_BY_ID[journeyPicker.trainId ?? save.selectedTrainId].name}
                  </div>
                  <div className={`font-mono-num text-[11px] ${m3.textAccent}`}>
                    Top {formatSpeedKmh(TRAIN_BY_ID[journeyPicker.trainId ?? save.selectedTrainId].maxSpeedKmh, true)} km/h
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setJourneyPicker(null)}
                  className={`rounded-md px-4 py-1.5 text-xs font-bold cursor-pointer ${m3.outlineBtn}`}
                >
                  Cancel
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-5 grid grid-cols-1 md:grid-cols-2 gap-3">
              {JOURNEYS.map((j) => {
                const isCurrent = j.id === save.selectedJourneyId;
                const unlocked = isJourneyUnlocked(j.id);
                return (
                  <button
                    key={j.id}
                    type="button"
                    onClick={() => {
                      if (!unlocked) {
                        handleBuyJourney(j.id);
                        return;
                      }
                      const tId = journeyPicker.trainId;
                      setJourneyPicker(null);
                      startDriving(j.id, tId);
                    }}
                    className={`text-left rounded-[22px] border p-4 transition cursor-pointer flex flex-col justify-between gap-2.5 ${
                      !unlocked
                        ? 'border-rose-500/45 bg-rose-500/10'
                        : isCurrent
                        ? isLight
                          ? 'bg-[#e3f2fc] border-[#00618a]'
                          : 'bg-[#192c49] border-[#5cd6f5]'
                        : m3.surface
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          {j.lineCode && (
                            <span
                              className="w-6 h-6 rounded-md flex items-center justify-center text-xs font-bold text-white shrink-0"
                              style={{ backgroundColor: j.lineColorHex || '#0284c7' }}
                            >
                              {j.lineCode}
                            </span>
                          )}
                          <span className="font-display font-bold text-sm truncate">{j.name}</span>
                        </div>
                        <span className={`font-mono-num text-[11px] font-bold shrink-0 ${m3.textAccent}`}>
                          {j.isRollerCoaster ? 'COASTER' : j.isInfinite ? '∞ Endless' : `${j.distanceKm} km`}
                        </span>
                      </div>
                      <p className={`mt-1.5 text-xs line-clamp-2 ${m3.textMuted}`}>
                        {j.startStation} → {j.endStation} · {j.stations.length} stations
                      </p>
                    </div>

                    <div
                      className={`flex items-center justify-between text-[11px] font-mono-num pt-1.5 border-t ${
                        isLight ? 'border-slate-200' : 'border-white/10'
                      }`}
                    >
                      <span className={m3.textMuted}>{j.regionName}</span>
                      <span className={`font-bold ${unlocked ? m3.textAccent : 'text-rose-500'}`}>
                        {!unlocked ? 'Unlock $100B Bundle' : 'Start Journey →'}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
