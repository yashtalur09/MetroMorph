import type { GeologicalSegment, SoilType, TunnelConfig } from '../types/tunnel';

export interface SoilMetadata {
  label: string;
  color: string;
  secondaryColor: string;
  defaultHardness: number;
  maxSafeSpeedRange: [number, number]; // m/day illustrative
  bulkingFactor: number;
  permeabilityDesc: string;
  stabilityBase: number; // 0..100 illustrative
  settlementFactor: number;
  treatmentNote: string;
  tbmTypeNote: string;
}

export const SOIL_DATABASE: Record<SoilType, SoilMetadata> = {
  topsoil: {
    label: 'Topsoil / Fill',
    color: '#6b5344',
    secondaryColor: '#523e31',
    defaultHardness: 18,
    maxSafeSpeedRange: [6, 14],
    bulkingFactor: 1.28,
    permeabilityDesc: 'Variable fill; low stand-up time',
    stabilityBase: 32,
    settlementFactor: 1.55,
    treatmentNote:
      'Shallow fill/topsoil requires ground pre-consolidation or jet grouting near portals.',
    tbmTypeNote: 'EPB TBM with active face pressure',
  },
  clay: {
    label: 'Soft Clay',
    color: '#8c6239',
    secondaryColor: '#6f4b2a',
    defaultHardness: 26,
    maxSafeSpeedRange: [8, 18],
    bulkingFactor: 1.25,
    permeabilityDesc: 'Low permeability, cohesive, time-dependent squeezing/consolidation',
    stabilityBase: 48,
    settlementFactor: 1.35,
    treatmentNote:
      'EPB face pressure control, foam conditioning, and rapid tail-void grouting help limit consolidation settlement.',
    tbmTypeNote: 'EPB Shield TBM recommended',
  },
  stiff_clay: {
    label: 'Stiff Clay',
    color: '#735032',
    secondaryColor: '#593d24',
    defaultHardness: 46,
    maxSafeSpeedRange: [10, 22],
    bulkingFactor: 1.22,
    permeabilityDesc: 'Very low permeability; good short-term stand-up time',
    stabilityBase: 64,
    settlementFactor: 0.95,
    treatmentNote:
      'Standard EPB mode with anti-clogging foam conditioning to prevent cutterhead balling.',
    tbmTypeNote: 'EPB Shield TBM',
  },
  sand: {
    label: 'Cohesionless Sand',
    color: '#c9a66b',
    secondaryColor: '#b38d4f',
    defaultHardness: 38,
    maxSafeSpeedRange: [10, 22],
    bulkingFactor: 1.18,
    permeabilityDesc: 'High permeability; risk of running ground under water head',
    stabilityBase: 42,
    settlementFactor: 1.2,
    treatmentNote:
      'Slurry or pressurized EPB shield with polymer/bentonite conditioning to prevent face collapse and piping below water table.',
    tbmTypeNote: 'Slurry or EPB TBM with face support',
  },
  silt: {
    label: 'Alluvial Silt',
    color: '#7d7a63',
    secondaryColor: '#63604c',
    defaultHardness: 24,
    maxSafeSpeedRange: [7, 15],
    bulkingFactor: 1.22,
    permeabilityDesc: 'Moderate-low permeability; sensitive to vibration and liquefaction',
    stabilityBase: 36,
    settlementFactor: 1.45,
    treatmentNote:
      'Tight face-pressure regulation, dewatering/grout curtains near portals, and low-vibration excavation.',
    tbmTypeNote: 'EPB / Slurry Shield TBM',
  },
  gravel: {
    label: 'Coarse Gravel & Cobbles',
    color: '#7e7770',
    secondaryColor: '#5c554e',
    defaultHardness: 52,
    maxSafeSpeedRange: [9, 20],
    bulkingFactor: 1.15,
    permeabilityDesc: 'Very high permeability; high groundwater inflow potential',
    stabilityBase: 54,
    settlementFactor: 1.05,
    treatmentNote:
      'Slurry TBM or heavy-duty EPB with anti-wear cutter tools and permeation grouting in high-head zones.',
    tbmTypeNote: 'Slurry TBM with stone crusher',
  },
  weathered_rock: {
    label: 'Weathered Rock',
    color: '#6b675c',
    secondaryColor: '#4f4c43',
    defaultHardness: 64,
    maxSafeSpeedRange: [9, 20],
    bulkingFactor: 1.35,
    permeabilityDesc: 'Fractured permeability; variable block stability',
    stabilityBase: 68,
    settlementFactor: 0.7,
    treatmentNote:
      'Probe drilling ahead of the face and selective fissure grouting in fractured zones.',
    tbmTypeNote: 'Single Shield or Mixed-Ground TBM',
  },
  hard_rock: {
    label: 'Competent Hard Rock',
    color: '#525b66',
    secondaryColor: '#3b424a',
    defaultHardness: 86,
    maxSafeSpeedRange: [12, 28],
    bulkingFactor: 1.45,
    permeabilityDesc: 'Low matrix permeability; localized inflows along rock fractures',
    stabilityBase: 88,
    settlementFactor: 0.3,
    treatmentNote:
      'Probe drilling ahead of the face and pre-excavation fissure grouting in fractured fault zones.',
    tbmTypeNote: 'Hard Rock Single/Double Shield or Gripper TBM',
  },
  mixed_ground: {
    label: 'Mixed Soil & Weathered Rock',
    color: '#806954',
    secondaryColor: '#4c545e',
    defaultHardness: 58,
    maxSafeSpeedRange: [6, 16],
    bulkingFactor: 1.32,
    permeabilityDesc: 'Variable permeability across soil-rock interfaces',
    stabilityBase: 52,
    settlementFactor: 1.1,
    treatmentNote:
      'Mixed-face cutterhead with disc cutters + scrapers, frequent cutter checks, and adaptive chamber pressure.',
    tbmTypeNote: 'Convertible / Mixed-Ground EPB or Slurry TBM',
  },
};

