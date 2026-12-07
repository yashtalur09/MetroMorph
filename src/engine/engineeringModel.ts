import type {
  EngineeringRecommendation,
  MetricStatus,
  PlanningMetric,
  RouteConfig,
  TerrainConfig,
  TunnelConfig,
  TunnelRisk,
} from '../types/tunnel';
import {
  SOIL_DATABASE,
  createDefaultGeologicalSegments,
  getGeologyAlongAlignment,
} from './geologicalLayers';
import { computeRouteMetrics } from './routeMetrics';
import { validateRoute } from './routeValidation';

export { SOIL_DATABASE, createDefaultGeologicalSegments, getGeologyAlongAlignment };

const defaultRoute = (
  overrides: Partial<RouteConfig> = {},
): RouteConfig => ({
  routeType: 'straight',
  curveRadius: 220,
  turningAngleDeg: 35,
  secondCurveRadius: 240,
  secondTurningAngleDeg: 30,
  curveSegments: 1,
  turnDirection: 'right',
  verticalGradientPct: -2.0,
  startElevation: -16,
  endElevation: -24,
  branchAngleDeg: 28,
  branchStartRatio: 0.48,
  branchLength: 180,
  terrainFollowing: false,
  minGroundCoverM: 8,
  preferredGroundCoverM: 12,
  verticalSmoothing: 0.55,
  elevationOffsetM: 0,
  maxGradientThresholdPct: 4.5,
  minRadiusThresholdM: 150,
  customControlPoints: null,
  ...overrides,
});

const defaultTerrain = (
  overrides: Partial<TerrainConfig> = {},
): TerrainConfig => ({
  preset: 'flat_urban',
  baseElevation: 0,
  hillHeight: 2.0,
  hillCount: 5,
  hillWidth: 65,
  mountainSpacing: 110,
  slopeIntensity: 0,
  roughness: 0.5,
  noiseIntensity: 0.5,
  terrainLength: 0,
  terrainWidth: 180,
  terrainResolution: 72,
  layerThickness: 12,
  seed: 42,
  ...overrides,
});

