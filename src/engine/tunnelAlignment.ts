import * as THREE from 'three';
import type { RouteControlPoint, TunnelConfig } from '../types/tunnel';
import { getTerrainElevation } from './terrainGenerator';

export interface CurveFrame {
  u: number;
  chainageM: number;
  position: THREE.Vector3;
  tangent: THREE.Vector3;
  right: THREE.Vector3;
  up: THREE.Vector3;
}

export interface GeneratedAlignment {
  controlPoints: RouteControlPoint[];
  mainCurve: THREE.CatmullRomCurve3;
  totalLengthM: number;
  boreCurves: THREE.CatmullRomCurve3[];
  branchCurve: THREE.CatmullRomCurve3 | null;
  branchJunctionPoint: THREE.Vector3 | null;
}

/**
 * Reusable terrain height lookup matching the exact rendered terrain mesh coordinate system.
 */
export function getTerrainHeightAt(
  x: number,
  z: number,
  config: TunnelConfig,
): number {
  return getTerrainElevation(x, z, config.terrain, config.tunnelLength);
}

/**
 * Applies terrain-following elevation profile to a sequence of 3D control points:
 * - Samples actual terrain elevation at each (x, z)
 * - Subtracts preferred ground cover + tunnel radius (+ elevationOffsetM)
 * - Smooths the profile to eliminate small surface ripples
 * - Limits step-to-step gradient to keep vertical curves realistic
 */
function applyTerrainFollowingProfile(
  pts: RouteControlPoint[],
  config: TunnelConfig,
): RouteControlPoint[] {
  const { route, tunnelDiameter, liningThickness } = config;
  const radius = (tunnelDiameter + (2 * liningThickness) / 1000 + 0.08) / 2;
  const desiredCover = Math.max(route.minGroundCoverM, route.preferredGroundCoverM);

  // 1. Sample raw target centerline elevation from actual terrain
  let ys = pts.map((p) => {
    const surfY = getTerrainHeightAt(p.x, p.z, config);
    return surfY - desiredCover - radius + route.elevationOffsetM;
  });

  // 2. Multi-pass vertical curve smoothing
  const passes = Math.max(1, Math.round(route.verticalSmoothing * 8));
  for (let pass = 0; pass < passes; pass++) {
    const next = [...ys];
    for (let i = 1; i < ys.length - 1; i++) {
      next[i] = ys[i - 1] * 0.25 + ys[i] * 0.5 + ys[i + 1] * 0.25;
    }
    ys = next;
  }

  // 3. Enforce smooth gradient constraint between consecutive control points
  const maxGrad = Math.max(1.0, route.maxGradientThresholdPct) / 100;
  for (let pass = 0; pass < 3; pass++) {
    for (let i = 1; i < pts.length; i++) {
      const ds = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z);
      const maxDy = ds * maxGrad;
      const dy = ys[i] - ys[i - 1];
      if (Math.abs(dy) > maxDy) {
        ys[i] = ys[i - 1] + Math.sign(dy) * maxDy;
      }
    }
    for (let i = pts.length - 2; i >= 0; i--) {
      const ds = Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].z - pts[i].z);
      const maxDy = ds * maxGrad;
      const dy = ys[i] - ys[i + 1];
      if (Math.abs(dy) > maxDy) {
        ys[i] = ys[i + 1] + Math.sign(dy) * maxDy;
      }
    }
  }

  // Ensure tunnel stays underground (never pokes above terrain surface)
  return pts.map((p, idx) => {
    const surfY = getTerrainHeightAt(p.x, p.z, config);
    const maxSafeY = surfY - radius - 2.0;
    return {
      ...p,
      y: Number(Math.min(ys[idx], maxSafeY).toFixed(2)),
    };
  });
}

/**
 * Generates parametric 3D control points from the user's RouteConfig,
 * or uses customControlPoints if the user has manually edited them.
 */
