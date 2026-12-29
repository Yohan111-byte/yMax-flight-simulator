import * as THREE from 'three';

export interface TerminalSeatSpot {
  id: string;
  x: number;
  z: number;
  facingYaw: number;
  occupiedBy: number | null;
}

export interface TerminalObstacleBox {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export type PassengerActivityState =
  | 'ENTERING'
  | 'WALKING_TO_FIDS'
  | 'CHECKING_FIDS'
  | 'WALKING_TO_CHECKIN'
  | 'AT_CHECKIN'
  | 'WALKING_TO_SECURITY'
  | 'WALKING_TO_SHOP'
  | 'BROWSING_SHOP'
  | 'WALKING_TO_SEAT'
  | 'SITTING'
  | 'WALKING_TO_BOARDING'
  | 'IN_BOARDING_QUEUE';

interface ArticulatedHumanRig {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  torso: THREE.Group;
  head: THREE.Group;
  leftHip: THREE.Group;
  leftKnee: THREE.Group;
  rightHip: THREE.Group;
  rightKnee: THREE.Group;
  leftShoulder: THREE.Group;
  leftElbow: THREE.Group;
  rightShoulder: THREE.Group;
  rightElbow: THREE.Group;
  luggage: THREE.Group | null;
}

interface SimulatedPassenger {
  id: number;
  rig: ArticulatedHumanRig;
  x: number;
  z: number;
  yaw: number;
  speed: number;
  walkSpeed: number;
  walkPhase: number;
  idlePhase: number;
  sitBlend: number; // 0 = standing, 1 = seated smoothly
  state: PassengerActivityState;
  stateTimer: number;
  waypoints: Array<{ x: number; z: number }>;
  targetYaw: number | null;
  reservedSeat: TerminalSeatSpot | null;
  assignedToActiveFlight: boolean;
  boardingSlotIdx: number;
}

const SKIN_TONES = [0xf5d0b5, 0xe8bc9a, 0xd9a47b, 0xc68b59, 0x9c6644, 0x6f452c];
const HAIR_COLORS = [0x1a1716, 0x2c1e16, 0x4a3122, 0x7c5334, 0xb88b58, 0x6b7280];
const TOP_COLORS = [
  0x1e293b, 0x334155, 0x1d4ed8, 0x0f766e, 0x7c2d12, 0x475569,
  0x3f6212, 0x6b21a8, 0x9f1239, 0x0369a1, 0x374151, 0xb45309,
  0xe2e8f0, 0xcbd5e1, 0x1e3a5f,
];
const PANTS_COLORS = [0x0f172a, 0x1e293b, 0x334155, 0x292524, 0x1f2937, 0x3f3f46];
const LUGGAGE_COLORS = [0x0f172a, 0x1e3a8a, 0x7f1d1d, 0x334155, 0x065f46, 0x475569];

// Shared geometries for optimal GPU performance across ~36 articulated humans
let sharedGeos: {
  head: THREE.SphereGeometry;
  hair: THREE.SphereGeometry;
  neck: THREE.CylinderGeometry;
  chest: THREE.CapsuleGeometry;
  pelvis: THREE.BoxGeometry;
  upperArm: THREE.CapsuleGeometry;
  forearm: THREE.CapsuleGeometry;
  thigh: THREE.CapsuleGeometry;
  shin: THREE.CapsuleGeometry;
  shoe: THREE.BoxGeometry;
  suitcaseBody: THREE.BoxGeometry;
  suitcaseHandle: THREE.BoxGeometry;
  suitcaseWheel: THREE.CylinderGeometry;
  backpack: THREE.BoxGeometry;
} | null = null;

function getSharedHumanGeometries() {
  if (sharedGeos) return sharedGeos;
  sharedGeos = {
    head: new THREE.SphereGeometry(0.105, 14, 12),
    hair: new THREE.SphereGeometry(0.112, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.58),
    neck: new THREE.CylinderGeometry(0.044, 0.048, 0.08, 10),
    chest: new THREE.CapsuleGeometry(0.145, 0.28, 8, 12),
    pelvis: new THREE.BoxGeometry(0.28, 0.14, 0.18),
    upperArm: new THREE.CapsuleGeometry(0.044, 0.21, 6, 10),
    forearm: new THREE.CapsuleGeometry(0.036, 0.2, 6, 10),
    thigh: new THREE.CapsuleGeometry(0.068, 0.3, 6, 10),
    shin: new THREE.CapsuleGeometry(0.052, 0.32, 6, 10),
    shoe: new THREE.BoxGeometry(0.095, 0.065, 0.21),
    suitcaseBody: new THREE.BoxGeometry(0.32, 0.48, 0.2),
    suitcaseHandle: new THREE.BoxGeometry(0.12, 0.42, 0.025),
    suitcaseWheel: new THREE.CylinderGeometry(0.026, 0.026, 0.03, 8),
    backpack: new THREE.BoxGeometry(0.26, 0.36, 0.14),
  };
  return sharedGeos;
}

function createArticulatedPassengerRig(seed: number): ArticulatedHumanRig {
  const g = getSharedHumanGeometries();
  const root = new THREE.Group();
  const heightScale = 0.92 + ((seed * 17) % 15) * 0.011; // 1.62m .. 1.88m natural height range
  root.scale.setScalar(heightScale);

  const skinMat = new THREE.MeshStandardMaterial({
    color: SKIN_TONES[seed % SKIN_TONES.length],
    roughness: 0.66,
    metalness: 0.02,
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: HAIR_COLORS[(seed * 3) % HAIR_COLORS.length],
    roughness: 0.84,
  });
  const topMat = new THREE.MeshStandardMaterial({
    color: TOP_COLORS[(seed * 5) % TOP_COLORS.length],
    roughness: 0.78,
    metalness: 0.04,
  });
  const pantsMat = new THREE.MeshStandardMaterial({
    color: PANTS_COLORS[(seed * 7) % PANTS_COLORS.length],
    roughness: 0.85,
  });
  const shoeMat = new THREE.MeshStandardMaterial({
    color: seed % 3 === 0 ? 0xf1f5f9 : 0x18181b,
    roughness: 0.65,
  });

  // Body pivot positioned at hip height (~0.92m standing) so sitting lowers hips cleanly onto benches
  const bodyPivot = new THREE.Group();
  bodyPivot.position.y = 0.92;
  root.add(bodyPivot);

  const pelvis = new THREE.Mesh(g.pelvis, pantsMat);
  pelvis.castShadow = true;
  bodyPivot.add(pelvis);

  // Upper torso group
  const torso = new THREE.Group();
  torso.position.y = 0.06;
  bodyPivot.add(torso);

  const chest = new THREE.Mesh(g.chest, topMat);
  chest.scale.set(1.22, 1.0, 0.74);
  chest.position.y = 0.24;
  chest.castShadow = true;
  torso.add(chest);

  // Optional traveler backpack
  if (seed % 4 === 1) {
    const bpMat = new THREE.MeshStandardMaterial({
      color: LUGGAGE_COLORS[(seed + 2) % LUGGAGE_COLORS.length],
      roughness: 0.8,
    });
    const bp = new THREE.Mesh(g.backpack, bpMat);
    bp.position.set(0, 0.24, -0.16);
    bp.castShadow = true;
    torso.add(bp);
  }

  // Head & neck
  const head = new THREE.Group();
  head.position.y = 0.51;
  torso.add(head);

  const neck = new THREE.Mesh(g.neck, skinMat);
  neck.position.y = 0.03;
  head.add(neck);

  const skull = new THREE.Mesh(g.head, skinMat);
  skull.position.y = 0.13;
  skull.castShadow = true;
  head.add(skull);

  const hair = new THREE.Mesh(g.hair, hairMat);
  hair.position.set(0, 0.145, -0.008);
  head.add(hair);

  // Articulated Arms (Shoulder -> Upper Arm -> Elbow -> Forearm)
  const buildArm = (side: -1 | 1) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.21, 0.42, 0);
    torso.add(shoulder);

