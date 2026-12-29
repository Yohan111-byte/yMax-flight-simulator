import React, { useEffect, useImperativeHandle, useRef, useState, forwardRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  AIAircraftState,
  ActiveWarning,
  AircraftCustomization,
  AircraftId,
  AirportData,
  AutobrakeMode,
  AutopilotState,
  CameraMode,
  ControlInputs,
  CrashReport,
  FlightPlan,
  FlightReplayFrame,
  FlightState,
  GroundOpsState,
  LandingReport,
  LiveryId,
  NearbyGateInfo,
  OverheadSystemsState,
  PilotFlightMode,
  RemotePilotState,
  SimSettings,
  SpawnType,
  WeatherState,
} from '../types/flight';
import { LIVERIES } from '../data/liveries';
import { findAirportByIcao, latLonToLocalMeters, localMetersToLatLon } from '../data/airports';
import {
  FLAP_DETENTS,
  FlightPhysicsEngine,
  createInitialFlightState,
  getAircraftPhysicsSpec,
  getAircraftQuaternion,
  syncFlightStateForAircraft,
} from '../sim/physics';
import { Boeing737Model, createBoeing737 } from '../sim/aircraft737';
import { WorldEngine } from '../sim/worldEngine';
import { CameraController } from '../sim/cameraSystem';
import { FlightAudioEngine } from '../sim/audioEngine';
import { WarningSystem } from '../sim/WarningSystem';
import { CrashEffectSystem } from '../sim/CrashEffectSystem';
import { AirshowSmokeSystem } from '../sim/AirshowSmokeSystem';
import { CabinLayoutMeta, CabinLightingMode } from '../sim/aircraftCabin';
import {
  PassengerAutoCaptain,
  PassengerAutoCaptainUpdate,
} from '../sim/passengerAutoCaptain';
import {
  GoogleEarth3DBackdrop,
  GoogleEarth3DBackdropHandle,
  queryGoogleGroundElevation,
} from './GoogleEarth3DLayer';
import {
  FlightTrainingCourseManager,
  FlightTrainingDifficulty,
  FlightTrainingStepEvents,
  FlightTrainingTelemetry,
} from '../sim/flightTrainingCourse';

export interface FlightViewportHandle {
  spawnAt: (airport: AirportData, runwayIdent: string, spawnType: SpawnType, fuelPercent?: number) => void;
  spawnAtCoordinates: (
    lat: number,
    lon: number,
    altitudeFt: number,
    headingDeg: number,
    airspeedKt: number
  ) => void;
  boardRealCabin: (
    departureAirport: AirportData,
    runwayIdent: string,
    destinationAirport: AirportData | null,
    flightNumber: string,
    seatId?: string | null
  ) => void;
  sitInCabinSeat: (seatId: string) => void;
  standUpInCabin: () => void;
  setCabinDeck: (deck: 1 | 2) => void;
  setCabinLighting: (mode: CabinLightingMode) => void;
  triggerPassengerDescent: () => void;
  setCameraMode: (mode: CameraMode) => void;
  cycleCameraMode: () => void;
  setThrottle: (val: number) => void;
  setToga: () => void;
  setFlapsIndex: (idx: number) => void;
  toggleGear: () => void;
  toggleReverseThrust: () => void;
  toggleParkingBrake: () => void;
  toggleLandingLights: () => void;
  levelWings: () => void;
  adjustPitchTrim: (deltaDeg: number) => void;
  resetPitchTrim: () => void;
  jettisonFuel: () => void;
  refuelPercent: (percent: number) => void;
  captureScreenshot: () => string | null;
  setTouchAxes: (pitch: number, roll: number, yaw: number) => void;
  setBrakes: (val: number) => void;
  setConcordeTurbo: (active: boolean) => void;
  loadCustomGlbFile: (file: File) => Promise<void>;
  restoreProceduralAircraft: () => void;
  unlockAudio: () => void;
  getAITraffic: () => AIAircraftState[];
  playAtcClick: () => void;
  playSwitchClick: () => void;
  toggleJetwayAttach: () => {
    attached: boolean;
    airportIcao?: string;
    gateName?: string;
    reason?: string;
  };
  parkAtNearestGate: (airportOverride?: AirportData) => {
    airportIcao: string;
    gateName: string;
  } | null;
  startTrainingCourse: (difficulty?: FlightTrainingDifficulty) => void;
  stopTrainingCourse: () => void;
}

interface FlightViewportProps {
  initialAirport: AirportData;
  initialRunway: string;
  initialSpawnType: SpawnType;
  aircraftId: AircraftId;
  paused: boolean;
  cameraMode: CameraMode;
  liveryId: LiveryId;
  customization?: AircraftCustomization | null;
  weather: WeatherState;
  autopilot: AutopilotState;
  flightPlan: FlightPlan | null;
  overhead: OverheadSystemsState;
  groundOps: GroundOpsState;
  autobrake: AutobrakeMode;
  payloadKg: number;
  remotePilots: RemotePilotState[];
  selfPilotId: string | null;
  replayFrame: FlightReplayFrame | null;
  settings: SimSettings;
  simRate: 1 | 2 | 4;
  smokeEnabled: boolean;
  passengerAutoFly?: boolean;
  passengerDestinationAirport?: AirportData | null;
  cabinLightingMode?: CabinLightingMode;
  pilotFlightMode?: PilotFlightMode;
  fastMode?: boolean;
  onTelemetry: (state: FlightState, inputs: ControlInputs, fps: number) => void;
  onCameraModeChange: (mode: CameraMode) => void;
  onLandingReport: (report: LandingReport) => void;
  onCrashReport: (report: CrashReport) => void;
  onWarningsChange: (warnings: ActiveWarning[]) => void;
  onPassengerFlightUpdate?: (update: PassengerAutoCaptainUpdate) => void;
  onCabinSeatChange?: (seatId: string | null, nearbySeatId: string | null) => void;
  onCabinLayoutChange?: (layout: CabinLayoutMeta, activeDeck: 1 | 2) => void;
  onNearbyGateChange?: (info: NearbyGateInfo | null) => void;
  onToggleJetwayShortcut?: () => void;
  onTogglePause: () => void;
  onToggleHudDock: () => void;
  onToggleGps: () => void;
  onToggleSmoke: () => void;
  onResetAircraft: () => void;
  onSonicBoom?: () => void;
  onTrainingUpdate?: (telemetry: FlightTrainingTelemetry) => void;
  onTrainingEvent?: (events: FlightTrainingStepEvents) => void;
}

const CAMERA_CYCLE: CameraMode[] = [
  'chase',
  'cockpit',
  'pilot-eye',
  'cabin',
  'wing',
  'flyby',
  'nose',
  'gear',
  'rear',
  'tower',
  'free',
];

const _aircraftPos = new THREE.Vector3();
const _aircraftQuat = new THREE.Quaternion();
const _camDir = new THREE.Vector3();
const _camRight = new THREE.Vector3();
const _camUp = new THREE.Vector3();

