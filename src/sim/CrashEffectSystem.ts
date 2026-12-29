import * as THREE from 'three';
import { AircraftId, LiveryConfig } from '../types/flight';

interface DebrisPiece {
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  rot: THREE.Euler;
  angVel: THREE.Vector3;
  scale: THREE.Vector3;
  bounces: number;
  grounded: boolean;
  isHot: boolean;
  burnOrigin: boolean;
}

interface FireParticle {
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  age: number;
  maxAge: number;
  baseScale: number;
  originIdx: number;
}

interface SmokeParticle {
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  age: number;
  maxAge: number;
  baseScale: number;
  originIdx: number;
}

interface SparkParticle {
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  age: number;
  maxAge: number;
}

const _dummy = new THREE.Object3D();
const _color = new THREE.Color();

/**
 * High-impact 3D aircraft breakup, explosion fireball, persistent fire & billowing smoke system.
 * Uses InstancedMesh pooling so 450+ flying metal shards, chunks, flames, sparks, and smoke puffs
 * render smoothly at 60 FPS with zero runtime allocations during animation.
 */
export class CrashEffectSystem {
  public readonly group = new THREE.Group();
  public active = false;
  public elapsedSec = 0;
  public readonly crashCenter = new THREE.Vector3();
  private groundY = 0;

  private readonly metalCount = 150;
  private readonly chunkCount = 24;
  private readonly fireCount = 85;
  private readonly smokeCount = 115;
  private readonly sparkCount = 95;

  private metalMesh: THREE.InstancedMesh;
  private chunkMesh: THREE.InstancedMesh;
  private fireMesh: THREE.InstancedMesh;
  private smokeMesh: THREE.InstancedMesh;
  private sparkMesh: THREE.InstancedMesh;

  private fireballCore: THREE.Mesh;
  private fireballMat: THREE.MeshBasicMaterial;
  private shockwaveRing: THREE.Mesh;
  private shockwaveMat: THREE.MeshBasicMaterial;
  private scorchMark: THREE.Mesh;
  private fireLight: THREE.PointLight;

  private metalPieces: DebrisPiece[] = [];
  private majorChunks: DebrisPiece[] = [];
  private fireParticles: FireParticle[] = [];
  private smokeParticles: SmokeParticle[] = [];
  private sparkParticles: SparkParticle[] = [];
  private burnHotspots: THREE.Vector3[] = [];