    const upper = new THREE.Mesh(g.upperArm, topMat);
    upper.position.y = -0.13;
    upper.castShadow = true;
    shoulder.add(upper);

    const elbow = new THREE.Group();
    elbow.position.y = -0.26;
    shoulder.add(elbow);

    const lower = new THREE.Mesh(g.forearm, skinMat);
    lower.position.y = -0.12;
    elbow.add(lower);

    return { shoulder, elbow };
  };
  const leftArm = buildArm(-1);
  const rightArm = buildArm(1);

  // Articulated Legs (Hip -> Thigh -> Knee -> Shin -> Shoe, bottom flush at y = 0)
  const buildLeg = (side: -1 | 1) => {
    const hip = new THREE.Group();
    hip.position.set(side * 0.095, -0.04, 0);
    bodyPivot.add(hip);

    const thigh = new THREE.Mesh(g.thigh, pantsMat);
    thigh.position.y = -0.21;
    thigh.castShadow = true;
    hip.add(thigh);

    const knee = new THREE.Group();
    knee.position.y = -0.43;
    hip.add(knee);

    const shin = new THREE.Mesh(g.shin, pantsMat);
    shin.position.y = -0.2;
    shin.castShadow = true;
    knee.add(shin);

    const shoe = new THREE.Mesh(g.shoe, shoeMat);
    shoe.position.set(0, -0.415, 0.045);
    knee.add(shoe);

    return { hip, knee };
  };
  const leftLeg = buildLeg(-1);
  const rightLeg = buildLeg(1);

  // Optional Rolling Carry-On Suitcase pulled cleanly beside/behind right hand
  let luggage: THREE.Group | null = null;
  if (seed % 2 === 0) {
    luggage = new THREE.Group();
    const lugMat = new THREE.MeshStandardMaterial({
      color: LUGGAGE_COLORS[seed % LUGGAGE_COLORS.length],
      roughness: 0.42,
      metalness: 0.22,
    });
    const chromeMat = new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      roughness: 0.25,
      metalness: 0.85,
    });
    const body = new THREE.Mesh(g.suitcaseBody, lugMat);
    body.position.set(0, 0.27, 0);
    body.castShadow = true;
    luggage.add(body);

    const handle = new THREE.Mesh(g.suitcaseHandle, chromeMat);
    handle.position.set(0, 0.65, 0);
    luggage.add(handle);

    for (const ws of [-1, 1]) {
      const wheel = new THREE.Mesh(g.suitcaseWheel, shoeMat);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(ws * 0.12, 0.026, 0);
      luggage.add(wheel);
    }
    luggage.position.set(0.32, 0, -0.34);
    luggage.rotation.x = 0.24;
    root.add(luggage);
  }

  return {
    root,
    bodyPivot,
    torso,
    head,
    leftHip: leftLeg.hip,
    leftKnee: leftLeg.knee,
    rightHip: rightLeg.hip,
    rightKnee: rightLeg.knee,
    leftShoulder: leftArm.shoulder,
    leftElbow: leftArm.elbow,
    rightShoulder: rightArm.shoulder,
    rightElbow: rightArm.elbow,
    luggage,
  };
}