export const PRESETS: Record<string, TunnelConfig> = {
  urban_soft_clay: {
    name: '1. Urban Metro Tunnel (Soft Clay)',
    tunnelLength: 420,
    tunnelDiameter: 6.2,
    tunnelDepth: 16,
    soilType: 'clay',
    soilHardness: 26,
    groundwaterDepth: 6,
    groundwaterPressure: 100,
    parallelTunnels: 2,
    tunnelSpacing: 15,
    excavationSpeed: 12,
    cutterHeadRpm: 1.8,
    liningThickness: 320,
    settlementTolerance: 20,
    minCoverRatioThreshold: 1.5,
    minSpacingRatioThreshold: 2.0,
    route: defaultRoute({ routeType: 'twin_alignment', startElevation: -16, endElevation: -16 }),
    terrain: defaultTerrain({ preset: 'urban_infra', hillHeight: 3.0 }),
    geologicalSegments: createDefaultGeologicalSegments(420, 'clay'),
    utilities: [
      {
        id: 'u1',
        name: 'Municipal Water Main (Ø0.9m)',
        type: 'water',
        depth: 4.5,
        lateralOffset: 2.0,
        stationAlongTunnel: 140,
        diameter: 0.9,
        orientation: 'crossing',
        enabled: true,
      },
      {
        id: 'u2',
        name: 'High-Pressure Gas Line (Ø0.5m)',
        type: 'gas',
        depth: 6.5,
        lateralOffset: -4.0,
        stationAlongTunnel: 260,
        diameter: 0.5,
        orientation: 'crossing',
        enabled: true,
      },
      {
        id: 'u3',
        name: 'HV Power Duct Bank',
        type: 'power',
        depth: 3.2,
        lateralOffset: 7.5,
        stationAlongTunnel: 200,
        diameter: 0.6,
        orientation: 'parallel',
        enabled: true,
      },
    ],
    buildings: [
      {
        id: 'b1',
        name: 'Mid-Rise Commercial Block',
        lateralOffset: -18,
        stationAlongTunnel: 120,
        width: 18,
        depth: 26,
        height: 22,
        foundationDepth: 6,
        enabled: true,
      },
      {
        id: 'b2',
        name: 'Residential Tower (Deep Piles)',
        lateralOffset: 19,
        stationAlongTunnel: 280,
        width: 16,
        depth: 20,
        height: 32,
        foundationDepth: 12,
        enabled: true,
      },
    ],
  },
  mixed_soil_rock: {
    name: '2. Metro Tunnel (Mixed Soil & Rock)',
    tunnelLength: 550,
    tunnelDiameter: 6.6,
    tunnelDepth: 22,
    soilType: 'mixed_ground',
    soilHardness: 58,
    groundwaterDepth: 9,
    groundwaterPressure: 130,
    parallelTunnels: 2,
    tunnelSpacing: 16,
    excavationSpeed: 10,
    cutterHeadRpm: 2.4,
    liningThickness: 350,
    settlementTolerance: 15,
    minCoverRatioThreshold: 1.5,
    minSpacingRatioThreshold: 2.0,
    route: defaultRoute({
      routeType: 's_curve',
      curveRadius: 210,
      turningAngleDeg: 32,
      secondCurveRadius: 210,
      secondTurningAngleDeg: 32,
      startElevation: -22,
      endElevation: -22,
    }),
    terrain: defaultTerrain({ preset: 'rolling_hills', hillHeight: 14, roughness: 0.85 }),
    geologicalSegments: createDefaultGeologicalSegments(550, 'mixed_ground'),
    utilities: [
      {
        id: 'u1',
        name: 'Trunk Sewer Collector (Ø1.4m)',
        type: 'sewer',
        depth: 9.0,
        lateralOffset: 0,
        stationAlongTunnel: 190,
        diameter: 1.4,
        orientation: 'crossing',
        enabled: true,
      },
      {
        id: 'u2',
        name: 'Fiber Optic Backbone',
        type: 'fiber',
        depth: 2.5,
        lateralOffset: 8.0,
        stationAlongTunnel: 320,
        diameter: 0.35,
        orientation: 'parallel',
        enabled: true,
      },
    ],
    buildings: [
      {
        id: 'b1',
        name: 'Transit Station Plaza',
        lateralOffset: -22,
        stationAlongTunnel: 210,
        width: 22,
        depth: 30,
        height: 16,
        foundationDepth: 7,
        enabled: true,
      },
    ],
  },
  deep_hard_rock: {
    name: '3. Deep Metro Tunnel (Hard Rock)',
    tunnelLength: 640,
    tunnelDiameter: 6.8,
    tunnelDepth: 34,
    soilType: 'hard_rock',
    soilHardness: 86,
    groundwaterDepth: 14,
    groundwaterPressure: 220,
    parallelTunnels: 2,
    tunnelSpacing: 18,
    excavationSpeed: 18,
    cutterHeadRpm: 3.6,
    liningThickness: 280,
    settlementTolerance: 10,
    minCoverRatioThreshold: 1.5,
    minSpacingRatioThreshold: 2.0,
    route: defaultRoute({
      routeType: 'combined_3d',
      curveRadius: 260,
      turningAngleDeg: 36,
      verticalGradientPct: -2.2,
      startElevation: -28,
      endElevation: -42,
    }),
    terrain: defaultTerrain({ preset: 'mountainous', baseElevation: 6, hillHeight: 30, roughness: 1.15 }),
    geologicalSegments: createDefaultGeologicalSegments(640, 'hard_rock'),
    utilities: [
      {
        id: 'u1',
        name: 'Stormwater Culvert (Ø1.2m)',
        type: 'water',
        depth: 5.0,
        lateralOffset: 0,
        stationAlongTunnel: 240,
        diameter: 1.2,
        orientation: 'crossing',
        enabled: true,
      },
    ],
    buildings: [
      {
        id: 'b1',
        name: 'High-Rise Office Tower',
        lateralOffset: 24,
        stationAlongTunnel: 350,
        width: 20,
        depth: 24,
        height: 44,
        foundationDepth: 15,
        enabled: true,
      },
    ],
  },
};

export interface DerivedGeometry {
  excavationDiameter: number;
  overcutM: number;
  crownDepth: number;
  invertDepth: number;
  coverRatio: number;
  minUtilityClearance: number;
  closestUtilityName: string | null;
  closestUtilityStation: number | null;
  pillarWidth: number;
  spacingRatio: number;
  excavationVolumePerBore: number;
  totalExcavationVolume: number;
  bulkedMaterialVolume: number;
  estimatedDurationDays: number;
  hydrostaticHeadAtCrownM: number;
  recommendedLiningRange: [number, number];
  recommendedMaxSpeed: number;
  estimatedSettlementMm: number;
  groundwaterRiskScore: number;
  groundStabilityScore: number;
}

