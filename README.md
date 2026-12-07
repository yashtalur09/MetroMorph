# MetroMorph — Interactive 3D Metro Tunnel Planning & TBM Decision-Support System

**MetroMorph** is an interactive, real-time 3D underground metro tunnel planning, alignment design, and Tunnel Boring Machine (TBM) construction simulator built with **React**, **TypeScript**, **Three.js**, and **WebGL**.

It demonstrates how civil and geotechnical engineers evaluate preliminary alignment geometry, uneven terrain cover, geological transitions, groundwater risk, and urban utility/foundation clearances—and connects those parameters directly to procedural 3D tunnel meshes and TBM construction simulation.

> **Disclaimer:** MetroMorph is an interactive planning and visualization prototype, not certified engineering design software. Exact geometric calculations (volumes, cover ratios, 3D clearances) are clearly distinguished from illustrative preliminary engineering heuristics.

---

## Screenshots

### Mountain-Following 3D Alignment & TBM Simulation (X-Ray Terrain)
![Mountain-Following 3D Tunnel & TBM](docs/images/mountain-terrain-tbm.jpg)

### Twin-Bore S-Curve Alignment (Top-Down 3D View)
![Twin-Bore S-Curve Alignment](docs/images/twin-scurve-top.jpg)

### Uneven Terrain, Underground Utilities, Buildings & Risk Zone
![Uneven Terrain & S-Curve X-Ray View](docs/images/terrain-scurve-xray.jpg)

---

## Key Features

### 1. Pre-Construction Planning & Feasibility Dashboard
- **Adjustable, Movable, & Scrollable Sidebar**: Drag to resize (`240px–620px`), dock left or right, or collapse/expand.
- **Editable Scenario Presets**:
  1. *Urban Metro Tunnel (Soft Clay)*
  2. *Metro Tunnel (Mixed Soil & Rock)*
  3. *Deep Metro Tunnel (Hard Rock)*
- **Configurable Engineering Parameters**:
  - Tunnel length, finished inner diameter (ID), axis depth, parallel bores (1–3), and bore spacing
  - Soil/rock type, ground hardness index, groundwater table depth, and simulated pore pressure
  - TBM excavation speed (m/day), cutter head RPM, precast lining thickness (mm), and surface settlement tolerance (mm)
  - Dynamic **Underground Utilities** (water, gas, power, fiber, sewer; crossing or parallel) and **Nearby Buildings** with underground foundation piles

### 2. 3D Route Design & Mountain-Following Alignment
- **8 Dynamic Route Types** generated via `THREE.CatmullRomCurve3` and custom swept `BufferGeometry`:
  - **A. Straight Tunnel**
  - **B. Horizontal Curved Tunnel** (configurable radius, turning angle, left/right, 1–2 curves)
  - **C. Vertical Gradient Tunnel** (configurable % grade and smooth transitions)
  - **D. S-Curve Tunnel** (reversing horizontal bends with independent radii & angles)
  - **E. Combined 3D Horizontal + Vertical Route**
  - **F. Mountain / Hilly Terrain Tunnel** with **Mountain-Following Alignment** (smoothed, gradient-constrained vertical profile maintaining configurable ground cover beneath uneven hills and valleys)
  - **G. Twin Tunnel Alignment** (parallel offset 3D curves)
  - **H. Branching Tunnel Network** (secondary branch spline + junction chamber)
- **Interactive 3D Control Point Editing**: Click control points in the 3D viewport via Raycasting, add/delete points, and edit `X / Y / Z` coordinates.

### 3. Procedural Terrain & Multi-Zone Geology
- **6 Terrain Presets**: Flat Urban, Rolling Hills, Mountainous, Valley, Urban + Infrastructure Corridor, and Mixed Terrain (Flat → Hills → Mountain).
- Configurable hill height, hill count, hill width, peak spacing, slope intensity, base elevation, roughness, noise intensity, terrain width, and grid resolution, plus **Randomize Terrain**.
- Elevation-based vertex colors (lowland green → mid-slope brown → alpine grey peaks) and terrain-conforming **Mountain Cutaway** geological strata (`Topsoil`, `Clay`, `Sand & Gravel`, `Weathered / Hard Rock`).
- Configurable chainage-based geological formations along the route.

