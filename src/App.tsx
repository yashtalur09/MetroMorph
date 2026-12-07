import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowLeftRight,
  ClipboardCheck,
  HardHat,
  PanelLeftClose,
  PanelLeftOpen,
  Play,
} from 'lucide-react';
import type {
  SimulationState,
  TunnelConfig,
  VisibilityLayers,
} from './types/tunnel';
import {
  PRESETS,
  SOIL_DATABASE,
  calculatePlanningMetrics,
  computeDerivedGeometry,
  detectRisks,
  generateRecommendations,
  getGeologyAlongAlignment,
} from './engine/engineeringModel';
import { computeRouteMetrics } from './engine/routeMetrics';
import { TunnelViewport3D } from './components/TunnelViewport3D';
import { PlanningDashboard } from './components/PlanningDashboard';
import { MetricsAndRecommendations } from './components/MetricsAndRecommendations';
import { SimulationPanel } from './components/SimulationPanel';
import './App.css';

function createInitialSimState(config: TunnelConfig): SimulationState {
  const geo = getGeologyAlongAlignment(config, 0);
  const geom = computeDerivedGeometry(config);
  return {
    status: 'idle',
    elapsedDays: 0,
    distanceExcavated: 0,
    speedMultiplier: 5,
    installedRings: 0,
    excavatedVolume: 0,
    currentRate: config.excavationSpeed,
    currentThrustMN: Math.round((geom.excavationDiameter * 3.8 + geo.localHardness * 0.22) * 10) / 10,
    currentSettlementMm: geom.estimatedSettlementMm,
    currentLayerName: geo.layerName,
    activeUtilityWarning: null,
    history: [],
  };
}

