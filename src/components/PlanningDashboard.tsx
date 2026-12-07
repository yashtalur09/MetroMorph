import React, { useState } from 'react';
import {
  Building2,
  ChevronDown,
  ChevronRight,
  Compass,
  Droplets,
  Gauge,
  GitBranch,
  Layers,
  Plus,
  Trash2,
  Wrench,
} from 'lucide-react';
import type {
  BuildingItem,
  SoilType,
  TunnelConfig,
  UtilityItem,
  UtilityType,
} from '../types/tunnel';
import {
  PRESETS,
  SOIL_DATABASE,
  createDefaultGeologicalSegments,
} from '../engine/engineeringModel';
import { RouteDesignSection } from './RouteDesignSection';

interface PlanningDashboardProps {
  config: TunnelConfig;
  onChange: (next: TunnelConfig) => void;
  onSelectPreset: (presetKey: string) => void;
  activePresetKey: string;
  onSaveSnapshot: () => void;
  hasSnapshot: boolean;
  selectedControlPointId: string | null;
  onSelectControlPoint: (id: string | null) => void;
  onShowControlPoints: () => void;
}

interface ParamSliderProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit: string;
  onChange: (val: number) => void;
  hint?: string;
}

const ParamSlider: React.FC<ParamSliderProps> = ({
  label,
  value,
  min,
  max,
  step,
  unit,
  onChange,
  hint,
}) => (
  <div className="param-row">
    <div className="param-header">
      <span className="param-label">{label}</span>
      <div className="param-input-wrap">
        <input
          type="number"
          className="param-number"
          value={value}
          min={min}
          max={max}
          step={step}
          onChange={(e) => {
            const v = parseFloat(e.target.value);
            if (!Number.isNaN(v)) onChange(Math.min(max, Math.max(min, v)));
          }}
        />
        <span className="param-unit">{unit}</span>
      </div>
    </div>
    <input
      type="range"
      className="param-slider"
      value={value}
      min={min}
      max={max}
      step={step}
      onChange={(e) => onChange(parseFloat(e.target.value))}
    />
    {hint && <div className="param-hint">{hint}</div>}
  </div>
);

