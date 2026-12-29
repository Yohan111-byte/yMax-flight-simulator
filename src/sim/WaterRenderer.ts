import * as THREE from 'three';

/**
 * Animated physical ocean, lake, and river water surface shader.
 * Renders multi-directional Gerstner/sine surface waves, Fresnel sky reflection,
 * specular solar glitter path, and depth-tinted maritime coloration so water
 * looks and behaves like real water rather than flat painted terrain.
 */
export class WaterRenderer {
  public readonly mesh: THREE.Mesh;
  private material: THREE.ShaderMaterial;
  private uniforms: {
    uTime: { value: number };
    uSunDir: { value: THREE.Vector3 };
    uSunColor: { value: THREE.Color };
    uSkyColor: { value: THREE.Color };
    uDeepColor: { value: THREE.Color };
    uShallowColor: { value: THREE.Color };
    uWindSpeed: { value: number };
  };

  constructor() {
    this.uniforms = {
      uTime: { value: 0 },
      uSunDir: { value: new THREE.Vector3(0.4, 0.6, -0.5).normalize() },
      uSunColor: { value: new THREE.Color(0xfff4d6) },
      uSkyColor: { value: new THREE.Color(0x8ec5f0) },
      uDeepColor: { value: new THREE.Color(0x06233d) },
      uShallowColor: { value: new THREE.Color(0x0c4a6e) },
      uWindSpeed: { value: 10.0 },
    };

    this.material = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader: `
        uniform float uTime;
        uniform float uWindSpeed;
        varying vec3 vWorldPos;
        varying vec2 vUv;

        void main() {
          vUv = uv;
          vec4 worldPosition = modelMatrix * vec4(position, 1.0);
          float waveAmp = clamp(0.15 + uWindSpeed * 0.025, 0.15, 1.15);
          float w1 = sin(worldPosition.x * 0.018 + uTime * 1.45) * cos(worldPosition.z * 0.015 + uTime * 1.15);
          float w2 = sin(worldPosition.x * 0.042 - uTime * 1.9 + worldPosition.z * 0.036) * 0.5;
          worldPosition.y += (w1 + w2) * waveAmp;
          vWorldPos = worldPosition.xyz;
          gl_Position = projectionMatrix * viewMatrix * worldPosition;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uSunDir;
        uniform vec3 uSunColor;
        uniform vec3 uSkyColor;
        uniform vec3 uDeepColor;
        uniform vec3 uShallowColor;
        uniform float uWindSpeed;
        varying vec3 vWorldPos;
        varying vec2 vUv;

        void main() {
          // Multi-frequency procedural wave normal perturbation
          vec2 p = vWorldPos.xz * 0.045;
          float n1 = sin(p.x * 1.7 + uTime * 1.8) * cos(p.y * 1.5 - uTime * 1.3);
          float n2 = sin(p.x * 3.9 - uTime * 2.4 + p.y * 3.1) * 0.5;
          float n3 = cos(p.x * 8.2 + p.y * 7.4 + uTime * 3.1) * 0.25;
          float chop = clamp(0.06 + uWindSpeed * 0.003, 0.05, 0.16);

          vec3 normal = normalize(vec3((n1 + n2) * chop, 1.0, (n2 + n3) * chop));
          vec3 viewDir = normalize(cameraPosition - vWorldPos);

          // Schlick Fresnel reflection
          float cosTheta = max(dot(normal, viewDir), 0.0);
          float fresnel = pow(1.0 - cosTheta, 4.0);
          fresnel = clamp(0.08 + fresnel * 0.85, 0.08, 0.92);

          // Base ocean water color mixing deep & shallow crests
          float crest = clamp((n1 + n2) * 0.5 + 0.5, 0.0, 1.0);
          vec3 waterBase = mix(uDeepColor, uShallowColor, crest * 0.55);

          // Sky reflection blend
          vec3 col = mix(waterBase, uSkyColor * 0.88, fresnel * 0.68);

          // Sunlight specular reflection path & crisp glitter highlights
          vec3 halfVec = normalize(normalize(uSunDir) + viewDir);
          float spec = pow(max(dot(normal, halfVec), 0.0), 180.0);
          float broadSpec = pow(max(dot(normal, halfVec), 0.0), 24.0);
          col += uSunColor * (spec * 1.65 + broadSpec * 0.18);

          // Subtle whitecap foam in high winds
          if (uWindSpeed > 18.0 && crest > 0.82) {
            float foam = smoothstep(0.82, 0.98, crest) * clamp((uWindSpeed - 18.0) / 25.0, 0.0, 0.45);
            col = mix(col, vec3(0.92, 0.96, 1.0), foam);
          }

          gl_FragColor = vec4(col, 0.94);
        }
      `,
      transparent: true,
      depthWrite: true,
    });

    const geo = new THREE.PlaneGeometry(130000, 130000, 96, 96);
    geo.rotateX(-Math.PI / 2);
    this.mesh = new THREE.Mesh(geo, this.material);
    this.mesh.position.y = 0.25; // Sea level datum (0.25m MSL)
    this.mesh.receiveShadow = true;
  }

  public update(
    aircraftLocalPos: THREE.Vector3,
    sunDir: THREE.Vector3,
    sunColor: THREE.Color,
    skyHorizonColor: THREE.Color,
    windSpeedKt: number,
    dayFactor: number,
    dt: number
  ) {
    this.uniforms.uTime.value += dt;
    this.uniforms.uSunDir.value.copy(sunDir);
    this.uniforms.uSunColor.value.copy(sunColor);
    this.uniforms.uSkyColor.value.copy(skyHorizonColor);
    this.uniforms.uWindSpeed.value = windSpeedKt;

    this.uniforms.uDeepColor.value
      .setHex(0x031120)
      .lerp(new THREE.Color(0x072c4d), dayFactor);
    this.uniforms.uShallowColor.value
      .setHex(0x061f36)
      .lerp(new THREE.Color(0x0e5e8a), dayFactor);

    // Keep water plane horizontally centered on aircraft
    this.mesh.position.x = aircraftLocalPos.x;
    this.mesh.position.z = aircraftLocalPos.z;
  }

  public dispose() {
    this.mesh.geometry.dispose();
    this.material.dispose();
  }
}
