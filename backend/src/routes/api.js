const express = require('express');

function createApiRouter({ graphController, routeController, systemController }) {
  const router = express.Router();

  // System & Health
  router.get('/health', systemController.health);
  router.get('/settings', systemController.getSettings);
  router.put('/settings', systemController.updateSettings);

  // Graph Management & Explorer
  router.get('/graph', graphController.getActive);
  router.get('/graphs', graphController.list);
  router.post('/graph/create', graphController.create);
  router.post('/graph/:id/activate', graphController.activate);
  router.post('/graph/reset', graphController.reset);
  router.get('/graph/stats', graphController.stats);
  router.get('/graph/components', graphController.components);
  router.post('/graph/traversal', graphController.traversal);
  router.post('/graph/import/osm', graphController.importOsm);

  router.post('/graph/nodes', graphController.addNode);
  router.delete('/graph/nodes/:id', graphController.removeNode);
  router.post('/graph/edges', graphController.addEdge);
  router.put('/graph/edges/:id', graphController.updateEdge);
  router.delete('/graph/edges/:id', graphController.removeEdge);

  // Traffic Simulation
  router.post('/traffic/update', graphController.updateTraffic);
  router.post('/roads/block', graphController.blockRoad);
  router.get('/traffic/events', graphController.getTrafficEvents);

  // Routing & Optimization (all executed in C++)
  router.post('/route/dijkstra', routeController.dijkstra);
  router.post('/route/astar', routeController.astar);
  router.post('/route/compare', routeController.compare);
  router.post('/route/alternatives', routeController.alternatives);
  router.post('/route/multistop', routeController.multiStop);

  // Benchmarks & History
  router.post('/benchmark', routeController.benchmark);
  router.get('/benchmarks', routeController.getBenchmarks);
  router.get('/history', routeController.getHistory);
  router.patch('/history/:id', routeController.saveHistory);
  router.delete('/history/:id', routeController.deleteHistory);

  return router;
}

module.exports = createApiRouter;
