import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { ShieldCheck, ShieldAlert } from 'lucide-react';

interface VerificationSeal3DProps {
  state: 'idle' | 'valid' | 'revoked' | 'not_found';
}

export const VerificationSeal3D: React.FC<VerificationSeal3DProps> = ({ state }) => {
  const mountRef = useRef<HTMLDivElement>(null);
  const stateRef = useRef(state);
  stateRef.current = state;
  const burstRef = useRef(0);
  const renderOnceRef = useRef<(() => void) | null>(null);
  const [webglFailed, setWebglFailed] = useState(false);

  useEffect(() => {
    burstRef.current = 1.0;
    renderOnceRef.current?.();
  }, [state]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let disposed = false;
    let rafId = 0;
    let timerId = 0;
    let renderer: THREE.WebGLRenderer | null = null;
    let scene: THREE.Scene | null = null;
    let triggerSpin: (() => void) | null = null;

    let outerRingGeo: THREE.BufferGeometry | null = null;
    let outerRingMat: THREE.Material | null = null;
    let innerDiscGeo: THREE.BufferGeometry | null = null;
    let innerDiscMat: THREE.MeshStandardMaterial | null = null;
    let coreGeo: THREE.BufferGeometry | null = null;
    let coreMat: THREE.MeshPhysicalMaterial | null = null;

    try {
      const isSoftwareGl = (() => {
        try {
          const probe = document.createElement('canvas').getContext('webgl2');
          if (!probe) return true;
          const ext = probe.getExtension('WEBGL_debug_renderer_info');
          const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
          const gpu = String(probe.getParameter(param));
          probe.getExtension('WEBGL_lose_context')?.loseContext();
          return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
        } catch {
          return true;
        }
      })();

      const width = container.clientWidth || 180;
      const height = container.clientHeight || 180;

      scene = new THREE.Scene();
      scene.background = new THREE.Color(0xf8fafc);

      const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 30);
      camera.position.set(0, 0.2, 4.2);

      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.1;
      renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
      renderer.setSize(width, height);
      container.appendChild(renderer.domElement);

      if (!isSoftwareGl) {
        const pmrem = new THREE.PMREMGenerator(renderer);
        scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
        pmrem.dispose();
      }

      const hemi = new THREE.HemisphereLight(0xffffff, 0xcbd5e1, 1.0);
      scene.add(hemi);
      const key = new THREE.DirectionalLight(0xfff7ed, 2.0);
      key.position.set(3, 5, 4);
      scene.add(key);

      const sealGroup = new THREE.Group();
      scene.add(sealGroup);

      outerRingGeo = new THREE.TorusGeometry(0.95, 0.11, 20, 48);
      outerRingMat = new THREE.MeshPhysicalMaterial({
        color: 0x111827,
        metalness: 0.8,
        roughness: 0.2,
        clearcoat: 0.8,
      });
      const outerRing = new THREE.Mesh(outerRingGeo, outerRingMat);
      sealGroup.add(outerRing);

      innerDiscGeo = new THREE.CylinderGeometry(0.84, 0.84, 0.14, 40);
      innerDiscGeo.rotateX(Math.PI / 2);
      innerDiscMat = new THREE.MeshStandardMaterial({
        color: 0x0e7c3a,
        metalness: 0.55,
        roughness: 0.28,
      });
      const innerDisc = new THREE.Mesh(innerDiscGeo, innerDiscMat);
      sealGroup.add(innerDisc);

      coreGeo = new THREE.OctahedronGeometry(0.38, 0);
      coreMat = new THREE.MeshPhysicalMaterial({
        color: 0xdf5200,
        metalness: 0.85,
        roughness: 0.18,
        clearcoat: 1.0,
      });
      const coreMesh = new THREE.Mesh(coreGeo, coreMat);
      coreMesh.position.z = 0.16;
      sealGroup.add(coreMesh);

      const clock = new THREE.Clock();

      const draw = () => {
        if (disposed || !renderer || !scene || !innerDiscMat || !coreMat) return;
        const dt = Math.min(clock.getDelta(), 0.05);
        const curState = stateRef.current;

        const ringColor =
          curState === 'valid'
            ? 0x0e7c3a
            : curState === 'revoked' || curState === 'not_found'
            ? 0xdc2626
            : 0xdf5200;
        innerDiscMat.color.setHex(ringColor);
        coreMat.color.setHex(
          curState === 'valid' ? 0xf97316 : curState === 'revoked' ? 0xf87171 : 0xfde047,
        );

        if (burstRef.current > 0.01) {
          sealGroup.rotation.y += dt * (2.5 + burstRef.current * 8.0);
          burstRef.current = THREE.MathUtils.damp(burstRef.current, 0, 3.5, dt);
        } else if (!isSoftwareGl) {
          sealGroup.rotation.y = Math.sin(clock.elapsedTime * 0.8) * 0.25;
        }
        coreMesh.rotation.z += dt * 0.8;

        renderer.render(scene, camera);
      };

      const scheduleSoftwareStep = () => {
        if (disposed || timerId) return;
        timerId = window.setTimeout(() => {
          timerId = 0;
          if (disposed) return;
          draw();
          if (burstRef.current > 0.02) {
            scheduleSoftwareStep();
          }
        }, 60);
      };

      renderOnceRef.current = () => {
        draw();
        if (isSoftwareGl) scheduleSoftwareStep();
      };

      triggerSpin = () => {
        burstRef.current = 1.0;
        draw();
        if (isSoftwareGl) scheduleSoftwareStep();
      };

      renderer.domElement.addEventListener('click', triggerSpin);
      renderer.domElement.addEventListener('touchend', triggerSpin, { passive: true });

      const tick = () => {
        if (disposed) return;
        draw();
        rafId = requestAnimationFrame(tick);
      };

      if (!isSoftwareGl) {
        renderer.compile(scene, camera);
        rafId = requestAnimationFrame(tick);
      } else {
        draw();
      }
    } catch (err) {
      console.warn('VerificationSeal3D fallback activated:', err);
      setWebglFailed(true);
    }

    return () => {
      disposed = true;
      if (rafId) cancelAnimationFrame(rafId);
      if (timerId) clearTimeout(timerId);
      if (renderer && triggerSpin) {
        renderer.domElement.removeEventListener('click', triggerSpin);
        renderer.domElement.removeEventListener('touchend', triggerSpin);
      }
      outerRingGeo?.dispose();
      outerRingMat?.dispose();
      innerDiscGeo?.dispose();
      innerDiscMat?.dispose();
      coreGeo?.dispose();
      coreMat?.dispose();
      if (renderer) {
        renderer.dispose();
        renderer.forceContextLoss();
        if (renderer.domElement.parentNode === container) {
          container.removeChild(renderer.domElement);
        }
      }
    };
  }, []);

  if (webglFailed) {
    return (
      <div className="w-[180px] h-[180px] rounded-xl border border-slate-200 bg-slate-50 flex flex-col items-center justify-center gap-2 p-4 text-center">
        {state === 'valid' ? (
          <ShieldCheck className="w-12 h-12 text-[#0E7C3A]" />
        ) : (
          <ShieldAlert className="w-12 h-12 text-[#DF5200]" />
        )}
        <span className="text-xs font-semibold text-slate-700">
          {state === 'valid' ? 'Sceau Authentifié' : 'Contrôle QR'}
        </span>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center gap-1.5">
      <div
        ref={mountRef}
        className="w-[180px] h-[180px] rounded-xl overflow-hidden border border-slate-200 cursor-pointer"
        title="Cliquer ou toucher le sceau 3D"
      />
      <span className="text-[11px] text-slate-500">
        Sceau 3D interactif (cliquer / toucher)
      </span>
    </div>
  );
};
