import * as THREE from 'three';
import { AircraftId, CameraMode, CoreAircraftId, FlightState } from '../types/flight';
import { getExtraAircraftMeta, resolveCoreAircraftId } from '../data/extraAircraft';
import { CabinDeckSpec, CabinLayoutMeta, CabinSeatAnchor } from './aircraftCabin';

const _offset = new THREE.Vector3();
const _desiredPos = new THREE.Vector3();
const _desiredLook = new THREE.Vector3();
const _planeForward = new THREE.Vector3();
const _planeUp = new THREE.Vector3();
const _euler = new THREE.Euler(0, 0, 0, 'YXZ');
const _orbitQuat = new THREE.Quaternion();

const DEFAULT_DECK: CabinDeckSpec = {
  deck: 1,
  label: 'Main Cabin',
  floorY: -0.62,
  eyeY: 0.96,
  zMin: -11.6,
  zMax: 7.5,
  aislesX: [0],
  aisleHalfW: 0.24,
  entryX: 0,
  entryZ: -10.5,
};

export class CameraController {
  public mode: CameraMode = 'chase';
  public aircraftId: AircraftId = 'b738';
  public orbitYaw = 0; // radians relative to tail (0 = directly behind)
  public orbitPitch = 0.14; // radians above aircraft tail
  public distance = 42;
  public heightOffset = 6.2;
  public cockpitLookYaw = 0;
  public cockpitLookPitch = -0.07;

  // Interactive Real-Cabin Exploration State (in native aircraft-local coordinates!)
  public cabinLocalPos = new THREE.Vector3(0, 0.96, -10.5);
  public cabinTargetPos = new THREE.Vector3(0, 0.96, -10.5);
  public cabinLookYaw = Math.PI; // looking down the length of the cabin from forward entry
  public cabinLookPitch = -0.04;
  public cabinSeatedSeatId: string | null = null;
  public cabinDeck: 1 | 2 = 1;
  private cabinLayout: CabinLayoutMeta | null = null;
  private cabinWalkBobPhase = 0;

  private initialized = false;
  private flybyAnchor = new THREE.Vector3();
  private flybyActive = false;

  private getActiveDeckSpec(deckOverride?: 1 | 2): CabinDeckSpec {
    const targetDeck = deckOverride ?? this.cabinDeck;
    if (this.cabinLayout) {
      const found = this.cabinLayout.decks.find((d) => d.deck === targetDeck);
      if (found) return found;
      return this.cabinLayout.decks[0] || DEFAULT_DECK;
    }
    return DEFAULT_DECK;
  }

  public setCabinLayout(layout: CabinLayoutMeta) {
    const changedAircraft = this.cabinLayout?.aircraftId !== layout.aircraftId;
    this.cabinLayout = layout;
    if (changedAircraft) {
      this.cabinDeck = 1;
      this.cabinSeatedSeatId = null;
      const d = this.getActiveDeckSpec(1);
      this.cabinLocalPos.set(d.entryX, d.eyeY, d.entryZ);
      this.cabinTargetPos.set(d.entryX, d.eyeY, d.entryZ);
      // ATR 72 enters from rear facing forward; all others enter from forward facing aft
      this.cabinLookYaw = d.entryZ > 0 ? 0 : Math.PI;
      this.cabinLookPitch = -0.04;
    }
  }

  public setAircraftId(id: AircraftId) {
    this.aircraftId = id;
  }

  public setMode(mode: CameraMode) {
    this.mode = mode;
    if (mode === 'chase') {
      this.orbitYaw = 0;
      this.orbitPitch = 0.14;
    } else if (mode === 'cockpit') {
      this.cockpitLookYaw = 0;
      this.cockpitLookPitch = -0.1;
    } else if (mode === 'pilot-eye') {
      this.cockpitLookYaw = 0;
      this.cockpitLookPitch = -0.04;
    } else if (mode === 'cabin') {
      if (!this.cabinSeatedSeatId) {
        this.cabinLookPitch = -0.04;
      }
    } else if (mode === 'flyby') {
      this.flybyActive = false;
    }
  }

