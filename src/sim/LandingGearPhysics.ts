import * as THREE from 'three';
import {
  AirportData,
  FlightState,
  RunwayData,
} from '../types/flight';
import {
  FEET_TO_METERS,
  METERS_TO_FEET,
  MS_TO_KNOTS,
  findNearestAirport,
  latLonToLocalMeters,
} from '../data/airports';

export interface RunwaySurfaceContact {
  airport: AirportData | null;
  runway: RunwayData | null;
  onRunway: boolean;
  onTaxiwayOrApron: boolean;
  inAirportPerimeter: boolean;
  surfaceElevationMeters: number;
  alignmentDeg: number;
  runwayRemainingMeters: number | null;
  activeRunwayIdent: string | null;
  crossTrackMeters: number;
}

export interface GearSuspensionResult {
  onGround: boolean;
  normalForceN: number;
  dragFrictionForceX: number;
  dragFrictionForceZ: number;
  gearCompression: number;
  noseGearCompression: number;
  leftGearCompression: number;
  rightGearCompression: number;
  hardImpactFpm: number;
  exceededStructuralLimit: boolean;
  crashReason: string | null;
}

/**
 * Evaluates exact geographic proximity to airport runways, taxiways, and terminal aprons.
 * Locks surface elevation to the surveyed airport elevation within the airport perimeter
 * so runways never float, dip underground, or conflict with DEM heightmap noise.
 */
export function evaluateRunwayCollision(
  lat: number,
  lon: number,
  headingRad: number,
  sampledTerrainElevationM: number
): RunwaySurfaceContact {
  const { airport, distanceNm } = findNearestAirport(lat, lon);
  if (distanceNm > 4.5) {
    return {
      airport: null,
      runway: null,
      onRunway: false,
      onTaxiwayOrApron: false,
      inAirportPerimeter: false,
      surfaceElevationMeters: sampledTerrainElevationM,
      alignmentDeg: 0,
      runwayRemainingMeters: null,
      activeRunwayIdent: null,
      crossTrackMeters: 9999,
    };
  }

  const airportElevM = airport.elevationFt * FEET_TO_METERS;
  const aircraftHdgDeg = ((headingRad * 180) / Math.PI + 360) % 360;

  let bestRunway: RunwayData | null = null;
  let onRunway = false;
  let onTaxiwayOrApron = false;
  let bestAlignDeg = 0;
  let runwayRemainingMeters: number | null = null;
  let activeRunwayIdent: string | null = null;
  let minCrossTrack = 9999;

  for (const rwy of airport.runways) {
    const local = latLonToLocalMeters(lat, lon, rwy.thresholdLat, rwy.thresholdLon);
    const rwyHdgRad = (rwy.headingDeg * Math.PI) / 180;
    const fx = Math.sin(rwyHdgRad);
    const fz = -Math.cos(rwyHdgRad);
    const rx = Math.cos(rwyHdgRad);
    const rz = Math.sin(rwyHdgRad);

    const alongM = local.x * fx + local.z * fz;
    const crossSignedM = local.x * rx + local.z * rz;
    const crossAbsM = Math.abs(crossSignedM);
    const lengthM = rwy.lengthFt * FEET_TO_METERS;
    const halfWidthM = (rwy.widthFt * FEET_TO_METERS) * 0.55;

    if (crossAbsM < minCrossTrack) {
      minCrossTrack = crossAbsM;
    }

    // Check inside paved runway rectangle (with generous blast pad & shoulder buffer)
    if (alongM >= -95 && alongM <= lengthM + 95 && crossAbsM <= halfWidthM + 14) {
      onRunway = true;
      bestRunway = rwy;
      activeRunwayIdent = rwy.ident;

      let diff = Math.abs(aircraftHdgDeg - rwy.headingDeg) % 360;
      if (diff > 180) diff = 360 - diff;
      const oppDiff = Math.abs(180 - diff);

      if (diff <= oppDiff) {
        bestAlignDeg = diff;
        runwayRemainingMeters = Math.max(0, lengthM - alongM);
      } else {
        bestAlignDeg = oppDiff;
        runwayRemainingMeters = Math.max(0, alongM);
      }
      break;
    }

    // Check parallel taxiway, connector taxiways, and terminal apron corridor beside primary runway
    if (
      alongM >= -160 &&
      alongM <= lengthM + 160 &&
      crossSignedM >= -halfWidthM - 60 &&
      crossSignedM <= halfWidthM + 480
    ) {
      onTaxiwayOrApron = true;
      activeRunwayIdent = rwy.ident;
    }
  }

  const inAirportPerimeter = onRunway || onTaxiwayOrApron || distanceNm < 1.45;
  const activeRunwayElevM =
    bestRunway?.thresholdElevationFt != null
      ? bestRunway.thresholdElevationFt * FEET_TO_METERS
      : airportElevM;

  // Within 2.2 NM of the airport reference point, smoothly blend to surveyed runway/airport datum
  let surfaceElevationMeters = sampledTerrainElevationM;
  if (onRunway) {
    surfaceElevationMeters = activeRunwayElevM;
  } else if (inAirportPerimeter || distanceNm < 1.55) {
    surfaceElevationMeters = activeRunwayElevM;
  } else if (distanceNm < 2.6) {
    const t = THREE.MathUtils.smoothstep(distanceNm, 1.55, 2.6);
    surfaceElevationMeters = THREE.MathUtils.lerp(activeRunwayElevM, sampledTerrainElevationM, t);
  }

  return {
    airport,
    runway: bestRunway,
    onRunway,
    onTaxiwayOrApron: onTaxiwayOrApron && !onRunway,
    inAirportPerimeter,
    surfaceElevationMeters,
    alignmentDeg: bestAlignDeg,
    runwayRemainingMeters,
    activeRunwayIdent,
    crossTrackMeters: minCrossTrack,
  };
}