export function buildControlPoints(config: TunnelConfig): RouteControlPoint[] {
  const { route, tunnelLength, tunnelDepth, terrain } = config;

  if (route.customControlPoints && route.customControlPoints.length >= 2) {
    return route.customControlPoints;
  }

  const halfLen = tunnelLength / 2;
  const baseDepthY = terrain.baseElevation - tunnelDepth;
  const dirSign = route.turnDirection === 'left' ? -1 : 1;
  let pts: RouteControlPoint[] = [];

  const angleRad = (Math.max(5, route.turningAngleDeg) * Math.PI) / 180;
  const secondAngleRad = (Math.max(5, route.secondTurningAngleDeg) * Math.PI) / 180;

  if (
    route.routeType === 'straight' ||
    route.routeType === 'twin_alignment' ||
    route.routeType === 'mountain_terrain'
  ) {
    const segs = route.routeType === 'mountain_terrain' || route.terrainFollowing ? 18 : 6;
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      pts.push({
        id: `cp_${i}`,
        x: 0,
        y: baseDepthY,
        z: Number((-halfLen + t * tunnelLength).toFixed(2)),
      });
    }
  } else if (route.routeType === 'horizontal_curve') {
    const numSegs = 14;
    const totalAngle = angleRad * (route.curveSegments >= 2 ? 1.35 : 1);
    const radiusScale = Math.max(0.65, Math.min(1.5, 220 / Math.max(60, route.curveRadius)));
    const effectiveAngle = Math.min(Math.PI * 0.78, totalAngle * radiusScale);

    let x = 0;
    let z = -halfLen;
    let heading = 0;
    const stepLen = tunnelLength / numSegs;

    pts.push({ id: 'cp_0', x, y: baseDepthY, z });
    for (let i = 1; i <= numSegs; i++) {
      if (i > 2) {
        heading += (effectiveAngle / (numSegs - 2)) * dirSign;
      }
      x += Math.sin(heading) * stepLen;
      z += Math.cos(heading) * stepLen;
      pts.push({
        id: `cp_${i}`,
        x: Number(x.toFixed(2)),
        y: baseDepthY,
        z: Number(z.toFixed(2)),
      });
    }
  } else if (route.routeType === 'vertical_gradient') {
    const startY = route.startElevation;
    const gradPct = Math.abs(route.verticalGradientPct) > 0.05 ? route.verticalGradientPct : -2.5;
    const endY = startY + (gradPct / 100) * tunnelLength;
    const numSegs = 12;

    for (let i = 0; i <= numSegs; i++) {
      const t = i / numSegs;
      const smoothT = t * t * (3 - 2 * t);
      const y = startY + (endY - startY) * smoothT;
      pts.push({
        id: `cp_${i}`,
        x: 0,
        y: Number(y.toFixed(2)),
        z: Number((-halfLen + t * tunnelLength).toFixed(2)),
      });
    }
  } else if (route.routeType === 's_curve') {
    const numSegs = 16;
    const stepLen = tunnelLength / numSegs;
    const rScale1 = Math.max(0.7, Math.min(1.45, 220 / Math.max(60, route.curveRadius)));
    const rScale2 = Math.max(0.7, Math.min(1.45, 220 / Math.max(60, route.secondCurveRadius)));

    let x = 0;
    let z = -halfLen;
    let heading = 0;
    pts.push({ id: 'cp_0', x, y: baseDepthY, z });

    const peakHeading1 = Math.min(Math.PI * 0.45, angleRad * rScale1) * dirSign;
    const peakHeading2 = -Math.min(Math.PI * 0.45, secondAngleRad * rScale2) * dirSign;

    for (let i = 1; i <= numSegs; i++) {
      const t = i / numSegs;
      if (t <= 0.35) {
        heading = peakHeading1 * (t / 0.35);
      } else if (t <= 0.72) {
        const u = (t - 0.35) / 0.37;
        heading = peakHeading1 + (peakHeading2 - peakHeading1) * u;
      } else {
        const u = (t - 0.72) / 0.28;
        heading = peakHeading2 * (1 - u * 0.65);
      }
      x += Math.sin(heading) * stepLen;
      z += Math.cos(heading) * stepLen;
      pts.push({
        id: `cp_${i}`,
        x: Number(x.toFixed(2)),
        y: baseDepthY,
        z: Number(z.toFixed(2)),
      });
    }
  } else if (route.routeType === 'combined_3d') {
    const startY = route.startElevation;
    const gradPct = Math.abs(route.verticalGradientPct) > 0.05 ? route.verticalGradientPct : -2.2;
    const endY = startY + (gradPct / 100) * tunnelLength;
    const numSegs = 14;
    const stepLen = tunnelLength / numSegs;
    const rScale = Math.max(0.7, Math.min(1.4, 220 / Math.max(60, route.curveRadius)));
    const effectiveAngle = Math.min(Math.PI * 0.7, angleRad * rScale);

    let x = 0;
    let z = -halfLen;
    let heading = 0;
    pts.push({ id: 'cp_0', x, y: startY, z });

    for (let i = 1; i <= numSegs; i++) {
      const t = i / numSegs;
      if (i > 1) {
        heading += (effectiveAngle / (numSegs - 1)) * dirSign;
      }
      x += Math.sin(heading) * stepLen;
      z += Math.cos(heading) * stepLen;
      const y = startY + (endY - startY) * (t * t * (3 - 2 * t));
      pts.push({
        id: `cp_${i}`,
        x: Number(x.toFixed(2)),
        y: Number(y.toFixed(2)),
        z: Number(z.toFixed(2)),
      });
    }
  } else {
    // branching_network
    const numSegs = 12;
    for (let i = 0; i <= numSegs; i++) {
      const t = i / numSegs;
      const x = Math.sin(t * angleRad * 0.45) * 24 * dirSign;
      pts.push({
        id: `cp_${i}`,
        x: Number(x.toFixed(2)),
        y: baseDepthY,
        z: Number((-halfLen + t * tunnelLength).toFixed(2)),
      });
    }
  }

  // Apply Mountain-Following / Terrain-Following vertical elevation profile if enabled
  if (route.terrainFollowing || route.routeType === 'mountain_terrain') {
    pts = applyTerrainFollowingProfile(pts, config);
  }

  return pts;
}