  /**
   * Positions the player inside the active aircraft's cabin at its natural boarding vestibule.
   */
  public enterCabinAtBoardingDoor() {
    this.cabinSeatedSeatId = null;
    this.cabinDeck = 1;
    const d = this.getActiveDeckSpec(1);
    this.cabinLocalPos.set(d.entryX, d.eyeY, d.entryZ);
    this.cabinTargetPos.set(d.entryX, d.eyeY, d.entryZ);
    this.cabinLookYaw = d.entryZ > 0 ? 0 : Math.PI;
    this.cabinLookPitch = -0.04;
  }

  /**
   * Switches between Floor 1 (Main Deck) and Floor 2 (Upper Deck) on the double-deck A380!
   */
  public setCabinDeck(deck: 1 | 2) {
    if (!this.cabinLayout?.hasTwoFloors && deck === 2) return;
    this.cabinDeck = deck;
    this.cabinSeatedSeatId = null;
    const d = this.getActiveDeckSpec(deck);
    this.cabinTargetPos.set(d.entryX, d.eyeY, d.entryZ);
    this.cabinLookYaw = Math.PI; // face aft down the chosen deck!
    this.cabinLookPitch = -0.04;
  }

  /**
   * Smoothly sits the player in an exact physical seat inside the real aircraft cabin
   * (automatically switching floors on A380 when choosing an Upper or Main Deck seat!).
   */
  public sitInCabinSeat(seat: CabinSeatAnchor) {
    this.cabinSeatedSeatId = seat.id;
    this.cabinDeck = seat.deck;
    this.cabinTargetPos.set(seat.x, seat.y, seat.z);
    this.cabinLookYaw = seat.defaultYaw;
    this.cabinLookPitch = -0.04;
  }

  /**
   * Smoothly stands up from a cabin seat into the nearest aisle on the current floor.
   */
  public standUpInCabin() {
    this.cabinSeatedSeatId = null;
    const d = this.getActiveDeckSpec();
    // Pick the nearest aisle X (important for twin-aisle A380!)
    let bestAisleX = d.aislesX[0] ?? 0;
    let bestDist = Infinity;
    for (const ax of d.aislesX) {
      const dist = Math.abs(this.cabinLocalPos.x - ax);
      if (dist < bestDist) {
        bestDist = dist;
        bestAisleX = ax;
      }
    }
    this.cabinTargetPos.set(
      bestAisleX,
      d.eyeY,
      THREE.MathUtils.clamp(this.cabinLocalPos.z, d.zMin + 0.5, d.zMax - 0.5)
    );
    this.cabinLookPitch = -0.03;
  }

