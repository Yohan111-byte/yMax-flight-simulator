import * as THREE from 'three';

export type FlightTrainingDifficulty = 'rookie' | 'pro' | 'ace';

export interface FlightTrainingTelemetry {
  active: boolean;
  difficulty: FlightTrainingDifficulty;
  ringsPassed: number;
  ringsTotal: number;
  obstaclesHit: number;
  moneyEarned: number;
  score: number;
  combo: number;
  timeRemainingSec: number;
  nextRingDistM: number;
  nextRingAltDiffFt: number;
  statusBanner: string | null;
}

export interface FlightTrainingStepEvents {
  ringPassed?: { ringIndex: number; moneyReward: number; xpReward: number; combo: number };
  obstacleHit?: { penalty: number };
  completed?: { totalMoney: number; totalXp: number; score: number };
  expired?: boolean;
}

interface RingNode {
  x: number;
  y: number;
  z: number;
  headingRad: number;
  radiusM: number;
  passed: boolean;
  mesh: THREE.Group;
  ringMat: THREE.MeshStandardMaterial;
}

interface ObstacleNode {
  x: number;
  y: number;
  z: number;
  radiusM: number;
  hitCooldown: number;
  mesh: THREE.Group;
}

export class FlightTrainingCourseManager {
  public readonly root: THREE.Group;
  private rings: RingNode[] = [];
  private obstacles: ObstacleNode[] = [];
  private active = false;
  private difficulty: FlightTrainingDifficulty = 'rookie';
  private nextRingIndex = 0;
  private obstaclesHit = 0;
  private moneyEarned = 0;
  private score = 0;
  private combo = 0;
  private timeRemainingSec = 0;
  private statusBanner: string | null = null;
  private bannerTimer = 0;

  constructor() {
    this.root = new THREE.Group();
    this.root.visible = false;
  }

  public isActive(): boolean {
    return this.active;
  }