/**
 * Generates the main CatmullRomCurve3, parallel twin bore curves (offset laterally),
 * and optional branching tunnel curve.
 */
export function generateAlignment(config: TunnelConfig): GeneratedAlignment {
  const controlPoints = buildControlPoints(config);
  const vectors = controlPoints.map((p) => new THREE.Vector3(p.x, p.y, p.z));
  const mainCurve = new THREE.CatmullRomCurve3(vectors, false, 'centripetal', 0.5);
  const totalLengthM = mainCurve.getLength();

  const boreOffsets: number[] =
    config.parallelTunnels === 1
      ? [0]
      : config.parallelTunnels === 2
        ? [-config.tunnelSpacing / 2, config.tunnelSpacing / 2]
        : [-config.tunnelSpacing, 0, config.tunnelSpacing];

  const boreCurves: THREE.CatmullRomCurve3[] = boreOffsets.map((offset) => {
    if (offset === 0) return mainCurve;
    const sampleCount = 32;
    const offsetPts: THREE.Vector3[] = [];
    const worldUp = new THREE.Vector3(0, 1, 0);
    for (let i = 0; i <= sampleCount; i++) {
      const u = i / sampleCount;
      const pt = mainCurve.getPointAt(u);
      const tan = mainCurve.getTangentAt(u).normalize();
      const right = new THREE.Vector3().crossVectors(tan, worldUp).normalize();
      if (right.lengthSq() < 0.001) right.set(1, 0, 0);
      offsetPts.push(pt.clone().addScaledVector(right, offset));
    }
    return new THREE.CatmullRomCurve3(offsetPts, false, 'centripetal', 0.5);
  });

  let branchCurve: THREE.CatmullRomCurve3 | null = null;
  let branchJunctionPoint: THREE.Vector3 | null = null;
  if (config.route.routeType === 'branching_network') {
    const jU = Math.max(0.2, Math.min(0.8, config.route.branchStartRatio));
    const jPt = mainCurve.getPointAt(jU);
    const jTan = mainCurve.getTangentAt(jU).normalize();
    branchJunctionPoint = jPt.clone();

    const branchRad = (config.route.branchAngleDeg * Math.PI) / 180;
    const dir = config.route.turnDirection === 'left' ? -1 : 1;
    const bLen = Math.max(80, config.route.branchLength);

    const bPts: THREE.Vector3[] = [jPt.clone()];
    const cur = jPt.clone();
    const baseHeading = Math.atan2(jTan.x, jTan.z);
    for (let i = 1; i <= 6; i++) {
      const t = i / 6;
      const h = baseHeading + branchRad * dir * Math.min(1, t * 1.25);
      const step = bLen / 6;
      cur.x += Math.sin(h) * step;
      cur.z += Math.cos(h) * step;
      cur.y -= t * 2.5;
      bPts.push(cur.clone());
    }
    branchCurve = new THREE.CatmullRomCurve3(bPts, false, 'centripetal', 0.5);
  }

  return {
    controlPoints,
    mainCurve,
    totalLengthM,
    boreCurves,
    branchCurve,
    branchJunctionPoint,
  };
}

/**
 * Computes twist-free curve frames along a CatmullRomCurve3 using world-up reference.
 */
export function computeCurveFrame(
  curve: THREE.CatmullRomCurve3,
  u: number,
  totalLengthM: number,
): CurveFrame {
  const clampedU = Math.max(0, Math.min(1, u));
  const position = curve.getPointAt(clampedU);
  const tangent = curve.getTangentAt(clampedU).normalize();
  const worldUp = new THREE.Vector3(0, 1, 0);

  let right = new THREE.Vector3().crossVectors(tangent, worldUp);
  if (right.lengthSq() < 1e-5) {
    right = new THREE.Vector3(1, 0, 0);
  } else {
    right.normalize();
  }
  const up = new THREE.Vector3().crossVectors(right, tangent).normalize();

  return {
    u: clampedU,
    chainageM: clampedU * totalLengthM,
    position,
    tangent,
    right,
    up,
  };
}