### 4. Engineering Metrics, Risk Detection & Scenario Comparison
- **11 Planning Metrics** with unit, preliminary target range, rationale, dynamic sensitivity explanation, and `GEOMETRIC` vs `ILLUSTRATIVE` tags.
- **Route & Elevation Profile**: Longitudinal SVG chart plotting terrain surface, water table, tunnel crown, and tunnel axis alongside 3D length, elevation gain/loss, max gradient, min curve radius, and min/avg cover.
- **Interactive Risk Detection**: Flags utility intersections, low terrain cover, excessive gradients, tight curve radii, building foundation conflicts, groundwater head, high advance speed, and lining thickness warnings—with one-click suggested adjustments.
- **Compare Scenarios**: Side-by-side comparison against a saved baseline snapshot or any preset.

### 5. Real-Time 3D WebGL Viewport & TBM Simulation
- **360° OrbitControls** (rotate in all directions, pan, zoom), **Fullscreen Mode** with floating simulation controls, and 6 camera presets (`Terrain`, `Top`, `Side`, `Cutaway`, `X-Ray`, `TBM`).
- **10 Visibility Layer Toggles**: Terrain Surface, Geological Layers, Tunnel Alignment, Excavated Tunnel & Rings, TBM Assembly, Underground Utilities, Buildings & Piles, Water Table, Route Control Points, Risk Zones.
- **TBM Path Controller**: Advances the TBM shield, rotating cutter head, trailing gantry, and muck particles along the exact 3D curve (pitch + yaw), progressively installing oriented `InstancedMesh` precast lining rings.
- **Live Telemetry & 5 Real-Time Charts**: Progress vs. time, excavated volume vs. time, excavation rate vs. time, settlement vs. distance, and ground hardness/fault profile along alignment.

---

## Tech Stack

- **Frontend**: React 19, TypeScript, Vite 8
- **3D / WebGL**: Three.js (`CatmullRomCurve3`, custom `BufferGeometry`, `InstancedMesh`, `OrbitControls`, `Raycaster`)
- **Icons**: `lucide-react`

---

## Getting Started

### Prerequisites
- **Node.js** `v20.18+` (recommended `v20.19+` or `v22.12+`)
- **npm** `v10+`

### Installation & Local Development

1. **Clone the repository**
   ```bash
   git clone https://github.com/yashtalur09/MetroMorph.git
   cd MetroMorph
   ```

2. **Install dependencies**
   ```bash
   npm install
   ```

   > **Windows Note:** If `vite build` reports a missing `@rolldown/binding-win32-x64-msvc` native binding due to npm optional dependency resolution, install it with:
   > ```bash
   > npm install --no-save @rolldown/binding-win32-x64-msvc
   > ```

3. **Start the development server**
   ```bash
   npm run dev
   ```
   Open the URL shown in the terminal (by default `http://localhost:5173/`).

4. **Build for production**
   ```bash
   npm run build
   ```
   The production bundle will be output to `dist/`.

5. **Lint**
   ```bash
   npm run lint
   ```

---

## Project Structure

```text
src/
├── App.tsx                         # Main application state, split layout & simulation loop
├── App.css / index.css             # Engineering dashboard styling & scrollable layout
├── types/
│   └── tunnel.ts                   # TypeScript interfaces for routes, terrain, geology, risks & telemetry
├── engine/
│   ├── engineeringModel.ts         # Planning metrics, presets, recommendations & combined risk detection
│   ├── terrainGenerator.ts         # Procedural Gaussian + fBm noise terrain & elevation vertex colors
│   ├── geologicalLayers.ts         # Multi-zone soil/rock database & chainage geology lookup
│   ├── tunnelAlignment.ts          # 3D CatmullRomCurve3 route builder & terrain-following profile solver
│   ├── tunnelGeometry.ts           # Custom swept BufferGeometry tunnel shell & InstancedMesh lining rings
│   ├── tbmPathController.ts        # 3D TBM position & tangent-aligned orientation controller
│   ├── routeMetrics.ts             # 3D route length, terrain cover, gradient & curvature metrics
│   └── routeValidation.ts          # Gradient, curvature, terrain cover & foundation interference checks
└── components/
    ├── TunnelViewport3D.tsx        # Three.js WebGL scene, camera modes, raycasting & fullscreen HUD
    ├── PlanningDashboard.tsx       # Scrollable parameter controls, utilities & buildings editor
    ├── RouteDesignSection.tsx      # 8 route types, terrain presets, geology zones & control point editor
    ├── MetricsAndRecommendations.tsx # Metrics grid, advice, risks & scenario comparison
    ├── ElevationProfile.tsx        # Longitudinal terrain vs. tunnel elevation SVG profile
    ├── SimulationPanel.tsx         # Start/Pause/Resume/Step/Reset controls & 13 live telemetry cards
    └── LiveCharts.tsx              # 5 real-time SVG telemetry & alignment geology charts
```