export function App() {
  const [activePresetKey, setActivePresetKey] = useState<string>('urban_soft_clay');
  const [config, setConfig] = useState<TunnelConfig>(() =>
    structuredClone(PRESETS.urban_soft_clay),
  );
  const [baselineSnapshot, setBaselineSnapshot] = useState<TunnelConfig | null>(null);
  const [workspaceTab, setWorkspaceTab] = useState<'planning' | 'simulation'>('planning');
  const [sidebarWidth, setSidebarWidth] = useState<number>(340);
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(false);
  const [sidebarSide, setSidebarSide] = useState<'left' | 'right'>('left');
  const [selectedControlPointId, setSelectedControlPointId] = useState<string | null>(null);
  const [visibility, setVisibility] = useState<VisibilityLayers>({
    terrainSurface: true,
    geologicalLayers: true,
    tunnelAlignment: true,
    excavatedTunnel: true,
    tbm: true,
    utilities: true,
    buildings: true,
    waterTable: true,
    controlPoints: false,
    riskZones: true,
  });
  const isResizingRef = useRef<boolean>(false);
  const [simState, setSimState] = useState<SimulationState>(() =>
    createInitialSimState(PRESETS.urban_soft_clay),
  );

  const toggleVisibility = (key: keyof VisibilityLayers) =>
    setVisibility((prev) => ({ ...prev, [key]: !prev[key] }));

  // Drag-resize handler for adjustable planning panel
  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (!isResizingRef.current) return;
      const nextWidth =
        sidebarSide === 'left' ? e.clientX : window.innerWidth - e.clientX;
      setSidebarWidth(Math.min(620, Math.max(240, nextWidth)));
    };
    const handleMouseUp = () => {
      isResizingRef.current = false;
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
    };
    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [sidebarSide]);

  const startResize = () => {
    isResizingRef.current = true;
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';
  };

  const metrics = useMemo(() => calculatePlanningMetrics(config), [config]);
  const routeMetrics = useMemo(() => computeRouteMetrics(config), [config]);
  const recommendations = useMemo(() => generateRecommendations(config), [config]);
  const risks = useMemo(() => detectRisks(config), [config]);

  const handleSelectPreset = (key: string) => {
    const preset = PRESETS[key];
    if (!preset) return;
    const cloned = structuredClone(preset);
    setActivePresetKey(key);
    setConfig(cloned);
    setSimState(createInitialSimState(cloned));
  };

  const handleApplyPatch = (patch: Partial<TunnelConfig>) => {
    handleConfigChange({ ...config, ...patch });
  };

  const handleConfigChange = (next: TunnelConfig) => {
    const routeChanged =
      next.route.routeType !== config.route.routeType ||
      next.route.curveRadius !== config.route.curveRadius ||
      next.route.turningAngleDeg !== config.route.turningAngleDeg ||
      next.route.secondCurveRadius !== config.route.secondCurveRadius ||
      next.route.secondTurningAngleDeg !== config.route.secondTurningAngleDeg ||
      next.route.turnDirection !== config.route.turnDirection ||
      next.route.verticalGradientPct !== config.route.verticalGradientPct ||
      next.route.startElevation !== config.route.startElevation ||
      next.route.terrainFollowing !== config.route.terrainFollowing ||
      next.route.preferredGroundCoverM !== config.route.preferredGroundCoverM ||
      next.route.elevationOffsetM !== config.route.elevationOffsetM ||
      next.route.customControlPoints !== config.route.customControlPoints ||
      next.tunnelLength !== config.tunnelLength;

    if (routeChanged && simState.status === 'running') {
      setSimState((prev) => ({ ...prev, status: 'paused' }));
    }
    setConfig(next);
  };

  const advanceSimulation = useCallback(
    (dtDays: number) => {
      setSimState((prev) => {
        const targetLen = routeMetrics.total3DLengthM;
        if (prev.distanceExcavated >= targetLen) {
          return { ...prev, status: 'completed' };
        }

        const geo = getGeologyAlongAlignment(config, prev.distanceExcavated);
        const geom = computeDerivedGeometry(config);
        const soil = SOIL_DATABASE[geo.soilType];

        // Effective advance rate responds to live config speed + fault/hardness + RPM
        const rpmFactor = Math.min(1.25, Math.max(0.65, config.cutterHeadRpm / 2.2));
        const faultFactor = geo.isFaultZone ? 0.62 : 1.0;
        const effectiveRate = Number(
          (config.excavationSpeed * rpmFactor * faultFactor).toFixed(1),
        );

        const nextDist = Math.min(
          targetLen,
          prev.distanceExcavated + effectiveRate * dtDays,
        );
        const nextDays = prev.elapsedDays + dtDays;
        const ringLength = 1.5;
        const boreLag = config.parallelTunnels > 1 ? Math.min(30, targetLen * 0.12) : 0;
        const totalBoreAdvance =
          nextDist +
          (config.parallelTunnels > 1
            ? Math.max(0, nextDist - boreLag) * (config.parallelTunnels - 1)
            : 0);

        const installedRings = Math.floor(totalBoreAdvance / ringLength);
        const crossSection = Math.PI * Math.pow(geom.excavationDiameter / 2, 2);
        const excavatedVolume = totalBoreAdvance * crossSection * soil.bulkingFactor;

        const currentThrustMN = Number(
          (
            geom.excavationDiameter * 3.6 +
            geo.localHardness * 0.25 +
            config.groundwaterPressure * 0.018
          ).toFixed(1),
        );
        const currentSettlementMm = Number(
          (geom.estimatedSettlementMm * (geo.settlementMultiplier / 1.1)).toFixed(1),
        );

        // Check utility proximity within 25 m of TBM face
        let activeUtilityWarning: string | null = null;
        for (const u of config.utilities) {
          if (!u.enabled) continue;
          const distAlong = Math.abs(nextDist - u.stationAlongTunnel);
          if (u.orientation === 'crossing' && distAlong < 22) {
            const vertClear =
              Math.abs(u.depth - config.tunnelDepth) -
              geom.excavationDiameter / 2 -
              u.diameter / 2;
            if (vertClear < 3.0) {
              activeUtilityWarning = `Lead TBM passing ${u.name} (clear: ${vertClear.toFixed(2)} m) at station ${u.stationAlongTunnel} m`;
              break;
            }
          }
        }

        const progressPct = (nextDist / Math.max(1, targetLen)) * 100;
        const shouldRecord =
          prev.history.length === 0 ||
          nextDays - prev.history[prev.history.length - 1].timeDays >= 0.4 ||
          nextDist >= targetLen;

        const nextHistory = shouldRecord
          ? [
              ...prev.history.slice(-120),
              {
                timeDays: Number(nextDays.toFixed(2)),
                distanceM: Number(nextDist.toFixed(1)),
                progressPct: Number(progressPct.toFixed(1)),
                excavatedVolumeM3: Math.round(excavatedVolume),
                rateMPerDay: effectiveRate,
                settlementMm: currentSettlementMm,
                thrustMN: currentThrustMN,
                soilLabel: geo.layerName,
              },
            ]
          : prev.history;

        return {
          ...prev,
          status: nextDist >= targetLen ? 'completed' : prev.status,
          elapsedDays: nextDays,
          distanceExcavated: nextDist,
          installedRings,
          excavatedVolume,
          currentRate: effectiveRate,
          currentThrustMN,
          currentSettlementMm,
          currentLayerName: geo.layerName,
          activeUtilityWarning,
          history: nextHistory,
        };
      });
    },
    [config, routeMetrics.total3DLengthM],
  );

  // Simulation loop
  useEffect(() => {
    if (simState.status !== 'running') return;
    const tickMs = 60;
    const timer = setInterval(() => {
      const dtDays = (tickMs / 1000) * simState.speedMultiplier;
      advanceSimulation(dtDays);
    }, tickMs);
    return () => clearInterval(timer);
  }, [simState.status, simState.speedMultiplier, advanceSimulation]);

  const handleStartSim = () => {
    setWorkspaceTab('simulation');
    setSimState((prev) => ({
      ...createInitialSimState(config),
      speedMultiplier: prev.speedMultiplier,
      status: 'running',
    }));
  };

  const highRiskCount = risks.filter((r) => r.severity === 'high').length;

  return (
    <div className="app-shell">
      {/* Top Header */}
      <header className="top-bar">
        <div className="brand">
          <HardHat size={20} className="brand-icon" />
          <div>
            <h1>Metro Tunnel Planning &amp; TBM Decision-Support System</h1>
            <span className="brand-sub">
              Interactive Preliminary Engineering Prototype • React + Three.js WebGL
            </span>
          </div>
        </div>

        <div className="header-actions">
          <div className="mode-switch">
            <button
              className={`mode-btn ${workspaceTab === 'planning' ? 'active' : ''}`}
              onClick={() => setWorkspaceTab('planning')}
            >
              <ClipboardCheck size={15} /> Planning &amp; Feasibility
            </button>
            <button
              className={`mode-btn ${workspaceTab === 'simulation' ? 'active' : ''}`}
              onClick={() => setWorkspaceTab('simulation')}
            >
              <Activity size={15} /> Construction Simulation
            </button>
          </div>

          {risks.length > 0 && (
            <div className={`risk-summary-pill ${highRiskCount > 0 ? 'high' : 'med'}`}>
              <AlertTriangle size={14} />
              <span>
                {risks.length} {risks.length === 1 ? 'Risk' : 'Risks'} Detected
              </span>
            </div>
          )}

          <button className="btn-primary" onClick={handleStartSim}>
            <Play size={14} /> Start Construction Simulation
          </button>
        </div>
      </header>

      {/* Main Split Workspace */}
      <main
        className={`main-layout ${sidebarSide === 'right' ? 'sidebar-right' : ''}`}
      >
        {sidebarCollapsed && (
          <button
            className={`collapsed-panel-btn ${sidebarSide}`}
            onClick={() => setSidebarCollapsed(false)}
            title="Show Tunnel Planning Panel"
          >
            <PanelLeftOpen size={15} /> Planning Panel
          </button>
        )}

        {/* Adjustable & Movable Planning Sidebar */}
        {!sidebarCollapsed && (
          <aside
            className="left-sidebar"
            style={{ width: `${sidebarWidth}px`, minWidth: `${sidebarWidth}px` }}
          >
            <div className="sidebar-title">
              <span>Tunnel Planning &amp; Feasibility</span>
              <div className="sidebar-title-actions">
                <button
                  className="icon-btn"
                  onClick={() =>
                    setSidebarSide((s) => (s === 'left' ? 'right' : 'left'))
                  }
                  title={`Move panel to ${sidebarSide === 'left' ? 'right' : 'left'} side`}
                >
                  <ArrowLeftRight size={14} />
                </button>
                <button
                  className="icon-btn"
                  onClick={() => setSidebarCollapsed(true)}
                  title="Collapse Planning Panel"
                >
                  <PanelLeftClose size={14} />
                </button>
              </div>
            </div>
            <PlanningDashboard
              config={config}
              onChange={handleConfigChange}
              onSelectPreset={handleSelectPreset}
              activePresetKey={activePresetKey}
              onSaveSnapshot={() => setBaselineSnapshot(structuredClone(config))}
              hasSnapshot={baselineSnapshot !== null}
              selectedControlPointId={selectedControlPointId}
              onSelectControlPoint={setSelectedControlPointId}
              onShowControlPoints={() =>
                setVisibility((v) => ({ ...v, controlPoints: true }))
              }
            />
          </aside>
        )}

        {/* Draggable Splitter Handle */}
        {!sidebarCollapsed && (
          <div
            className="resize-handle"
            onMouseDown={startResize}
            title="Drag to resize planning panel"
          />
        )}

        {/* Center/Right: 3D WebGL Viewport + Analysis/Simulation Panel */}
        <section className="center-stage">
          <div className="viewport-container">
            <TunnelViewport3D
              config={config}
              simState={simState}
              risks={risks}
              visibility={visibility}
              onToggleVisibility={toggleVisibility}
              selectedControlPointId={selectedControlPointId}
              onSelectControlPoint={setSelectedControlPointId}
              onStartSim={handleStartSim}
              onPauseSim={() => setSimState((p) => ({ ...p, status: 'paused' }))}
              onResumeSim={() => setSimState((p) => ({ ...p, status: 'running' }))}
              onResetSim={() => setSimState(createInitialSimState(config))}
            />
          </div>

          <div className="bottom-workspace">
            {workspaceTab === 'planning' ? (
              <MetricsAndRecommendations
                config={config}
                metrics={metrics}
                routeMetrics={routeMetrics}
                recommendations={recommendations}
                risks={risks}
                baselineSnapshot={baselineSnapshot}
                onApplyPatch={handleApplyPatch}
              />
            ) : (
              <SimulationPanel
                config={config}
                simState={simState}
                onStart={handleStartSim}
                onPause={() => setSimState((p) => ({ ...p, status: 'paused' }))}
                onResume={() => setSimState((p) => ({ ...p, status: 'running' }))}
                onReset={() => setSimState(createInitialSimState(config))}
                onStepForward={() => {
                  setSimState((p) => ({
                    ...p,
                    status: p.status === 'idle' ? 'paused' : p.status,
                  }));
                  advanceSimulation(1.0);
                }}
                onChangeSpeedMultiplier={(m) =>
                  setSimState((p) => ({ ...p, speedMultiplier: m }))
                }
              />
            )}
          </div>
        </section>
      </main>
    </div>
  );
}

export default App;
