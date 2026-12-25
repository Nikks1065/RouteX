const config = require('../config');

function haversineKm(lat1, lng1, lat2, lng2) {
  const toRad = (d) => (d * Math.PI) / 180;
  const R = 6371.0;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(Math.max(0, 1 - a)));
}

function defaultSpeedForHighway(highwayTag) {
  const map = {
    motorway: 75,
    trunk: 60,
    primary: 45,
    secondary: 38,
    tertiary: 32,
    residential: 24,
    service: 18,
  };
  return map[highwayTag] || 32;
}

/**
 * Converts OpenStreetMap Overpass JSON ({ elements: [...] }) or GeoJSON
 * FeatureCollection into a RouteX graph preserving exact geographic coordinates.
 */
function parseOsmPayload(payload) {
  if (payload && Array.isArray(payload.elements)) {
    return parseOverpassJson(payload);
  }
  if (payload && payload.type === 'FeatureCollection' && Array.isArray(payload.features)) {
    return parseGeoJsonRoads(payload);
  }
  const err = new Error('Unsupported OSM payload. Provide Overpass JSON ({ elements }) or GeoJSON FeatureCollection.');
  err.status = 400;
  throw err;
}

function parseOverpassJson(overpass) {
  const osmNodes = new Map();
  const ways = [];

  for (const el of overpass.elements) {
    if (el.type === 'node' && typeof el.lat === 'number' && typeof el.lon === 'number') {
      osmNodes.set(el.id, {
        id: `osm_${el.id}`,
        lat: el.lat,
        lng: el.lon,
        name: el.tags?.name || el.tags?.ref || `Intersection ${String(el.id).slice(-5)}`,
        zone: el.tags?.highway || 'OSM',
      });
    } else if (el.type === 'way' && Array.isArray(el.nodes) && el.nodes.length >= 2) {
      ways.push(el);
    }
  }

  // Track node degree across ways so we preserve true intersections + endpoints
  const refCount = new Map();
  for (const w of ways) {
    for (let i = 0; i < w.nodes.length; i++) {
      const nid = w.nodes[i];
      refCount.set(nid, (refCount.get(nid) || 0) + (i === 0 || i === w.nodes.length - 1 ? 2 : 1));
    }
  }

  const usedNodes = new Map();
  const edges = [];
  let edgeIdx = 0;

  for (const w of ways) {
    const hw = w.tags?.highway || 'road';
    const roadName = w.tags?.name || w.tags?.ref || `${hw} road`;
    const speedKmh = defaultSpeedForHighway(hw);
    const oneway = w.tags?.oneway === 'yes' || w.tags?.oneway === '1';

    let segmentStart = null;
    let accumKm = 0;
    let prev = null;

    for (let i = 0; i < w.nodes.length; i++) {
      const nid = w.nodes[i];
      const pt = osmNodes.get(nid);
      if (!pt) continue;

      if (prev) {
        accumKm += haversineKm(prev.lat, prev.lng, pt.lat, pt.lng);
      }

      const isIntersectionOrEnd = i === 0 || i === w.nodes.length - 1 || (refCount.get(nid) || 0) >= 2;
      if (!segmentStart) {
        segmentStart = pt;
        usedNodes.set(pt.id, pt);
        accumKm = 0;
      } else if (isIntersectionOrEnd && pt.id !== segmentStart.id) {
        usedNodes.set(pt.id, pt);
        const distKm = Math.max(0.02, Number(accumKm.toFixed(4)));
        const baseTimeMin = Number(((distKm / speedKmh) * 60).toFixed(2));
        edges.push({
          id: `osm_e_${edgeIdx++}`,
          from: segmentStart.id,
          to: pt.id,
          distanceKm: distKm,
          baseTimeMin,
          trafficLevel: 'low',
          trafficFactor: 1.0,
          blocked: false,
          roadName,
          bidirectional: !oneway,
        });
        segmentStart = pt;
        accumKm = 0;
      }
      prev = pt;
    }
  }

  const nodes = Array.from(usedNodes.values());
  if (nodes.length === 0 || edges.length === 0) {
    const err = new Error('No routable road intersections/segments found in the OSM payload.');
    err.status = 400;
    throw err;
  }

  const avgLat = nodes.reduce((s, n) => s + n.lat, 0) / nodes.length;
  const avgLng = nodes.reduce((s, n) => s + n.lng, 0) / nodes.length;

  return {
    name: overpass.name || 'Imported OSM Road Network',
    source: 'osm_import',
    description: 'Road geometry imported from OpenStreetMap Overpass data. Traffic levels are simulated (not live).',
    city: overpass.city || 'OSM Region',
    center: { lat: avgLat, lng: avgLng },
    nodes,
    edges,
  };
}

