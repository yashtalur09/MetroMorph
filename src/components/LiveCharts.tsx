import React from 'react';
import type { TelemetryPoint, TunnelConfig } from '../types/tunnel';
import { getGeologyAlongAlignment } from '../engine/engineeringModel';

interface LineChartProps {
  title: string;
  unit: string;
  points: { x: number; y: number }[];
  xLabel: string;
  color: string;
  refLineY?: number;
  refLabel?: string;
}

const MiniLineChart: React.FC<LineChartProps> = ({
  title,
  unit,
  points,
  xLabel,
  color,
  refLineY,
  refLabel,
}) => {
  const w = 310;
  const h = 115;
  const padL = 36;
  const padR = 10;
  const padT = 12;
  const padB = 22;

  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  if (refLineY !== undefined) ys.push(refLineY);

  const minX = xs.length ? Math.min(...xs) : 0;
  const maxX = xs.length ? Math.max(...xs, minX + 1) : 10;
  const minY = 0;
  const maxY = ys.length ? Math.max(...ys, 1) * 1.12 : 10;

  const toX = (x: number) =>
    padL + ((x - minX) / Math.max(0.001, maxX - minX)) * (w - padL - padR);
  const toY = (y: number) =>
    h - padB - ((y - minY) / Math.max(0.001, maxY - minY)) * (h - padT - padB);

  const pathD =
    points.length > 1
      ? points
          .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${toX(p.x).toFixed(1)} ${toY(p.y).toFixed(1)}`)
          .join(' ')
      : '';

  const latest = points[points.length - 1];

  return (
    <div className="chart-card">
      <div className="chart-head">
        <span className="chart-title">{title}</span>
        <span className="chart-latest" style={{ color }}>
          {latest ? `${latest.y.toFixed(1)} ${unit}` : `0 ${unit}`}
        </span>
      </div>
      <svg viewBox={`0 0 ${w} ${h}`} className="chart-svg">
        {/* Horizontal grid */}
        {[0, 0.5, 1].map((t) => {
          const val = minY + (maxY - minY) * t;
          const y = toY(val);
          return (
            <g key={t}>
              <line x1={padL} y1={y} x2={w - padR} y2={y} stroke="#1e293b" strokeWidth="1" />
              <text x={padL - 4} y={y + 3} fontSize="8.5" fill="#64748b" textAnchor="end">
                {val >= 1000 ? `${(val / 1000).toFixed(1)}k` : val.toFixed(0)}
              </text>
            </g>
          );
        })}

        {/* Reference threshold line */}
        {refLineY !== undefined && (
          <g>
            <line
              x1={padL}
              y1={toY(refLineY)}
              x2={w - padR}
              y2={toY(refLineY)}
              stroke="#ef4444"
              strokeDasharray="3 3"
              strokeWidth="1"
            />
            {refLabel && (
              <text
                x={w - padR - 2}
                y={toY(refLineY) - 3}
                fontSize="8"
                fill="#ef4444"
                textAnchor="end"
              >
                {refLabel}
              </text>
            )}
          </g>
        )}

        {/* Curve */}
        {pathD && (
          <path d={pathD} fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" />
        )}

        {/* Latest dot */}
        {latest && (
          <circle cx={toX(latest.x)} cy={toY(latest.y)} r="3" fill={color} />
        )}

        <text x={w / 2} y={h - 4} fontSize="8.5" fill="#64748b" textAnchor="middle">
          {xLabel} ({minX.toFixed(0)} – {maxX.toFixed(0)})
        </text>
      </svg>
    </div>
  );
};

interface LiveChartsProps {
  history: TelemetryPoint[];
  config: TunnelConfig;
  currentDistance: number;
}

export const LiveCharts: React.FC<LiveChartsProps> = ({
  history,
  config,
  currentDistance,
}) => {
  // Sample ground condition profile along entire alignment
  const samples = 24;
  const profilePoints = Array.from({ length: samples + 1 }, (_, i) => {
    const station = (i / samples) * config.tunnelLength;
    const geo = getGeologyAlongAlignment(config, station);
    return { station, ...geo };
  });

  return (
    <div className="charts-grid">
      <MiniLineChart
        title="Excavation Progress vs. Time"
        unit="%"
        points={history.map((h) => ({ x: h.timeDays, y: h.progressPct }))}
        xLabel="Elapsed Time (days)"
        color="#38bdf8"
      />
      <MiniLineChart
        title="Excavated Volume vs. Time"
        unit="m³"
        points={history.map((h) => ({ x: h.timeDays, y: h.excavatedVolumeM3 }))}
        xLabel="Elapsed Time (days)"
        color="#22c55e"
      />
      <MiniLineChart
        title="Excavation Rate vs. Time"
        unit="m/day"
        points={history.map((h) => ({ x: h.timeDays, y: h.rateMPerDay }))}
        xLabel="Elapsed Time (days)"
        color="#f59e0b"
      />
      <MiniLineChart
        title="Surface Settlement vs. Distance"
        unit="mm"
        points={history.map((h) => ({ x: h.distanceM, y: h.settlementMm }))}
        xLabel="Tunnel Station (m)"
        color="#a855f7"
        refLineY={config.settlementTolerance}
        refLabel={`Tol ${config.settlementTolerance}mm`}
      />

      {/* 5th Chart: Ground Condition Changes Along Tunnel Alignment */}
      <div className="chart-card chart-wide">
        <div className="chart-head">
          <span className="chart-title">
            Ground Hardness &amp; Risk Profile Along Alignment
          </span>
          <span className="chart-latest" style={{ color: '#94a3b8' }}>
            TBM @ {currentDistance.toFixed(1)} m / {config.tunnelLength} m
          </span>
        </div>
        <svg viewBox="0 0 640 110" className="chart-svg">
          {profilePoints.map((pt, idx) => {
            if (idx === profilePoints.length - 1) return null;
            const next = profilePoints[idx + 1];
            const x1 = 36 + (pt.station / config.tunnelLength) * 590;
            const x2 = 36 + (next.station / config.tunnelLength) * 590;
            const barH = (pt.localHardness / 100) * 65;
            return (
              <rect
                key={idx}
                x={x1}
                y={82 - barH}
                width={Math.max(2, x2 - x1 - 1)}
                height={barH}
                fill={pt.isFaultZone ? '#ef4444' : pt.color}
                opacity={0.85}
              />
            );
          })}
          {/* TBM Position Marker */}
          <line
            x1={36 + (currentDistance / Math.max(1, config.tunnelLength)) * 590}
            y1={10}
            x2={36 + (currentDistance / Math.max(1, config.tunnelLength)) * 590}
            y2={86}
            stroke="#f59e0b"
            strokeWidth="2.2"
          />
          <text x="16" y="22" fontSize="8.5" fill="#64748b">
            100
          </text>
          <text x="16" y="82" fontSize="8.5" fill="#64748b">
            0
          </text>
          <text x="330" y="102" fontSize="8.5" fill="#64748b" textAnchor="middle">
            Alignment Station (0 m → {config.tunnelLength} m) — Red = Fault / Weak Zone
          </text>
        </svg>
      </div>
    </div>
  );
};