export function computeDerivedGeometry(config: TunnelConfig): DerivedGeometry {
  const soil = SOIL_DATABASE[config.soilType];
  const rm = computeRouteMetrics(config);
  const overcutM = 0.08;
  const liningM = config.liningThickness / 1000;
  const excavationDiameter = config.tunnelDiameter + 2 * liningM + overcutM;
  const radius = excavationDiameter / 2;

  const crownDepth = rm.minGroundCoverM;
  const invertDepth = rm.maxDepthBelowTerrainM + radius;
  const coverRatio = rm.minCoverRatio;

  const minUtilityClearance = rm.minUtilityClearanceM;
  let closestUtilityName: string | null = null;
  let closestUtilityStation: number | null = null;
  for (const util of config.utilities) {
    if (util.enabled) {
      closestUtilityName = util.name;
      closestUtilityStation = util.stationAlongTunnel;
      break;
    }
  }

  const pillarWidth =
    config.parallelTunnels > 1 ? config.tunnelSpacing - excavationDiameter : Infinity;
  const spacingRatio =
    config.parallelTunnels > 1 ? config.tunnelSpacing / excavationDiameter : Infinity;

  const crossSectionArea = Math.PI * radius * radius;
  const excavationVolumePerBore = crossSectionArea * rm.total3DLengthM;
  const totalExcavationVolume = rm.excavationVolumeM3;
  const bulkedMaterialVolume = totalExcavationVolume * soil.bulkingFactor;
  const estimatedDurationDays = rm.estimatedDurationDays;

  const waterElev = config.terrain.baseElevation - config.groundwaterDepth;
  const lowestCrownElev = Math.min(rm.startElevationM, rm.endElevationM) + radius;
  const hydrostaticHeadAtCrownM = Math.max(0, waterElev - lowestCrownElev);

  const baseMinLining = Math.round((config.tunnelDiameter * 1000 * 0.038) / 10) * 10;
  const baseMaxLining = Math.round((config.tunnelDiameter * 1000 * 0.062) / 10) * 10;
  const depthFactor = config.tunnelDepth > 30 ? 30 : 0;
  const softFactor = config.soilHardness < 35 ? 30 : 0;
  const recommendedLiningRange: [number, number] = [
    Math.max(200, baseMinLining + softFactor),
    Math.min(600, baseMaxLining + depthFactor + softFactor),
  ];

  const hardnessNorm = config.soilHardness / 100;
  const recommendedMaxSpeed = Number(
    (
      soil.maxSafeSpeedRange[0] +
      (soil.maxSafeSpeedRange[1] - soil.maxSafeSpeedRange[0]) * hardnessNorm
    ).toFixed(1),
  );

  const coverClamped = Math.max(0.4, coverRatio);
  const volumeLossPct =
    (0.45 * soil.settlementFactor * (1.2 - hardnessNorm * 0.7)) /
    Math.pow(coverClamped, 0.75);
  const speedPenalty =
    config.excavationSpeed > recommendedMaxSpeed
      ? 1 + (config.excavationSpeed - recommendedMaxSpeed) * 0.04
      : 1;
  const twinInteraction =
    config.parallelTunnels > 1 && spacingRatio < 2.2 ? 1.25 : config.parallelTunnels > 1 ? 1.12 : 1;
  const estimatedSettlementMm = Number(
    (
      volumeLossPct *
      excavationDiameter *
      1000 *
      0.0045 *
      speedPenalty *
      twinInteraction
    ).toFixed(1),
  );

  const headComponent = Math.min(60, hydrostaticHeadAtCrownM * 3.2);
  const pressureComponent = Math.min(25, (config.groundwaterPressure / 400) * 25);
  const permComponent =
    config.soilType === 'sand' || config.soilType === 'gravel'
      ? 18
      : config.soilType === 'silt' || config.soilType === 'mixed_ground'
        ? 12
        : 5;
  const groundwaterRiskScore =
    hydrostaticHeadAtCrownM <= 0
      ? Math.min(20, Math.round(pressureComponent * 0.5))
      : Math.min(100, Math.round(headComponent + pressureComponent + permComponent));

  const stabilityRaw =
    soil.stabilityBase * 0.55 +
    config.soilHardness * 0.45 -
    (coverRatio < 1.2 ? 18 : 0) -
    (hydrostaticHeadAtCrownM > 10 && config.soilType !== 'hard_rock' ? 12 : 0);
  const groundStabilityScore = Math.max(5, Math.min(98, Math.round(stabilityRaw)));

  return {
    excavationDiameter,
    overcutM,
    crownDepth,
    invertDepth,
    coverRatio,
    minUtilityClearance,
    closestUtilityName,
    closestUtilityStation,
    pillarWidth,
    spacingRatio,
    excavationVolumePerBore,
    totalExcavationVolume,
    bulkedMaterialVolume,
    estimatedDurationDays,
    hydrostaticHeadAtCrownM,
    recommendedLiningRange,
    recommendedMaxSpeed,
    estimatedSettlementMm,
    groundwaterRiskScore,
    groundStabilityScore,
  };
}

