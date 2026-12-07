import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowRightLeft,
  CheckCircle2,
  GitBranch,
  Info,
  ShieldAlert,
  Sparkles,
  Wrench,
} from 'lucide-react';
import type {
  EngineeringRecommendation,
  PlanningMetric,
  RouteMetricsSummary,
  TunnelConfig,
  TunnelRisk,
} from '../types/tunnel';
import {
  PRESETS,
  SOIL_DATABASE,
  calculatePlanningMetrics,
  computeDerivedGeometry,
} from '../engine/engineeringModel';
import { ElevationProfile } from './ElevationProfile';

interface MetricsAndRecommendationsProps {
  config: TunnelConfig;
  metrics: PlanningMetric[];
  routeMetrics: RouteMetricsSummary;
  recommendations: EngineeringRecommendation[];
  risks: TunnelRisk[];
  baselineSnapshot: TunnelConfig | null;
  onApplyPatch: (patch: Partial<TunnelConfig>) => void;
}

export const MetricsAndRecommendations: React.FC<
  MetricsAndRecommendationsProps
> = ({
  config,
  metrics,
  routeMetrics,
  recommendations,
  risks,
  baselineSnapshot,
  onApplyPatch,
}) => {
  const [subTab, setSubTab] = useState<
    'metrics' | 'route' | 'recommendations' | 'risks' | 'compare'
  >('metrics');
  const [compareTargetKey, setCompareTargetKey] = useState<string>(
    baselineSnapshot ? 'baseline' : 'deep_hard_rock',
  );

  const compareConfig: TunnelConfig =
    compareTargetKey === 'baseline' && baselineSnapshot
      ? baselineSnapshot
      : PRESETS[compareTargetKey] || PRESETS.deep_hard_rock;

  const currentGeom = computeDerivedGeometry(config);
  const compareGeom = computeDerivedGeometry(compareConfig);
  const currentMetrics = metrics;
  const compareMetrics = calculatePlanningMetrics(compareConfig);

  const statusBadge = (status: 'optimal' | 'caution' | 'critical') => {
    if (status === 'optimal') return <span className="badge optimal">OK</span>;
    if (status === 'caution') return <span className="badge caution">Caution</span>;
    return <span className="badge critical">Risk</span>;
  };

  return (
    <div className="analysis-panel">
      <div className="subtab-bar">
        <button
          className={`subtab-btn ${subTab === 'metrics' ? 'active' : ''}`}
          onClick={() => setSubTab('metrics')}
        >
          Metrics ({metrics.length})
        </button>
        <button
          className={`subtab-btn ${subTab === 'route' ? 'active' : ''}`}
          onClick={() => setSubTab('route')}
        >
          <GitBranch size={13} /> Route &amp; Elevation
        </button>
        <button
          className={`subtab-btn ${subTab === 'recommendations' ? 'active' : ''}`}
          onClick={() => setSubTab('recommendations')}
        >
          Engineering Advice
        </button>
        <button
          className={`subtab-btn ${subTab === 'risks' ? 'active' : ''}`}
          onClick={() => setSubTab('risks')}
        >
          Risks
          {risks.length > 0 && <span className="count-pill danger">{risks.length}</span>}
        </button>
        <button
          className={`subtab-btn ${subTab === 'compare' ? 'active' : ''}`}
          onClick={() => setSubTab('compare')}
        >
          <ArrowRightLeft size={13} /> Compare
        </button>
      </div>

      {/* 1. PLANNING METRICS */}
      {subTab === 'metrics' && (
        <div className="subtab-content">
          <div className="section-note">
            <Info size={14} />
            <span>
              <strong>Geometric</strong> values are exact calculations from your inputs.{' '}
              <strong>Illustrative</strong> values use simplified preliminary heuristics.
            </span>
          </div>
          <div className="metrics-grid">
            {metrics.map((m) => (
              <div key={m.id} className={`metric-card status-${m.status}`}>
                <div className="metric-top">
                  <span className="metric-name">{m.label}</span>
                  <div className="metric-badges">
                    <span className={`kind-tag ${m.kind}`}>
                      {m.kind === 'geometric' ? 'GEOMETRIC' : 'ILLUSTRATIVE'}
                    </span>
                    {statusBadge(m.status)}
                  </div>
                </div>
                <div className="metric-value-row">
                  <span className="metric-val">{m.value}</span>
                  <span className="metric-unit">{m.unit}</span>
                </div>
                <div className="metric-rec">
                  <strong>Preliminary target:</strong> {m.recommendedRange}
                </div>
                <div className="metric-explain">
                  <div>
                    <strong>Why it matters:</strong> {m.whyItMatters}
                  </div>
                  <div className="metric-dyn">
                    <strong>Dynamic sensitivity:</strong> {m.whyRecommendationChanges}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 1B. ROUTE & ELEVATION PROFILE */}
      {subTab === 'route' && (
        <div className="subtab-content">
          <ElevationProfile
            config={config}
            routeMetrics={routeMetrics}
            currentDistanceM={0}
          />
        </div>
      )}

      {/* 2. ENGINEERING RECOMMENDATIONS */}
      {subTab === 'recommendations' && (
        <div className="subtab-content">
          <div className="section-note">
            <Sparkles size={14} />
            <span>
              Preliminary engineering checks update automatically as you adjust parameters.
            </span>
          </div>
          <div className="rec-list">
            {recommendations.map((rec) => (
              <div key={rec.id} className={`rec-card status-${rec.status}`}>
                <div className="rec-head">
                  <span className="rec-topic">{rec.topic}</span>
                  {statusBadge(rec.status)}
                </div>
                <div className="rec-headline">{rec.headline}</div>
                <div className="rec-detail">{rec.detail}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 3. INTERACTIVE RISK DETECTION */}
      {subTab === 'risks' && (
        <div className="subtab-content">
          {risks.length === 0 ? (
            <div className="empty-ok">
              <CheckCircle2 size={28} />
              <h4>No Preliminary Risks Flagged</h4>
              <p>
                All current parameters satisfy the configured preliminary thresholds.
              </p>
            </div>
          ) : (
            <div className="risk-list">
              {risks.map((risk) => (
                <div key={risk.id} className={`risk-card sev-${risk.severity}`}>
                  <div className="risk-head">
                    <div className="risk-title-wrap">
                      {risk.severity === 'high' ? (
                        <ShieldAlert size={16} className="risk-ico high" />
                      ) : (
                        <AlertTriangle size={16} className="risk-ico med" />
                      )}
                      <span className="risk-title">{risk.title}</span>
                    </div>
                    <span className={`sev-pill ${risk.severity}`}>
                      {risk.severity.toUpperCase()}
                    </span>
                  </div>
                  <p className="risk-reason">{risk.reason}</p>
                  <p className="risk-action">
                    <strong>Corrective Action:</strong> {risk.correctiveAction}
                  </p>
                  {risk.quickFix && (
                    <button
                      className="btn-fix"
                      onClick={() => onApplyPatch(risk.quickFix!.patch)}
                    >
                      <Wrench size={13} /> {risk.quickFix.label}
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 4. COMPARE SCENARIOS */}
      {subTab === 'compare' && (
        <div className="subtab-content">
          <div className="compare-controls">
            <div>
              <span className="mini-lbl">Scenario A (Active Design)</span>
              <div className="compare-name">{config.name}</div>
            </div>
            <div>
              <span className="mini-lbl">Scenario B (Comparison Target)</span>
              <select
                className="select-control"
                value={compareTargetKey}
                onChange={(e) => setCompareTargetKey(e.target.value)}
              >
                {baselineSnapshot && (
                  <option value="baseline">Saved Baseline Snapshot</option>
                )}
                {Object.entries(PRESETS).map(([k, p]) => (
                  <option key={k} value={k}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <table className="compare-table">
            <thead>
              <tr>
                <th>Parameter / Metric</th>
                <th>Scenario A</th>
                <th>Scenario B</th>
                <th>Delta (A − B)</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>Ground Type</td>
                <td>{SOIL_DATABASE[config.soilType].label}</td>
                <td>{SOIL_DATABASE[compareConfig.soilType].label}</td>
                <td>—</td>
              </tr>
              <tr>
                <td>Diameter / Depth</td>
                <td>
                  {config.tunnelDiameter} m / {config.tunnelDepth} m
                </td>
                <td>
                  {compareConfig.tunnelDiameter} m / {compareConfig.tunnelDepth} m
                </td>
                <td>
                  {(config.tunnelDepth - compareConfig.tunnelDepth).toFixed(1)} m depth
                </td>
              </tr>
              <tr>
                <td>Cover Ratio (C/D)</td>
                <td>{currentGeom.coverRatio.toFixed(2)} D</td>
                <td>{compareGeom.coverRatio.toFixed(2)} D</td>
                <td>
                  {(currentGeom.coverRatio - compareGeom.coverRatio).toFixed(2)} D
                </td>
              </tr>
              <tr>
                <td>Total Excavation Vol.</td>
                <td>{Math.round(currentGeom.totalExcavationVolume).toLocaleString()} m³</td>
                <td>{Math.round(compareGeom.totalExcavationVolume).toLocaleString()} m³</td>
                <td>
                  {Math.round(
                    currentGeom.totalExcavationVolume - compareGeom.totalExcavationVolume,
                  ).toLocaleString()}{' '}
                  m³
                </td>
              </tr>
              <tr>
                <td>Estimated Duration</td>
                <td>{Math.round(currentGeom.estimatedDurationDays)} days</td>
                <td>{Math.round(compareGeom.estimatedDurationDays)} days</td>
                <td>
                  {Math.round(
                    currentGeom.estimatedDurationDays - compareGeom.estimatedDurationDays,
                  )}{' '}
                  days
                </td>
              </tr>
              <tr>
                <td>Groundwater Risk</td>
                <td>{currentGeom.groundwaterRiskScore}/100</td>
                <td>{compareGeom.groundwaterRiskScore}/100</td>
                <td>
                  {currentGeom.groundwaterRiskScore - compareGeom.groundwaterRiskScore} pts
                </td>
              </tr>
              <tr>
                <td>Settlement Estimate</td>
                <td>{currentGeom.estimatedSettlementMm.toFixed(1)} mm</td>
                <td>{compareGeom.estimatedSettlementMm.toFixed(1)} mm</td>
                <td>
                  {(
                    currentGeom.estimatedSettlementMm - compareGeom.estimatedSettlementMm
                  ).toFixed(1)}{' '}
                  mm
                </td>
              </tr>
              <tr>
                <td>Min Utility Clearance</td>
                <td>
                  {currentGeom.minUtilityClearance === Infinity
                    ? 'N/A'
                    : `${currentGeom.minUtilityClearance.toFixed(2)} m`}
                </td>
                <td>
                  {compareGeom.minUtilityClearance === Infinity
                    ? 'N/A'
                    : `${compareGeom.minUtilityClearance.toFixed(2)} m`}
                </td>
                <td>
                  {currentMetrics.find((m) => m.id === 'utility_clearance')?.status} vs{' '}
                  {compareMetrics.find((m) => m.id === 'utility_clearance')?.status}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
