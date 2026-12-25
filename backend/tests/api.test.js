process.env.NODE_ENV = 'test';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const createApp = require('../src/app');

let server;
let baseUrl;
let dbInstance;
let tmpDbPath;

before(async () => {
  tmpDbPath = path.join(os.tmpdir(), `routex_test_${Date.now()}.db`);
  const { app, db } = createApp({ dbPath: tmpDbPath });
  dbInstance = db;
  await new Promise((resolve) => {
    server = app.listen(0, '127.0.0.1', () => {
      baseUrl = `http://127.0.0.1:${server.address().port}`;
      resolve();
    });
  });
});

after(async () => {
  await new Promise((resolve) => server.close(resolve));
  dbInstance.close();
  for (const suffix of ['', '-wal', '-shm']) {
    const f = tmpDbPath + suffix;
    if (fs.existsSync(f)) fs.unlinkSync(f);
  }
});

async function jsonReq(endpoint, options = {}) {
  const resp = await fetch(`${baseUrl}${endpoint}`, {
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options,
  });
  const data = await resp.json();
  return { status: resp.status, data };
}

describe('RouteX Backend + C++ Engine + SQLite Integration Tests', () => {
  it('GET /api/health reports real C++ engine online and SQLite connected', async () => {
    const { status, data } = await jsonReq('/api/health');
    assert.equal(status, 200);
    assert.equal(data.ok, true);
    assert.equal(data.engine.available, true);
    assert.equal(data.database.connected, true);
    assert.equal(data.activeDataset.source, 'indore_illustrative');
  });

  it('GET /api/graph/stats computes stats via C++ engine', async () => {
    const { status, data } = await jsonReq('/api/graph/stats');
    assert.equal(status, 200);
    assert.equal(data.ok, true);
    assert.equal(data.stats.nodeCount, 16);
    assert.equal(data.stats.edgeCount, 31);
    assert.equal(data.stats.connectedComponents, 1);
  });

  it('POST /api/route/dijkstra and /astar return matching optimal costs and trace events', async () => {
    const body = { source: 'vijay_nagar', target: 'rau', objective: 'distance', trace: true };
    const d = await jsonReq('/api/route/dijkstra', { method: 'POST', body: JSON.stringify(body) });
    const a = await jsonReq('/api/route/astar', { method: 'POST', body: JSON.stringify(body) });

    assert.equal(d.status, 200);
    assert.equal(a.status, 200);
    assert.equal(d.data.route.found, true);
    assert.equal(a.data.route.found, true);
    assert.ok(Math.abs(d.data.route.totalCost - a.data.route.totalCost) < 1e-6);
    assert.ok(d.data.trace.length > 0);
    assert.ok(a.data.trace.length > 0);
  });

  it('POST /api/route/alternatives returns distinct valid routes', async () => {
    const { status, data } = await jsonReq('/api/route/alternatives', {
      method: 'POST',
      body: JSON.stringify({ source: 'vijay_nagar', target: 'airport', objective: 'distance', maxRoutes: 3 }),
    });
    assert.equal(status, 200);
    assert.ok(data.routes.length >= 2);
    assert.notDeepEqual(data.routes[0].path, data.routes[1].path);
  });

  it('POST /api/route/multistop runs exact Held-Karp optimization', async () => {
    const { status, data } = await jsonReq('/api/route/multistop', {
      method: 'POST',
      body: JSON.stringify({ stops: ['vijay_nagar', 'palasia', 'rajwada', 'airport'], objective: 'time' }),
    });
    assert.equal(status, 200);
    assert.equal(data.method, 'held_karp_exact');
    assert.equal(data.orderedStops.length, 4);
  });

  it('POST /api/roads/block prevents blocked road from appearing in calculated route', async () => {
    const block = await jsonReq('/api/roads/block', {
      method: 'POST',
      body: JSON.stringify({ edgeId: 'e_vn_pal', blocked: true }),
    });
    assert.equal(block.status, 200);

    const route = await jsonReq('/api/route/dijkstra', {
      method: 'POST',
      body: JSON.stringify({ source: 'vijay_nagar', target: 'palasia', objective: 'distance' }),
    });
    assert.equal(route.status, 200);
    assert.ok(!route.data.route.edgeIds.includes('e_vn_pal'));

    // Reopen road
    await jsonReq('/api/roads/block', {
      method: 'POST',
      body: JSON.stringify({ edgeId: 'e_vn_pal', blocked: false }),
    });
  });

  it('POST /api/traffic/update changes travel time metric cleanly', async () => {
    const res = await jsonReq('/api/traffic/update', {
      method: 'POST',
      body: JSON.stringify({ edgeId: 'e_mr10_sc', trafficLevel: 'heavy' }),
    });
    assert.equal(res.status, 200);
    assert.equal(res.data.edge.trafficLevel, 'heavy');
    assert.equal(res.data.edge.trafficFactor, 2.15);
  });

  it('Rejects invalid inputs and malformed JSON safely', async () => {
    const bad = await jsonReq('/api/route/dijkstra', {
      method: 'POST',
      body: JSON.stringify({ source: '', target: 'rau' }),
    });
    assert.equal(bad.status, 400);

    const missing = await jsonReq('/api/route/dijkstra', {
      method: 'POST',
      body: JSON.stringify({ source: 'nonexistent_a', target: 'rau' }),
    });
    assert.equal(missing.status, 404);

    const malformedResp = await fetch(`${baseUrl}/api/route/dijkstra`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{invalid-json',
    });
    assert.equal(malformedResp.status, 400);
  });

  it('POST /api/benchmark runs real C++ scaling benchmarks and persists to SQLite', async () => {
    const { status, data } = await jsonReq('/api/benchmark', {
      method: 'POST',
      body: JSON.stringify({ mode: 'scaling', objective: 'distance', gridSizes: [4, 6], iterations: 2 }),
    });
    assert.equal(status, 200);
    assert.equal(data.results.length, 2);
    assert.equal(data.results[0].optimalCostMatch, true);

    const hist = await jsonReq('/api/benchmarks');
    assert.equal(hist.status, 200);
    assert.ok(hist.data.benchmarks.length >= 1);
  });

  it('GET /api/history persists calculated routes and supports saving/deleting', async () => {
    const { status, data } = await jsonReq('/api/history');
    assert.equal(status, 200);
    assert.ok(data.history.length >= 2);
    const id = data.history[0].id;
    const saved = await jsonReq(`/api/history/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ saved: true, label: 'Morning Commute' }),
    });
    assert.equal(saved.status, 200);
    const savedList = await jsonReq('/api/history?saved=true');
    assert.ok(savedList.data.history.some((h) => h.id === id && h.label === 'Morning Commute'));
  });

  it('POST /api/graph/import/osm parses Overpass JSON into a routable graph', async () => {
    const osmSample = {
      name: 'Mini OSM Test',
      elements: [
        { type: 'node', id: 1, lat: 22.72, lon: 75.86, tags: { name: 'Alpha Jct' } },
        { type: 'node', id: 2, lat: 22.73, lon: 75.87, tags: { name: 'Beta Jct' } },
        { type: 'node', id: 3, lat: 22.74, lon: 75.88, tags: { name: 'Gamma Jct' } },
        { type: 'way', id: 10, nodes: [1, 2, 3], tags: { highway: 'primary', name: 'Test Arterial' } },
      ],
    };
    const { status, data } = await jsonReq('/api/graph/import/osm', {
      method: 'POST',
      body: JSON.stringify({ data: osmSample }),
    });
    assert.equal(status, 201);
    assert.equal(data.graph.source, 'osm_import');
    assert.ok(data.graph.nodes.length >= 2);
    assert.ok(data.graph.edges.length >= 1);

    // Restore Indore seed as active
    const reset = await jsonReq('/api/graph/reset', { method: 'POST' });
    assert.equal(reset.status, 200);
  });
});