export const PlanningDashboard: React.FC<PlanningDashboardProps> = ({
  config,
  onChange,
  onSelectPreset,
  activePresetKey,
  onSaveSnapshot,
  hasSnapshot,
  selectedControlPointId,
  onSelectControlPoint,
  onShowControlPoints,
}) => {
  const [openSections, setOpenSections] = useState<Record<string, boolean>>({
    route: true,
    geometry: true,
    geology: false,
    tbm: false,
    utilities: false,
    buildings: false,
  });

  const toggleSection = (key: string) =>
    setOpenSections((prev) => ({ ...prev, [key]: !prev[key] }));

  const patch = (partial: Partial<TunnelConfig>) =>
    onChange({ ...config, ...partial });

  const handleSoilChange = (soilType: SoilType) => {
    const meta = SOIL_DATABASE[soilType];
    patch({
      soilType,
      soilHardness: meta.defaultHardness,
      geologicalSegments: createDefaultGeologicalSegments(config.tunnelLength, soilType),
    });
  };

  const addUtility = () => {
    const newUtil: UtilityItem = {
      id: `u_${Date.now()}`,
      name: `Utility Line #${config.utilities.length + 1}`,
      type: 'water',
      depth: 6,
      lateralOffset: 0,
      stationAlongTunnel: Math.round(config.tunnelLength * 0.4),
      diameter: 0.8,
      orientation: 'crossing',
      enabled: true,
    };
    patch({ utilities: [...config.utilities, newUtil] });
  };

  const updateUtility = (id: string, uPatch: Partial<UtilityItem>) => {
    patch({
      utilities: config.utilities.map((u) => (u.id === id ? { ...u, ...uPatch } : u)),
    });
  };

  const removeUtility = (id: string) => {
    patch({ utilities: config.utilities.filter((u) => u.id !== id) });
  };

  const addBuilding = () => {
    const newBldg: BuildingItem = {
      id: `b_${Date.now()}`,
      name: `Building #${config.buildings.length + 1}`,
      lateralOffset: 16,
      stationAlongTunnel: Math.round(config.tunnelLength * 0.5),
      width: 16,
      depth: 22,
      height: 24,
      foundationDepth: 8,
      enabled: true,
    };
    patch({ buildings: [...config.buildings, newBldg] });
  };

  const updateBuilding = (id: string, bPatch: Partial<BuildingItem>) => {
    patch({
      buildings: config.buildings.map((b) => (b.id === id ? { ...b, ...bPatch } : b)),
    });
  };

  const removeBuilding = (id: string) => {
    patch({ buildings: config.buildings.filter((b) => b.id !== id) });
  };

  return (
    <div className="planning-dashboard">
      {/* Scenario Presets & Snapshot */}
      <div className="preset-box">
        <label className="preset-label">Editable Scenario Preset</label>
        <select
          className="select-control"
          value={activePresetKey}
          onChange={(e) => onSelectPreset(e.target.value)}
        >
          {Object.entries(PRESETS).map(([key, p]) => (
            <option key={key} value={key}>
              {p.name}
            </option>
          ))}
        </select>
        <div className="preset-actions">
          <button className="btn-secondary btn-sm" onClick={onSaveSnapshot}>
            {hasSnapshot ? 'Update Saved Baseline' : 'Save Baseline for Compare'}
          </button>
        </div>
      </div>

      {/* Section 0: 3D Route Design, Terrain & Geological Profile */}
      <div className="acc-section">
        <button className="acc-header" onClick={() => toggleSection('route')}>
          <span className="acc-title">
            <GitBranch size={15} /> 3D Route, Terrain &amp; Geology
          </span>
          {openSections.route ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
        </button>
        {openSections.route && (
          <div className="acc-body">
            <RouteDesignSection
              config={config}
              onChange={onChange}
              selectedControlPointId={selectedControlPointId}
              onSelectControlPoint={onSelectControlPoint}
              onShowControlPoints={onShowControlPoints}
            />
          </div>
        )}
      </div>

      {/* Section 1: Tunnel Geometry & Alignment */}
      <div className="acc-section">
        <button className="acc-header" onClick={() => toggleSection('geometry')}>
          <span className="acc-title">
            <Compass size={15} /> Geometry &amp; Alignment
          </span>
          {openSections.geometry ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
        </button>
        {openSections.geometry && (
          <div className="acc-body">
            <ParamSlider
              label="Tunnel Length"
              value={config.tunnelLength}
              min={120}
              max={1500}
              step={10}
              unit="m"
              onChange={(v) => patch({ tunnelLength: v })}
            />
            <ParamSlider
              label="Proposed Tunnel Diameter (ID)"
              value={config.tunnelDiameter}
              min={4.5}
              max={12.0}
              step={0.1}
              unit="m"
              onChange={(v) => patch({ tunnelDiameter: v })}
            />
            <ParamSlider
              label="Tunnel Depth (Axis below ground)"
              value={config.tunnelDepth}
              min={6}
              max={60}
              step={0.5}
              unit="m"
              onChange={(v) => patch({ tunnelDepth: v })}
            />
            <div className="param-row">
              <div className="param-header">
                <span className="param-label">Parallel Tunnels</span>
                <div className="segmented">
                  {[1, 2, 3].map((n) => (
                    <button
                      key={n}
                      className={`seg-btn ${config.parallelTunnels === n ? 'active' : ''}`}
                      onClick={() => patch({ parallelTunnels: n })}
                    >
                      {n} {n === 1 ? 'Bore' : 'Bores'}
                    </button>
                  ))}
                </div>
              </div>
            </div>
            {config.parallelTunnels > 1 && (
              <ParamSlider
                label="Center-to-Center Bore Spacing"
                value={config.tunnelSpacing}
                min={8}
                max={35}
                step={0.5}
                unit="m"
                onChange={(v) => patch({ tunnelSpacing: v })}
              />
            )}
            <ParamSlider
              label="Min Cover Threshold (C/D)"
              value={config.minCoverRatioThreshold}
              min={1.0}
              max={2.5}
              step={0.1}
              unit="D"
              onChange={(v) => patch({ minCoverRatioThreshold: v })}
              hint="Configurable preliminary design check"
            />
          </div>
        )}
      </div>

      {/* Section 2: Geotechnical & Hydrogeological */}
      <div className="acc-section">
        <button className="acc-header" onClick={() => toggleSection('geology')}>
          <span className="acc-title">
            <Layers size={15} /> Ground &amp; Groundwater
          </span>
          {openSections.geology ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
        </button>
        {openSections.geology && (
          <div className="acc-body">
            <div className="param-row">
              <label className="param-label">Primary Soil / Rock Type</label>
              <select
                className="select-control"
                value={config.soilType}
                onChange={(e) => handleSoilChange(e.target.value as SoilType)}
              >
                {Object.entries(SOIL_DATABASE).map(([key, meta]) => (
                  <option key={key} value={key}>
                    {meta.label}
                  </option>
                ))}
              </select>
            </div>
            <ParamSlider
              label="Soil Hardness / Ground Strength"
              value={config.soilHardness}
              min={10}
              max={100}
              step={1}
              unit="/100"
              onChange={(v) => patch({ soilHardness: v })}
              hint={
                config.soilHardness < 35
                  ? 'Soft / Weak Ground'
                  : config.soilHardness < 65
                    ? 'Medium / Transitional'
                    : 'Stiff / Competent Rock'
              }
            />
            <ParamSlider
              label="Groundwater Table Depth"
              value={config.groundwaterDepth}
              min={0}
              max={55}
              step={0.5}
              unit="m"
              onChange={(v) => {
                const head = Math.max(0, config.tunnelDepth - v);
                patch({
                  groundwaterDepth: v,
                  groundwaterPressure: Math.round(head * 9.81),
                });
              }}
            />
            <ParamSlider
              label="Groundwater Pressure (Simulated)"
              value={config.groundwaterPressure}
              min={0}
              max={600}
              step={5}
              unit="kPa"
              onChange={(v) => patch({ groundwaterPressure: v })}
              hint="Auto-estimated from head; manually overridable"
            />
          </div>
        )}
      </div>

      {/* Section 3: TBM & Lining Design */}
      <div className="acc-section">
        <button className="acc-header" onClick={() => toggleSection('tbm')}>
          <span className="acc-title">
            <Gauge size={15} /> TBM &amp; Lining Parameters
          </span>
          {openSections.tbm ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
        </button>
        {openSections.tbm && (
          <div className="acc-body">
            <ParamSlider
              label="Proposed Excavation Speed"
              value={config.excavationSpeed}
              min={2}
              max={38}
              step={0.5}
              unit="m/day"
              onChange={(v) => patch({ excavationSpeed: v })}
            />
            <ParamSlider
              label="TBM Cutter Head RPM"
              value={config.cutterHeadRpm}
              min={0.5}
              max={6.0}
              step={0.1}
              unit="RPM"
              onChange={(v) => patch({ cutterHeadRpm: v })}
            />
            <ParamSlider
              label="Tunnel Lining Thickness"
              value={config.liningThickness}
              min={150}
              max={600}
              step={10}
              unit="mm"
              onChange={(v) => patch({ liningThickness: v })}
            />
            <ParamSlider
              label="Surface Settlement Tolerance"
              value={config.settlementTolerance}
              min={5}
              max={50}
              step={1}
              unit="mm"
              onChange={(v) => patch({ settlementTolerance: v })}
            />
          </div>
        )}
      </div>

      {/* Section 4: Underground Utilities */}
      <div className="acc-section">
        <button className="acc-header" onClick={() => toggleSection('utilities')}>
          <span className="acc-title">
            <Wrench size={15} /> Underground Utilities ({config.utilities.filter((u) => u.enabled).length})
          </span>
          {openSections.utilities ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
        </button>
        {openSections.utilities && (
          <div className="acc-body">
            {config.utilities.map((u) => (
              <div key={u.id} className={`sub-card ${!u.enabled ? 'disabled' : ''}`}>
                <div className="sub-card-top">
                  <label className="toggle-label">
                    <input
                      type="checkbox"
                      checked={u.enabled}
                      onChange={(e) => updateUtility(u.id, { enabled: e.target.checked })}
                    />
                    <input
                      type="text"
                      className="inline-name-input"
                      value={u.name}
                      onChange={(e) => updateUtility(u.id, { name: e.target.value })}
                    />
                  </label>
                  <button
                    className="icon-btn danger"
                    onClick={() => removeUtility(u.id)}
                    title="Remove utility"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
                <div className="mini-grid">
                  <div>
                    <span className="mini-lbl">Type</span>
                    <select
                      className="mini-select"
                      value={u.type}
                      onChange={(e) =>
                        updateUtility(u.id, { type: e.target.value as UtilityType })
                      }
                    >
                      <option value="water">Water</option>
                      <option value="gas">Gas</option>
                      <option value="power">Power</option>
                      <option value="fiber">Fiber</option>
                      <option value="sewer">Sewer</option>
                    </select>
                  </div>
                  <div>
                    <span className="mini-lbl">Orientation</span>
                    <select
                      className="mini-select"
                      value={u.orientation}
                      onChange={(e) =>
                        updateUtility(u.id, {
                          orientation: e.target.value as 'crossing' | 'parallel',
                        })
                      }
                    >
                      <option value="crossing">Crossing</option>
                      <option value="parallel">Parallel</option>
                    </select>
                  </div>
                  <div>
                    <span className="mini-lbl">Depth (m)</span>
                    <input
                      type="number"
                      className="mini-num"
                      value={u.depth}
                      min={1}
                      max={45}
                      step={0.5}
                      onChange={(e) =>
                        updateUtility(u.id, { depth: parseFloat(e.target.value) || 1 })
                      }
                    />
                  </div>
                  <div>
                    <span className="mini-lbl">
                      {u.orientation === 'crossing' ? 'Station (m)' : 'Offset (m)'}
                    </span>
                    <input
                      type="number"
                      className="mini-num"
                      value={
                        u.orientation === 'crossing'
                          ? u.stationAlongTunnel
                          : u.lateralOffset
                      }
                      step={5}
                      onChange={(e) => {
                        const val = parseFloat(e.target.value) || 0;
                        updateUtility(
                          u.id,
                          u.orientation === 'crossing'
                            ? { stationAlongTunnel: val }
                            : { lateralOffset: val },
                        );
                      }}
                    />
                  </div>
                </div>
              </div>
            ))}
            <button className="btn-secondary btn-sm full-w" onClick={addUtility}>
              <Plus size={13} /> Add Underground Utility
            </button>
          </div>
        )}
      </div>

      {/* Section 5: Nearby Buildings & Infrastructure */}
      <div className="acc-section">
        <button className="acc-header" onClick={() => toggleSection('buildings')}>
          <span className="acc-title">
            <Building2 size={15} /> Nearby Buildings ({config.buildings.filter((b) => b.enabled).length})
          </span>
          {openSections.buildings ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
        </button>
        {openSections.buildings && (
          <div className="acc-body">
            {config.buildings.map((b) => (
              <div key={b.id} className={`sub-card ${!b.enabled ? 'disabled' : ''}`}>
                <div className="sub-card-top">
                  <label className="toggle-label">
                    <input
                      type="checkbox"
                      checked={b.enabled}
                      onChange={(e) => updateBuilding(b.id, { enabled: e.target.checked })}
                    />
                    <input
                      type="text"
                      className="inline-name-input"
                      value={b.name}
                      onChange={(e) => updateBuilding(b.id, { name: e.target.value })}
                    />
                  </label>
                  <button
                    className="icon-btn danger"
                    onClick={() => removeBuilding(b.id)}
                    title="Remove building"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
                <div className="mini-grid">
                  <div>
                    <span className="mini-lbl">Station (m)</span>
                    <input
                      type="number"
                      className="mini-num"
                      value={b.stationAlongTunnel}
                      step={10}
                      onChange={(e) =>
                        updateBuilding(b.id, {
                          stationAlongTunnel: parseFloat(e.target.value) || 0,
                        })
                      }
                    />
                  </div>
                  <div>
                    <span className="mini-lbl">Lateral (m)</span>
                    <input
                      type="number"
                      className="mini-num"
                      value={b.lateralOffset}
                      step={1}
                      onChange={(e) =>
                        updateBuilding(b.id, {
                          lateralOffset: parseFloat(e.target.value) || 0,
                        })
                      }
                    />
                  </div>
                  <div>
                    <span className="mini-lbl">Height (m)</span>
                    <input
                      type="number"
                      className="mini-num"
                      value={b.height}
                      min={4}
                      max={80}
                      step={2}
                      onChange={(e) =>
                        updateBuilding(b.id, { height: parseFloat(e.target.value) || 10 })
                      }
                    />
                  </div>
                  <div>
                    <span className="mini-lbl">Piles (m)</span>
                    <input
                      type="number"
                      className="mini-num"
                      value={b.foundationDepth}
                      min={2}
                      max={35}
                      step={1}
                      onChange={(e) =>
                        updateBuilding(b.id, {
                          foundationDepth: parseFloat(e.target.value) || 4,
                        })
                      }
                    />
                  </div>
                </div>
              </div>
            ))}
            <button className="btn-secondary btn-sm full-w" onClick={addBuilding}>
              <Plus size={13} /> Add Nearby Building
            </button>
          </div>
        )}
      </div>

      <div className="disclaimer-box">
        <Droplets size={13} />
        <span>
          Preliminary planning prototype: geometric quantities are exact; risk scores &amp;
          recommendations are illustrative heuristics, not certified engineering design.
        </span>
      </div>
    </div>
  );
};
