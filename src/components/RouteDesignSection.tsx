import React from 'react';
import {
  Crosshair,
  GitBranch,
  Mountain,
  Plus,
  RefreshCw,
  Shuffle,
  Trash2,
} from 'lucide-react';
import type {
  GeologicalSegment,
  RouteConfig,
  RouteControlPoint,
  RouteType,
  SoilType,
  TerrainConfig,
  TerrainPreset,
  TunnelConfig,
} from '../types/tunnel';
import { SOIL_DATABASE } from '../engine/geologicalLayers';
import { TERRAIN_PRESETS } from '../engine/terrainGenerator';
import { buildControlPoints } from '../engine/tunnelAlignment';

interface RouteDesignSectionProps {
  config: TunnelConfig;
  onChange: (next: TunnelConfig) => void;
  selectedControlPointId: string | null;
  onSelectControlPoint: (id: string | null) => void;
  onShowControlPoints: () => void;
}

const ROUTE_TYPE_LABELS: Record<RouteType, string> = {
  straight: 'A. Straight Tunnel',
  horizontal_curve: 'B. Horizontal Curved Tunnel',
  vertical_gradient: 'C. Vertical Gradient Tunnel',
  s_curve: 'D. S-Curve Tunnel',
  combined_3d: 'E. Combined 3D Horizontal + Vertical',
  mountain_terrain: 'F. Mountain / Hilly Terrain Tunnel',
  twin_alignment: 'G. Twin Tunnel Alignment',
  branching_network: 'H. Branching Tunnel Network',
};

