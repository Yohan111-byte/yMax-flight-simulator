import React, { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { MaglevAudioEngine } from '../../maglev/audio';
import { JOURNEY_BY_ID, TRAIN_BY_ID } from '../../maglev/data';
import {
  buildMaglevConsist,
  BuiltMaglevConsist,
  TrainCabinLightingMode,
  TrainSeatAnchor,
} from '../../maglev/trainBuilder';
import {
  buildMaglevWorld,
  INFINITE_GLOBAL_SECTORS,
  REGION_EARTH_COORDS,
  TrackFrame,
} from '../../maglev/worldBuilder';
import {
  GoogleEarth3DBackdrop,
  GoogleEarth3DBackdropHandle,
  queryGoogleGroundElevation,
} from '../GoogleEarth3DLayer';
import {
  CameraMode,
  JourneyId,
  MaglevSettings,
  PassengerPhase,
  PlayMode,
  StationDef,
  TelemetrySnapshot,
  TrackBranch,
  TrainId,
} from '../../maglev/types';

export interface MaglevViewportHandle {
  setThrottleTarget: (v: number) => void;
  setAccelHeld: (active: boolean) => void;
  setDecelHeld: (active: boolean) => void;
  setBrakeHeld: (active: boolean) => void;
  toggleEmergencyBrake: () => void;
  selectBranch: (branch: TrackBranch) => void;
  setCameraMode: (mode: CameraMode) => void;
  boardOrExitTrain: () => void;
  togglePassengerSeat: () => void;
  sitInSeat: (seatId: string) => void;
  standUp: () => void;
  setCabinLighting: (mode: TrainCabinLightingMode) => void;
  skipToNextStation: () => void;
  setTouchWalk: (forward: number, strafe: number) => void;
  finishInfiniteRun: () => void;
  resetRun: () => void;
  unlockAudio: () => void;
  toggleHeadlights: () => void;
  toggleWipers: () => void;
  toggleDoors: () => void;
  togglePantograph: () => void;
  toggleCabLight: () => void;
  soundHorn: () => void;
  soundBell: () => void;
  toggleCruiseControl: () => void;
  setShiftBoostHeld: (active: boolean) => void;
}

interface MaglevViewportProps {
  trainId: TrainId;
  journeyId: JourneyId;
  playMode: PlayMode;
  cameraMode: CameraMode;
  paused: boolean;
  demoMode?: boolean;
  fastMode?: boolean;
  settings: MaglevSettings;
  onTelemetry: (t: TelemetrySnapshot) => void;
  onCameraModeChange: (mode: CameraMode) => void;
  onTogglePause: () => void;
  onJourneyComplete: (summary: {
    elapsedSec: number;
    maxSpeedKmh: number;
    stopAccuracyM: number;
    stoppedIntermediateCount: number;
    overspeedPenaltySec: number;
    branchTaken: TrackBranch;
    playMode: PlayMode;
  }) => void;
  onStationToast?: (msg: string) => void;
  onSeatsReady?: (seats: TrainSeatAnchor[]) => void;
}

const isSoftwareGl = (() => {
  if (typeof document === 'undefined') return false;
  const gl = document.createElement('canvas').getContext('webgl2');
  if (!gl) return true;
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
  const gpu = String(gl.getParameter(param));
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
})();

// Pre-allocated math helpers (zero GC inside tick)
const _camTargetPos = new THREE.Vector3();
const _camTargetLook = new THREE.Vector3();
const _camCurLook = new THREE.Vector3();
const _carFrame: TrackFrame = {
  position: new THREE.Vector3(),
  tangent: new THREE.Vector3(),
  up: new THREE.Vector3(),
  right: new THREE.Vector3(),
  bankRad: 0,
  grade: 0,
};
const _leadFrame: TrackFrame = {
  position: new THREE.Vector3(),
  tangent: new THREE.Vector3(),
  up: new THREE.Vector3(),
  right: new THREE.Vector3(),
  bankRad: 0,
  grade: 0,
};
const _basisMat = new THREE.Matrix4();
const _tiltQuat = new THREE.Quaternion();
const _eyeWorld = new THREE.Vector3();
const _lookWorld = new THREE.Vector3();
const _tmpVec = new THREE.Vector3();
const _camDir = new THREE.Vector3();
const _camRight = new THREE.Vector3();
const _camUp = new THREE.Vector3();
const _pitchQuat = new THREE.Quaternion();

function isTypingInInput(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName.toLowerCase();
  return tag === 'input' || tag === 'textarea' || tag === 'select' || target.isContentEditable;
}

function getActiveStationsForBranch(stations: StationDef[], branch: TrackBranch): StationDef[] {
  return stations.filter((s) => !s.branch || s.branch === branch);
}

export const MaglevViewport = forwardRef<MaglevViewportHandle, MaglevViewportProps>(
  (
    {
      trainId,
      journeyId,
      playMode,
      cameraMode,
      paused,
      demoMode = false,
      fastMode = false,
      settings,
      onTelemetry,
      onCameraModeChange,
      onTogglePause,
      onJourneyComplete,
      onStationToast,
      onSeatsReady,
    },
    ref
  ) => {
    const mountRef = useRef<HTMLDivElement | null>(null);
    const shiftFxOverlayRef = useRef<HTMLDivElement | null>(null);
    const earthBackdropRef = useRef<GoogleEarth3DBackdropHandle | null>(null);
    const earthElevRef = useRef({ elevM: 42, targetElevM: 42, lastQueryMs: 0, initialized: false });
    const audioRef = useRef<MaglevAudioEngine | null>(null);
    const activeConsistRef = useRef<BuiltMaglevConsist | null>(null);
    const resolvedStationsRef = useRef<StationDef[]>(JOURNEY_BY_ID[journeyId].stations);

    const [preloadRemainingSec, setPreloadRemainingSec] = useState<number>(
      demoMode || fastMode ? 0 : 10
    );
    const preloadingRef = useRef<boolean>(!demoMode && !fastMode);
    preloadingRef.current = !demoMode && !fastMode && preloadRemainingSec > 0;

    useEffect(() => {
      if (demoMode || fastMode) {
        setPreloadRemainingSec(0);
        return;
      }
      const startMs = performance.now();
      const totalMs = 10000;
      setPreloadRemainingSec(10);
      const timer = window.setInterval(() => {
        const elapsedMs = performance.now() - startMs;
        const left = Math.max(0, (totalMs - elapsedMs) / 1000);
        setPreloadRemainingSec(left);
        if (left <= 0) {
          window.clearInterval(timer);
        }
      }, 100);
      return () => window.clearInterval(timer);
    }, [journeyId, demoMode, fastMode]);

    const cameraModeRef = useRef<CameraMode>(cameraMode);
    cameraModeRef.current = cameraMode;
    const playModeRef = useRef<PlayMode>(playMode);
    playModeRef.current = playMode;
    const pausedRef = useRef<boolean>(paused);
    pausedRef.current = paused;
    const demoModeRef = useRef<boolean>(demoMode);
    demoModeRef.current = demoMode;
    const fastModeRef = useRef<boolean>(fastMode);
    fastModeRef.current = fastMode;
    const settingsRef = useRef<MaglevSettings>(settings);
    settingsRef.current = settings;

    const onTelemetryRef = useRef(onTelemetry);
    onTelemetryRef.current = onTelemetry;
    const onCameraModeChangeRef = useRef(onCameraModeChange);
    onCameraModeChangeRef.current = onCameraModeChange;
    const onTogglePauseRef = useRef(onTogglePause);
    onTogglePauseRef.current = onTogglePause;
    const onJourneyCompleteRef = useRef(onJourneyComplete);
    onJourneyCompleteRef.current = onJourneyComplete;
    const onStationToastRef = useRef(onStationToast);
    onStationToastRef.current = onStationToast;
    const onSeatsReadyRef = useRef(onSeatsReady);
    onSeatsReadyRef.current = onSeatsReady;

    const simRef = useRef({
      distanceM: 12,
      cumulativeDistanceM: 0,
      infiniteLaps: 0,
      earthSectorName: '',
      doorOpenFrac: 1,
      seatedSeatId: null as string | null,
      speedMps: 0,
      accelMps2: 0,
      pitchRad: 0,
      heaveM: 0,
      throttle: 0,
      brake: 0,
      emergencyBrake: false,
      elapsedSec: 0,
      maxSpeedKmh: 0,
      overspeedPenaltySec: 0,
      nextStationIdx: 1,
      boardingCountdownSec: 0,
      stoppedStationsCount: 0,
      completed: false,
      selectedBranch: 'left' as TrackBranch,
      branchLocked: false,
      // Smooth suspension tilt animation (radians: negative = lean left, positive = lean right)
      tiltRad: 0,
      tiltTargetRad: 0,
      tiltPulseTimer: 0,
      // Passenger Mode state
      passengerPhase: 'platform_start' as PassengerPhase,
      passengerLocalZ: -4.5, // walking inside aisle
      passengerLocalX: 0,
      platformOffsetZ: 2.0, // walking on station platform
      platformOffsetLat: 6.2, // distance from track center on grand platform
      passengerYaw: -Math.PI * 0.48, // looking toward train on platform, or forward/window inside
      passengerPitch: -0.04,
      aiDepartureDelaySec: 0,
      // Inputs
      keys: {
        e: false,
        q: false,
        s: false,
        w: false,
        a: false,
        d: false,
        shift: false,
      },
      shiftBoostCapBonusMps: 0,
      shiftBoostUsedOnce: false,
      shiftBoostFx: 0,
      uiShiftHeld: false,
      headlightsMode: 'low' as 'off' | 'low' | 'high',
      wipersOn: false,
      wiperPhase: 0,
      pantographUp: true,
      pantographFrac: 1,
      cabLightOn: true,
      manualDoorsOpen: false,
      cruiseControlOn: false,
      cruiseTargetMps: 0,
      // Staged physics derailment + rail-grind sparks + 3D crash explosion state (2 Line only on D×3!)
      derailRisk: 0,
      derailed: false,
      derailTimer: 0,
      derailExploded: false,
      derailExplodeTime: 0,
      derailTrackY: 0,
      derailOutwardSign: -1 as -1 | 1,
      derailStartDistM: 0,
      derailForwardSpeedMps: 38,
      derailCars: [] as Array<{
        falling: boolean;
        fallDelay: number;
        latOff: number;
        latVel: number;
        yawOff: number;
        rollOff: number;
        pitchOff: number;
        vel: THREE.Vector3;
        spin: THREE.Vector3;
      }>,
      derailCamAnchor: new THREE.Vector3(),
      derailCamPos: new THREE.Vector3(),
      dTapCount: 0,
      dTapLastMs: 0,
      uiAccelHeld: false,
      uiDecelHeld: false,
      uiBrakeHeld: false,
      touchWalkFwd: 0,
      touchWalkStrafe: 0,
      freeYaw: 0.65,
      freePitch: 0.22,
      freeDist: 28,
      cockpitLean: 0,
      cockpitLookYaw: 0,
      cockpitLookPitch: 0,
      dragging: false,
      lastMouseX: 0,
      lastMouseY: 0,
    });

    useEffect(() => {
      audioRef.current?.updateSettings(settings);
    }, [settings]);

    const applyBranchChoice = (branch: TrackBranch) => {
      const s = simRef.current;
      const journey = JOURNEY_BY_ID[journeyId];
      audioRef.current?.unlock();

      // Always trigger visible magnetic-suspension tilt lean animation!
      // Note: +rotation around +tangent lifts +X (left) and dips -X (right) => leaning RIGHT.
      // So leaning LEFT = -0.145 rad, leaning RIGHT = +0.145 rad.
      s.tiltTargetRad = branch === 'left' ? -0.145 : 0.145;
      s.tiltPulseTimer = 1.15;

      if (!s.branchLocked && s.distanceM < journey.trackSplit.splitStartM) {
        if (s.selectedBranch !== branch) {
          s.selectedBranch = branch;
          const label =
            branch === 'left'
              ? journey.trackSplit.leftLabel
              : journey.trackSplit.rightLabel;
          const stName =
            branch === 'left'
              ? journey.trackSplit.leftStationName
              : journey.trackSplit.rightStationName;
          audioRef.current?.playStationChime(
            `Track switch set ${branch}. Proceeding via ${stName}.`
          );
          onStationToastRef.current?.(
            `Track Separator → ${branch.toUpperCase()} BRANCH (${label} · ${stName})`
          );
        }
      } else if (s.distanceM >= journey.trackSplit.splitStartM && s.distanceM <= journey.trackSplit.mergeEndM) {
        onStationToastRef.current?.(
          `Tilted ${branch.toUpperCase()} (Active track locked in split section)`
        );
      }
    };

    const handleBoardOrExit = () => {
      const s = simRef.current;
      if (playModeRef.current !== 'passenger' || s.completed) return;
      audioRef.current?.unlock();
      const journey = JOURNEY_BY_ID[journeyId];

      if (s.passengerPhase === 'platform_start') {
        s.passengerPhase = 'onboard_walking';
        s.passengerLocalZ = -5.5;
        s.passengerLocalX = 0;
        s.passengerYaw = 0; // look forward toward AI Driver & panoramic cabin
        s.passengerPitch = -0.02;
        s.aiDepartureDelaySec = 2.2;
        audioRef.current?.playStationChime(
          `Welcome aboard. Doors closing. AI Driver departing ${journey.startStation}.`
        );
        onStationToastRef.current?.(
          'Boarded MAGLEV Cabin! Walk the aisle (W/S), click Sit in Window Seat, or watch the AI Driver.'
        );
      } else if (
        (s.passengerPhase === 'onboard_walking' || s.passengerPhase === 'onboard_seated') &&
        s.speedMps * 3.6 < 3.5 &&
        s.distanceM > 300
      ) {
        // Step off at arrived station!
        const activeStations = getActiveStationsForBranch(
          resolvedStationsRef.current,
          s.selectedBranch
        );
        const curSt =
          activeStations.find((st) => Math.abs(st.distanceM - s.distanceM) <= 130) ??
          activeStations[activeStations.length - 1];
        s.passengerPhase = 'platform_arrived';
        s.platformOffsetLat = 5.8;
        s.platformOffsetZ = 0;
        s.passengerYaw = -Math.PI * 0.5;
        s.completed = true;
        audioRef.current?.playStationChime(
          `Thank you for riding MAGLEV. You have disembarked at ${curSt.name}.`
        );
        onStationToastRef.current?.(`Disembarked at ${curSt.name}!`);
        window.setTimeout(() => {
          onJourneyCompleteRef.current({
            elapsedSec: s.elapsedSec,
            maxSpeedKmh: s.maxSpeedKmh,
            stopAccuracyM: 4,
            stoppedIntermediateCount: Math.max(1, s.stoppedStationsCount),
            overspeedPenaltySec: 0,
            branchTaken: s.selectedBranch,
            playMode: 'passenger',
          });
        }, 1200);
      }
    };

    const handleSitInSeat = (seatId: string) => {
      const s = simRef.current;
      const consist = activeConsistRef.current;
      if (!consist) return;
      const seat =
        consist.passengerSeats.find((st) => st.id === seatId) ?? consist.passengerSeats[0];
      if (!seat) return;
      if (s.passengerPhase === 'platform_start') {
        s.aiDepartureDelaySec = 2.0;
      }
      s.passengerPhase = 'onboard_seated';
      s.seatedSeatId = seat.id;
      s.passengerYaw = seat.defaultYaw;
      s.passengerPitch = -0.03;
      cameraModeRef.current = 'cockpit';
      onCameraModeChangeRef.current('cockpit');
      onStationToastRef.current?.(
        `Seated in Window Seat ${seat.id}. Drag mouse to look out the window or forward at the AI Driver.`
      );
    };

    const handleStandUp = () => {
      const s = simRef.current;
      if (s.passengerPhase === 'onboard_seated') {
        s.passengerPhase = 'onboard_walking';
        s.seatedSeatId = null;
        s.passengerYaw = 0;
        s.passengerPitch = -0.02;
        onStationToastRef.current?.('Standing in cabin aisle. Use W/S to walk.');
      }
    };

    const handleToggleSeat = () => {
      const s = simRef.current;
      if (playModeRef.current !== 'passenger') return;
      if (s.passengerPhase === 'onboard_walking') {
        const defaultSeat = activeConsistRef.current?.passengerSeats[2]?.id ?? '2A';
        handleSitInSeat(defaultSeat);
      } else if (s.passengerPhase === 'onboard_seated') {
        handleStandUp();
      }
    };

    useImperativeHandle(ref, () => ({
      setThrottleTarget: (v: number) => {
        audioRef.current?.unlock();
        simRef.current.throttle = THREE.MathUtils.clamp(v, 0, 1);
        if (v > 0.02) simRef.current.emergencyBrake = false;
      },
      setAccelHeld: (active: boolean) => {
        audioRef.current?.unlock();
        simRef.current.uiAccelHeld = active;
        if (active) simRef.current.emergencyBrake = false;
      },
      setDecelHeld: (active: boolean) => {
        audioRef.current?.unlock();
        simRef.current.uiDecelHeld = active;
      },
      setBrakeHeld: (active: boolean) => {
        audioRef.current?.unlock();
        simRef.current.uiBrakeHeld = active;
      },
      toggleEmergencyBrake: () => {
        audioRef.current?.unlock();
        simRef.current.emergencyBrake = !simRef.current.emergencyBrake;
        if (simRef.current.emergencyBrake) {
          simRef.current.throttle = 0;
          audioRef.current?.playWarningBeep();
        }
      },
      selectBranch: (branch: TrackBranch) => {
        applyBranchChoice(branch);
      },
      setCameraMode: (mode: CameraMode) => {
        cameraModeRef.current = mode;
        onCameraModeChangeRef.current(mode);
      },
      boardOrExitTrain: handleBoardOrExit,
      togglePassengerSeat: handleToggleSeat,
      sitInSeat: handleSitInSeat,
      standUp: handleStandUp,
      setCabinLighting: (mode: TrainCabinLightingMode) => {
        activeConsistRef.current?.setCabinLighting(mode);
      },
      skipToNextStation: () => {
        const s = simRef.current;
        const journey = JOURNEY_BY_ID[journeyId];
        if (journey.isInfinite || s.completed) return;
        const activeStations = getActiveStationsForBranch(
          resolvedStationsRef.current,
          s.selectedBranch
        );
        const nextSt = activeStations[s.nextStationIdx] ?? activeStations[activeStations.length - 1];
        if (!nextSt) return;
        const targetDist = Math.max(s.distanceM, nextSt.distanceM - 240);
        if (targetDist > s.distanceM) {
          s.cumulativeDistanceM += targetDist - s.distanceM;
          s.distanceM = targetDist;
          s.speedMps = Math.min(s.speedMps, 26);
          s.aiDepartureDelaySec = 0;
          s.boardingCountdownSec = 0;
          onStationToastRef.current?.(`Expressing ahead — Approaching ${nextSt.name}!`);
        }
      },
      setTouchWalk: (forward: number, strafe: number) => {
        simRef.current.touchWalkFwd = forward;
        simRef.current.touchWalkStrafe = strafe;
      },
      finishInfiniteRun: () => {
        const s = simRef.current;
        if (s.completed) return;
        s.completed = true;
        s.throttle = 0;
        onJourneyCompleteRef.current({
          elapsedSec: s.elapsedSec,
          maxSpeedKmh: s.maxSpeedKmh,
          stopAccuracyM: 0,
          stoppedIntermediateCount: Math.max(1, s.stoppedStationsCount + s.infiniteLaps),
          overspeedPenaltySec: 0,
          branchTaken: s.selectedBranch,
          playMode: playModeRef.current,
        });
      },
      toggleHeadlights: () => {
        const s = simRef.current;
        const order: Array<'off' | 'low' | 'high'> = ['off', 'low', 'high'];
        const next = order[(order.indexOf(s.headlightsMode) + 1) % order.length];
        s.headlightsMode = next;
        activeConsistRef.current?.setHeadlights(next);
        onStationToastRef.current?.(
          next === 'high' ? 'Headlights: HIGH BEAM' : next === 'low' ? 'Headlights: LOW BEAM' : 'Headlights: OFF'
        );
      },
      toggleWipers: () => {
        const s = simRef.current;
        s.wipersOn = !s.wipersOn;
        onStationToastRef.current?.(s.wipersOn ? 'Windshield Wipers: ON' : 'Windshield Wipers: OFF');
      },
      toggleDoors: () => {
        const s = simRef.current;
        if (s.speedMps * 3.6 > 4) {
          onStationToastRef.current?.('Slow below 4 km/h to open cabin doors');
          return;
        }
        s.manualDoorsOpen = !s.manualDoorsOpen;
        onStationToastRef.current?.(s.manualDoorsOpen ? 'Passenger Doors: OPEN' : 'Passenger Doors: CLOSED');
      },
      togglePantograph: () => {
        const s = simRef.current;
        s.pantographUp = !s.pantographUp;
        onStationToastRef.current?.(s.pantographUp ? 'Roof Pantograph: RAISED' : 'Roof Pantograph: LOWERED');
      },
      toggleCabLight: () => {
        const s = simRef.current;
        s.cabLightOn = !s.cabLightOn;
        activeConsistRef.current?.setCabLight(s.cabLightOn);
        onStationToastRef.current?.(s.cabLightOn ? 'Cab Interior Light: ON' : 'Cab Interior Light: OFF');
      },
      soundHorn: () => {
        audioRef.current?.unlock();
        audioRef.current?.playStationChime('Maglev express horn.');
        onStationToastRef.current?.('Horn Sounded');
      },
      soundBell: () => {
        audioRef.current?.unlock();
        audioRef.current?.playStationChime('Stand clear of the closing doors.');
        onStationToastRef.current?.('Station Warning Bell');
      },
      toggleCruiseControl: () => {
        const s = simRef.current;
        s.cruiseControlOn = !s.cruiseControlOn;
        s.cruiseTargetMps = s.cruiseControlOn ? Math.max(15, s.speedMps) : 0;
        onStationToastRef.current?.(
          s.cruiseControlOn
            ? `Cruise Control LOCKED (${Math.round(s.cruiseTargetMps * 3.6)} km/h)`
            : 'Cruise Control OFF'
        );
      },
      setShiftBoostHeld: (active: boolean) => {
        const s = simRef.current;
        s.uiShiftHeld = active;
        if (active && playModeRef.current === 'driver' && !s.emergencyBrake && s.boardingCountdownSec <= 0) {
          if (trainId === 'link_line_2') {
            s.throttle = 1;
            s.shiftBoostFx = 1.0;
          } else if (!s.shiftBoostUsedOnce) {
            const boostDeltaMps = 20 / 3.6;
            s.shiftBoostUsedOnce = true;
            s.shiftBoostCapBonusMps = boostDeltaMps;
            const boostedCap = TRAIN_BY_ID[trainId].maxSpeedKmh / 3.6 + boostDeltaMps;
            s.speedMps = Math.min(boostedCap, s.speedMps + boostDeltaMps);
            s.throttle = Math.max(s.throttle, 0.85);
            s.shiftBoostFx = 1.0;
            onStationToastRef.current?.(`Shift Boost +20 km/h (${Math.round(s.speedMps * 3.6)} km/h)`);
          }
        }
      },
      resetRun: () => {
        const s = simRef.current;
        s.distanceM = 14;
        s.cumulativeDistanceM = 0;
        s.infiniteLaps = 0;
        s.speedMps = 0;
        s.throttle = 0;
        s.brake = 0;
        s.emergencyBrake = false;
        s.elapsedSec = 0;
        s.maxSpeedKmh = 0;
        s.overspeedPenaltySec = 0;
        s.nextStationIdx = 1;
        s.boardingCountdownSec = 0;
        s.stoppedStationsCount = 0;
        s.completed = false;
        s.selectedBranch = 'left';
        s.branchLocked = false;
        s.tiltRad = 0;
        s.tiltTargetRad = 0;
        s.tiltPulseTimer = 0;
        s.passengerPhase = 'platform_start';
        s.seatedSeatId = null;
        s.doorOpenFrac = 1;
        s.passengerLocalZ = -4.5;
        s.passengerLocalX = 0;
        s.platformOffsetZ = 2.0;
        s.platformOffsetLat = 6.2;
        s.passengerYaw = -Math.PI * 0.48;
        s.passengerPitch = -0.04;
        s.aiDepartureDelaySec = 0;
        s.cockpitLookYaw = 0;
        s.cockpitLookPitch = 0;
        s.derailRisk = 0;
        s.derailed = false;
        s.derailTimer = 0;
        s.derailExploded = false;
        s.derailCars = [];
        s.shiftBoostUsedOnce = false;
        s.shiftBoostCapBonusMps = 0;
        s.cruiseControlOn = false;
        s.dTapCount = 0;
        s.dTapLastMs = 0;
      },
      unlockAudio: () => {
        audioRef.current?.unlock();
      },
    }));

    useEffect(() => {
      const container = mountRef.current;
      if (!container) return;

      const train = TRAIN_BY_ID[trainId];
      const journey = JOURNEY_BY_ID[journeyId];
      const quality = settingsRef.current.graphicsQuality;

      // Reset run when train, journey, or playMode changes
      const sim = simRef.current;
      sim.distanceM = demoModeRef.current ? 450 : 14;
      sim.cumulativeDistanceM = 0;
      sim.infiniteLaps = 0;
      sim.speedMps = demoModeRef.current ? Math.min(115, (train.maxSpeedKmh * 0.85) / 3.6) : 0;
      sim.accelMps2 = 0;
      sim.pitchRad = 0;
      sim.heaveM = 0;
      sim.throttle = 0;
      sim.brake = 0;
      sim.emergencyBrake = false;
      sim.elapsedSec = 0;
      sim.maxSpeedKmh = 0;
      sim.overspeedPenaltySec = 0;
      sim.nextStationIdx = 1;
      sim.boardingCountdownSec = 0;
      sim.stoppedStationsCount = 0;
      sim.completed = false;
      sim.selectedBranch = 'left';
      sim.branchLocked = false;
      sim.tiltRad = 0;
      sim.tiltTargetRad = 0;
      sim.tiltPulseTimer = 0;
      sim.passengerPhase = 'platform_start';
      sim.passengerLocalZ = -5.5;
      sim.passengerLocalX = 0;
      sim.platformOffsetZ = 2.0;
      sim.platformOffsetLat = 5.7;
      sim.passengerYaw = -Math.PI * 0.48;
      sim.passengerPitch = -0.04;
      sim.aiDepartureDelaySec = 0;
      sim.cockpitLookYaw = 0;
      sim.cockpitLookPitch = 0;
      earthElevRef.current.initialized = false;
      earthElevRef.current.lastQueryMs = 0;

      if (!audioRef.current) {
        audioRef.current = new MaglevAudioEngine(settingsRef.current);
      }

      const width = Math.max(320, container.clientWidth);
      const height = Math.max(240, container.clientHeight);

      // Transparent scene so Google Earth 3D renders live Photorealistic 3D terrain, cities, mountains & trees behind the elevated track!
      const scene = new THREE.Scene();
      scene.background = null;
      scene.fog = null;

      const camera = new THREE.PerspectiveCamera(62, width / height, 0.12, 5200);

      const effectiveQuality = fastMode ? 'low' : quality;
      const isLow = effectiveQuality === 'low';
      const isMedium = effectiveQuality === 'medium';
      const renderer = new THREE.WebGLRenderer({
        alpha: !isLow,
        antialias: !isSoftwareGl && effectiveQuality === 'high',
        powerPreference: 'high-performance',
      });
      if (isLow) {
        scene.background = new THREE.Color(journey.skyHorizonHex);
        renderer.setClearColor(journey.skyHorizonHex, 1);
      } else {
        renderer.setClearColor(0x000000, 0);
      }
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.12;
      const prCap = isLow ? 0.85 : isMedium ? 1 : 1.5;
      renderer.setPixelRatio(
        isSoftwareGl || isLow ? prCap : Math.min(window.devicePixelRatio, prCap)
      );
      renderer.setSize(width, height);
      renderer.shadowMap.enabled = !isSoftwareGl && effectiveQuality === 'high';
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      renderer.domElement.style.position = 'absolute';
      renderer.domElement.style.inset = '0';
      renderer.domElement.style.width = '100%';
      renderer.domElement.style.height = '100%';
      renderer.domElement.style.zIndex = '1';

      container.innerHTML = '';
      container.appendChild(renderer.domElement);

      let envTex: THREE.Texture | null = null;
      if (effectiveQuality === 'high') {
        const pmrem = new THREE.PMREMGenerator(renderer);
        envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
        scene.environment = envTex;
        pmrem.dispose();
      }

      const hemi = new THREE.HemisphereLight(journey.skyHorizonHex, '#1e293b', isLow ? 1.2 : isMedium ? 1.05 : 0.9);
      scene.add(hemi);

      const sun = new THREE.DirectionalLight(journey.sunColorHex, 1.9);
      sun.position.set(160, 260, 120);
      if (!isSoftwareGl && effectiveQuality === 'high') {
        sun.castShadow = true;
        sun.shadow.mapSize.set(1024, 1024);
        sun.shadow.camera.near = 20;
        sun.shadow.camera.far = 550;
        const d = 110;
        sun.shadow.camera.left = -d;
        sun.shadow.camera.right = d;
        sun.shadow.camera.top = d;
        sun.shadow.camera.bottom = -d;
        sun.shadow.bias = -0.0005;
        sun.shadow.normalBias = 0.03;
      }
      scene.add(sun);
      scene.add(sun.target);

      const world = buildMaglevWorld(
        journey,
        effectiveQuality,
        fastMode ? false : Boolean(train.usesCatenary)
      );
      scene.add(world.group);
      resolvedStationsRef.current = world.resolvedStations;
      sim.earthSectorName = world.initialEarthSectorName;
      earthElevRef.current = {
        elevM: world.baseMslDatumM,
        targetElevM: world.baseMslDatumM,
        lastQueryMs: 0,
        initialized: false,
      };

      const consist = buildMaglevConsist(train, {
        destinationLabel: journey.endStation,
        fastMode,
      });
      activeConsistRef.current = consist;
      onSeatsReadyRef.current?.(consist.passengerSeats);
      scene.add(consist.root);
      const exteriorNoseObj = consist.cars[0].getObjectByName('exteriorNose');

      // 3D DERAILMENT FIREBALL & FLAMES EXPLOSION RIG (activated only on overspeed curve derailment!)
      const explosionGroup = new THREE.Group();
      explosionGroup.visible = false;
      scene.add(explosionGroup);
      const coreFlashMat = new THREE.MeshBasicMaterial({
        color: '#fffbeb',
        transparent: true,
        opacity: 0.95,
      });
      const coreFlash = new THREE.Mesh(new THREE.SphereGeometry(2.6, 16, 16), coreFlashMat);
      explosionGroup.add(coreFlash);

      const flameSpecs = [
        { color: '#f97316', ox: 0, oy: 1.2, oz: 0, r: 3.4 },
        { color: '#ef4444', ox: 2.2, oy: 0.8, oz: 1.8, r: 2.8 },
        { color: '#fbbf24', ox: -2.0, oy: 1.6, oz: -1.4, r: 2.5 },
        { color: '#ea580c', ox: 1.4, oy: 2.4, oz: -2.1, r: 2.3 },
        { color: '#dc2626', ox: -1.6, oy: 0.9, oz: 2.3, r: 2.6 },
      ];
      const flameMeshes = flameSpecs.map((f) => {
        const mat = new THREE.MeshBasicMaterial({
          color: f.color,
          transparent: true,
          opacity: 0.9,
        });
        const m = new THREE.Mesh(new THREE.DodecahedronGeometry(f.r, 1), mat);
        m.position.set(f.ox, f.oy, f.oz);
        explosionGroup.add(m);
        return { mesh: m, mat, base: f };
      });

      const smokeMat = new THREE.MeshStandardMaterial({
        color: '#1e293b',
        roughness: 0.95,
        transparent: true,
        opacity: 0.78,
      });
      const smokePuffs = Array.from({ length: 10 }, (_, idx) => {
        const m = new THREE.Mesh(new THREE.DodecahedronGeometry(2.4 + (idx % 3) * 0.7, 1), smokeMat);
        explosionGroup.add(m);
        return {
          mesh: m,
          ox: (Math.sin(idx * 2.1) * 4.5),
          oz: (Math.cos(idx * 1.7) * 4.5),
          riseSpeed: 5.5 + (idx % 4) * 2.2,
        };
      });

      const sparkMat = new THREE.MeshBasicMaterial({ color: '#fde047' });
      const sparkGeo = new THREE.BoxGeometry(0.45, 0.45, 0.9);
      const sparks = Array.from({ length: 24 }, (_, idx) => {
        const m = new THREE.Mesh(sparkGeo, sparkMat);
        explosionGroup.add(m);
        const angle = (idx / 24) * Math.PI * 2;
        const speed = 14 + (idx % 5) * 6;
        return {
          mesh: m,
          vx: Math.cos(angle) * speed,
          vy: 12 + (idx % 4) * 5,
          vz: Math.sin(angle) * speed,
        };
      });

      // Stage-1 Rail-Grind Sparks & Concrete Dust Plume Rig (fires while wheels skid off track & parapet!)
      const grindGroup = new THREE.Group();
      grindGroup.visible = false;
      scene.add(grindGroup);
      const grindSparkMat = new THREE.MeshBasicMaterial({ color: '#fbbf24' });
      const grindDustMat = new THREE.MeshStandardMaterial({
        color: '#94a3b8',
        roughness: 0.92,
        transparent: true,
        opacity: 0.62,
      });
      const grindSparks = Array.from({ length: 20 }, (_, idx) => {
        const m = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 0.85), grindSparkMat);
        grindGroup.add(m);
        return {
          mesh: m,
          phase: (idx / 20) * Math.PI * 2,
          spreadX: ((idx % 5) - 2) * 1.1,
          spreadY: 0.6 + (idx % 4) * 0.75,
        };
      });
      const grindDust = Array.from({ length: 8 }, (_, idx) => {
        const m = new THREE.Mesh(new THREE.DodecahedronGeometry(1.1 + (idx % 3) * 0.45, 1), grindDustMat);
        grindGroup.add(m);
        return {
          mesh: m,
          offsetZ: -idx * 2.4,
          offsetX: ((idx % 3) - 1) * 1.2,
        };
      });

      const triggerStagedDerailment = (
        originFrame: TrackFrame,
        outwardSign: -1 | 1,
        toastMessage: string
      ) => {
        sim.derailed = true;
        sim.derailTimer = 0;
        sim.derailExploded = false;
        sim.derailExplodeTime = 0;
        sim.derailTrackY = originFrame.position.y;
        sim.derailOutwardSign = outwardSign;
        sim.derailStartDistM = sim.distanceM;
        sim.derailForwardSpeedMps = THREE.MathUtils.clamp(sim.speedMps, 26, 78);
        sim.throttle = 0;
        sim.cruiseControlOn = false;
        sim.shiftBoostFx = 0;

        sim.derailCars = consist.cars.map((_, idx) => ({
          falling: false,
          fallDelay: 1.18 + idx * 0.19,
          latOff: 0,
          latVel: 0,
          yawOff: 0,
          rollOff: 0,
          pitchOff: 0,
          vel: new THREE.Vector3(),
          spin: new THREE.Vector3(
            0.55 + idx * 0.18,
            outwardSign * (0.65 + idx * 0.16),
            outwardSign * (1.25 - idx * 0.14)
          ),
        }));

        // Cinematic side-ahead camera watching the train lose alignment, run off the parapet & fall!
        sim.derailCamAnchor
          .copy(originFrame.position)
          .addScaledVector(originFrame.tangent, 26)
          .addScaledVector(originFrame.right, outwardSign * 28)
          .add(new THREE.Vector3(0, 12, 0));
        sim.derailCamPos.copy(camera.position);

        audioRef.current?.playWarningBeep();
        onStationToastRef.current?.(toastMessage);
      };

      // Keyboard controls (E/Q throttle, S brake, Shift boost, Space E-Brake, A/D & Arrows track switch + tilt, 1-5/C camera)
      const onKeyDown = (e: KeyboardEvent) => {
        if (isTypingInInput(e.target) || demoModeRef.current) return;
        if (e.ctrlKey || e.altKey || e.metaKey) return;
        const code = e.code;

        if (code === 'Escape' || code === 'KeyP') {
          e.preventDefault();
          onTogglePauseRef.current();
          return;
        }
        if (pausedRef.current || preloadingRef.current) return;

        audioRef.current?.unlock();

        if (code === 'ShiftLeft' || code === 'ShiftRight') {
          sim.keys.shift = true;
          if (playModeRef.current === 'driver' && !sim.emergencyBrake && sim.boardingCountdownSec <= 0) {
            if (train.id === 'link_line_2') {
              // EXCLUSIVE 2 LINE INFINITE SHIFT BOOST UP TO 10^30 KM/H!
              sim.throttle = 1;
              sim.shiftBoostFx = 1.0;
              if (!e.repeat) {
                const maxWarpMps = 1e30 / 3.6;
                sim.speedMps = Math.min(maxWarpMps, Math.max(sim.speedMps * 2.5 + 35, 160));
                sim.pitchRad = Math.max(-0.038, sim.pitchRad - 0.018);
                onStationToastRef.current?.('2 LINE INFINITE WARP BOOST ENGAGED (Up to 10³⁰ km/h!)');
              }
            } else if (!e.repeat && !sim.shiftBoostUsedOnce) {
              // Normal trains: STRICTLY +20 km/h ONCE (anti-spam fix!)
              const boostDeltaMps = 20 / 3.6;
              sim.shiftBoostUsedOnce = true;
              sim.shiftBoostCapBonusMps = boostDeltaMps;
              const boostedCap = train.maxSpeedKmh / 3.6 + boostDeltaMps;
              sim.speedMps = Math.min(boostedCap, sim.speedMps + boostDeltaMps);
              sim.throttle = Math.max(sim.throttle, 0.85);
              sim.shiftBoostFx = 1.0;
              sim.pitchRad = Math.max(-0.032, sim.pitchRad - 0.016);
              onStationToastRef.current?.(`Shift Boost +20 km/h (${Math.round(sim.speedMps * 3.6)} km/h)`);
            }
          }
        } else if (code === 'KeyE') {
          sim.keys.e = true;
          if (sim.emergencyBrake) sim.emergencyBrake = false;
        } else if (code === 'KeyQ') {
          sim.keys.q = true;
        } else if (code === 'KeyS') {
          sim.keys.s = true;
        } else if (code === 'KeyW') {
          sim.keys.w = true;
        } else if (code === 'KeyA') {
          sim.keys.a = true;
          if (playModeRef.current === 'driver' || sim.passengerPhase === 'onboard_seated') {
            applyBranchChoice('left');
          }
        } else if (code === 'KeyD') {
          sim.keys.d = true;
          if (playModeRef.current === 'driver' || sim.passengerPhase === 'onboard_seated') {
            applyBranchChoice('right');
          }
          // 2 LINE FUN EASTER EGG: Press D 3 times to intentionally derail & explode into flames!
          if (
            train.id === 'link_line_2' &&
            !e.repeat &&
            !sim.derailed &&
            !sim.completed
          ) {
            const nowMs = performance.now();
            if (nowMs - sim.dTapLastMs <= 1600) {
              sim.dTapCount += 1;
            } else {
              sim.dTapCount = 1;
            }
            sim.dTapLastMs = nowMs;
            if (sim.dTapCount === 2) {
              onStationToastRef.current?.('Press D once more to DERAIL 2 Line for fun!');
            } else if (sim.dTapCount >= 3) {
              sim.dTapCount = 0;
              const derailFrame: TrackFrame = {
                position: new THREE.Vector3(),
                tangent: new THREE.Vector3(),
                up: new THREE.Vector3(),
                right: new THREE.Vector3(),
                bankRad: 0,
                grade: 0,
              };
              world.sampleTrack(sim.distanceM, sim.selectedBranch, derailFrame);
              triggerStagedDerailment(derailFrame, -1, '💥 2 LINE MANUAL DERAIL (D×3) — RUNNING OFF THE RAILS!');
            }
          }
        } else if (code === 'ArrowLeft') {
          e.preventDefault();
          applyBranchChoice('left');
        } else if (code === 'ArrowRight') {
          e.preventDefault();
          applyBranchChoice('right');
        } else if (code === 'Space') {
          e.preventDefault();
          sim.emergencyBrake = !sim.emergencyBrake;
          if (sim.emergencyBrake) {
            sim.throttle = 0;
            sim.cruiseControlOn = false;
            sim.shiftBoostCapBonusMps = 0;
            sim.shiftBoostUsedOnce = false;
            sim.shiftBoostFx = 0;
            audioRef.current?.playWarningBeep();
          }
        } else if (code === 'Digit1') {
          onCameraModeChangeRef.current('cockpit');
        } else if (code === 'Digit2') {
          onCameraModeChangeRef.current('front');
        } else if (code === 'Digit3') {
          onCameraModeChangeRef.current('chase');
        } else if (code === 'Digit4') {
          onCameraModeChangeRef.current('side');
        } else if (code === 'Digit5') {
          onCameraModeChangeRef.current('free');
        } else if (code === 'KeyB' && playModeRef.current === 'driver') {
          audioRef.current?.playStationChime('Maglev express horn.');
          onStationToastRef.current?.('Horn Sounded');
        } else if (code === 'KeyG' && playModeRef.current === 'driver') {
          audioRef.current?.playStationChime('Stand clear of the closing doors.');
          onStationToastRef.current?.('Station Warning Bell');
        } else if (code === 'KeyL' && playModeRef.current === 'driver') {
          const order: Array<'off' | 'low' | 'high'> = ['off', 'low', 'high'];
          const nextMode = order[(order.indexOf(sim.headlightsMode) + 1) % order.length];
          sim.headlightsMode = nextMode;
          consist.setHeadlights(nextMode);
          onStationToastRef.current?.(
            nextMode === 'high' ? 'Headlights: HIGH BEAM' : nextMode === 'low' ? 'Headlights: LOW BEAM' : 'Headlights: OFF'
          );
        } else if (code === 'KeyV' && playModeRef.current === 'driver') {
          sim.wipersOn = !sim.wipersOn;
          onStationToastRef.current?.(sim.wipersOn ? 'Windshield Wipers: ON' : 'Windshield Wipers: OFF');
        } else if (code === 'KeyO' && playModeRef.current === 'driver') {
          if (sim.speedMps * 3.6 <= 4) {
            sim.manualDoorsOpen = !sim.manualDoorsOpen;
            onStationToastRef.current?.(sim.manualDoorsOpen ? 'Passenger Doors: OPEN' : 'Passenger Doors: CLOSED');
          } else {
            onStationToastRef.current?.('Stop train before opening doors');
          }
        } else if (code === 'KeyU' && playModeRef.current === 'driver') {
          sim.pantographUp = !sim.pantographUp;
          onStationToastRef.current?.(sim.pantographUp ? 'Roof Pantograph: RAISED' : 'Roof Pantograph: LOWERED');
        } else if (code === 'KeyK' && playModeRef.current === 'driver') {
          sim.cabLightOn = !sim.cabLightOn;
          consist.setCabLight(sim.cabLightOn);
          onStationToastRef.current?.(sim.cabLightOn ? 'Cab Interior Light: ON' : 'Cab Interior Light: OFF');
        } else if (code === 'KeyT' && playModeRef.current === 'driver') {
          sim.cruiseControlOn = !sim.cruiseControlOn;
          sim.cruiseTargetMps = sim.cruiseControlOn ? Math.max(15, sim.speedMps) : 0;
          onStationToastRef.current?.(
            sim.cruiseControlOn
              ? `Cruise Control LOCKED (${Math.round(sim.cruiseTargetMps * 3.6)} km/h)`
              : 'Cruise Control OFF'
          );
        } else if (code === 'KeyC') {
          const order: CameraMode[] = ['cockpit', 'front', 'chase', 'side', 'free'];
          const idx = order.indexOf(cameraModeRef.current);
          onCameraModeChangeRef.current(order[(idx + 1) % order.length]);
        }
      };

      const onKeyUp = (e: KeyboardEvent) => {
        if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') sim.keys.shift = false;
        else if (e.code === 'KeyE') sim.keys.e = false;
        else if (e.code === 'KeyQ') sim.keys.q = false;
        else if (e.code === 'KeyS') sim.keys.s = false;
        else if (e.code === 'KeyW') sim.keys.w = false;
        else if (e.code === 'KeyA') sim.keys.a = false;
        else if (e.code === 'KeyD') sim.keys.d = false;
      };

      const onPointerDown = (e: PointerEvent) => {
        if (demoModeRef.current) return;
        sim.dragging = true;
        sim.lastMouseX = e.clientX;
        sim.lastMouseY = e.clientY;
      };
      const onPointerMove = (e: PointerEvent) => {
        if (!sim.dragging || demoModeRef.current) return;
        const sens = 0.0052 * (settingsRef.current.cameraSensitivity || 1);
        const dx = e.clientX - sim.lastMouseX;
        const dy = e.clientY - sim.lastMouseY;
        sim.lastMouseX = e.clientX;
        sim.lastMouseY = e.clientY;

        if (cameraModeRef.current === 'cockpit') {
          sim.cockpitLookYaw = THREE.MathUtils.clamp(sim.cockpitLookYaw - dx * sens, -0.75, 0.75);
          sim.cockpitLookPitch = THREE.MathUtils.clamp(sim.cockpitLookPitch - dy * sens, -0.35, 0.25);
        } else {
          sim.freeYaw -= dx * sens;
          sim.freePitch = THREE.MathUtils.clamp(sim.freePitch + dy * sens, 0.04, 1.15);
        }
      };
      const onPointerUp = () => {
        sim.dragging = false;
      };
      const onWheel = (e: WheelEvent) => {
        if (cameraModeRef.current !== 'free' || demoModeRef.current) return;
        sim.freeDist = THREE.MathUtils.clamp(sim.freeDist + e.deltaY * 0.02, 12, 75);
      };

      window.addEventListener('keydown', onKeyDown);
      window.addEventListener('keyup', onKeyUp);
      renderer.domElement.addEventListener('pointerdown', onPointerDown);
      window.addEventListener('pointermove', onPointerMove);
      window.addEventListener('pointerup', onPointerUp);
      renderer.domElement.addEventListener('wheel', onWheel, { passive: true });

      const onResize = () => {
        if (!mountRef.current) return;
        const w = Math.max(320, mountRef.current.clientWidth);
        const h = Math.max(240, mountRef.current.clientHeight);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
      };
      const ro = new ResizeObserver(onResize);
      ro.observe(container);

      let frameId = 0;
      let disposed = false;
      const clock = new THREE.Clock();
      let fpsAccum = 0;
      let fpsFrames = 0;
      let currentFps = 60;
      let lastTelemetryMs = 0;
      let cameraInitialized = false;
      // Reusable scratch math objects for zero-GC car-to-car anti-interpenetration & bounce physics
      const _fwdA = new THREE.Vector3();
      const _fwdB = new THREE.Vector3();
      const _ptA = new THREE.Vector3();
      const _ptB = new THREE.Vector3();
      const _colNormal = new THREE.Vector3();
      const _relVel = new THREE.Vector3();
      const CAR_SPHERE_OFFSETS = [-7.8, -3.9, 0, 3.9, 7.8];
      const CAR_SPHERE_RADIUS = 1.92;
      const MIN_ADJ_CAR_CENTER_DIST = 18.85;

      const afterDraw = (cb: () => void) => {
        const gl = renderer.getContext() as WebGL2RenderingContext;
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (disposed) return;
          const st = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (st === gl.UNSIGNALED) {
            frameId = window.setTimeout(poll, 5);
          } else {
            if (sync) gl.deleteSync(sync);
            frameId = window.setTimeout(cb, 80);
          }
        };
        frameId = window.setTimeout(poll, 5);
      };

      const tick = () => {
        if (disposed) return;
        const rawDt = clock.getDelta();
        const dt = Math.min(0.05, Math.max(0.001, rawDt));
        const elapsed = clock.elapsedTime;

        fpsAccum += rawDt;
        fpsFrames++;
        if (fpsAccum >= 0.5) {
          currentFps = Math.round(fpsFrames / fpsAccum);
          fpsAccum = 0;
          fpsFrames = 0;
        }

        const isDemo = demoModeRef.current;
        const isPaused = (pausedRef.current || preloadingRef.current) && !isDemo;
        const isPassenger = false; // Passenger mode removed — pure Maglev 2.0 Driver experience!
        const maxSpeedMps = train.maxSpeedKmh / 3.6;

        // Track Separator lock & approach queries
        const split = journey.trackSplit;
        if (!sim.branchLocked && sim.distanceM >= split.splitStartM) {
          sim.branchLocked = true;
        }
        const activeStations = getActiveStationsForBranch(
          world.resolvedStations,
          sim.selectedBranch
        );
        if (sim.nextStationIdx >= activeStations.length) {
          sim.nextStationIdx = activeStations.length - 1;
        }
        const nextStation = activeStations[sim.nextStationIdx] ?? activeStations[activeStations.length - 1];

        // 1. PHYSICS & AI DRIVER SIMULATION
        const isWarpTrain = train.maxSpeedKmh > 10000;
        const isInfinite = Boolean(journey.isInfinite);
        if (isDemo) {
          const demoSpeedMps = Math.min(125, Math.max(76, maxSpeedMps * 0.92));
          sim.speedMps = THREE.MathUtils.damp(sim.speedMps, demoSpeedMps, 2, dt);
          sim.distanceM += sim.speedMps * dt;
          if (sim.distanceM > world.totalLengthM - 300) {
            sim.distanceM = 300;
          }
          sim.throttle = 0.92;
          sim.brake = 0;
          sim.emergencyBrake = false;
        } else if (!isPaused && !sim.completed) {
          sim.elapsedSec += dt;

          // Decay user tilt lean back to 0 smoothly after switching/pressing Left or Right
          if (sim.tiltPulseTimer > 0) {
            sim.tiltPulseTimer = Math.max(0, sim.tiltPulseTimer - dt);
            if (sim.tiltPulseTimer === 0) sim.tiltTargetRad = 0;
          }
          sim.tiltRad = THREE.MathUtils.damp(sim.tiltRad, sim.tiltTargetRad, 7.5, dt);

          // Sample track grade & bank
          world.sampleTrack(sim.distanceM, sim.selectedBranch, _leadFrame);

          if (isPassenger) {
            // PASSENGER MODE WALKING & AI DRIVER ENGINE
            const walkFwd = (sim.keys.w ? 1 : 0) - (sim.keys.s ? 1 : 0) + sim.touchWalkFwd;
            const walkStrafe = (sim.keys.d ? 1 : 0) - (sim.keys.a ? 1 : 0) + sim.touchWalkStrafe;

            if (sim.passengerPhase === 'platform_start') {
              // Walk freely along the 3D station platform!
              sim.speedMps = 0;
              sim.throttle = 0;
              sim.brake = 0.4;
              const walkSpd = 5.4;
              sim.platformOffsetZ = THREE.MathUtils.clamp(
                sim.platformOffsetZ + (Math.cos(sim.passengerYaw) * walkFwd - Math.sin(sim.passengerYaw) * walkStrafe) * walkSpd * dt,
                -35,
                35
              );
              sim.platformOffsetLat = THREE.MathUtils.clamp(
                sim.platformOffsetLat + (Math.sin(sim.passengerYaw) * walkFwd + Math.cos(sim.passengerYaw) * walkStrafe) * walkSpd * dt,
                4.2,
                8.8
              );
            } else if (sim.passengerPhase === 'onboard_walking' || sim.passengerPhase === 'onboard_seated') {
              // Passenger walking inside center cabin aisle
              if (sim.passengerPhase === 'onboard_walking') {
                const aisleSpd = 4.2;
                const fwdStep = Math.cos(sim.passengerYaw) * walkFwd - Math.sin(sim.passengerYaw) * walkStrafe;
                const sideStep = Math.sin(sim.passengerYaw) * walkFwd + Math.cos(sim.passengerYaw) * walkStrafe;
                sim.passengerLocalZ = THREE.MathUtils.clamp(
                  sim.passengerLocalZ + fwdStep * aisleSpd * dt,
                  consist.passengerAisleBoundsZ[0],
                  consist.passengerAisleBoundsZ[1]
                );
                sim.passengerLocalX = THREE.MathUtils.clamp(
                  sim.passengerLocalX + sideStep * aisleSpd * 0.5 * dt,
                  -0.46,
                  0.46
                );
              }

              // AI DRIVER smoothly pilots the train along the chosen branch & stops cleanly at stations!
              if (sim.aiDepartureDelaySec > 0) {
                sim.aiDepartureDelaySec = Math.max(0, sim.aiDepartureDelaySec - dt);
                sim.throttle = 0;
                sim.brake = 0.6;
                sim.speedMps = Math.max(0, sim.speedMps - 8 * dt);
              } else if (sim.boardingCountdownSec > 0) {
                sim.boardingCountdownSec = Math.max(0, sim.boardingCountdownSec - dt);
                sim.throttle = 0;
                sim.brake = 0.8;
                sim.speedMps = Math.max(0, sim.speedMps - 9 * dt);
                if (sim.boardingCountdownSec === 0) {
                  sim.nextStationIdx = Math.min(activeStations.length - 1, sim.nextStationIdx + 1);
                  const nextName = activeStations[sim.nextStationIdx]?.name ?? journey.endStation;
                  audioRef.current?.playStationChime(
                    `Doors closing. Next stop: ${nextName}.`
                  );
                  onStationToastRef.current?.(`Departing for ${nextName} — Enjoy the ride!`);
                }
              } else {
                const distToSt = nextStation.distanceM - sim.distanceM;
                const trackLimMps = Math.min(
                  isWarpTrain ? 130 : maxSpeedMps,
                  world.getSpeedLimitAt(sim.distanceM) / 3.6
                );
                // Safe smooth stopping curve: v = sqrt(2 * a * d)
                const comfortableBrakeA = train.serviceBrakeMps2 * 0.52;
                const approachTargetMps =
                  distToSt > 10 ? Math.sqrt(Math.max(0, 2 * comfortableBrakeA * (distToSt - 4))) : 0;
                const desiredMps = Math.min(trackLimMps, approachTargetMps);

                if (sim.speedMps < desiredMps - 1.2) {
                  sim.throttle = THREE.MathUtils.damp(sim.throttle, 0.92, 3, dt);
                  sim.brake = THREE.MathUtils.damp(sim.brake, 0, 5, dt);
                } else if (sim.speedMps > desiredMps + 0.8) {
                  sim.throttle = THREE.MathUtils.damp(sim.throttle, 0, 6, dt);
                  const err = (sim.speedMps - desiredMps) / 18;
                  sim.brake = THREE.MathUtils.damp(sim.brake, THREE.MathUtils.clamp(err, 0.18, 0.95), 5, dt);
                } else {
                  sim.throttle = THREE.MathUtils.damp(sim.throttle, 0.35, 3, dt);
                  sim.brake = THREE.MathUtils.damp(sim.brake, 0, 5, dt);
                }

                const aiCapMps = isWarpTrain ? 135 : maxSpeedMps;
                const speedRatio = sim.speedMps / aiCapMps;
                const thrustCurve = Math.max(0.18, 1 - Math.pow(speedRatio, 1.55));
                const propAccel = sim.throttle * Math.min(9.5, train.maxAccelMps2) * thrustCurve;
                const aeroDrag = train.dragCoeff * sim.speedMps * sim.speedMps + 0.04;
                const netAccel = propAccel - aeroDrag - sim.brake * Math.min(10, train.serviceBrakeMps2);
                sim.speedMps = THREE.MathUtils.clamp(sim.speedMps + netAccel * dt, 0, aiCapMps);
                sim.cumulativeDistanceM += sim.speedMps * dt;
                if (isInfinite) {
                  sim.distanceM += Math.min(sim.speedMps, 420) * dt;
                  if (sim.distanceM >= world.totalLengthM) {
                    sim.distanceM %= world.totalLengthM;
                    sim.infiniteLaps += 1;
                    sim.branchLocked = false;
                    sim.nextStationIdx = 1;
                    sim.earthSectorName = world.advanceInfiniteEarthSector(sim.infiniteLaps);
                    onStationToastRef.current?.(
                      `Google Earth Sector ${sim.infiniteLaps + 1}: ${sim.earthSectorName}`
                    );
                  }
                } else {
                  sim.distanceM = Math.min(world.totalLengthM - 16, sim.distanceM + sim.speedMps * dt);
                }

                if (Math.abs(distToSt) <= 35 && sim.speedMps * 3.6 < 2.2) {
                  sim.speedMps = 0;
                  sim.stoppedStationsCount++;
                  if (nextStation.isTerminal && !isInfinite) {
                    sim.boardingCountdownSec = 999; // Wait for passenger to step off!
                    audioRef.current?.playStationChime(
                      `Arrived at ${nextStation.name}. Press F or click Step Off Train to disembark.`
                    );
                    onStationToastRef.current?.(
                      `Arrived at ${nextStation.name}! Press [F] or click Step Off Train to exit.`
                    );
                  } else {
                    sim.boardingCountdownSec = 7.5; // Give passenger time to disembark if they want!
                    audioRef.current?.playStationChime(
                      `Now stopping at ${nextStation.name}. Press F to step off here, or stay aboard.`
                    );
                    onStationToastRef.current?.(
                      `Stopped at ${nextStation.name}! Press [F] to step off here, or stay aboard (departing in 7s).`
                    );
                  }
                }
              }
            }
          } else {
            // DRIVER MODE PHYSICS: Authentic Superconducting LSM Thrust, Levitation Transition,
            // Aerodynamic + Tunnel Piston Drag, Grade Gravity, Regen + High-Speed Aero Braking!
            if (sim.keys.e || sim.uiAccelHeld) {
              sim.throttle = Math.min(1, sim.throttle + 0.72 * dt);
            }
            if (sim.keys.q || sim.uiDecelHeld) {
              sim.throttle = Math.max(0, sim.throttle - 0.78 * dt);
            }

            const brakePressed = sim.keys.s || sim.uiBrakeHeld;
            if (brakePressed) {
              sim.brake = Math.min(1, sim.brake + 2.6 * dt);
              sim.throttle = Math.max(0, sim.throttle - 1.05 * dt);
            } else {
              sim.brake = Math.max(0, sim.brake - 3.6 * dt);
            }

            const inTunnelNow = world.isDistanceInTunnel(sim.distanceM);
            if (sim.boardingCountdownSec > 0) {
              sim.accelMps2 = THREE.MathUtils.damp(sim.accelMps2, -6, 8, dt);
              sim.speedMps = Math.max(0, sim.speedMps * Math.exp(-4.2 * dt) - 8 * dt);
            } else if (isWarpTrain) {
              // Special Edition Warp Curve
              if (sim.emergencyBrake) {
                sim.speedMps = Math.max(0, sim.speedMps * Math.exp(-5.5 * dt) - 35 * dt);
              } else if (sim.brake > 0.02) {
                sim.speedMps = Math.max(0, sim.speedMps * Math.exp(-3.4 * sim.brake * dt) - 22 * sim.brake * dt);
              } else if (sim.throttle > 0.01) {
                const linearBoost = sim.throttle * 28 * dt;
                const expFactor = Math.exp(sim.throttle * 2.15 * dt);
                sim.speedMps = Math.min(maxSpeedMps, sim.speedMps * expFactor + linearBoost);
              } else {
                sim.speedMps = Math.max(0, sim.speedMps * Math.exp(-0.22 * dt) - 0.6 * dt);
              }
            } else {
              const v = sim.speedMps;
              const speedKmhPhys = v * 3.6;
              const speedRatio = THREE.MathUtils.clamp(v / Math.max(1, maxSpeedMps), 0, 1.05);
              // Realistic LSM force curve: crisp magnetic launch off platform, strong mid-range pull, smooth top-end taper
              const lowSpeedTractionBoost = speedKmhPhys < 65 ? 1.18 : 1.0;
              const thrustCurve = Math.max(0.14, 1 - Math.pow(speedRatio, 1.85)) * lowSpeedTractionBoost;
              const propAccel = sim.emergencyBrake ? 0 : sim.throttle * train.maxAccelMps2 * thrustCurve;

              // Rolling wheel resistance fades out once superconducting levitation engages (> 42 km/h)
              const wheelContactFrac = 1 - THREE.MathUtils.smoothstep(speedKmhPhys, 32, 72);
              const wheelDrag = v > 0.15 ? 0.09 * wheelContactFrac : 0;
              // Electromagnetic eddy-current drag peaks gently during levitation liftoff (~55 km/h), then drops!
              const magDrag = v > 0.5 ? 0.16 * Math.exp(-Math.pow((speedKmhPhys - 52) / 38, 2)) : 0;
              // Aerodynamic drag + 28% tunnel air-piston compression resistance
              const tunnelMult = inTunnelNow ? 1.28 : 1.0;
              const aeroDrag = train.dragCoeff * tunnelMult * v * v;

              // True gravitational track slope resistance
              const gradeForce = _leadFrame.grade * 7.2;

              // Multi-stage Maglev braking: regenerative eddy-current + high-speed aerodynamic brake (>220 km/h)
              const aeroBrakeBonus = speedKmhPhys > 220 ? ((speedKmhPhys - 220) / 280) * 2.4 : 0;
              const brakeDecel = sim.emergencyBrake
                ? train.emergencyBrakeMps2 + aeroBrakeBonus * 1.4
                : sim.brake * (train.serviceBrakeMps2 + aeroBrakeBonus);

              // Velvety low-speed magnetic hold when coming to a stop
              const lowSpeedHold = v < 2.2 && sim.throttle < 0.02 && (brakePressed || sim.brake > 0.05) ? 2.4 : 0;

              if (brakePressed || sim.emergencyBrake) {
                sim.cruiseControlOn = false;
              }

              // EXCLUSIVE 2 LINE INFINITE SHIFT HYPER-WARP PHYSICS (up to 10^30 km/h!)
              const is2LineWarpActive =
                train.id === 'link_line_2' &&
                !sim.emergencyBrake &&
                !brakePressed &&
                (sim.keys.shift || sim.uiShiftHeld);
              const is2LineAboveNormal = train.id === 'link_line_2' && sim.speedMps > maxSpeedMps * 1.05;

              if (is2LineWarpActive) {
                const maxWarpMps = 1e30 / 3.6;
                sim.throttle = 1;
                sim.shiftBoostFx = 1.0;
                // Exponential hyper-warp surge from 500 km/h all the way to 1,000,000,000,000,000,000,000,000,000,000 km/h!
                sim.speedMps = Math.min(maxWarpMps, Math.max(sim.speedMps, 145) * Math.pow(35, dt) + 95 * dt);
                sim.accelMps2 = 25;
              } else if (is2LineAboveNormal) {
                if (sim.emergencyBrake) {
                  sim.speedMps = sim.speedMps > 500 ? sim.speedMps * Math.pow(0.002, dt) : Math.max(0, sim.speedMps - 28 * dt);
                } else if (brakePressed) {
                  sim.speedMps = sim.speedMps > 500 ? sim.speedMps * Math.pow(0.015, dt) : Math.max(0, sim.speedMps - 14 * dt);
                } else if (sim.throttle < 0.1) {
                  sim.speedMps = Math.max(maxSpeedMps, sim.speedMps * Math.pow(0.18, dt));
                }
                sim.shiftBoostFx = Math.max(sim.shiftBoostFx, 0.55);
              } else {
                // Cruise Control maintains locked speed automatically when no manual throttle/brake is pressed
                if (sim.cruiseControlOn && !sim.keys.e && !sim.keys.q && !brakePressed && !sim.emergencyBrake) {
                  const err = sim.cruiseTargetMps - sim.speedMps;
                  sim.throttle = THREE.MathUtils.clamp(0.35 + err * 0.08, 0, 1);
                }

                // Reset one-time Shift Boost cleanly once player brakes or slows back below base top speed
                if (brakePressed || sim.emergencyBrake || sim.throttle < 0.05) {
                  sim.shiftBoostCapBonusMps = Math.max(0, sim.shiftBoostCapBonusMps - 8 * dt);
                  if (sim.shiftBoostCapBonusMps <= 0.1) {
                    sim.shiftBoostUsedOnce = false;
                  }
                }
                if (sim.speedMps < 1.5) {
                  sim.shiftBoostUsedOnce = false;
                  sim.shiftBoostCapBonusMps = 0;
                }

                const effectiveMaxSpeedMps = maxSpeedMps + sim.shiftBoostCapBonusMps;
                const targetNetAccel = propAccel - wheelDrag - magDrag - aeroDrag - gradeForce - brakeDecel - lowSpeedHold;
                // Jerk-limited superconducting motor response (feels weighty, smooth & high-tech!)
                const jerkRate = sim.emergencyBrake ? 16 : brakePressed ? 11 : 6.5;
                sim.accelMps2 = THREE.MathUtils.damp(sim.accelMps2, targetNetAccel, jerkRate, dt);
                sim.speedMps = THREE.MathUtils.clamp(sim.speedMps + sim.accelMps2 * dt, 0, effectiveMaxSpeedMps);
                if (sim.speedMps <= 0.001 && targetNetAccel <= 0) {
                  sim.accelMps2 = 0;
                }
              }
            }

            if (sim.speedMps < 0.05 && (brakePressed || sim.emergencyBrake || sim.throttle < 0.02)) {
              sim.speedMps = 0;
              sim.accelMps2 = 0;
            }

            // Cap cumulative distance increment to keep km counter sane even at 10^30 km/h warp
            sim.cumulativeDistanceM += Math.min(sim.speedMps, 2500) * dt;
            const visualStepM = Math.min(sim.speedMps, 420) * dt;
            if (isInfinite) {
              sim.distanceM += visualStepM;
              if (sim.distanceM >= world.totalLengthM) {
                sim.distanceM %= world.totalLengthM;
                sim.infiniteLaps += 1;
                sim.branchLocked = false;
                sim.nextStationIdx = 1;
                sim.earthSectorName = world.advanceInfiniteEarthSector(sim.infiniteLaps);
                onStationToastRef.current?.(
                  `∞ Sector ${sim.infiniteLaps + 1}: ${sim.earthSectorName} · Track Switch Ready!`
                );
              }
            } else {
              sim.distanceM = Math.min(world.totalLengthM - 18, sim.distanceM + visualStepM);
            }

            const speedKmhNow = sim.speedMps * 3.6;
            const limitNow = world.getSpeedLimitAt(sim.distanceM);
            if (!isInfinite && speedKmhNow > limitNow + 4) {
              sim.overspeedPenaltySec += dt;
            }

            // OVERSPEED ON CURVES DERAILMENT CHECK (ALL TRAINS EXCEPT 2 LINE!)
            if (
              train.id !== 'link_line_2' &&
              !sim.derailed &&
              !sim.completed &&
              speedKmhNow > limitNow + 10
            ) {
              const curveSeverity = Math.abs(_leadFrame.bankRad);
              const overspeedExcess = speedKmhNow - limitNow;
              // Triggers when speeding above the speed limit through a curved section!
              if (curveSeverity > 0.032 && overspeedExcess > 12) {
                sim.derailRisk += dt * (0.65 + overspeedExcess * 0.012 + curveSeverity * 6.5);
                if (sim.derailRisk > 0.35 && sim.derailRisk < 0.52) {
                  audioRef.current?.playWarningBeep();
                  onStationToastRef.current?.('⚠️ OVERSPEED ON TURN — SLOW DOWN OR DERAIL!');
                }
                if (sim.derailRisk >= 1.1) {
                  const outwardSign: -1 | 1 = _leadFrame.bankRad >= 0 ? -1 : 1;
                  triggerStagedDerailment(
                    _leadFrame,
                    outwardSign,
                    '💥 TRAIN DERAILED ON TURN! Overspeed above track limit!'
                  );
                }
              } else {
                sim.derailRisk = Math.max(0, sim.derailRisk - dt * 0.5);
              }
            } else if (!sim.derailed) {
              sim.derailRisk = Math.max(0, sim.derailRisk - dt * 0.7);
            }

            const distToSt = nextStation.distanceM - sim.distanceM;
            const inPlatform = Math.abs(distToSt) <= 95;

            if (sim.boardingCountdownSec > 0) {
              sim.boardingCountdownSec = Math.max(0, sim.boardingCountdownSec - dt);
              if (sim.boardingCountdownSec === 0) {
                sim.nextStationIdx = Math.min(activeStations.length - 1, sim.nextStationIdx + 1);
                audioRef.current?.playStationChime(
                  `Doors closing. Next station: ${activeStations[sim.nextStationIdx]?.name ?? ''}.`
                );
                onStationToastRef.current?.(
                  `Departing ${nextStation.name} — Next: ${activeStations[sim.nextStationIdx]?.name}`
                );
              }
            } else if (inPlatform && speedKmhNow < 2.5) {
              const stopAcc = Math.abs(distToSt);
              if (nextStation.isTerminal) {
                sim.completed = true;
                sim.throttle = 0;
                audioRef.current?.playStationChime(`Welcome to ${nextStation.name}. Journey complete.`);
                onJourneyCompleteRef.current({
                  elapsedSec: sim.elapsedSec,
                  maxSpeedKmh: sim.maxSpeedKmh,
                  stopAccuracyM: stopAcc,
                  stoppedIntermediateCount: sim.stoppedStationsCount,
                  overspeedPenaltySec: sim.overspeedPenaltySec,
                  branchTaken: sim.selectedBranch,
                  playMode: 'driver',
                });
              } else {
                sim.stoppedStationsCount++;
                sim.boardingCountdownSec = 3.5;
                sim.throttle = 0;
                audioRef.current?.playStationChime(
                  `Arrived at ${nextStation.name}. Passenger boarding in progress.`
                );
                onStationToastRef.current?.(
                  `Stopped at ${nextStation.name} (±${stopAcc.toFixed(0)}m) — Boarding passengers...`
                );
              }
            } else if (!nextStation.isTerminal && distToSt < -130) {
              sim.nextStationIdx = Math.min(activeStations.length - 1, sim.nextStationIdx + 1);
              onStationToastRef.current?.(
                `Passed ${nextStation.name} — Next: ${activeStations[sim.nextStationIdx]?.name}`
              );
            } else if (nextStation.isTerminal && sim.distanceM >= world.totalLengthM - 25) {
              sim.speedMps = 0;
              sim.completed = true;
              audioRef.current?.playStationChime(`Arrived at ${nextStation.name}.`);
              onJourneyCompleteRef.current({
                elapsedSec: sim.elapsedSec,
                maxSpeedKmh: sim.maxSpeedKmh,
                stopAccuracyM: Math.abs(distToSt),
                stoppedIntermediateCount: sim.stoppedStationsCount,
                overspeedPenaltySec: sim.overspeedPenaltySec,
                branchTaken: sim.selectedBranch,
                playMode: 'driver',
              });
            }
          }

          const speedKmhTrack = sim.speedMps * 3.6;
          if (speedKmhTrack > sim.maxSpeedKmh) sim.maxSpeedKmh = speedKmhTrack;
        }

        const speedKmh = sim.speedMps * 3.6;
        const visualSpeedNorm = Math.min(1.45, speedKmh / 500);
        const speedLimitKmh = world.getSpeedLimitAt(sim.distanceM);
        const overspeed = !isDemo && !isPassenger && !isInfinite && speedKmh > speedLimitKmh + 3;
        const atMaxSpeedZone = isWarpTrain
          ? speedKmh >= 800
          : speedKmh >= train.maxSpeedKmh * 0.88;
        const inTunnel = world.isDistanceInTunnel(sim.distanceM);
        const onBridge = world.isDistanceOnBridge(sim.distanceM);

        // 2. POSITION ARTICULATED TRAIN CARS ON SELECTED BRANCH SPLINE + REALISTIC LEVITATION CUSHION + PITCH + TILT!
        const levEngage = THREE.MathUtils.smoothstep(speedKmh, 32, 78);
        const cushionWave = levEngage * (Math.sin(elapsed * 3.1) * 0.022 + Math.sin(elapsed * 7.4) * 0.009);
        const targetHeave = 0.09 + levEngage * 0.27 + cushionWave;
        sim.heaveM = THREE.MathUtils.damp(sim.heaveM, targetHeave, 7.5, dt);
        // Subtle aerodynamic pitch-up under strong acceleration, gentle nose-dip under braking
        const targetPitch = THREE.MathUtils.clamp(-sim.accelMps2 * 0.0028, -0.022, 0.024);
        sim.pitchRad = THREE.MathUtils.damp(sim.pitchRad, targetPitch, 6.0, dt);

        world.sampleTrack(sim.distanceM, sim.selectedBranch, _leadFrame);
        if (sim.derailed) {
          // STAGED PHYSICS DERAILMENT:
          // Stage 1 (0..1.18s+): Lose alignment & visibly run off rails across viaduct parapet with sparks + dust & jackknifing cars
          // Stage 2 (1.18s+): Tip over the edge & plummet under gravity while maintaining coupled car-to-car continuity
          // Stage 3 (Impact): Detonate into 3D fireball, flickering flames, smoke column & embers
          const sign = sim.derailOutwardSign;
          const impactFloorY = sim.derailTrackY - 26;

          if (!isPaused) {
            sim.derailTimer += dt;
            // Forward momentum bleeds off realistically as train grinds across the concrete deck/parapet
            const skidDecel = sim.derailTimer < 1.3 ? 11.5 : 4.5;
            sim.derailForwardSpeedMps = Math.max(8, sim.derailForwardSpeedMps - skidDecel * dt);
            const stepForward = sim.derailForwardSpeedMps * dt;
            if (!sim.derailCars[0]?.falling) {
              sim.derailStartDistM = Math.min(world.totalLengthM - 12, sim.derailStartDistM + stepForward);
            }

            let anySkiddingOnDeck = false;
            for (let i = 0; i < consist.cars.length; i++) {
              const car = consist.cars[i];
              const phys = sim.derailCars[i];
              if (!phys) continue;

              const carStageT = Math.max(0, sim.derailTimer - i * 0.16);
              if (!phys.falling) {
                anySkiddingOnDeck = true;
                // Stage 1: Gradually lose alignment, fishtail sideways across the U-channel wall & climb/break the parapet!
                const skidProgress = THREE.MathUtils.clamp(carStageT / 1.18, 0, 1);
                const easeOutward = skidProgress * skidProgress;
                phys.latOff = sign * (easeOutward * 4.9);
                phys.yawOff = sign * (easeOutward * 0.34 + Math.sin(carStageT * 14 + i) * 0.045);
                phys.rollOff = -sign * (easeOutward * 0.56);
                phys.pitchOff = easeOutward * 0.18;

                const rawCarDist = sim.derailStartDistM + consist.carOffsetsM[i];
                const carDist = isInfinite
                  ? ((rawCarDist % world.totalLengthM) + world.totalLengthM) % world.totalLengthM
                  : Math.max(0.5, rawCarDist);
                world.sampleTrack(carDist, sim.selectedBranch, _carFrame);
                if (!isInfinite && rawCarDist < 0.5) {
                  _carFrame.position.addScaledVector(_carFrame.tangent, rawCarDist - 0.5);
                }

                // Slight vertical hop as wheels mount the concrete retaining rail before tipping past the edge
                const parapetHop = Math.sin(Math.min(1, skidProgress) * Math.PI) * 0.85;
                car.position
                  .copy(_carFrame.position)
                  .addScaledVector(_carFrame.right, phys.latOff)
                  .addScaledVector(_carFrame.up, 0.25 + parapetHop);

                _basisMat.makeBasis(_carFrame.right, _carFrame.up, _carFrame.tangent);
                car.quaternion.setFromRotationMatrix(_basisMat);
                _tiltQuat.setFromAxisAngle(_tmpVec.set(0, 1, 0), phys.yawOff);
                car.quaternion.multiply(_tiltQuat);
                _tiltQuat.setFromAxisAngle(_tmpVec.set(0, 0, 1), phys.rollOff);
                car.quaternion.multiply(_tiltQuat);
                _pitchQuat.setFromAxisAngle(_tmpVec.set(1, 0, 0), phys.pitchOff);
                car.quaternion.multiply(_pitchQuat);

                // Transition cleanly into Stage 2 free-fall once car passes parapet balance point!
                if (sim.derailTimer >= phys.fallDelay) {
                  phys.falling = true;
                  phys.vel
                    .copy(_carFrame.tangent)
                    .multiplyScalar(sim.derailForwardSpeedMps * (0.68 - i * 0.05))
                    .addScaledVector(_carFrame.right, sign * (9.5 + i * 1.4))
                    .add(new THREE.Vector3(0, -1.5, 0));
                }
              } else {
                // Stage 2: Gravity free-fall + elastic coupler tether + ground bounce (never interpenetrating!)
                if (car.position.y > impactFloorY) {
                  phys.vel.y -= 21.5 * dt;
                  // Soft spring coupler pull only when cars stretch far apart (never pulls them inside each other!)
                  if (i > 0) {
                    const prevCar = consist.cars[i - 1];
                    _tmpVec.subVectors(prevCar.position, car.position);
                    const sep = _tmpVec.length();
                    const restLen = 19.6;
                    if (sep > restLen + 1.2) {
                      const pull = Math.min(20, (sep - restLen) * 2.8);
                      phys.vel.addScaledVector(_tmpVec.normalize(), pull * dt);
                    }
                  }
                  car.position.addScaledVector(phys.vel, dt);
                  car.rotation.x += phys.spin.x * dt;
                  car.rotation.y += phys.spin.y * dt;
                  car.rotation.z += phys.spin.z * dt;
                } else {
                  car.position.y = impactFloorY;
                  // Realistic ground bounce when slamming into terrain instead of dead clipping
                  if (phys.vel.y < -2.4) {
                    phys.vel.y = -phys.vel.y * 0.34;
                    phys.vel.x *= 0.78;
                    phys.vel.z *= 0.78;
                    phys.spin.multiplyScalar(0.75);
                    car.position.y = impactFloorY + 0.06;
                  } else {
                    phys.vel.y = 0;
                    phys.vel.multiplyScalar(Math.max(0, 1 - 4.2 * dt));
                    phys.spin.multiplyScalar(Math.max(0, 1 - 3.6 * dt));
                  }
                  car.position.x += phys.vel.x * dt;
                  car.position.z += phys.vel.z * dt;
                  car.rotation.x += phys.spin.x * dt;
                  car.rotation.y += phys.spin.y * dt;
                  car.rotation.z += phys.spin.z * dt;
                }
              }
            }

            // PAIRWISE 3D MULTI-SPHERE CAR-TO-CAR ANTI-INTERPENETRATION & ELASTIC BOUNCE SOLVER
            // Guarantees train cabins BOUNCE cleanly off each other and NEVER go into each other!
            const minSphereDist = CAR_SPHERE_RADIUS * 2.02;
            const minSphereDistSq = minSphereDist * minSphereDist;
            for (let iter = 0; iter < 3; iter++) {
              for (let a = 0; a < consist.cars.length; a++) {
                const carA = consist.cars[a];
                const physA = sim.derailCars[a];
                if (!physA) continue;
                _fwdA.set(0, 0, 1).applyQuaternion(carA.quaternion);

                for (let b = a + 1; b < consist.cars.length; b++) {
                  const carB = consist.cars[b];
                  const physB = sim.derailCars[b];
                  if (!physB) continue;
                  _fwdB.set(0, 0, 1).applyQuaternion(carB.quaternion);

                  // Find deepest overlapping sphere pair along the two 18.2m cabins
                  let maxPen = 0;
                  let bestOffA = 0;
                  let bestOffB = 0;
                  let bestNx = 0;
                  let bestNy = 0;
                  let bestNz = 0;

                  for (let sa = 0; sa < CAR_SPHERE_OFFSETS.length; sa++) {
                    const offA = CAR_SPHERE_OFFSETS[sa];
                    _ptA.copy(carA.position).addScaledVector(_fwdA, offA);
                    for (let sb = 0; sb < CAR_SPHERE_OFFSETS.length; sb++) {
                      const offB = CAR_SPHERE_OFFSETS[sb];
                      _ptB.copy(carB.position).addScaledVector(_fwdB, offB);
                      const dx = _ptB.x - _ptA.x;
                      const dy = _ptB.y - _ptA.y;
                      const dz = _ptB.z - _ptA.z;
                      const dSq = dx * dx + dy * dy + dz * dz;
                      if (dSq < minSphereDistSq) {
                        const dist = Math.sqrt(Math.max(0.0001, dSq));
                        const pen = minSphereDist - dist;
                        if (pen > maxPen) {
                          maxPen = pen;
                          bestOffA = offA;
                          bestOffB = offB;
                          const invD = 1 / dist;
                          bestNx = dx * invD;
                          bestNy = dy * invD;
                          bestNz = dz * invD;
                        }
                      }
                    }
                  }

                  if (maxPen > 0.002) {
                    _colNormal.set(bestNx, bestNy, bestNz);
                    // Positional separation so cabins physically cannot overlap
                    const shareA = physA.falling ? (physB.falling ? 0.5 : 1.0) : 0.0;
                    const shareB = physB.falling ? (physA.falling ? 0.5 : 1.0) : 0.0;
                    if (shareA > 0 || shareB > 0) {
                      const pushDist = maxPen + 0.06;
                      carA.position.addScaledVector(_colNormal, -pushDist * shareA);
                      carB.position.addScaledVector(_colNormal, pushDist * shareB);
                      if (carA.position.y < impactFloorY) carA.position.y = impactFloorY;
                      if (carB.position.y < impactFloorY) carB.position.y = impactFloorY;

                      // Elastic bounce impulse + angular recoil spin on first iteration
                      if (iter === 0) {
                        _relVel.subVectors(physB.vel, physA.vel);
                        const vn = _relVel.dot(_colNormal);
                        if (vn < 0) {
                          const restitution = 0.62;
                          const jImp = -(1 + restitution) * vn * 0.5;
                          const bounceImpulse = Math.max(2.4, Math.min(26, jImp));
                          physA.vel.addScaledVector(_colNormal, -bounceImpulse * shareA);
                          physB.vel.addScaledVector(_colNormal, bounceImpulse * shareB);
                          // Small upward kick & angular spin bounce so collision feels solid & lively!
                          physA.vel.y += bounceImpulse * 0.14 * shareA;
                          physB.vel.y += bounceImpulse * 0.14 * shareB;
                          const torqueSignA = bestOffA >= 0 ? 1 : -1;
                          const torqueSignB = bestOffB >= 0 ? -1 : 1;
                          physA.spin.y += torqueSignA * Math.min(1.6, bounceImpulse * 0.08) * shareA;
                          physB.spin.y += torqueSignB * Math.min(1.6, bounceImpulse * 0.08) * shareB;
                          physA.spin.z += (bestNx >= 0 ? -1 : 1) * Math.min(1.2, bounceImpulse * 0.05) * shareA;
                          physB.spin.z += (bestNx >= 0 ? 1 : -1) * Math.min(1.2, bounceImpulse * 0.05) * shareB;
                        }
                      }
                    } else {
                      // Both still on deck in Stage 1: push trailing car smoothly backward along normal so cabins never telescope
                      carB.position.addScaledVector(_colNormal, maxPen + 0.05);
                    }
                  }
                }
              }
            }

            // Stage-1 metallic sparks & concrete dust shooting out under skidding lead bogies!
            grindGroup.visible = anySkiddingOnDeck && !sim.derailExploded;
            if (grindGroup.visible) {
              grindGroup.position.copy(consist.cars[0].position);
              grindGroup.quaternion.copy(consist.cars[0].quaternion);
              for (const gs of grindSparks) {
                const cycle = ((elapsed * 9 + gs.phase) % 1);
                gs.mesh.position.set(
                  gs.spreadX * (0.4 + cycle * 1.6),
                  0.3 + gs.spreadY * cycle - cycle * cycle * 0.9,
                  -cycle * 9.5
                );
              }
              for (let d = 0; d < grindDust.length; d++) {
                const gd = grindDust[d];
                const puffScale = 0.7 + ((elapsed * 3 + d * 0.3) % 1.4);
                gd.mesh.position.set(gd.offsetX, 0.8 + puffScale * 0.8, gd.offsetZ);
                gd.mesh.scale.setScalar(puffScale);
              }
            }
          }

          const leadCarPos = consist.cars[0].position;
          const impactTriggered =
            (sim.derailCars[0]?.falling && leadCarPos.y <= impactFloorY + 2.0) ||
            sim.derailTimer >= 2.75;
          if (impactTriggered && !sim.derailExploded) {
            sim.derailExploded = true;
            sim.derailExplodeTime = sim.derailTimer;
            grindGroup.visible = false;
            explosionGroup.visible = true;
            explosionGroup.position.copy(leadCarPos);
            audioRef.current?.playWarningBeep();
          }

          if (sim.derailExploded) {
            const expT = Math.max(0, sim.derailTimer - sim.derailExplodeTime);
            // Expanding white-hot core flash
            const flashScale = 1 + expT * 5.2;
            coreFlash.scale.setScalar(flashScale);
            coreFlashMat.opacity = Math.max(0, 0.95 - expT * 0.85);

            // Flickering layered 3D flames rising from wreckage
            for (let f = 0; f < flameMeshes.length; f++) {
              const fm = flameMeshes[f];
              const pulse = 1.0 + Math.sin(elapsed * 16 + f * 1.9) * 0.28 + Math.min(2.2, expT * 1.3);
              fm.mesh.scale.set(pulse, pulse * 1.35, pulse);
              fm.mesh.position.y = fm.base.oy + Math.min(5.5, expT * 2.1) + Math.sin(elapsed * 11 + f) * 0.4;
              fm.mat.opacity = Math.max(0.35, 0.92 - expT * 0.08);
            }

            // Billowing dark smoke column
            for (const sp of smokePuffs) {
              const cy = (expT * sp.riseSpeed) % 24;
              const s = 1 + cy * 0.14;
              sp.mesh.position.set(sp.ox + Math.sin(elapsed + cy * 0.2) * 1.4, 2 + cy, sp.oz);
              sp.mesh.scale.setScalar(s);
            }

            // Ballistic flying glowing sparks/embers
            for (const sp of sparks) {
              const st = Math.min(expT, 2.8);
              sp.mesh.position.set(
                sp.vx * st,
                Math.max(0.2, sp.vy * st - 9.8 * st * st),
                sp.vz * st
              );
              sp.mesh.rotation.x += dt * 7;
              sp.mesh.rotation.y += dt * 9;
            }
          }
        } else {
          explosionGroup.visible = false;
          grindGroup.visible = false;
          for (let i = 0; i < consist.cars.length; i++) {
            const rawCarDist = sim.distanceM + consist.carOffsetsM[i];
            const carDist = isInfinite
              ? ((rawCarDist % world.totalLengthM) + world.totalLengthM) % world.totalLengthM
              : Math.max(0.5, rawCarDist);
            world.sampleTrack(carDist, sim.selectedBranch, _carFrame);
            // Project smoothly backward along starting tangent when rear cars sit behind station 0.5m (NEVER stack cabins!)
            if (!isInfinite && rawCarDist < 0.5) {
              _carFrame.position.addScaledVector(_carFrame.tangent, rawCarDist - 0.5);
            }
            const car = consist.cars[i];
            const carHeave = fastModeRef.current
              ? 0
              : sim.heaveM + levEngage * Math.sin(elapsed * 3.1 - i * 0.65) * 0.012;
            car.position.copy(_carFrame.position).addScaledVector(_carFrame.up, carHeave);
            _basisMat.makeBasis(_carFrame.right, _carFrame.up, _carFrame.tangent);
            car.quaternion.setFromRotationMatrix(_basisMat);

            // Enforce strict anti-clipping clearance between adjacent cabins on steep roller-coaster hills & sharp curves!
            if (i > 0) {
              const prevCar = consist.cars[i - 1];
              _colNormal.subVectors(car.position, prevCar.position);
              const centerDist = _colNormal.length();
              if (centerDist > 0.01 && centerDist < MIN_ADJ_CAR_CENTER_DIST) {
                _colNormal.multiplyScalar(1 / centerDist);
                car.position.copy(prevCar.position).addScaledVector(_colNormal, MIN_ADJ_CAR_CENTER_DIST);
              }
            }

            // Apply smooth active suspension tilt lean & dynamic pitch (skipped in Fast Mode for LESS PHYSICS & NO ANIMATIONS)
            if (!fastModeRef.current) {
              const dynamicRoll = sim.tiltRad * (1 - i * 0.08) + _carFrame.bankRad * THREE.MathUtils.clamp(speedKmh / 350, 0, 0.45);
              if (Math.abs(dynamicRoll) > 0.0004) {
                _tiltQuat.setFromAxisAngle(_tmpVec.set(0, 0, 1), dynamicRoll);
                car.quaternion.multiply(_tiltQuat);
              }
              if (Math.abs(sim.pitchRad) > 0.0003) {
                _pitchQuat.setFromAxisAngle(_tmpVec.set(1, 0, 0), sim.pitchRad * (1 - i * 0.12));
                car.quaternion.multiply(_pitchQuat);
              }
            }
          }
        }

        sun.position.set(
          _leadFrame.position.x + 120,
          _leadFrame.position.y + 190,
          _leadFrame.position.z + 90
        );
        sun.target.position.copy(_leadFrame.position);
        sun.target.updateMatrixWorld();

        // Animate 3D cockpit levers & status bar
        consist.throttleLever.rotation.x = THREE.MathUtils.lerp(-0.42, 0.48, sim.throttle);
        consist.brakeLever.rotation.x = THREE.MathUtils.lerp(
          -0.38,
          0.55,
          sim.emergencyBrake ? 1 : sim.brake
        );
        if (sim.emergencyBrake || overspeed) {
          consist.warningLightMat.color.set('#ef4444');
          consist.warningLightMat.emissive.set('#ef4444');
          consist.warningLightMat.emissiveIntensity = 2.6;
        } else if (atMaxSpeedZone) {
          consist.warningLightMat.color.set('#38bdf8');
          consist.warningLightMat.emissive.set('#00f0ff');
          consist.warningLightMat.emissiveIntensity = 2.8;
        } else if (sim.brake > 0.15) {
          consist.warningLightMat.color.set('#f59e0b');
          consist.warningLightMat.emissive.set('#f59e0b');
          consist.warningLightMat.emissiveIntensity = 1.6;
        } else {
          consist.warningLightMat.color.set('#22c55e');
          consist.warningLightMat.emissive.set('#22c55e');
          consist.warningLightMat.emissiveIntensity = 1.1;
        }

        consist.levitationGlowMat.emissiveIntensity =
          1.1 + visualSpeedNorm * 2.4 + (atMaxSpeedZone ? 1.4 : 0);

        // Decay Shift Boost animation impulse cleanly & drive full-screen speed-line FX
        // Roller Coaster Ride uses gentle subtle warp FX so the scenic view & drops stay clear;
        // turning Warp Anim OFF in desk controls disables all warp overlays, ribbons, FOV stretch & shake!
        sim.shiftBoostFx = Math.max(0, sim.shiftBoostFx - dt * 1.05);
        const isRollerCoaster = journey.id === 'roller_coaster_ride';
        const warpFxEnabled = settingsRef.current.speedEffectsEnabled;
        const warpFxScale = !warpFxEnabled ? 0 : isRollerCoaster ? 0.24 : 1.0;

        if (shiftFxOverlayRef.current) {
          const fx = sim.shiftBoostFx * warpFxScale;
          shiftFxOverlayRef.current.style.opacity = fx > 0.01 ? String(Math.min(0.85, fx * 0.85)) : '0';
          shiftFxOverlayRef.current.style.transform = `scale(${(1.18 - fx * 0.14).toFixed(3)})`;
        }

        // 3. UPDATE WORLD 3D ANIMATIONS (skipped in Fast Mode for NO ANIMATIONS & max FPS!)
        if (!fastModeRef.current) {
          world.updateAnimations(
            isPaused ? 0 : dt,
            elapsed,
            sim.distanceM,
            speedKmh,
            train.maxSpeedKmh,
            sim.selectedBranch,
            _leadFrame,
            warpFxEnabled,
            sim.shiftBoostFx * warpFxScale,
            warpFxScale
          );

          // Smoothly animate REAL sliding double passenger doors, windshield wipers & roof pantograph!
          if (speedKmh > 4) sim.manualDoorsOpen = false;
          const shouldOpenDoors =
            !isDemo &&
            speedKmh < 3.5 &&
            (sim.manualDoorsOpen ||
              sim.boardingCountdownSec > 0 ||
              (isPassenger &&
                (sim.passengerPhase === 'platform_start' ||
                  sim.passengerPhase === 'platform_arrived' ||
                  sim.aiDepartureDelaySec > 0.6)));
          sim.doorOpenFrac = THREE.MathUtils.damp(sim.doorOpenFrac, shouldOpenDoors ? 1 : 0, 5.5, dt);

          if (sim.wipersOn && !isPaused) {
            sim.wiperPhase += dt * 4.2;
            consist.setWiperAngle(Math.sin(sim.wiperPhase) * 0.58);
          } else {
            sim.wiperPhase = THREE.MathUtils.damp(sim.wiperPhase, 0, 6, dt);
            consist.setWiperAngle(0);
          }
          sim.pantographFrac = THREE.MathUtils.damp(sim.pantographFrac, sim.pantographUp ? 1 : 0, 3.8, dt);
          consist.setPantographHeight(sim.pantographFrac);
          consist.setDoorsOpen(sim.doorOpenFrac);
        }

        // 4. CAMERA MODES & INTERIOR VISIBILITY
        // EVERY coach now has REAL transparent cutout windows & visible 3D seats/passengers/AI driver!
        const mode: CameraMode = isDemo ? 'side' : cameraModeRef.current;
        const inPassengerInterior =
          isPassenger &&
          mode === 'cockpit' &&
          (sim.passengerPhase === 'onboard_walking' || sim.passengerPhase === 'onboard_seated');
        const inDriverCockpit = !isPassenger && mode === 'cockpit' && !isDemo;

        if (exteriorNoseObj) {
          exteriorNoseObj.visible = !inDriverCockpit;
        }
        consist.cockpitGroup.visible = true;
        consist.passengerCabinGroup.visible = true;
        // Show hi-vis AI Driver inside the front cockpit whenever the player is NOT sitting in the driver's seat!
        consist.aiDriverGroup.visible = !inDriverCockpit;

        // Dynamic speed FOV widening + Shift Boost FOV surge (disabled when Warp Anim OFF, toned down on Roller Coaster!)
        const hyperFovBoost = atMaxSpeedZone ? 10 * warpFxScale : 0;
        const shiftFovBoost = sim.shiftBoostFx * 14 * warpFxScale;
        const speedFovBoost = Math.min(1, visualSpeedNorm) * (warpFxEnabled ? (isRollerCoaster ? 6 : 15) : 0);
        const targetFov = THREE.MathUtils.clamp(
          inDriverCockpit || inPassengerInterior
            ? 64 + speedFovBoost + hyperFovBoost + shiftFovBoost
            : 54 + speedFovBoost + hyperFovBoost * 0.7 + shiftFovBoost * 0.85,
          50,
          96
        );
        if (Math.abs(camera.fov - targetFov) > 0.05) {
          camera.fov = THREE.MathUtils.damp(camera.fov, targetFov, sim.shiftBoostFx > 0.05 ? 8.5 : 4.5, dt);
          camera.updateProjectionMatrix();
        }

        const leadCar = consist.cars[0];
        leadCar.updateMatrixWorld(true);

        if (sim.derailed) {
          // Smooth cinematic derailment tracking camera (glides out smoothly, tracks train running off rails & falling!)
          if (exteriorNoseObj) exteriorNoseObj.visible = true;
          const expT = sim.derailExploded ? Math.max(0, sim.derailTimer - sim.derailExplodeTime) : 0;
          const shakeAmp = sim.derailExploded
            ? Math.max(0, 1.05 - expT * 0.45)
            : sim.derailTimer < 1.2
            ? 0.22
            : 0.12;
          sim.derailCamPos.x = THREE.MathUtils.damp(sim.derailCamPos.x, sim.derailCamAnchor.x, 3.4, dt);
          sim.derailCamPos.y = THREE.MathUtils.damp(sim.derailCamPos.y, sim.derailCamAnchor.y, 3.4, dt);
          sim.derailCamPos.z = THREE.MathUtils.damp(sim.derailCamPos.z, sim.derailCamAnchor.z, 3.4, dt);
          camera.position.set(
            sim.derailCamPos.x + Math.sin(elapsed * 42) * shakeAmp,
            sim.derailCamPos.y + Math.cos(elapsed * 37) * shakeAmp,
            sim.derailCamPos.z
          );
          camera.up.set(0, 1, 0);
          camera.lookAt(leadCar.position);
          cameraInitialized = true;
        } else if (isPassenger && mode === 'cockpit') {
          if (sim.passengerPhase === 'platform_start' || sim.passengerPhase === 'platform_arrived') {
            // Standing/walking on the 3D Station Platform beside the train!
            _eyeWorld
              .copy(_leadFrame.position)
              .addScaledVector(_leadFrame.right, sim.platformOffsetLat)
              .addScaledVector(_leadFrame.tangent, sim.platformOffsetZ)
              .addScaledVector(_leadFrame.up, 2.15);
            const lookDirX = Math.sin(sim.passengerYaw) * Math.cos(sim.passengerPitch);
            const lookDirY = Math.sin(sim.passengerPitch);
            const lookDirZ = Math.cos(sim.passengerYaw) * Math.cos(sim.passengerPitch);
            _lookWorld
              .copy(_eyeWorld)
              .addScaledVector(_leadFrame.right, lookDirX * 14)
              .addScaledVector(_leadFrame.up, lookDirY * 14)
              .addScaledVector(_leadFrame.tangent, lookDirZ * 14);
            camera.position.copy(_eyeWorld);
            camera.up.set(0, 1, 0);
            camera.lookAt(_lookWorld);
            cameraInitialized = true;
          } else {
            // Inside the realistic walkable 3D passenger interior (seated window view or walking aisle!)
            const vib = Math.min(1.2, visualSpeedNorm) * (atMaxSpeedZone ? 0.02 : 0.008);
            const vx = Math.sin(elapsed * 44) * vib;
            const vy = Math.cos(elapsed * 56) * vib;

            if (sim.passengerPhase === 'onboard_seated') {
              const activeSeat =
                consist.passengerSeats.find((st) => st.id === sim.seatedSeatId) ?? null;
              _eyeWorld.copy(activeSeat ? activeSeat.localPos : consist.passengerSeatLocal);
            } else {
              _eyeWorld.set(sim.passengerLocalX, consist.passengerSeatLocal.y + 0.34, sim.passengerLocalZ);
            }
            _eyeWorld.x += vx;
            _eyeWorld.y += vy;

            const lx = Math.sin(sim.passengerYaw) * Math.cos(sim.passengerPitch) * 18;
            const ly = Math.sin(sim.passengerPitch) * 18;
            const lz = Math.cos(sim.passengerYaw) * Math.cos(sim.passengerPitch) * 18;
            _lookWorld.set(_eyeWorld.x + lx, _eyeWorld.y + ly, _eyeWorld.z + lz);

            leadCar.localToWorld(_eyeWorld);
            leadCar.localToWorld(_lookWorld);
            camera.position.copy(_eyeWorld);
            _tmpVec.set(0, 1, 0).applyQuaternion(leadCar.quaternion).normalize();
            camera.up.copy(_tmpVec);
            camera.lookAt(_lookWorld);
            cameraInitialized = true;
          }
        } else if (mode === 'cockpit') {
          // Spacious Unobstructed Driver Cockpit View (all 3 large screens + full panoramic glass clear!)
          sim.cockpitLean = THREE.MathUtils.damp(sim.cockpitLean, sim.keys.w ? 0.45 : 0, 7, dt);
          const vib =
            warpFxEnabled
              ? (Math.min(1.2, visualSpeedNorm) * (atMaxSpeedZone ? 0.022 : 0.01) +
                  sim.shiftBoostFx * 0.028) *
                warpFxScale
              : 0;
          const vx = Math.sin(elapsed * 54) * vib;
          const vy = Math.cos(elapsed * 66) * vib;

          _eyeWorld.set(
            consist.cockpitEyeLocal.x + vx,
            consist.cockpitEyeLocal.y + vy,
            consist.cockpitEyeLocal.z + sim.cockpitLean
          );
          const lookDist = 28;
          _lookWorld.set(
            _eyeWorld.x + Math.sin(sim.cockpitLookYaw) * lookDist,
            _eyeWorld.y - 1.15 + Math.sin(sim.cockpitLookPitch) * lookDist,
            _eyeWorld.z + Math.cos(sim.cockpitLookYaw) * lookDist
          );

          leadCar.localToWorld(_eyeWorld);
          leadCar.localToWorld(_lookWorld);
          camera.position.copy(_eyeWorld);
          _tmpVec.set(0, 1, 0).applyQuaternion(leadCar.quaternion).normalize();
          camera.up.copy(_tmpVec);
          camera.lookAt(_lookWorld);
          cameraInitialized = true;
        } else {
          camera.up.set(0, 1, 0);
          if (mode === 'front') {
            _camTargetPos
              .copy(_leadFrame.position)
              .addScaledVector(_leadFrame.tangent, 26)
              .addScaledVector(_leadFrame.right, 5.5)
              .addScaledVector(_leadFrame.up, 4.6);
            _camTargetLook.copy(_leadFrame.position).addScaledVector(_leadFrame.up, 2.0);
          } else if (mode === 'chase') {
            _camTargetPos
              .copy(_leadFrame.position)
              .addScaledVector(_leadFrame.tangent, -36)
              .addScaledVector(_leadFrame.up, 11.5);
            _camTargetLook
              .copy(_leadFrame.position)
              .addScaledVector(_leadFrame.tangent, 18)
              .addScaledVector(_leadFrame.up, 2.2);
          } else if (mode === 'side') {
            const sway = isDemo ? Math.sin(elapsed * 0.35) * 6 : 0;
            _camTargetPos
              .copy(_leadFrame.position)
              .addScaledVector(_leadFrame.right, 16 + sway * 0.4)
              .addScaledVector(_leadFrame.tangent, 12 + sway)
              .addScaledVector(_leadFrame.up, 5.4);
            _camTargetLook
              .copy(_leadFrame.position)
              .addScaledVector(_leadFrame.tangent, -4)
              .addScaledVector(_leadFrame.up, 2.1);
          } else {
            const r = sim.freeDist;
            _camTargetPos.set(
              _leadFrame.position.x + Math.sin(sim.freeYaw) * Math.cos(sim.freePitch) * r,
              _leadFrame.position.y + Math.sin(sim.freePitch) * r + 2.5,
              _leadFrame.position.z + Math.cos(sim.freeYaw) * Math.cos(sim.freePitch) * r
            );
            _camTargetLook.copy(_leadFrame.position).addScaledVector(_leadFrame.up, 2.0);
          }

          if (!cameraInitialized) {
            camera.position.copy(_camTargetPos);
            _camCurLook.copy(_camTargetLook);
            cameraInitialized = true;
          } else {
            const damp = mode === 'free' ? 14 : 8.5;
            camera.position.x = THREE.MathUtils.damp(camera.position.x, _camTargetPos.x, damp, dt);
            camera.position.y = THREE.MathUtils.damp(camera.position.y, _camTargetPos.y, damp, dt);
            camera.position.z = THREE.MathUtils.damp(camera.position.z, _camTargetPos.z, damp, dt);
            _camCurLook.x = THREE.MathUtils.damp(_camCurLook.x, _camTargetLook.x, damp, dt);
            _camCurLook.y = THREE.MathUtils.damp(_camCurLook.y, _camTargetLook.y, damp, dt);
            _camCurLook.z = THREE.MathUtils.damp(_camCurLook.z, _camTargetLook.z, damp, dt);
          }
          camera.lookAt(_camCurLook);
        }

        // 5. LIVE 3D COCKPIT INSTRUMENTS + AUDIO + REACT HUD TELEMETRY
        const distToNext = Math.max(0, nextStation.distanceM - sim.distanceM);
        const inZone = Math.abs(nextStation.distanceM - sim.distanceM) <= 95;
        const stopState: TelemetrySnapshot['stationStopState'] = sim.completed
          ? 'completed'
          : sim.boardingCountdownSec > 0
          ? 'boarding'
          : distToNext < 650
          ? 'approaching'
          : 'driving';

        const distToSplit = split.splitStartM - sim.distanceM;
        const approachingSplit = distToSplit > -20 && distToSplit < 950;
        const inSplitSection =
          sim.distanceM >= split.splitStartM && sim.distanceM <= split.mergeEndM;

        const canBoardOrExit =
          isPassenger &&
          !sim.completed &&
          (sim.passengerPhase === 'platform_start' ||
            ((sim.passengerPhase === 'onboard_walking' || sim.passengerPhase === 'onboard_seated') &&
              speedKmh < 3.5 &&
              sim.distanceM > 300));

        const snap: TelemetrySnapshot = {
          speedKmh,
          maxTrainSpeedKmh: train.maxSpeedKmh,
          speedLimitKmh,
          overspeed,
          atMaxSpeedZone,
          throttle: sim.throttle,
          brake: sim.brake,
          emergencyBrake: sim.emergencyBrake,
          distanceTraveledM: sim.distanceM,
          cumulativeDistanceM: sim.cumulativeDistanceM,
          totalDistanceM: world.totalLengthM,
          isInfiniteRoute: isInfinite,
          infiniteLaps: sim.infiniteLaps,
          progressPct: isInfinite
            ? ((sim.distanceM % world.totalLengthM) / world.totalLengthM) * 100
            : Math.min(100, (sim.distanceM / Math.max(1, world.totalLengthM - 80)) * 100),
          currentRegionLabel: journey.regionName,
          nextStationName: nextStation.name,
          distanceToNextStationM: distToNext,
          inStationZone: inZone,
          stationStopState: stopState,
          boardingCountdownSec: sim.boardingCountdownSec > 100 ? 0 : sim.boardingCountdownSec,
          inTunnel,
          onBridge,
          elapsedSec: sim.elapsedSec,
          cameraMode: mode,
          playMode: playModeRef.current,
          passengerPhase: sim.passengerPhase,
          canBoardOrExit,
          selectedBranch: sim.selectedBranch,
          approachingSplit,
          distanceToSplitM: Math.max(0, distToSplit),
          inSplitSection,
          splitLeftLabel: split.leftLabel,
          splitRightLabel: split.rightLabel,
          tiltDeg: THREE.MathUtils.radToDeg(sim.tiltRad + _leadFrame.bankRad),
          fps: currentFps,
          stoppedStationsCount: sim.stoppedStationsCount,
          totalStopsCount: Math.max(1, activeStations.length - 1),
          overspeedPenaltySec: sim.overspeedPenaltySec,
          doorsOpen: sim.doorOpenFrac > 0.35,
          seatedSeatId: sim.seatedSeatId,
          earthSectorName: sim.earthSectorName || journey.regionName,
          elevationM: Math.round(world.baseMslDatumM + _leadFrame.position.y),
          gradePct: Number((_leadFrame.grade * 100).toFixed(1)),
          headlights: sim.headlightsMode,
          wipersOn: sim.wipersOn,
          pantographUp: sim.pantographUp,
          cabLightOn: sim.cabLightOn,
          cruiseControlOn: sim.cruiseControlOn,
          cruiseTargetKmh: Math.round(sim.cruiseTargetMps * 3.6),
          derailed: sim.derailed,
        };

        if (consist.cockpitGroup.visible) {
          consist.instruments.update(snap, train, journey.name);
        }

        audioRef.current?.updateDriving(
          Math.min(speedKmh, 1600),
          train.maxSpeedKmh,
          sim.throttle,
          sim.brake,
          sim.emergencyBrake,
          inTunnel,
          overspeed,
          isPaused || isDemo
        );

        const nowMs = performance.now();
        if (!isDemo && nowMs - lastTelemetryMs > 65) {
          lastTelemetryMs = nowMs;
          onTelemetryRef.current(snap);
        }

        // 6. SYNC REAL GOOGLE EARTH 3D BACKDROP CAMERA IN LOCKSTEP WITH THREE.JS CAMERA (disabled in Fast Mode)!
        if (!fastModeRef.current && earthBackdropRef.current) {
          const camGeo = world.localToGeo(camera.position.x, camera.position.z);
          const geState = earthElevRef.current;
          const nowElevMs = performance.now();
          if (!geState.initialized || nowElevMs - geState.lastQueryMs > 380) {
            geState.lastQueryMs = nowElevMs;
            // Sample ground elevation at camera AND 250m / 550m ahead along the track to anticipate hills & buildings
            world.sampleTrack(Math.min(world.totalLengthM - 5, sim.distanceM + 260), sim.selectedBranch, _carFrame);
            const aheadGeo1 = world.localToGeo(_carFrame.position.x, _carFrame.position.z);
            world.sampleTrack(Math.min(world.totalLengthM - 5, sim.distanceM + 580), sim.selectedBranch, _carFrame);
            const aheadGeo2 = world.localToGeo(_carFrame.position.x, _carFrame.position.z);

            Promise.all([
              queryGoogleGroundElevation(camGeo.lat, camGeo.lng),
              queryGoogleGroundElevation(aheadGeo1.lat, aheadGeo1.lng),
              queryGoogleGroundElevation(aheadGeo2.lat, aheadGeo2.lng),
            ]).then((results) => {
              const valid = results.filter((e): e is number => e !== null && Number.isFinite(e));
              if (valid.length > 0) {
                const maxLocalGround = Math.max(...valid);
                geState.targetElevM = maxLocalGround;
                if (!geState.initialized) {
                  geState.elevM = maxLocalGround;
                  geState.initialized = true;
                }
              }
            });
          }
          // Climb FAST whenever hills/ridges rise ahead, descend smoothly when dropping into valleys
          const elevDamp = geState.targetElevM > geState.elevM ? 9.5 : 2.2;
          geState.elevM = THREE.MathUtils.damp(geState.elevM, geState.targetElevM, elevDamp, dt);

          // High skyway clearance above real terrain, evergreen trees (35-45m), and city buildings (70-100m)!
          const trackMslAlt = world.baseMslDatumM + camera.position.y + 92;
          const groundFloorAlt = geState.initialized ? geState.elevM + 108 : 0;
          const camAltM = Math.max(trackMslAlt, groundFloorAlt);
          camera.getWorldDirection(_camDir);
          const horizLen = Math.max(1e-6, Math.hypot(_camDir.x, _camDir.z));
          const headingDeg = ((Math.atan2(_camDir.x, -_camDir.z) * 180) / Math.PI + 360) % 360;
          const pitchDeg = THREE.MathUtils.radToDeg(Math.atan2(_camDir.y, horizLen));
          const tiltDeg = THREE.MathUtils.clamp(90 + pitchDeg, 1.0, 178.0);

          const distToTrain = camera.position.distanceTo(_leadFrame.position);
          const rangeM =
            inDriverCockpit || inPassengerInterior
              ? 140
              : Math.max(24, Math.min(600, distToTrain));
          const tiltRad = THREE.MathUtils.degToRad(tiltDeg);
          const hdgRadCam = THREE.MathUtils.degToRad(headingDeg);
          const horizDist = rangeM * Math.sin(tiltRad);
          const vertDrop = rangeM * Math.cos(tiltRad);
          const cosLat = Math.max(0.15, Math.cos((camGeo.lat * Math.PI) / 180));
          const centerLat = camGeo.lat + (Math.cos(hdgRadCam) * horizDist) / 111320;
          const centerLng = camGeo.lng + (Math.sin(hdgRadCam) * horizDist) / (111320 * cosLat);

          _camRight.set(1, 0, 0).applyQuaternion(camera.quaternion);
          _camUp.set(0, 1, 0).applyQuaternion(camera.quaternion);
          const rollDeg = THREE.MathUtils.clamp(
            THREE.MathUtils.radToDeg(Math.atan2(-_camRight.y, Math.max(0.05, Math.abs(_camUp.y)))),
            -65,
            65
          );

          earthBackdropRef.current.syncCamera({
            centerLat,
            centerLng,
            centerAltM: camAltM - vertDrop,
            rangeM,
            headingDeg,
            tiltDeg,
            rollDeg,
            fovDeg: camera.fov,
          });
        }

        renderer.render(scene, camera);

        if (isSoftwareGl) afterDraw(tick);
        else frameId = requestAnimationFrame(tick);
      };

      tick();

      return () => {
        disposed = true;
        cancelAnimationFrame(frameId);
        clearTimeout(frameId);
        ro.disconnect();
        window.removeEventListener('keydown', onKeyDown);
        window.removeEventListener('keyup', onKeyUp);
        renderer.domElement.removeEventListener('pointerdown', onPointerDown);
        window.removeEventListener('pointermove', onPointerMove);
        window.removeEventListener('pointerup', onPointerUp);
        renderer.domElement.removeEventListener('wheel', onWheel);
        activeConsistRef.current = null;
        world.dispose();
        consist.dispose();
        envTex?.dispose();
        renderer.dispose();
      };
    }, [trainId, journeyId, settings.graphicsQuality, fastMode]);

    useEffect(() => {
      return () => {
        audioRef.current?.dispose();
        audioRef.current = null;
      };
    }, []);

    const initialJourney = JOURNEY_BY_ID[journeyId];
    const initialEarthOrigin = initialJourney.isInfinite
      ? INFINITE_GLOBAL_SECTORS[0]
      : Number.isFinite(initialJourney.originLat) && Number.isFinite(initialJourney.originLng)
      ? {
          name: initialJourney.regionName,
          lat: initialJourney.originLat,
          lon: initialJourney.originLng,
          zoom: 14,
        }
      : REGION_EARTH_COORDS[initialJourney.regionId];
    const initialEarthAltM = Math.max(
      160,
      (initialJourney.geoWaypoints?.[0]?.elevM ?? 55) + 120
    );

    return (
      <div
        className="fixed inset-0 w-full h-full overflow-hidden bg-[#0b192c]"
        aria-label="MAGLEV 3D Simulator Viewport"
      >
        {/* Real Google Earth Photorealistic 3D Tiles Backdrop behind transparent Three.js scene (disabled in Fast Mode) */}
        {!fastMode && (
          <div className="pointer-events-none absolute inset-0 z-0">
            <GoogleEarth3DBackdrop
              ref={earthBackdropRef}
              active={true}
              initialLat={initialEarthOrigin.lat}
              initialLng={initialEarthOrigin.lon}
              initialAltM={initialEarthAltM}
              initialHeadingDeg={180}
            />
          </div>
        )}
        <div ref={mountRef} className="absolute inset-0 z-[1] w-full h-full" />

        {/* Shift Boost Hyper-Speed Radial Speed-Lines & Neon Vignette Overlay (disabled in Fast Mode) */}
        {!fastMode && (
          <div
            ref={shiftFxOverlayRef}
            className="pointer-events-none fixed inset-0 z-[5] opacity-0 transition-none"
            style={{
              background:
                'radial-gradient(circle at 50% 50%, rgba(34,211,238,0) 40%, rgba(14,165,233,0.22) 76%, rgba(56,189,248,0.52) 100%), repeating-conic-gradient(from 0deg at 50% 50%, rgba(186,230,253,0.42) 0deg 1.1deg, rgba(0,0,0,0) 1.1deg 8.5deg)',
              WebkitMaskImage:
                'radial-gradient(circle at 50% 50%, transparent 32%, black 74%)',
              maskImage:
                'radial-gradient(circle at 50% 50%, transparent 32%, black 74%)',
            }}
          />
        )}

        {/* 10-Second Google Earth 3D Full-Tile Preload Screen (skipped in Fast Mode) */}
        {!demoMode && !fastMode && preloadRemainingSec > 0 && (
          <div className="fixed inset-0 z-[70] flex flex-col items-center justify-center bg-[#060d1a]/95 backdrop-blur-md text-white px-6">
            <div className="w-full max-w-md rounded-2xl border border-cyan-400/30 bg-[#0b162a]/95 p-7 text-center shadow-2xl space-y-4">
              <div className="text-xs font-mono uppercase tracking-[0.22em] text-cyan-300">
                Initializing Google Earth 3D World
              </div>
              <h2 className="text-2xl font-bold tracking-tight text-white">
                {initialJourney.name}
              </h2>
              <p className="text-xs text-slate-300">
                Streaming photorealistic 3D terrain, elevation &amp; guideway tiles ({initialEarthOrigin.name})
              </p>
              <div className="w-full h-2.5 rounded-full bg-white/10 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-cyan-400 via-sky-400 to-emerald-400 transition-[width] duration-100"
                  style={{ width: `${Math.min(100, Math.round(((10 - preloadRemainingSec) / 10) * 100))}%` }}
                />
              </div>
              <div className="flex items-center justify-between text-xs font-mono text-slate-300">
                <span>Loading Google Earth 3D...</span>
                <span className="text-cyan-300 font-bold">{Math.ceil(preloadRemainingSec)}s</span>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }
);

MaglevViewport.displayName = 'MaglevViewport';