  public startCourse(
    startX: number,
    startY: number,
    startZ: number,
    headingRad: number,
    difficulty: FlightTrainingDifficulty = 'rookie'
  ): FlightTrainingTelemetry {
    this.clearMeshes();
    this.active = true;
    this.difficulty = difficulty;
    this.nextRingIndex = 0;
    this.obstaclesHit = 0;
    this.moneyEarned = 0;
    this.score = 0;
    this.combo = 0;
    this.timeRemainingSec = difficulty === 'ace' ? 160 : difficulty === 'pro' ? 190 : 220;
    this.statusBanner = 'FLY THROUGH GOLD RINGS & DODGE RED OBSTACLES!';
    this.bannerTimer = 4.5;
    this.root.visible = true;

    const ringCount = 10;
    const spacingM = difficulty === 'ace' ? 420 : difficulty === 'pro' ? 470 : 520;
    const ringRadiusM = difficulty === 'ace' ? 28 : difficulty === 'pro' ? 34 : 42;
    const baseY = Math.max(startY + 40, 140);

    let curX = startX + Math.sin(headingRad) * 380;
    let curZ = startZ - Math.cos(headingRad) * 380;
    let curY = baseY;
    let curH = headingRad;

    const obstacleMat = new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0xdc2626,
      emissiveIntensity: 2.2,
      roughness: 0.25,
    });
    const stripeMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xeab308,
      emissiveIntensity: 1.6,
      roughness: 0.3,
    });

    for (let i = 0; i < ringCount; i++) {
      // Gentle aerial slalom curves and elevation changes
      const sway = i === 0 ? 0 : Math.sin(i * 1.15) * (difficulty === 'ace' ? 0.26 : 0.16);
      curH += sway;
      if (i > 0) {
        curX += Math.sin(curH) * spacingM;
        curZ -= Math.cos(curH) * spacingM;
        curY = Math.max(120, baseY + Math.sin(i * 0.9) * (difficulty === 'ace' ? 95 : 55) + i * 12);
      }

      const ringGroup = new THREE.Group();
      ringGroup.position.set(curX, curY, curZ);
      ringGroup.rotation.y = Math.PI - curH;

      const ringMat = new THREE.MeshStandardMaterial({
        color: i === 0 ? 0xfacc15 : 0x38bdf8,
        emissive: i === 0 ? 0xf59e0b : 0x0284c7,
        emissiveIntensity: i === 0 ? 3.2 : 1.8,
        roughness: 0.2,
        metalness: 0.5,
      });

      const torus = new THREE.Mesh(
        new THREE.TorusGeometry(ringRadiusM, 2.2, 14, 42),
        ringMat
      );
      ringGroup.add(torus);

      // Subtle inner dashed halo ring for crisp depth perception
      const innerHalo = new THREE.Mesh(
        new THREE.TorusGeometry(ringRadiusM * 0.86, 0.55, 8, 32),
        new THREE.MeshBasicMaterial({
          color: 0xffffff,
          transparent: true,
          opacity: 0.45,
        })
      );
      ringGroup.add(innerHalo);

      this.root.add(ringGroup);
      this.rings.push({
        x: curX,
        y: curY,
        z: curZ,
        headingRad: curH,
        radiusM: ringRadiusM,
        passed: false,
        mesh: ringGroup,
        ringMat,
      });

      // Spawn 1–2 aerial red/yellow hazard obstacles between rings to dodge!
      if (i > 0) {
        const prev = this.rings[i - 1];
        const obsCount = difficulty === 'ace' ? 2 : 1;
        for (let o = 0; o < obsCount; o++) {
          const frac = obsCount === 2 ? (o === 0 ? 0.36 : 0.66) : 0.5;
          const lateralSign = (i + o) % 2 === 0 ? 1 : -1;
          const lateralOffset = lateralSign * (difficulty === 'ace' ? 22 : 34);
          const ox = prev.x + (curX - prev.x) * frac + Math.cos(curH) * lateralOffset;
          const oz = prev.z + (curZ - prev.z) * frac + Math.sin(curH) * lateralOffset;
          const oy = prev.y + (curY - prev.y) * frac + (o === 0 ? 8 : -10);

          const obsGroup = new THREE.Group();
          obsGroup.position.set(ox, oy, oz);

          // Glowing hazard sphere + spinning warning crossbars
          const core = new THREE.Mesh(new THREE.OctahedronGeometry(11.5, 1), obstacleMat);
          obsGroup.add(core);
          const barA = new THREE.Mesh(new THREE.BoxGeometry(36, 2.4, 2.4), stripeMat);
          obsGroup.add(barA);
          const barB = new THREE.Mesh(new THREE.BoxGeometry(2.4, 36, 2.4), stripeMat);
          obsGroup.add(barB);

          this.root.add(obsGroup);
          this.obstacles.push({
            x: ox,
            y: oy,
            z: oz,
            radiusM: 18,
            hitCooldown: 0,
            mesh: obsGroup,
          });
        }
      }
    }

    return this.getTelemetry(startX, startY, startZ);
  }

  public stopCourse(): void {
    this.active = false;
    this.clearMeshes();
    this.root.visible = false;
  }

  public update(
    planeX: number,
    planeY: number,
    planeZ: number,
    dt: number
  ): { telemetry: FlightTrainingTelemetry; events: FlightTrainingStepEvents } {
    const events: FlightTrainingStepEvents = {};
    if (!this.active) {
      return { telemetry: this.getTelemetry(planeX, planeY, planeZ), events };
    }

    this.timeRemainingSec = Math.max(0, this.timeRemainingSec - dt);
    if (this.bannerTimer > 0) {
      this.bannerTimer -= dt;
      if (this.bannerTimer <= 0) this.statusBanner = null;
    }

    // Rotate hazard obstacles smoothly
    for (const obs of this.obstacles) {
      obs.mesh.rotation.z += dt * 1.45;
      obs.mesh.rotation.y += dt * 0.7;
      if (obs.hitCooldown > 0) obs.hitCooldown -= dt;

      const dObs = Math.hypot(planeX - obs.x, planeY - obs.y, planeZ - obs.z);
      if (dObs < obs.radiusM && obs.hitCooldown <= 0) {
        obs.hitCooldown = 3.0;
        this.obstaclesHit += 1;
        this.combo = 0;
        const penalty = 100;
        this.score = Math.max(0, this.score - 150);
        this.statusBanner = `OBSTACLE CLIPPED! (-150 PTS · COMBO RESET)`;
        this.bannerTimer = 2.6;
        events.obstacleHit = { penalty };
      }
    }

    // Check active ring pass-through
    const currentRing = this.rings[this.nextRingIndex];
    if (currentRing) {
      currentRing.mesh.rotation.z += dt * 0.8;
      const dRing = Math.hypot(
        planeX - currentRing.x,
        planeY - currentRing.y,
        planeZ - currentRing.z
      );
      if (dRing <= currentRing.radiusM + 10) {
        currentRing.passed = true;
        currentRing.ringMat.color.setHex(0x10b981);
        currentRing.ringMat.emissive.setHex(0x059669);
        currentRing.ringMat.emissiveIntensity = 1.1;

        this.combo += 1;
        const diffMult = this.difficulty === 'ace' ? 1.8 : this.difficulty === 'pro' ? 1.4 : 1.0;
        const ringMoney = Math.round((250 + this.combo * 45) * diffMult);
        const ringXp = Math.round((90 + this.combo * 15) * diffMult);
        this.moneyEarned += ringMoney;
        this.score += Math.round((300 + this.combo * 60) * diffMult);

        events.ringPassed = {
          ringIndex: this.nextRingIndex + 1,
          moneyReward: ringMoney,
          xpReward: ringXp,
          combo: this.combo,
        };

        this.nextRingIndex += 1;
        if (this.nextRingIndex < this.rings.length) {
          const nextR = this.rings[this.nextRingIndex];
          nextR.ringMat.color.setHex(0xfacc15);
          nextR.ringMat.emissive.setHex(0xf59e0b);
          nextR.ringMat.emissiveIntensity = 3.5;
          this.statusBanner = `RING ${this.nextRingIndex}/${this.rings.length} CLEARED! +$${ringMoney} (${this.combo}x COMBO)`;
          this.bannerTimer = 2.4;
        } else {
          // Completed all 10 rings!
          const completionBonus = Math.round(
            (1500 + this.timeRemainingSec * 10 - this.obstaclesHit * 120) * diffMult
          );
          const safeBonus = Math.max(600, completionBonus);
          this.moneyEarned += safeBonus;
          this.score += safeBonus;
          this.active = false;
          this.statusBanner = `TRAINING COMPLETE! +$${this.moneyEarned.toLocaleString()} TOTAL EARNED!`;
          this.bannerTimer = 5.0;
          events.completed = {
            totalMoney: safeBonus,
            totalXp: Math.round(550 * diffMult),
            score: this.score,
          };
        }
      }
    }

    if (this.active && this.timeRemainingSec <= 0) {
      this.active = false;
      this.statusBanner = 'TRAINING TIME EXPIRED — GREAT EFFORT!';
      this.bannerTimer = 4.0;
      events.expired = true;
    }

    return { telemetry: this.getTelemetry(planeX, planeY, planeZ), events };
  }

  public getTelemetry(planeX: number, planeY: number, planeZ: number): FlightTrainingTelemetry {
    const nextR = this.rings[this.nextRingIndex];
    const nextDist = nextR
      ? Math.hypot(planeX - nextR.x, planeY - nextR.y, planeZ - nextR.z)
      : 0;
    const altDiffFt = nextR ? (nextR.y - planeY) * 3.28084 : 0;
    return {
      active: this.active,
      difficulty: this.difficulty,
      ringsPassed: this.nextRingIndex,
      ringsTotal: this.rings.length,
      obstaclesHit: this.obstaclesHit,
      moneyEarned: this.moneyEarned,
      score: this.score,
      combo: this.combo,
      timeRemainingSec: this.timeRemainingSec,
      nextRingDistM: nextDist,
      nextRingAltDiffFt: altDiffFt,
      statusBanner: this.statusBanner,
    };
  }

  private clearMeshes(): void {
    while (this.root.children.length > 0) {
      const child = this.root.children[0];
      this.root.remove(child);
      child.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          m.geometry?.dispose();
          if (Array.isArray(m.material)) m.material.forEach((mm) => mm.dispose());
          else m.material?.dispose();
        }
      });
    }
    this.rings = [];
    this.obstacles = [];
  }

  public dispose(): void {
    this.clearMeshes();
  }
}