function parseGeoJsonRoads(fc) {
  const coordToNode = new Map();
  const nodes = [];
  const edges = [];
  let nodeIdx = 0;
  let edgeIdx = 0;

  const getOrCreate = (lng, lat, label) => {
    const key = `${lat.toFixed(6)},${lng.toFixed(6)}`;
    if (coordToNode.has(key)) return coordToNode.get(key);
    const node = {
      id: `gj_${nodeIdx++}`,
      name: label || `Junction ${nodeIdx}`,
      lat,
      lng,
      zone: 'OSM/GeoJSON',
    };
    coordToNode.set(key, node);
    nodes.push(node);
    return node;
  };

  for (const feat of fc.features) {
    const geom = feat?.geometry;
    if (!geom || geom.type !== 'LineString' || !Array.isArray(geom.coordinates) || geom.coordinates.length < 2) {
      continue;
    }
    const props = feat.properties || {};
    const roadName = props.name || props.roadName || 'Imported Segment';
    const hw = props.highway || 'tertiary';
    const speedKmh = defaultSpeedForHighway(hw);
    const oneway = props.oneway === true || props.oneway === 'yes';

    const coords = geom.coordinates;
    const start = getOrCreate(Number(coords[0][0]), Number(coords[0][1]), props.fromName);
    const end = getOrCreate(Number(coords[coords.length - 1][0]), Number(coords[coords.length - 1][1]), props.toName);

    let distKm = 0;
    for (let i = 1; i < coords.length; i++) {
      distKm += haversineKm(
        Number(coords[i - 1][1]),
        Number(coords[i - 1][0]),
        Number(coords[i][1]),
        Number(coords[i][0])
      );
    }
    distKm = Math.max(0.02, Number(distKm.toFixed(4)));
    edges.push({
      id: `gj_e_${edgeIdx++}`,
      from: start.id,
      to: end.id,
      distanceKm: distKm,
      baseTimeMin: Number(((distKm / speedKmh) * 60).toFixed(2)),
      trafficLevel: 'low',
      trafficFactor: 1.0,
      blocked: false,
      roadName,
      bidirectional: !oneway,
    });
  }

  if (nodes.length === 0 || edges.length === 0) {
    const err = new Error('GeoJSON contained no valid LineString road features.');
    err.status = 400;
    throw err;
  }

  const avgLat = nodes.reduce((s, n) => s + n.lat, 0) / nodes.length;
  const avgLng = nodes.reduce((s, n) => s + n.lng, 0) / nodes.length;
  return {
    name: fc.name || 'Imported GeoJSON Road Network',
    source: 'osm_import',
    description: 'Road geometry imported from GeoJSON. Traffic levels are simulated (not live).',
    city: fc.city || 'GeoJSON Region',
    center: { lat: avgLat, lng: avgLng },
    nodes,
    edges,
  };
}

class GraphService {
  constructor(db, engine) {
    this.db = db;
    this.engine = engine;
  }

  getActiveGraph() {
    return this.db.getActiveGraph();
  }

  listGraphs() {
    return this.db.listGraphs();
  }

  createGraph(payload, setActive = true) {
    const id = this.db.createGraph(payload, setActive);
    return this.db.getGraphById(id);
  }

  activateGraph(graphId) {
    if (!this.db.setActiveGraph(graphId)) {
      const err = new Error(`Graph ${graphId} not found`);
      err.status = 404;
      throw err;
    }
    return this.db.getGraphById(graphId);
  }

  resetDefault() {
    const id = this.db.resetToIndoreSeed();
    return this.db.getGraphById(id);
  }

  async getStats() {
    const graph = this.db.getActiveGraph();
    const engineRes = await this.engine.execute({
      command: 'stats',
      graph: { nodes: graph.nodes, edges: graph.edges },
    });
    if (!engineRes.ok) {
      const err = new Error(engineRes.error || 'Failed to compute graph stats');
      err.status = 502;
      throw err;
    }
    const history = this.db.getHistory(100, false);
    const avgRouteDistanceKm =
      history.length > 0
        ? history.reduce((sum, h) => sum + h.totalDistanceKm, 0) / history.length
        : 0;

    return {
      graphId: graph.id,
      graphName: graph.name,
      source: graph.source,
      city: graph.city,
      ...engineRes.stats,
      activeRoutesCalculated: history.length,
      savedRoutesCount: history.filter((h) => h.saved).length,
      avgRouteDistanceKm,
    };
  }

