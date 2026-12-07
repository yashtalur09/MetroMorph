import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import {
  Compass,
  Crosshair,
  Eye,
  Layers,
  Maximize,
  Maximize2,
  Minimize,
  Pause,
  Play,
  RotateCcw,
  SlidersHorizontal,
  Video,
} from 'lucide-react';
import type {
  SimulationState,
  TunnelConfig,
  TunnelRisk,
  VisibilityLayers,
} from '../types/tunnel';
import {
  SOIL_DATABASE,
  computeDerivedGeometry,
} from '../engine/engineeringModel';
import { generateAlignment } from '../engine/tunnelAlignment';
import {
  buildSweptTunnelGeometry,
  createLiningRingGeometry,
  getCurveTransformMatrix,
} from '../engine/tunnelGeometry';
import { getTBMPoseAlongCurve } from '../engine/tbmPathController';
import { getTerrainElevation, getTerrainVertexColor } from '../engine/terrainGenerator';

interface TunnelViewport3DProps {
  config: TunnelConfig;
  simState: SimulationState;
  risks: TunnelRisk[];
  visibility: VisibilityLayers;
  onToggleVisibility: (key: keyof VisibilityLayers) => void;
  selectedControlPointId: string | null;
  onSelectControlPoint: (id: string | null) => void;
  onStartSim?: () => void;
  onPauseSim?: () => void;
  onResumeSim?: () => void;
  onResetSim?: () => void;
}

type CameraPreset = 'overview' | 'side' | 'top' | 'cutaway' | 'xray' | 'tbm';

