const os = require('node:os');

class RouteService {
  constructor(db, engine) {
    this.db = db;
    this.engine = engine;
  }

  getGraphPayload() {
    const graph = this.db.getActiveGraph();
    return {
      meta: graph,
      payload: { nodes: graph.nodes, edges: graph.edges },
    };
  }

  async runDijkstra({ source, target, objective = 'distance', trace = false, record = true }) {
    const { meta, payload } = this.getGraphPayload();
    const res = await this.engine.execute({
      command: 'dijkstra',
      source,
      target,
      objective,
      trace: Boolean(trace),
      graph: payload,
    });
    if (res.ok && res.route && record) {
      res.historyId = this.db.recordRoute(meta.id, res.route);
    }
    return { ...res, graphId: meta.id, graphName: meta.name, source: meta.source };
  }

  async runAStar({ source, target, objective = 'distance', trace = false, record = true }) {
    const { meta, payload } = this.getGraphPayload();
    const res = await this.engine.execute({
      command: 'astar',
      source,
      target,
      objective,
      trace: Boolean(trace),
      graph: payload,
    });
    if (res.ok && res.route && record) {
      res.historyId = this.db.recordRoute(meta.id, res.route);
    }
    return { ...res, graphId: meta.id, graphName: meta.name, source: meta.source };
  }

  async compare({ source, target, objective = 'distance', trace = false, record = true }) {
    const { meta, payload } = this.getGraphPayload();
    const res = await this.engine.execute({
      command: 'compare',
      source,
      target,
      objective,
      trace: Boolean(trace),
      graph: payload,
    });
    if (res.ok && res.astar?.found && record) {
      res.historyId = this.db.recordRoute(meta.id, res.astar);
    }
    return { ...res, graphId: meta.id, graphName: meta.name };
  }

  async alternatives({ source, target, objective = 'distance', maxRoutes = 3 }) {
    const { meta, payload } = this.getGraphPayload();
    const res = await this.engine.execute({
      command: 'alternatives',
      source,
      target,
      objective,
      maxRoutes: Math.min(5, Math.max(1, Number(maxRoutes) || 3)),
      graph: payload,
    });
    return { ...res, graphId: meta.id, graphName: meta.name };
  }

  async multiStop({ stops, objective = 'distance', returnToStart = false }) {
    const { meta, payload } = this.getGraphPayload();
    const res = await this.engine.execute({
      command: 'multistop',
      stops,
      objective,
      returnToStart: Boolean(returnToStart),
      graph: payload,
    });
    return { ...res, graphId: meta.id, graphName: meta.name };
  }

  async benchmark({ mode = 'scaling', source, target, objective = 'distance', iterations = 8, gridSizes }) {
    const { meta, payload } = this.getGraphPayload();
    const hardwareInfo = {
      platform: os.platform(),
      arch: os.arch(),
      cpuModel: os.cpus()?.[0]?.model || 'Unknown CPU',
      cpuCores: os.cpus()?.length || 1,
      totalMemMb: Math.round(os.totalmem() / (1024 * 1024)),
      nodeVersion: process.version,
    };

    let res;
    if (mode === 'active') {
      res = await this.engine.execute({
        command: 'benchmark',
        source,
        target,
        objective,
        iterations: Math.min(30, Math.max(1, Number(iterations) || 8)),
        graph: payload,
      }, 15000);
      if (res.ok) {
        res.results = [res];
      }
    } else {
      const dims = Array.isArray(gridSizes) && gridSizes.length > 0
        ? gridSizes.map((d) => Math.min(35, Math.max(2, Number(d) || 5)))
        : [5, 8, 12, 16, 22, 28];
      res = await this.engine.execute({
        command: 'benchmark_scaling',
        objective,
        iterations: Math.min(20, Math.max(1, Number(iterations) || 5)),
        gridSizes: dims,
      }, 25000);
    }

    if (res.ok) {
      const id = this.db.recordBenchmark(
        mode === 'active' ? meta.id : null,
        mode,
        objective,
        iterations,
        hardwareInfo,
        res.results || [],
        res.peakRssBytes || 0
      );
      return { id, ok: true, mode, objective, iterations, hardwareInfo, results: res.results || [], peakRssBytes: res.peakRssBytes || 0 };
    }
    return { ok: false, error: res.error || 'Benchmark failed' };
  }
}

module.exports = RouteService;