export function createDefaultGeologicalSegments(
  totalLength: number,
  primarySoil: SoilType,
): GeologicalSegment[] {
  if (primarySoil === 'mixed_ground') {
    const s1 = Math.min(100, Math.round(totalLength * 0.22));
    const s2 = Math.min(250, Math.round(totalLength * 0.55));
    const s3 = Math.min(350, Math.round(totalLength * 0.78));
    return [
      { id: 'g1', startM: 0, endM: s1, soilType: 'clay', hardness: 26 },
      { id: 'g2', startM: s1, endM: s2, soilType: 'sand', hardness: 40 },
      { id: 'g3', startM: s2, endM: s3, soilType: 'weathered_rock', hardness: 64 },
      { id: 'g4', startM: s3, endM: totalLength, soilType: 'hard_rock', hardness: 84 },
    ];
  }
  const meta = SOIL_DATABASE[primarySoil];
  return [
    {
      id: 'g1',
      startM: 0,
      endM: totalLength,
      soilType: primarySoil,
      hardness: meta.defaultHardness,
    },
  ];
}

export interface LocalGeology {
  layerName: string;
  soilType: SoilType;
  localHardness: number;
  isFaultZone: boolean;
  settlementMultiplier: number;
  color: string;
}

export function getGeologyAlongAlignment(
  config: TunnelConfig,
  stationM: number,
): LocalGeology {
  const len = Math.max(1, config.tunnelLength);
  const ratio = Math.max(0, Math.min(1, stationM / len));
  const isFaultZone = ratio >= 0.56 && ratio <= 0.65;

  const segs = config.geologicalSegments;
  let matched = segs.find((s) => stationM >= s.startM && stationM <= s.endM);
  if (!matched && segs.length > 0) {
    matched = stationM < segs[0].startM ? segs[0] : segs[segs.length - 1];
  }

  const soilType = matched ? matched.soilType : config.soilType;
  const meta = SOIL_DATABASE[soilType];
  const baseHardness = matched ? matched.hardness : config.soilHardness;

  return {
    layerName: isFaultZone ? `${meta.label} (Fractured / Wet Zone)` : meta.label,
    soilType,
    localHardness: isFaultZone ? Math.max(12, Math.round(baseHardness * 0.72)) : baseHardness,
    isFaultZone,
    settlementMultiplier: isFaultZone ? 1.35 * meta.settlementFactor : meta.settlementFactor,
    color: isFaultZone ? '#a3483b' : meta.color,
  };
}
