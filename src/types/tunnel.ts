export type SoilType =
  | 'topsoil'
  | 'clay'
  | 'stiff_clay'
  | 'sand'
  | 'silt'
  | 'gravel'
  | 'weathered_rock'
  | 'hard_rock'
  | 'mixed_ground';

export type RouteType =
  | 'straight'
  | 'horizontal_curve'
  | 'vertical_gradient'
  | 's_curve'
  | 'combined_3d'
  | 'mountain_terrain'
  | 'twin_alignment'
  | 'branching_network';

export type TerrainPreset =
  | 'flat_urban'
  | 'rolling_hills'
  | 'mountainous'
  | 'valley'
  | 'urban_infra'
  | 'mixed_hills_flat';

export type TurnDirection = 'right' | 'left';

export interface TerrainConfig {
  preset: TerrainPreset;
  baseElevation: number; // m (datum offset, e.g. 0)
  hillHeight: number; // m amplitude
  hillCount: number; // number of Gaussian peaks
  hillWidth: number; // m Gaussian spread (sigma)
  mountainSpacing: number; // m spacing between peaks
  slopeIntensity: number; // -1 to +1 overall longitudinal slope
  roughness: number; // 0.1 to 2.0 noise frequency
  noiseIntensity: number; // 0 to 2.0 noise amplitude multiplier
  terrainLength: number; // m (0 = auto-fit tunnelLength + margin)
  terrainWidth: number; // m
  terrainResolution: number; // grid subdivisions (e.g. 40..120)
  layerThickness: number; // m per geological stratum
  seed: number;
}

export interface GeologicalSegment {
  id: string;
  startM: number;
  endM: number;
  soilType: SoilType;
  hardness: number; // 10..100
}

export interface RouteControlPoint {
  id: string;
  x: number; // lateral m
  y: number; // elevation m (negative = below datum 0)
  z: number; // longitudinal m
}

export interface RouteConfig {
  routeType: RouteType;
  curveRadius: number; // m
  turningAngleDeg: number; // degrees
  secondCurveRadius: number; // m (for S-curve / multi-curve)
  secondTurningAngleDeg: number; // degrees
  curveSegments: number; // 1 or 2 consecutive curves
  turnDirection: TurnDirection;
  verticalGradientPct: number; // % (e.g. -4 to +4)
  startElevation: number; // m (relative to datum 0, e.g. -16)
  endElevation: number; // m (relative to datum 0, e.g. -24)
  branchAngleDeg: number; // degrees for branching network
  branchStartRatio: number; // 0.25..0.75 along main tunnel
  branchLength: number; // m
  terrainFollowing: boolean; // follow mountain/terrain elevation profile
  minGroundCoverM: number; // m minimum desired crown cover
  preferredGroundCoverM: number; // m preferred crown cover
  verticalSmoothing: number; // 0..1 smoothing factor for terrain-following profile
  elevationOffsetM: number; // m vertical datum shift
  maxGradientThresholdPct: number; // configurable preliminary threshold (e.g. 4.0%)
  minRadiusThresholdM: number; // configurable preliminary threshold (e.g. 150m)
  customControlPoints: RouteControlPoint[] | null; // when user edits control points
}

export interface VisibilityLayers {
  terrainSurface: boolean;
  geologicalLayers: boolean;
  tunnelAlignment: boolean;
  excavatedTunnel: boolean;
  tbm: boolean;
  utilities: boolean;
  buildings: boolean;
  waterTable: boolean;
  controlPoints: boolean;
  riskZones: boolean;
}

export type UtilityType = 'water' | 'gas' | 'power' | 'fiber' | 'sewer';

export interface UtilityItem {
  id: string;
  name: string;
  type: UtilityType;
  depth: number; // m below ground surface
  lateralOffset: number; // m from alignment centerline
  stationAlongTunnel: number; // m along tunnel length
  diameter: number; // m
  orientation: 'crossing' | 'parallel';
  enabled: boolean;
}

export interface BuildingItem {
  id: string;
  name: string;
  lateralOffset: number; // m from alignment centerline
  stationAlongTunnel: number; // m along tunnel length
  width: number; // m
  depth: number; // m (footprint length)
  height: number; // m above ground
  foundationDepth: number; // m below ground
  enabled: boolean;
}

