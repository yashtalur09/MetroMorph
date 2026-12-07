import type { TunnelConfig, TunnelRisk } from '../types/tunnel';
import { computeRouteMetrics } from './routeMetrics';
import { generateAlignment } from './tunnelAlignment';
import { getTerrainElevation } from './terrainGenerator';

export function validateRoute(config: TunnelConfig): TunnelRisk[] {
  const rm = computeRouteMetrics(config);
  const alignment = generateAlignment(config);
  const issues: TunnelRisk[] = [];

  const overcutM = 0.08;
  const liningM = config.liningThickness / 1000;
  const excDiam = config.tunnelDiameter + 2 * liningM + overcutM;
  const radius = excDiam / 2;

  // 1. Excessive vertical gradient
  if (rm.maxVerticalGradientPct > config.route.maxGradientThresholdPct) {
    issues.push({
      id: 'route_gradient',
      severity:
        rm.maxVerticalGradientPct > config.route.maxGradientThresholdPct * 1.4
          ? 'high'
          : 'medium',
      title: 'Vertical Gradient Exceeds Preliminary Limit',
      reason: `Maximum vertical gradient is ${rm.maxVerticalGradientPct.toFixed(1)}% (exceeds configurable ${config.route.maxGradientThresholdPct.toFixed(1)}% preliminary metro threshold).`,
      correctiveAction:
        'Reduce vertical gradient percentage, lengthen transition zones, or adjust start/end elevations.',
      locationLabel: 'Inclined Alignment Section',
      highlightType: 'gradient',
      quickFix: {
        label: `Cap gradient to ${config.route.maxGradientThresholdPct}%`,
        patch: {
          route: {
            ...config.route,
            verticalGradientPct:
              Math.sign(config.route.verticalGradientPct || 1) *
              config.route.maxGradientThresholdPct,
            customControlPoints: null,
          },
        },
      },
    });
  }

  // 2. Tight horizontal curve radius
  if (
    rm.minHorizontalRadiusM !== null &&
    rm.minHorizontalRadiusM < config.route.minRadiusThresholdM
  ) {
    issues.push({
      id: 'route_curvature',
      severity:
        rm.minHorizontalRadiusM < config.route.minRadiusThresholdM * 0.7
          ? 'high'
          : 'medium',
      title: 'Tight Horizontal Curve Radius',
      reason: `Minimum curve radius (~${rm.minHorizontalRadiusM} m) is tighter than the ${config.route.minRadiusThresholdM} m preliminary threshold.`,
      correctiveAction:
        'Increase curve radius or reduce turning angle to limit TBM steering forces and segment joint stepping.',
      locationLabel: 'Horizontal Curve Section',
      highlightType: 'curvature',
      quickFix: {
        label: `Increase radius to ${config.route.minRadiusThresholdM + 30} m`,
        patch: {
          route: {
            ...config.route,
            curveRadius: config.route.minRadiusThresholdM + 30,
            secondCurveRadius: config.route.minRadiusThresholdM + 30,
            customControlPoints: null,
          },
        },
      },
    });
  }

  // 3. Insufficient ground cover under uneven terrain (find worst station)
  let worstSample = rm.profileSamples[0];
  for (const s of rm.profileSamples) {
    if (s.coverM < worstSample.coverM) worstSample = s;
  }
  if (rm.minCoverRatio < config.minCoverRatioThreshold && worstSample) {
    const u = Math.max(
      0,
      Math.min(1, worstSample.chainageM / Math.max(1, rm.total3DLengthM)),
    );
    const wp = alignment.mainCurve.getPointAt(u);
    issues.push({
      id: 'route_terrain_cover',
      severity:
        rm.minCoverRatio < config.minCoverRatioThreshold * 0.75 ? 'high' : 'medium',
      title: 'Low Ground Cover Beneath Terrain Surface',
      reason: `At chainage ${worstSample.chainageM.toFixed(0)} m, crown cover drops to ${worstSample.coverM.toFixed(1)} m (${rm.minCoverRatio.toFixed(2)}D < ${config.minCoverRatioThreshold.toFixed(1)}D threshold).`,
      correctiveAction:
        'Lower tunnel depth/elevation beneath valley or low-lying terrain, or plan ground improvement.',
      locationLabel: `Chainage ${worstSample.chainageM.toFixed(0)} m`,
      stationM: worstSample.chainageM,
      highlightType: 'cover',
      worldPoint: [wp.x, wp.y, wp.z],
    });
  }

  // 4. Building foundation interference check in 3D
  const halfLen = config.tunnelLength / 2;
  for (const b of config.buildings) {
    if (!b.enabled) continue;
    const bz = b.stationAlongTunnel - halfLen;
    const bSurfY = getTerrainElevation(
      b.lateralOffset,
      bz,
      config.terrain,
      config.tunnelLength,
    );
    const pileBottomY = bSurfY - b.foundationDepth;

    for (const curve of alignment.boreCurves) {
      for (let i = 0; i <= 20; i++) {
        const pt = curve.getPointAt(i / 20);
        const horizDist = Math.hypot(pt.x - b.lateralOffset, pt.z - bz);
        if (horizDist < b.width * 0.6 + radius) {
          const vertClear = pileBottomY - (pt.y + radius);
          if (vertClear < 2.0) {
            issues.push({
              id: `route_found_${b.id}`,
              severity: vertClear <= 0 ? 'high' : 'medium',
              title:
                vertClear <= 0
                  ? `Foundation Intersection: ${b.name}`
                  : `Tight Foundation Clearance: ${b.name}`,
              reason: `Tunnel crown is ${vertClear.toFixed(1)} m below ${b.name}'s ${b.foundationDepth} m deep piles near station ${b.stationAlongTunnel} m.`,
              correctiveAction:
                'Shift alignment laterally, deepen tunnel beneath pile tips, or apply underpinning/compensation grouting.',
              locationLabel: `Station ${b.stationAlongTunnel} m`,
              stationM: b.stationAlongTunnel,
              highlightType: 'foundation',
              targetId: b.id,
              worldPoint: [pt.x, pt.y, pt.z],
            });
            break;
          }
        }
      }
    }
  }

  // 5. Geological transition warning when multiple formations encountered
  if (rm.geologicalLayersEncountered.length > 1) {
    issues.push({
      id: 'route_geology_transitions',
      severity: 'low',
      title: `Multiple Geological Formations (${rm.geologicalLayersEncountered.length} layers)`,
      reason: `Alignment crosses ${rm.geologicalLayersEncountered.join(', ')}. Mixed-face transitions affect cutter wear and chamber pressure.`,
      correctiveAction:
        'Ensure TBM cutterhead and conditioning system are configured for mixed-ground transitions.',
      locationLabel: 'Multiple Zones',
      highlightType: 'geology',
    });
  }

  return issues;
}