export function calculatePlanningMetrics(config: TunnelConfig): PlanningMetric[] {
  const g = computeDerivedGeometry(config);
  const soil = SOIL_DATABASE[config.soilType];

  const coverStatus: MetricStatus =
    g.coverRatio < config.minCoverRatioThreshold * 0.75
      ? 'critical'
      : g.coverRatio < config.minCoverRatioThreshold
        ? 'caution'
        : 'optimal';

  const gwStatus: MetricStatus =
    g.groundwaterRiskScore >= 65
      ? 'critical'
      : g.groundwaterRiskScore >= 35
        ? 'caution'
        : 'optimal';

  const stabilityStatus: MetricStatus =
    g.groundStabilityScore < 40
      ? 'critical'
      : g.groundStabilityScore < 65
        ? 'caution'
        : 'optimal';

  const settlementStatus: MetricStatus =
    g.estimatedSettlementMm > config.settlementTolerance
      ? 'critical'
      : g.estimatedSettlementMm > config.settlementTolerance * 0.8
        ? 'caution'
        : 'optimal';

  const liningStatus: MetricStatus =
    config.liningThickness < g.recommendedLiningRange[0] ||
    config.liningThickness > g.recommendedLiningRange[1]
      ? 'caution'
      : 'optimal';

  const utilStatus: MetricStatus =
    g.minUtilityClearance === Infinity
      ? 'optimal'
      : g.minUtilityClearance < 1.5
        ? 'critical'
        : g.minUtilityClearance < 3.0
          ? 'caution'
          : 'optimal';

  const spacingStatus: MetricStatus =
    config.parallelTunnels === 1
      ? 'optimal'
      : g.spacingRatio < config.minSpacingRatioThreshold * 0.85
        ? 'critical'
        : g.spacingRatio < config.minSpacingRatioThreshold
          ? 'caution'
          : 'optimal';

  const speedStatus: MetricStatus =
    config.excavationSpeed > g.recommendedMaxSpeed * 1.25
      ? 'critical'
      : config.excavationSpeed > g.recommendedMaxSpeed
        ? 'caution'
        : 'optimal';

  return [
    {
      id: 'excavation_diameter',
      label: 'Excavation Diameter (OD)',
      value: g.excavationDiameter.toFixed(2),
      numericValue: g.excavationDiameter,
      unit: 'm',
      kind: 'geometric',
      status: 'optimal',
      recommendedRange: `${(config.tunnelDiameter + 0.5).toFixed(1)}–${(config.tunnelDiameter + 1.1).toFixed(1)} m`,
      whyItMatters:
        'TBM cutterhead must cut larger than the finished inner diameter to fit the segmental lining and tail-void grouting gap.',
      whyRecommendationChanges:
        'Increases directly when you increase Tunnel Diameter or Lining Thickness.',
    },
    {
      id: 'cover_ratio',
      label: 'Min Depth-to-Diameter Ratio (C/D)',
      value: g.coverRatio.toFixed(2),
      numericValue: g.coverRatio,
      unit: 'C/D',
      kind: 'geometric',
      status: coverStatus,
      recommendedRange: `≥ ${config.minCoverRatioThreshold.toFixed(1)} D (Min cover ${g.crownDepth.toFixed(1)} m)`,
      whyItMatters:
        'Evaluated across the full 3D route and uneven terrain surface to ensure sufficient overburden above the crown.',
      whyRecommendationChanges:
        'Updates with Tunnel Depth, Route Elevation, Terrain Valleys/Hills, and Diameter.',
    },
    {
      id: 'excavation_volume',
      label: 'Estimated Excavation Volume',
      value: Math.round(g.totalExcavationVolume).toLocaleString(),
      numericValue: g.totalExcavationVolume,
      unit: 'm³',
      kind: 'geometric',
      status: 'optimal',
      recommendedRange: `${Math.round(g.excavationVolumePerBore).toLocaleString()} m³/bore`,
      whyItMatters:
        'Drives muck haulage logistics, spoil disposal planning, and total energy/consumables.',
      whyRecommendationChanges:
        'Scales with 3D Alignment Length, Parallel Bores, Branches, and Excavation Diameter.',
    },
    {
      id: 'excavation_duration',
      label: 'Estimated Excavation Duration',
      value: Math.round(g.estimatedDurationDays).toString(),
      numericValue: g.estimatedDurationDays,
      unit: 'days',
      kind: 'illustrative',
      status: speedStatus,
      recommendedRange: `At ≤ ${g.recommendedMaxSpeed} m/day (${soil.label})`,
      whyItMatters:
        'Determines project schedule, TBM lease duration, and urban disruption window.',
      whyRecommendationChanges:
        'Updates with 3D Route Length, Excavation Speed, and Parallel Bores.',
    },
    {
      id: 'groundwater_risk',
      label: 'Groundwater Risk (Illustrative)',
      value: `${g.groundwaterRiskScore}/100`,
      numericValue: g.groundwaterRiskScore,
      unit: g.hydrostaticHeadAtCrownM > 0 ? `(${g.hydrostaticHeadAtCrownM.toFixed(1)} m head)` : '(Above crown)',
      kind: 'illustrative',
      status: gwStatus,
      recommendedRange: 'Score < 35 (Low), 35–64 (Moderate)',
      whyItMatters:
        'High water head above the crown requires pressurized face support and watertight gasketed segments.',
      whyRecommendationChanges:
        'Increases as Groundwater Depth rises above Tunnel Crown or Pressure/Permeability increases.',
    },
    {
      id: 'ground_stability',
      label: 'Ground Stability Indicator',
      value: `${g.groundStabilityScore}/100`,
      numericValue: g.groundStabilityScore,
      unit: g.groundStabilityScore >= 65 ? 'Competent' : g.groundStabilityScore >= 40 ? 'Moderate' : 'Weak',
      kind: 'illustrative',
      status: stabilityStatus,
      recommendedRange: '≥ 65 for unassisted face; < 40 needs active support',
      whyItMatters:
        'Preliminary indicator of stand-up time and face stability during excavation.',
      whyRecommendationChanges:
        'Responds to Soil Type, Soil Hardness, Cover Ratio, and Groundwater Head.',
    },
    {
      id: 'settlement_risk',
      label: 'Surface Settlement Estimate',
      value: g.estimatedSettlementMm.toFixed(1),
      numericValue: g.estimatedSettlementMm,
      unit: `mm (Tol: ${config.settlementTolerance} mm)`,
      kind: 'illustrative',
      status: settlementStatus,
      recommendedRange: `≤ ${config.settlementTolerance} mm`,
      whyItMatters:
        'Excessive ground loss causes surface trough settlement that can damage adjacent buildings and utilities.',
      whyRecommendationChanges:
        'Increases with softer soil, larger diameter, shallower cover, faster speed, or tight twin-bore spacing.',
    },
    {
      id: 'lining_thickness',
      label: 'Lining Thickness',
      value: config.liningThickness.toString(),
      numericValue: config.liningThickness,
      unit: 'mm',
      kind: 'illustrative',
      status: liningStatus,
      recommendedRange: `${g.recommendedLiningRange[0]}–${g.recommendedLiningRange[1]} mm (preliminary)`,
      whyItMatters:
        'Precast concrete segments must resist earth/water loads and TBM jacking thrust without over-excavation.',
      whyRecommendationChanges:
        'Preliminary range scales with Tunnel Diameter, Depth, and Soil Hardness.',
    },
    {
      id: 'utility_clearance',
      label: 'Minimum 3D Utility Clearance',
      value:
        g.minUtilityClearance === Infinity
          ? 'N/A'
          : g.minUtilityClearance.toFixed(2),
      numericValue: g.minUtilityClearance,
      unit: g.minUtilityClearance === Infinity ? '(No active utilities)' : 'm',
      kind: 'geometric',
      status: utilStatus,
      recommendedRange: '≥ 3.0 m clear (≥ 1.5 m minimum)',
      whyItMatters:
        'Prevents direct utility strikes along curved or inclined alignments.',
      whyRecommendationChanges:
        'Updates when you adjust Route Alignment, Depth, Diameter, or Utility positions.',
    },
    {
      id: 'parallel_spacing',
      label: 'Parallel Tunnel Spacing',
      value:
        config.parallelTunnels === 1
          ? 'Single Bore'
          : `${config.tunnelSpacing.toFixed(1)} m`,
      numericValue: config.parallelTunnels === 1 ? 0 : config.tunnelSpacing,
      unit:
        config.parallelTunnels === 1
          ? ''
          : `(${g.spacingRatio.toFixed(2)}D, Pillar ${g.pillarWidth.toFixed(1)} m)`,
      kind: 'geometric',
      status: spacingStatus,
      recommendedRange:
        config.parallelTunnels === 1
          ? 'N/A'
          : `≥ ${(config.minSpacingRatioThreshold * g.excavationDiameter).toFixed(1)} m (${config.minSpacingRatioThreshold.toFixed(1)}D)`,
      whyItMatters:
        'Adequate pillar width avoids stress concentration between twin bores.',
      whyRecommendationChanges:
        'Required center-to-center distance scales with Excavation Diameter and Spacing Ratio.',
    },
    {
      id: 'excavated_material',
      label: 'Estimated Excavated Material (Bulked)',
      value: Math.round(g.bulkedMaterialVolume).toLocaleString(),
      numericValue: g.bulkedMaterialVolume,
      unit: `m³ (×${soil.bulkingFactor.toFixed(2)} swell)`,
      kind: 'illustrative',
      status: 'optimal',
      recommendedRange: `~${Math.round(g.bulkedMaterialVolume * 1.75).toLocaleString()} tonnes approx.`,
      whyItMatters:
        'Excavated soil/rock swells once broken up, requiring larger muck cars and haulage capacity.',
      whyRecommendationChanges:
        'Depends on Total Excavation Volume and the swell factor of the selected Soil Type.',
    },
  ];
}

