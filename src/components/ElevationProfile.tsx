import React from 'react';
import type { RouteMetricsSummary, SoilType, TunnelConfig } from '../types/tunnel';
import { SOIL_DATABASE } from '../engine/geologicalLayers';

interface ElevationProfileProps {
  config: TunnelConfig;
  routeMetrics: RouteMetricsSummary;
  currentDistanceM: number;
}

export const ElevationProfile: React.FC<ElevationProfileProps> = ({
  config,
  routeMetrics,
  currentDistanceM,
}) => {
  const samples = routeMetrics.profileSamples;
  const w = 660;
  const h = 160;
  const padL = 44;
  const padR = 16;
  const padT = 16;
  const padB = 26;

  const allY = samples.flatMap((s) => [
    s.surfaceElevationM,
    s.tunnelAxisElevationM - config.tunnelDiameter / 2,
    s.waterTableElevationM,
  ]);
  const minY = Math.min(...allY, -10) - 4;
  const maxY = Math.max(...allY, 5) + 4;
  const maxX = Math.max(1, routeMetrics.total3DLengthM);

  const toX = (chainage: number) =>
    padL + (chainage / maxX) * (w - padL - padR);
  const toY = (elev: number) =>
    h - padB - ((elev - minY) / Math.max(1, maxY - minY)) * (h - padT - padB);

  const surfacePath = samples
    .map((s, i) => `${i === 0 ? 'M' : 'L'} ${toX(s.chainageM).toFixed(1)} ${toY(s.surfaceElevationM).toFixed(1)}`)
    .join(' ');

  const crownPath = samples
    .map((s, i) => `${i === 0 ? 'M' : 'L'} ${toX(s.chainageM).toFixed(1)} ${toY(s.tunnelCrownElevationM).toFixed(1)}`)
    .join(' ');

  const axisPath = samples
    .map((s, i) => `${i === 0 ? 'M' : 'L'} ${toX(s.chainageM).toFixed(1)} ${toY(s.tunnelAxisElevationM).toFixed(1)}`)
    .join(' ');

  const waterY = samples.length ? toY(samples[0].waterTableElevationM) : toY(-config.groundwaterDepth);

  return (
    <div className="elevation-profile-wrap">
      <div className="route-summary-strip">
        <div className="rs-item">
          <span className="rs-lbl">3D Route Length</span>
          <span className="rs-val">{routeMetrics.total3DLengthM} m</span>
        </div>
        <div className="rs-item">
          <span className="rs-lbl">Horiz. Projected</span>
          <span className="rs-val">{routeMetrics.horizontalProjectedLengthM} m</span>
        </div>
        <div className="rs-item">
          <span className="rs-lbl">Tunnel Elev Range</span>
          <span className="rs-val">
            {routeMetrics.minTunnelElevationM}m → {routeMetrics.maxTunnelElevationM}m
          </span>
        </div>
        <div className="rs-item">
          <span className="rs-lbl">Elev Gain / Loss</span>
          <span className="rs-val">
            +{routeMetrics.totalElevationGainM}m / −{routeMetrics.totalElevationLossM}m
          </span>
        </div>
        <div className="rs-item">
          <span className="rs-lbl">Depth Range</span>
          <span className="rs-val">
            {routeMetrics.minDepthBelowTerrainM}–{routeMetrics.maxDepthBelowTerrainM} m
          </span>
        </div>
        <div className="rs-item">
          <span className="rs-lbl">Max Gradient</span>
          <span className="rs-val">{routeMetrics.maxVerticalGradientPct}%</span>
        </div>
        <div className="rs-item">
          <span className="rs-lbl">Min Curve Radius</span>
          <span className="rs-val">
            {routeMetrics.minHorizontalRadiusM ? `${routeMetrics.minHorizontalRadiusM} m` : 'Straight'}
          </span>
        </div>
        <div className="rs-item">
          <span className="rs-lbl">Terrain Elev Range</span>
          <span className="rs-val">
            {routeMetrics.minTerrainElevationM}m → {routeMetrics.maxTerrainElevationM}m
          </span>
        </div>
        <div className="rs-item">
          <span className="rs-lbl">Elev Variation</span>
          <span className="rs-val">{routeMetrics.terrainElevationVariationM} m</span>
        </div>
        <div className="rs-item">
          <span className="rs-lbl">Min / Avg Cover</span>
          <span className="rs-val">
            {routeMetrics.minGroundCoverM}m / {routeMetrics.avgGroundCoverM}m ({routeMetrics.minCoverRatio}D)
          </span>
        </div>
        <div className="rs-item">
          <span className="rs-lbl">Curves / Transitions</span>
          <span className="rs-val">
            {routeMetrics.horizontalCurveCount} H / {routeMetrics.verticalTransitionCount} V
          </span>
        </div>
      </div>

      <div className="chart-card">
        <div className="chart-head">
          <span className="chart-title">
            Longitudinal Elevation Profile (Chainage vs. Terrain, Water Table &amp; Tunnel)
          </span>
          <span className="chart-latest" style={{ color: '#94a3b8' }}>
            Formations: {routeMetrics.geologicalLayersEncountered.map((s) => SOIL_DATABASE[s as SoilType].label).join(' → ')}
          </span>
        </div>
        <svg viewBox={`0 0 ${w} ${h}`} className="chart-svg">
          {/* Elevation grid lines */}
          {[0, 0.25, 0.5, 0.75, 1].map((t) => {
            const val = minY + (maxY - minY) * t;
            const y = toY(val);
            return (
              <g key={t}>
                <line x1={padL} y1={y} x2={w - padR} y2={y} stroke="#1e293b" strokeWidth="1" />
                <text x={padL - 5} y={y + 3} fontSize="8.5" fill="#64748b" textAnchor="end">
                  {val.toFixed(0)}m
                </text>
              </g>
            );
          })}

          {/* Water table line */}
          <line
            x1={padL}
            y1={waterY}
            x2={w - padR}
            y2={waterY}
            stroke="#38bdf8"
            strokeDasharray="4 3"
            strokeWidth="1.4"
          />

          {/* Terrain Surface */}
          <path d={surfacePath} fill="none" stroke="#22c55e" strokeWidth="2.2" />

          {/* Tunnel Crown & Axis */}
          <path d={crownPath} fill="none" stroke="#94a3b8" strokeDasharray="2 2" strokeWidth="1.2" />
          <path d={axisPath} fill="none" stroke="#f59e0b" strokeWidth="2.4" />

          {/* TBM Position Marker */}
          {currentDistanceM > 0 && (
            <line
              x1={toX(currentDistanceM)}
              y1={padT}
              x2={toX(currentDistanceM)}
              y2={h - padB}
              stroke="#ef4444"
              strokeWidth="1.8"
            />
          )}

          <text x={w / 2} y={h - 6} fontSize="8.5" fill="#94a3b8" textAnchor="middle">
            Chainage (0 m → {maxX.toFixed(0)} m) — Green: Terrain | Blue: Water Table | Orange: Tunnel Axis
          </text>
        </svg>
      </div>
    </div>
  );
};