  /**
   * Moves the player along the active aircraft's cabin aisles (including twin-aisle & grand staircase on A380!).
   */
  public moveCabinAisle(forwardInput: number, strafeInput: number, dt: number) {
    if (this.mode !== 'cabin' || this.cabinSeatedSeatId) return;
    if (Math.abs(forwardInput) < 0.01 && Math.abs(strafeInput) < 0.01) return;

    const coreId = resolveCoreAircraftId(this.aircraftId);
    const d = this.getActiveDeckSpec();
    const speed = coreId === 'a380' ? 3.4 : coreId === 'es30' ? 1.85 : 2.6;
    const sinY = Math.sin(this.cabinLookYaw);
    const cosY = Math.cos(this.cabinLookYaw);

    const fwdX = -sinY;
    const fwdZ = -cosY;
    const rightX = cosY;
    const rightZ = -sinY;

    let dx = (fwdX * forwardInput + rightX * strafeInput) * speed * dt;
    let dz = (fwdZ * forwardInput + rightZ * strafeInput) * speed * dt;

    const mag = Math.hypot(dx, dz);
    if (mag > speed * dt) {
      dx = (dx / mag) * speed * dt;
      dz = (dz / mag) * speed * dt;
    }

    const nextZ = THREE.MathUtils.clamp(this.cabinTargetPos.z + dz, d.zMin, d.zMax);
    let nextX = this.cabinTargetPos.x + dx;
    let nextY = d.eyeY;

    if (coreId === 'a380') {
      // Allow wide free walking in the Forward Grand Lobby / Staircase (z < -13.6) and Aft Lounge (z > 8.4)!
      const inCrossLobby = nextZ < -13.4 || nextZ > 8.2;
      if (inCrossLobby) {
        const lobbyHalfW = this.cabinDeck === 1 ? 2.4 : 1.75;
        nextX = THREE.MathUtils.clamp(nextX, -lobbyHalfW, lobbyHalfW);
      } else {
        // Snap smoothly within left or right twin aisle
        const closestAisle =
          Math.abs(nextX - d.aislesX[0]) <= Math.abs(nextX - d.aislesX[1])
            ? d.aislesX[0]
            : d.aislesX[1];
        nextX = THREE.MathUtils.clamp(nextX, closestAisle - d.aisleHalfW, closestAisle + d.aisleHalfW);
      }

      // Interactive Grand Forward Staircase climb/descent between Floor 1 (-18.2) and Floor 2 (-14.7)!
      if (Math.abs(nextX) < 1.0 && nextZ >= -18.3 && nextZ <= -14.6) {
        const f1Eye = this.getActiveDeckSpec(1).eyeY;
        const f2Eye = this.getActiveDeckSpec(2).eyeY;
        const t = THREE.MathUtils.clamp((nextZ - -18.2) / (-14.7 - -18.2), 0, 1);
        nextY = THREE.MathUtils.lerp(f1Eye, f2Eye, t);
        if (this.cabinDeck === 1 && t > 0.78) {
          this.cabinDeck = 2;
        } else if (this.cabinDeck === 2 && t < 0.22) {
          this.cabinDeck = 1;
        }
      }
    } else {
      const aisleCenter = d.aislesX[0] ?? 0;
      const inEntry = Math.abs(nextZ - d.entryZ) < 1.1;
      const halfW = inEntry ? d.aisleHalfW * 1.85 : d.aisleHalfW;
      nextX = THREE.MathUtils.clamp(nextX, aisleCenter - halfW, aisleCenter + halfW);
    }

    this.cabinTargetPos.set(nextX, nextY, nextZ);
    this.cabinWalkBobPhase += dt * 7.5;
  }

  public onDrag(dx: number, dy: number) {
    const sensitivity = 0.0052;
    if (this.mode === 'cockpit' || this.mode === 'pilot-eye') {
      this.cockpitLookYaw = THREE.MathUtils.clamp(
        this.cockpitLookYaw - dx * sensitivity,
        -Math.PI,
        Math.PI
      );
      this.cockpitLookPitch = THREE.MathUtils.clamp(
        this.cockpitLookPitch - dy * sensitivity,
        -0.75,
        0.75
      );
    } else if (this.mode === 'cabin') {
      // Full 360-degree look inside the real cabin (look out left/right windows, overhead bins, cockpit door, seats!)
      this.cabinLookYaw -= dx * sensitivity;
      this.cabinLookPitch = THREE.MathUtils.clamp(
        this.cabinLookPitch - dy * sensitivity,
        -1.05,
        1.05
      );
    } else if (this.mode === 'chase' || this.mode === 'free') {
      this.orbitYaw -= dx * sensitivity;
      this.orbitPitch = THREE.MathUtils.clamp(
        this.orbitPitch + dy * sensitivity,
        -0.35,
        1.25
      );
    }
  }

  public onZoom(deltaY: number) {
    if (this.mode === 'chase' || this.mode === 'free') {
      this.distance = THREE.MathUtils.clamp(
        this.distance * (1 + deltaY * 0.0012),
        18,
        190
      );
    }
  }

  public resetSnap(_aircraftPos: THREE.Vector3, _aircraftQuat: THREE.Quaternion) {
    this.initialized = true;
  }

