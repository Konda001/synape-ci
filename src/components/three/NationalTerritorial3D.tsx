import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { ChevronDown, ChevronUp, Layers, RotateCcw, Compass } from 'lucide-react';
import { IVORY_COAST_REGIONS } from '../../data/ivoryCoastRegions';
import { MemberDossier, RegionGeoNode } from '../../types/synapeci';

import { detectHardwareWebGL, markWebGLFallback } from './webglSupport';

interface NationalTerritorial3DProps {
  members: MemberDossier[];
  regions?: RegionGeoNode[];
  selectedRegion: string;
  onSelectRegion: (regionName: string) => void;
}

export const NationalTerritorial3D: React.FC<NationalTerritorial3DProps> = ({
  members,
  regions,
  selectedRegion,
  onSelectRegion,
}) => {
  const activeRegions = regions && regions.length > 0 ? regions : IVORY_COAST_REGIONS;
  const regionsSignature = activeRegions
    .map((r) => `${r.code}:${r.name}:${r.coords3d.join(',')}`)
    .join('|');
  const activeRegionsRef = useRef<RegionGeoNode[]>(activeRegions);
  activeRegionsRef.current = activeRegions;

  const mountRef = useRef<HTMLDivElement>(null);
  const [dockOpen, setDockOpen] = useState(true);
  const [autoOrbit, setAutoOrbit] = useState(true);
  const [exploded, setExploded] = useState(false);
  const [hoveredRegion, setHoveredRegion] = useState<string | null>(null);
  const [webglFailed, setWebglFailed] = useState(() => !detectHardwareWebGL());

  const onSelectRef = useRef(onSelectRegion);
  onSelectRef.current = onSelectRegion;

  const stateRef = useRef({
    selectedRegion,
    autoOrbit,
    exploded,
  });
  stateRef.current = { selectedRegion, autoOrbit, exploded };

  const controlsRef = useRef<OrbitControls | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const requestRenderRef = useRef<(() => void) | null>(null);
  const memberCountsRef = useRef<Record<string, number>>({});

  // Compute counts per region
  const counts: Record<string, number> = {};
  for (const r of activeRegions) counts[r.name] = 0;
  for (const m of members) {
    counts[m.region] = (counts[m.region] || 0) + 1;
  }
  memberCountsRef.current = counts;

  useEffect(() => {
    if (webglFailed) return;
    const container = mountRef.current;
    if (!container) return;

    if (!detectHardwareWebGL()) {
      setWebglFailed(true);
      return;
    }

    let disposed = false;
    let initRafId = 0;
    let rafId = 0;
    let renderer: THREE.WebGLRenderer | null = null;
    let controls: OrbitControls | null = null;
    let scene: THREE.Scene | null = null;
    let envTexture: THREE.Texture | null = null;

    let handleResize: (() => void) | null = null;
    let handleClick: ((e: MouseEvent) => void) | null = null;
    let handleTouchEnd: ((e: TouchEvent) => void) | null = null;
    let handlePointerMove: ((e: PointerEvent) => void) | null = null;
    let handleContextLost: ((e: Event) => void) | null = null;

    const cleanupResources = () => {
      if (rafId) cancelAnimationFrame(rafId);
      rafId = 0;
      if (handleResize) window.removeEventListener('resize', handleResize);
      if (renderer) {
        if (handleClick) renderer.domElement.removeEventListener('click', handleClick);
        if (handleTouchEnd) renderer.domElement.removeEventListener('touchend', handleTouchEnd);
        if (handlePointerMove) renderer.domElement.removeEventListener('pointermove', handlePointerMove);
        if (handleContextLost) renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      }
      controls?.dispose();
      controls = null;
      controlsRef.current = null;
      cameraRef.current = null;
      requestRenderRef.current = null;
      envTexture?.dispose();
      envTexture = null;
      scene?.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          m.geometry.dispose();
          if (Array.isArray(m.material)) m.material.forEach((mat) => mat.dispose());
          else m.material.dispose();
        }
      });
      if (renderer) {
        renderer.dispose();
        if (renderer.domElement.parentNode === container) {
          container.removeChild(renderer.domElement);
        }
        renderer = null;
      }
    };

    initRafId = requestAnimationFrame(() => {
      if (disposed) return;

      try {
        const width = container.clientWidth || 720;
        const height = container.clientHeight || 420;

        scene = new THREE.Scene();
        scene.background = new THREE.Color(0x0b1914);
        scene.fog = new THREE.Fog(0x0b1914, 10, 26);

        const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 60);
        camera.position.set(0, 6.2, 6.8);
        cameraRef.current = camera;

        renderer = new THREE.WebGLRenderer({
          antialias: true,
          powerPreference: 'high-performance',
        });

        const gl = renderer.getContext();
        if (!gl || gl.isContextLost()) {
          markWebGLFallback();
          cleanupResources();
          setWebglFailed(true);
          return;
        }

        renderer.debug.onShaderError = () => {
          disposed = true;
          markWebGLFallback();
          cleanupResources();
          setWebglFailed(true);
        };

        handleContextLost = (e: Event) => {
          e.preventDefault();
          disposed = true;
          markWebGLFallback();
          cleanupResources();
          setWebglFailed(true);
        };
        renderer.domElement.addEventListener('webglcontextlost', handleContextLost);

        renderer.outputColorSpace = THREE.SRGBColorSpace;
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 1.15;
        renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
        renderer.setSize(width, height);
        renderer.shadowMap.enabled = true;
        renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        container.appendChild(renderer.domElement);

        // Studio Environment Reflection
        const pmremGenerator = new THREE.PMREMGenerator(renderer);
        const roomEnv = new RoomEnvironment();
        const envRT = pmremGenerator.fromScene(roomEnv, 0.04);
        envTexture = envRT.texture;
        scene.environment = envTexture;
        roomEnv.dispose();
        pmremGenerator.dispose();

        // Balanced Warm/Cool 3-Point Lighting Rig
        const hemiLight = new THREE.HemisphereLight(0xbfd8ff, 0x0f172a, 0.9);
        scene.add(hemiLight);

        const keyLight = new THREE.DirectionalLight(0xfff1d6, 2.2);
        keyLight.position.set(5, 9, 6);
        keyLight.castShadow = true;
        keyLight.shadow.mapSize.set(1024, 1024);
        keyLight.shadow.camera.left = -5;
        keyLight.shadow.camera.right = 5;
        keyLight.shadow.camera.top = 5;
        keyLight.shadow.camera.bottom = -5;
        keyLight.shadow.bias = -0.0005;
        keyLight.shadow.normalBias = 0.02;
        scene.add(keyLight);

        const rimLight = new THREE.DirectionalLight(0x38bdf8, 1.0);
        rimLight.position.set(-6, 4, -5);
        scene.add(rimLight);

        // Composite 3D Ivory Coast Territorial Architecture
        const territoryGroup = new THREE.Group();
        scene.add(territoryGroup);

        const pedestalGeo = new THREE.CylinderGeometry(4.3, 4.6, 0.28, 48);
        const pedestalMat = new THREE.MeshStandardMaterial({
          color: 0x0f294a,
          roughness: 0.45,
          metalness: 0.65,
        });
        const pedestal = new THREE.Mesh(pedestalGeo, pedestalMat);
        pedestal.position.y = -0.22;
        pedestal.receiveShadow = true;
        territoryGroup.add(pedestal);

        const ringGeo = new THREE.RingGeometry(3.85, 3.92, 64);
        const ringMat = new THREE.MeshBasicMaterial({
          color: 0x10b981,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.45,
        });
        const ringMesh = new THREE.Mesh(ringGeo, ringMat);
        ringMesh.rotation.x = -Math.PI / 2;
        ringMesh.position.y = -0.07;
        territoryGroup.add(ringMesh);

        const ciShape = new THREE.Shape();
        ciShape.moveTo(-2.5, 2.4);
        ciShape.lineTo(-1.0, 2.55);
        ciShape.lineTo(0.8, 2.5);
        ciShape.lineTo(2.4, 1.9);
        ciShape.lineTo(2.6, 0.2);
        ciShape.lineTo(2.15, -1.35);
        ciShape.lineTo(1.75, -2.35);
        ciShape.lineTo(0.3, -2.25);
        ciShape.lineTo(-1.1, -2.4);
        ciShape.lineTo(-2.3, -2.35);
        ciShape.lineTo(-2.65, -1.0);
        ciShape.lineTo(-2.7, 0.8);
        ciShape.closePath();

        const plateGeo = new THREE.ExtrudeGeometry(ciShape, {
          depth: 0.24,
          bevelEnabled: true,
          bevelThickness: 0.05,
          bevelSize: 0.05,
          bevelSegments: 2,
        });
        plateGeo.rotateX(Math.PI / 2);

        const plateMat = new THREE.MeshPhysicalMaterial({
          color: 0x133824,
          roughness: 0.35,
          metalness: 0.25,
          clearcoat: 0.4,
        });
        const plateMesh = new THREE.Mesh(plateGeo, plateMat);
        plateMesh.position.y = 0.16;
        plateMesh.receiveShadow = true;
        plateMesh.castShadow = true;
        territoryGroup.add(plateMesh);

        const gridHelper = new THREE.GridHelper(6.6, 16, 0x10b981, 0x1a3829);
        gridHelper.position.y = 0.22;
        territoryGroup.add(gridHelper);

        // Regional 3D Beacons + Fiber Arcs
        const clickableMeshes: THREE.Mesh[] = [];
        const beaconGroups: {
          region: RegionGeoNode;
          group: THREE.Group;
          pillar: THREE.Mesh;
          cap: THREE.Mesh;
          halo: THREE.Mesh;
          pillarMat: THREE.MeshStandardMaterial;
          capMat: THREE.MeshPhysicalMaterial;
          baseHeight: number;
        }[] = [];

        const sceneRegions = activeRegionsRef.current;
        const abidjanNode = sceneRegions[0];

        sceneRegions.forEach((reg, idx) => {
          const [rx, rz] = reg.coords3d;
          const nodeGroup = new THREE.Group();
          nodeGroup.position.set(rx, 0.22, rz);
          territoryGroup.add(nodeGroup);

          const isAbidjan = idx === 0;
          const baseHeight = isAbidjan ? 0.95 : 0.45 + ((idx % 4) * 0.14);

          const socketGeo = new THREE.CylinderGeometry(0.18, 0.22, 0.08, 20);
          const socketMat = new THREE.MeshStandardMaterial({
            color: 0xf59e0b,
            metalness: 0.85,
            roughness: 0.22,
          });
          const socket = new THREE.Mesh(socketGeo, socketMat);
          socket.position.y = 0.04;
          nodeGroup.add(socket);

          const pillarGeo = new THREE.CylinderGeometry(0.08, 0.11, baseHeight, 16);
          const pillarMat = new THREE.MeshStandardMaterial({
            color: isAbidjan ? 0xf97316 : 0x0e7c3a,
            metalness: 0.4,
            roughness: 0.25,
            emissive: isAbidjan ? 0x7c2d12 : 0x064e24,
            emissiveIntensity: 0.35,
          });
          const pillar = new THREE.Mesh(pillarGeo, pillarMat);
          pillar.position.y = 0.08 + baseHeight / 2;
          pillar.castShadow = true;
          pillar.userData = { regionName: reg.name };
          nodeGroup.add(pillar);
          clickableMeshes.push(pillar);

          const capGeo = new THREE.OctahedronGeometry(isAbidjan ? 0.17 : 0.13, 0);
          const capMat = new THREE.MeshPhysicalMaterial({
            color: isAbidjan ? 0xfbbf24 : 0x10b981,
            metalness: 0.3,
            roughness: 0.15,
            clearcoat: 1.0,
            emissive: isAbidjan ? 0xb45309 : 0x047857,
            emissiveIntensity: 0.45,
          });
          const cap = new THREE.Mesh(capGeo, capMat);
          cap.position.y = 0.08 + baseHeight + 0.18;
          cap.userData = { regionName: reg.name };
          nodeGroup.add(cap);
          clickableMeshes.push(cap);

          const haloGeo = new THREE.RingGeometry(0.24, 0.3, 24);
          const haloMat = new THREE.MeshBasicMaterial({
            color: 0x38bdf8,
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.4,
          });
          const halo = new THREE.Mesh(haloGeo, haloMat);
          halo.rotation.x = -Math.PI / 2;
          halo.position.y = 0.02;
          nodeGroup.add(halo);

          const hitGeo = new THREE.CylinderGeometry(0.32, 0.32, 1.5, 12);
          const hitMat = new THREE.MeshBasicMaterial({ visible: false });
          const hitMesh = new THREE.Mesh(hitGeo, hitMat);
          hitMesh.position.y = 0.75;
          hitMesh.userData = { regionName: reg.name };
          nodeGroup.add(hitMesh);
          clickableMeshes.push(hitMesh);

          beaconGroups.push({
            region: reg,
            group: nodeGroup,
            pillar,
            cap,
            halo,
            pillarMat,
            capMat,
            baseHeight,
          });

          if (!isAbidjan) {
            const start = new THREE.Vector3(abidjanNode.coords3d[0], 0.45, abidjanNode.coords3d[1]);
            const end = new THREE.Vector3(rx, 0.45, rz);
            const mid = start.clone().add(end).multiplyScalar(0.5);
            mid.y += 0.9 + start.distanceTo(end) * 0.22;
            const curve = new THREE.QuadraticBezierCurve3(start, mid, end);
            const tubeGeo = new THREE.TubeGeometry(curve, 24, 0.016, 6, false);
            const tubeMat = new THREE.MeshBasicMaterial({
              color: 0xf97316,
              transparent: true,
              opacity: 0.55,
            });
            const tube = new THREE.Mesh(tubeGeo, tubeMat);
            territoryGroup.add(tube);
          }
        });

        // Controls
        controls = new OrbitControls(camera, renderer.domElement);
        controls.enableDamping = true;
        controls.dampingFactor = 0.06;
        controls.maxPolarAngle = Math.PI / 2.2;
        controls.minPolarAngle = Math.PI / 6;
        controls.minDistance = 4.2;
        controls.maxDistance = 12;
        controls.enablePan = false;
        controlsRef.current = controls;

        // Raycasting
        const raycaster = new THREE.Raycaster();
        const pointer = new THREE.Vector2();
        let lastHoverCheck = 0;

        const getRegionFromClient = (clientX: number, clientY: number): string | null => {
          if (!renderer) return null;
          const rect = renderer.domElement.getBoundingClientRect();
          if (rect.width === 0 || rect.height === 0) return null;
          pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
          pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
          raycaster.setFromCamera(pointer, camera);
          const hits = raycaster.intersectObjects(clickableMeshes, false);
          if (hits.length > 0 && hits[0].object.userData?.regionName) {
            return hits[0].object.userData.regionName as string;
          }
          return null;
        };

        handleClick = (e: MouseEvent) => {
          const regName = getRegionFromClient(e.clientX, e.clientY);
          if (regName) {
            onSelectRef.current(regName);
            requestRender();
          }
        };

        handleTouchEnd = (e: TouchEvent) => {
          if (e.changedTouches.length === 1) {
            const t = e.changedTouches[0];
            const regName = getRegionFromClient(t.clientX, t.clientY);
            if (regName) {
              onSelectRef.current(regName);
              requestRender();
            }
          }
        };

        handlePointerMove = (e: PointerEvent) => {
          if (!renderer) return;
          const now = performance.now();
          if (now - lastHoverCheck < 60) return;
          lastHoverCheck = now;
          const regName = getRegionFromClient(e.clientX, e.clientY);
          renderer.domElement.style.cursor = regName ? 'pointer' : 'grab';
          setHoveredRegion(regName);
        };

        renderer.domElement.addEventListener('click', handleClick);
        renderer.domElement.addEventListener('touchend', handleTouchEnd, { passive: true });
        renderer.domElement.addEventListener('pointermove', handlePointerMove);

        // Unified Render Loop
        const clock = new THREE.Clock();

        function updateSceneVisuals(dt: number) {
          const { selectedRegion: curSel, autoOrbit: curOrbit, exploded: curExp } = stateRef.current;

          const targetGridY = curExp ? 0.95 : 0.22;
          gridHelper.position.y = THREE.MathUtils.damp(gridHelper.position.y, targetGridY, 7, dt);

          if (curOrbit) {
            territoryGroup.rotation.y += dt * 0.14;
          }

          beaconGroups.forEach((b, idx) => {
            const isSelected = b.region.name === curSel;
            const count = memberCountsRef.current[b.region.name] || 0;
            const targetY = curExp ? 0.95 : 0.22;
            b.group.position.y = THREE.MathUtils.damp(b.group.position.y, targetY, 7, dt);

            const targetScale = isSelected ? 1.38 : 1 + Math.min(0.4, count * 0.08);
            b.pillar.scale.y = THREE.MathUtils.damp(b.pillar.scale.y, targetScale, 8, dt);
            b.cap.rotation.y += dt * (isSelected ? 2.2 : 0.8);
            b.cap.position.y = 0.08 + b.baseHeight * b.pillar.scale.y + 0.18;

            b.pillarMat.color.setHex(isSelected ? 0xdf5200 : idx === 0 ? 0xf97316 : 0x0e7c3a);
            b.pillarMat.emissiveIntensity = isSelected ? 0.85 : 0.35;
            b.capMat.color.setHex(isSelected ? 0xfde047 : 0xf8fafc);
            b.halo.scale.setScalar(isSelected ? 1.45 : 1.0);
          });
        }

        const renderFrame = () => {
          if (disposed || !renderer || !scene || !controls) return;
          if (renderer.getContext().isContextLost()) {
            disposed = true;
            markWebGLFallback();
            cleanupResources();
            setWebglFailed(true);
            return;
          }
          const dt = Math.min(clock.getDelta(), 0.05);
          updateSceneVisuals(dt);
          controls.update();
          renderer.render(scene, camera);
        };

        const requestRender = () => {
          if (!disposed) renderFrame();
        };
        requestRenderRef.current = requestRender;

        controls.addEventListener('change', requestRender);

        const tick = () => {
          if (disposed) return;
          renderFrame();
          if (!disposed) {
            rafId = requestAnimationFrame(tick);
          }
        };

        if (!renderer.getContext().isContextLost()) {
          renderer.compile(scene, camera);
          renderFrame();
          if (!disposed) {
            rafId = requestAnimationFrame(tick);
          }
        }

        handleResize = () => {
          if (!container || disposed || !renderer) return;
          const w = container.clientWidth || 720;
          const h = container.clientHeight || 420;
          camera.aspect = w / h;
          camera.updateProjectionMatrix();
          renderer.setSize(w, h);
          requestRender();
        };
        window.addEventListener('resize', handleResize);
      } catch {
        markWebGLFallback();
        cleanupResources();
        setWebglFailed(true);
      }
    });

    return () => {
      disposed = true;
      if (initRafId) cancelAnimationFrame(initRafId);
      cleanupResources();
    };
  }, [webglFailed, regionsSignature]);

  const resetCamera = () => {
    if (cameraRef.current && controlsRef.current) {
      cameraRef.current.position.set(0, 6.2, 6.8);
      controlsRef.current.target.set(0, 0, 0);
      controlsRef.current.update();
      requestRenderRef.current?.();
    }
  };

  if (webglFailed) {
    return (
      <div className="relative w-full h-[410px] rounded-xl overflow-hidden border border-slate-200 bg-[#0B1914] p-5 flex flex-col justify-between text-white">
        <div>
          <span className="text-xs font-medium text-emerald-300">
            Réseau Territorial · Côte d&apos;Ivoire
          </span>
          <h3 className="text-base font-semibold mt-0.5">{selectedRegion}</h3>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 overflow-y-auto py-2">
          {activeRegions.map((r) => (
            <button
              key={r.code}
              type="button"
              onClick={() => onSelectRegion(r.name)}
              className={`text-left px-3 py-2 rounded-lg text-xs border transition-colors ${
                selectedRegion === r.name
                  ? 'bg-[#0E7C3A] border-emerald-400 text-white font-semibold'
                  : 'bg-white/5 border-white/10 text-slate-200 hover:bg-white/10'
              }`}
            >
              <div className="truncate">{r.name}</div>
              <div className="text-[10px] text-slate-400 font-mono-tabular">
                {counts[r.name] || 0} adhérent(s)
              </div>
            </button>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="relative w-full h-[410px] rounded-xl overflow-hidden border border-slate-200 bg-[#0B1914]">
      {/* Isolated WebGL mount container */}
      <div ref={mountRef} className="w-full h-full" />

      {/* Top-Left Minimal Spec Header */}
      <div className="pointer-events-none absolute top-3.5 left-4 flex flex-col gap-0.5">
        <span className="text-xs font-medium text-emerald-300">
          Réseau Territorial 3D · Côte d&apos;Ivoire
        </span>
        <span className="text-sm font-semibold text-white">
          {hoveredRegion || selectedRegion}
        </span>
      </div>

      {/* Collapsible Bottom Control Dock */}
      <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-10 flex flex-col items-center">
        <button
          type="button"
          onClick={() => setDockOpen((v) => !v)}
          className="px-3 py-1 text-[11px] font-medium text-slate-200 bg-[#111827] border border-slate-700 border-b-0 rounded-t-lg flex items-center gap-1.5 hover:bg-slate-800 transition-colors whitespace-nowrap"
        >
          {dockOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
          {dockOpen ? 'Masquer contrôles 3D' : 'Afficher contrôles 3D'}
        </button>
        {dockOpen && (
          <div className="flex flex-wrap items-center justify-center gap-2 px-3 py-2 bg-[#111827]/95 border border-slate-700 rounded-xl shadow-lg">
            <button
              type="button"
              onClick={() => setAutoOrbit((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                autoOrbit
                  ? 'bg-[#0E7C3A] text-white'
                  : 'bg-slate-800 text-slate-300 hover:text-white'
              }`}
            >
              <Compass className="w-3.5 h-3.5" />
              {autoOrbit ? 'Rotation active' : 'Rotation en pause'}
            </button>

            <button
              type="button"
              onClick={() => {
                setExploded((v) => !v);
                requestRenderRef.current?.();
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                exploded
                  ? 'bg-[#DF5200] text-white'
                  : 'bg-slate-800 text-slate-300 hover:text-white'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              {exploded ? 'Vue compacte' : 'Vue éclatée 3D'}
            </button>

            <button
              type="button"
              onClick={resetCamera}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-slate-800 text-slate-200 hover:bg-slate-700 rounded-lg transition-colors whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Réinitialiser
            </button>

            <span className="hidden sm:inline text-[11px] text-slate-400 px-1.5">
              Cliquez ou touchez un pilier régional
            </span>
          </div>
        )}
      </div>
    </div>
  );
};