  addNode(nodeInput) {
    const graph = this.db.getActiveGraph();
    const id =
      nodeInput.id ||
      String(nodeInput.name)
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_|_$/g, '') ||
      `loc_${Date.now()}`;
    if (graph.nodes.some((n) => n.id === id)) {
      const err = new Error(`Location with id '${id}' already exists`);
      err.status = 409;
      throw err;
    }
    const node = {
      id,
      name: String(nodeInput.name).trim(),
      lat: Number(nodeInput.lat),
      lng: Number(nodeInput.lng),
      zone: String(nodeInput.zone || 'Custom').trim(),
    };
    this.db.addNode(graph.id, node);
    return node;
  }

  removeNode(nodeId) {
    const graph = this.db.getActiveGraph();
    if (!this.db.removeNode(graph.id, nodeId)) {
      const err = new Error(`Location '${nodeId}' not found`);
      err.status = 404;
      throw err;
    }
    return { removed: nodeId };
  }

  addEdge(edgeInput) {
    const graph = this.db.getActiveGraph();
    const fromNode = graph.nodes.find((n) => n.id === edgeInput.from);
    const toNode = graph.nodes.find((n) => n.id === edgeInput.to);
    if (!fromNode || !toNode) {
      const err = new Error('Both source and destination nodes must exist in the active graph');
      err.status = 400;
      throw err;
    }
    if (edgeInput.from === edgeInput.to) {
      const err = new Error('Self-loop edges are not allowed');
      err.status = 400;
      throw err;
    }
    const straightKm = haversineKm(fromNode.lat, fromNode.lng, toNode.lat, toNode.lng);
    const distanceKm =
      edgeInput.distanceKm !== undefined && Number(edgeInput.distanceKm) > 0
        ? Number(edgeInput.distanceKm)
        : Number(Math.max(0.1, straightKm * 1.15).toFixed(2));
    const baseTimeMin =
      edgeInput.baseTimeMin !== undefined && Number(edgeInput.baseTimeMin) > 0
        ? Number(edgeInput.baseTimeMin)
        : Number(((distanceKm / 32) * 60).toFixed(2));
    const trafficLevel = edgeInput.trafficLevel || 'low';
    const edge = {
      id: edgeInput.id || `e_${edgeInput.from}_${edgeInput.to}_${Date.now().toString(36)}`,
      from: edgeInput.from,
      to: edgeInput.to,
      distanceKm,
      baseTimeMin,
      trafficLevel,
      trafficFactor: Number(edgeInput.trafficFactor ?? config.trafficFactors[trafficLevel] ?? 1.0),
      blocked: Boolean(edgeInput.blocked || trafficLevel === 'blocked'),
      roadName: String(edgeInput.roadName || `${fromNode.name} - ${toNode.name}`),
      bidirectional: edgeInput.bidirectional !== false,
    };
    this.db.addEdge(graph.id, edge);
    return edge;
  }

  updateEdge(edgeId, updates) {
    const graph = this.db.getActiveGraph();
    const updated = this.db.updateEdge(graph.id, edgeId, updates);
    if (!updated) {
      const err = new Error(`Road edge '${edgeId}' not found`);
      err.status = 404;
      throw err;
    }
    return updated;
  }

  removeEdge(edgeId) {
    const graph = this.db.getActiveGraph();
    if (!this.db.removeEdge(graph.id, edgeId)) {
      const err = new Error(`Road edge '${edgeId}' not found`);
      err.status = 404;
      throw err;
    }
    return { removed: edgeId };
  }

  async getTraversal(algorithm, startId, ignoreBlocked = false) {
    const graph = this.db.getActiveGraph();
    const res = await this.engine.execute({
      command: 'traversal',
      algorithm,
      start: startId,
      ignoreBlocked,
      graph: { nodes: graph.nodes, edges: graph.edges },
    });
    if (!res.ok) {
      const err = new Error(res.error || 'Traversal failed');
      err.status = 400;
      throw err;
    }
    return res;
  }

  async getComponents(ignoreBlocked = false) {
    const graph = this.db.getActiveGraph();
    return this.engine.execute({
      command: 'components',
      ignoreBlocked,
      graph: { nodes: graph.nodes, edges: graph.edges },
    });
  }

  getTrafficEvents(limit = 30) {
    const graph = this.db.getActiveGraph();
    return this.db.getTrafficEvents(graph.id, limit);
  }

  async importOsm(body) {
    if (body.bbox && Array.isArray(body.bbox) && body.bbox.length === 4) {
      const [south, west, north, east] = body.bbox.map(Number);
      if ([south, west, north, east].some((v) => !Number.isFinite(v))) {
        const err = new Error('Invalid bounding box coordinates');
        err.status = 400;
        throw err;
      }
      if (Math.abs(north - south) > 0.15 || Math.abs(east - west) > 0.15) {
        const err = new Error('Bounding box is too large (max ~0.15° per side for fast road graph extraction).');
        err.status = 400;
        throw err;
      }
      const query = `[out:json][timeout:20];way["highway"~"^(motorway|trunk|primary|secondary|tertiary|residential)$"](${south},${west},${north},${east});(._;>;);out body;`;
      const resp = await fetch(config.overpassUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: `data=${encodeURIComponent(query)}`,
        signal: AbortSignal.timeout(22000),
      });
      if (!resp.ok) {
        const err = new Error(`Overpass API request failed with HTTP ${resp.status}`);
        err.status = 502;
        throw err;
      }
      const overpassData = await resp.json();
      if (body.name) overpassData.name = body.name;
      if (body.city) overpassData.city = body.city;
      const parsed = parseOsmPayload(overpassData);
      return this.createGraph(parsed, true);
    }

    const parsed = parseOsmPayload(body.data || body);
    if (body.name) parsed.name = body.name;
    if (body.city) parsed.city = body.city;
    return this.createGraph(parsed, true);
  }
}

module.exports = GraphService;