export interface TunnelConfig {
  name: string;
  tunnelLength: number; // m (target horizontal/baseline length)
  tunnelDiameter: number; // m (finished inner diameter)
  tunnelDepth: number; // m (ground surface to tunnel axis/centerline)
  soilType: SoilType;
  soilHardness: number; // 1 - 100 illustrative ground strength index
  groundwaterDepth: number; // m below ground surface
  groundwaterPressure: number; // kPa (simulated pore/hydrostatic pressure)
  parallelTunnels: number; // 1, 2, or 3
  tunnelSpacing: number; // m (center-to-center)
  excavationSpeed: number; // m/day
  cutterHeadRpm: number; // RPM
  liningThickness: number; // mm
  settlementTolerance: number; // mm
  minCoverRatioThreshold: number; // illustrative C/D threshold (default 1.5)
  minSpacingRatioThreshold: number; // illustrative spacing/D threshold (default 2.0)
  utilities: UtilityItem[];
  buildings: BuildingItem[];
  route: RouteConfig;
  terrain: TerrainConfig;
  geologicalSegments: GeologicalSegment[];
}

export type MetricStatus = 'optimal' | 'caution' | 'critical';
export type MetricKind = 'geometric' | 'illustrative';

export interface PlanningMetric {
  id: string;
  label: string;
  value: string;
  numericValue: number;
  unit: string;
  kind: MetricKind;
  status: MetricStatus;
  recommendedRange: string;
  whyItMatters: string;
  whyRecommendationChanges: string;
}

export interface EngineeringRecommendation {
  id: string;
  topic: string;
  status: MetricStatus;
  headline: string;
  detail: string;
}

export interface TunnelRisk {
  id: string;
  severity: 'high' | 'medium' | 'low';
  title: string;
  reason: string;
  correctiveAction: string;
  locationLabel?: string;
  stationM?: number;
  highlightType:
    | 'utility'
    | 'groundwater'
    | 'cover'
    | 'spacing'
    | 'speed'
    | 'settlement'
    | 'lining'
    | 'geology'
    | 'gradient'
    | 'curvature'
    | 'foundation';
  targetId?: string;
  stationRange?: [number, number];
  worldPoint?: [number, number, number];
  quickFix?: {
    label: string;
    patch: Partial<TunnelConfig>;
  };
}

export interface RouteMetricsSummary {
  total3DLengthM: number;
  horizontalProjectedLengthM: number;
  startElevationM: number;
  endElevationM: number;
  minTunnelElevationM: number;
  maxTunnelElevationM: number;
  totalElevationGainM: number;
  totalElevationLossM: number;
  totalElevationChangeM: number;
  minDepthBelowTerrainM: number;
  maxDepthBelowTerrainM: number;
  minTerrainElevationM: number;
  maxTerrainElevationM: number;
  terrainElevationVariationM: number;
  minGroundCoverM: number;
  avgGroundCoverM: number;
  minCoverRatio: number;
  maxVerticalGradientPct: number;
  minHorizontalRadiusM: number | null;
  horizontalCurveCount: number;
  verticalTransitionCount: number;
  geologicalLayersEncountered: string[];
  minUtilityClearanceM: number;
  excavationVolumeM3: number;
  estimatedDurationDays: number;
  profileSamples: {
    chainageM: number;
    surfaceElevationM: number;
    tunnelAxisElevationM: number;
    tunnelCrownElevationM: number;
    waterTableElevationM: number;
    coverM: number;
    gradientPct: number;
    soilType: SoilType;
  }[];
}

export interface TelemetryPoint {
  timeDays: number;
  distanceM: number;
  progressPct: number;
  excavatedVolumeM3: number;
  rateMPerDay: number;
  settlementMm: number;
  thrustMN: number;
  soilLabel: string;
}

export interface SimulationState {
  status: 'idle' | 'running' | 'paused' | 'completed';
  elapsedDays: number;
  distanceExcavated: number; // m along 3D alignment
  speedMultiplier: number; // sim days per real second
  installedRings: number;
  excavatedVolume: number; // m3
  currentRate: number; // m/day (effective)
  currentThrustMN: number;
  currentSettlementMm: number;
  currentLayerName: string;
  activeUtilityWarning: string | null;
  history: TelemetryPoint[];
}