/**
 * Multi-wheel oleo-pneumatic landing gear physics & crash impact discriminator.
 * Distinguishes normal runway/taxiway ops from off-airport crashes, gear-up belly scrapes,
 * excessive sink rate structural failures, and steep nose-down / wingtip strikes.
 */
export function computeLandingGearPhysics(
  state: FlightState,
  contact: RunwaySurfaceContact,
  gearHeightM: number,
  bellyHeightM: number,
  brakesInput: number,
  parkingBrake: boolean,
  rightWorld: THREE.Vector3,
  forceWorld: THREE.Vector3,
  wasAirborneSec: number,
  prevVy: number,
  dt: number,
  terrainFlatAndClear = true,
  straightTrackHeld = true
): GearSuspensionResult {
  const wheelClearanceM = state.gearDeploy > 0.5 ? gearHeightM : bellyHeightM;
  const gearBottomAltM = state.altitudeMeters - wheelClearanceM;
  const penetrationM = contact.surfaceElevationMeters - gearBottomAltM;

  // Liftoff cleanly as soon as wheels clear ground or net upward aerodynamic lift exceeds weight
  // When landingLocked is true after touchdown, the aircraft physically cannot take off again
  const liftingOff =
    !state.landingLocked && penetrationM <= 0.02 && forceWorld.y > 0 && state.vy >= 0.02;

  if (!state.landingLocked && (penetrationM < -0.01 || liftingOff)) {
    return {
      onGround: false,
      normalForceN: 0,
      dragFrictionForceX: 0,
      dragFrictionForceZ: 0,
      gearCompression: THREE.MathUtils.damp(state.gearCompression, 0, 8, dt),
      noseGearCompression: THREE.MathUtils.damp(state.noseGearCompression, 0, 8, dt),
      leftGearCompression: THREE.MathUtils.damp(state.leftGearCompression, 0, 8, dt),
      rightGearCompression: THREE.MathUtils.damp(state.rightGearCompression, 0, 8, dt),
      hardImpactFpm: 0,
      exceededStructuralLimit: false,
      crashReason: null,
    };
  }

  const impactFpm = Math.abs(Math.min(0, prevVy) * METERS_TO_FEET * 60);
  const groundSpeedKt = Math.hypot(state.vx, state.vz) * MS_TO_KNOTS;
  const pitchDeg = THREE.MathUtils.radToDeg(state.pitchRad);
  const rollDeg = THREE.MathUtils.radToDeg(state.rollRad);

  let exceededStructuralLimit = false;
  let crashReason: string | null = null;

  // Evaluate impact & surface safety when touching down from flight or rolling at high speed.
  // 1) Known airport runways/taxiways/aprons accept smooth, firm, and hard landings.
  // 2) Emergency landings on straight, unobstructed flat roads AND uncharted local airports
  //    not in the simulator's database are ACCEPTED when the touchdown is controlled, wings-level,
  //    on dry flat ground, and kept straight without hitting terrain obstacles!
  const atAirport = contact.onRunway || contact.onTaxiwayOrApron || contact.inAirportPerimeter;
  const isEmergencySurfaceValid = !state.overWater && terrainFlatAndClear && straightTrackHeld;

  if (wasAirborneSec > 1.8) {
    if (atAirport) {
      // Accept smooth, firm, AND hard landings anywhere at the airport; only vertical crashes / inverted impacts crash
      if (impactFpm > 4200) {
        exceededStructuralLimit = true;
        crashReason = `Vertical crash impact (-${Math.round(impactFpm)} FPM airframe failure)`;
      } else if (pitchDeg < -36) {
        exceededStructuralLimit = true;
        crashReason = `Steep nose-dive vertical crash (${pitchDeg.toFixed(1)}° pitch)`;
      } else if (Math.abs(rollDeg) > 58) {
        exceededStructuralLimit = true;
        crashReason = `Extreme inverted/wing-strike impact at ${Math.abs(rollDeg).toFixed(1)}° bank`;
      }
    } else if (state.overWater) {
      // Open water ditching: only ultra-gentle low-speed ditching survives; normal high-speed impact crashes
      if (impactFpm > 1100 || Math.abs(rollDeg) > 18 || pitchDeg < -12 || groundSpeedKt > 72) {
        exceededStructuralLimit = true;
        crashReason = `Water ditching impact (${Math.round(groundSpeedKt)} KT, -${Math.round(impactFpm)} FPM)`;
      }
    } else if (isEmergencySurfaceValid) {
      // Uncharted local airport OR straight clear emergency road landing!
      // Accept controlled touchdowns (gear down or gentle belly landing); crash only on hard slam, steep bank, or nose-dive.
      const gearDownOk = state.gearDeploy > 0.7;
      const maxAllowedFpm = gearDownOk ? 1250 : 620;
      if (impactFpm > maxAllowedFpm) {
        exceededStructuralLimit = true;
        crashReason = `Hard emergency touchdown impact (-${Math.round(impactFpm)} FPM)`;
      } else if (Math.abs(rollDeg) > 18) {
        exceededStructuralLimit = true;
        crashReason = `Wing strike during emergency landing (${Math.abs(rollDeg).toFixed(1)}° bank)`;
      } else if (pitchDeg < -12) {
        exceededStructuralLimit = true;
        crashReason = `Nose-first impact during emergency landing (${pitchDeg.toFixed(1)}° pitch)`;
      }
      // Otherwise: ACCEPTED! Straight road or uncharted local airport landing succeeds smoothly!
    } else {
      // Rough/uneven/obstructed terrain or swerving off-axis at speed
      if (impactFpm > 1200) {
        exceededStructuralLimit = true;
        crashReason = `Severe off-airport terrain impact (-${Math.round(impactFpm)} FPM)`;
      } else if (Math.abs(rollDeg) > 22) {
        exceededStructuralLimit = true;
        crashReason = `Wing ground strike at ${Math.abs(rollDeg).toFixed(1)}° bank angle`;
      } else if (pitchDeg < -14) {
        exceededStructuralLimit = true;
        crashReason = `Nose-first terrain crash (${pitchDeg.toFixed(1)}° pitch)`;
      } else if (groundSpeedKt > 75 && !terrainFlatAndClear) {
        exceededStructuralLimit = true;
        crashReason = `Obstacle / rough terrain collision at ${Math.round(groundSpeedKt)} KT`;
      }
    }
  } else if (!atAirport && !isEmergencySurfaceValid && groundSpeedKt > 98) {
    // High-speed excursion into rough obstructed terrain or deep water
    exceededStructuralLimit = true;
    crashReason = state.overWater
      ? 'Runway overrun into deep water at high speed'
      : 'High-speed collision with uneven/obstructed terrain';
  }

  // Oleo strut compression distributed across Nose, Left Main, and Right Main gear
  const baseComp = THREE.MathUtils.clamp(0.32 + penetrationM * 1.45, 0.12, 1.0);
  const noseLoad = THREE.MathUtils.clamp(baseComp - state.pitchRad * 1.6 + brakesInput * 0.18, 0, 1);
  const leftLoad = THREE.MathUtils.clamp(baseComp - state.rollRad * 1.2 + state.pitchRad * 0.4, 0, 1);
  const rightLoad = THREE.MathUtils.clamp(baseComp + state.rollRad * 1.2 + state.pitchRad * 0.4, 0, 1);

  let normalForceN = 0;
  let dragFrictionForceX = 0;
  let dragFrictionForceZ = 0;

  if (forceWorld.y < 0) {
    normalForceN = -forceWorld.y;
    forceWorld.y = 0;

    // Rolling resistance + instant hard Spacebar/wheel brakes + parking brake
    const baseRollingMu = contact.onRunway
      ? 0.015
      : contact.onTaxiwayOrApron
      ? 0.02
      : isEmergencySurfaceValid
      ? 0.024 // Smooth paved straight road or uncharted local strip
      : 0.085;
    // Calibrated so full hard brake (brakesInput = 1.0) decelerates ~5.0 kt/sec (30 -> 10 kt in ~4.0 sec)
    const brakeMu = state.landingLocked
      ? 0.74
      : brakesInput > 0.01
      ? Math.max(brakesInput * 0.255, parkingBrake ? 0.52 : 0)
      : parkingBrake
      ? 0.52
      : 0;
    const spoilerWeightBonus = 1 + state.spoilersDeploy * 0.25;
    const totalMu = (baseRollingMu + brakeMu) * spoilerWeightBonus;

    const horizSpeed = Math.hypot(state.vx, state.vz);
    if (horizSpeed > 0.12) {
      const maxStopForce = (state.totalMassKg * horizSpeed) / dt;
      const frictionN = Math.min(normalForceN * totalMu, maxStopForce);
      dragFrictionForceX = -(state.vx / horizSpeed) * frictionN;
      dragFrictionForceZ = -(state.vz / horizSpeed) * frictionN;
    }

    // Lateral tire cornering stiffness prevents sideways drifting on runway
    const lateralSpeed = state.vx * rightWorld.x + state.vz * rightWorld.z;
    const corneringDamp = Math.min(1, dt * 8.5);
    state.vx -= rightWorld.x * lateralSpeed * corneringDamp;
    state.vz -= rightWorld.z * lateralSpeed * corneringDamp;
  }

  return {
    onGround: true,
    normalForceN,
    dragFrictionForceX,
    dragFrictionForceZ,
    gearCompression: baseComp,
    noseGearCompression: noseLoad,
    leftGearCompression: leftLoad,
    rightGearCompression: rightLoad,
    hardImpactFpm: impactFpm,
    exceededStructuralLimit,
    crashReason,
  };
}
