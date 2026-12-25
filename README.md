# RouteX — Intelligent Urban Mobility & Route Optimization Engine

<p align="center">
  <strong>Graph-based urban route optimization platform powered by a native C++ DSA engine, Node.js + SQLite REST API, and a React + TypeScript + Leaflet interface.</strong>
</p>

<p align="center">
  <img alt="C++14/17" src="https://img.shields.io/badge/Core_Engine-C%2B%2B14%2F17-425B49?style=flat-square&logo=cplusplus&logoColor=white" />
  <img alt="Node.js 24" src="https://img.shields.io/badge/Backend-Node.js_24_%2B_Express-718C70?style=flat-square&logo=node.js&logoColor=white" />
  <img alt="SQLite" src="https://img.shields.io/badge/Database-SQLite-425B49?style=flat-square&logo=sqlite&logoColor=white" />
  <img alt="React 18 + TypeScript" src="https://img.shields.io/badge/Frontend-React_18_%2B_TypeScript-D98263?style=flat-square&logo=react&logoColor=white" />
  <img alt="Leaflet" src="https://img.shields.io/badge/Maps-Leaflet_%2B_OSM-718C70?style=flat-square&logo=openstreetmap&logoColor=white" />
  <img alt="Tests" src="https://img.shields.io/badge/Tests-51_C%2B%2B_%7C_11_API_Passing-425B49?style=flat-square" />
</p>

<p align="center">
  <a href="#features">Features</a> •
  <a href="#architecture">Architecture</a> •
  <a href="#dsa--complexity">DSA & Complexity</a> •
  <a href="#quick-start">Quick Start</a> •
  <a href="#api-reference">API</a> •
  <a href="#verification">Tests</a>
</p>

---

## Why RouteX?

RouteX is built to show how classical **Data Structures & Algorithms** power real navigation systems — not as a static dashboard or JS simulation. Every path calculation, alternative-route search, multi-stop tour, graph traversal, and performance benchmark runs inside a **compiled C++ binary**, invoked safely from Node.js via `child_process.spawn` with structured JSON over `stdin`/`stdout` and persisted in **SQLite**.

---

## Screenshots

| Overview Dashboard | Interactive Route Planner |
| :---: | :---: |
| ![RouteX Overview](docs/screenshots/overview.png) | ![RouteX Route Planner](docs/screenshots/route-planner.png) |

| Algorithm Visualizer (Real C++ Trace) | Performance Lab (Dijkstra vs A\*) |
| :---: | :---: |
| ![RouteX Visualizer](docs/screenshots/visualizer.png) | ![RouteX Performance Lab](docs/screenshots/performance-lab.png) |

<details>
<summary><strong>View Network Explorer &amp; Traffic Simulator Screenshot</strong></summary>
<br />
<p align="center">
  <img src="docs/screenshots/network-explorer.png" alt="RouteX Network Explorer" width="95%" />
</p>
</details>

---

## Features

| Module | What It Does |
| --- | --- |
| **Route Planner** | Interactive Leaflet + OpenStreetMap map with **Dijkstra**, **A\***, **side-by-side comparison**, **Yen's k-shortest alternative routes**, **multi-stop TSP**, custom node/road creation, live edge traffic editing, and JSON export. |
| **Algorithm Visualizer** | Step-by-step playback driven by **real C++ execution trace events** — min-heap priority queue snapshots, visited nodes, edge relaxations, skipped blocked roads, stale heap pops, and final path reconstruction. |
| **Performance Lab** | Real Dijkstra vs A\* scaling benchmarks timed with `std::chrono::high_resolution_clock`, reporting explored nodes, optimality match, estimated memory bytes, and process peak RSS via Recharts. |
| **Network Explorer & Traffic** | Full node/edge CRUD, inline weight editing, Low / Moderate / Heavy / Blocked traffic simulation, adjacency list viewer, C++ **BFS / DFS**, and **Connected Components**. |
| **OSM Import Pipeline** | Converts OpenStreetMap Overpass JSON (`{ elements }`) or GeoJSON `FeatureCollection` (`LineString`) into weighted graphs with exact geographic coordinates and Haversine distances. |
| **Persistence & History** | Built-in `node:sqlite` (WAL mode) persists datasets, route calculations, saved bookmarks, traffic updates, benchmark runs, and user preferences across restarts. |
| **Design System** | Minimal light-themed Scandinavian editorial UI — warm ivory (`#F7F6F0`), sage green (`#718C70` / `#425B49`), and muted terracotta (`#D98263`). |

---

## Architecture

