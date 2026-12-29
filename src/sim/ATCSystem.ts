import {
  ATCControllerRole,
  ATCMessage,
  AirportData,
  AirportFrequencies,
  FlightPlan,
  FlightState,
} from '../types/flight';
import { METERS_TO_FEET, WORLD_AIRPORTS, findNearestAirport } from '../data/airports';

export function getAirportFrequencies(airport: AirportData): AirportFrequencies {
  if (airport.frequencies) return airport.frequencies;
  // Deterministic realistic VHF aviation frequencies per airport ICAO
  const codeSum =
    airport.icao.charCodeAt(0) +
    airport.icao.charCodeAt(1) * 3 +
    airport.icao.charCodeAt(2) * 7 +
    airport.icao.charCodeAt(3) * 11;
  const step = (offset: number) => {
    const mhz = 118 + ((codeSum + offset) % 17);
    const khz = [1, 25, 3, 5, 7, 75, 9][(codeSum + offset) % 7];
    return `${mhz}.${khz}`;
  };
  return {
    clearance: step(1),
    ground: `121.${[6, 7, 8, 9][codeSum % 4]}`,
    tower: step(4),
    departure: step(8),
    approach: step(11),
    center: `132.${[2, 4, 65, 8][codeSum % 4]}`,
  };
}

function nowUtcTimeString(): string {
  const d = new Date();
  return `${d.getUTCHours().toString().padStart(2, '0')}:${d
    .getUTCMinutes()
    .toString()
    .padStart(2, '0')}:${d.getUTCSeconds().toString().padStart(2, '0')}Z`;
}

export class ATCSystem {
  public callsign = 'WFS738';
  public activeRole: ATCControllerRole = 'TOWER';
  public assignedRunway = '16L';
  public assignedAltitudeFt = 5000;
  public assignedHeadingDeg = 180;
  public clearedForTakeoff = false;
  public clearedToLand = false;
  public messages: ATCMessage[] = [];

  private lastPhase: FlightState['phase'] = 'PARKED';
  private handoffDepartureSent = false;
  private handoffApproachSent = false;

  public resetForSpawn(airport: AirportData, runwayIdent: string, onGround: boolean) {
    this.assignedRunway = runwayIdent;
    const rwy = airport.runways.find((r) => r.ident === runwayIdent) || airport.runways[0];
    this.assignedHeadingDeg = rwy.headingDeg;
    this.assignedAltitudeFt = 5000;
    this.activeRole = onGround ? 'TOWER' : 'APPROACH';
    this.clearedForTakeoff = false;
    this.clearedToLand = !onGround;
    this.handoffDepartureSent = false;
    this.handoffApproachSent = false;
    this.lastPhase = onGround ? 'TAKEOFF' : 'APPROACH';

    const freqs = getAirportFrequencies(airport);
    this.messages = [
      {
        id: `atc-init-${Date.now()}`,
        timestamp: nowUtcTimeString(),
        sender: 'ATC',
        station: `${airport.icao} ${onGround ? 'Tower' : 'Approach'}`,
        frequency: onGround ? freqs.tower : freqs.approach,
        text: onGround
          ? `${this.callsign}, ${airport.city} Tower (${freqs.tower}), runway ${runwayIdent}, wind calm, altimeter 29.92. Report ready for takeoff.`
          : `${this.callsign}, ${airport.city} Approach (${freqs.approach}), radar contact 4.5 miles out, cleared ILS approach runway ${runwayIdent}.`,
      },
    ];
  }

  public getCurrentFrequency(airport: AirportData): string {
    const f = getAirportFrequencies(airport);
    switch (this.activeRole) {
      case 'CLEARANCE':
        return f.clearance;
      case 'GROUND':
        return f.ground;
      case 'TOWER':
        return f.tower;
      case 'DEPARTURE':
        return f.departure;
      case 'APPROACH':
        return f.approach;
      case 'CENTER':
        return f.center;
    }
  }

  private pushExchange(
    airport: AirportData,
    role: ATCControllerRole,
    pilotText: string | null,
    atcText: string
  ): ATCMessage {
    this.activeRole = role;
    const freq = this.getCurrentFrequency(airport);
    const station = `${airport.icao} ${role.charAt(0) + role.slice(1).toLowerCase()}`;

    if (pilotText) {
      this.messages = [
        ...this.messages.slice(-18),
        {
          id: `p-${Date.now()}-${Math.random()}`,
          timestamp: nowUtcTimeString(),
          sender: 'PILOT',
          station: this.callsign,
          frequency: freq,
          text: pilotText,
        },
      ];
    }

    const atcMsg: ATCMessage = {
      id: `a-${Date.now()}-${Math.random()}`,
      timestamp: nowUtcTimeString(),
      sender: 'ATC',
      station,
      frequency: freq,
      text: atcText,
    };
    this.messages = [...this.messages.slice(-18), atcMsg];
    return atcMsg;
  }

