import type { TerrainConfig, TerrainPreset } from '../types/tunnel';

export const TERRAIN_PRESETS: Record<
  TerrainPreset,
  {
    label: string;
    baseElevation: number;
    hillHeight: number;
    hillCount: number;
    hillWidth: number;
    mountainSpacing: number;
    slopeIntensity: number;
    roughness: number;
    noiseIntensity: number;
  }
> = {
  flat_urban: {
    label: 'A. Flat Urban Terrain',
    baseElevation: 0,
    hillHeight: 1.5,
    hillCount: 2,
    hillWidth: 80,
    mountainSpacing: 160,
    slopeIntensity: 0.0,
    roughness: 0.4,
    noiseIntensity: 0.25,
  },
  rolling_hills: {
    label: 'B. Rolling Hills',
    baseElevation: 2,
    hillHeight: 18,
    hillCount: 5,
    hillWidth: 70,
    mountainSpacing: 115,
    slopeIntensity: 0.15,
    roughness: 0.8,
    noiseIntensity: 0.6,
  },
  mountainous: {
    label: 'C. Mountainous Terrain',
    baseElevation: 6,
    hillHeight: 46,
    hillCount: 6,
    hillWidth: 62,
    mountainSpacing: 95,
    slopeIntensity: 0.3,
    roughness: 1.2,
    noiseIntensity: 0.9,
  },
  valley: {
    label: 'D. Valley Terrain',
    baseElevation: 12,
    hillHeight: 28,
    hillCount: 4,
    hillWidth: 65,
    mountainSpacing: 130,
    slopeIntensity: 0.0,
    roughness: 0.75,
    noiseIntensity: 0.55,
  },
  urban_infra: {
    label: 'E. Urban + Infrastructure Corridor',
    baseElevation: 0,
    hillHeight: 3.5,
    hillCount: 3,
    hillWidth: 75,
    mountainSpacing: 150,
    slopeIntensity: 0.05,
    roughness: 0.5,
    noiseIntensity: 0.35,
  },
  mixed_hills_flat: {
    label: 'F. Mixed Terrain (Flat → Hills → Mountain)',
    baseElevation: 1,
    hillHeight: 32,
    hillCount: 5,
    hillWidth: 65,
    mountainSpacing: 105,
    slopeIntensity: 0.15,
    roughness: 0.95,
    noiseIntensity: 0.7,
  },
};

function hash2D(ix: number, iz: number, seed: number): number {
  const n = Math.sin(ix * 127.1 + iz * 311.7 + seed * 74.7) * 43758.5453123;
  return n - Math.floor(n);
}

function seededRand(index: number, seed: number): number {
  const n = Math.sin((index + 1) * 91.345 + seed * 17.23) * 47453.5453;
  return n - Math.floor(n);
}

function smoothstep(t: number): number {
  return t * t * (3 - 2 * t);
}

function valueNoise2D(x: number, z: number, seed: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = smoothstep(x - ix);
  const fz = smoothstep(z - iz);

  const a = hash2D(ix, iz, seed);
  const b = hash2D(ix + 1, iz, seed);
  const c = hash2D(ix, iz + 1, seed);
  const d = hash2D(ix + 1, iz + 1, seed);

  const u = a + (b - a) * fx;
  const v = c + (d - c) * fx;
  return u + (v - u) * fz;
}

function fbm2D(x: number, z: number, seed: number, octaves = 4): number {
  let value = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    value += amp * (valueNoise2D(x * freq, z * freq, seed + i * 19) * 2 - 1);
    norm += amp;
    amp *= 0.5;
    freq *= 2.05;
  }
  return value / norm;
}

/**
 * Generates deterministic Gaussian hill peaks distributed across the terrain.
 */
function computeGaussianHills(
  x: number,
  z: number,
  terrain: TerrainConfig,
  effectiveLen: number,
): number {
  const count = Math.max(1, Math.min(12, Math.round(terrain.hillCount)));
  const sigma = Math.max(20, terrain.hillWidth);
  const twoSigmaSq = 2 * sigma * sigma;
  const spanZ = Math.max(effectiveLen * 0.85, count * terrain.mountainSpacing * 0.65);

  let sum = 0;
  for (let i = 0; i < count; i++) {
    const t = count === 1 ? 0 : (i / (count - 1) - 0.5) * spanZ;
    const jitterZ = (seededRand(i * 3, terrain.seed) - 0.5) * terrain.mountainSpacing * 0.45;
    const peakZ = t + jitterZ;
    const peakX = (seededRand(i * 3 + 1, terrain.seed) - 0.5) * terrain.terrainWidth * 0.55;
    const ampScale = 0.65 + seededRand(i * 3 + 2, terrain.seed) * 0.55;

    const dx = x - peakX;
    const dz = z - peakZ;
    const g = Math.exp(-(dx * dx + dz * dz) / twoSigmaSq);
    sum += g * terrain.hillHeight * ampScale;
  }
  return sum;
}