function shortestAngleDiff(target: number, current: number): number {
  let d = (target - current) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/**
 * Brand-new Realistic Commercial Airport Passenger Simulation.
 *
 * Manages ~34 articulated travelers with natural waypoint routing, personal-space
 * collision avoidance, FIDS board viewing, check-in queuing, security passage,
 * bistro/shop browsing, sitting & standing in real terminal seats, and responsive
 * mobilization toward Boarding Area B12 when the live PA boarding call triggers!
 */
export class AirportPassengerSimulation {
  public readonly group = new THREE.Group();
  private passengers: SimulatedPassenger[] = [];
  private seats: TerminalSeatSpot[];
  private obstacles: TerminalObstacleBox[];
  private boardingActive = false;

  // Key architectural destination anchors matching airportTerminalScene.ts
  private readonly ENTRANCE_PTS = [
    { x: -3.5, z: 23.8 },
    { x: 0, z: 23.8 },
    { x: 3.5, z: 23.8 },
  ];
  private readonly FIDS_VIEW_PTS = [
    { x: -2.2, z: 16.4, yaw: Math.PI },
    { x: 0.2, z: 16.6, yaw: Math.PI },
    { x: 2.4, z: 16.3, yaw: Math.PI },
    { x: 10.5, z: -2.0, yaw: Math.PI },
    { x: 12.8, z: -2.2, yaw: Math.PI },
  ];
  private readonly CHECKIN_PTS = [
    { x: -19.5, z: 17.4, yaw: Math.PI },
    { x: -15.5, z: 17.4, yaw: Math.PI },
    { x: -11.5, z: 17.4, yaw: Math.PI },
    { x: -7.8, z: 17.4, yaw: Math.PI },
  ];
  private readonly SECURITY_LANES = [
    { x: -6.0, zEnter: 9.2, zExit: 0.4 },
    { x: 0.0, zEnter: 9.2, zExit: 0.4 },
    { x: 6.0, zEnter: 9.2, zExit: 0.4 },
  ];
  private readonly SHOP_CAFE_PTS = [
    // AeroRoast Bistro & Café customer spots (West Central Plaza)
    { x: -23.6, z: -2.6, yaw: Math.PI },
    { x: -21.2, z: -2.6, yaw: Math.PI },
    { x: -18.8, z: -3.2, yaw: Math.PI * 0.75 },
    { x: -24.5, z: -6.8, yaw: -Math.PI * 0.5 },
    // Duty Free Travel Boutique customer spots (East Central Plaza)
    { x: 23.6, z: -2.6, yaw: Math.PI },
    { x: 21.2, z: -2.6, yaw: Math.PI },
    { x: 18.8, z: -3.2, yaw: -Math.PI * 0.75 },
    { x: 24.5, z: -6.8, yaw: Math.PI * 0.5 },
  ];
  private activeGateX = 0;
  private BOARDING_QUEUE_SLOTS: Array<{ x: number; z: number }> = [];

  constructor(seats: TerminalSeatSpot[], obstacles: TerminalObstacleBox[], activeGateX = 0) {
    this.seats = seats;
    this.obstacles = obstacles;
    this.rebuildBoardingQueueSlots(activeGateX);
    this.spawnInitialTravelers(56);
  }

  public setActiveGateX(gateX: number) {
    if (Math.abs(this.activeGateX - gateX) < 0.5) return;
    this.rebuildBoardingQueueSlots(gateX);
    if (this.boardingActive) {
      this.boardingActive = false;
      this.setBoardingActive(true);
    }
  }

  private rebuildBoardingQueueSlots(gateX: number) {
    this.activeGateX = gateX;
    this.BOARDING_QUEUE_SLOTS = [];
    for (let i = 0; i < 16; i++) {
      const col = i % 2;
      const row = Math.floor(i / 2);
      this.BOARDING_QUEUE_SLOTS.push({
        x: gateX - 2.2 + col * 1.35 + (row % 2) * 0.25,
        z: -16.8 + row * 1.15,
      });
    }
  }

  private spawnInitialTravelers(count: number) {
    let boardingAssigned = 0;

    for (let i = 0; i < count; i++) {
      const rig = createArticulatedPassengerRig(i + 1);
      const assigned = i % 3 === 0 && boardingAssigned < 12;
      const slotIdx = assigned ? boardingAssigned++ : -1;

      const p: SimulatedPassenger = {
        id: i + 1,
        rig,
        x: 0,
        z: 18,
        yaw: Math.PI,
        speed: 0,
        walkSpeed: 1.12 + ((i * 19) % 10) * 0.042, // Realistic 1.12–1.50 m/s stroll
        walkPhase: (i * 1.37) % (Math.PI * 2),
        idlePhase: (i * 2.13) % (Math.PI * 2),
        sitBlend: 0,
        state: 'ENTERING',
        stateTimer: 1 + (i % 5),
        waypoints: [],
        targetYaw: null,
        reservedSeat: null,
        assignedToActiveFlight: assigned,
        boardingSlotIdx: slotIdx,
      };

      // Distribute initial travelers naturally across the entire 35-gate mega-terminal
      if (i < 20 && this.seats.length > 0) {
        // Seated across Concourses A, B, and C gate lounges
        const step = Math.max(1, Math.floor(this.seats.length / 20));
        const seat = this.seats[(i * step) % this.seats.length];
        if (seat && seat.occupiedBy === null) {
          seat.occupiedBy = p.id;
          p.reservedSeat = seat;
          p.x = seat.x;
          p.z = seat.z;
          p.yaw = seat.facingYaw;
          p.targetYaw = seat.facingYaw;
          p.sitBlend = 1;
          p.state = 'SITTING';
          p.stateTimer = 8 + (i % 10) * 2.2;
        }
      } else if (i < 26) {
        // Entering from south vestibule doors
        const ent = this.ENTRANCE_PTS[i % this.ENTRANCE_PTS.length];
        p.x = ent.x + ((i % 3) - 1) * 1.1;
        p.z = ent.z - (i - 20) * 1.1;
        p.yaw = Math.PI;
        this.assignNextJourneyGoal(p, 'WALKING_TO_FIDS');
      } else if (i < 31) {
        // Checking Departure FIDS screens or at Check-In
        const chk = this.CHECKIN_PTS[i % this.CHECKIN_PTS.length];
        p.x = chk.x + ((i % 2) * 0.9 - 0.45);
        p.z = chk.z + 1.1;
        p.yaw = Math.PI;
        p.state = 'AT_CHECKIN';
        p.stateTimer = 3 + (i % 6);
      } else if (i < 46) {
        // Strolling across the wide 35-gate Airside Concourse boulevard (Concourses A, B & C)
        const spanT = (i - 31) / 14;
        p.x = -230 + spanT * 460;
        p.z = -10.5 - (i % 3) * 1.4;
        p.yaw = i % 2 === 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
        this.assignNextJourneyGoal(p, 'WALKING_TO_SEAT');
      } else {
        // Customer NPCs visiting AeroRoast Bistro & Duty Free Boutique
        const sp = this.SHOP_CAFE_PTS[i % this.SHOP_CAFE_PTS.length];
        p.x = sp.x + ((i % 2) - 0.5) * 0.7;
        p.z = sp.z;
        p.yaw = sp.yaw;
        p.state = 'BROWSING_SHOP';
        p.stateTimer = 6 + (i % 8);
      }

      rig.root.position.set(p.x, 0, p.z);
      rig.root.rotation.y = p.yaw;
      this.group.add(rig.root);
      this.passengers.push(p);
    }
  }

  /**
   * Builds a clean corridor-aware waypoint path between Landside (z > 6) and Airside (z < 2)
   * always routing through one of the Security Checkpoint lanes so NO passenger ever clips walls!
   */
  private buildSafePath(
    fromX: number,
    fromZ: number,
    toX: number,
    toZ: number
  ): Array<{ x: number; z: number }> {
    const pts: Array<{ x: number; z: number }> = [];
    const fromLandside = fromZ > 5.5;
    const toLandside = toZ > 5.5;

    if (fromLandside && !toLandside) {
      // Pick closest security screening lane
      const lane = this.SECURITY_LANES.reduce((best, cur) =>
        Math.abs(cur.x - fromX) < Math.abs(best.x - fromX) ? cur : best
      );
      pts.push({ x: lane.x, z: lane.zEnter });
      pts.push({ x: lane.x, z: lane.zExit });
      // Step into open concourse boulevard (z = -3.0) before turning to final destination
      pts.push({ x: toX, z: -3.2 });
    } else if (!fromLandside && toLandside) {
      const lane = this.SECURITY_LANES[2];
      pts.push({ x: lane.x, z: lane.zExit });
      pts.push({ x: lane.x, z: lane.zEnter });
      pts.push({ x: toX, z: 12.5 });
    } else if (!fromLandside && !toLandside) {
      // Navigate smoothly along the wide central concourse corridor (z = -3.4) to avoid cutting through seating rows!
      if (Math.abs(fromX - toX) > 7 && (fromZ < -5.5 || toZ < -5.5)) {
        pts.push({ x: fromX, z: -3.4 });
        pts.push({ x: toX, z: -3.4 });
      }
    } else {
      // Landside open concourse boulevard (z = 16.5)
      if (Math.abs(fromX - toX) > 10 && fromZ < 14) {
        pts.push({ x: fromX, z: 16.5 });
        pts.push({ x: toX, z: 16.5 });
      }
    }

    pts.push({ x: toX, z: toZ });
    return pts;
  }

  private releaseSeat(p: SimulatedPassenger) {
    if (p.reservedSeat) {
      if (p.reservedSeat.occupiedBy === p.id) {
        p.reservedSeat.occupiedBy = null;
      }
      p.reservedSeat = null;
    }
  }

  private assignNextJourneyGoal(p: SimulatedPassenger, forced?: PassengerActivityState) {
    this.releaseSeat(p);
    p.targetYaw = null;

    if (this.boardingActive && p.assignedToActiveFlight && p.boardingSlotIdx >= 0) {
      const slot =
        this.BOARDING_QUEUE_SLOTS[p.boardingSlotIdx % this.BOARDING_QUEUE_SLOTS.length];
      p.state = 'WALKING_TO_BOARDING';
      p.waypoints = this.buildSafePath(p.x, p.z, slot.x, slot.z);
      p.targetYaw = Math.PI; // face North toward gate podium & parked jet
      return;
    }

    const pick = forced || this.chooseNaturalNextActivity(p);

    if (pick === 'WALKING_TO_FIDS') {
      const f = this.FIDS_VIEW_PTS[(p.id + Math.floor(Math.random() * 5)) % this.FIDS_VIEW_PTS.length];
      p.state = 'WALKING_TO_FIDS';
      p.waypoints = this.buildSafePath(p.x, p.z, f.x + (Math.random() - 0.5) * 0.8, f.z);
      p.targetYaw = f.yaw;
    } else if (pick === 'WALKING_TO_CHECKIN') {
      const c = this.CHECKIN_PTS[Math.floor(Math.random() * this.CHECKIN_PTS.length)];
      p.state = 'WALKING_TO_CHECKIN';
      p.waypoints = this.buildSafePath(p.x, p.z, c.x + (Math.random() - 0.5) * 0.8, c.z);
      p.targetYaw = c.yaw;
    } else if (pick === 'WALKING_TO_SHOP') {
      const s = this.SHOP_CAFE_PTS[Math.floor(Math.random() * this.SHOP_CAFE_PTS.length)];
      p.state = 'WALKING_TO_SHOP';
      p.waypoints = this.buildSafePath(p.x, p.z, s.x, s.z);
      p.targetYaw = s.yaw;
    } else {
      // Find an available actual terminal seat to sit down in
      const openSeats = this.seats.filter((s) => s.occupiedBy === null);
      if (openSeats.length > 0) {
        const chosen = openSeats[Math.floor(Math.random() * openSeats.length)];
        chosen.occupiedBy = p.id;
        p.reservedSeat = chosen;
        p.state = 'WALKING_TO_SEAT';
        // Approach slightly in front of the seat before sliding onto the cushion
        const frontX = chosen.x + Math.sin(chosen.facingYaw) * 0.72;
        const frontZ = chosen.z + Math.cos(chosen.facingYaw) * 0.72;
        const path = this.buildSafePath(p.x, p.z, frontX, frontZ);
        path.push({ x: chosen.x, z: chosen.z });
        p.waypoints = path;
        p.targetYaw = chosen.facingYaw;
      } else {
        // Fallback: stroll toward panoramic window view
        const wx = -14 + Math.random() * 28;
        p.state = 'WALKING_TO_FIDS';
        p.waypoints = this.buildSafePath(p.x, p.z, wx, -19.5);
        p.targetYaw = Math.PI;
      }
    }
  }

  private chooseNaturalNextActivity(p: SimulatedPassenger): PassengerActivityState {
    if (p.state === 'ENTERING') return 'WALKING_TO_FIDS';
    if (p.state === 'CHECKING_FIDS') {
      return p.z > 6 ? 'WALKING_TO_CHECKIN' : 'WALKING_TO_SEAT';
    }
    if (p.state === 'AT_CHECKIN') return 'WALKING_TO_SEAT';
    if (p.state === 'BROWSING_SHOP') return 'WALKING_TO_SEAT';
    const r = Math.random();
    if (r < 0.36) return 'WALKING_TO_SHOP';
    if (r < 0.62) return 'WALKING_TO_FIDS';
    return 'WALKING_TO_SEAT';
  }

  /**
   * Called the instant the Airport PA Boarding Announcement triggers for the active flight!
   * Assigned travelers stand up from seats, leave shops/FIDS, and walk smoothly to Boarding Area B12.
   */
  public setBoardingActive(active: boolean) {
    if (this.boardingActive === active) return;
    this.boardingActive = active;
    if (active) {
      for (const p of this.passengers) {
        if (p.assignedToActiveFlight) {
          this.releaseSeat(p);
          const slot =
            this.BOARDING_QUEUE_SLOTS[
              Math.max(0, p.boardingSlotIdx) % this.BOARDING_QUEUE_SLOTS.length
            ];
          p.state = 'WALKING_TO_BOARDING';
          p.waypoints = this.buildSafePath(p.x, p.z, slot.x, slot.z);
          p.targetYaw = Math.PI;
          p.stateTimer = 0;
        }
      }
    }
  }

  public getBoardingCount(): number {
    return this.passengers.filter(
      (p) => p.state === 'WALKING_TO_BOARDING' || p.state === 'IN_BOARDING_QUEUE'
    ).length;
  }

  public update(dt: number, playerX: number, playerZ: number) {
    const safeDt = Math.min(0.05, dt);

    for (let i = 0; i < this.passengers.length; i++) {
      const p = this.passengers[i];
      p.idlePhase += safeDt;

      const isSittingState = p.state === 'SITTING';
      const targetSit = isSittingState ? 1 : 0;
      p.sitBlend += (targetSit - p.sitBlend) * Math.min(1, safeDt * 5.2);

      // Handle stationary dwell states
      if (
        p.state === 'SITTING' ||
        p.state === 'CHECKING_FIDS' ||
        p.state === 'AT_CHECKIN' ||
        p.state === 'BROWSING_SHOP' ||
        p.state === 'IN_BOARDING_QUEUE'
      ) {
        p.speed = THREE.MathUtils.lerp(p.speed, 0, safeDt * 7);
        if (p.targetYaw !== null) {
          p.yaw += shortestAngleDiff(p.targetYaw, p.yaw) * Math.min(1, safeDt * 5.5);
        }
        if (p.state !== 'IN_BOARDING_QUEUE') {
          p.stateTimer -= safeDt;
          if (p.stateTimer <= 0) {
            this.assignNextJourneyGoal(p);
          }
        }
      } else {
        // Wait until stood up sufficiently before walking away from a seat
        if (p.sitBlend > 0.25) {
          p.speed = 0;
        } else if (p.waypoints.length > 0) {
          const wp = p.waypoints[0];
          const dx = wp.x - p.x;
          const dz = wp.z - p.z;
          const dist = Math.hypot(dx, dz);

          if (dist < 0.34) {
            p.waypoints.shift();
            if (p.waypoints.length === 0) {
              // Arrived at destination!
              if (p.state === 'WALKING_TO_SEAT') {
                p.state = 'SITTING';
                p.stateTimer = 10 + Math.random() * 14;
              } else if (p.state === 'WALKING_TO_FIDS') {
                p.state = 'CHECKING_FIDS';
                p.stateTimer = 4.5 + Math.random() * 5;
              } else if (p.state === 'WALKING_TO_CHECKIN') {
                p.state = 'AT_CHECKIN';
                p.stateTimer = 5 + Math.random() * 6;
              } else if (p.state === 'WALKING_TO_SHOP') {
                p.state = 'BROWSING_SHOP';
                p.stateTimer = 6 + Math.random() * 7;
              } else if (p.state === 'WALKING_TO_BOARDING') {
                p.state = 'IN_BOARDING_QUEUE';
                p.stateTimer = 999;
              } else {
                this.assignNextJourneyGoal(p);
              }
            }
          } else {
            // Desired steering vector toward waypoint
            let vx = dx / dist;
            let vz = dz / dist;

            // Gentle personal-space separation from other travelers & player
            const skipSep = p.state === 'WALKING_TO_SEAT' && p.waypoints.length === 1;
            if (!skipSep) {
              for (let j = 0; j < this.passengers.length; j++) {
                if (i === j) continue;
                const other = this.passengers[j];
                const ox = p.x - other.x;
                const oz = p.z - other.z;
                const dSq = ox * ox + oz * oz;
                if (dSq > 0.0001 && dSq < 0.82 * 0.82) {
                  const d = Math.sqrt(dSq);
                  const push = (0.82 - d) / 0.82;
                  vx += (ox / d) * push * 1.45;
                  vz += (oz / d) * push * 1.45;
                }
              }

              // Respect player's personal space politely
              const px = p.x - playerX;
              const pz = p.z - playerZ;
              const pdSq = px * px + pz * pz;
              if (pdSq > 0.0001 && pdSq < 1.15 * 1.15) {
                const pd = Math.sqrt(pdSq);
                const push = (1.15 - pd) / 1.15;
                vx += (px / pd) * push * 1.65;
                vz += (pz / pd) * push * 1.65;
              }
            }

            const vMag = Math.hypot(vx, vz) || 1;
            vx /= vMag;
            vz /= vMag;

            const desiredSpd = p.walkSpeed * Math.min(1, dist * 1.6);
            p.speed += (desiredSpd - p.speed) * Math.min(1, safeDt * 6);

            let nx = p.x + vx * p.speed * safeDt;
            let nz = p.z + vz * p.speed * safeDt;

            // Keep inside 580m mega-terminal walls & push softly outside solid furniture boxes
            nx = THREE.MathUtils.clamp(nx, -284.0, 284.0);
            nz = THREE.MathUtils.clamp(nz, -22.2, 24.4);
            if (!skipSep) {
              const rPad = 0.34;
              for (const box of this.obstacles) {
                if (
                  nx > box.minX - rPad &&
                  nx < box.maxX + rPad &&
                  nz > box.minZ - rPad &&
                  nz < box.maxZ + rPad
                ) {
                  const dLeft = Math.abs(nx - (box.minX - rPad));
                  const dRight = Math.abs(box.maxX + rPad - nx);
                  const dTop = Math.abs(nz - (box.minZ - rPad));
                  const dBot = Math.abs(box.maxZ + rPad - nz);
                  const m = Math.min(dLeft, dRight, dTop, dBot);
                  if (m === dLeft) nx = box.minX - rPad;
                  else if (m === dRight) nx = box.maxX + rPad;
                  else if (m === dTop) nz = box.minZ - rPad;
                  else nz = box.maxZ + rPad;
                }
              }
            }

            p.x = nx;
            p.z = nz;

            const moveYaw = Math.atan2(vx, vz);
            p.yaw += shortestAngleDiff(moveYaw, p.yaw) * Math.min(1, safeDt * 7.5);
            p.walkPhase += p.speed * safeDt * 4.4;
          }
        } else {
          this.assignNextJourneyGoal(p);
        }
      }

      // Apply articulated human skeletal animation (natural walk stride, sitting hip/knee bend, subtle head gaze)
      const rig = p.rig;
      rig.root.position.set(p.x, 0, p.z);
      rig.root.rotation.y = p.yaw;

      const strideAmp = THREE.MathUtils.clamp(p.speed / 1.3, 0, 1) * (1 - p.sitBlend);
      const legSwing = Math.sin(p.walkPhase) * 0.56 * strideAmp;
      const kneeBendL = Math.max(0, -Math.cos(p.walkPhase)) * 0.58 * strideAmp;
      const kneeBendR = Math.max(0, Math.cos(p.walkPhase)) * 0.58 * strideAmp;
      const walkBobY = Math.abs(Math.sin(p.walkPhase)) * 0.032 * strideAmp;

      // Seated pose blends smoothly (pelvis lowers onto 0.45m bench, thighs rotate forward 85 deg, knees bend 88 deg)
      const sit = p.sitBlend;
      rig.bodyPivot.position.y = THREE.MathUtils.lerp(0.92 + walkBobY, 0.49, sit);
      rig.torso.rotation.x = THREE.MathUtils.lerp(0.03 * strideAmp, -0.08, sit);

      rig.leftHip.rotation.x = THREE.MathUtils.lerp(legSwing, -1.46, sit);
      rig.rightHip.rotation.x = THREE.MathUtils.lerp(-legSwing, -1.46, sit);
      rig.leftKnee.rotation.x = THREE.MathUtils.lerp(kneeBendL, 1.48, sit);
      rig.rightKnee.rotation.x = THREE.MathUtils.lerp(kneeBendR, 1.48, sit);

      // Arms swing naturally opposite legs while walking; right arm angles slightly back if pulling rolling luggage
      const armSwing = Math.sin(p.walkPhase) * 0.42 * strideAmp;
      rig.leftShoulder.rotation.x = THREE.MathUtils.lerp(-armSwing, -0.35, sit);
      rig.leftElbow.rotation.x = THREE.MathUtils.lerp(-0.18 - Math.max(0, armSwing) * 0.3, -0.95, sit);

      const hasLuggage = rig.luggage !== null;
      rig.rightShoulder.rotation.x = THREE.MathUtils.lerp(
        hasLuggage ? 0.28 : armSwing,
        -0.35,
        sit
      );
      rig.rightElbow.rotation.x = THREE.MathUtils.lerp(
        hasLuggage ? -0.15 : -0.18 - Math.max(0, -armSwing) * 0.3,
        -0.95,
        sit
      );

      // Subtle natural head movement (look up at Departure FIDS board or glance around while seated)
      const lookUpFids = p.state === 'CHECKING_FIDS' ? -0.26 : 0;
      rig.head.rotation.x =
        lookUpFids + Math.sin(p.idlePhase * 1.1) * 0.04;
      rig.head.rotation.y =
        Math.sin(p.idlePhase * 0.65) * (sit > 0.5 || p.state === 'CHECKING_FIDS' ? 0.24 : 0.08);

      // Suitcase stays parked neatly upright beside seated passenger, tilts smoothly while rolling
      if (rig.luggage) {
        rig.luggage.rotation.x = THREE.MathUtils.lerp(0.24 * strideAmp, 0, sit);
        rig.luggage.position.z = THREE.MathUtils.lerp(-0.34, 0.28, sit);
        rig.luggage.position.x = THREE.MathUtils.lerp(0.32, 0.42, sit);
      }
    }
  }

  public dispose() {
    this.group.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const m = (obj as THREE.Mesh).material;
        if (Array.isArray(m)) m.forEach((mat) => mat.dispose());
        else m.dispose();
      }
    });
  }
}