  public requestIfrClearance(state: FlightState, plan: FlightPlan | null): ATCMessage {
    const { airport } = findNearestAirport(state.lat, state.lon);
    const destIcao = plan ? plan.destinationIcao : 'LOCAL';
    const cruiseFt = plan ? plan.cruiseAltitudeFt : 12000;
    this.assignedAltitudeFt = 5000;

    return this.pushExchange(
      airport,
      'CLEARANCE',
      `${airport.city} Clearance, ${this.callsign}, request IFR clearance to ${destIcao}.`,
      `${this.callsign}, cleared to ${destIcao} Airport as filed. Takeoff runway ${this.assignedRunway}, climb and maintain 5,000 feet, expect ${cruiseFt.toLocaleString()} feet 10 minutes after departure. Squawk 4612.`
    );
  }

  public requestTaxi(state: FlightState): ATCMessage {
    const { airport } = findNearestAirport(state.lat, state.lon);
    return this.pushExchange(
      airport,
      'GROUND',
      `${airport.city} Ground, ${this.callsign}, ready to taxi with information Alpha.`,
      `${this.callsign}, ${airport.city} Ground, taxi to holding point runway ${this.assignedRunway} via Taxiway Alpha, hold short of runway ${this.assignedRunway}.`
    );
  }

  public requestTakeoffClearance(state: FlightState): ATCMessage {
    const { airport } = findNearestAirport(state.lat, state.lon);
    const rwyIdent = state.activeRunwayIdent || airport.runways[0].ident;
    this.assignedRunway = rwyIdent;
    const rwy = airport.runways.find((r) => r.ident === rwyIdent) || airport.runways[0];
    this.assignedHeadingDeg = rwy.headingDeg;
    this.clearedForTakeoff = true;

    return this.pushExchange(
      airport,
      'TOWER',
      `${airport.city} Tower, ${this.callsign}, holding short runway ${rwyIdent}, ready for departure.`,
      `${this.callsign}, ${airport.city} Tower, fly runway heading ${rwy.headingDeg
        .toString()
        .padStart(3, '0')}, cleared for takeoff runway ${rwyIdent}.`
    );
  }

  public requestVectorsToDestination(state: FlightState, plan: FlightPlan | null): ATCMessage {
    const { airport } = findNearestAirport(state.lat, state.lon);
    const dest = plan
      ? WORLD_AIRPORTS.find((a) => a.icao === plan.destinationIcao) || airport
      : airport;
    const hdg = Math.round(((state.headingRad * 180) / Math.PI + 360) % 360);
    const targetHdg = (hdg + 345) % 360;
    this.assignedHeadingDeg = targetHdg;
    this.assignedAltitudeFt = state.altitudeMeters * METERS_TO_FEET > 9000 ? 18000 : 7000;

    return this.pushExchange(
      airport,
      'CENTER',
      `Center, ${this.callsign}, level ${Math.round(state.altitudeMeters * METERS_TO_FEET)} feet, request vectors to ${dest.icao}.`,
      `${this.callsign}, radar contact. Turn left heading ${targetHdg
        .toString()
        .padStart(3, '0')}, climb and maintain ${this.assignedAltitudeFt.toLocaleString()} feet, proceed direct ${dest.icao}.`
    );
  }

  public requestLandingClearance(state: FlightState): ATCMessage {
    const { airport, distanceNm } = findNearestAirport(state.lat, state.lon);
    const rwy = airport.runways[0];
    this.assignedRunway = rwy.ident;
    this.clearedToLand = true;

    return this.pushExchange(
      airport,
      'TOWER',
      `${airport.city} Tower, ${this.callsign}, ${distanceNm.toFixed(1)} miles out, inbound runway ${rwy.ident}.`,
      `${this.callsign}, ${airport.city} Tower, number 1, wind 240 at 8 knots, cleared to land runway ${rwy.ident}.`
    );
  }

  /**
   * Automatic context-aware ATC calls when transitioning flight phases (takeoff climb handoff, approach handoff, rollout)
   */
  public updateAutomaticCalls(state: FlightState): ATCMessage | null {
    const { airport, distanceNm } = findNearestAirport(state.lat, state.lon);
    const aglFt = state.aglMeters * METERS_TO_FEET;
    const freqs = getAirportFrequencies(airport);
    let newMsg: ATCMessage | null = null;

    if (
      !state.onGround &&
      aglFt > 900 &&
      !this.handoffDepartureSent &&
      state.verticalSpeedFpm > 300
    ) {
      this.handoffDepartureSent = true;
      newMsg = this.pushExchange(
        airport,
        'DEPARTURE',
        null,
        `${this.callsign}, positive rate confirmed. Contact ${airport.city} Departure on ${freqs.departure}, climb and maintain 5,000 feet.`
      );
    } else if (
      !state.onGround &&
      state.phase === 'APPROACH' &&
      distanceNm < 7.5 &&
      !this.handoffApproachSent
    ) {
      this.handoffApproachSent = true;
      const rwy = airport.runways[0];
      this.assignedRunway = rwy.ident;
      newMsg = this.pushExchange(
        airport,
        'TOWER',
        null,
        `${this.callsign}, ${airport.city} Tower (${freqs.tower}), established on final, cleared to land runway ${rwy.ident}.`
      );
    } else if (this.lastPhase !== 'LANDED' && state.phase === 'LANDED' && state.groundSpeedKt < 55) {
      newMsg = this.pushExchange(
        airport,
        'GROUND',
        null,
        `${this.callsign}, welcome to ${airport.city}. Exit next high-speed taxiway and contact Ground on ${freqs.ground}.`
      );
    }

    this.lastPhase = state.phase;
    return newMsg;
  }
}
