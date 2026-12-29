import {
  ActiveWarning,
  AutopilotState,
  ControlInputs,
  FlightState,
  OverheadSystemsState,
  WeatherState,
} from '../types/flight';
import { METERS_TO_FEET } from '../data/airports';

export class WarningSystem {
  private prevApEngaged = false;
  private apDisconnectTimer = 0;
  private peakClimbAglFt = 0;

  public reset() {
    this.prevApEngaged = false;
    this.apDisconnectTimer = 0;
    this.peakClimbAglFt = 0;
  }

  public evaluate(
    state: FlightState,
    inputs: ControlInputs,
    autopilot: AutopilotState,
    overhead: OverheadSystemsState,
    weather: WeatherState,
    warningsEnabled: boolean,
    dt: number
  ): ActiveWarning[] {
    if (!warningsEnabled) return [];

    const warnings: ActiveWarning[] = [];
    const aglFt = state.aglMeters * METERS_TO_FEET;
    const vsFpm = state.verticalSpeedFpm;

    if (state.onGround) {
      this.peakClimbAglFt = 0;
    } else if (aglFt > this.peakClimbAglFt) {
      this.peakClimbAglFt = aglFt;
    }

    // Track Autopilot disconnect event alert (flashes for 4.5 seconds)
    if (this.prevApEngaged && !autopilot.engaged) {
      this.apDisconnectTimer = 4.5;
    }
    this.prevApEngaged = autopilot.engaged;
    if (this.apDisconnectTimer > 0) {
      this.apDisconnectTimer = Math.max(0, this.apDisconnectTimer - dt);
    }

    // 1. STALL WARNING (Stick Shaker)
    if (state.stalling) {
      warnings.push({
        code: 'STALL',
        label: 'STALL — STICK SHAKER',
        severity: 'critical',
        auralCallout: 'Stall! Pull down nose, apply TOGA thrust',
      });
    }

    // 2. GPWS MODE 1 / 2: PULL UP & TERRAIN
    if (!state.onGround) {
      if (
        (aglFt < 1100 && vsFpm < -2600) ||
        (aglFt < 450 && vsFpm < -1650)
      ) {
        warnings.push({
          code: 'PULL UP',
          label: 'PULL UP — GPWS TERRAIN',
          severity: 'critical',
          auralCallout: 'Whoop Whoop! Pull Up!',
        });
      } else if (aglFt < 850 && vsFpm < -1450 && state.gearDeploy < 0.5) {
        warnings.push({
          code: 'TERRAIN',
          label: 'TERRAIN — CLOSURE RATE',
          severity: 'critical',
          auralCallout: 'Terrain! Terrain!',
        });
      } else if (aglFt < 320 && state.iasKt > 195 && state.gearDeploy < 0.5) {
        warnings.push({
          code: 'TOO LOW TERRAIN',
          label: 'TOO LOW TERRAIN',
          severity: 'critical',
          auralCallout: 'Too Low, Terrain!',
        });
      }

      // 3. GPWS MODE 1: SINK RATE
      if (aglFt < 1800 && vsFpm < -1350 && !warnings.some((w) => w.code === 'PULL UP')) {
        warnings.push({
          code: 'SINK RATE',
          label: 'SINK RATE',
          severity: 'caution',
          auralCallout: 'Sink Rate!',
        });
      }

      // 4. GPWS MODE 3: DON'T SINK (altitude loss immediately after takeoff climb)
      if (
        this.peakClimbAglFt > 40 &&
        this.peakClimbAglFt < 750 &&
        aglFt < 650 &&
        vsFpm < -350 &&
        state.gearDeploy < 0.5
      ) {
        warnings.push({
          code: 'DONT SINK',
          label: "DON'T SINK",
          severity: 'caution',
          auralCallout: "Don't Sink!",
        });
      }

      // 5. GPWS MODE 4: TOO LOW GEAR (GEAR NOT DOWN on approach)
      if (aglFt < 480 && state.iasKt < 185 && vsFpm < -200 && state.gearDeploy < 0.85) {
        warnings.push({
          code: 'TOO LOW GEAR',
          label: 'GEAR NOT DOWN',
          severity: 'critical',
          auralCallout: 'Too Low, Gear!',
        });
      }
    }

    // 6. OVERSPEED (VMO 345 KT / MMO 0.82)
    if (state.overspeed) {
      warnings.push({
        code: 'OVERSPEED',
        label: 'OVERSPEED — VMO / MMO',
        severity: 'critical',
        auralCallout: 'Overspeed clacker',
      });
    }

    // 7. TAKEOFF CONFIGURATION WARNING (On ground, high throttle, flaps 0 or spoilers or parking brake)
    if (state.takeoffConfigWarning) {
      warnings.push({
        code: 'TAKEOFF CONFIG',
        label:
          inputs.parkingBrake
            ? 'TAKEOFF CONFIG — PARKING BRAKE SET'
            : inputs.spoilers
            ? 'TAKEOFF CONFIG — SPEEDBRAKE ARMED'
            : 'TAKEOFF CONFIG — SET FLAPS 1-15°',
        severity: 'critical',
        auralCallout: 'Takeoff Config WarningHorn',
      });
    }

    // 8. WINDSHEAR
    if (!state.onGround && aglFt < 1400 && weather.turbulence > 0.68 && weather.windSpeedKt > 24) {
      warnings.push({
        code: 'WINDSHEAR',
        label: 'WINDSHEAR AHEAD',
        severity: 'critical',
        auralCallout: 'Windshear! Windshear!',
      });
    }

    // 9. ENGINE FAILURE / SHUTDOWN
    if (!overhead.engine1Running || !overhead.engine2Running || state.fuelKg <= 0) {
      warnings.push({
        code: 'ENGINE FAILURE',
        label:
          !overhead.engine1Running && !overhead.engine2Running
            ? 'DUAL ENGINE FLAMEOUT'
            : !overhead.engine1Running
            ? 'ENG 1 SHUTDOWN / FAIL'
            : 'ENG 2 SHUTDOWN / FAIL',
        severity: 'critical',
        auralCallout: 'Engine Failure Master Warning',
      });
    }

    // 10. HYDRAULIC WARNING
    if (state.hydPressurePsiA < 1800 || state.hydPressurePsiB < 1800) {
      warnings.push({
        code: 'HYDRAULIC LOW',
        label: 'HYDRAULIC SYS A/B LOW PRESS',
        severity: 'caution',
        auralCallout: 'Master Caution — Hydraulics',
      });
    }

    // 11. LOW FUEL
    if (state.fuelKg / state.maxFuelKg < 0.1) {
      warnings.push({
        code: 'LOW FUEL',
        label: 'LOW FUEL RESERVE (<10%)',
        severity: 'caution',
        auralCallout: 'Master Caution — Fuel',
      });
    }

    // 12. AUTOPILOT DISCONNECT
    if (this.apDisconnectTimer > 0) {
      warnings.push({
        code: 'AP DISCONNECT',
        label: 'AUTOPILOT DISCONNECT',
        severity: 'caution',
        auralCallout: 'Autopilot Disconnect Siren',
      });
    }

    return warnings;
  }
}
