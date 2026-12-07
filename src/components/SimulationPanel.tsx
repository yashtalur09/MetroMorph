import React from 'react';
import {
  AlertTriangle,
  FastForward,
  Pause,
  Play,
  RotateCcw,
  StepForward,
} from 'lucide-react';
import type { SimulationState, TunnelConfig } from '../types/tunnel';
import { computeDerivedGeometry } from '../engine/engineeringModel';
import { LiveCharts } from './LiveCharts';

interface SimulationPanelProps {
  config: TunnelConfig;
  simState: SimulationState;
  onStart: () => void;
  onPause: () => void;
  onResume: () => void;
  onReset: () => void;
  onStepForward: () => void;
  onChangeSpeedMultiplier: (mult: number) => void;
}

export const SimulationPanel: React.FC<SimulationPanelProps> = ({
  config,
  simState,
  onStart,
  onPause,
  onResume,
  onReset,
  onStepForward,
  onChangeSpeedMultiplier,
}) => {
  const geom = computeDerivedGeometry(config);
  const progressPct = Math.min(
    100,
    (simState.distanceExcavated / Math.max(1, config.tunnelLength)) * 100,
  );
  const remainingLength = Math.max(0, config.tunnelLength - simState.distanceExcavated);
  const estTimeRemainingDays =
    simState.currentRate > 0 ? remainingLength / simState.currentRate : 0;

  const gwStatusLabel =
    geom.groundwaterRiskScore >= 65
      ? 'HIGH RISK'
      : geom.groundwaterRiskScore >= 35
        ? 'MODERATE'
        : 'LOW';

  const utilStatusLabel = simState.activeUtilityWarning
    ? 'PROXIMITY ALERT'
    : geom.minUtilityClearance < 1.5
      ? 'CLEARANCE VIOLATION'
      : 'CLEAR';

  return (
    <div className="sim-panel">
      {/* Controls Bar */}
      <div className="sim-controls-bar">
        <div className="sim-btn-group">
          {simState.status === 'idle' || simState.status === 'completed' ? (
            <button className="btn-primary" onClick={onStart}>
              <Play size={15} />{' '}
              {simState.status === 'completed'
                ? 'Restart Simulation'
                : 'Start Construction Simulation'}
            </button>
          ) : simState.status === 'running' ? (
            <button className="btn-warning" onClick={onPause}>
              <Pause size={15} /> Pause
            </button>
          ) : (
            <button className="btn-primary" onClick={onResume}>
              <Play size={15} /> Resume
            </button>
          )}

          <button
            className="btn-secondary"
            onClick={onStepForward}
            disabled={simState.status === 'completed'}
            title="Advance simulation by +1 day"
          >
            <StepForward size={15} /> Step (+1d)
          </button>

          <button className="btn-secondary" onClick={onReset}>
            <RotateCcw size={15} /> Reset
          </button>
        </div>

        <div className="speed-mult">
          <FastForward size={14} />
          <span>Sim Speed:</span>
          {[1, 5, 15, 30].map((m) => (
            <button
              key={m}
              className={`seg-btn ${simState.speedMultiplier === m ? 'active' : ''}`}
              onClick={() => onChangeSpeedMultiplier(m)}
            >
              {m}x
            </button>
          ))}
        </div>
      </div>

      {/* Live Utility Proximity Warning Banner */}
      {simState.activeUtilityWarning && (
        <div className="live-warning-banner">
          <AlertTriangle size={16} />
          <span>
            <strong>ACTIVE UTILITY PROXIMITY WARNING:</strong>{' '}
            {simState.activeUtilityWarning}
          </span>
        </div>
      )}

      {/* Progress Bar */}
      <div className="sim-progress-wrap">
        <div className="sim-progress-meta">
          <span>
            Status: <strong>{simState.status.toUpperCase()}</strong> • Day{' '}
            <strong>{simState.elapsedDays.toFixed(1)}</strong>
          </span>
          <span>
            <strong>{progressPct.toFixed(1)}%</strong> ({simState.distanceExcavated.toFixed(1)}{' '}
            / {config.tunnelLength} m)
          </span>
        </div>
        <div className="progress-track">
          <div className="progress-fill" style={{ width: `${progressPct}%` }} />
        </div>
      </div>

      {/* 13 Live Telemetry Readouts */}
      <div className="telemetry-grid">
        <div className="tele-card">
          <span className="tele-lbl">Excavation Progress</span>
          <span className="tele-val">{progressPct.toFixed(1)} %</span>
        </div>
        <div className="tele-card">
          <span className="tele-lbl">Distance Excavated</span>
          <span className="tele-val">{simState.distanceExcavated.toFixed(1)} m</span>
        </div>
        <div className="tele-card">
          <span className="tele-lbl">Remaining Length</span>
          <span className="tele-val">{remainingLength.toFixed(1)} m</span>
        </div>
        <div className="tele-card">
          <span className="tele-lbl">Current Rate</span>
          <span className="tele-val">{simState.currentRate.toFixed(1)} m/day</span>
        </div>
        <div className="tele-card">
          <span className="tele-lbl">Est. Time Remaining</span>
          <span className="tele-val">{estTimeRemainingDays.toFixed(1)} days</span>
        </div>
        <div className="tele-card">
          <span className="tele-lbl">Excavated Material</span>
          <span className="tele-val">
            {Math.round(simState.excavatedVolume).toLocaleString()} m³
          </span>
        </div>
        <div className="tele-card">
          <span className="tele-lbl">Installed Lining Rings</span>
          <span className="tele-val">{simState.installedRings} rings</span>
        </div>
        <div className="tele-card">
          <span className="tele-lbl">Current Geological Layer</span>
          <span className="tele-val small">{simState.currentLayerName}</span>
        </div>
        <div className="tele-card">
          <span className="tele-lbl">Cutter Head RPM</span>
          <span className="tele-val">{config.cutterHeadRpm.toFixed(1)} RPM</span>
        </div>
        <div className="tele-card">
          <span className="tele-lbl">TBM Thrust (Simulated)</span>
          <span className="tele-val">{simState.currentThrustMN.toFixed(1)} MN</span>
        </div>
        <div
          className={`tele-card ${
            geom.groundwaterRiskScore >= 65
              ? 'danger'
              : geom.groundwaterRiskScore >= 35
                ? 'warn'
                : 'ok'
          }`}
        >
          <span className="tele-lbl">Groundwater Risk</span>
          <span className="tele-val">{gwStatusLabel}</span>
        </div>
        <div
          className={`tele-card ${
            simState.activeUtilityWarning || geom.minUtilityClearance < 1.5
              ? 'danger'
              : 'ok'
          }`}
        >
          <span className="tele-lbl">Utility Clearance</span>
          <span className="tele-val">{utilStatusLabel}</span>
        </div>
        <div
          className={`tele-card ${
            simState.currentSettlementMm > config.settlementTolerance ? 'danger' : ''
          }`}
        >
          <span className="tele-lbl">Settlement Est. (Illust.)</span>
          <span className="tele-val">{simState.currentSettlementMm.toFixed(1)} mm</span>
        </div>
      </div>

      {/* Live Charts */}
      <LiveCharts
        history={simState.history}
        config={config}
        currentDistance={simState.distanceExcavated}
      />
    </div>
  );
};
