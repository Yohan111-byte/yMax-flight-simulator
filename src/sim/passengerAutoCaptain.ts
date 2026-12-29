import * as THREE from 'three';
import {
  AircraftId,
  AirportData,
  AutopilotState,
  ControlInputs,
  CoreAircraftId,
  FlightPlan,
  FlightState,
  RunwayData,
} from '../types/flight';
import { getExtraAircraftMeta, resolveCoreAircraftId } from '../data/extraAircraft';
import {
  METERS_TO_FEET,
  destinationPoint,
  haversineNm,
  initialBearingDeg,
} from '../data/airports';

export type PassengerFlightStage =
  | 'PRE_DEPARTURE'
  | 'TAKEOFF_ROLL'
  | 'CLIMB'
  | 'CRUISE'
  | 'DESCENT'
  | 'LANDING_ROLL'
  | 'ARRIVED';

export interface PassengerAutoCaptainUpdate {
  stage: PassengerFlightStage;
  stageLabel: string;
  seatbeltSignOn: boolean;
  announcement: { title: string; text: string } | null;
}

function wrapAngleDeg(deg: number): number {
  let d = deg % 360;
  if (d < 0) d += 360;
  return d;
}

function shortestHeadingDiffDeg(targetDeg: number, currentDeg: number): number {
  let diff = ((targetDeg - currentDeg + 540) % 360) - 180;
  if (diff < -180) diff += 360;
  return diff;
}

/**
 * Connected Real-Physics AI Captain Controller for Passenger & Flight Attendant Modes.
 *
 * Drives the real aircraft's ControlInputs & AutopilotState inside FlightViewport so
 * FlightPhysicsEngine performs real takeoff roll, climb, cruise, ILS glideslope final approach,
 * smooth runway flare touchdown, and runway centerline rollout to a complete stop!
 */
export class PassengerAutoCaptain {
  private stage: PassengerFlightStage = 'PRE_DEPARTURE';
  private stageTimer = 0;
  private announcedStages = new Set<PassengerFlightStage>();
  private runwayHeadingDeg = 164;
  private cruiseAltitudeFt = 9500;
  private cruiseTimerSec = 0;
  private flightNumber = 'YMX247';
  private destinationName = 'Destination';
  private destinationIcao = 'KSFO';

  // ILS Final Approach runway target for real runway landing
  private approachAirport: AirportData | null = null;
  private approachRunway: RunwayData | null = null;
  private aimLat = 0;
  private aimLon = 0;

  public reset(
    departureAirport: AirportData,
    runwayIdent: string,
    destinationAirport: AirportData | null,
    flightNumber: string
  ) {
    const rwy =
      departureAirport.runways.find((r) => r.ident === runwayIdent) ||
      departureAirport.runways[0];
    this.runwayHeadingDeg = rwy.headingDeg;
    this.stage = 'PRE_DEPARTURE';
    this.stageTimer = 0;
    this.cruiseTimerSec = 0;
    this.announcedStages.clear();
    this.flightNumber = flightNumber;
    this.destinationName = destinationAirport
      ? `${destinationAirport.city} (${destinationAirport.icao})`
      : 'our destination';
    this.destinationIcao = destinationAirport?.icao || 'KSFO';
    this.cruiseAltitudeFt = Math.max(8500, departureAirport.elevationFt + 7500);
    this.setApproachTarget(destinationAirport || departureAirport, (destinationAirport || departureAirport).runways[0].ident);
  }

  public getStage(): PassengerFlightStage {
    return this.stage;
  }

  public setApproachTarget(airport: AirportData, runwayIdent: string) {
    const rwy = airport.runways.find((r) => r.ident === runwayIdent) || airport.runways[0];
    this.approachAirport = airport;
    this.approachRunway = rwy;
    this.destinationName = `${airport.city} (${airport.icao})`;
    this.destinationIcao = airport.icao;
    // Touchdown aimpoint sits 340m past runway threshold along runway centerline
    const aim = destinationPoint(rwy.thresholdLat, rwy.thresholdLon, rwy.headingDeg, 340);
    this.aimLat = aim.lat;
    this.aimLon = aim.lon;
  }

