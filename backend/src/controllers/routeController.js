const { validateRouteBody, VALID_OBJECTIVES, badRequest } = require('../middleware/validate');

function createRouteController(routeService, db) {
  return {
    async dijkstra(req, res, next) {
      try {
        const input = validateRouteBody(req.body);
        const result = await routeService.runDijkstra(input);
        res.status(result.ok ? 200 : 404).json(result);
      } catch (err) { next(err); }
    },
    async astar(req, res, next) {
      try {
        const input = validateRouteBody(req.body);
        const result = await routeService.runAStar(input);
        res.status(result.ok ? 200 : 404).json(result);
      } catch (err) { next(err); }
    },
    async compare(req, res, next) {
      try {
        const input = validateRouteBody(req.body);
        const result = await routeService.compare(input);
        res.status(result.ok ? 200 : 404).json(result);
      } catch (err) { next(err); }
    },
    async alternatives(req, res, next) {
      try {
        const input = validateRouteBody(req.body);
        const result = await routeService.alternatives(input);
        res.status(result.ok ? 200 : 404).json(result);
      } catch (err) { next(err); }
    },
    async multiStop(req, res, next) {
      try {
        const stops = req.body?.stops;
        if (!Array.isArray(stops) || stops.length < 2) {
          throw badRequest('stops must be an array with at least 2 location ids');
        }
        const objective = req.body?.objective ? String(req.body.objective).toLowerCase() : 'distance';
        if (!VALID_OBJECTIVES.has(objective)) {
          throw badRequest('Invalid objective');
        }
        const result = await routeService.multiStop({
          stops: stops.map((s) => String(s).trim()),
          objective,
          returnToStart: Boolean(req.body?.returnToStart),
        });
        res.status(result.ok ? 200 : 404).json(result);
      } catch (err) { next(err); }
    },
    async benchmark(req, res, next) {
      try {
        const body = req.body || {};
        const objective = body.objective ? String(body.objective).toLowerCase() : 'distance';
        if (!VALID_OBJECTIVES.has(objective)) throw badRequest('Invalid objective');
        const mode = body.mode === 'active' ? 'active' : 'scaling';
        if (mode === 'active' && (!body.source || !body.target)) {
          throw badRequest('source and target are required for active graph benchmark');
        }
        const result = await routeService.benchmark({
          mode,
          source: body.source,
          target: body.target,
          objective,
          iterations: body.iterations,
          gridSizes: body.gridSizes,
        });
        res.json(result);
      } catch (err) { next(err); }
    },
    getBenchmarks(req, res, next) {
      try {
        const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 20));
        res.json({ ok: true, benchmarks: db.getBenchmarks(limit) });
      } catch (err) { next(err); }
    },
    getHistory(req, res, next) {
      try {
        const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 50));
        const savedOnly = req.query.saved === 'true';
        res.json({ ok: true, history: db.getHistory(limit, savedOnly) });
      } catch (err) { next(err); }
    },
    saveHistory(req, res, next) {
      try {
        const id = Number(req.params.id);
        if (!Number.isInteger(id)) throw badRequest('Invalid history id');
        const saved = req.body?.saved !== false;
        const label = typeof req.body?.label === 'string' ? req.body.label.trim().slice(0, 80) : undefined;
        const ok = db.toggleSaveHistory(id, saved, label);
        if (!ok) return res.status(404).json({ ok: false, error: 'History record not found' });
        res.json({ ok: true, id, saved, label });
      } catch (err) { next(err); }
    },
    deleteHistory(req, res, next) {
      try {
        const id = Number(req.params.id);
        if (!Number.isInteger(id)) throw badRequest('Invalid history id');
        const ok = db.deleteHistory(id);
        if (!ok) return res.status(404).json({ ok: false, error: 'History record not found' });
        res.json({ ok: true, deleted: id });
      } catch (err) { next(err); }
    },
  };
}

module.exports = createRouteController;