export const TunnelViewport3D: React.FC<TunnelViewport3DProps> = ({
  config,
  simState,
  risks,
  visibility,
  onToggleVisibility,
  selectedControlPointId,
  onSelectControlPoint,
  onStartSim,
  onPauseSim,
  onResumeSim,
  onResetSim,
}) => {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const mountRef = useRef<HTMLDivElement>(null);
  const [xrayGround, setXrayGround] = useState(true);
  const [showEnvelopes, setShowEnvelopes] = useState(true);
  const [showLayersMenu, setShowLayersMenu] = useState(false);
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('overview');
  const [presetTick, setPresetTick] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const configRef = useRef(config);
  const simRef = useRef(simState);
  const presetRef = useRef(cameraPreset);
  const onSelectCPRef = useRef(onSelectControlPoint);

  configRef.current = config;
  simRef.current = simState;
  presetRef.current = cameraPreset;
  onSelectCPRef.current = onSelectControlPoint;

  const sceneObjectsRef = useRef<{
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    controls: OrbitControls;
    dynamicGroup: THREE.Group;
    cutterHeads: THREE.Group[];
    tbmGroups: THREE.Group[];
    muckParticles: { points: THREE.Points; tangent: THREE.Vector3 } | null;
    waterMesh: THREE.Mesh | null;
    warningMeshes: THREE.Mesh[];
    controlPointMeshes: THREE.Mesh[];
  } | null>(null);

  // Initialize Three.js WebGL context once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#0b111b');
    scene.fog = new THREE.FogExp2('#0b111b', 0.00095);

    const camera = new THREE.PerspectiveCamera(
      48,
      container.clientWidth / Math.max(1, container.clientHeight),
      0.5,
      3000,
    );
    camera.position.set(130, 75, 165);

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.enableRotate = true;
    controls.enableZoom = true;
    controls.enablePan = true;
    controls.screenSpacePanning = true;
    controls.minPolarAngle = 0;
    controls.maxPolarAngle = Math.PI;
    controls.rotateSpeed = 0.9;
    controls.maxDistance = 1500;
    controls.minDistance = 4;
    controls.target.set(0, -14, 0);

    // Lighting
    const ambient = new THREE.AmbientLight('#c2d4ec', 0.8);
    scene.add(ambient);

    const dirLight = new THREE.DirectionalLight('#fff6e5', 1.35);
    dirLight.position.set(160, 220, 110);
    dirLight.castShadow = true;
    scene.add(dirLight);

    const undergroundFill = new THREE.DirectionalLight('#5b8def', 0.5);
    undergroundFill.position.set(-100, -80, -100);
    scene.add(undergroundFill);

    // Subtle reference datum grid
    const grid = new THREE.GridHelper(900, 45, '#1f334d', '#152236');
    grid.position.y = -0.05;
    scene.add(grid);

    const dynamicGroup = new THREE.Group();
    scene.add(dynamicGroup);

    sceneObjectsRef.current = {
      scene,
      camera,
      controls,
      dynamicGroup,
      cutterHeads: [],
      tbmGroups: [],
      muckParticles: null,
      waterMesh: null,
      warningMeshes: [],
      controlPointMeshes: [],
    };

    // Raycasting for clicking 3D route control points
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const handlePointerDown = (e: PointerEvent) => {
      const objs = sceneObjectsRef.current;
      if (!objs || objs.controlPointMeshes.length === 0) return;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(objs.controlPointMeshes, false);
      if (hits.length > 0) {
        const cpId = hits[0].object.userData.cpId as string | undefined;
        if (cpId) onSelectCPRef.current(cpId);
      }
    };
    renderer.domElement.addEventListener('pointerdown', handlePointerDown);

    const handleResize = () => {
      if (!container) return;
      camera.aspect = container.clientWidth / Math.max(1, container.clientHeight);
      camera.updateProjectionMatrix();
      renderer.setSize(container.clientWidth, container.clientHeight);
    };
    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(container);

    let animId = 0;
    const clock = new THREE.Clock();

    const animate = () => {
      animId = requestAnimationFrame(animate);
      const dt = Math.min(clock.getDelta(), 0.05);
      const elapsed = clock.getElapsedTime();
      const objs = sceneObjectsRef.current;
      if (!objs) return;

      const cfg = configRef.current;
      const sim = simRef.current;

      // Rotate TBM cutter heads based on configured RPM
      const radPerSec = (cfg.cutterHeadRpm * Math.PI * 2) / 60;
      const isExcavating = sim.status === 'running';
      for (const ch of objs.cutterHeads) {
        if (isExcavating) {
          ch.rotation.z +=
            radPerSec * dt * Math.max(1, Math.min(4, sim.speedMultiplier * 0.25));
        } else if (sim.status === 'idle') {
          ch.rotation.z += radPerSec * dt * 0.15;
        }
      }

      // Animate muck particles flowing backward along local tunnel tangent
      if (objs.muckParticles && isExcavating) {
        const pos = objs.muckParticles.points.geometry.attributes
          .position as THREE.BufferAttribute;
        for (let i = 0; i < pos.count; i++) {
          let z = pos.getZ(i);
          z -= dt * 16;
          if (z < -26) z = -4;
          pos.setZ(i, z);
        }
        pos.needsUpdate = true;
      }

      // Animate groundwater shimmer
      if (objs.waterMesh) {
        objs.waterMesh.position.y =
          cfg.terrain.baseElevation - cfg.groundwaterDepth + Math.sin(elapsed * 1.4) * 0.08;
      }

      // Pulse warning indicators
      for (const wm of objs.warningMeshes) {
        const s = 1 + Math.sin(elapsed * 4.5) * 0.14;
        wm.scale.set(s, s, s);
      }

      // Camera follow TBM if selected
      if (presetRef.current === 'tbm' && objs.tbmGroups.length > 0) {
        const leadTbm = objs.tbmGroups[0];
        objs.controls.target.lerp(leadTbm.position, 0.08);
      }

      objs.controls.update();
      renderer.render(objs.scene, objs.camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(animId);
      renderer.domElement.removeEventListener('pointerdown', handlePointerDown);
      resizeObserver.disconnect();
      controls.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  // Sync native fullscreen exit (e.g. Esc key)
  useEffect(() => {
    const onFsChange = () => {
      if (!document.fullscreenElement) setIsFullscreen(false);
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const toggleFullscreen = async () => {
    const el = wrapperRef.current;
    if (!el) return;
    if (!isFullscreen) {
      setIsFullscreen(true);
      if (el.requestFullscreen) {
        try {
          await el.requestFullscreen();
        } catch {
          // CSS fixed fullscreen fallback stays active
        }
      }
    } else {
      setIsFullscreen(false);
      if (document.fullscreenElement) {
        try {
          await document.exitFullscreen();
        } catch {
          // ignore
        }
      }
    }
  };

  const selectPreset = (preset: CameraPreset) => {
    setCameraPreset(preset);
    setPresetTick((t) => t + 1);
    if (preset === 'xray') {
      setXrayGround(true);
    } else if (preset === 'cutaway') {
      setXrayGround(false);
    }
  };

  // Apply camera preset centered on the actual generated 3D route
  useEffect(() => {
    const objs = sceneObjectsRef.current;
    if (!objs) return;
    const alignment = generateAlignment(config);
    const pts = alignment.controlPoints;
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const p of pts) {
      minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
      minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y);
      minZ = Math.min(minZ, p.z); maxZ = Math.max(maxZ, p.z);
    }
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    const cz = (minZ + maxZ) / 2;
    const span = Math.max(config.tunnelLength, maxX - minX + 140);

    if (cameraPreset === 'overview' || cameraPreset === 'xray') {
      objs.camera.position.set(cx + span * 0.44 + 55, 85 + config.terrain.hillHeight * 0.8, cz + span * 0.42 + 55);
      objs.controls.target.set(cx, cy * 0.4, cz);
    } else if (cameraPreset === 'side') {
      objs.camera.position.set(cx + span * 0.72 + 80, 12 + config.terrain.hillHeight * 0.3, cz);
      objs.controls.target.set(cx, cy * 0.35, cz);
    } else if (cameraPreset === 'cutaway') {
      objs.camera.position.set(cx + span * 0.52 + 65, 34 + config.terrain.hillHeight * 0.5, cz + span * 0.22);
      objs.controls.target.set(cx, cy * 0.45, cz);
    } else if (cameraPreset === 'top') {
      objs.camera.position.set(cx, span * 0.78 + 90, cz + 0.01);
      objs.controls.target.set(cx, cy, cz);
    } else if (cameraPreset === 'tbm' && objs.tbmGroups.length > 0) {
      const p = objs.tbmGroups[0].position;
      objs.camera.position.set(p.x + 32, p.y + 18, p.z + 32);
      objs.controls.target.copy(p);
    }
    objs.controls.update();
  }, [cameraPreset, presetTick]);

  // Rebuild 3D geometry whenever config, simulation progress, risks, or visibility toggles change
  useEffect(() => {
    const objs = sceneObjectsRef.current;
    if (!objs) return;

    const { dynamicGroup } = objs;
    // Dispose old geometries & materials to prevent WebGL memory leaks
    while (dynamicGroup.children.length > 0) {
      const child = dynamicGroup.children.pop()!;
      child.traverse((node) => {
        const mesh = node as THREE.Mesh;
        if (mesh.geometry) mesh.geometry.dispose();
        if (mesh.material) {
          if (Array.isArray(mesh.material)) {
            mesh.material.forEach((m) => m.dispose());
          } else {
            mesh.material.dispose();
          }
        }
      });
      dynamicGroup.remove(child);
    }
    objs.cutterHeads = [];
    objs.tbmGroups = [];
    objs.warningMeshes = [];
    objs.controlPointMeshes = [];
    objs.muckParticles = null;
    objs.waterMesh = null;

    const g = computeDerivedGeometry(config);
    const alignment = generateAlignment(config);
    const len = config.tunnelLength;
    const halfLen = len / 2;

    // Compute terrain bounding box covering any horizontal curves
    const effectiveLen =
      config.terrain.terrainLength > 0 ? config.terrain.terrainLength : len + 120;
    let minX = -config.terrain.terrainWidth / 2;
    let maxX = config.terrain.terrainWidth / 2;
    let minZ = -effectiveLen / 2;
    let maxZ = effectiveLen / 2;
    for (const cp of alignment.controlPoints) {
      minX = Math.min(minX, cp.x - 85);
      maxX = Math.max(maxX, cp.x + 85);
      minZ = Math.min(minZ, cp.z - 55);
      maxZ = Math.max(maxZ, cp.z + 55);
    }
    const terrainW = maxX - minX;
    const terrainL = maxZ - minZ;
    const centerX = (minX + maxX) / 2;
    const centerZ = (minZ + maxZ) / 2;
    const isCutaway = cameraPreset === 'cutaway';

    // 1. Procedural 3D Terrain Surface Mesh (supports full or half-cutaway)
    if (visibility.terrainSurface) {
      const res = Math.max(24, Math.min(128, Math.round(config.terrain.terrainResolution)));
      const segW = isCutaway ? Math.round(res * 0.5) : res;
      const segL = Math.round(res * 1.2);
      const meshW = isCutaway ? terrainW * 0.5 : terrainW;
      const meshCenterX = isCutaway ? centerX - terrainW * 0.25 : centerX;

      const surfGeo = new THREE.PlaneGeometry(meshW, terrainL, segW, segL);
      surfGeo.rotateX(-Math.PI / 2);
      const posAttr = surfGeo.attributes.position as THREE.BufferAttribute;
      const colors = new Float32Array(posAttr.count * 3);

      for (let i = 0; i < posAttr.count; i++) {
        const wx = posAttr.getX(i) + meshCenterX;
        const wz = posAttr.getZ(i) + centerZ;
        const wy = getTerrainElevation(wx, wz, config.terrain, len);
        posAttr.setXYZ(i, wx, wy, wz);

        const [r, gCol, b] = getTerrainVertexColor(
          wy,
          config.terrain.baseElevation,
          config.terrain.hillHeight,
        );
        colors[i * 3] = r;
        colors[i * 3 + 1] = gCol;
        colors[i * 3 + 2] = b;
      }
      surfGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      surfGeo.computeVertexNormals();

      const surfMat = new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.88,
        metalness: 0.04,
        transparent: true,
        opacity: isCutaway ? 0.96 : xrayGround ? 0.54 : 0.96,
        side: THREE.DoubleSide,
      });
      const surfMesh = new THREE.Mesh(surfGeo, surfMat);
      dynamicGroup.add(surfMesh);

      const wireMat = new THREE.MeshBasicMaterial({
        color: '#1e293b',
        wireframe: true,
        transparent: true,
        opacity: xrayGround ? 0.14 : 0.1,
      });
      dynamicGroup.add(new THREE.Mesh(surfGeo, wireMat));
    }

    // 2. Terrain-Conforming Geological Cross-Section Strata
    if (visibility.geologicalLayers) {
      const sliceX = centerX;
      const bottomY = config.terrain.baseElevation - Math.max(48, config.tunnelDepth + 24);
      const strataDefs = [
        { name: 'Topsoil', depth: 4, color: '#6b5344' },
        { name: 'Clay', depth: config.terrain.layerThickness, color: '#8c6239' },
        { name: 'Sand & Gravel', depth: config.terrain.layerThickness * 2, color: '#b5945b' },
        { name: 'Weathered / Hard Rock', depth: 90, color: '#4c545e' },
      ];

      const zSteps = 60;
      const zMin = centerZ - terrainL / 2;
      const zMax = centerZ + terrainL / 2;

      strataDefs.forEach((layer, lIdx) => {
        const prevDepth = lIdx === 0 ? 0 : strataDefs[lIdx - 1].depth;
        const positions: number[] = [];
        const indices: number[] = [];

        for (let i = 0; i <= zSteps; i++) {
          const wz = zMin + (i / zSteps) * (zMax - zMin);
          const surfY = getTerrainElevation(sliceX, wz, config.terrain, len);
          const topY = Math.max(bottomY, surfY - prevDepth);
          const botY = Math.max(bottomY, surfY - layer.depth);
          positions.push(sliceX, topY, wz);
          positions.push(sliceX, botY, wz);
        }

        for (let i = 0; i < zSteps; i++) {
          const a = i * 2;
          const b = i * 2 + 1;
          const c = (i + 1) * 2;
          const d = (i + 1) * 2 + 1;
          indices.push(a, b, c);
          indices.push(b, d, c);
        }

        const wallGeo = new THREE.BufferGeometry();
        wallGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
        wallGeo.setIndex(indices);
        wallGeo.computeVertexNormals();

        const wallMat = new THREE.MeshStandardMaterial({
          color: layer.color,
          roughness: 0.9,
          transparent: true,
          opacity: isCutaway ? 0.85 : xrayGround ? 0.22 : 0.45,
          side: THREE.DoubleSide,
          depthWrite: isCutaway,
        });
        dynamicGroup.add(new THREE.Mesh(wallGeo, wallMat));
      });

      // Fault / weak pocket highlight
      if (visibility.riskZones) {
        const faultStart = len * 0.56;
        const faultLen = len * 0.09;
        const faultGeo = new THREE.BoxGeometry(
          terrainW * 0.72,
          g.excavationDiameter * 2.5,
          faultLen,
        );
        const faultMesh = new THREE.Mesh(
          faultGeo,
          new THREE.MeshBasicMaterial({
            color: '#ef4444',
            transparent: true,
            opacity: 0.14,
            depthWrite: false,
          }),
        );
        const faultPt = alignment.mainCurve.getPointAt(0.6);
        faultMesh.position.set(faultPt.x, faultPt.y, faultStart + faultLen / 2 - halfLen);
        dynamicGroup.add(faultMesh);
      }
    }

    // 3. Groundwater Table Plane
    if (visibility.waterTable) {
      const gwRisk = risks.some((r) => r.highlightType === 'groundwater');
      const waterGeo = new THREE.PlaneGeometry(terrainW, terrainL);
      const waterMat = new THREE.MeshStandardMaterial({
        color: gwRisk ? '#0284c7' : '#38bdf8',
        emissive: gwRisk ? '#0369a1' : '#000000',
        emissiveIntensity: gwRisk ? 0.35 : 0,
        transparent: true,
        opacity: 0.28,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const waterMesh = new THREE.Mesh(waterGeo, waterMat);
      waterMesh.rotation.x = -Math.PI / 2;
      waterMesh.position.set(centerX, config.terrain.baseElevation - config.groundwaterDepth, centerZ);
      dynamicGroup.add(waterMesh);
      objs.waterMesh = waterMesh;
    }

    // 4. Nearby Buildings & Underground Foundations (placed on uneven terrain)
    if (visibility.buildings) {
      for (const b of config.buildings) {
        if (!b.enabled) continue;
        const bz = b.stationAlongTunnel - halfLen;
        const surfY = getTerrainElevation(b.lateralOffset, bz, config.terrain, len);
        const bGeo = new THREE.BoxGeometry(b.width, b.height, b.depth);
        const isRisk = risks.some((r) => r.targetId === b.id);
        const bMesh = new THREE.Mesh(
          bGeo,
          new THREE.MeshStandardMaterial({
            color: isRisk ? '#ef4444' : '#64748b',
            roughness: 0.65,
            transparent: true,
            opacity: 0.85,
          }),
        );
        bMesh.position.set(b.lateralOffset, surfY + b.height / 2, bz);
        dynamicGroup.add(bMesh);

        const bEdges = new THREE.LineSegments(
          new THREE.EdgesGeometry(bGeo),
          new THREE.LineBasicMaterial({ color: '#94a3b8' }),
        );
        bEdges.position.copy(bMesh.position);
        dynamicGroup.add(bEdges);

        const pileGeo = new THREE.CylinderGeometry(0.45, 0.45, b.foundationDepth, 8);
        const pileMat = new THREE.MeshStandardMaterial({
          color: isRisk ? '#f87171' : '#94a3b8',
        });
        const offsets = [
          [-b.width * 0.35, -b.depth * 0.35],
          [b.width * 0.35, -b.depth * 0.35],
          [-b.width * 0.35, b.depth * 0.35],
          [b.width * 0.35, b.depth * 0.35],
        ];
        for (const [px, pz] of offsets) {
          const pile = new THREE.Mesh(pileGeo, pileMat);
          pile.position.set(b.lateralOffset + px, surfY - b.foundationDepth / 2, bz + pz);
          dynamicGroup.add(pile);
        }
      }
    }

    // 5. Underground Utilities (relative to local terrain surface)
    if (visibility.utilities) {
      const utilColors: Record<string, string> = {
        water: '#06b6d4',
        gas: '#eab308',
        power: '#f97316',
        fiber: '#a855f7',
        sewer: '#84cc16',
      };
      for (const util of config.utilities) {
        if (!util.enabled) continue;
        const uz = util.stationAlongTunnel - halfLen;
        const surfY = getTerrainElevation(util.lateralOffset, uz, config.terrain, len);
        const uy = surfY - util.depth;
        const pipeLen = util.orientation === 'crossing' ? terrainW * 0.88 : len * 0.9;
        const pipeGeo = new THREE.CylinderGeometry(
          util.diameter / 2,
          util.diameter / 2,
          pipeLen,
          16,
        );
        const pipe = new THREE.Mesh(
          pipeGeo,
          new THREE.MeshStandardMaterial({
            color: utilColors[util.type] || '#38bdf8',
            roughness: 0.4,
          }),
        );
        if (util.orientation === 'crossing') {
          pipe.rotation.z = Math.PI / 2;
          pipe.position.set(centerX, uy, uz);
        } else {
          pipe.rotation.x = Math.PI / 2;
          pipe.position.set(util.lateralOffset, uy, 0);
        }
        dynamicGroup.add(pipe);
      }
    }

    // 6. Custom Swept 3D Tunnel Geometry, Alignment, Lining Rings & TBM(s)
    const outerRadius = g.excavationDiameter / 2;
    const innerRadius = config.tunnelDiameter / 2;
    const ringLength = 1.5;
    const ringGeo = createLiningRingGeometry(innerRadius, outerRadius - 0.04, ringLength, 24);
    const ringMat = new THREE.MeshStandardMaterial({
      color: '#94a3b8',
      roughness: 0.72,
      metalness: 0.12,
    });

    const allCurves = [...alignment.boreCurves];
    if (alignment.branchCurve) allCurves.push(alignment.branchCurve);

    allCurves.forEach((curve, boreIdx) => {
      const curveLen = curve.getLength();

      // Proposed Alignment Centerline
      if (visibility.tunnelAlignment) {
        const pts = curve.getPoints(80);
        const lineGeo = new THREE.BufferGeometry().setFromPoints(pts);
        dynamicGroup.add(
          new THREE.Line(
            lineGeo,
            new THREE.LineBasicMaterial({
              color: boreIdx >= alignment.boreCurves.length ? '#a855f7' : '#38bdf8',
            }),
          ),
        );

        // Surface projection dashed line
        const surfPts = pts.map(
          (p) =>
            new THREE.Vector3(
              p.x,
              getTerrainElevation(p.x, p.z, config.terrain, len) + 0.2,
              p.z,
            ),
        );
        const surfLine = new THREE.Line(
          new THREE.BufferGeometry().setFromPoints(surfPts),
          new THREE.LineDashedMaterial({ color: '#f59e0b', dashSize: 4, gapSize: 3 }),
        );
        surfLine.computeLineDistances();
        dynamicGroup.add(surfLine);
      }

      // Outer Excavation Envelope (custom swept BufferGeometry along 3D curve)
      if (showEnvelopes && visibility.tunnelAlignment) {
        const envGeo = buildSweptTunnelGeometry(curve, outerRadius, 0, 1, 56, 20);
        const envMesh = new THREE.Mesh(
          envGeo,
          new THREE.MeshBasicMaterial({
            color: boreIdx >= alignment.boreCurves.length ? '#a855f7' : '#38bdf8',
            wireframe: true,
            transparent: true,
            opacity: 0.14,
          }),
        );
        dynamicGroup.add(envMesh);
      }

      // Compute excavation progress along this curve
      const isBranch = boreIdx >= alignment.boreCurves.length;
      const boreLag = boreIdx === 0 ? 0 : isBranch ? curveLen * 0.25 : Math.min(30, curveLen * 0.12);
      const boreExcavated =
        simState.status === 'idle'
          ? 0
          : Math.max(0, Math.min(curveLen, simState.distanceExcavated - boreLag));

      const endU = Math.min(1, boreExcavated / Math.max(1, curveLen));

      // Unexcavated / Proposed Tunnel Shell ahead of TBM (always clearly visible!)
      if (visibility.tunnelAlignment && endU < 0.995) {
        const unexcGeo = buildSweptTunnelGeometry(
          curve,
          outerRadius * 0.94,
          endU,
          1,
          56,
          20,
        );
        const unexcMat = new THREE.MeshStandardMaterial({
          color: isBranch ? '#a855f7' : '#0ea5e9',
          emissive: isBranch ? '#6b21a8' : '#0369a1',
          emissiveIntensity: 0.3,
          transparent: true,
          opacity: 0.34,
          roughness: 0.5,
          side: THREE.DoubleSide,
          depthWrite: false,
        });
        dynamicGroup.add(new THREE.Mesh(unexcGeo, unexcMat));
      }

      // Excavated Tunnel Shell + Oriented Precast Lining Rings behind TBM
      const previewDist =
        simState.status === 'idle' ? Math.min(20, curveLen * 0.1) : boreExcavated;

      if (visibility.excavatedTunnel && previewDist > 1) {
        const previewEndU = Math.min(1, previewDist / Math.max(1, curveLen));
        const innerWallGeo = buildSweptTunnelGeometry(curve, innerRadius, 0, previewEndU, 48, 20);
        const innerWallMat = new THREE.MeshStandardMaterial({
          color: '#475569',
          roughness: 0.8,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.82,
        });
        dynamicGroup.add(new THREE.Mesh(innerWallGeo, innerWallMat));

        const ringCount = Math.floor(previewDist / ringLength);
        if (ringCount > 0) {
          const instancedRings = new THREE.InstancedMesh(ringGeo, ringMat, ringCount);
          for (let i = 0; i < ringCount; i++) {
            const u = Math.min(1, ((i + 0.5) * ringLength) / Math.max(1, curveLen));
            const mat = getCurveTransformMatrix(curve, u, curveLen);
            instancedRings.setMatrixAt(i, mat);
          }
          instancedRings.instanceMatrix.needsUpdate = true;
          dynamicGroup.add(instancedRings);
        }
      }

      // TBM Assembly oriented along exact 3D curve tangent (yaw + pitch)
      if (visibility.tbm && !isBranch) {
        const pose = getTBMPoseAlongCurve(curve, boreExcavated);
        const tbmGroup = new THREE.Group();
        tbmGroup.position.copy(pose.position);
        tbmGroup.quaternion.copy(pose.quaternion);

        const shieldLen = 9.5;
        const shieldGeo = new THREE.CylinderGeometry(
          outerRadius * 0.98,
          outerRadius * 0.98,
          shieldLen,
          28,
        );
        const shieldMesh = new THREE.Mesh(
          shieldGeo,
          new THREE.MeshStandardMaterial({ color: '#e2e8f0', metalness: 0.55, roughness: 0.35 }),
        );
        shieldMesh.rotation.x = Math.PI / 2;
        shieldMesh.position.z = -shieldLen / 2;
        tbmGroup.add(shieldMesh);

        const gantryGeo = new THREE.BoxGeometry(innerRadius * 1.1, innerRadius * 0.88, 13);
        const gantryMesh = new THREE.Mesh(
          gantryGeo,
          new THREE.MeshStandardMaterial({ color: '#f59e0b', metalness: 0.4, roughness: 0.5 }),
        );
        gantryMesh.position.set(0, -innerRadius * 0.15, -shieldLen - 6.5);
        tbmGroup.add(gantryMesh);

        const cutterGroup = new THREE.Group();
        cutterGroup.position.set(0, 0, 0.3);
        const faceDisc = new THREE.Mesh(
          new THREE.CylinderGeometry(outerRadius, outerRadius, 0.5, 28),
          new THREE.MeshStandardMaterial({ color: '#f59e0b', metalness: 0.65, roughness: 0.3 }),
        );
        faceDisc.rotation.x = Math.PI / 2;
        cutterGroup.add(faceDisc);

        const spokeGeo = new THREE.BoxGeometry(outerRadius * 1.96, 0.42, 0.7);
        const spokeMat = new THREE.MeshStandardMaterial({ color: '#1e293b', metalness: 0.7 });
        for (let s = 0; s < 3; s++) {
          const spoke = new THREE.Mesh(spokeGeo, spokeMat);
          spoke.rotation.z = (s * Math.PI) / 3;
          spoke.position.z = 0.15;
          cutterGroup.add(spoke);
        }

        tbmGroup.add(cutterGroup);

        // Muck particles inside TBM local space (flows along -Z behind TBM!)
        if (boreIdx === 0 && simState.status === 'running') {
          const pCount = 70;
          const pPositions = new Float32Array(pCount * 3);
          for (let i = 0; i < pCount; i++) {
            pPositions[i * 3] = (Math.random() - 0.5) * innerRadius * 0.55;
            pPositions[i * 3 + 1] = -innerRadius * 0.25 + (Math.random() - 0.5) * 0.5;
            pPositions[i * 3 + 2] = -4 - Math.random() * 22;
          }
          const pGeo = new THREE.BufferGeometry();
          pGeo.setAttribute('position', new THREE.BufferAttribute(pPositions, 3));
          const points = new THREE.Points(
            pGeo,
            new THREE.PointsMaterial({ color: SOIL_DATABASE[config.soilType].color, size: 0.6 }),
          );
          tbmGroup.add(points);
          objs.muckParticles = { points, tangent: pose.tangent };
        }

        dynamicGroup.add(tbmGroup);
        objs.cutterHeads.push(cutterGroup);
        objs.tbmGroups.push(tbmGroup);
      }
    });

    // Branching Network Junction / Station Chamber
    if (alignment.branchJunctionPoint) {
      const jGeo = new THREE.BoxGeometry(
        outerRadius * 3.2,
        outerRadius * 2.4,
        outerRadius * 3.4,
      );
      const jMesh = new THREE.Mesh(
        jGeo,
        new THREE.MeshStandardMaterial({
          color: '#a855f7',
          transparent: true,
          opacity: 0.35,
        }),
      );
      jMesh.position.copy(alignment.branchJunctionPoint);
      dynamicGroup.add(jMesh);
    }

    // 7. Interactive Route Control Points (clickable via Raycasting)
    if (visibility.controlPoints) {
      const cpGeo = new THREE.SphereGeometry(2.1, 16, 16);
      for (const cp of alignment.controlPoints) {
        const isSel = cp.id === selectedControlPointId;
        const cpMesh = new THREE.Mesh(
          cpGeo,
          new THREE.MeshStandardMaterial({
            color: isSel ? '#facc15' : '#38bdf8',
            emissive: isSel ? '#ca8a04' : '#0284c7',
            emissiveIntensity: 0.75,
          }),
        );
        cpMesh.position.set(cp.x, cp.y, cp.z);
        cpMesh.userData.cpId = cp.id;
        dynamicGroup.add(cpMesh);
        objs.controlPointMeshes.push(cpMesh);
      }
    }

    // 8. 3D Ground-Cover Measurement Bars along Lead Bore (surface -> crown)
    if (visibility.tunnelAlignment && alignment.boreCurves.length > 0) {
      const leadCurve = alignment.boreCurves[0];
      const coverSamples = 7;
      for (let i = 1; i < coverSamples; i++) {
        const u = i / coverSamples;
        const pt = leadCurve.getPointAt(u);
        const surfY = getTerrainElevation(pt.x, pt.z, config.terrain, len);
        const crownY = pt.y + outerRadius;
        const coverH = Math.max(0.2, surfY - crownY);
        const barColor =
          coverH < config.route.minGroundCoverM
            ? '#ef4444'
            : coverH < config.route.preferredGroundCoverM
              ? '#f59e0b'
              : '#22c55e';
        const barGeo = new THREE.CylinderGeometry(0.22, 0.22, coverH, 8);
        const barMesh = new THREE.Mesh(
          barGeo,
          new THREE.MeshBasicMaterial({ color: barColor, transparent: true, opacity: 0.75 }),
        );
        barMesh.position.set(pt.x, crownY + coverH / 2, pt.z);
        dynamicGroup.add(barMesh);
      }
    }

    // 9. 3D Risk Zone Beacons
    if (visibility.riskZones) {
      const warnGeo = new THREE.SphereGeometry(outerRadius * 1.65, 16, 16);
      const warnMat = new THREE.MeshBasicMaterial({
        color: '#ef4444',
        wireframe: true,
        transparent: true,
        opacity: 0.75,
      });
      for (const r of risks) {
        if (r.worldPoint) {
          const wm = new THREE.Mesh(warnGeo, warnMat);
          wm.position.set(r.worldPoint[0], r.worldPoint[1], r.worldPoint[2]);
          dynamicGroup.add(wm);
          objs.warningMeshes.push(wm);
        }
      }
    }
  }, [
    config,
    simState.status,
    simState.distanceExcavated,
    risks,
    visibility,
    selectedControlPointId,
    xrayGround,
    showEnvelopes,
    cameraPreset,
  ]);

  const layerLabels: { key: keyof VisibilityLayers; label: string }[] = [
    { key: 'terrainSurface', label: 'Terrain Surface' },
    { key: 'geologicalLayers', label: 'Geological Layers' },
    { key: 'tunnelAlignment', label: 'Tunnel Alignment' },
    { key: 'excavatedTunnel', label: 'Excavated Tunnel & Rings' },
    { key: 'tbm', label: 'TBM Assembly' },
    { key: 'utilities', label: 'Underground Utilities' },
    { key: 'buildings', label: 'Buildings & Piles' },
    { key: 'waterTable', label: 'Water Table' },
    { key: 'controlPoints', label: 'Route Control Points' },
    { key: 'riskZones', label: 'Risk Zones' },
  ];

  return (
    <div
      ref={wrapperRef}
      className={`viewport-wrapper ${isFullscreen ? 'viewport-fullscreen' : ''}`}
    >
      <div ref={mountRef} className="viewport-canvas" />

      {/* Top-left HUD overlay */}
      <div className="viewport-hud-top">
        <div className="hud-badge">
          <span className="hud-dot" />
          <span>360° WebGL Scene • {config.route.routeType.replace('_', ' ').toUpperCase()}</span>
        </div>
        <div className="hud-legend">
          <span className="legend-item">
            <i style={{ background: '#22c55e' }} /> Terrain
          </span>
          <span className="legend-item">
            <i style={{ background: '#38bdf8' }} /> Water ({config.groundwaterDepth}m)
          </span>
          <span className="legend-item">
            <i style={{ background: '#f59e0b' }} /> TBM &amp; Route
          </span>
          <span className="legend-item">
            <i style={{ background: '#ef4444' }} /> Risk Zone
          </span>
        </div>
      </div>

      {/* Layers Visibility Popover */}
      {showLayersMenu && (
        <div className="layers-popover">
          <div className="layers-pop-title">Scene Visibility Layers</div>
          {layerLabels.map((item) => (
            <label key={item.key} className="layer-check-row">
              <input
                type="checkbox"
                checked={visibility[item.key]}
                onChange={() => onToggleVisibility(item.key)}
              />
              <span>{item.label}</span>
            </label>
          ))}
        </div>
      )}

      {/* Bottom Camera & Layer Controls */}
      <div className="viewport-controls">
        <div className="control-group">
          <button
            className={`vp-btn ${cameraPreset === 'overview' ? 'active' : ''}`}
            onClick={() => selectPreset('overview')}
          >
            <Compass size={13} /> Terrain
          </button>
          <button
            className={`vp-btn ${cameraPreset === 'top' ? 'active' : ''}`}
            onClick={() => selectPreset('top')}
          >
            <Eye size={13} /> Top
          </button>
          <button
            className={`vp-btn ${cameraPreset === 'side' ? 'active' : ''}`}
            onClick={() => selectPreset('side')}
          >
            <Maximize2 size={13} /> Side
          </button>
          <button
            className={`vp-btn ${cameraPreset === 'cutaway' ? 'active' : ''}`}
            onClick={() => selectPreset('cutaway')}
          >
            Cutaway
          </button>
          <button
            className={`vp-btn ${cameraPreset === 'xray' ? 'active' : ''}`}
            onClick={() => selectPreset('xray')}
          >
            X-Ray
          </button>
          <button
            className={`vp-btn ${cameraPreset === 'tbm' ? 'active' : ''}`}
            onClick={() => selectPreset('tbm')}
          >
            <Video size={13} /> TBM
          </button>
        </div>

        <div className="control-group">
          <button
            className={`vp-btn ${xrayGround ? 'active' : ''}`}
            onClick={() => setXrayGround((v) => !v)}
          >
            <Layers size={13} /> X-Ray
          </button>
          <button
            className={`vp-btn ${showEnvelopes ? 'active' : ''}`}
            onClick={() => setShowEnvelopes((v) => !v)}
          >
            Envelopes
          </button>
          <button
            className={`vp-btn ${visibility.controlPoints ? 'active' : ''}`}
            onClick={() => onToggleVisibility('controlPoints')}
            title="Show / Click 3D Route Control Points"
          >
            <Crosshair size={13} /> Points
          </button>
          <button
            className={`vp-btn ${showLayersMenu ? 'active' : ''}`}
            onClick={() => setShowLayersMenu((v) => !v)}
          >
            <SlidersHorizontal size={13} /> Layers
          </button>
        </div>

        <div className="control-group">
          <button
            className={`vp-btn ${isFullscreen ? 'active' : ''}`}
            onClick={toggleFullscreen}
          >
            {isFullscreen ? <Minimize size={13} /> : <Maximize size={13} />}
            {isFullscreen ? 'Exit' : 'Fullscreen'}
          </button>
        </div>

        {isFullscreen && (
          <div className="control-group">
            {simState.status === 'running' ? (
              <button className="vp-btn active" onClick={onPauseSim}>
                <Pause size={13} /> Pause
              </button>
            ) : (
              <button
                className="vp-btn active"
                onClick={simState.status === 'paused' ? onResumeSim : onStartSim}
              >
                <Play size={13} /> {simState.status === 'paused' ? 'Resume' : 'Start Sim'}
              </button>
            )}
            <button className="vp-btn" onClick={onResetSim}>
              <RotateCcw size={13} /> Reset
            </button>
            <span className="fs-sim-readout">
              {simState.distanceExcavated.toFixed(1)}m / {config.tunnelLength}m (Day{' '}
              {simState.elapsedDays.toFixed(1)})
            </span>
          </div>
        )}
      </div>
    </div>
  );
};