export function generateRecommendations(
  config: TunnelConfig,
): EngineeringRecommendation[] {
  const g = computeDerivedGeometry(config);
  const soil = SOIL_DATABASE[config.soilType];
  const rm = computeRouteMetrics(config);
  const recs: EngineeringRecommendation[] = [];

  recs.push({
    id: 'rec_cover',
    topic: 'Cover Depth & Terrain Profile',
    status:
      g.coverRatio < config.minCoverRatioThreshold * 0.75
        ? 'critical'
        : g.coverRatio < config.minCoverRatioThreshold
          ? 'caution'
          : 'optimal',
    headline:
      g.coverRatio < config.minCoverRatioThreshold
        ? `Low min cover (${g.coverRatio.toFixed(2)}D, ${g.crownDepth.toFixed(1)} m) under terrain`
        : `Adequate preliminary cover (${g.coverRatio.toFixed(2)}D min, ${g.crownDepth.toFixed(1)} m)`,
    detail:
      g.coverRatio < config.minCoverRatioThreshold
        ? `Minimum cover beneath terrain surface drops below ${config.minCoverRatioThreshold.toFixed(1)}D. Deepen alignment or adjust vertical profile.`
        : `Overburden thickness across the 3D terrain profile satisfies preliminary arching checks.`,
  });

  if (rm.maxVerticalGradientPct > 0.1) {
    recs.push({
      id: 'rec_grad',
      topic: 'Vertical Gradient & Drainage',
      status:
        rm.maxVerticalGradientPct > config.route.maxGradientThresholdPct
          ? 'caution'
          : 'optimal',
      headline: `Max vertical gradient ${rm.maxVerticalGradientPct.toFixed(1)}% (ΔElev ${rm.totalElevationChangeM.toFixed(1)} m)`,
      detail:
        rm.maxVerticalGradientPct > config.route.maxGradientThresholdPct
          ? `Exceeds ${config.route.maxGradientThresholdPct}% preliminary metro limit; check train traction, sump pumping, and muck haulage.`
          : `Gradient is within typical preliminary metro rail limits.`,
    });
  }

  recs.push({
    id: 'rec_gw',
    topic: 'Groundwater & Face Pressure',
    status:
      g.groundwaterRiskScore >= 65
        ? 'critical'
        : g.groundwaterRiskScore >= 35
          ? 'caution'
          : 'optimal',
    headline:
      g.hydrostaticHeadAtCrownM > 0
        ? `Water table is ${g.hydrostaticHeadAtCrownM.toFixed(1)} m above lowest crown (~${config.groundwaterPressure} kPa)`
        : 'Tunnel crown is above the simulated groundwater table',
    detail:
      g.hydrostaticHeadAtCrownM > 0
        ? `Pressurized TBM (${soil.tbmTypeNote}) and double-gasketed segments are recommended.`
        : 'Minimal hydrostatic ingress expected; monitor seasonal water table fluctuations.',
  });

  recs.push({
    id: 'rec_soil',
    topic: 'Ground Conditions & Treatment',
    status:
      g.groundStabilityScore < 40
        ? 'critical'
        : g.groundStabilityScore < 65
          ? 'caution'
          : 'optimal',
    headline: `${soil.label} (${rm.geologicalLayersEncountered.length} formation${rm.geologicalLayersEncountered.length > 1 ? 's' : ''} along route)`,
    detail: soil.treatmentNote,
  });

  if (config.parallelTunnels > 1) {
    recs.push({
      id: 'rec_spacing',
      topic: 'Parallel Bore Spacing',
      status:
        g.spacingRatio < config.minSpacingRatioThreshold * 0.85
          ? 'critical'
          : g.spacingRatio < config.minSpacingRatioThreshold
            ? 'caution'
            : 'optimal',
      headline: `${config.parallelTunnels} parallel bores at ${config.tunnelSpacing.toFixed(1)} m centers (${g.spacingRatio.toFixed(2)}D)`,
      detail:
        g.spacingRatio < config.minSpacingRatioThreshold
          ? `Pillar width (${g.pillarWidth.toFixed(1)} m) is narrower than ${config.minSpacingRatioThreshold.toFixed(1)}D guideline.`
          : `Pillar width of ${g.pillarWidth.toFixed(1)} m provides reasonable bore separation.`,
    });
  }

  recs.push({
    id: 'rec_speed',
    topic: 'Excavation Speed & RPM',
    status:
      config.excavationSpeed > g.recommendedMaxSpeed * 1.25
        ? 'critical'
        : config.excavationSpeed > g.recommendedMaxSpeed
          ? 'caution'
          : 'optimal',
    headline:
      config.excavationSpeed > g.recommendedMaxSpeed
        ? `Proposed ${config.excavationSpeed} m/day exceeds typical ${g.recommendedMaxSpeed} m/day`
        : `Proposed ${config.excavationSpeed} m/day is within preliminary range (≤ ${g.recommendedMaxSpeed} m/day)`,
    detail:
      config.excavationSpeed > g.recommendedMaxSpeed
        ? 'Consider reducing advance rate to maintain face stability and grout quality.'
        : 'Advance rate balances ring-building cycle time with ground conditioning.',
  });

  return recs;
}

