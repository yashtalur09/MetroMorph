import type { RouteMetricsSummary, SoilType, TunnelConfig } from '../types/tunnel';
import { generateAlignment } from './tunnelAlignment';
import { getTerrainElevation } from './terrainGenerator';
import { getGeologyAlongAlignment } from './geologicalLayers';

export function computeRouteMetrics(config: TunnelConfig): RouteMetricsSummary {
  const alignment = generateAlignment(config);
  const { mainCurve, boreCurves, totalLengthM } = alignment;

  const overcutM = 0.08;
  const liningM = config.liningThickness / 1000;
  const excavationDiameter = config.tunnelDiameter + 2 * liningM + overcutM;
  const radius = excavationDiameter / 2;

  const sampleCount = 40;
  const profileSamples: RouteMetricsSummary['profileSamples'] = [];
  const layersSet = new Set<SoilType>();

  let minDepth = Infinity;
  let maxDepth = -Infinity;
  let minTunnelElev = Infinity;
  let maxTunnelElev = -Infinity;
  let totalElevGain = 0;
  let totalElevLoss = 0;
  let minTerrainElev = Infinity;
  let maxTerrainElev = -Infinity;
  let minCover = Infinity;
  let sumCover = 0;
  let maxGradientPct = 0;
  let minHorizRadius = Infinity;
  let horizontalCurveCount = 0;
  let verticalTransitionCount = 0;

  let prevPt = mainCurve.getPointAt(0);
  let prevHorizHeading: number | null = null;
  let prevGradSign = 0;
  let inCurve = false;

  for (let i = 0; i <= sampleCount; i++) {
    const u = i / sampleCount;
    const pt = mainCurve.getPointAt(u);
    const tan = mainCurve.getTangentAt(u).normalize();
    const chainageM = u * totalLengthM;

    const surfY = getTerrainElevation(pt.x, pt.z, config.terrain, config.tunnelLength);
    const depthBelowTerrain = surfY - pt.y;
    const coverM = depthBelowTerrain - radius;
    const waterTableElevationM = config.terrain.baseElevation - config.groundwaterDepth;

    minTerrainElev = Math.min(minTerrainElev, surfY);
    maxTerrainElev = Math.max(maxTerrainElev, surfY);
    minTunnelElev = Math.min(minTunnelElev, pt.y);
    maxTunnelElev = Math.max(maxTunnelElev, pt.y);
    if (i > 0) {
      const dy = pt.y - prevPt.y;
      if (dy > 0) totalElevGain += dy;
      else totalElevLoss += Math.abs(dy);
    }
    minDepth = Math.min(minDepth, depthBelowTerrain);
    maxDepth = Math.max(maxDepth, depthBelowTerrain);
    minCover = Math.min(minCover, coverM);
    sumCover += coverM;

    const horizStep = Math.hypot(tan.x, tan.z);
    const gradPct = horizStep > 1e-4 ? (tan.y / horizStep) * 100 : 0;
    maxGradientPct = Math.max(maxGradientPct, Math.abs(gradPct));

    const gradSign = Math.abs(gradPct) < 0.25 ? 0 : Math.sign(gradPct);
    if (i > 0 && gradSign !== prevGradSign) {
      verticalTransitionCount++;
    }
    prevGradSign = gradSign;

    // Estimate local horizontal radius of curvature
    const heading = Math.atan2(tan.x, tan.z);
    if (prevHorizHeading !== null && i > 0) {
      let dHeading = heading - prevHorizHeading;
      while (dHeading > Math.PI) dHeading -= Math.PI * 2;
      while (dHeading < -Math.PI) dHeading += Math.PI * 2;
      const dsHoriz = Math.hypot(pt.x - prevPt.x, pt.z - prevPt.z);
      if (Math.abs(dHeading) > 0.008 && dsHoriz > 0.5) {
        const localR = dsHoriz / Math.abs(dHeading);
        minHorizRadius = Math.min(minHorizRadius, localR);
        if (!inCurve) {
          horizontalCurveCount++;
          inCurve = true;
        }
      } else {
        inCurve = false;
      }
    }
    prevHorizHeading = heading;
    prevPt = pt;

    const geo = getGeologyAlongAlignment(config, chainageM);
    layersSet.add(geo.soilType);

    profileSamples.push({
      chainageM: Number(chainageM.toFixed(1)),
      surfaceElevationM: Number(surfY.toFixed(2)),
      tunnelAxisElevationM: Number(pt.y.toFixed(2)),
      tunnelCrownElevationM: Number((pt.y + radius).toFixed(2)),
      waterTableElevationM: Number(waterTableElevationM.toFixed(2)),
      coverM: Number(coverM.toFixed(2)),
      gradientPct: Number(gradPct.toFixed(2)),
      soilType: geo.soilType,
    });
  }

  const startPt = mainCurve.getPointAt(0);
  const endPt = mainCurve.getPointAt(1);
  const horizontalProjectedLengthM = (() => {
    let sum = 0;
    let p0 = startPt;
    for (let i = 1; i <= sampleCount; i++) {
      const p1 = mainCurve.getPointAt(i / sampleCount);
      sum += Math.hypot(p1.x - p0.x, p1.z - p0.z);
      p0 = p1;
    }
    return sum;
  })();

  // 3D minimum utility clearance along all bore curves
  let minUtilityClearanceM = Infinity;
  const halfLen = config.tunnelLength / 2;
  for (const util of config.utilities) {
    if (!util.enabled) continue;
    const utilZ = util.stationAlongTunnel - halfLen;
    const utilSurfY = getTerrainElevation(
      util.lateralOffset,
      utilZ,
      config.terrain,
      config.tunnelLength,
    );
    const utilY = utilSurfY - util.depth;

    for (const curve of boreCurves) {
      for (let i = 0; i <= 30; i++) {
        const bp = curve.getPointAt(i / 30);
        let dist: number;
        if (util.orientation === 'crossing') {
          // Pipe runs along X at Y=utilY, Z=utilZ
          dist = Math.hypot(bp.y - utilY, bp.z - utilZ);
        } else {
          // Pipe runs along Z at X=util.lateralOffset, Y=utilY
          dist = Math.hypot(bp.x - util.lateralOffset, bp.y - utilY);
        }
        const clear = dist - radius - util.diameter / 2;
        if (clear < minUtilityClearanceM) minUtilityClearanceM = clear;
      }
    }
  }

  const crossSectionArea = Math.PI * radius * radius;
  const branchLen = alignment.branchCurve ? alignment.branchCurve.getLength() : 0;
  const excavationVolumeM3 =
    crossSectionArea * (totalLengthM * config.parallelTunnels + branchLen);

  const boreFactor =
    config.parallelTunnels === 1 ? 1 : 1 + (config.parallelTunnels - 1) * 0.72;
  const estimatedDurationDays =
    ((totalLengthM + branchLen) / Math.max(0.5, config.excavationSpeed)) * boreFactor;

  return {
    total3DLengthM: Number(totalLengthM.toFixed(1)),
    horizontalProjectedLengthM: Number(horizontalProjectedLengthM.toFixed(1)),
    startElevationM: Number(startPt.y.toFixed(2)),
    endElevationM: Number(endPt.y.toFixed(2)),
    minTunnelElevationM: Number(minTunnelElev.toFixed(2)),
    maxTunnelElevationM: Number(maxTunnelElev.toFixed(2)),
    totalElevationGainM: Number(totalElevGain.toFixed(2)),
    totalElevationLossM: Number(totalElevLoss.toFixed(2)),
    totalElevationChangeM: Number((endPt.y - startPt.y).toFixed(2)),
    minDepthBelowTerrainM: Number(minDepth.toFixed(2)),
    maxDepthBelowTerrainM: Number(maxDepth.toFixed(2)),
    minTerrainElevationM: Number(minTerrainElev.toFixed(2)),
    maxTerrainElevationM: Number(maxTerrainElev.toFixed(2)),
    terrainElevationVariationM: Number((maxTerrainElev - minTerrainElev).toFixed(2)),
    minGroundCoverM: Number(minCover.toFixed(2)),
    avgGroundCoverM: Number((sumCover / (sampleCount + 1)).toFixed(2)),
    minCoverRatio: Number((minCover / excavationDiameter).toFixed(2)),
    maxVerticalGradientPct: Number(maxGradientPct.toFixed(2)),
    minHorizontalRadiusM:
      minHorizRadius === Infinity ? null : Number(minHorizRadius.toFixed(0)),
    horizontalCurveCount,
    verticalTransitionCount,
    geologicalLayersEncountered: Array.from(layersSet),
    minUtilityClearanceM:
      minUtilityClearanceM === Infinity ? Infinity : Number(minUtilityClearanceM.toFixed(2)),
    excavationVolumeM3: Math.round(excavationVolumeM3),
    estimatedDurationDays: Math.round(estimatedDurationDays),
    profileSamples,
  };
}