export const RouteDesignSection: React.FC<RouteDesignSectionProps> = ({
  config,
  onChange,
  selectedControlPointId,
  onSelectControlPoint,
  onShowControlPoints,
}) => {
  const { route, terrain } = config;

  const patchRoute = (p: Partial<RouteConfig>) =>
    onChange({
      ...config,
      route: { ...route, ...p, customControlPoints: null },
    });

  const patchTerrain = (p: Partial<TerrainConfig>) =>
    onChange({
      ...config,
      terrain: { ...terrain, ...p },
    });

  const handleTerrainPreset = (preset: TerrainPreset) => {
    const meta = TERRAIN_PRESETS[preset];
    patchTerrain({
      preset,
      baseElevation: meta.baseElevation,
      hillHeight: meta.hillHeight,
      hillCount: meta.hillCount,
      hillWidth: meta.hillWidth,
      mountainSpacing: meta.mountainSpacing,
      slopeIntensity: meta.slopeIntensity,
      roughness: meta.roughness,
      noiseIntensity: meta.noiseIntensity,
    });
  };

  const handleRouteTypeChange = (routeType: RouteType) => {
    const updates: Partial<TunnelConfig> = {
      route: { ...route, routeType, customControlPoints: null },
    };
    if (routeType === 'twin_alignment' && config.parallelTunnels < 2) {
      updates.parallelTunnels = 2;
    }
    if (routeType === 'mountain_terrain') {
      const m = TERRAIN_PRESETS.mountainous;
      updates.route = {
        ...route,
        routeType,
        terrainFollowing: true,
        customControlPoints: null,
      };
      updates.terrain = {
        ...terrain,
        preset: 'mountainous',
        baseElevation: m.baseElevation,
        hillHeight: m.hillHeight,
        hillCount: m.hillCount,
        hillWidth: m.hillWidth,
        mountainSpacing: m.mountainSpacing,
        slopeIntensity: m.slopeIntensity,
        roughness: m.roughness,
        noiseIntensity: m.noiseIntensity,
      };
    }
    onChange({ ...config, ...updates });
  };

  const handleGenerateRoute = () => {
    // Regenerate clean parametric route & terrain
    onChange({
      ...config,
      route: { ...route, customControlPoints: null },
    });
  };

  const handleResetRoute = () => {
    onChange({
      ...config,
      route: {
        ...route,
        routeType: 'straight',
        curveRadius: 220,
        turningAngleDeg: 35,
        verticalGradientPct: 0,
        customControlPoints: null,
      },
    });
  };

  const handleRandomizeTerrain = () => {
    patchTerrain({
      seed: Math.floor(Math.random() * 1000) + 1,
      hillHeight: Math.round(6 + Math.random() * 28),
      roughness: Number((0.4 + Math.random() * 1.1).toFixed(2)),
    });
  };

  // Interactive Control Point Editing
  const activePoints: RouteControlPoint[] =
    route.customControlPoints ?? buildControlPoints(config);

  const enablePointEditing = () => {
    if (!route.customControlPoints) {
      onChange({
        ...config,
        route: { ...route, customControlPoints: buildControlPoints(config) },
      });
    }
    onShowControlPoints();
  };

  const updateControlPoint = (id: string, p: Partial<RouteControlPoint>) => {
    const nextPts = activePoints.map((cp) => (cp.id === id ? { ...cp, ...p } : cp));
    onChange({
      ...config,
      route: { ...route, customControlPoints: nextPts },
    });
  };

  const addControlPoint = () => {
    const last = activePoints[activePoints.length - 1] || { x: 0, y: -16, z: 0 };
    const newCp: RouteControlPoint = {
      id: `cp_${Date.now()}`,
      x: last.x,
      y: last.y,
      z: last.z + 60,
    };
    const nextPts = [...activePoints, newCp];
    onChange({
      ...config,
      route: { ...route, customControlPoints: nextPts },
    });
    onSelectControlPoint(newCp.id);
    onShowControlPoints();
  };

  const deleteControlPoint = (id: string) => {
    if (activePoints.length <= 2) return;
    const nextPts = activePoints.filter((cp) => cp.id !== id);
    onChange({
      ...config,
      route: { ...route, customControlPoints: nextPts },
    });
    if (selectedControlPointId === id) onSelectControlPoint(null);
  };

  const selectedCP = activePoints.find((cp) => cp.id === selectedControlPointId) || null;

  // Geological Segments along Route
  const updateGeoSegment = (id: string, gPatch: Partial<GeologicalSegment>) => {
    onChange({
      ...config,
      geologicalSegments: config.geologicalSegments.map((s) =>
        s.id === id ? { ...s, ...gPatch } : s,
      ),
    });
  };

  const addGeoSegment = () => {
    const last = config.geologicalSegments[config.geologicalSegments.length - 1];
    const startM = last ? Math.min(config.tunnelLength - 20, last.endM) : 0;
    const newSeg: GeologicalSegment = {
      id: `g_${Date.now()}`,
      startM,
      endM: config.tunnelLength,
      soilType: 'weathered_rock',
      hardness: 62,
    };
    onChange({
      ...config,
      geologicalSegments: [...config.geologicalSegments, newSeg],
    });
  };

  const removeGeoSegment = (id: string) => {
    if (config.geologicalSegments.length <= 1) return;
    onChange({
      ...config,
      geologicalSegments: config.geologicalSegments.filter((s) => s.id !== id),
    });
  };

  return (
    <div className="route-design-box">
      {/* Route Type */}
      <div className="param-row">
        <label className="param-label">
          <GitBranch size={12} style={{ marginRight: 5 }} />
          3D Route Type
        </label>
        <select
          className="select-control"
          value={route.routeType}
          onChange={(e) => handleRouteTypeChange(e.target.value as RouteType)}
        >
          {Object.entries(ROUTE_TYPE_LABELS).map(([k, lbl]) => (
            <option key={k} value={k}>
              {lbl}
            </option>
          ))}
        </select>
      </div>

      {/* Horizontal Curve Controls */}
      {(route.routeType === 'horizontal_curve' ||
        route.routeType === 's_curve' ||
        route.routeType === 'combined_3d' ||
        route.routeType === 'branching_network') && (
        <div className="mini-grid">
          <div>
            <span className="mini-lbl">Curve Radius (m)</span>
            <input
              type="number"
              className="mini-num"
              value={route.curveRadius}
              min={50}
              max={1000}
              step={10}
              onChange={(e) => patchRoute({ curveRadius: parseFloat(e.target.value) || 150 })}
            />
          </div>
          <div>
            <span className="mini-lbl">Turn Angle (°)</span>
            <input
              type="number"
              className="mini-num"
              value={route.turningAngleDeg}
              min={5}
              max={120}
              step={5}
              onChange={(e) => patchRoute({ turningAngleDeg: parseFloat(e.target.value) || 30 })}
            />
          </div>
          <div>
            <span className="mini-lbl">Turn Direction</span>
            <select
              className="mini-select"
              value={route.turnDirection}
              onChange={(e) =>
                patchRoute({ turnDirection: e.target.value as 'left' | 'right' })
              }
            >
              <option value="right">Right</option>
              <option value="left">Left</option>
            </select>
          </div>
          {route.routeType === 's_curve' ? (
            <div>
              <span className="mini-lbl">2nd Turn Angle (°)</span>
              <input
                type="number"
                className="mini-num"
                value={route.secondTurningAngleDeg}
                min={5}
                max={120}
                step={5}
                onChange={(e) =>
                  patchRoute({ secondTurningAngleDeg: parseFloat(e.target.value) || 30 })
                }
              />
            </div>
          ) : route.routeType === 'branching_network' ? (
            <div>
              <span className="mini-lbl">Branch Angle (°)</span>
              <input
                type="number"
                className="mini-num"
                value={route.branchAngleDeg}
                min={10}
                max={75}
                step={5}
                onChange={(e) =>
                  patchRoute({ branchAngleDeg: parseFloat(e.target.value) || 28 })
                }
              />
            </div>
          ) : (
            <div>
              <span className="mini-lbl">Curve Segments</span>
              <select
                className="mini-select"
                value={route.curveSegments}
                onChange={(e) =>
                  patchRoute({ curveSegments: parseInt(e.target.value, 10) || 1 })
                }
              >
                <option value={1}>1 Curve</option>
                <option value={2}>2 Curves</option>
              </select>
            </div>
          )}
        </div>
      )}

      {/* Vertical Gradient Controls */}
      {(route.routeType === 'vertical_gradient' ||
        route.routeType === 'combined_3d') && (
        <div className="mini-grid">
          <div>
            <span className="mini-lbl">Vert. Gradient (%)</span>
            <input
              type="number"
              className="mini-num"
              value={route.verticalGradientPct}
              min={-8}
              max={8}
              step={0.25}
              onChange={(e) =>
                patchRoute({ verticalGradientPct: parseFloat(e.target.value) || 0 })
              }
            />
          </div>
          <div>
            <span className="mini-lbl">Start Elevation (m)</span>
            <input
              type="number"
              className="mini-num"
              value={route.startElevation}
              min={-60}
              max={10}
              step={1}
              onChange={(e) =>
                patchRoute({ startElevation: parseFloat(e.target.value) || -16 })
              }
            />
          </div>
        </div>
      )}

      {/* Mountain-Following Alignment Mode */}
      <div className="sub-card">
        <div className="sub-card-top">
          <label className="toggle-label">
            <input
              type="checkbox"
              checked={route.terrainFollowing || route.routeType === 'mountain_terrain'}
              onChange={(e) => patchRoute({ terrainFollowing: e.target.checked })}
            />
            <span className="param-label" style={{ fontWeight: 700, color: '#38bdf8' }}>
              Mountain-Following Alignment
            </span>
          </label>
        </div>
        {(route.terrainFollowing || route.routeType === 'mountain_terrain') && (
          <div className="mini-grid">
            <div>
              <span className="mini-lbl">Pref. Cover (m)</span>
              <input
                type="number"
                className="mini-num"
                value={route.preferredGroundCoverM}
                min={3}
                max={45}
                step={1}
                onChange={(e) =>
                  patchRoute({ preferredGroundCoverM: parseFloat(e.target.value) || 10 })
                }
              />
            </div>
            <div>
              <span className="mini-lbl">Min Cover (m)</span>
              <input
                type="number"
                className="mini-num"
                value={route.minGroundCoverM}
                min={2}
                max={35}
                step={1}
                onChange={(e) =>
                  patchRoute({ minGroundCoverM: parseFloat(e.target.value) || 6 })
                }
              />
            </div>
            <div>
              <span className="mini-lbl">Max Gradient (%)</span>
              <input
                type="number"
                className="mini-num"
                value={route.maxGradientThresholdPct}
                min={1}
                max={12}
                step={0.5}
                onChange={(e) =>
                  patchRoute({ maxGradientThresholdPct: parseFloat(e.target.value) || 4.5 })
                }
              />
            </div>
            <div>
              <span className="mini-lbl">Smoothing (0–1)</span>
              <input
                type="number"
                className="mini-num"
                value={route.verticalSmoothing}
                min={0}
                max={1}
                step={0.1}
                onChange={(e) =>
                  patchRoute({ verticalSmoothing: parseFloat(e.target.value) || 0.5 })
                }
              />
            </div>
            <div>
              <span className="mini-lbl">Elev Offset (m)</span>
              <input
                type="number"
                className="mini-num"
                value={route.elevationOffsetM}
                min={-30}
                max={20}
                step={1}
                onChange={(e) =>
                  patchRoute({ elevationOffsetM: parseFloat(e.target.value) || 0 })
                }
              />
            </div>
          </div>
        )}
      </div>

      {/* Action Buttons */}
      <div className="route-btn-row">
        <button className="btn-primary btn-sm" onClick={handleGenerateRoute}>
          <RefreshCw size={12} /> Generate Route
        </button>
        <button className="btn-secondary btn-sm" onClick={handleResetRoute}>
          Reset Route
        </button>
      </div>

      {/* Terrain Configuration */}
      <div className="sub-divider">
        <Mountain size={12} /> Procedural Terrain Surface
      </div>
      <div className="param-row">
        <select
          className="select-control"
          value={terrain.preset}
          onChange={(e) => handleTerrainPreset(e.target.value as TerrainPreset)}
        >
          {Object.entries(TERRAIN_PRESETS).map(([k, p]) => (
            <option key={k} value={k}>
              {p.label}
            </option>
          ))}
        </select>
      </div>
      <div className="mini-grid">
        <div>
          <span className="mini-lbl">Hill Height (m)</span>
          <input
            type="number"
            className="mini-num"
            value={terrain.hillHeight}
            min={0}
            max={80}
            step={2}
            onChange={(e) =>
              patchTerrain({ hillHeight: parseFloat(e.target.value) || 0 })
            }
          />
        </div>
        <div>
          <span className="mini-lbl">Hill Count</span>
          <input
            type="number"
            className="mini-num"
            value={terrain.hillCount}
            min={1}
            max={12}
            step={1}
            onChange={(e) =>
              patchTerrain({ hillCount: parseInt(e.target.value, 10) || 1 })
            }
          />
        </div>
        <div>
          <span className="mini-lbl">Hill Width (m)</span>
          <input
            type="number"
            className="mini-num"
            value={terrain.hillWidth}
            min={20}
            max={160}
            step={5}
            onChange={(e) =>
              patchTerrain({ hillWidth: parseFloat(e.target.value) || 60 })
            }
          />
        </div>
        <div>
          <span className="mini-lbl">Peak Spacing (m)</span>
          <input
            type="number"
            className="mini-num"
            value={terrain.mountainSpacing}
            min={40}
            max={250}
            step={10}
            onChange={(e) =>
              patchTerrain({ mountainSpacing: parseFloat(e.target.value) || 100 })
            }
          />
        </div>
        <div>
          <span className="mini-lbl">Slope Intensity</span>
          <input
            type="number"
            className="mini-num"
            value={terrain.slopeIntensity}
            min={-1}
            max={1}
            step={0.1}
            onChange={(e) =>
              patchTerrain({ slopeIntensity: parseFloat(e.target.value) || 0 })
            }
          />
        </div>
        <div>
          <span className="mini-lbl">Base Elev (m)</span>
          <input
            type="number"
            className="mini-num"
            value={terrain.baseElevation}
            min={-15}
            max={35}
            step={1}
            onChange={(e) =>
              patchTerrain({ baseElevation: parseFloat(e.target.value) || 0 })
            }
          />
        </div>
        <div>
          <span className="mini-lbl">Roughness</span>
          <input
            type="number"
            className="mini-num"
            value={terrain.roughness}
            min={0.1}
            max={2.0}
            step={0.1}
            onChange={(e) =>
              patchTerrain({ roughness: parseFloat(e.target.value) || 0.5 })
            }
          />
        </div>
        <div>
          <span className="mini-lbl">Noise Intensity</span>
          <input
            type="number"
            className="mini-num"
            value={terrain.noiseIntensity}
            min={0}
            max={2.0}
            step={0.1}
            onChange={(e) =>
              patchTerrain({ noiseIntensity: parseFloat(e.target.value) || 0 })
            }
          />
        </div>
        <div>
          <span className="mini-lbl">Terrain Width (m)</span>
          <input
            type="number"
            className="mini-num"
            value={terrain.terrainWidth}
            min={80}
            max={500}
            step={10}
            onChange={(e) =>
              patchTerrain({ terrainWidth: parseFloat(e.target.value) || 180 })
            }
          />
        </div>
        <div>
          <span className="mini-lbl">Resolution (grid)</span>
          <input
            type="number"
            className="mini-num"
            value={terrain.terrainResolution}
            min={24}
            max={128}
            step={8}
            onChange={(e) =>
              patchTerrain({ terrainResolution: parseInt(e.target.value, 10) || 64 })
            }
          />
        </div>
      </div>
      <div className="route-btn-row">
        <button
          className="btn-primary btn-sm"
          onClick={() => patchTerrain({ seed: terrain.seed })}
        >
          <RefreshCw size={12} /> Generate Terrain
        </button>
        <button className="btn-secondary btn-sm" onClick={handleRandomizeTerrain}>
          <Shuffle size={12} /> Randomize Terrain
        </button>
      </div>

      {/* Geological Segments Along Route */}
      <div className="sub-divider">Geological Formations Along Route</div>
      {config.geologicalSegments.map((seg) => (
        <div key={seg.id} className="sub-card">
          <div className="sub-card-top">
            <select
              className="mini-select"
              value={seg.soilType}
              onChange={(e) => {
                const st = e.target.value as SoilType;
                updateGeoSegment(seg.id, {
                  soilType: st,
                  hardness: SOIL_DATABASE[st].defaultHardness,
                });
              }}
            >
              {Object.entries(SOIL_DATABASE).map(([k, m]) => (
                <option key={k} value={k}>
                  {m.label}
                </option>
              ))}
            </select>
            <button
              className="icon-btn danger"
              onClick={() => removeGeoSegment(seg.id)}
              title="Remove zone"
            >
              <Trash2 size={12} />
            </button>
          </div>
          <div className="mini-grid">
            <div>
              <span className="mini-lbl">Start (m)</span>
              <input
                type="number"
                className="mini-num"
                value={seg.startM}
                min={0}
                max={config.tunnelLength}
                step={10}
                onChange={(e) =>
                  updateGeoSegment(seg.id, { startM: parseFloat(e.target.value) || 0 })
                }
              />
            </div>
            <div>
              <span className="mini-lbl">End (m)</span>
              <input
                type="number"
                className="mini-num"
                value={seg.endM}
                min={0}
                max={config.tunnelLength}
                step={10}
                onChange={(e) =>
                  updateGeoSegment(seg.id, { endM: parseFloat(e.target.value) || 100 })
                }
              />
            </div>
          </div>
        </div>
      ))}
      <button className="btn-secondary btn-sm full-w" onClick={addGeoSegment}>
        <Plus size={12} /> Add Geological Zone
      </button>

      {/* Interactive 3D Control Point Editor */}
      <div className="sub-divider">
        <Crosshair size={12} /> Interactive 3D Control Points
      </div>
      <div className="route-btn-row">
        <button className="btn-secondary btn-sm" onClick={enablePointEditing}>
          Edit Control Points
        </button>
        <button className="btn-secondary btn-sm" onClick={addControlPoint}>
          <Plus size={12} /> Add Point
        </button>
      </div>
      {selectedCP && (
        <div className="sub-card">
          <div className="sub-card-top">
            <span className="param-label">Selected: {selectedCP.id}</span>
            <button
              className="icon-btn danger"
              onClick={() => deleteControlPoint(selectedCP.id)}
              title="Delete control point"
            >
              <Trash2 size={12} />
            </button>
          </div>
          <div className="mini-grid">
            <div>
              <span className="mini-lbl">Lateral X (m)</span>
              <input
                type="number"
                className="mini-num"
                value={selectedCP.x}
                step={2}
                onChange={(e) =>
                  updateControlPoint(selectedCP.id, { x: parseFloat(e.target.value) || 0 })
                }
              />
            </div>
            <div>
              <span className="mini-lbl">Elev Y (m)</span>
              <input
                type="number"
                className="mini-num"
                value={selectedCP.y}
                step={1}
                onChange={(e) =>
                  updateControlPoint(selectedCP.id, { y: parseFloat(e.target.value) || -16 })
                }
              />
            </div>
            <div>
              <span className="mini-lbl">Station Z (m)</span>
              <input
                type="number"
                className="mini-num"
                value={selectedCP.z}
                step={5}
                onChange={(e) =>
                  updateControlPoint(selectedCP.id, { z: parseFloat(e.target.value) || 0 })
                }
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