export function detectRisks(config: TunnelConfig): TunnelRisk[] {
  const g = computeDerivedGeometry(config);
  const risks: TunnelRisk[] = [];

  if (g.minUtilityClearance < 1.5 && g.minUtilityClearance !== Infinity) {
    risks.push({
      id: 'risk_util_3d',
      severity: g.minUtilityClearance <= 0 ? 'high' : 'medium',
      title:
        g.minUtilityClearance <= 0
          ? '3D Alignment Intersects Underground Utility'
          : 'Insufficient 3D Utility Clearance',
      reason: `Minimum 3D clearance between curved/inclined tunnel envelope and active utilities is ${g.minUtilityClearance.toFixed(2)} m (< 1.5 m buffer).`,
      correctiveAction:
        'Deepen tunnel alignment, adjust route curve/elevation, or relocate utility.',
      highlightType: 'utility',
      quickFix: {
        label: 'Deepen tunnel by +4 m',
        patch: {
          tunnelDepth: config.tunnelDepth + 4,
          route: {
            ...config.route,
            startElevation: config.route.startElevation - 4,
            endElevation: config.route.endElevation - 4,
            customControlPoints: null,
          },
        },
      },
    });
  }

  if (g.hydrostaticHeadAtCrownM > 0 && g.groundwaterRiskScore >= 35) {
    risks.push({
      id: 'risk_gw_crown',
      severity: g.groundwaterRiskScore >= 65 ? 'high' : 'medium',
      title: 'Groundwater Table Above Tunnel Crown',
      reason: `Water table sits ${g.hydrostaticHeadAtCrownM.toFixed(1)} m above lowest crown (~${config.groundwaterPressure} kPa).`,
      correctiveAction:
        'Use closed-mode EPB/Slurry face pressure and watertight EPDM gaskets.',
      highlightType: 'groundwater',
    });
  }

  if (config.parallelTunnels > 1 && g.spacingRatio < config.minSpacingRatioThreshold) {
    const targetSpacing = Math.ceil(
      config.minSpacingRatioThreshold * g.excavationDiameter + 0.5,
    );
    risks.push({
      id: 'risk_spacing',
      severity:
        g.spacingRatio < config.minSpacingRatioThreshold * 0.85 ? 'high' : 'medium',
      title: 'Insufficient Parallel Bore Spacing',
      reason: `Center-to-center spacing is ${config.tunnelSpacing.toFixed(1)} m (${g.spacingRatio.toFixed(2)}D), below ${config.minSpacingRatioThreshold.toFixed(1)}D assumption.`,
      correctiveAction: `Increase bore spacing to ≥ ${targetSpacing} m or stagger TBM drives.`,
      highlightType: 'spacing',
      quickFix: {
        label: `Set spacing to ${targetSpacing} m`,
        patch: { tunnelSpacing: targetSpacing },
      },
    });
  }

  if (config.excavationSpeed > g.recommendedMaxSpeed) {
    risks.push({
      id: 'risk_speed',
      severity:
        config.excavationSpeed > g.recommendedMaxSpeed * 1.25 ? 'high' : 'medium',
      title: 'Excavation Speed Exceeds Ground Guideline',
      reason: `Selected rate (${config.excavationSpeed} m/day) exceeds preliminary ${g.recommendedMaxSpeed} m/day guideline.`,
      correctiveAction: `Reduce excavation speed to ≤ ${g.recommendedMaxSpeed} m/day.`,
      highlightType: 'speed',
      quickFix: {
        label: `Set speed to ${g.recommendedMaxSpeed} m/day`,
        patch: { excavationSpeed: g.recommendedMaxSpeed },
      },
    });
  }

  if (g.estimatedSettlementMm > config.settlementTolerance) {
    risks.push({
      id: 'risk_settlement',
      severity: 'high',
      title: 'Estimated Settlement Exceeds Tolerance',
      reason: `Illustrative settlement (${g.estimatedSettlementMm.toFixed(1)} mm) exceeds surface tolerance (${config.settlementTolerance} mm).`,
      correctiveAction:
        'Increase tunnel depth, reduce excavation speed, or apply compensation grouting.',
      highlightType: 'settlement',
    });
  }

  if (
    config.liningThickness < g.recommendedLiningRange[0] ||
    config.liningThickness > g.recommendedLiningRange[1]
  ) {
    const mid =
      Math.round((g.recommendedLiningRange[0] + g.recommendedLiningRange[1]) / 20) * 10;
    risks.push({
      id: 'risk_lining',
      severity: 'medium',
      title: 'Lining Thickness Outside Preliminary Range',
      reason: `Selected lining (${config.liningThickness} mm) is outside ${g.recommendedLiningRange[0]}–${g.recommendedLiningRange[1]} mm.`,
      correctiveAction: `Adjust lining thickness into ${g.recommendedLiningRange[0]}–${g.recommendedLiningRange[1]} mm.`,
      highlightType: 'lining',
      quickFix: {
        label: `Set lining to ${mid} mm`,
        patch: { liningThickness: mid },
      },
    });
  }

  // Merge 3D route validation risks (gradient, curvature, terrain cover, foundations, geology)
  const routeIssues = validateRoute(config);
  return [...risks, ...routeIssues];
}