```mermaid
flowchart LR
    UI["React 18 + TypeScript + Vite<br/>(Leaflet, Recharts, Tailwind)"] -->|REST JSON /api| API["Node.js 24 + Express<br/>(Controller / Service Layer)"]
    API -->|node:sqlite (WAL)| DB[("SQLite<br/>routex.db")]
    API -->|child_process.spawn<br/>JSON stdin / stdout| CPP["C++ Engine Binary<br/>routex_engine(.exe)"]
    CPP --> G["Adjacency-List Graph"]
    CPP --> D["Dijkstra & Yen k-Shortest"]
    CPP --> A["A* (Admissible Haversine)"]
    CPP --> T["BFS / DFS / Components / TSP"]
```

### Repository Structure

```text
RouteX/
├── engine/                 # Native C++ DSA & route optimization engine
│   ├── include/            # Graph, Dijkstra, AStar, Traversal, RouteOptimizer, Json headers
│   ├── src/                # Implementations + stdin/stdout JSON CLI (main.cpp)
│   ├── tests/              # C++ unit test suite (51 assertions)
│   ├── CMakeLists.txt      # Cross-platform CMake build
│   ├── Makefile            # MinGW / GNU Make build
│   └── build.ps1           # Windows build & test script (auto-detects CMake or g++)
├── backend/                # Node.js + Express REST API + SQLite
│   ├── data/               # Indore illustrative seed graph (16 nodes, 31 roads)
│   ├── src/
│   │   ├── controllers/    # graphController, routeController, systemController
│   │   ├── db/             # SQLite schema & repositories (node:sqlite)
│   │   ├── middleware/     # Input validation & centralized error handling
│   │   ├── routes/         # Express /api router
│   │   └── services/       # engineService (spawn bridge), graphService, routeService
│   └── tests/              # API + C++ + SQLite integration tests (11 specs)
├── frontend/               # React + TypeScript + Vite + Tailwind CSS
│   └── src/
│       ├── components/     # Layout shell, UI primitives, Leaflet RouteMap
│       ├── hooks/          # Shared RouteX context & notifications
│       ├── pages/          # Overview, Planner, Visualizer, Performance, Network, History, Settings
│       ├── services/       # Typed REST API client
│       └── types/          # Shared TypeScript interfaces
├── Dockerfile              # Multi-stage build (C++ engine + React dist + Node.js 24)
└── docker-compose.yml      # One-command containerized deployment with SQLite volume
```

---

## DSA & Complexity

Let $V$ be vertices (intersections) and $E$ be directed edges (road segments):

| Algorithm | Data Structures | Time Complexity | Implementation Notes |
| --- | --- | --- | --- |
| **Dijkstra** | `priority_queue` (min-heap), `unordered_map`, `unordered_set` | $O((V + E) \log V)$ | Optimal for non-negative weights; skips stale duplicate heap entries |
| **A\* Search** | Min-heap ordered by $f(n) = g(n) + h(n)$ | $O((V + E) \log V)$ worst | Admissible Haversine bounds (`minDistRatio`, `maxSpeedKmPerMin`) guarantee exact cost match with Dijkstra |
| **Yen's k-Shortest** | Dijkstra subroutine, `set`, candidate sort | $O(k \cdot V \cdot (V + E) \log V)$ | Loopless, unblocked alternatives; prefers edge overlap $\le 85\%$ |
| **Multi-Stop TSP** | Held-Karp bitmask DP / NN + 2-opt | $O(n^2 2^n)$ / $O(n^2)$ | Exact optimal tour for $\le 10$ stops; documented heuristic beyond 10 stops |
| **BFS / DFS** | `queue` / `stack`, `unordered_set` | $O(V + E)$ | Respects active road closures |
| **Connected Components** | Undirected adjacency view + BFS | $O(V + E)$ | Detects network partitioning when roads are blocked |

**Separate Road Metrics:** Each edge tracks `distanceKm`, `baseTimeMin`, `trafficFactor` (`1.0` low · `1.45` moderate · `2.15` heavy), and `blocked` (never traversed). Optimization objectives optimize:
- `distance`: `distanceKm`
- `time`: `baseTimeMin × trafficFactor`
- `traffic`: `distanceKm × trafficFactor²` (stays strictly $\ge$ `distanceKm`, preserving A\* admissibility)

> **Honest Data Note:** The bundled **Indore Urban Corridor** seed (`16` locations, `31` bidirectional roads) uses approximate coordinates and **illustrative, simulated traffic** — not live traffic feeds. Import real road geometry anytime via `POST /api/graph/import/osm`.

---

## Quick Start

