const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const config = require('../config');

class RouteXDatabase {
  constructor(dbPath) {
    this.dbPath = dbPath;
    if (dbPath !== ':memory:') {
      fs.mkdirSync(path.dirname(dbPath), { recursive: true });
    }
    this.db = new DatabaseSync(dbPath);
    this.db.exec('PRAGMA journal_mode = WAL;');
    this.db.exec('PRAGMA foreign_keys = ON;');
    this.migrate();
    this.ensureDefaultGraph();
  }

  migrate() {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS graphs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        source TEXT NOT NULL DEFAULT 'custom',
        description TEXT DEFAULT '',
        city TEXT DEFAULT '',
        center_lat REAL DEFAULT 22.7196,
        center_lng REAL DEFAULT 75.8577,
        is_active INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS nodes (
        graph_id INTEGER NOT NULL,
        id TEXT NOT NULL,
        name TEXT NOT NULL,
        lat REAL NOT NULL,
        lng REAL NOT NULL,
        zone TEXT DEFAULT '',
        PRIMARY KEY (graph_id, id),
        FOREIGN KEY (graph_id) REFERENCES graphs(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS edges (
        graph_id INTEGER NOT NULL,
        id TEXT NOT NULL,
        from_node TEXT NOT NULL,
        to_node TEXT NOT NULL,
        distance_km REAL NOT NULL,
        base_time_min REAL NOT NULL,
        traffic_factor REAL NOT NULL DEFAULT 1.0,
        traffic_level TEXT NOT NULL DEFAULT 'low',
        blocked INTEGER NOT NULL DEFAULT 0,
        road_name TEXT DEFAULT '',
        bidirectional INTEGER NOT NULL DEFAULT 1,
        PRIMARY KEY (graph_id, id),
        FOREIGN KEY (graph_id) REFERENCES graphs(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS route_history (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        graph_id INTEGER NOT NULL,
        algorithm TEXT NOT NULL,
        objective TEXT NOT NULL,
        source_id TEXT NOT NULL,
        target_id TEXT NOT NULL,
        path_json TEXT NOT NULL,
        edge_ids_json TEXT NOT NULL,
        total_distance_km REAL NOT NULL,
        total_time_min REAL NOT NULL,
        total_traffic_exposure REAL NOT NULL,
        total_cost REAL NOT NULL,
        visited_nodes INTEGER NOT NULL,
        edges_relaxed INTEGER NOT NULL DEFAULT 0,
        execution_time_ms REAL NOT NULL,
        saved INTEGER NOT NULL DEFAULT 0,
        label TEXT DEFAULT '',
        created_at TEXT NOT NULL,
        FOREIGN KEY (graph_id) REFERENCES graphs(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS traffic_events (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        graph_id INTEGER NOT NULL,
        edge_id TEXT NOT NULL,
        road_name TEXT DEFAULT '',
        traffic_level TEXT NOT NULL,
        traffic_factor REAL NOT NULL,
        blocked INTEGER NOT NULL,
        created_at TEXT NOT NULL,
        FOREIGN KEY (graph_id) REFERENCES graphs(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS benchmark_runs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        graph_id INTEGER,
        mode TEXT NOT NULL,
        objective TEXT NOT NULL,
        iterations INTEGER NOT NULL,
        hardware_info TEXT NOT NULL,
        results_json TEXT NOT NULL,
        peak_rss_bytes INTEGER DEFAULT 0,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
    `);
  }

  ensureDefaultGraph() {
    const existing = this.db.prepare('SELECT id FROM graphs WHERE is_active = 1 LIMIT 1').get();
    if (existing) return existing.id;
    const anyGraph = this.db.prepare('SELECT id FROM graphs LIMIT 1').get();
    if (anyGraph) {
      this.db.prepare('UPDATE graphs SET is_active = 1 WHERE id = ?').run(anyGraph.id);
      return anyGraph.id;
    }
    const seedRaw = fs.readFileSync(config.seedPath, 'utf8');
    const seed = JSON.parse(seedRaw);
    return this.createGraph(seed, true);
  }

  createGraph(payload, setActive = true) {
    const now = new Date().toISOString();
    const tx = () => {
      if (setActive) {
        this.db.prepare('UPDATE graphs SET is_active = 0').run();
      }
      const res = this.db.prepare(`
        INSERT INTO graphs (name, source, description, city, center_lat, center_lng, is_active, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        payload.name || 'Custom Network',
        payload.source || 'custom',
        payload.description || '',
        payload.city || '',
        Number(payload.center?.lat ?? 22.7196),
        Number(payload.center?.lng ?? 75.8577),
        setActive ? 1 : 0,
        now,
        now
      );
      const graphId = Number(res.lastInsertRowid);

      const insertNode = this.db.prepare(`
        INSERT OR REPLACE INTO nodes (graph_id, id, name, lat, lng, zone)
        VALUES (?, ?, ?, ?, ?, ?)
      `);
      for (const n of payload.nodes || []) {
        insertNode.run(graphId, String(n.id), String(n.name || n.id), Number(n.lat), Number(n.lng), String(n.zone || ''));
      }

      const insertEdge = this.db.prepare(`
        INSERT OR REPLACE INTO edges (graph_id, id, from_node, to_node, distance_km, base_time_min, traffic_factor, traffic_level, blocked, road_name, bidirectional)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (let i = 0; i < (payload.edges || []).length; i++) {
        const e = payload.edges[i];
        const level = e.trafficLevel || (e.blocked ? 'blocked' : 'low');
        const factor = Number(e.trafficFactor ?? config.trafficFactors[level] ?? 1.0);
        const dist = Number(e.distanceKm ?? e.distance ?? 0);
        const timeMin = Number(e.baseTimeMin ?? e.timeMin ?? (dist > 0 ? (dist / 32) * 60 : 0));
        const id = String(e.id || `${e.from}__${e.to}_${i}`);
        insertEdge.run(
          graphId,
          id,
          String(e.from),
          String(e.to),
          dist,
          timeMin,
          Math.max(1.0, factor),
          level,
          e.blocked ? 1 : 0,
          String(e.roadName || ''),
          e.bidirectional === false ? 0 : 1
        );
      }
      return graphId;
    };

    this.db.exec('BEGIN');
    try {
      const id = tx();
      this.db.exec('COMMIT');
      return id;
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }
  }

  listGraphs() {
    return this.db.prepare(`
      SELECT g.*,
        (SELECT COUNT(*) FROM nodes n WHERE n.graph_id = g.id) AS node_count,
        (SELECT COUNT(*) FROM edges e WHERE e.graph_id = g.id) AS edge_count
      FROM graphs g
      ORDER BY g.is_active DESC, g.id DESC
    `).all();
  }

  getActiveGraph() {
    let row = this.db.prepare('SELECT * FROM graphs WHERE is_active = 1 LIMIT 1').get();
    if (!row) {
      this.ensureDefaultGraph();
      row = this.db.prepare('SELECT * FROM graphs WHERE is_active = 1 LIMIT 1').get();
    }
    return this.getGraphById(row.id);
  }

  getGraphById(graphId) {
    const meta = this.db.prepare('SELECT * FROM graphs WHERE id = ?').get(graphId);
    if (!meta) return null;

    const nodes = this.db.prepare('SELECT id, name, lat, lng, zone FROM nodes WHERE graph_id = ? ORDER BY name ASC').all(graphId);
    const edgeRows = this.db.prepare('SELECT * FROM edges WHERE graph_id = ? ORDER BY id ASC').all(graphId);
    const edges = edgeRows.map((e) => ({
      id: e.id,
      from: e.from_node,
      to: e.to_node,
      distanceKm: e.distance_km,
      baseTimeMin: e.base_time_min,
      trafficFactor: e.traffic_factor,
      trafficLevel: e.traffic_level,
      blocked: Boolean(e.blocked),
      roadName: e.road_name,
      bidirectional: Boolean(e.bidirectional),
    }));

    return {
      id: meta.id,
      name: meta.name,
      source: meta.source,
      description: meta.description,
      city: meta.city,
      center: { lat: meta.center_lat, lng: meta.center_lng },
      isActive: Boolean(meta.is_active),
      createdAt: meta.created_at,
      updatedAt: meta.updated_at,
      nodes,
      edges,
    };
  }

  setActiveGraph(graphId) {
    const exists = this.db.prepare('SELECT id FROM graphs WHERE id = ?').get(graphId);
    if (!exists) return false;
    this.db.exec('BEGIN');
    try {
      this.db.prepare('UPDATE graphs SET is_active = 0').run();
      this.db.prepare('UPDATE graphs SET is_active = 1, updated_at = ? WHERE id = ?').run(new Date().toISOString(), graphId);
      this.db.exec('COMMIT');
      return true;
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }
  }

  resetToIndoreSeed() {
    const seed = JSON.parse(fs.readFileSync(config.seedPath, 'utf8'));
    const existingSeed = this.db.prepare("SELECT id FROM graphs WHERE source = 'indore_illustrative' ORDER BY id ASC LIMIT 1").get();
    if (existingSeed) {
      this.db.prepare('DELETE FROM graphs WHERE id = ?').run(existingSeed.id);
    }
    return this.createGraph(seed, true);
  }

  addNode(graphId, node) {
    this.db.prepare(`
      INSERT INTO nodes (graph_id, id, name, lat, lng, zone)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(graphId, node.id, node.name, Number(node.lat), Number(node.lng), node.zone || '');
    this.touchGraph(graphId);
    return node;
  }

  removeNode(graphId, nodeId) {
    this.db.exec('BEGIN');
    try {
      this.db.prepare('DELETE FROM edges WHERE graph_id = ? AND (from_node = ? OR to_node = ?)').run(graphId, nodeId, nodeId);
      const res = this.db.prepare('DELETE FROM nodes WHERE graph_id = ? AND id = ?').run(graphId, nodeId);
      this.touchGraph(graphId);
      this.db.exec('COMMIT');
      return res.changes > 0;
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }
  }

  addEdge(graphId, edge) {
    const level = edge.trafficLevel || (edge.blocked ? 'blocked' : 'low');
    const factor = Number(edge.trafficFactor ?? config.trafficFactors[level] ?? 1.0);
    const dist = Number(edge.distanceKm);
    const baseTimeMin = Number(edge.baseTimeMin ?? (dist > 0 ? (dist / 32) * 60 : 0));
    this.db.prepare(`
      INSERT INTO edges (graph_id, id, from_node, to_node, distance_km, base_time_min, traffic_factor, traffic_level, blocked, road_name, bidirectional)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      graphId,
      edge.id,
      edge.from,
      edge.to,
      dist,
      baseTimeMin,
      Math.max(1.0, factor),
      level,
      edge.blocked ? 1 : 0,
      edge.roadName || '',
      edge.bidirectional === false ? 0 : 1
    );
    this.touchGraph(graphId);
    return edge;
  }

  updateEdge(graphId, edgeId, updates) {
    const cur = this.db.prepare('SELECT * FROM edges WHERE graph_id = ? AND id = ?').get(graphId, edgeId);
    if (!cur) return null;

    const trafficLevel = updates.trafficLevel ?? cur.traffic_level;
    const blocked = updates.blocked !== undefined ? (updates.blocked ? 1 : 0) : (trafficLevel === 'blocked' ? 1 : cur.blocked);
    const trafficFactor = updates.trafficFactor !== undefined
      ? Math.max(1.0, Number(updates.trafficFactor))
      : (updates.trafficLevel !== undefined ? (config.trafficFactors[trafficLevel] ?? 1.0) : cur.traffic_factor);
    const distanceKm = updates.distanceKm !== undefined ? Number(updates.distanceKm) : cur.distance_km;
    const baseTimeMin = updates.baseTimeMin !== undefined ? Number(updates.baseTimeMin) : cur.base_time_min;
    const roadName = updates.roadName !== undefined ? String(updates.roadName) : cur.road_name;

    this.db.prepare(`
      UPDATE edges
      SET distance_km = ?, base_time_min = ?, traffic_factor = ?, traffic_level = ?, blocked = ?, road_name = ?
      WHERE graph_id = ? AND id = ?
    `).run(distanceKm, baseTimeMin, trafficFactor, trafficLevel, blocked, roadName, graphId, edgeId);

    if (updates.trafficLevel !== undefined || updates.blocked !== undefined) {
      this.db.prepare(`
        INSERT INTO traffic_events (graph_id, edge_id, road_name, traffic_level, traffic_factor, blocked, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run(graphId, edgeId, roadName, trafficLevel, trafficFactor, blocked, new Date().toISOString());
    }

    this.touchGraph(graphId);
    return {
      id: edgeId,
      from: cur.from_node,
      to: cur.to_node,
      distanceKm,
      baseTimeMin,
      trafficFactor,
      trafficLevel,
      blocked: Boolean(blocked),
      roadName,
      bidirectional: Boolean(cur.bidirectional),
    };
  }

  removeEdge(graphId, edgeId) {
    const res = this.db.prepare('DELETE FROM edges WHERE graph_id = ? AND id = ?').run(graphId, edgeId);
    if (res.changes > 0) this.touchGraph(graphId);
    return res.changes > 0;
  }

  touchGraph(graphId) {
    this.db.prepare('UPDATE graphs SET updated_at = ? WHERE id = ?').run(new Date().toISOString(), graphId);
  }

  recordRoute(graphId, route, extra = {}) {
    const now = new Date().toISOString();
    const res = this.db.prepare(`
      INSERT INTO route_history (
        graph_id, algorithm, objective, source_id, target_id, path_json, edge_ids_json,
        total_distance_km, total_time_min, total_traffic_exposure, total_cost,
        visited_nodes, edges_relaxed, execution_time_ms, saved, label, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      graphId,
      route.algorithm,
      route.objective,
      route.path[0] || '',
      route.path[route.path.length - 1] || '',
      JSON.stringify(route.path || []),
      JSON.stringify(route.edgeIds || []),
      Number(route.totalDistanceKm || 0),
      Number(route.totalTimeMin || 0),
      Number(route.totalTrafficExposure || 0),
      Number(route.totalCost || 0),
      Number(route.visitedNodes || 0),
      Number(route.edgesRelaxed || 0),
      Number(route.executionTimeMs || 0),
      extra.saved ? 1 : 0,
      extra.label || '',
      now
    );
    return Number(res.lastInsertRowid);
  }

  getHistory(limit = 50, savedOnly = false) {
    const sql = savedOnly
      ? 'SELECT * FROM route_history WHERE saved = 1 ORDER BY id DESC LIMIT ?'
      : 'SELECT * FROM route_history ORDER BY id DESC LIMIT ?';
    return this.db.prepare(sql).all(limit).map((r) => ({
      id: r.id,
      graphId: r.graph_id,
      algorithm: r.algorithm,
      objective: r.objective,
      source: r.source_id,
      target: r.target_id,
      path: JSON.parse(r.path_json),
      edgeIds: JSON.parse(r.edge_ids_json),
      totalDistanceKm: r.total_distance_km,
      totalTimeMin: r.total_time_min,
      totalTrafficExposure: r.total_traffic_exposure,
      totalCost: r.total_cost,
      visitedNodes: r.visited_nodes,
      edgesRelaxed: r.edges_relaxed,
      executionTimeMs: r.execution_time_ms,
      saved: Boolean(r.saved),
      label: r.label,
      createdAt: r.created_at,
    }));
  }

  toggleSaveHistory(id, saved, label) {
    const row = this.db.prepare('SELECT id FROM route_history WHERE id = ?').get(id);
    if (!row) return false;
    this.db.prepare('UPDATE route_history SET saved = ?, label = COALESCE(?, label) WHERE id = ?')
      .run(saved ? 1 : 0, label ?? null, id);
    return true;
  }

  deleteHistory(id) {
    const res = this.db.prepare('DELETE FROM route_history WHERE id = ?').run(id);
    return res.changes > 0;
  }

  getTrafficEvents(graphId, limit = 30) {
    return this.db.prepare(`
      SELECT * FROM traffic_events WHERE graph_id = ? ORDER BY id DESC LIMIT ?
    `).all(graphId, limit).map((e) => ({
      id: e.id,
      edgeId: e.edge_id,
      roadName: e.road_name,
      trafficLevel: e.traffic_level,
      trafficFactor: e.traffic_factor,
      blocked: Boolean(e.blocked),
      createdAt: e.created_at,
    }));
  }

  recordBenchmark(graphId, mode, objective, iterations, hardwareInfo, results, peakRssBytes) {
    const now = new Date().toISOString();
    const res = this.db.prepare(`
      INSERT INTO benchmark_runs (graph_id, mode, objective, iterations, hardware_info, results_json, peak_rss_bytes, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(graphId ?? null, mode, objective, iterations, JSON.stringify(hardwareInfo), JSON.stringify(results), peakRssBytes || 0, now);
    return Number(res.lastInsertRowid);
  }

  getBenchmarks(limit = 20) {
    return this.db.prepare('SELECT * FROM benchmark_runs ORDER BY id DESC LIMIT ?').all(limit).map((b) => ({
      id: b.id,
      graphId: b.graph_id,
      mode: b.mode,
      objective: b.objective,
      iterations: b.iterations,
      hardwareInfo: JSON.parse(b.hardware_info),
      results: JSON.parse(b.results_json),
      peakRssBytes: b.peak_rss_bytes,
      createdAt: b.created_at,
    }));
  }

  getSettings() {
    const rows = this.db.prepare('SELECT key, value FROM settings').all();
    const out = {};
    for (const r of rows) {
      try { out[r.key] = JSON.parse(r.value); } catch { out[r.key] = r.value; }
    }
    return out;
  }

  setSetting(key, value) {
    this.db.prepare(`
      INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?)
      ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at
    `).run(key, JSON.stringify(value), new Date().toISOString());
  }

  close() {
    this.db.close();
  }
}

module.exports = RouteXDatabase;
