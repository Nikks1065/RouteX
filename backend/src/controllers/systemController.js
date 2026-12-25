function createSystemController(db, engine) {
  return {
    async health(req, res) {
      const engineStatus = await engine.ping();
      const activeGraph = db.getActiveGraph();
      res.status(engineStatus.available ? 200 : 503).json({
        ok: engineStatus.available,
        service: 'RouteX Backend API',
        version: '1.0.0',
        timestamp: new Date().toISOString(),
        database: {
          connected: true,
          engine: 'SQLite (node:sqlite)',
          path: db.dbPath,
        },
        engine: engineStatus,
        activeDataset: {
          id: activeGraph.id,
          name: activeGraph.name,
          source: activeGraph.source,
          nodeCount: activeGraph.nodes.length,
          edgeCount: activeGraph.edges.length,
        },
      });
    },
    getSettings(req, res, next) {
      try {
        res.json({ ok: true, settings: db.getSettings() });
      } catch (err) { next(err); }
    },
    updateSettings(req, res, next) {
      try {
        const body = req.body || {};
        const allowed = ['defaultAlgorithm', 'defaultObjective', 'defaultSpeedMs', 'distanceUnit', 'showTrafficOverlay'];
        for (const key of allowed) {
          if (key in body) db.setSetting(key, body[key]);
        }
        res.json({ ok: true, settings: db.getSettings() });
      } catch (err) { next(err); }
    },
  };
}

module.exports = createSystemController;