  public update(
    camera: THREE.PerspectiveCamera,
    aircraftPos: THREE.Vector3,
    aircraftQuat: THREE.Quaternion,
    towerWorldPos: THREE.Vector3 | null,
    _state: FlightState,
    groundElevLocalY: number,
    dt: number
  ) {
    if (!this.initialized) {
      this.initialized = true;
    }

    const coreId = resolveCoreAircraftId(this.aircraftId);
    const extraMeta = getExtraAircraftMeta(this.aircraftId);
    const visualScale = extraMeta?.visualScale ?? 1.0;
    const isA380 = coreId === 'a380';
    const isConcorde = coreId === 'concorde';
    const isB787 = coreId === 'b787_9';
    const scaleByAircraft: Record<CoreAircraftId, number> = {
      c172: 0.42,
      es30: 0.62,
      kingair350: 0.58,
      learjet45: 0.64,
      atr72: 0.78,
      b737_700: 0.94,
      a320: 0.98,
      b738: 1.0,
      b737_max8: 1.02,
      b787_9: 1.32,
      concorde: 1.24,
      a380: 1.58,
      cyberfly: 0.38,
    };
    const scale = (scaleByAircraft[coreId] || 1.0) * visualScale;

    _planeForward.set(0, 0, -1).applyQuaternion(aircraftQuat);
    _planeUp.set(0, 1, 0).applyQuaternion(aircraftQuat);

    // Dynamic supersonic + Concorde Turbo + Jet Shift Boost (Mach 1–2) + King Air Turbo FOV kick!
    const isConcordeTurbo = this.aircraftId === 'concorde' && Boolean(_state.concordeTurboActive);
    const isJetShiftBoost = this.aircraftId !== 'concorde' && Boolean(_state.concordeTurboActive);
    const isKingAirTurbo = this.aircraftId === 'kingair350' && Boolean(_state.kingAirTurboActive);
    const hyperWarp = isConcordeTurbo
      ? 1.0 + Math.min(0.45, Math.log10(Math.max(10, _state.iasKt / 1350)) * 0.18)
      : isJetShiftBoost
      ? THREE.MathUtils.clamp(0.32 + _state.mach * 0.28, 0.35, 0.92)
      : isKingAirTurbo
      ? 0.52
      : isConcorde && _state.iasKt > 320
      ? THREE.MathUtils.clamp((_state.iasKt - 320) / 960, 0, 1)
      : 0;
    const transonicBuffet =
      (isConcorde || isJetShiftBoost) && _state.mach > 0.9 && _state.mach < 1.16
        ? Math.sin(((THREE.MathUtils.clamp(_state.mach, 0.9, 1.16) - 0.9) / 0.26) * Math.PI)
        : 0;
    const takeoffShake = Math.max(0, _state.takeoffShakeIntensity ?? 0);
    const tNow = performance.now() * 0.001;
    const shakeX =
      takeoffShake > 0.01
        ? (Math.sin(tNow * 27.5) * 0.6 + Math.sin(tNow * 51.2) * 0.4) * takeoffShake
        : 0;
    const shakeY =
      takeoffShake > 0.01
        ? (Math.cos(tNow * 33.1) * 0.6 + Math.cos(tNow * 61.7) * 0.4) * takeoffShake
        : 0;

    const baseFov =
      this.mode === 'cockpit'
        ? 72
        : this.mode === 'pilot-eye'
        ? 62
        : this.mode === 'cabin'
        ? 68
        : this.mode === 'flyby'
        ? 44
        : this.mode === 'tower'
        ? 38
        : 52;
    const fovBonus =
      this.mode === 'flyby' || this.mode === 'tower'
        ? 0
        : this.mode === 'cabin' || this.mode === 'cockpit' || this.mode === 'pilot-eye'
        ? Math.min(22, Math.pow(hyperWarp, 0.85) * 14)
        : Math.min(36, Math.pow(hyperWarp, 0.85) * 24);
    const targetFov = baseFov + fovBonus;
    if (Math.abs(camera.fov - targetFov) > 0.04) {
      camera.fov = THREE.MathUtils.damp(camera.fov, targetFov, 4.5, Math.max(0.001, dt));
      camera.updateProjectionMatrix();
    }

    if (this.mode === 'chase') {
      if (_state.onGround && this.orbitPitch < 0.01) {
        this.orbitPitch = 0.01;
      }
      const dist = this.distance * scale;
      const cosP = Math.cos(this.orbitPitch);
      const sinP = Math.sin(this.orbitPitch);

      _offset
        .set(
          Math.sin(this.orbitYaw) * cosP * dist,
          sinP * dist + this.heightOffset * 0.48 * scale,
          Math.cos(this.orbitYaw) * cosP * dist
        )
        .applyQuaternion(aircraftQuat);

      _desiredPos.copy(aircraftPos).add(_offset);
      const minCamY = groundElevLocalY + 2.2;
      if (_desiredPos.y < minCamY) _desiredPos.y = minCamY;

      // Visceral takeoff climb air-instability shake + transonic/turbo micro-vibration
      if (hyperWarp > 0.03 || transonicBuffet > 0.02 || takeoffShake > 0.02) {
        const vib = Math.min(0.28, hyperWarp * 0.14 + transonicBuffet * 0.22);
        _desiredPos.x += Math.sin(tNow * 68) * vib + shakeX * 0.26 * scale;
        _desiredPos.y += Math.cos(tNow * 54) * vib + shakeY * 0.30 * scale;
      }

      _desiredLook
        .set(0, 1.55 * scale, -14 * scale)
        .applyQuaternion(aircraftQuat)
        .add(aircraftPos);

      camera.position.copy(_desiredPos);
      camera.up.copy(_planeUp);
      camera.lookAt(_desiredLook);
      return;
    }

    const cockpitCoords: Record<CoreAircraftId, { x: number; y: number; z: number }> = {
      c172: { x: -0.26, y: 0.42, z: -2.15 },
      kingair350: { x: -0.34, y: 0.56, z: -4.85 },
      learjet45: { x: -0.32, y: 0.52, z: -6.15 },
      es30: { x: -0.44, y: 0.56, z: -7.95 },
      atr72: { x: -0.46, y: 0.72, z: -10.85 },
      b737_700: { x: -0.48, y: 1.03, z: -14.25 },
      a320: { x: -0.48, y: 1.03, z: -16.21 },
      b738: { x: -0.48, y: 1.03, z: -16.21 },
      b737_max8: { x: -0.48, y: 1.06, z: -16.25 },
      b787_9: { x: -0.52, y: 1.48, z: -23.85 },
      concorde: { x: -0.46, y: 0.89, z: -19.66 },
      a380: { x: -0.52, y: 2.66, z: -29.88 },
      cyberfly: { x: -0.44, y: -0.1, z: -0.1 },
    };
    const baseCk = cockpitCoords[coreId] || cockpitCoords.b738;
    const ck = { x: baseCk.x, y: baseCk.y, z: baseCk.z };
    void isA380;
    void isB787;

    if (this.mode === 'cockpit') {
      _offset
        .set(
          ck.x + shakeX * 0.032 + (isKingAirTurbo ? Math.sin(tNow * 65) * 0.015 : 0),
          ck.y + shakeY * 0.038 + (isKingAirTurbo ? Math.cos(tNow * 58) * 0.015 : 0),
          ck.z
        )
        .applyQuaternion(aircraftQuat);
      camera.position.copy(aircraftPos).add(_offset);

      _euler.set(
        this.cockpitLookPitch + shakeY * 0.012,
        this.cockpitLookYaw + shakeX * 0.008,
        0,
        'YXZ'
      );
      _orbitQuat.setFromEuler(_euler);
      camera.quaternion.copy(aircraftQuat).multiply(_orbitQuat);
      camera.up.copy(_planeUp);
      return;
    }

    if (this.mode === 'pilot-eye') {
      _offset
        .set(ck.x + shakeX * 0.028, ck.y + 0.08 + shakeY * 0.034, ck.z - 0.45)
        .applyQuaternion(aircraftQuat);
      camera.position.copy(aircraftPos).add(_offset);

      _euler.set(
        this.cockpitLookPitch + shakeY * 0.011,
        this.cockpitLookYaw + shakeX * 0.008,
        0,
        'YXZ'
      );
      _orbitQuat.setFromEuler(_euler);
      camera.quaternion.copy(aircraftQuat).multiply(_orbitQuat);
      camera.up.copy(_planeUp);
      return;
    }

    if (this.mode === 'cabin') {
      // Physically inside the active aircraft's bespoke 3D cabin (natively sized per plane & floor!)
      const alpha = 1 - Math.exp(-Math.max(0.001, dt) * 10);
      this.cabinLocalPos.lerp(this.cabinTargetPos, alpha);

      const walkBob =
        !this.cabinSeatedSeatId && this.cabinLocalPos.distanceTo(this.cabinTargetPos) > 0.015
          ? Math.sin(this.cabinWalkBobPhase) * 0.025
          : 0;

      _offset
        .set(
          this.cabinLocalPos.x + shakeX * 0.028,
          this.cabinLocalPos.y + walkBob + shakeY * 0.034,
          this.cabinLocalPos.z
        )
        .applyQuaternion(aircraftQuat);
      camera.position.copy(aircraftPos).add(_offset);

      _euler.set(this.cabinLookPitch + shakeY * 0.009, this.cabinLookYaw, 0, 'YXZ');
      _orbitQuat.setFromEuler(_euler);
      camera.quaternion.copy(aircraftQuat).multiply(_orbitQuat);
      camera.up.copy(_planeUp);
      return;
    }

    if (this.mode === 'flyby') {
      const distSq = camera.position.distanceToSquared(aircraftPos);
      if (!this.flybyActive || distSq > 420 * 420) {
        const aheadDist = 185 * scale;
        const sideDist = 42 * scale;
        const upDist = 14 * scale;
        this.flybyAnchor
          .copy(aircraftPos)
          .addScaledVector(_planeForward, aheadDist)
          .add(new THREE.Vector3(sideDist, upDist, 0));
        this.flybyAnchor.y = Math.max(groundElevLocalY + 12, this.flybyAnchor.y);
        this.flybyActive = true;
      }
      camera.position.copy(this.flybyAnchor);
      camera.up.set(0, 1, 0);
      camera.lookAt(aircraftPos);
      return;
    }

    if (this.mode === 'wing') {
      _offset.set(-2.3 * scale, 0.72 * scale, 3.2 * scale).applyQuaternion(aircraftQuat);
      camera.position.copy(aircraftPos).add(_offset);
      _desiredLook
        .set(-15.5 * scale, -0.3 * scale, -1.6 * scale)
        .applyQuaternion(aircraftQuat)
        .add(aircraftPos);
      camera.up.copy(_planeUp);
      camera.lookAt(_desiredLook);
      return;
    }

    if (this.mode === 'nose') {
      _offset.set(4.8 * scale, 2.2 * scale, -32 * scale).applyQuaternion(aircraftQuat);
      _desiredPos.copy(aircraftPos).add(_offset);
      _desiredPos.y = Math.max(groundElevLocalY + 2.0, _desiredPos.y);
      camera.position.copy(_desiredPos);
      camera.up.copy(_planeUp);
      camera.lookAt(aircraftPos);
      return;
    }

    if (this.mode === 'gear') {
      _offset.set(1.6 * scale, -2.15 * scale, 5.5 * scale).applyQuaternion(aircraftQuat);
      camera.position.copy(aircraftPos).add(_offset);
      _desiredLook
        .set(0, -2.65 * scale, -15.5 * scale)
        .applyQuaternion(aircraftQuat)
        .add(aircraftPos);
      camera.up.copy(_planeUp);
      camera.lookAt(_desiredLook);
      return;
    }

    if (this.mode === 'rear') {
      _offset.set(0, 8.8 * scale, 21.5 * scale).applyQuaternion(aircraftQuat);
      camera.position.copy(aircraftPos).add(_offset);
      _desiredLook
        .set(0, 0.2 * scale, -26 * scale)
        .applyQuaternion(aircraftQuat)
        .add(aircraftPos);
      camera.up.copy(_planeUp);
      camera.lookAt(_desiredLook);
      return;
    }

    if (this.mode === 'tower') {
      if (towerWorldPos) {
        camera.position.copy(towerWorldPos);
      } else {
        camera.position.set(
          aircraftPos.x + 160,
          Math.max(groundElevLocalY + 38, aircraftPos.y + 15),
          aircraftPos.z + 160
        );
      }
      camera.up.set(0, 1, 0);
      camera.lookAt(aircraftPos);
      return;
    }

    if (this.mode === 'free') {
      const dist = this.distance * scale;
      const cosP = Math.cos(this.orbitPitch);
      const sinP = Math.sin(this.orbitPitch);
      _desiredPos.set(
        aircraftPos.x + Math.sin(this.orbitYaw) * cosP * dist,
        Math.max(groundElevLocalY + 2.0, aircraftPos.y + sinP * dist + 4 * scale),
        aircraftPos.z + Math.cos(this.orbitYaw) * cosP * dist
      );
      camera.position.copy(_desiredPos);
      camera.up.set(0, 1, 0);
      camera.lookAt(aircraftPos);
    }
  }
}