  constructor() {
    this.group.visible = false;

    // 1. Small shattered aircraft fuselage/wing panels (150 jagged shards)
    const metalGeo = new THREE.BoxGeometry(1, 0.16, 1.35);
    const metalMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.45,
      metalness: 0.62,
    });
    this.metalMesh = new THREE.InstancedMesh(metalGeo, metalMat, this.metalCount);
    this.metalMesh.frustumCulled = false;
    this.group.add(this.metalMesh);

    // 2. Major structural wreckage chunks (broken wings, tail fin, engine nacelles, hull rings)
    const chunkGeo = new THREE.DodecahedronGeometry(1.0, 0);
    const chunkMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.58,
      metalness: 0.45,
    });
    this.chunkMesh = new THREE.InstancedMesh(chunkGeo, chunkMat, this.chunkCount);
    this.chunkMesh.frustumCulled = false;
    this.group.add(this.chunkMesh);

    // 3. Blazing volumetric flame plumes (additive glow)
    const fireGeo = new THREE.DodecahedronGeometry(1.0, 1);
    const fireMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.fireMesh = new THREE.InstancedMesh(fireGeo, fireMat, this.fireCount);
    this.fireMesh.frustumCulled = false;
    this.group.add(this.fireMesh);

    // 4. Towering thick black/charcoal smoke plumes
    const smokeGeo = new THREE.IcosahedronGeometry(1.0, 1);
    const smokeMat = new THREE.MeshStandardMaterial({
      color: 0x1c1e22,
      roughness: 0.98,
      metalness: 0.0,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    });
    this.smokeMesh = new THREE.InstancedMesh(smokeGeo, smokeMat, this.smokeCount);
    this.smokeMesh.frustumCulled = false;
    this.group.add(this.smokeMesh);

    // 5. Incandescent orange sparks & flying embers
    const sparkGeo = new THREE.BoxGeometry(0.24, 0.24, 1.15);
    const sparkMat = new THREE.MeshBasicMaterial({
      color: 0xffaa22,
      transparent: true,
      opacity: 0.96,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.sparkMesh = new THREE.InstancedMesh(sparkGeo, sparkMat, this.sparkCount);
    this.sparkMesh.frustumCulled = false;
    this.group.add(this.sparkMesh);

    // 6. Initial detonation fireball sphere
    this.fireballMat = new THREE.MeshBasicMaterial({
      color: 0xffcc55,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.fireballCore = new THREE.Mesh(
      new THREE.SphereGeometry(1, 18, 14),
      this.fireballMat
    );
    this.group.add(this.fireballCore);

    // 7. Ground shockwave ring
    this.shockwaveMat = new THREE.MeshBasicMaterial({
      color: 0xff8822,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.shockwaveRing = new THREE.Mesh(
      new THREE.RingGeometry(0.65, 1.0, 32),
      this.shockwaveMat
    );
    this.shockwaveRing.rotation.x = -Math.PI / 2;
    this.group.add(this.shockwaveRing);

    // 8. Ground blast scorch mark
    const scorchCanvas = document.createElement('canvas');
    scorchCanvas.width = 256;
    scorchCanvas.height = 256;
    const sctx = scorchCanvas.getContext('2d')!;
    const grad = sctx.createRadialGradient(128, 128, 12, 128, 128, 124);
    grad.addColorStop(0, 'rgba(8, 8, 10, 0.92)');
    grad.addColorStop(0.55, 'rgba(22, 16, 12, 0.65)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    sctx.fillStyle = grad;
    sctx.fillRect(0, 0, 256, 256);
    const scorchTex = new THREE.CanvasTexture(scorchCanvas);
    scorchTex.colorSpace = THREE.SRGBColorSpace;

    this.scorchMark = new THREE.Mesh(
      new THREE.PlaneGeometry(54, 54),
      new THREE.MeshBasicMaterial({
        map: scorchTex,
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -6,
      })
    );
    this.scorchMark.rotation.x = -Math.PI / 2;
    this.group.add(this.scorchMark);

    // 9. Flickering intense explosion/fire illumination
    this.fireLight = new THREE.PointLight(0xff6b1a, 0, 180, 1.5);
    this.group.add(this.fireLight);

    // Pre-allocate arrays
    for (let i = 0; i < this.metalCount; i++) {
      this.metalPieces.push({
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        rot: new THREE.Euler(),
        angVel: new THREE.Vector3(),
        scale: new THREE.Vector3(1, 1, 1),
        bounces: 0,
        grounded: false,
        isHot: false,
        burnOrigin: false,
      });
    }
    for (let i = 0; i < this.chunkCount; i++) {
      this.majorChunks.push({
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        rot: new THREE.Euler(),
        angVel: new THREE.Vector3(),
        scale: new THREE.Vector3(1, 1, 1),
        bounces: 0,
        grounded: false,
        isHot: false,
        burnOrigin: false,
      });
    }
    for (let i = 0; i < this.fireCount; i++) {
      this.fireParticles.push({
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        age: 0,
        maxAge: 1,
        baseScale: 2,
        originIdx: 0,
      });
    }
    for (let i = 0; i < this.smokeCount; i++) {
      this.smokeParticles.push({
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        age: 0,
        maxAge: 4,
        baseScale: 4,
        originIdx: 0,
      });
    }
    for (let i = 0; i < this.sparkCount; i++) {
      this.sparkParticles.push({
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        age: 0,
        maxAge: 1.5,
      });
    }
  }

  public trigger(
    impactPos: THREE.Vector3,
    impactVelWorld: THREE.Vector3,
    groundElevationM: number,
    aircraftId: AircraftId,
    livery: LiveryConfig
  ) {
    this.active = true;
    this.elapsedSec = 0;
    this.groundY = Math.min(impactPos.y - 0.5, groundElevationM + 0.35);
    this.crashCenter.set(impactPos.x, Math.max(impactPos.y, this.groundY + 1.5), impactPos.z);
    this.group.visible = true;

    const scaleMult = aircraftId === 'a380' ? 1.65 : aircraftId === 'concorde' ? 1.25 : 1.0;
    const fwdMom = impactVelWorld.clone().multiplyScalar(0.42);
    if (fwdMom.length() > 62) fwdMom.setLength(62);
    fwdMom.y = Math.max(4, Math.abs(fwdMom.y) * 0.35);

    this.scorchMark.position.set(impactPos.x, this.groundY + 0.25, impactPos.z);
    this.scorchMark.scale.setScalar(scaleMult * 1.15);

    this.fireballCore.position.copy(this.crashCenter);
    this.shockwaveRing.position.set(impactPos.x, this.groundY + 0.6, impactPos.z);
    this.fireLight.position.set(impactPos.x, this.groundY + 6.5, impactPos.z);

    const colTop = new THREE.Color(livery.fuselageTop);
    const colAccent = new THREE.Color(livery.accentStripe);
    const colTail = new THREE.Color(livery.tailPrimary);
    const colChar = new THREE.Color(0x1f242c);
    const colHot = new THREE.Color(0xff5511);

    // Build 7 persistent burning hotspots scattered across the wreckage field
    this.burnHotspots = [
      new THREE.Vector3(impactPos.x, this.groundY + 0.8, impactPos.z),
    ];

    // 1. Initialize 150 flying metal fuselage/wing shards
    for (let i = 0; i < this.metalCount; i++) {
      const p = this.metalPieces[i];
      const angle = Math.random() * Math.PI * 2;
      const spread = (2 + Math.random() * 14) * scaleMult;
      p.pos.set(
        impactPos.x + Math.cos(angle) * spread * 0.45,
        Math.max(this.groundY + 1.0, impactPos.y + (Math.random() - 0.3) * 5 * scaleMult),
        impactPos.z + Math.sin(angle) * spread * 0.45
      );

      const burstSpd = (12 + Math.random() * 44) * (0.85 + scaleMult * 0.25);
      p.vel.set(
        fwdMom.x * (0.5 + Math.random() * 0.9) + Math.cos(angle) * burstSpd,
        8 + Math.random() * 32,
        fwdMom.z * (0.5 + Math.random() * 0.9) + Math.sin(angle) * burstSpd
      );
      p.rot.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
      p.angVel.set(
        (Math.random() - 0.5) * 14,
        (Math.random() - 0.5) * 14,
        (Math.random() - 0.5) * 14
      );
      p.scale.set(
        (0.55 + Math.random() * 2.4) * scaleMult,
        (0.4 + Math.random() * 1.4) * scaleMult,
        (0.65 + Math.random() * 2.8) * scaleMult
      );
      p.bounces = 0;
      p.grounded = false;
      p.isHot = i % 6 === 0;
      p.burnOrigin = false;

      if (p.isHot) {
        _color.copy(colHot);
      } else if (i % 5 === 0) {
        _color.copy(colTail).lerp(colChar, 0.35);
      } else if (i % 4 === 0) {
        _color.copy(colAccent).lerp(colChar, 0.25);
      } else if (i % 3 === 0) {
        _color.copy(colChar);
      } else {
        _color.copy(colTop).lerp(colChar, 0.22 + Math.random() * 0.35);
      }
      this.metalMesh.setColorAt(i, _color);
    }
    if (this.metalMesh.instanceColor) this.metalMesh.instanceColor.needsUpdate = true;

    // 2. Initialize 24 large structural wreckage chunks (wing slabs, engine pods, fuselage sections)
    for (let i = 0; i < this.chunkCount; i++) {
      const c = this.majorChunks[i];
      const angle = (i / this.chunkCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.4;
      c.pos.set(
        impactPos.x + Math.cos(angle) * 4 * scaleMult,
        Math.max(this.groundY + 1.5, impactPos.y + Math.random() * 3.5),
        impactPos.z + Math.sin(angle) * 4 * scaleMult
      );

      const spd = 8 + Math.random() * 24;
      c.vel.set(
        fwdMom.x * (0.4 + Math.random() * 0.8) + Math.cos(angle) * spd,
        5 + Math.random() * 16,
        fwdMom.z * (0.4 + Math.random() * 0.8) + Math.sin(angle) * spd
      );
      c.rot.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
      c.angVel.set(
        (Math.random() - 0.5) * 6,
        (Math.random() - 0.5) * 6,
        (Math.random() - 0.5) * 6
      );

      // Vary chunk shapes: flat wing slabs, cylindrical engine nacelles, hull rings
      if (i % 3 === 0) {
        c.scale.set(4.5 * scaleMult, 0.75 * scaleMult, 2.4 * scaleMult); // Broken wing section
      } else if (i % 3 === 1) {
        c.scale.set(2.2 * scaleMult, 2.0 * scaleMult, 3.8 * scaleMult); // Fuselage / engine nacelle
      } else {
        c.scale.set(1.2 * scaleMult, 3.4 * scaleMult, 2.5 * scaleMult); // Tail fin / stabilizer piece
      }
      c.bounces = 0;
      c.grounded = false;
      c.burnOrigin = i < 6;

      if (i < 6) {
        this.burnHotspots.push(c.pos.clone());
      }

      if (i % 4 === 0) _color.copy(colTail).lerp(colChar, 0.4);
      else if (i % 3 === 0) _color.copy(colChar);
      else _color.copy(colTop).lerp(colChar, 0.45);
      this.chunkMesh.setColorAt(i, _color);
    }
    if (this.chunkMesh.instanceColor) this.chunkMesh.instanceColor.needsUpdate = true;

    // 3. Initialize fire particles
    for (let i = 0; i < this.fireCount; i++) {
      const f = this.fireParticles[i];
      f.originIdx = i % this.burnHotspots.length;
      f.maxAge = 0.55 + Math.random() * 1.05;
      f.age = Math.random() * f.maxAge;
      f.baseScale = (2.0 + Math.random() * 4.5) * scaleMult;
      this.respawnFireParticle(f, scaleMult);
    }

    // 4. Initialize towering smoke particles
    for (let i = 0; i < this.smokeCount; i++) {
      const s = this.smokeParticles[i];
      s.originIdx = i % this.burnHotspots.length;
      s.maxAge = 3.2 + Math.random() * 3.8;
      s.age = Math.random() * s.maxAge * 0.65;
      s.baseScale = (3.4 + Math.random() * 5.2) * scaleMult;
      this.respawnSmokeParticle(s, scaleMult);
    }

    // 5. Initialize incandescent sparks
    for (let i = 0; i < this.sparkCount; i++) {
      const sp = this.sparkParticles[i];
      const ang = Math.random() * Math.PI * 2;
      const spd = 16 + Math.random() * 56;
      sp.pos.copy(this.crashCenter);
      sp.vel.set(
        fwdMom.x * 0.6 + Math.cos(ang) * spd,
        10 + Math.random() * 36,
        fwdMom.z * 0.6 + Math.sin(ang) * spd
      );
      sp.age = 0;
      sp.maxAge = 0.9 + Math.random() * 1.9;
    }
  }

  private respawnFireParticle(f: FireParticle, scaleMult = 1) {
    const origin = this.burnHotspots[f.originIdx] || this.crashCenter;
    const rad = (0.8 + Math.random() * 5.2) * scaleMult;
    const ang = Math.random() * Math.PI * 2;
    f.pos.set(
      origin.x + Math.cos(ang) * rad,
      this.groundY + 0.5 + Math.random() * 1.8,
      origin.z + Math.sin(ang) * rad
    );
    f.vel.set(
      (Math.random() - 0.5) * 4.5,
      5.5 + Math.random() * 11.5,
      (Math.random() - 0.5) * 4.5
    );
  }

  private respawnSmokeParticle(s: SmokeParticle, scaleMult = 1) {
    const origin = this.burnHotspots[s.originIdx] || this.crashCenter;
    const rad = (1.2 + Math.random() * 6.5) * scaleMult;
    const ang = Math.random() * Math.PI * 2;
    s.pos.set(
      origin.x + Math.cos(ang) * rad,
      this.groundY + 2.2 + Math.random() * 2.5,
      origin.z + Math.sin(ang) * rad
    );
    s.vel.set(
      (Math.random() - 0.5) * 4.0,
      7.0 + Math.random() * 9.5,
      (Math.random() - 0.5) * 4.0
    );
  }

  public shiftOrigin(dx: number, dz: number) {
    if (!this.active) return;
    this.crashCenter.x += dx;
    this.crashCenter.z += dz;
    this.scorchMark.position.x += dx;
    this.scorchMark.position.z += dz;
    this.fireballCore.position.x += dx;
    this.fireballCore.position.z += dz;
    this.shockwaveRing.position.x += dx;
    this.shockwaveRing.position.z += dz;
    this.fireLight.position.x += dx;
    this.fireLight.position.z += dz;
    for (const h of this.burnHotspots) {
      h.x += dx;
      h.z += dz;
    }
    for (const p of this.metalPieces) {
      p.pos.x += dx;
      p.pos.z += dz;
    }
    for (const c of this.majorChunks) {
      c.pos.x += dx;
      c.pos.z += dz;
    }
    for (const f of this.fireParticles) {
      f.pos.x += dx;
      f.pos.z += dz;
    }
    for (const s of this.smokeParticles) {
      s.pos.x += dx;
      s.pos.z += dz;
    }
    for (const sp of this.sparkParticles) {
      sp.pos.x += dx;
      sp.pos.z += dz;
    }
  }

  public clear() {
    this.active = false;
    this.elapsedSec = 0;
    this.group.visible = false;
    this.fireLight.intensity = 0;
  }

  public update(dt: number, windX = 2.5, windZ = -1.5) {
    if (!this.active || dt <= 0) return;
    const stepDt = Math.min(0.05, dt);
    this.elapsedSec += stepDt;

    // 1. Initial expanding detonation fireball + ground shockwave ring
    if (this.elapsedSec < 1.85) {
      const t = this.elapsedSec / 1.85;
      const fbRadius = 3.5 + Math.pow(t, 0.45) * 28;
      this.fireballCore.visible = true;
      this.fireballCore.scale.set(fbRadius, fbRadius * 0.85, fbRadius);
      this.fireballCore.position.y = this.groundY + fbRadius * 0.45;
      this.fireballMat.opacity = Math.max(0, (1 - t) * (1 - t) * 0.95);
      this.fireballMat.color.setHex(t < 0.22 ? 0xfff5cc : t < 0.55 ? 0xff9922 : 0xd9380a);

      const ringR = 4 + t * 88;
      this.shockwaveRing.visible = true;
      this.shockwaveRing.scale.set(ringR, ringR, 1);
      this.shockwaveMat.opacity = Math.max(0, (1 - t) * 0.72);
    } else {
      this.fireballCore.visible = false;
      this.shockwaveRing.visible = false;
    }

    // Flickering fire PointLight
    const flicker =
      0.78 +
      0.22 * Math.sin(this.elapsedSec * 23.0) * Math.cos(this.elapsedSec * 13.7);
    const blastBoost = this.elapsedSec < 0.8 ? (1 - this.elapsedSec / 0.8) * 160 : 0;
    this.fireLight.intensity = (55 * flicker + blastBoost);

    // 2. Step 150 shattered metal debris shards with gravity, tumbling & ground bounce
    const updateDebrisList = (
      list: DebrisPiece[],
      mesh: THREE.InstancedMesh,
      updateHotspots: boolean
    ) => {
      for (let i = 0; i < list.length; i++) {
        const p = list[i];
        if (!p.grounded) {
          p.vel.y -= 14.5 * stepDt;
          p.vel.x *= Math.max(0, 1 - 0.14 * stepDt);
          p.vel.z *= Math.max(0, 1 - 0.14 * stepDt);
          p.pos.addScaledVector(p.vel, stepDt);

          p.rot.x += p.angVel.x * stepDt;
          p.rot.y += p.angVel.y * stepDt;
          p.rot.z += p.angVel.z * stepDt;

          const floorY = this.groundY + Math.min(p.scale.y * 0.4, 0.85);
          if (p.pos.y <= floorY) {
            p.pos.y = floorY;
            if (Math.abs(p.vel.y) > 2.8 && p.bounces < 3) {
              p.vel.y = -p.vel.y * 0.34;
              p.vel.x *= 0.62;
              p.vel.z *= 0.62;
              p.angVel.multiplyScalar(0.65);
              p.bounces++;
            } else {
              p.vel.y = 0;
              p.vel.x *= Math.max(0, 1 - 4.2 * stepDt);
              p.vel.z *= Math.max(0, 1 - 4.2 * stepDt);
              p.angVel.multiplyScalar(Math.max(0, 1 - 5.5 * stepDt));
              if (Math.hypot(p.vel.x, p.vel.z) < 0.35) {
                p.grounded = true;
              }
            }
          }
        }

        if (updateHotspots && p.burnOrigin && i + 1 < this.burnHotspots.length) {
          this.burnHotspots[i + 1].copy(p.pos);
        }

        _dummy.position.copy(p.pos);
        _dummy.rotation.copy(p.rot);
        _dummy.scale.copy(p.scale);
        _dummy.updateMatrix();
        mesh.setMatrixAt(i, _dummy.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
    };

    updateDebrisList(this.metalPieces, this.metalMesh, false);
    updateDebrisList(this.majorChunks, this.chunkMesh, true);

    // 3. Step blazing flames
    for (let i = 0; i < this.fireCount; i++) {
      const f = this.fireParticles[i];
      f.age += stepDt;
      if (f.age >= f.maxAge) {
        f.age = 0;
        this.respawnFireParticle(f);
      }
      const life = f.age / f.maxAge;
      f.pos.x += (f.vel.x + windX * 0.35) * stepDt;
      f.pos.y += f.vel.y * stepDt;
      f.pos.z += (f.vel.z + windZ * 0.35) * stepDt;

      const s = f.baseScale * (0.45 + Math.sin(life * Math.PI) * 1.15) * (1 - life * 0.45);
      _dummy.position.copy(f.pos);
      _dummy.rotation.set(f.age * 2.2, f.age * 1.7, i);
      _dummy.scale.set(s * 0.85, s * 1.35, s * 0.85);
      _dummy.updateMatrix();
      this.fireMesh.setMatrixAt(i, _dummy.matrix);

      // Flame color shifts from bright yellow-white core -> fiery orange -> deep crimson
      if (life < 0.28) _color.setHex(0xfff08a);
      else if (life < 0.65) _color.setHex(0xff6b12);
      else _color.setHex(0xb91c1c);
      this.fireMesh.setColorAt(i, _color);
    }
    this.fireMesh.instanceMatrix.needsUpdate = true;
    if (this.fireMesh.instanceColor) this.fireMesh.instanceColor.needsUpdate = true;

    // 4. Step towering billowing black smoke plumes
    for (let i = 0; i < this.smokeCount; i++) {
      const s = this.smokeParticles[i];
      s.age += stepDt;
      if (s.age >= s.maxAge) {
        s.age = 0;
        this.respawnSmokeParticle(s);
      }
      const life = s.age / s.maxAge;
      s.pos.x += (s.vel.x + windX * (0.6 + life * 1.2)) * stepDt;
      s.pos.y += s.vel.y * (1 - life * 0.25) * stepDt;
      s.pos.z += (s.vel.z + windZ * (0.6 + life * 1.2)) * stepDt;

      const sz = s.baseScale * (0.55 + life * 2.65);
      _dummy.position.copy(s.pos);
      _dummy.rotation.set(s.age * 0.5, i * 0.7, s.age * 0.35);
      _dummy.scale.set(sz, sz * 0.9, sz);
      _dummy.updateMatrix();
      this.smokeMesh.setMatrixAt(i, _dummy.matrix);

      const shade = 0.08 + life * 0.16;
      _color.setRGB(shade, shade * 0.98, shade * 0.96);
      this.smokeMesh.setColorAt(i, _color);
    }
    this.smokeMesh.instanceMatrix.needsUpdate = true;
    if (this.smokeMesh.instanceColor) this.smokeMesh.instanceColor.needsUpdate = true;

    // 5. Step incandescent glowing sparks & embers
    for (let i = 0; i < this.sparkCount; i++) {
      const sp = this.sparkParticles[i];
      sp.age += stepDt;
      if (sp.age >= sp.maxAge) {
        // Re-emit rising glowing embers from the burning wreckage continuously
        const origin = this.burnHotspots[i % this.burnHotspots.length] || this.crashCenter;
        sp.pos.set(
          origin.x + (Math.random() - 0.5) * 10,
          this.groundY + 1.0 + Math.random() * 2,
          origin.z + (Math.random() - 0.5) * 10
        );
        sp.vel.set(
          (Math.random() - 0.5) * 9 + windX * 0.6,
          7 + Math.random() * 14,
          (Math.random() - 0.5) * 9 + windZ * 0.6
        );
        sp.age = 0;
        sp.maxAge = 0.75 + Math.random() * 1.3;
      }
      sp.vel.y -= 9.5 * stepDt;
      sp.pos.addScaledVector(sp.vel, stepDt);
      if (sp.pos.y < this.groundY + 0.15) {
        sp.pos.y = this.groundY + 0.15;
        sp.vel.y = Math.abs(sp.vel.y) * 0.35;
      }

      const life = sp.age / sp.maxAge;
      const sc = Math.max(0.05, 1.0 - life * 0.85);
      _dummy.position.copy(sp.pos);
      _dummy.lookAt(
        sp.pos.x + sp.vel.x,
        sp.pos.y + sp.vel.y,
        sp.pos.z + sp.vel.z
      );
      _dummy.scale.set(sc, sc, sc * 1.6);
      _dummy.updateMatrix();
      this.sparkMesh.setMatrixAt(i, _dummy.matrix);
    }
    this.sparkMesh.instanceMatrix.needsUpdate = true;
  }

  public dispose() {
    this.metalMesh.geometry.dispose();
    (this.metalMesh.material as THREE.Material).dispose();
    this.chunkMesh.geometry.dispose();
    (this.chunkMesh.material as THREE.Material).dispose();
    this.fireMesh.geometry.dispose();
    (this.fireMesh.material as THREE.Material).dispose();
    this.smokeMesh.geometry.dispose();
    (this.smokeMesh.material as THREE.Material).dispose();
    this.sparkMesh.geometry.dispose();
    (this.sparkMesh.material as THREE.Material).dispose();
    this.fireballCore.geometry.dispose();
    this.fireballMat.dispose();
    this.shockwaveRing.geometry.dispose();
    this.shockwaveMat.dispose();
    this.scorchMark.geometry.dispose();
    const sm = this.scorchMark.material as THREE.MeshBasicMaterial;
    sm.map?.dispose();
    sm.dispose();
  }
}