export const FlightViewport = forwardRef<FlightViewportHandle, FlightViewportProps>(
  function FlightViewport(props, ref) {
    const mountRef = useRef<HTMLDivElement | null>(null);
    const googleEarthRef = useRef<GoogleEarth3DBackdropHandle | null>(null);
    const [googleEarthReady, setGoogleEarthReady] = useState(false);
    const googleEarthReadyRef = useRef(false);
    googleEarthReadyRef.current = googleEarthReady;

    const [earthPreloadSec, setEarthPreloadSec] = useState(() => (props.fastMode ? 0 : 10));
    const earthPreloadingRef = useRef(!props.fastMode);
    earthPreloadingRef.current = !props.fastMode && earthPreloadSec > 0;

    useEffect(() => {
      if (props.fastMode) {
        setEarthPreloadSec(0);
        setGoogleEarthReady(false);
        return;
      }
      const startMs = performance.now();
      const totalMs = 10000;
      setEarthPreloadSec(10);
      const timer = window.setInterval(() => {
        const left = Math.max(0, (totalMs - (performance.now() - startMs)) / 1000);
        setEarthPreloadSec(left);
        if (left <= 0) window.clearInterval(timer);
      }, 100);
      return () => window.clearInterval(timer);
    }, [props.fastMode]);

    const trainingCourseRef = useRef<FlightTrainingCourseManager | null>(null);

    const propsRef = useRef(props);
    propsRef.current = props;

    const flightStateRef = useRef<FlightState>(
      createInitialFlightState(
        props.initialAirport,
        props.initialRunway,
        props.initialSpawnType,
        65,
        props.aircraftId
      )
    );
    const crashedRef = useRef(false);
    const concordeBoomArmedRef = useRef(true);
    const concordeTouchTurboRef = useRef(false);
    const kingAirTurboUnlockedRef = useRef(false);

    const inputsRef = useRef<ControlInputs>({
      pitch: 0,
      roll: 0,
      yaw: 0,
      throttle: props.initialSpawnType === 'air' ? 0.56 : 0,
      reverseThrust: false,
      flapsIndex: props.initialSpawnType === 'air' ? 3 : props.initialSpawnType === 'runway' ? 2 : 0,
      spoilers: false,
      gearDown: true,
      brakes: 0,
      parkingBrake: props.initialSpawnType === 'gate' || props.initialSpawnType === 'parking',
      landingLights: true,
      strobeLights: true,
      concordeTurbo: false,
    });

    const touchAxesRef = useRef({ pitch: 0, roll: 0, yaw: 0 });
    const keysRef = useRef<Set<string>>(new Set());

    const physicsRef = useRef<FlightPhysicsEngine>(new FlightPhysicsEngine());
    const passengerCaptainRef = useRef<PassengerAutoCaptain>(new PassengerAutoCaptain());
    const passengerApRef = useRef<AutopilotState>({
      engaged: false,
      flightDirector: true,
      headingHold: true,
      targetHeadingDeg: 180,
      altitudeHold: true,
      targetAltitudeFt: 9000,
      speedHold: true,
      targetSpeedKt: 240,
      vsHold: false,
      targetVsFpm: 1600,
      lnav: false,
    });
    const lastCabinSeatReportRef = useRef<string>('');
    const lastCabinDeckRef = useRef<1 | 2>(1);
    const warningRef = useRef<WarningSystem>(new WarningSystem());
    const cameraCtrlRef = useRef<CameraController>(new CameraController());
    const audioRef = useRef<FlightAudioEngine>(new FlightAudioEngine());
    const aircraftRef = useRef<Boeing737Model | null>(null);
    const worldRef = useRef<WorldEngine | null>(null);
    const crashFxRef = useRef<CrashEffectSystem | null>(null);
    const smokeFxRef = useRef<AirshowSmokeSystem | null>(null);
    const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
    const sceneRef = useRef<THREE.Scene | null>(null);
    const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
    const touchdownShakeRef = useRef<number>(0);
    const lastWarningSigRef = useRef<string>('');
    const latestWarningsRef = useRef<ActiveWarning[]>([]);
    const attachedJetwayRef = useRef<{ airportIcao: string; gateName: string } | null>(null);
    const lastGateSigRef = useRef<string>('');
    const geGroundElevRef = useRef<{
      elevM: number;
      lastCellKey: string;
      googleElevM: number | null;
      initialized: boolean;
    }>({
      elevM: props.initialAirport.elevationFt * 0.3048,
      lastCellKey: '',
      googleElevM: null,
      initialized: false,
    });
    const calloutStateRef = useRef<{
      called80: boolean;
      calledV1: boolean;
      calledVr: boolean;
      calledPosRate: boolean;
      lastAglCallout: number;
      wasOnGround: boolean;
      autobrakeEngaged: boolean;
    }>({
      called80: false,
      calledV1: false,
      calledVr: false,
      calledPosRate: false,
      lastAglCallout: 9999,
      wasOnGround: true,
      autobrakeEngaged: false,
    });

    const speakCallout = (phrase: string) => {
      if (!propsRef.current.settings.voiceCalloutsEnabled || !propsRef.current.settings.audioEnabled) {
        return;
      }
      try {
        if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
          window.speechSynthesis.cancel();
          const utter = new SpeechSynthesisUtterance(phrase);
          utter.rate = 1.12;
          utter.pitch = 0.95;
          utter.volume = Math.min(1, propsRef.current.settings.audioVolume + 0.25);
          window.speechSynthesis.speak(utter);
        }
      } catch {
        // Ignore if speech synthesis unavailable
      }
    };

    useEffect(() => {
      aircraftRef.current?.applyLivery(LIVERIES[props.liveryId] || LIVERIES['southeast-air']);
      if (props.customization) {
        aircraftRef.current?.applyCustomization(props.customization);
      }
    }, [props.liveryId, props.customization]);

    useEffect(() => {
      aircraftRef.current?.setAircraftVariant(props.aircraftId);
      if (props.customization) {
        aircraftRef.current?.applyCustomization(props.customization);
      } else {
        aircraftRef.current?.applyCustomization(null);
      }
      cameraCtrlRef.current.setAircraftId(props.aircraftId);
      if (aircraftRef.current) {
        const layout = aircraftRef.current.getCabinLayoutMeta();
        cameraCtrlRef.current.setCabinLayout(layout);
        lastCabinDeckRef.current = cameraCtrlRef.current.cabinDeck;
        propsRef.current.onCabinLayoutChange?.(layout, cameraCtrlRef.current.cabinDeck);
      }
      syncFlightStateForAircraft(flightStateRef.current, props.aircraftId);
    }, [props.aircraftId, props.customization]);

    useEffect(() => {
      cameraCtrlRef.current.setMode(props.cameraMode);
    }, [props.cameraMode]);

    useEffect(() => {
      if (props.cabinLightingMode) {
        aircraftRef.current?.setCabinLighting(props.cabinLightingMode);
      }
    }, [props.cabinLightingMode]);

    useEffect(() => {
      aircraftRef.current?.setCabinSeatbelt(props.overhead.seatbeltSigns);
    }, [props.overhead.seatbeltSigns]);

    useEffect(() => {
      worldRef.current?.syncRemotePilots(props.remotePilots, props.selfPilotId);
    }, [props.remotePilots, props.selfPilotId]);

    useEffect(() => {
      cameraCtrlRef.current.distance = props.settings.cameraDistance;
      cameraCtrlRef.current.heightOffset = props.settings.cameraHeight;
      audioRef.current.setSettings(props.settings.audioEnabled, props.settings.audioVolume);
      worldRef.current?.setAITrafficEnabled(props.settings.aiTrafficEnabled);
      worldRef.current?.setShowMultiplayerLabels(props.settings.showMultiplayerLabels);
      worldRef.current?.setCloudDensity(props.settings.cloudDensity);
      worldRef.current?.setTerrainProvider(
        props.fastMode ? 'procedural' : props.settings.terrainProvider,
        flightStateRef.current.lat,
        flightStateRef.current.lon
      );
      if (rendererRef.current) {
        const tier = props.fastMode ? 'low' : props.settings.graphicsQuality;
        const prCap = tier === 'low' ? 0.85 : tier === 'medium' ? 1 : 1.5;
        rendererRef.current.setPixelRatio(
          tier === 'low' ? 0.85 : Math.min(window.devicePixelRatio, prCap)
        );
        rendererRef.current.shadowMap.enabled = tier === 'high';
      }
    }, [props.settings, props.fastMode]);

    useEffect(() => {
      const external3DActive =
        !props.fastMode && props.settings.terrainProvider === 'google-earth' && googleEarthReady;
      worldRef.current?.setExternal3DEarthActive(external3DActive);
      rendererRef.current?.setClearColor(0x000000, external3DActive ? 0 : 1);
    }, [props.settings.terrainProvider, googleEarthReady, props.fastMode]);

    useImperativeHandle(ref, () => ({
      spawnAt(airport, runwayIdent, spawnType, fuelPercent = 65) {
        const nextState = createInitialFlightState(
          airport,
          runwayIdent,
          spawnType,
          fuelPercent,
          propsRef.current.aircraftId
        );
        flightStateRef.current = nextState;
        crashedRef.current = false;
        touchdownShakeRef.current = 0;
        if (aircraftRef.current) aircraftRef.current.root.visible = true;
        crashFxRef.current?.clear();
        smokeFxRef.current?.clear();
        audioRef.current.setCrashed(false);
        physicsRef.current.resetTracking(nextState.onGround);
        warningRef.current.reset();
        calloutStateRef.current = {
          called80: false,
          calledV1: false,
          calledVr: false,
          calledPosRate: false,
          lastAglCallout: 9999,
          wasOnGround: nextState.onGround,
          autobrakeEngaged: false,
        };

        inputsRef.current = {
          ...inputsRef.current,
          pitch: 0,
          roll: 0,
          yaw: 0,
          throttle: spawnType === 'air' ? 0.56 : 0,
          reverseThrust: false,
          flapsIndex: spawnType === 'air' ? 3 : spawnType === 'runway' ? 2 : 0,
          spoilers: false,
          gearDown: true,
          brakes: 0,
          parkingBrake: spawnType === 'gate' || spawnType === 'parking',
        };

        attachedJetwayRef.current = null;
        worldRef.current?.setAttachedJetway(null, null, nextState.headingRad, propsRef.current.aircraftId);
        worldRef.current?.teleportOrigin(nextState.lat, nextState.lon);
        const pos = new THREE.Vector3(0, nextState.altitudeMeters, 0);
        const quat = getAircraftQuaternion(nextState.headingRad, nextState.pitchRad, nextState.rollRad);
        cameraCtrlRef.current.resetSnap(pos, quat);
      },
      spawnAtCoordinates(lat, lon, altitudeFt, headingDeg, airspeedKt) {
        const altM = Math.max(120, altitudeFt * 0.3048);
        const hdgRad = THREE.MathUtils.degToRad(headingDeg);
        const spdMs = Math.max(60, airspeedKt * 0.514444);

        const nextState: FlightState = {
          ...flightStateRef.current,
          lat,
          lon,
          altitudeMeters: altM,
          groundElevationMeters: 0,
          aglMeters: altM,
          headingRad: hdgRad,
          pitchRad: 0.025,
          rollRad: 0,
          pitchRate: 0,
          rollRate: 0,
          yawRate: 0,
          vx: Math.sin(hdgRad) * spdMs,
          vy: 0,
          vz: -Math.cos(hdgRad) * spdMs,
          iasKt: airspeedKt,
          tasKt: airspeedKt * 1.04,
          groundSpeedKt: airspeedKt,
          verticalSpeedFpm: 0,
          mach: airspeedKt / 661.5,
          aoaDeg: 2.6,
          sideslipDeg: 0,
          gLoad: 1.0,
          n1Left: 72,
          n1Right: 72,
          flapsDeg: 0,
          targetFlapsDeg: 0,
          gearDeploy: 0,
          gearCompression: 0,
          noseGearCompression: 0,
          leftGearCompression: 0,
          rightGearCompression: 0,
          onGround: false,
          onRunway: false,
          onTaxiwayOrApron: false,
          activeRunwayIdent: null,
          runwayRemainingMeters: null,
          stalling: false,
          overspeed: false,
          takeoffConfigWarning: false,
          landingLocked: false,
          phase: altitudeFt > 10000 ? 'CRUISE' : 'CLIMB',
        };

        flightStateRef.current = nextState;
        crashedRef.current = false;
        touchdownShakeRef.current = 0;
        if (aircraftRef.current) aircraftRef.current.root.visible = true;
        crashFxRef.current?.clear();
        smokeFxRef.current?.clear();
        audioRef.current.setCrashed(false);
        physicsRef.current.resetTracking(false);
        warningRef.current.reset();

        inputsRef.current = {
          ...inputsRef.current,
          pitch: 0,
          roll: 0,
          yaw: 0,
          throttle: 0.64,
          reverseThrust: false,
          flapsIndex: 0,
          spoilers: false,
          gearDown: false,
          brakes: 0,
          parkingBrake: false,
        };

        worldRef.current?.teleportOrigin(lat, lon);
        const pos = new THREE.Vector3(0, altM, 0);
        const quat = getAircraftQuaternion(hdgRad, 0.025, 0);
        cameraCtrlRef.current.resetSnap(pos, quat);
      },
      boardRealCabin(departureAirport, runwayIdent, destinationAirport, flightNumber, seatId) {
        // Real aircraft spawns on the ACTUAL RUNWAY ready for flight simulation!
        const nextState = createInitialFlightState(
          departureAirport,
          runwayIdent,
          'runway',
          72,
          propsRef.current.aircraftId
        );
        flightStateRef.current = nextState;
        crashedRef.current = false;
        touchdownShakeRef.current = 0;
        if (aircraftRef.current) aircraftRef.current.root.visible = true;
        crashFxRef.current?.clear();
        smokeFxRef.current?.clear();
        audioRef.current.setCrashed(false);
        audioRef.current.unlock();
        physicsRef.current.resetTracking(nextState.onGround);
        warningRef.current.reset();
        passengerCaptainRef.current.reset(
          departureAirport,
          runwayIdent,
          destinationAirport,
          flightNumber
        );

        inputsRef.current = {
          ...inputsRef.current,
          pitch: 0,
          roll: 0,
          yaw: 0,
          throttle: 0.08,
          reverseThrust: false,
          flapsIndex: 2,
          spoilers: false,
          gearDown: true,
          brakes: 0.5,
          parkingBrake: true,
        };

        worldRef.current?.teleportOrigin(nextState.lat, nextState.lon);
        const pos = new THREE.Vector3(0, nextState.altitudeMeters, 0);
        const quat = getAircraftQuaternion(nextState.headingRad, nextState.pitchRad, nextState.rollRad);
        cameraCtrlRef.current.setMode('cabin');
        cameraCtrlRef.current.enterCabinAtBoardingDoor();
        if (seatId && aircraftRef.current) {
          const anchor = aircraftRef.current.cabinSeats.find((s) => s.id === seatId);
          if (anchor) {
            cameraCtrlRef.current.sitInCabinSeat(anchor);
          }
        }
        cameraCtrlRef.current.resetSnap(pos, quat);
        propsRef.current.onCameraModeChange('cabin');
      },
      sitInCabinSeat(seatId: string) {
        const anchor =
          aircraftRef.current?.cabinSeats.find((s) => s.id === seatId) ||
          aircraftRef.current?.cabinSeats.find((s) => s.isWindow) ||
          aircraftRef.current?.cabinSeats[0];
        if (!anchor) return;
        cameraCtrlRef.current.sitInCabinSeat(anchor);
        lastCabinDeckRef.current = cameraCtrlRef.current.cabinDeck;
        if (aircraftRef.current) {
          propsRef.current.onCabinLayoutChange?.(
            aircraftRef.current.getCabinLayoutMeta(),
            cameraCtrlRef.current.cabinDeck
          );
        }
        propsRef.current.onCabinSeatChange?.(anchor.id, null);
      },
      standUpInCabin() {
        cameraCtrlRef.current.standUpInCabin();
        propsRef.current.onCabinSeatChange?.(null, null);
      },
      setCabinDeck(deck: 1 | 2) {
        cameraCtrlRef.current.setCabinDeck(deck);
        lastCabinDeckRef.current = cameraCtrlRef.current.cabinDeck;
        propsRef.current.onCabinSeatChange?.(null, null);
        if (aircraftRef.current) {
          propsRef.current.onCabinLayoutChange?.(
            aircraftRef.current.getCabinLayoutMeta(),
            cameraCtrlRef.current.cabinDeck
          );
        }
      },
      setCabinLighting(mode: CabinLightingMode) {
        aircraftRef.current?.setCabinLighting(mode);
      },
      triggerPassengerDescent() {
        const destAirport =
          propsRef.current.passengerDestinationAirport ||
          (propsRef.current.flightPlan?.destinationIcao
            ? findAirportByIcao(propsRef.current.flightPlan.destinationIcao)
            : undefined) ||
          propsRef.current.initialAirport;
        const rwyIdent = destAirport.runways[0].ident;
        const fuelPct = Math.max(
          25,
          Math.round(
            (flightStateRef.current.fuelKg / Math.max(1, flightStateRef.current.maxFuelKg)) * 100
          )
        );
        // Position the real aircraft cleanly on a straight-in 4.2 NM (~2 min) ILS Final Approach
        // lined up dead-center with the destination runway at 1,840 ft AGL!
        const approachState = createInitialFlightState(
          destAirport,
          rwyIdent,
          'air',
          fuelPct,
          propsRef.current.aircraftId
        );
        flightStateRef.current = approachState;
        crashedRef.current = false;
        touchdownShakeRef.current = 0;
        if (aircraftRef.current) aircraftRef.current.root.visible = true;
        crashFxRef.current?.clear();
        smokeFxRef.current?.clear();
        audioRef.current.setCrashed(false);
        physicsRef.current.resetTracking(false);
        warningRef.current.reset();
        calloutStateRef.current = {
          called80: true,
          calledV1: true,
          calledVr: true,
          calledPosRate: true,
          lastAglCallout: 9999,
          wasOnGround: false,
          autobrakeEngaged: false,
        };
        inputsRef.current = {
          ...inputsRef.current,
          pitch: 0,
          roll: 0,
          yaw: 0,
          throttle: 0.46,
          reverseThrust: false,
          flapsIndex: 3, // Flaps 15 on approach
          spoilers: false,
          gearDown: true,
          brakes: 0,
          parkingBrake: false,
        };
        worldRef.current?.teleportOrigin(approachState.lat, approachState.lon);
        passengerCaptainRef.current.beginFinalApproachAtAirport(destAirport, rwyIdent);
      },
      setCameraMode(mode) {
        cameraCtrlRef.current.setMode(mode);
        propsRef.current.onCameraModeChange(mode);
      },
      cycleCameraMode() {
        const idx = CAMERA_CYCLE.indexOf(cameraCtrlRef.current.mode);
        const next = CAMERA_CYCLE[(idx + 1) % CAMERA_CYCLE.length];
        cameraCtrlRef.current.setMode(next);
        propsRef.current.onCameraModeChange(next);
      },
      setThrottle(val) {
        if (flightStateRef.current.landingLocked) return;
        inputsRef.current.throttle = THREE.MathUtils.clamp(val, 0, 1);
        if (val > 0.15) inputsRef.current.parkingBrake = false;
      },
      setToga() {
        if (flightStateRef.current.landingLocked) return;
        audioRef.current.unlock();
        audioRef.current.triggerSwitchClick();
        inputsRef.current.throttle = 1.0;
        inputsRef.current.parkingBrake = false;
        inputsRef.current.spoilers = false;
        inputsRef.current.reverseThrust = false;
      },
      setFlapsIndex(idx) {
        if (flightStateRef.current.landingLocked) return;
        inputsRef.current.flapsIndex = Math.max(0, Math.min(FLAP_DETENTS.length - 1, idx));
      },
      toggleGear() {
        if (flightStateRef.current.landingLocked) return;
        inputsRef.current.gearDown = !inputsRef.current.gearDown;
      },
      toggleReverseThrust() {
        if (flightStateRef.current.landingLocked) return;
        inputsRef.current.reverseThrust = !inputsRef.current.reverseThrust;
      },
      toggleParkingBrake() {
        if (flightStateRef.current.landingLocked) return;
        inputsRef.current.parkingBrake = !inputsRef.current.parkingBrake;
      },
      toggleLandingLights() {
        inputsRef.current.landingLights = !inputsRef.current.landingLights;
      },
      levelWings() {
        const st = flightStateRef.current;
        if (st.onGround || crashedRef.current) return;
        audioRef.current.triggerSwitchClick();
        st.rollRad = 0;
        st.rollRate = 0;
        st.pitchRad = THREE.MathUtils.clamp(st.pitchRad * 0.25, -0.05, 0.08);
        st.pitchRate = 0;
        st.yawRate = 0;
        const hSpd = Math.max(72, Math.hypot(st.vx, st.vz));
        st.vx = Math.sin(st.headingRad) * hSpd;
        st.vz = -Math.cos(st.headingRad) * hSpd;
        st.vy *= 0.25;
      },
      adjustPitchTrim(deltaDeg: number) {
        audioRef.current.triggerSwitchClick();
        flightStateRef.current.pitchTrimDeg = THREE.MathUtils.clamp(
          flightStateRef.current.pitchTrimDeg + deltaDeg,
          -4,
          12
        );
      },
      resetPitchTrim() {
        audioRef.current.triggerSwitchClick();
        flightStateRef.current.pitchTrimDeg = 4.2;
      },
      jettisonFuel() {
        audioRef.current.triggerSwitchClick();
        const st = flightStateRef.current;
        st.fuelKg = Math.max(st.maxFuelKg * 0.12, st.fuelKg - st.maxFuelKg * 0.15);
      },
      refuelPercent(percent: number) {
        audioRef.current.triggerSwitchClick();
        const st = flightStateRef.current;
        st.fuelKg = st.maxFuelKg * THREE.MathUtils.clamp(percent / 100, 0.1, 1.0);
      },
      captureScreenshot() {
        const r = rendererRef.current;
        const s = sceneRef.current;
        const c = cameraRef.current;
        if (!r || !s || !c) return null;
        r.render(s, c);
        try {
          return r.domElement.toDataURL('image/png');
        } catch {
          return null;
        }
      },
      setTouchAxes(pitch, roll, yaw) {
        touchAxesRef.current = { pitch, roll, yaw };
      },
      setBrakes(val) {
        inputsRef.current.brakes = THREE.MathUtils.clamp(val, 0, 1);
      },
      async loadCustomGlbFile(file: File) {
        if (!aircraftRef.current) return;
        const url = URL.createObjectURL(file);
        try {
          await aircraftRef.current.loadCustomGlb(url);
        } finally {
          URL.revokeObjectURL(url);
        }
      },
      restoreProceduralAircraft() {
        aircraftRef.current?.restoreProceduralModel();
      },
      unlockAudio() {
        audioRef.current.unlock();
      },
      getAITraffic() {
        return worldRef.current?.getAITrafficStates() || [];
      },
      setConcordeTurbo(active: boolean) {
        concordeTouchTurboRef.current = active && propsRef.current.aircraftId === 'concorde';
      },
      playAtcClick() {
        audioRef.current.triggerAtcRadioClick();
      },
      playSwitchClick() {
        audioRef.current.triggerSwitchClick();
      },
      toggleJetwayAttach() {
        const st = flightStateRef.current;
        const world = worldRef.current;
        if (!world) return { attached: false, reason: 'World not ready' };

        if (attachedJetwayRef.current) {
          const prev = attachedJetwayRef.current;
          attachedJetwayRef.current = null;
          world.setAttachedJetway(null, null, st.headingRad, propsRef.current.aircraftId);
          audioRef.current.triggerSwitchClick();
          return {
            attached: false,
            airportIcao: prev.airportIcao,
            gateName: prev.gateName,
          };
        }

        if (!st.onGround) {
          return { attached: false, reason: 'Land and taxi to an airport gate first.' };
        }
        if (st.groundSpeedKt > 10) {
          return { attached: false, reason: 'Slow down below 10 kt (hold SPACE to brake) before attaching jetway.' };
        }
        const near = world.findNearestAirportGate(st.lat, st.lon);
        if (!near || near.distanceM > 72) {
          return {
            attached: false,
            reason: near
              ? `Too far from Gate ${near.gateName} (${Math.round(near.distanceM)}m). Taxi closer or click Park at Gate.`
              : 'No airport terminal gate nearby. Fly or taxi to an airport first.',
          };
        }

        // Stop aircraft cleanly, set parking brake, and extend the 3D jetway to the cabin door
        st.vx = 0;
        st.vz = 0;
        st.groundSpeedKt = 0;
        inputsRef.current.throttle = 0;
        inputsRef.current.parkingBrake = true;
        attachedJetwayRef.current = {
          airportIcao: near.airportIcao,
          gateName: near.gateName,
        };
        world.setAttachedJetway(
          near.airportIcao,
          near.gateName,
          st.headingRad,
          propsRef.current.aircraftId
        );
        audioRef.current.triggerSwitchClick();
        return {
          attached: true,
          airportIcao: near.airportIcao,
          gateName: near.gateName,
        };
      },
      parkAtNearestGate(airportOverride?: AirportData) {
        const st = flightStateRef.current;
        const world = worldRef.current;
        const targetAp = airportOverride;
        const near = world?.findNearestAirportGate(st.lat, st.lon) || null;
        if (targetAp && (!near || near.airportIcao !== targetAp.icao)) {
          const nextState = createInitialFlightState(
            targetAp,
            targetAp.runways[0].ident,
            'gate',
            Math.max(25, Math.round((st.fuelKg / Math.max(1, st.maxFuelKg)) * 100)),
            propsRef.current.aircraftId
          );
          flightStateRef.current = nextState;
          crashedRef.current = false;
          if (aircraftRef.current) aircraftRef.current.root.visible = true;
          crashFxRef.current?.clear();
          smokeFxRef.current?.clear();
          physicsRef.current.resetTracking(true);
          inputsRef.current = {
            ...inputsRef.current,
            pitch: 0,
            roll: 0,
            yaw: 0,
            throttle: 0,
            reverseThrust: false,
            flapsIndex: 0,
            gearDown: true,
            brakes: 0,
            parkingBrake: true,
          };
          attachedJetwayRef.current = null;
          world?.setAttachedJetway(null, null, nextState.headingRad, propsRef.current.aircraftId);
          world?.teleportOrigin(nextState.lat, nextState.lon);
          const pos = new THREE.Vector3(0, nextState.altitudeMeters, 0);
          const quat = getAircraftQuaternion(nextState.headingRad, 0, 0);
          cameraCtrlRef.current.resetSnap(pos, quat);
          return { airportIcao: targetAp.icao, gateName: targetAp.gates[0] || 'A1' };
        }
        if (!near) return null;
        // Align aircraft cleanly on the nearest gate's yellow stand markings (clearing landing lock!)
        const hdgRad = (near.gateHeadingDeg * Math.PI) / 180;
        st.lat = near.gateLat;
        st.lon = near.gateLon;
        st.headingRad = hdgRad;
        st.pitchRad = 0;
        st.rollRad = 0;
        st.vx = 0;
        st.vy = 0;
        st.vz = 0;
        st.groundSpeedKt = 0;
        st.iasKt = 0;
        st.onGround = true;
        st.onRunway = false;
        st.onTaxiwayOrApron = true;
        st.landingLocked = false;
        st.phase = 'PARKED';
        crashedRef.current = false;
        if (aircraftRef.current) aircraftRef.current.root.visible = true;
        crashFxRef.current?.clear();
        smokeFxRef.current?.clear();
        physicsRef.current.resetTracking(true);
        inputsRef.current = {
          ...inputsRef.current,
          pitch: 0,
          roll: 0,
          yaw: 0,
          throttle: 0,
          reverseThrust: false,
          flapsIndex: 0,
          gearDown: true,
          brakes: 0,
          parkingBrake: true,
        };
        attachedJetwayRef.current = null;
        world?.setAttachedJetway(null, null, hdgRad, propsRef.current.aircraftId);
        world?.teleportOrigin(st.lat, st.lon);
        const pos = new THREE.Vector3(0, st.altitudeMeters, 0);
        const quat = getAircraftQuaternion(hdgRad, 0, 0);
        cameraCtrlRef.current.resetSnap(pos, quat);
        return { airportIcao: near.airportIcao, gateName: near.gateName };
      },
      startTrainingCourse(difficulty: FlightTrainingDifficulty = 'rookie') {
        const st = flightStateRef.current;
        const world = worldRef.current;
        const mgr = trainingCourseRef.current;
        if (!world || !mgr) return;

        // If on the ground, launch cleanly airborne ahead at 900 ft AGL & 155 kt so pilot dives right into Ring #1!
        if (st.onGround || st.aglMeters < 90) {
          st.onGround = false;
          st.altitudeMeters = st.groundElevationMeters + 280;
          st.aglMeters = 280;
          st.pitchRad = 0;
          st.rollRad = 0;
          st.pitchRate = 0;
          st.rollRate = 0;
          st.yawRate = 0;
          const launchMs = 78;
          st.vx = Math.sin(st.headingRad) * launchMs;
          st.vz = -Math.cos(st.headingRad) * launchMs;
          st.vy = 0;
          st.iasKt = 152;
          st.tasKt = 155;
          st.groundSpeedKt = 155;
          inputsRef.current.throttle = 0.72;
          inputsRef.current.gearDown = false;
          inputsRef.current.parkingBrake = false;
          inputsRef.current.flapsIndex = 0;
          crashedRef.current = false;
          if (aircraftRef.current) aircraftRef.current.root.visible = true;
          physicsRef.current.resetTracking(false);
        }

        const local = latLonToLocalMeters(st.lat, st.lon, world.originLat, world.originLon);
        mgr.root.position.set(0, 0, 0);
        const tele = mgr.startCourse(local.x, st.altitudeMeters, local.z, st.headingRad, difficulty);
        propsRef.current.onTrainingUpdate?.(tele);
        audioRef.current.triggerSwitchClick();
      },
      stopTrainingCourse() {
        const mgr = trainingCourseRef.current;
        if (!mgr) return;
        mgr.stopCourse();
        propsRef.current.onTrainingUpdate?.(mgr.getTelemetry(0, 0, 0));
      },
    }));

    useEffect(() => {
      const container = mountRef.current;
      if (!container) return;

      const isSoftwareGl = (() => {
        try {
          const probeCanvas = document.createElement('canvas');
          const gl = probeCanvas.getContext('webgl2');
          if (!gl) return true;
          const ext = gl.getExtension('WEBGL_debug_renderer_info');
          const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
          const gpu = String(gl.getParameter(param));
          gl.getExtension('WEBGL_lose_context')?.loseContext();
          return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
        } catch {
          return true;
        }
      })();

      const initTier = propsRef.current.fastMode
        ? 'low'
        : propsRef.current.settings.graphicsQuality;
      const fastInit = initTier === 'low';
      const renderer = new THREE.WebGLRenderer({
        alpha: true,
        antialias: !isSoftwareGl && initTier === 'high',
        powerPreference: 'high-performance',
        logarithmicDepthBuffer: true,
      });
      renderer.setClearColor(0x000000, 1);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.08;
      const initPrCap = initTier === 'low' ? 0.85 : initTier === 'medium' ? 1 : 1.5;
      renderer.setPixelRatio(
        isSoftwareGl || initTier === 'low'
          ? initPrCap
          : Math.min(window.devicePixelRatio, initPrCap)
      );
      renderer.setSize(container.clientWidth, container.clientHeight);
      renderer.shadowMap.enabled = !isSoftwareGl && initTier === 'high';
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      renderer.domElement.style.display = 'block';
      renderer.domElement.style.width = '100%';
      renderer.domElement.style.height = '100%';
      container.appendChild(renderer.domElement);
      rendererRef.current = renderer;

      const scene = new THREE.Scene();
      scene.background = new THREE.Color(0x8ec5ea);
      sceneRef.current = scene;

      let envRT: THREE.WebGLRenderTarget | null = null;
      if (initTier === 'high') {
        const pmrem = new THREE.PMREMGenerator(renderer);
        envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
        scene.environment = envRT.texture;
        pmrem.dispose();
      }

      const camera = new THREE.PerspectiveCamera(
        54,
        container.clientWidth / Math.max(1, container.clientHeight),
        0.18,
        140000
      );
      cameraRef.current = camera;

      const initState = flightStateRef.current;
      const aircraft = createBoeing737(
        LIVERIES[propsRef.current.liveryId] || LIVERIES['southeast-air'],
        propsRef.current.aircraftId
      );
      cameraCtrlRef.current.setAircraftId(propsRef.current.aircraftId);
      const initLayout = aircraft.getCabinLayoutMeta();
      cameraCtrlRef.current.setCabinLayout(initLayout);
      lastCabinDeckRef.current = cameraCtrlRef.current.cabinDeck;
      propsRef.current.onCabinLayoutChange?.(initLayout, cameraCtrlRef.current.cabinDeck);
      aircraftRef.current = aircraft;
      scene.add(aircraft.root);

      const world = new WorldEngine(
        scene,
        initState.lat,
        initState.lon,
        fastInit ? 'procedural' : propsRef.current.settings.terrainProvider,
        fastInit ? 1 : renderer.capabilities.getMaxAnisotropy()
      );
      worldRef.current = world;
      if (!fastInit && propsRef.current.settings.terrainProvider === 'google-earth' && googleEarthReadyRef.current) {
        world.setExternal3DEarthActive(true);
        renderer.setClearColor(0x000000, 0);
      }

      const crashFx = new CrashEffectSystem();
      crashFxRef.current = crashFx;
      scene.add(crashFx.group);

      const smokeFx = new AirshowSmokeSystem();
      smokeFxRef.current = smokeFx;
      scene.add(smokeFx.points);

      const trainingCourse = new FlightTrainingCourseManager();
      trainingCourseRef.current = trainingCourse;
      scene.add(trainingCourse.root);

      const initLocal = latLonToLocalMeters(initState.lat, initState.lon, world.originLat, world.originLon);
      _aircraftPos.set(initLocal.x, initState.altitudeMeters, initLocal.z);
      getAircraftQuaternion(initState.headingRad, initState.pitchRad, initState.rollRad, _aircraftQuat);
      aircraft.root.position.copy(_aircraftPos);
      aircraft.root.quaternion.copy(_aircraftQuat);
      cameraCtrlRef.current.resetSnap(_aircraftPos, _aircraftQuat);

      if (!isSoftwareGl) {
        renderer.compile(scene, camera);
      }

      const handleContextLost = (e: Event) => {
        e.preventDefault();
      };
      renderer.domElement.addEventListener('webglcontextlost', handleContextLost, false);

      const handleResize = () => {
        if (!container) return;
        const w = container.clientWidth;
        const h = Math.max(1, container.clientHeight);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
      };
      window.addEventListener('resize', handleResize);

      let dragging = false;
      let lastX = 0;
      let lastY = 0;

      const onPointerDown = (e: PointerEvent) => {
        audioRef.current.unlock();
        dragging = true;
        lastX = e.clientX;
        lastY = e.clientY;
      };
      const onPointerMove = (e: PointerEvent) => {
        if (!dragging) return;
        const dx = e.clientX - lastX;
        const dy = e.clientY - lastY;
        lastX = e.clientX;
        lastY = e.clientY;
        cameraCtrlRef.current.onDrag(dx, dy);
      };
      const onPointerUp = () => {
        dragging = false;
      };
      const onWheel = (e: WheelEvent) => {
        cameraCtrlRef.current.onZoom(e.deltaY);
      };

      renderer.domElement.addEventListener('pointerdown', onPointerDown);
      window.addEventListener('pointermove', onPointerMove);
      window.addEventListener('pointerup', onPointerUp);
      renderer.domElement.addEventListener('wheel', onWheel, { passive: true });

      const onKeyDown = (e: KeyboardEvent) => {
        const tag = (e.target as HTMLElement | null)?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

        audioRef.current.unlock();
        const code = e.code;
        const kb = propsRef.current.settings.keyBindings;

        if (code === 'Escape' || code === kb.pauseSim) {
          propsRef.current.onTogglePause();
          return;
        }
        if (code === 'KeyH') {
          propsRef.current.onToggleHudDock();
          return;
        }
        if (!e.repeat && code === 'KeyM') {
          propsRef.current.onToggleGps();
          return;
        }
        if (!e.repeat && code === kb.resetAircraft) {
          propsRef.current.onResetAircraft();
          return;
        }
        // Secret King Air 350 Turbo Arming Shortcut (Ctrl + Alt + \)
        if (e.ctrlKey && e.altKey && (code === 'Backslash' || e.key === '\\')) {
          e.preventDefault();
          if (!e.repeat) {
            kingAirTurboUnlockedRef.current = !kingAirTurboUnlockedRef.current;
            flightStateRef.current.kingAirTurboUnlocked = kingAirTurboUnlockedRef.current;
            audioRef.current.triggerSwitchClick();
          }
          return;
        }

        if (propsRef.current.paused) return;

        if (
          code === 'Space' ||
          code === 'ArrowLeft' ||
          code === 'ArrowRight' ||
          code === 'ArrowUp' ||
          code === 'ArrowDown'
        ) {
          e.preventDefault();
        }

        if (!e.repeat) {
          // Inside A380 2-floor cabin (Pilot OR Passenger): [U] hops cleanly between Floor 1 & Floor 2!
          if (
            code === 'KeyU' &&
            cameraCtrlRef.current.mode === 'cabin' &&
            aircraftRef.current?.getCabinLayoutMeta().hasTwoFloors
          ) {
            const nextDeck: 1 | 2 = cameraCtrlRef.current.cabinDeck === 1 ? 2 : 1;
            cameraCtrlRef.current.setCabinDeck(nextDeck);
            lastCabinDeckRef.current = nextDeck;
            propsRef.current.onCabinSeatChange?.(null, null);
            propsRef.current.onCabinLayoutChange?.(
              aircraftRef.current.getCabinLayoutMeta(),
              nextDeck
            );
            audioRef.current.triggerSwitchClick();
            return;
          }

          // Inside real aircraft cabin in passenger mode: [E] sits in nearest seat on current floor or stands up!
          if (
            code === 'KeyE' &&
            propsRef.current.passengerAutoFly &&
            cameraCtrlRef.current.mode === 'cabin'
          ) {
            if (cameraCtrlRef.current.cabinSeatedSeatId) {
              cameraCtrlRef.current.standUpInCabin();
              propsRef.current.onCabinSeatChange?.(null, null);
            } else if (aircraftRef.current) {
              const cz = cameraCtrlRef.current.cabinLocalPos.z;
              const deck = cameraCtrlRef.current.cabinDeck;
              let bestSeat =
                aircraftRef.current.cabinSeats.find((s) => s.deck === deck) ||
                aircraftRef.current.cabinSeats[0];
              let bestDist = Infinity;
              for (const s of aircraftRef.current.cabinSeats) {
                if (s.deck !== deck || !s.isWindow) continue;
                const d = Math.abs(s.z - cz);
                if (d < bestDist) {
                  bestDist = d;
                  bestSeat = s;
                }
              }
              if (bestSeat) {
                cameraCtrlRef.current.sitInCabinSeat(bestSeat);
                propsRef.current.onCabinSeatChange?.(bestSeat.id, null);
              }
            }
            audioRef.current.triggerSwitchClick();
            return;
          }

          if (code === kb.toggleGear && !propsRef.current.passengerAutoFly && !flightStateRef.current.landingLocked) {
            inputsRef.current.gearDown = !inputsRef.current.gearDown;
            audioRef.current.triggerSwitchClick();
          } else if (code === kb.flapsExtend && !propsRef.current.passengerAutoFly && !flightStateRef.current.landingLocked) {
            if (e.shiftKey) {
              inputsRef.current.flapsIndex = Math.max(0, inputsRef.current.flapsIndex - 1);
            } else {
              inputsRef.current.flapsIndex = Math.min(
                FLAP_DETENTS.length - 1,
                inputsRef.current.flapsIndex + 1
              );
            }
            audioRef.current.triggerSwitchClick();
          } else if (code === kb.parkingBrake && !propsRef.current.passengerAutoFly && !flightStateRef.current.landingLocked) {
            // Spacebar while moving applies instant hard brake (handled continuously in pollInputs);
            // when stopped or releasing a set parking brake, Space toggles/releases parking brake cleanly.
            if (inputsRef.current.parkingBrake || flightStateRef.current.groundSpeedKt < 2.2) {
              if (!attachedJetwayRef.current) {
                inputsRef.current.parkingBrake = !inputsRef.current.parkingBrake;
                audioRef.current.triggerSwitchClick();
              }
            }
          } else if (
            code === 'KeyJ' &&
            !propsRef.current.passengerAutoFly &&
            propsRef.current.pilotFlightMode === 'passenger'
          ) {
            propsRef.current.onToggleJetwayShortcut?.();
          } else if (code === 'KeyX' && !e.ctrlKey && !e.altKey) {
            propsRef.current.onToggleSmoke();
            audioRef.current.triggerSwitchClick();
          } else if (code === 'KeyU' && !propsRef.current.passengerAutoFly) {
            const st = flightStateRef.current;
            if (!st.onGround && !crashedRef.current) {
              st.rollRad = 0;
              st.rollRate = 0;
              st.pitchRad = THREE.MathUtils.clamp(st.pitchRad * 0.25, -0.05, 0.08);
              st.pitchRate = 0;
              st.yawRate = 0;
              const hSpd = Math.max(72, Math.hypot(st.vx, st.vz));
              st.vx = Math.sin(st.headingRad) * hSpd;
              st.vz = -Math.cos(st.headingRad) * hSpd;
              st.vy *= 0.25;
              audioRef.current.triggerSwitchClick();
            }
          } else if (code === kb.cycleCamera) {
            const idx = CAMERA_CYCLE.indexOf(cameraCtrlRef.current.mode);
            const next = CAMERA_CYCLE[(idx + 1) % CAMERA_CYCLE.length];
            cameraCtrlRef.current.setMode(next);
            propsRef.current.onCameraModeChange(next);
          } else if (code === kb.cockpitCamera) {
            const next: CameraMode =
              cameraCtrlRef.current.mode === 'cockpit' ? 'chase' : 'cockpit';
            cameraCtrlRef.current.setMode(next);
            propsRef.current.onCameraModeChange(next);
          }
        }

        keysRef.current.add(code);
      };

      const onKeyUp = (e: KeyboardEvent) => {
        keysRef.current.delete(e.code);
      };

      const onWindowBlur = () => {
        keysRef.current.clear();
        concordeTouchTurboRef.current = false;
        inputsRef.current.concordeTurbo = false;
        inputsRef.current.kingAirTurbo = false;
      };

      window.addEventListener('keydown', onKeyDown);
      window.addEventListener('keyup', onKeyUp);
      window.addEventListener('blur', onWindowBlur);

      let disposed = false;
      let frameId = 0;
      let lastTimeMs = performance.now();
      let simElapsedSec = 0;
      let telemetryAccum = 0;
      let fpsFrames = 0;
      let fpsTimer = 0;
      let currentFps = 60;

      const afterDraw = (cb: () => void) => {
        const gl = renderer.getContext() as WebGL2RenderingContext;
        if (!gl || typeof gl.fenceSync !== 'function') {
          frameId = window.setTimeout(cb, 80);
          return;
        }
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (disposed) {
            if (sync) gl.deleteSync(sync);
            return;
          }
          const status = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
          if (status === gl.UNSIGNALED) {
            frameId = window.setTimeout(poll, 5);
          } else {
            if (sync) gl.deleteSync(sync);
            frameId = window.setTimeout(cb, 80);
          }
        };
        frameId = window.setTimeout(poll, 5);
      };

      const pollInputs = (dt: number) => {
        const keys = keysRef.current;
        const inp = inputsRef.current;
        const kb = propsRef.current.settings.keyBindings;

        // Exact requested Keyboard Controls:
        // W: Pitch nose up (+1)
        // S: Pitch nose down (-1)
        // A: Roll left (-1) — bank only
        // D: Roll right (+1) — bank only
        // Q: Decrease throttle progressively
        // E: Increase throttle progressively
        // LEFT ARROW: Rudder left (-1) — yaw/heading only
        // RIGHT ARROW: Rudder right (+1) — yaw/heading only
        let targetPitch = touchAxesRef.current.pitch;
        let targetRoll = touchAxesRef.current.roll;
        let targetYaw = touchAxesRef.current.yaw;

        if (keys.has(kb.pitchUp) || keys.has('ArrowDown')) targetPitch += 1;
        if (keys.has(kb.pitchDown) || keys.has('ArrowUp')) targetPitch -= 1;
        if (keys.has(kb.rollRight)) targetRoll += 1;
        if (keys.has(kb.rollLeft)) targetRoll -= 1;
        if (keys.has(kb.rudderRight)) targetYaw += 1;
        if (keys.has(kb.rudderLeft)) targetYaw -= 1;

        const pads = navigator.getGamepads ? navigator.getGamepads() : [];
        const pad = pads[0];
        if (pad) {
          const dead = (v: number) => (Math.abs(v) < 0.08 ? 0 : v);
          targetRoll += dead(pad.axes[0] || 0);
          targetPitch += dead(pad.axes[1] || 0);
          if (pad.axes.length > 2) targetYaw += dead(pad.axes[2] || 0) * 0.85;
          if (pad.buttons[7]?.pressed) inp.throttle = Math.min(1, inp.throttle + 0.5 * dt);
          if (pad.buttons[6]?.pressed) inp.throttle = Math.max(0, inp.throttle - 0.5 * dt);
        }

        const sens = propsRef.current.settings.controlSensitivity ?? 1.0;
        const rudSens = propsRef.current.settings.rudderSensitivity ?? 1.0;
        targetPitch = THREE.MathUtils.clamp(targetPitch * sens, -1, 1);
        targetRoll = THREE.MathUtils.clamp(targetRoll * sens, -1, 1);
        targetYaw = THREE.MathUtils.clamp(targetYaw * rudSens, -1, 1);

        const stNow = flightStateRef.current;
        if (stNow.landingLocked) {
          // Post-landing rollout lock: rapidly drop throttle to 0, hold flaps MAX, brake to a stop, block takeoff
          inp.pitch = 0;
          inp.roll = 0;
          inp.yaw = stNow.groundSpeedKt > 5 ? targetYaw * 0.6 : 0;
          inp.throttle = Math.max(0, inp.throttle - dt * 1.45);
          inp.flapsIndex = FLAP_DETENTS.length - 1;
          inp.gearDown = true;
          inp.reverseThrust = false;
          inp.brakes = 1.0;
          if (stNow.groundSpeedKt < 1.8) inp.parkingBrake = true;
          inp.spoilers = false;
          return;
        }

        const stickSmooth = Math.min(1, dt * 8.5);
        inp.pitch += (targetPitch - inp.pitch) * stickSmooth;
        inp.roll += (targetRoll - inp.roll) * stickSmooth;
        inp.yaw += (targetYaw - inp.yaw) * stickSmooth;

        if (attachedJetwayRef.current) {
          // Aircraft locked at terminal gate while 3D jetway is connected
          inp.throttle = 0;
          inp.brakes = 1.0;
          inp.parkingBrake = true;
          inp.pitch = 0;
          inp.roll = 0;
          inp.yaw = 0;
          inp.spoilers = false;
          return;
        }

        if (keys.has(kb.throttleUp) || keys.has('Equal')) {
          inp.throttle = Math.min(1, inp.throttle + 0.42 * dt);
          if (inp.throttle > 0.12) inp.parkingBrake = false;
        }
        if (keys.has(kb.throttleDown) || keys.has('Minus')) {
          inp.throttle = Math.max(0, inp.throttle - 0.45 * dt);
        }

        const spaceHardBrake =
          (keys.has('Space') || keys.has(kb.parkingBrake)) &&
          stNow.onGround &&
          stNow.groundSpeedKt >= 0.4;

        if (spaceHardBrake) {
          // Instant hard brake on Spacebar: 100% immediate hydraulic brake pressure (30 -> 10 kt in ~4s)
          inp.brakes = 1.0;
        } else if (keys.has(kb.wheelBrakes)) {
          inp.brakes = Math.min(1, inp.brakes + dt * 8);
        } else {
          // Apply autobrake automatically on landing rollout or RTO when armed
          const ab = propsRef.current.autobrake;
          let autoBrakeTarget = 0;
          if (stNow.onGround && stNow.groundSpeedKt > 14 && inp.throttle < 0.2) {
            if (ab === 'rto' && stNow.groundSpeedKt > 60) autoBrakeTarget = 0.95;
            else if (calloutStateRef.current.autobrakeEngaged) {
              if (ab === '1') autoBrakeTarget = 0.35;
              else if (ab === '2') autoBrakeTarget = 0.55;
              else if (ab === '3') autoBrakeTarget = 0.78;
              else if (ab === 'max') autoBrakeTarget = 1.0;
            }
          } else if (stNow.groundSpeedKt <= 14 || inp.throttle > 0.35) {
            calloutStateRef.current.autobrakeEngaged = false;
          }
          if (autoBrakeTarget > 0) {
            inp.brakes = Math.min(autoBrakeTarget, inp.brakes + dt * 3);
          } else {
            inp.brakes = 0;
          }
        }
        inp.spoilers = false;
        // SHIFT Mach Boost: Concorde Hyper-Turbo OR Mach 1–2 Afterburner Boost on all fighters, supersonics & fast jets
        const shiftHeld = keys.has('ShiftLeft') || keys.has('ShiftRight');
        const activePhys = getAircraftPhysicsSpec(propsRef.current.aircraftId);
        const supportsShiftBoost =
          propsRef.current.aircraftId === 'concorde' || activePhys.mMax >= 0.65;
        inp.concordeTurbo =
          supportsShiftBoost &&
          !stNow.landingLocked &&
          !attachedJetwayRef.current &&
          (shiftHeld || concordeTouchTurboRef.current);
        // King Air 350 Exclusive Secret Turbo (+100 KT): armed with Ctrl + Alt + \, engaged with SHIFT ONLY on King Air
        stNow.kingAirTurboUnlocked = kingAirTurboUnlockedRef.current;
        inp.kingAirTurbo =
          propsRef.current.aircraftId === 'kingair350' &&
          kingAirTurboUnlockedRef.current &&
          !stNow.landingLocked &&
          !attachedJetwayRef.current &&
          shiftHeld;
      };

      const tick = () => {
        if (disposed) return;

        const nowMs = performance.now();
        const rawDt = Math.min(0.05, Math.max(0.001, (nowMs - lastTimeMs) / 1000));
        lastTimeMs = nowMs;

        fpsFrames++;
        fpsTimer += rawDt;
        if (fpsTimer >= 0.5) {
          currentFps = Math.round(fpsFrames / fpsTimer);
          fpsFrames = 0;
          fpsTimer = 0;
        }

        const p = propsRef.current;
        const st = flightStateRef.current;
        const inp = inputsRef.current;

        if (p.replayFrame) {
          st.lat = p.replayFrame.lat;
          st.lon = p.replayFrame.lon;
          st.altitudeMeters = p.replayFrame.altitudeMeters;
          st.headingRad = p.replayFrame.headingRad;
          st.pitchRad = p.replayFrame.pitchRad;
          st.rollRad = p.replayFrame.rollRad;
          st.iasKt = p.replayFrame.iasKt;
          st.flapsDeg = p.replayFrame.flapsDeg;
          st.gearDeploy = p.replayFrame.gearDeploy;
        } else if (!p.paused && !earthPreloadingRef.current && !crashedRef.current) {
          simElapsedSec += rawDt;

          // If player is a Passenger exploring the real cabin, WASD walks the cabin aisle while PassengerAutoCaptain flies the real aircraft!
          let effectiveAutopilot = p.autopilot;
          if (p.passengerAutoFly) {
            if (cameraCtrlRef.current.mode === 'cabin' && !cameraCtrlRef.current.cabinSeatedSeatId) {
              const keys = keysRef.current;
              let fwd = 0;
              let strafe = 0;
              if (keys.has('KeyW') || keys.has('ArrowUp')) fwd += 1;
              if (keys.has('KeyS') || keys.has('ArrowDown')) fwd -= 1;
              if (keys.has('KeyD') || keys.has('ArrowRight')) strafe += 1;
              if (keys.has('KeyA') || keys.has('ArrowLeft')) strafe -= 1;
              cameraCtrlRef.current.moveCabinAisle(fwd, strafe, rawDt);
            }

            const capUpdate = passengerCaptainRef.current.step(
              rawDt,
              st,
              inp,
              p.flightPlan,
              p.passengerDestinationAirport || null,
              passengerApRef.current,
              p.aircraftId
            );
            effectiveAutopilot = passengerApRef.current;
            aircraft.setCabinSeatbelt(capUpdate.seatbeltSignOn);
            p.onPassengerFlightUpdate?.(capUpdate);
          } else {
            pollInputs(rawDt);
          }

          if (p.groundOps.pushbackActive && st.onGround && st.groundSpeedKt < 15) {
            const pushSpeedMs = -2.2;
            const dx = Math.sin(st.headingRad) * pushSpeedMs * rawDt;
            const dz = -Math.cos(st.headingRad) * pushSpeedMs * rawDt;
            const nextCoord = localMetersToLatLon(dx, dz, st.lat, st.lon);
            st.lat = nextCoord.lat;
            st.lon = nextCoord.lon;
            st.headingRad = (st.headingRad - inp.yaw * 0.25 * rawDt + Math.PI * 2) % (Math.PI * 2);
          }

          if (p.groundOps.fuelTruckConnected && st.onGround && st.fuelKg < st.maxFuelKg) {
            st.fuelKg = Math.min(st.maxFuelKg, st.fuelKg + 420 * rawDt);
          }

          const terrainSample = world.sampleTerrainElevationAndWater(st.lat, st.lon);
          // Safe time-acceleration: Fast Mode uses single lightweight physics step (LESS PHYSICS)
          const effectiveSimRate = p.fastMode
            ? 1
            : !st.onGround && st.aglMeters > 150
            ? p.simRate
            : 1;

          for (let sub = 0; sub < effectiveSimRate; sub++) {
            const stepRes = physicsRef.current.step(
              st,
              inp,
              effectiveAutopilot,
              p.overhead,
              p.weather,
              p.flightPlan,
              terrainSample.elevationMeters,
              terrainSample.isWater,
              p.settings.crashDetectionEnabled && !p.passengerAutoFly,
              rawDt,
              p.aircraftId,
              p.payloadKg,
              Boolean(p.fastMode)
            );

            if (stepRes.touchdownEvent) {
              touchdownShakeRef.current = Math.min(
                1.0,
                Math.max(0.22, stepRes.touchdownEvent.touchdownFpm / 520)
              );
              if (p.autobrake !== 'off' && p.autobrake !== 'rto') {
                calloutStateRef.current.autobrakeEngaged = true;
              }
              audioRef.current.triggerTouchdownChirp(
                Math.min(1, stepRes.touchdownEvent.touchdownFpm / 450 + 0.35)
              );
              p.onLandingReport(stepRes.touchdownEvent);
              break;
            }

            if (stepRes.crashEvent) {
              crashedRef.current = true;
              aircraft.root.visible = false;
              const impactLocal = latLonToLocalMeters(
                st.lat,
                st.lon,
                world.originLat,
                world.originLon
              );
              _aircraftPos.set(impactLocal.x, st.altitudeMeters, impactLocal.z);
              crashFx.trigger(
                _aircraftPos,
                new THREE.Vector3(st.vx, st.vy, st.vz),
                st.groundElevationMeters,
                p.aircraftId,
                LIVERIES[p.liveryId] || LIVERIES['southeast-air']
              );
              audioRef.current.triggerCrashExplosion();
              audioRef.current.setCrashed(true);
              p.onCrashReport(stepRes.crashEvent);
              break;
            }
          }

          const latestWarnings = warningRef.current.evaluate(
            st,
            inp,
            p.autopilot,
            p.overhead,
            p.weather,
            p.settings.warningsEnabled,
            rawDt
          );
          latestWarningsRef.current = latestWarnings;
          const sig = latestWarnings.map((w) => w.code).join('|');
          if (sig !== lastWarningSigRef.current) {
            lastWarningSigRef.current = sig;
            p.onWarningsChange(latestWarnings);
          }

          const isCockpitCam =
            cameraCtrlRef.current.mode === 'cockpit' || cameraCtrlRef.current.mode === 'pilot-eye';
          audioRef.current.update(st, isCockpitCam, latestWarnings, rawDt, p.aircraftId);

          // Concorde Mach 2.0 Cinematic Sonic Boom (triggers ONCE upon crossing Mach 2.0; re-arms below Mach 1.85)
          if (p.aircraftId === 'concorde' && !st.onGround) {
            if (st.mach >= 2.0 && concordeBoomArmedRef.current) {
              concordeBoomArmedRef.current = false;
              audioRef.current.triggerSonicBoom();
              touchdownShakeRef.current = Math.max(touchdownShakeRef.current, 0.72);
              p.onSonicBoom?.();
            } else if (st.mach < 1.85) {
              concordeBoomArmedRef.current = true;
            }
          } else {
            concordeBoomArmedRef.current = true;
          }

          // V-Speed & GPWS Radio Altitude Voice Callouts
          const cs = calloutStateRef.current;
          if (st.onGround && st.groundSpeedKt < 30) {
            cs.called80 = false;
            cs.calledV1 = false;
            cs.calledVr = false;
            cs.calledPosRate = false;
            cs.lastAglCallout = 9999;
          } else if (st.onGround && inp.throttle > 0.55) {
            if (!cs.called80 && st.iasKt >= 80) {
              cs.called80 = true;
              speakCallout('80 knots');
            }
            if (!cs.calledV1 && st.iasKt >= st.v1Kt) {
              cs.calledV1 = true;
              speakCallout('V1');
            }
            if (!cs.calledVr && st.iasKt >= st.vRotateKt) {
              cs.calledVr = true;
              speakCallout('Rotate');
            }
          } else if (!st.onGround) {
            const aglFtNow = st.aglMeters * 3.28084;
            if (cs.calledVr && !cs.calledPosRate && st.verticalSpeedFpm > 350 && aglFtNow > 45) {
              cs.calledPosRate = true;
              speakCallout('Positive rate, gear up');
            }
            if (st.verticalSpeedFpm < -120 && aglFtNow < 600) {
              const thresholds: Array<[number, string]> = [
                [500, 'Five hundred'],
                [200, 'Two hundred'],
                [100, 'One hundred'],
                [50, 'Fifty'],
                [30, 'Thirty'],
                [20, 'Twenty'],
                [10, 'Ten, retard'],
              ];
              for (const [altThr, phrase] of thresholds) {
                if (aglFtNow <= altThr && cs.lastAglCallout > altThr) {
                  cs.lastAglCallout = altThr;
                  speakCallout(phrase);
                  break;
                }
              }
            }
          }
          cs.wasOnGround = st.onGround;
        }

        const local = latLonToLocalMeters(st.lat, st.lon, world.originLat, world.originLon);
        _aircraftPos.set(local.x, st.altitudeMeters, local.z);
        getAircraftQuaternion(st.headingRad, st.pitchRad, st.rollRad, _aircraftQuat);

        aircraft.root.position.copy(_aircraftPos);
        aircraft.root.quaternion.copy(_aircraftQuat);

        const isCockpit =
          cameraCtrlRef.current.mode === 'cockpit' || cameraCtrlRef.current.mode === 'pilot-eye';
        const isCabin = cameraCtrlRef.current.mode === 'cabin';
        if (!crashedRef.current) {
          aircraft.update(
            st,
            inp,
            simElapsedSec,
            p.paused ? 0 : rawDt,
            isCockpit,
            latestWarningsRef.current,
            p.autopilot,
            p.smokeEnabled,
            isCabin
          );
        }

        // Report active floor changes (e.g. walking up/down A380 Grand Staircase) & nearest window seat
        if (isCabin) {
          if (cameraCtrlRef.current.cabinDeck !== lastCabinDeckRef.current) {
            lastCabinDeckRef.current = cameraCtrlRef.current.cabinDeck;
            p.onCabinLayoutChange?.(aircraft.getCabinLayoutMeta(), cameraCtrlRef.current.cabinDeck);
          }
          if (p.onCabinSeatChange) {
            let nearSeatId: string | null = null;
            if (!cameraCtrlRef.current.cabinSeatedSeatId) {
              const cz = cameraCtrlRef.current.cabinLocalPos.z;
              const deck = cameraCtrlRef.current.cabinDeck;
              let bestDist = 1.4;
              for (const s of aircraft.cabinSeats) {
                if (s.deck !== deck || !s.isWindow) continue;
                const d = Math.abs(s.z - cz);
                if (d < bestDist) {
                  bestDist = d;
                  nearSeatId = s.id;
                }
              }
            }
            const sig = `${cameraCtrlRef.current.cabinSeatedSeatId || ''}|${nearSeatId || ''}`;
            if (sig !== lastCabinSeatReportRef.current) {
              lastCabinSeatReportRef.current = sig;
              p.onCabinSeatChange(cameraCtrlRef.current.cabinSeatedSeatId, nearSeatId);
            }
          }
        }

        const prevOrigLat = world.originLat;
        const prevOrigLon = world.originLon;
        world.update(
          st.lat,
          st.lon,
          _aircraftPos,
          p.weather,
          p.paused ? 0 : rawDt,
          st.headingRad,
          p.aircraftId
        );

        const syncedLocal = latLonToLocalMeters(st.lat, st.lon, world.originLat, world.originLon);
        if (prevOrigLat !== world.originLat || prevOrigLon !== world.originLon) {
          const shiftX = syncedLocal.x - _aircraftPos.x;
          const shiftZ = syncedLocal.z - _aircraftPos.z;
          crashFx.shiftOrigin(shiftX, shiftZ);
          smokeFx.shiftOrigin(shiftX, shiftZ);
          if (trainingCourse.isActive()) {
            trainingCourse.root.position.x += shiftX;
            trainingCourse.root.position.z += shiftZ;
          }
        }
        _aircraftPos.set(syncedLocal.x, st.altitudeMeters, syncedLocal.z);
        aircraft.root.position.copy(_aircraftPos);

        // Update 3D Aerial Ring & Obstacle Training Course
        if (trainingCourse.isActive() && !p.paused && !crashedRef.current) {
          const relX = _aircraftPos.x - trainingCourse.root.position.x;
          const relY = _aircraftPos.y - trainingCourse.root.position.y;
          const relZ = _aircraftPos.z - trainingCourse.root.position.z;
          const { telemetry: trTele, events: trEvents } = trainingCourse.update(
            relX,
            relY,
            relZ,
            rawDt * p.simRate
          );
          if (trEvents.ringPassed || trEvents.obstacleHit || trEvents.completed || trEvents.expired) {
            if (trEvents.ringPassed || trEvents.completed) {
              audioRef.current.triggerSwitchClick();
            }
            p.onTrainingEvent?.(trEvents);
            p.onTrainingUpdate?.(trTele);
          } else if (telemetryAccum + rawDt >= 0.065) {
            p.onTrainingUpdate?.(trTele);
          }
        }

        // Step real world-space volumetric billowing airshow smoke plumes (skipped in Fast Mode)
        if (!p.fastMode) {
          smokeFx.update(
            p.paused ? 0 : rawDt * p.simRate,
            _aircraftPos,
            _aircraftQuat,
            p.aircraftId,
            st,
            p.smokeEnabled && !crashedRef.current,
            p.weather,
            isCockpit || isCabin,
            container.clientHeight * renderer.getPixelRatio()
          );
        }

        // Real 3D Building & Mid-Air / Runway Other-Plane Hitbox Collision Detection
        if (
          !p.paused &&
          !p.replayFrame &&
          !p.passengerAutoFly &&
          !crashedRef.current &&
          p.settings.crashDetectionEnabled &&
          (p.settings.buildingCollisionsEnabled || p.settings.aircraftCollisionsEnabled) &&
          st.flightTimeSec > 2.0 &&
          st.groundSpeedKt > 18
        ) {
          const hit = world.checkWorldCollision(
            _aircraftPos,
            p.aircraftId,
            p.settings.buildingCollisionsEnabled,
            p.settings.aircraftCollisionsEnabled
          );
          if (hit) {
            crashedRef.current = true;
            aircraft.root.visible = false;
            crashFx.trigger(
              _aircraftPos,
              new THREE.Vector3(st.vx, st.vy, st.vz),
              st.groundElevationMeters,
              p.aircraftId,
              LIVERIES[p.liveryId] || LIVERIES['southeast-air']
            );
            audioRef.current.triggerCrashExplosion();
            audioRef.current.setCrashed(true);
            p.onCrashReport({
              crashed: true,
              timestamp: Date.now(),
              cause: hit.kind === 'aircraft' ? 'AIRCRAFT COLLISION' : '3D BUILDING COLLISION',
              details: `Aircraft impacted ${hit.label} at ${Math.round(st.iasKt)} kt.`,
              airspeedKt: st.iasKt,
              groundSpeedKt: st.groundSpeedKt,
              verticalSpeedFpm: st.verticalSpeedFpm,
              altitudeFt: st.altitudeMeters * 3.28084,
              aglFt: st.aglMeters * 3.28084,
              pitchDeg: (st.pitchRad * 180) / Math.PI,
              rollDeg: (st.rollRad * 180) / Math.PI,
              gForce: Math.max(4.5, Math.abs(st.gLoad) + 3.8),
              lat: st.lat,
              lon: st.lon,
              nearestAirportIcao: st.nearestAirportIcao,
            });
          }
        }

        if (crashedRef.current && crashFx.active) {
          const windRad = ((p.weather.windDirectionDeg + 180) * Math.PI) / 180;
          const windSpd = Math.max(2.5, p.weather.windSpeedKt * 0.5144);
          crashFx.update(
            p.paused ? 0 : rawDt,
            Math.sin(windRad) * windSpd,
            -Math.cos(windRad) * windSpd
          );

          // Dramatic cinematic orbit camera around the exploding/burning wreckage with impact shake
          const tCrash = crashFx.elapsedSec;
          const orbitAngle = st.headingRad + Math.PI * 0.72 + tCrash * 0.28;
          const orbitDist = (p.aircraftId === 'a380' ? 92 : p.aircraftId === 'concorde' ? 78 : 66) + Math.min(28, tCrash * 3.5);
          const orbitHeight = (p.aircraftId === 'a380' ? 30 : p.aircraftId === 'concorde' ? 25 : 22) + Math.min(14, tCrash * 1.6);
          const shakeAmp = tCrash < 0.95 ? (1 - tCrash / 0.95) * (1 - tCrash / 0.95) * 2.4 : 0;
          const sx = shakeAmp * Math.sin(tCrash * 67);
          const sy = shakeAmp * Math.cos(tCrash * 53);

          camera.position.set(
            crashFx.crashCenter.x + Math.sin(orbitAngle) * orbitDist + sx,
            Math.max(st.groundElevationMeters + 5, crashFx.crashCenter.y + orbitHeight + sy),
            crashFx.crashCenter.z + Math.cos(orbitAngle) * orbitDist
          );
          camera.lookAt(
            crashFx.crashCenter.x,
            crashFx.crashCenter.y + 4.5,
            crashFx.crashCenter.z
          );
        } else {
          const towerPos = world.getNearestTowerWorldPos(st.lat, st.lon);
          cameraCtrlRef.current.update(
            camera,
            _aircraftPos,
            _aircraftQuat,
            towerPos,
            st,
            st.groundElevationMeters,
            rawDt
          );

          // Brief tactile touchdown bump (skipped in Fast Mode)
          if (!p.fastMode && touchdownShakeRef.current > 0.01) {
            const amp = touchdownShakeRef.current * 0.42;
            camera.position.y += Math.sin(nowMs * 0.085) * amp;
            camera.position.x += Math.cos(nowMs * 0.065) * amp * 0.5;
            touchdownShakeRef.current = Math.max(0, touchdownShakeRef.current - rawDt * 2.8);
          }
        }

        // Synchronize full-screen Google Earth Photorealistic 3D Satellite camera 1:1 with Three.js (disabled in Fast Mode)
        if (
          !p.fastMode &&
          p.settings.terrainProvider === 'google-earth' &&
          googleEarthReadyRef.current &&
          googleEarthRef.current
        ) {
          // Calibrate real Google Earth ground surface elevation under the aircraft so tires sit flat on the runway
          const geCal = geGroundElevRef.current;
          const cellKey = `${st.lat.toFixed(3)},${st.lon.toFixed(3)}`;
          if (cellKey !== geCal.lastCellKey) {
            geCal.lastCellKey = cellKey;
            geCal.googleElevM = null;
            queryGoogleGroundElevation(st.lat, st.lon).then((elev) => {
              if (geGroundElevRef.current.lastCellKey === cellKey && elev !== null) {
                geGroundElevRef.current.googleElevM = elev;
              }
            });
          }

          const demSample = world.sampleTerrainElevationAndWater(st.lat, st.lon);
          const targetGeGroundM =
            geCal.googleElevM !== null
              ? geCal.googleElevM
              : demSample.hasData
              ? demSample.elevationMeters
              : st.groundElevationMeters;

          if (!geCal.initialized || Math.abs(targetGeGroundM - geCal.elevM) > 40) {
            geCal.elevM = targetGeGroundM;
            geCal.initialized = true;
          } else {
            geCal.elevM = THREE.MathUtils.damp(geCal.elevM, targetGeGroundM, st.onGround ? 14 : 6, rawDt);
          }

          const camGeo = localMetersToLatLon(
            camera.position.x,
            camera.position.z,
            world.originLat,
            world.originLon
          );
          // Match exact Three.js camera height above ground plane (ZERO artificial height offset!)
          const aglCamM = camera.position.y - st.groundElevationMeters;
          const camAltM = geCal.elevM + aglCamM;

          camera.getWorldDirection(_camDir);
          const horizLen = Math.max(1e-6, Math.hypot(_camDir.x, _camDir.z));
          const headingDeg = ((Math.atan2(_camDir.x, -_camDir.z) * 180) / Math.PI + 360) % 360;
          const pitchDeg = THREE.MathUtils.radToDeg(Math.atan2(_camDir.y, horizLen));
          // Match exact Three.js camera tilt (Map3D supports 0° nadir -> 90° horizon -> 180° zenith)
          const tiltDeg = THREE.MathUtils.clamp(90 + pitchDeg, 0.5, 178.0);
          // Lock focal range to exact Three.js camera-to-aircraft distance so mouse-drag orbit pivots identically to Esri!
          const distToAircraft = camera.position.distanceTo(_aircraftPos);
          const rangeM = isCockpit || isCabin ? 120 : Math.max(16, Math.min(800, distToAircraft));
          const tiltRad = THREE.MathUtils.degToRad(tiltDeg);
          const hdgRadCam = THREE.MathUtils.degToRad(headingDeg);
          const horizDist = rangeM * Math.sin(tiltRad);
          const vertDrop = rangeM * Math.cos(tiltRad);
          const centerGeo = localMetersToLatLon(
            Math.sin(hdgRadCam) * horizDist,
            -Math.cos(hdgRadCam) * horizDist,
            camGeo.lat,
            camGeo.lon
          );
          _camRight.set(1, 0, 0).applyQuaternion(camera.quaternion);
          _camUp.set(0, 1, 0).applyQuaternion(camera.quaternion);
          const rollDeg = THREE.MathUtils.clamp(
            THREE.MathUtils.radToDeg(Math.atan2(-_camRight.y, Math.max(0.05, Math.abs(_camUp.y)))),
            -85,
            85
          );
          googleEarthRef.current.syncCamera({
            centerLat: centerGeo.lat,
            centerLng: centerGeo.lon,
            centerAltM: camAltM - vertDrop,
            rangeM,
            headingDeg,
            tiltDeg,
            rollDeg,
            fovDeg: camera.fov,
          });
        }

        renderer.render(scene, camera);

        telemetryAccum += rawDt;
        if (telemetryAccum >= 0.065) {
          telemetryAccum = 0;
          p.onTelemetry({ ...st }, { ...inp }, currentFps);

          if (p.onNearbyGateChange && p.pilotFlightMode === 'passenger' && !p.passengerAutoFly) {
            const nearGate = world.findNearestAirportGate(st.lat, st.lon);
            const gateInfo: NearbyGateInfo | null =
              nearGate && st.onGround && nearGate.distanceM < 1200
                ? {
                    airportIcao: nearGate.airportIcao,
                    gateName: nearGate.gateName,
                    distanceM: Math.round(nearGate.distanceM),
                    canAttach: nearGate.distanceM <= 72 && st.groundSpeedKt <= 10,
                    attached: nearGate.attached,
                    gateLat: nearGate.gateLat,
                    gateLon: nearGate.gateLon,
                    gateHeadingDeg: nearGate.gateHeadingDeg,
                  }
                : null;
            const gateSig = gateInfo
              ? `${gateInfo.airportIcao}:${gateInfo.gateName}:${Math.round(gateInfo.distanceM / 4)}:${gateInfo.canAttach}:${gateInfo.attached}`
              : 'none';
            if (gateSig !== lastGateSigRef.current) {
              lastGateSigRef.current = gateSig;
              p.onNearbyGateChange(gateInfo);
            }
          } else if (p.onNearbyGateChange && lastGateSigRef.current !== 'none') {
            lastGateSigRef.current = 'none';
            p.onNearbyGateChange(null);
          }
        }

        if (isSoftwareGl) afterDraw(tick);
        else frameId = requestAnimationFrame(tick);
      };

      frameId = requestAnimationFrame(tick);

      return () => {
        disposed = true;
        cancelAnimationFrame(frameId);
        clearTimeout(frameId);
        window.removeEventListener('resize', handleResize);
        window.removeEventListener('pointermove', onPointerMove);
        window.removeEventListener('pointerup', onPointerUp);
        window.removeEventListener('keydown', onKeyDown);
        window.removeEventListener('keyup', onKeyUp);
        window.removeEventListener('blur', onWindowBlur);
        renderer.domElement.removeEventListener('pointerdown', onPointerDown);
        renderer.domElement.removeEventListener('wheel', onWheel);
        renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
        audioRef.current.dispose();
        crashFx.dispose();
        smokeFx.dispose();
        trainingCourse.dispose();
        aircraft.dispose();
        world.dispose();
        envRT?.dispose();
        renderer.dispose();
        if (renderer.domElement.parentNode === container) {
          container.removeChild(renderer.domElement);
        }
      };
    }, []);

    const isGoogleEarthSelected = !props.fastMode && props.settings.terrainProvider === 'google-earth';

    return (
      <>
        {!props.fastMode && (
          <GoogleEarth3DBackdrop
            ref={googleEarthRef}
            active={isGoogleEarthSelected}
            initialLat={flightStateRef.current.lat}
            initialLng={flightStateRef.current.lon}
            initialAltM={flightStateRef.current.altitudeMeters}
            initialHeadingDeg={((flightStateRef.current.headingRad * 180) / Math.PI + 360) % 360}
            onReadyChange={setGoogleEarthReady}
          />
        )}
        <div
          ref={mountRef}
          className="fixed inset-0 z-[1] w-full h-full cursor-grab active:cursor-grabbing"
          aria-label="ymAx flight 3D Viewport"
        />
        {!props.fastMode && earthPreloadSec > 0 && (
          <div className="fixed inset-0 z-[70] flex flex-col items-center justify-center bg-[#050b16]/95 backdrop-blur-md text-white px-6">
            <div className="w-full max-w-md rounded-2xl border border-sky-400/35 bg-[#0a1426]/95 p-7 text-center shadow-2xl space-y-4">
              <div className="text-xs font-mono uppercase tracking-[0.22em] text-sky-300">
                yMax Flight Simulator · World Streaming
              </div>
              <h2 className="text-2xl font-bold tracking-tight text-white">
                Loading Google Earth 3D
              </h2>
              <p className="text-xs text-slate-300">
                Preloading photorealistic 3D terrain, buildings &amp; airport scenery at{' '}
                {props.initialAirport.icao} — {props.initialAirport.name}
              </p>
              <div className="w-full h-2.5 rounded-full bg-white/10 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-sky-400 via-cyan-400 to-emerald-400 transition-[width] duration-100"
                  style={{ width: `${Math.min(100, Math.round(((10 - earthPreloadSec) / 10) * 100))}%` }}
                />
              </div>
              <div className="flex items-center justify-between text-xs font-mono text-slate-300">
                <span>{googleEarthReady ? 'Google Earth 3D Tiles Ready — Finalizing...' : 'Streaming Google Earth 3D Tiles...'}</span>
                <span className="text-sky-300 font-bold">{Math.ceil(earthPreloadSec)}s</span>
              </div>
            </div>
          </div>
        )}
      </>
    );
  }
);