/**
 * Mathematical height function:
 * height = baseElevation + hillContribution + valleyContribution + noiseContribution + slopeOffset
 */
export function getTerrainElevation(
  x: number,
  z: number,
  terrain: TerrainConfig,
  tunnelLength: number,
): number {
  const effectiveLen = terrain.terrainLength > 0 ? terrain.terrainLength : tunnelLength + 120;
  const halfLen = Math.max(100, effectiveLen / 2);
  const normZ = Math.max(-1.2, Math.min(1.2, z / halfLen));

  const freq = 0.0085 * terrain.roughness;
  const noiseVal = fbm2D(x * freq, z * freq, terrain.seed, 4);
  const noiseContribution =
    noiseVal * Math.max(1.5, terrain.hillHeight * 0.28) * terrain.noiseIntensity;

  let hillContribution = 0;
  let valleyContribution = 0;

  switch (terrain.preset) {
    case 'flat_urban':
    case 'urban_infra':
      hillContribution = noiseVal * terrain.hillHeight * 0.45;
      break;

    case 'rolling_hills': {
      const gauss = computeGaussianHills(x, z, terrain, effectiveLen) * 0.65;
      const wave =
        (Math.sin(z * 0.014 + terrain.seed) * 0.4 +
          Math.cos(x * 0.016 - terrain.seed * 0.5) * 0.25) *
        terrain.hillHeight *
        0.45;
      hillContribution = gauss + wave;
      break;
    }

    case 'mountainous': {
      const gauss = computeGaussianHills(x, z, terrain, effectiveLen);
      // Add carved valleys between ridges
      const valleyWave = Math.cos(z * 0.022 + terrain.seed) * terrain.hillHeight * 0.18;
      hillContribution = gauss;
      valleyContribution = valleyWave;
      break;
    }

    case 'valley': {
      // Elevated ridges on left/right flanks and portals, deep central valley
      const centralDip = -Math.exp(-Math.pow(normZ * 1.85, 2)) * terrain.hillHeight * 0.85;
      const flankRise =
        Math.pow(Math.min(1.2, Math.abs(x) / Math.max(30, terrain.terrainWidth * 0.38)), 1.5) *
        terrain.hillHeight *
        0.55;
      valleyContribution = centralDip + flankRise;
      hillContribution = computeGaussianHills(x, z, terrain, effectiveLen) * 0.25;
      break;
    }

    case 'mixed_hills_flat': {
      // Smooth transition from flat urban (z < -0.25) -> rolling -> mountain (z > 0.2)
      const blend = smoothstep(Math.max(0, Math.min(1, (normZ + 0.35) * 0.85)));
      hillContribution =
        blend * computeGaussianHills(x, z, terrain, effectiveLen) * 0.95;
      break;
    }
  }

  const slopeOffset = normZ * terrain.slopeIntensity * 22;
  return (
    terrain.baseElevation +
    hillContribution +
    valleyContribution +
    noiseContribution +
    slopeOffset
  );
}

/**
 * Returns RGB [0..1, 0..1, 0..1] elevation-based terrain vertex colors:
 * - Low: deep green
 * - Medium: lighter green & earthy brown
 * - High: rocky brown
 * - Peaks: alpine grey
 */
export function getTerrainVertexColor(
  y: number,
  baseElevation: number,
  hillHeight: number,
): [number, number, number] {
  const span = Math.max(8, hillHeight * 1.15);
  const t = Math.max(0, Math.min(1, (y - (baseElevation - 4)) / span));

  if (t < 0.28) {
    // Lowlands: lush green -> olive green
    const k = t / 0.28;
    return [0.14 + k * 0.14, 0.38 + k * 0.12, 0.20 + k * 0.04];
  } else if (t < 0.58) {
    // Mid-slopes: olive green -> earthy brown
    const k = (t - 0.28) / 0.3;
    return [0.28 + k * 0.18, 0.50 - k * 0.12, 0.24 - k * 0.02];
  } else if (t < 0.82) {
    // Upper slopes: rocky brown
    const k = (t - 0.58) / 0.24;
    return [0.46 - k * 0.04, 0.38 - k * 0.04, 0.22 + k * 0.10];
  } else {
    // Peaks: stone grey
    const k = (t - 0.82) / 0.18;
    return [0.42 + k * 0.24, 0.34 + k * 0.32, 0.32 + k * 0.36];
  }
}