### Prerequisites
- **Node.js 22+** (verified on `v24.22.1` with built-in `node:sqlite`)
- **C++ compiler**: `g++` (verified on MinGW GCC 6.3.0) and optionally **CMake 3.10+**

### 1. Compile & Test the C++ Engine
```powershell
# Windows (auto-uses CMake if available, otherwise g++)
cd engine
powershell -ExecutionPolicy Bypass -File .\build.ps1

# Linux / macOS (CMake)
cmake -S engine -B engine/build -DCMAKE_BUILD_TYPE=Release
cmake --build engine/build
ctest --test-dir engine/build --output-on-failure
```

### 2. Backend (API + SQLite)
```powershell
cd backend
cp .env.example .env    # optional; sensible defaults are built in
npm install
npm test                # runs 11 integration tests against the compiled C++ binary
npm start               # http://localhost:4000
```

### 3. Frontend (Dev Server)
```powershell
cd frontend
npm install
npm run dev             # http://localhost:5173 (proxies /api -> localhost:4000)
```

### Production Build (Single Server)
```powershell
cd frontend && npm run build
cd ../backend && npm start   # serves both built UI and /api on http://localhost:4000
```

### Docker
```bash
docker compose up --build
```
The multi-stage [Dockerfile](Dockerfile) compiles the C++ engine with CMake, builds the React frontend, and runs Node.js 24 with a persistent SQLite volume.

---

## API Reference

| Group | Method & Path | Purpose |
| --- | --- | --- |
| **System** | `GET /api/health` | C++ engine status, SQLite status, active dataset |
| | `GET/PUT /api/settings` | Read or persist routing preferences |
| **Graph** | `GET /api/graph` · `GET /api/graphs` | Active graph / list all saved datasets |
| | `POST /api/graph/create` · `POST /api/graph/:id/activate` · `POST /api/graph/reset` | Create, switch, or reset Indore seed |
| | `GET /api/graph/stats` · `GET /api/graph/components` | C++ network metrics & connected components |
| | `POST /api/graph/traversal` | Run C++ `bfs` or `dfs` from a starting node |
| | `POST/DELETE /api/graph/nodes[/:id]` | Add or remove location vertices |
| | `POST/PUT/DELETE /api/graph/edges[/:id]` | Add, edit weights, or remove roads |
| | `POST /api/graph/import/osm` | Import Overpass JSON or GeoJSON `LineString` roads |
| **Traffic** | `POST /api/traffic/update` · `POST /api/roads/block` | Update traffic level or block/reopen a road |
| | `GET /api/traffic/events` | Recent traffic event log from SQLite |
| **Routing** | `POST /api/route/dijkstra` · `POST /api/route/astar` | Optimal path with optional `trace: true` events |
| | `POST /api/route/compare` | Paired Dijkstra vs A\* comparison & optimality check |
| | `POST /api/route/alternatives` | Yen's k-shortest alternative routes |
| | `POST /api/route/multistop` | Multi-stop TSP route optimization |
| **Analytics** | `POST /api/benchmark` · `GET /api/benchmarks` | Execute & retrieve real C++ benchmarks |
| | `GET /api/history` · `PATCH/DELETE /api/history/:id` | Route history, bookmarking, deletion |

**Security & Reliability:** Zero shell execution (`shell: false`), strict request validation, process execution timeouts, output size caps, malformed JSON guards, CORS configuration, and safe parameterized SQLite queries.

---

## Verification

| Suite | Command | Result |
| --- | --- | --- |
| **C++ Unit Tests** | `engine/tests/test_engine.cpp` | **51 / 51 passed** (empty/single-node, invalid IDs, Dijkstra vs A\* optimality across 3 objectives + 12×12 grids, blocked roads, disconnected graphs, BFS/DFS, Yen alternatives, Held-Karp TSP, JSON round-trip) |
| **Backend Integration** | `cd backend && npm test` | **11 / 11 passed** (health, C++ stats, optimal trace parity, alternatives, multi-stop, road blocking, traffic updates, input/JSON validation, benchmarks, SQLite persistence, OSM import) |
| **Frontend Build** | `cd frontend && npm run build` | **Succeeded** (`tsc && vite build`, zero TypeScript errors) |

---

## Roadmap

- Live traffic / GTFS feed adapter alongside simulated traffic profiles
- Bidirectional A\* & Contraction Hierarchies for 100k+ intersection graphs
- Turn restrictions and time-dependent edge weights
- GPX / GeoJSON route export

---

## Author

Built by **[Nikhil Bairagi](https://github.com/Nikks1065)** · Repository: [Nikks1065/RouteX](https://github.com/Nikks1065/RouteX)
