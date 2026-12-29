import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { TRAIN_BY_ID } from '../../maglev/data';
import { buildMaglevConsist } from '../../maglev/trainBuilder';
import { TrainId } from '../../maglev/types';

interface TrainPreviewCanvasProps {
  trainId: TrainId;
  locked?: boolean;
}

const isSoftwareGl = (() => {
  if (typeof document === 'undefined') return false;
  const gl = document.createElement('canvas').getContext('webgl2');
  if (!gl) return true;
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
  const gpu = String(gl.getParameter(param));
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
})();

export const TrainPreviewCanvas: React.FC<TrainPreviewCanvasProps> = ({ trainId, locked = false }) => {
  const mountRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const train = TRAIN_BY_ID[trainId];
    const width = Math.max(260, container.clientWidth);
    const height = Math.max(220, container.clientHeight);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#040a18');
    scene.fog = new THREE.FogExp2('#040a18', 0.012);

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.2, 300);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = locked ? 0.78 : 1.15;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmrem.dispose();

    // 3-point studio showroom rig
    const hemi = new THREE.HemisphereLight('#bae6fd', '#0b1326', 0.75);
    scene.add(hemi);

    const key = new THREE.DirectionalLight('#fff5e4', locked ? 1.1 : 1.85);
    key.position.set(16, 22, 18);
    scene.add(key);

    const rim = new THREE.DirectionalLight(train.accentColor, locked ? 1.2 : 1.6);
    rim.position.set(-16, 10, -14);
    scene.add(rim);

    // Showroom maglev guideway plinth
    const plinth = new THREE.Mesh(
      new THREE.BoxGeometry(5.6, 0.8, 72),
      new THREE.MeshStandardMaterial({ color: '#0f1c33', roughness: 0.45, metalness: 0.5 })
    );
    plinth.position.set(0, -0.45, -14);
    scene.add(plinth);

    const railGlow = new THREE.Mesh(
      new THREE.BoxGeometry(1.4, 0.08, 70),
      new THREE.MeshBasicMaterial({ color: train.accentColor })
    );
    railGlow.position.set(0, -0.02, -14);
    scene.add(railGlow);

    const gridFloor = new THREE.GridHelper(120, 40, '#0e7490', '#0c1a30');
    gridFloor.position.set(0, -0.86, -10);
    scene.add(gridFloor);

    // Build actual train consist
    const consist = buildMaglevConsist(train);
    consist.cars.forEach((car, idx) => {
      car.position.set(0, 0.06, consist.carOffsetsM[idx]);
    });
    scene.add(consist.root);

    // Interactive horizontal orbit drag + gentle turntable spin
    let yaw = 0.72;
    let pitch = 0.24;
    let zoom = 24;
    let dragging = false;
    let lastX = 0;
    let lastY = 0;

    const onPointerDown = (e: PointerEvent) => {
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
      yaw -= dx * 0.008;
      pitch = THREE.MathUtils.clamp(pitch + dy * 0.006, 0.08, 0.72);
    };
    const onPointerUp = () => {
      dragging = false;
    };
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      zoom = THREE.MathUtils.clamp(zoom + e.deltaY * 0.012, 13, 38);
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('wheel', onWheel, { passive: false });

    const onResize = () => {
      if (!mountRef.current) return;
      const w = Math.max(200, mountRef.current.clientWidth);
      const h = Math.max(180, mountRef.current.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    const ro = new ResizeObserver(onResize);
    ro.observe(container);

    let frameId = 0;
    let disposed = false;
    const clock = new THREE.Clock();

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const st = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (st === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 90);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const tick = () => {
      if (disposed) return;
      const dt = Math.min(0.05, clock.getDelta());
      if (!dragging && !isSoftwareGl) {
        yaw += dt * 0.24;
      }
      const focusZ = -4;
      camera.position.set(
        Math.sin(yaw) * Math.cos(pitch) * zoom,
        Math.sin(pitch) * zoom + 2.2,
        focusZ + Math.cos(yaw) * Math.cos(pitch) * zoom
      );
      camera.lookAt(0, 1.8, focusZ);
      renderer.render(scene, camera);

      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    };
    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      ro.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('wheel', onWheel);
      consist.dispose();
      envTex.dispose();
      renderer.dispose();
    };
  }, [trainId, locked]);

  return (
    <div
      ref={mountRef}
      className="relative w-full h-full min-h-[260px] cursor-grab active:cursor-grabbing select-none"
      aria-label="3D interactive train preview"
    />
  );
};
