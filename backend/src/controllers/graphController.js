const { validateNodeBody, validateEdgeBody, validateTrafficBody, badRequest } = require('../middleware/validate');

function createGraphController(graphService) {
  return {
    getActive(req, res, next) {
      try {
        res.json({ ok: true, graph: graphService.getActiveGraph() });
      } catch (err) { next(err); }
    },
    list(req, res, next) {
      try {
        res.json({ ok: true, graphs: graphService.listGraphs() });
      } catch (err) { next(err); }
    },
    create(req, res, next) {
      try {
        const body = req.body;
        if (!body || !Array.isArray(body.nodes)) {
          throw badRequest('Graph creation requires a nodes array');
        }
        const graph = graphService.createGraph(body, body.setActive !== false);
        res.status(201).json({ ok: true, graph });
      } catch (err) { next(err); }
    },
    activate(req, res, next) {
      try {
        const id = Number(req.params.id);
        if (!Number.isInteger(id)) throw badRequest('Invalid graph id');
        const graph = graphService.activateGraph(id);
        res.json({ ok: true, graph });
      } catch (err) { next(err); }
    },
    reset(req, res, next) {
      try {
        const graph = graphService.resetDefault();
        res.json({ ok: true, graph });
      } catch (err) { next(err); }
    },
    async stats(req, res, next) {
      try {
        const stats = await graphService.getStats();
        res.json({ ok: true, stats });
      } catch (err) { next(err); }
    },
    addNode(req, res, next) {
      try {
        const node = graphService.addNode(validateNodeBody(req.body));
        res.status(201).json({ ok: true, node, graph: graphService.getActiveGraph() });
      } catch (err) { next(err); }
    },
    removeNode(req, res, next) {
      try {
        const result = graphService.removeNode(req.params.id);
        res.json({ ok: true, ...result, graph: graphService.getActiveGraph() });
      } catch (err) { next(err); }
    },
    addEdge(req, res, next) {
      try {
        const edge = graphService.addEdge(validateEdgeBody(req.body));
        res.status(201).json({ ok: true, edge, graph: graphService.getActiveGraph() });
      } catch (err) { next(err); }
    },
    updateEdge(req, res, next) {
      try {
        const updated = graphService.updateEdge(req.params.id, req.body || {});
        res.json({ ok: true, edge: updated, graph: graphService.getActiveGraph() });
      } catch (err) { next(err); }
    },
    removeEdge(req, res, next) {
      try {
        const result = graphService.removeEdge(req.params.id);
        res.json({ ok: true, ...result, graph: graphService.getActiveGraph() });
      } catch (err) { next(err); }
    },
    updateTraffic(req, res, next) {
      try {
        const data = validateTrafficBody(req.body);
        const updated = graphService.updateEdge(data.edgeId, {
          trafficLevel: data.trafficLevel,
          trafficFactor: data.trafficFactor,
          blocked: data.blocked !== undefined ? Boolean(data.blocked) : data.trafficLevel === 'blocked',
        });
        res.json({ ok: true, edge: updated, graph: graphService.getActiveGraph() });
      } catch (err) { next(err); }
    },
    blockRoad(req, res, next) {
      try {
        const { edgeId, blocked = true } = req.body || {};
        if (typeof edgeId !== 'string' || !edgeId.trim()) {
          throw badRequest('edgeId is required');
        }
        const isBlocked = Boolean(blocked);
        const updated = graphService.updateEdge(edgeId.trim(), {
          blocked: isBlocked,
          trafficLevel: isBlocked ? 'blocked' : 'low',
          trafficFactor: 1.0,
        });
        res.json({ ok: true, edge: updated, graph: graphService.getActiveGraph() });
      } catch (err) { next(err); }
    },
    getTrafficEvents(req, res, next) {
      try {
        const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 25));
        res.json({ ok: true, events: graphService.getTrafficEvents(limit) });
      } catch (err) { next(err); }
    },
    async traversal(req, res, next) {
      try {
        const algorithm = req.body?.algorithm === 'dfs' ? 'dfs' : 'bfs';
        const start = String(req.body?.start || '').trim();
        if (!start) throw badRequest('start node id is required');
        const result = await graphService.getTraversal(algorithm, start, Boolean(req.body?.ignoreBlocked));
        res.json(result);
      } catch (err) { next(err); }
    },
    async components(req, res, next) {
      try {
        const result = await graphService.getComponents(req.query.ignoreBlocked === 'true');
        res.json(result);
      } catch (err) { next(err); }
    },
    async importOsm(req, res, next) {
      try {
        const graph = await graphService.importOsm(req.body || {});
        res.status(201).json({ ok: true, graph });
      } catch (err) { next(err); }
    },
  };
}

module.exports = createGraphController;