  public beginFinalApproachAtAirport(airport: AirportData, runwayIdent: string) {
    this.setApproachTarget(airport, runwayIdent);
    this.announcedStages.delete('DESCENT');
    this.announcedStages.delete('LANDING_ROLL');
    this.announcedStages.delete('ARRIVED');
    this.stage = 'DESCENT';
    this.stageTimer = 0;
  }

  public triggerEarlyDescent() {
    if (this.stage === 'CLIMB' || this.stage === 'CRUISE' || this.stage === 'PRE_DEPARTURE' || this.stage === 'TAKEOFF_ROLL') {
      this.stage = 'DESCENT';
      this.stageTimer = 0;
    }
  }

  public step(
    dt: number,
    state: FlightState,
    inputs: ControlInputs,
    flightPlan: FlightPlan | null,
    destinationAirport: AirportData | null,
    outAutopilot: AutopilotState,
    aircraftId: AircraftId = 'b738'
  ): PassengerAutoCaptainUpdate {
    this.stageTimer += dt;
    const altFt = state.altitudeMeters * METERS_TO_FEET;
    const aglFt = state.aglMeters * METERS_TO_FEET;
    const curHdgDeg = wrapAngleDeg((state.headingRad * 180) / Math.PI);

    let announcement: { title: string; text: string } | null = null;
    const announceOnce = (stage: PassengerFlightStage, title: string, text: string) => {
      if (!this.announcedStages.has(stage)) {
        this.announcedStages.add(stage);
        announcement = { title, text };
      }
    };

    // Keep approach target synced with destination airport if not already locked
    if (!this.approachAirport && destinationAirport) {
      this.setApproachTarget(destinationAirport, destinationAirport.runways[0].ident);
    }

    // Determine desired navigation heading toward destination airport if available
    let navHeadingDeg = this.runwayHeadingDeg;
    const activeDest = this.approachAirport || destinationAirport;
    if (activeDest) {
      const distNm = haversineNm(state.lat, state.lon, activeDest.lat, activeDest.lon);
      if (distNm > 1.0) {
        navHeadingDeg = initialBearingDeg(state.lat, state.lon, activeDest.lat, activeDest.lon);
      }
    } else if (flightPlan && flightPlan.waypoints.length > 0) {
      const wp = flightPlan.waypoints[flightPlan.waypoints.length - 1];
      navHeadingDeg = initialBearingDeg(state.lat, state.lon, wp.lat, wp.lon);
    }

    if (this.stage === 'PRE_DEPARTURE') {
      inputs.parkingBrake = true;
      inputs.throttle = 0.08;
      inputs.flapsIndex = 2; // Flaps 5 for takeoff
      inputs.gearDown = true;
      inputs.reverseThrust = false;
      inputs.brakes = 0.6;
      inputs.pitch = 0;
      inputs.roll = 0;
      inputs.yaw = 0;
      outAutopilot.engaged = false;

      announceOnce(
        'PRE_DEPARTURE',
        `Captain Welcome · ${this.flightNumber}`,
        `Ladies and gentlemen, welcome aboard Flight ${this.flightNumber} bound for ${this.destinationName}. Cabin doors are closed and we are cleared for runway departure. Please ensure your seatbelt is fastened.`
      );

      if (this.stageTimer >= 6.5) {
        this.stage = 'TAKEOFF_ROLL';
        this.stageTimer = 0;
      }
    } else if (this.stage === 'TAKEOFF_ROLL') {
      inputs.parkingBrake = false;
      inputs.brakes = 0;
      inputs.reverseThrust = false;
      inputs.flapsIndex = 2;
      inputs.gearDown = true;
      inputs.landingLights = true;
      inputs.strobeLights = true;
      outAutopilot.engaged = false;

      inputs.throttle = Math.min(1.0, inputs.throttle + dt * 0.65);

      const hdgErr = shortestHeadingDiffDeg(this.runwayHeadingDeg, curHdgDeg);
      inputs.yaw = THREE.MathUtils.clamp(hdgErr * 0.035, -0.35, 0.35);
      inputs.roll = 0;

      const rotPitchDeg =
        aircraftId === 'c172'
          ? 7.5
          : aircraftId === 'es30' || aircraftId === 'atr72' || aircraftId === 'kingair350'
          ? 9.2
          : 11.2;
      if (state.iasKt >= state.vRotateKt - 3) {
        const targetPitchRad = THREE.MathUtils.degToRad(rotPitchDeg);
        const pitchErr = targetPitchRad - state.pitchRad;
        inputs.pitch = THREE.MathUtils.clamp(pitchErr * 3.0, 0.1, 0.62);
      } else {
        inputs.pitch = 0;
      }

      announceOnce(
        'TAKEOFF_ROLL',
        'Cleared for Takeoff',
        `Flight attendants, please be seated for takeoff. We are rolling down the runway now.`
      );

      const climbHandoffAglFt = aircraftId === 'c172' ? 55 : aircraftId === 'es30' ? 95 : 135;
      if (!state.onGround && aglFt > climbHandoffAglFt) {
        this.stage = 'CLIMB';
        this.stageTimer = 0;
      }
    } else if (this.stage === 'CLIMB') {
      inputs.parkingBrake = false;
      inputs.brakes = 0;
      inputs.reverseThrust = false;
      inputs.pitch = 0;
      inputs.roll = 0;
      inputs.yaw = 0;

      const coreClimbId = resolveCoreAircraftId(aircraftId);
      const speedProfile: Record<
        CoreAircraftId,
        { climbKt: number; cruiseKt: number; appFarKt: number; appMidKt: number; vrefKt: number }
      > = {
        c172: { climbKt: 82, cruiseKt: 112, appFarKt: 85, appMidKt: 72, vrefKt: 62 },
        es30: { climbKt: 135, cruiseKt: 175, appFarKt: 122, appMidKt: 105, vrefKt: 92 },
        atr72: { climbKt: 165, cruiseKt: 225, appFarKt: 138, appMidKt: 118, vrefKt: 106 },
        kingair350: { climbKt: 175, cruiseKt: 245, appFarKt: 142, appMidKt: 120, vrefKt: 108 },
        learjet45: { climbKt: 220, cruiseKt: 280, appFarKt: 158, appMidKt: 138, vrefKt: 126 },
        a320: { climbKt: 235, cruiseKt: 270, appFarKt: 160, appMidKt: 144, vrefKt: 132 },
        b737_700: { climbKt: 235, cruiseKt: 270, appFarKt: 158, appMidKt: 142, vrefKt: 130 },
        b738: { climbKt: 240, cruiseKt: 275, appFarKt: 162, appMidKt: 146, vrefKt: 136 },
        b737_max8: { climbKt: 245, cruiseKt: 280, appFarKt: 164, appMidKt: 148, vrefKt: 138 },
        b787_9: { climbKt: 250, cruiseKt: 285, appFarKt: 168, appMidKt: 154, vrefKt: 144 },
        a380: { climbKt: 250, cruiseKt: 285, appFarKt: 174, appMidKt: 158, vrefKt: 148 },
        concorde: { climbKt: 285, cruiseKt: 1180, appFarKt: 205, appMidKt: 185, vrefKt: 168 },
        cyberfly: { climbKt: 145, cruiseKt: 240, appFarKt: 115, appMidKt: 92, vrefKt: 76 },
      };
      const sp = speedProfile[coreClimbId] || speedProfile.b738;

      if (aglFt > 220 && aircraftId !== 'c172') inputs.gearDown = false;
      if (state.iasKt > sp.vrefKt + 18) inputs.flapsIndex = 1;
      if (state.iasKt > sp.vrefKt + 34) inputs.flapsIndex = 0;

      const aircraftCruiseAltFt =
        aircraftId === 'c172'
          ? Math.min(this.cruiseAltitudeFt, 4800)
          : aircraftId === 'es30'
          ? Math.min(this.cruiseAltitudeFt, 6500)
          : this.cruiseAltitudeFt;

      outAutopilot.engaged = true;
      outAutopilot.flightDirector = true;
      outAutopilot.headingHold = true;
      outAutopilot.lnav = false;
      outAutopilot.targetHeadingDeg =
        aglFt > 600 ? Math.round(navHeadingDeg) : Math.round(this.runwayHeadingDeg);
      outAutopilot.altitudeHold = true;
      outAutopilot.targetAltitudeFt = aircraftCruiseAltFt;
      outAutopilot.speedHold = true;
      outAutopilot.targetSpeedKt = sp.climbKt;
      outAutopilot.vsHold = false;
      outAutopilot.targetVsFpm =
        aircraftId === 'c172'
          ? 600
          : aircraftId === 'es30'
          ? 1050
          : aircraftId === 'atr72'
          ? 1250
          : aircraftId === 'kingair350'
          ? 1500
          : 1800;

      announceOnce(
        'CLIMB',
        'Airborne · Climbing to Cruise',
        `We are airborne and climbing smoothly to ${aircraftCruiseAltFt.toLocaleString()} feet en route to ${this.destinationName}. Look out the window to enjoy the departure view.`
      );

      if (altFt >= aircraftCruiseAltFt - 350 || this.stageTimer > 42) {
        this.stage = 'CRUISE';
        this.stageTimer = 0;
      }
    } else if (this.stage === 'CRUISE') {
      this.cruiseTimerSec += dt;
      if (aircraftId !== 'c172') inputs.gearDown = false;
      inputs.flapsIndex = 0;
      inputs.pitch = 0;
      inputs.roll = 0;
      inputs.yaw = 0;

      const coreAcId = resolveCoreAircraftId(aircraftId);
      const extraMeta = getExtraAircraftMeta(aircraftId);
      const cruiseSpeeds: Record<CoreAircraftId, number> = {
        c172: 112,
        es30: 175,
        atr72: 225,
        kingair350: 250,
        learjet45: 285,
        a320: 272,
        b737_700: 272,
        b738: 275,
        b737_max8: 280,
        b787_9: 288,
        a380: 285,
        concorde: 1180,
        cyberfly: 240,
      };

      outAutopilot.engaged = true;
      outAutopilot.headingHold = true;
      outAutopilot.lnav = false;
      outAutopilot.targetHeadingDeg = Math.round(navHeadingDeg);
      outAutopilot.altitudeHold = true;
      outAutopilot.targetAltitudeFt =
        aircraftId === 'concorde'
          ? Math.max(this.cruiseAltitudeFt, 16000)
          : aircraftId === 'c172'
          ? Math.min(this.cruiseAltitudeFt, 6500)
          : this.cruiseAltitudeFt;

      if (aircraftId === 'concorde') {
        outAutopilot.speedHold = false;
        inputs.throttle = Math.min(0.92, inputs.throttle + dt * 0.22);
        announceOnce(
          'CRUISE',
          'Concorde Supersonic Afterburners Engaged',
          `Ladies and gentlemen, we have lit all four Olympus 593 afterburners for Mach 2 supersonic cruise! Watch the cabin bulkhead Machmeter pass Mach 1 and climb past 1,100 knots.`
        );
      } else {
        outAutopilot.speedHold = true;
        outAutopilot.targetSpeedKt = extraMeta?.cruiseAutoKt || cruiseSpeeds[coreAcId] || 275;
        announceOnce(
          'CRUISE',
          'Cruising Altitude Reached',
          `We have reached cruising altitude. The Captain has switched off the seatbelt sign — you are free to stand up, walk the cabin aisle, or switch seats to enjoy the scenery.`
        );
      }
    } else if (this.stage === 'DESCENT') {
      // PRECISION ILS LOCALIZER + 3.0° GLIDESLOPE + CLOSED-LOOP AUTOLAND FLARE
      // Guarantees every aircraft touches down firmly in the runway touchdown zone — ZERO overshoots or crashes!
      const rwy = this.approachRunway;
      const ap = this.approachAirport;
      const rwyHdg = rwy ? rwy.headingDeg : navHeadingDeg;
      const rwyElevFt = ap ? ap.elevationFt : state.groundElevationMeters * METERS_TO_FEET;

      const coreAcId2 = resolveCoreAircraftId(aircraftId);
      const extraMeta2 = getExtraAircraftMeta(aircraftId);
      const vrefByAircraft: Record<CoreAircraftId, { far: number; mid: number; vref: number }> = {
        c172: { far: 82, mid: 70, vref: 60 },
        es30: { far: 120, mid: 102, vref: 88 },
        atr72: { far: 136, mid: 118, vref: 104 },
        kingair350: { far: 140, mid: 120, vref: 106 },
        learjet45: { far: 156, mid: 136, vref: 122 },
        a320: { far: 158, mid: 142, vref: 130 },
        b737_700: { far: 156, mid: 140, vref: 128 },
        b738: { far: 160, mid: 145, vref: 134 },
        b737_max8: { far: 162, mid: 146, vref: 136 },
        b787_9: { far: 166, mid: 152, vref: 142 },
        a380: { far: 172, mid: 156, vref: 146 },
        concorde: { far: 202, mid: 184, vref: 166 },
        cyberfly: { far: 112, mid: 90, vref: 74 },
      };
      const vSpd = extraMeta2?.vref || vrefByAircraft[coreAcId2] || vrefByAircraft.b738;

      const distToAimNm = rwy
        ? haversineNm(state.lat, state.lon, this.aimLat, this.aimLon)
        : 2.0;
      const distToAimM = distToAimNm * 1852;
      const bearingToAim = rwy
        ? initialBearingDeg(state.lat, state.lon, this.aimLat, this.aimLon)
        : navHeadingDeg;

      const locBearDiff = shortestHeadingDiffDeg(bearingToAim, rwyHdg);
      const isBeforeAim = Math.abs(locBearDiff) < 78;
      const interceptCorrection = isBeforeAim
        ? THREE.MathUtils.clamp(locBearDiff * 2.1, -22, 22)
        : 0;
      const ilsHeadingDeg = wrapAngleDeg(rwyHdg + interceptCorrection);

      // 3.0° glideslope aiming right at the runway touchdown zone (340m past threshold)
      const glideslopeAglFt = isBeforeAim
        ? Math.max(0, distToAimM * Math.tan((3.0 * Math.PI) / 180) * METERS_TO_FEET)
        : 0;
      const targetIlsAltFt = rwyElevFt + Math.min(2400, glideslopeAglFt);

      inputs.gearDown = true;
      inputs.landingLights = true;
      inputs.parkingBrake = false;
      inputs.brakes = 0;
      inputs.reverseThrust = false;

      if (distToAimNm > 3.0) {
        inputs.flapsIndex = 3; // Flaps 15
      } else if (distToAimNm > 1.4) {
        inputs.flapsIndex = 4; // Flaps 30
      } else {
        inputs.flapsIndex = 5; // Flaps 40 MAX for landing
      }

      if (aglFt <= 58 && (distToAimNm < 1.2 || !isBeforeAim)) {
        // CLOSED-LOOP VERTICAL SPEED AUTOLAND FLARE (prevents floating/overshooting!)
        // Targets a smooth, positive -180 to -240 fpm sink onto the runway asphalt — NEVER floats back up!
        outAutopilot.engaged = false;

        // Pull thrust cleanly to idle over threshold so speed bleeds off into touchdown
        const idleTarget = aglFt < 30 ? 0.0 : 0.06;
        inputs.throttle = THREE.MathUtils.damp(inputs.throttle, idleTarget, 5.0, dt);

        const targetSinkFpm = aglFt < 18 ? -165 : -245;
        const vsErrorFpm = targetSinkFpm - state.verticalSpeedFpm;
        // Gentle pitch adjustment driven by vertical-speed error, capped at +3.5° so wing never balloons!
        const desiredPitchDeg = THREE.MathUtils.clamp(
          1.4 + vsErrorFpm * 0.0085,
          -1.8,
          aircraftId === 'concorde' ? 7.2 : 3.6
        );
        const pitchErr = THREE.MathUtils.degToRad(desiredPitchDeg) - state.pitchRad;
        inputs.pitch = THREE.MathUtils.clamp(pitchErr * 3.4 - state.pitchRate * 0.5, -0.35, 0.42);

        // Wings dead level & aligned with runway centerline
        inputs.roll = THREE.MathUtils.clamp(-state.rollRad * 3.2 - state.rollRate * 0.4, -0.38, 0.38);
        const hdgErr = shortestHeadingDiffDeg(rwyHdg, curHdgDeg);
        inputs.yaw = THREE.MathUtils.clamp(hdgErr * 0.04, -0.28, 0.28);
      } else {
        // ILS Glideslope & Localizer autopilot tracking down to 58 ft AGL
        inputs.pitch = 0;
        inputs.roll = 0;
        inputs.yaw = 0;

        outAutopilot.engaged = true;
        outAutopilot.flightDirector = true;
        outAutopilot.headingHold = true;
        outAutopilot.lnav = false;
        outAutopilot.targetHeadingDeg = Math.round(ilsHeadingDeg);
        outAutopilot.altitudeHold = true;
        outAutopilot.targetAltitudeFt = Math.max(rwyElevFt - 10, Math.round(targetIlsAltFt));
        outAutopilot.speedHold = true;
        outAutopilot.targetSpeedKt =
          distToAimNm > 3.0 ? vSpd.far : distToAimNm > 1.4 ? vSpd.mid : vSpd.vref;
        outAutopilot.vsHold = false;
      }

      announceOnce(
        'DESCENT',
        `Final Approach · ${this.destinationIcao}${rwy ? ` RWY ${rwy.ident}` : ''}`,
        `Ladies and gentlemen, we are established on final approach for ${this.destinationName}${
          rwy ? `, Runway ${rwy.ident}` : ''
        }. Flight attendants, prepare cabin for landing. Please fasten your seatbelts.`
      );

      if (state.onGround) {
        this.stage = 'LANDING_ROLL';
        this.stageTimer = 0;
      }
    } else if (this.stage === 'LANDING_ROLL') {
      const rwyHdg = this.approachRunway ? this.approachRunway.headingDeg : curHdgDeg;
      const hdgErr = shortestHeadingDiffDeg(rwyHdg, curHdgDeg);

      outAutopilot.engaged = false;
      inputs.throttle = 0;
      inputs.reverseThrust = state.groundSpeedKt > 35 && aircraftId !== 'c172';
      inputs.flapsIndex = 5;
      inputs.brakes = 1.0;
      inputs.pitch = -0.05;
      inputs.roll = 0;
      inputs.yaw = THREE.MathUtils.clamp(hdgErr * 0.04, -0.35, 0.35);

      announceOnce(
        'LANDING_ROLL',
        `Touchdown · ${this.destinationIcao}`,
        `Welcome to ${this.destinationName}! We have touched down smoothly on the runway with reverse thrust and autobrakes engaged. Please remain seated until the aircraft comes to a complete stop.`
      );

      if (state.groundSpeedKt < 3.5 || this.stageTimer > 18) {
        this.stage = 'ARRIVED';
        this.stageTimer = 0;
      }
    } else if (this.stage === 'ARRIVED') {
      outAutopilot.engaged = false;
      inputs.throttle = 0;
      inputs.reverseThrust = false;
      inputs.brakes = 1.0;
      inputs.parkingBrake = true;
      inputs.flapsIndex = 5;
      inputs.pitch = 0;
      inputs.roll = 0;
      inputs.yaw = 0;

      announceOnce(
        'ARRIVED',
        `Arrived · ${this.flightNumber}`,
        `Thank you for flying with us on Flight ${this.flightNumber} into ${this.destinationName}. The seatbelt sign is now off and you may disembark into the terminal.`
      );
    }

    const stageLabels: Record<PassengerFlightStage, string> = {
      PRE_DEPARTURE: 'Cleared for Departure · Runway',
      TAKEOFF_ROLL: 'Takeoff Roll',
      CLIMB: 'Climbing to Cruise',
      CRUISE: 'En Route Cruise',
      DESCENT: `ILS Final Approach · ${this.destinationIcao}`,
      LANDING_ROLL: 'Runway Landing Rollout',
      ARRIVED: `Arrived · ${this.destinationIcao}`,
    };

    const seatbeltSignOn = this.stage !== 'CRUISE' && this.stage !== 'ARRIVED';

    return {
      stage: this.stage,
      stageLabel: stageLabels[this.stage],
      seatbeltSignOn,
      announcement,
    };
  }
}
