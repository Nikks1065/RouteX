const VALID_OBJECTIVES = new Set(['distance', 'time', 'traffic']);
const VALID_TRAFFIC = new Set(['low', 'moderate', 'heavy', 'blocked']);

function badRequest(msg) {
  const err = new Error(msg);
  err.status = 400;
  return err;
}

function validateRouteBody(body) {
  if (!body || typeof body !== 'object') throw badRequest('Request body must be a JSON object');
  if (typeof body.source !== 'string' || !body.source.trim()) throw badRequest('Valid source location id is required');
  if (typeof body.target !== 'string' || !body.target.trim()) throw badRequest('Valid destination location id is required');
  const objective = body.objective ? String(body.objective).toLowerCase() : 'distance';
  if (!VALID_OBJECTIVES.has(objective)) throw badRequest(`Invalid objective '${objective}'. Use distance, time, or traffic.`);
  return {
    source: body.source.trim(),
    target: body.target.trim(),
    objective,
    trace: Boolean(body.trace),
    maxRoutes: body.maxRoutes !== undefined ? Number(body.maxRoutes) : 3,
    record: body.record !== false,
  };
}

function validateNodeBody(body) {
  if (!body || typeof body !== 'object') throw badRequest('Request body must be a JSON object');
  if (typeof body.name !== 'string' || !body.name.trim()) throw badRequest('Location name is required');
  const lat = Number(body.lat);
  const lng = Number(body.lng);
  if (!Number.isFinite(lat) || lat < -90 || lat > 90) throw badRequest('Latitude must be between -90 and 90');
  if (!Number.isFinite(lng) || lng < -180 || lng > 180) throw badRequest('Longitude must be between -180 and 180');
  return {
    id: body.id ? String(body.id).trim() : undefined,
    name: body.name.trim(),
    lat,
    lng,
    zone: body.zone ? String(body.zone).trim() : 'Custom',
  };
}

function validateEdgeBody(body) {
  if (!body || typeof body !== 'object') throw badRequest('Request body must be a JSON object');
  if (typeof body.from !== 'string' || !body.from.trim()) throw badRequest('from node id is required');
  if (typeof body.to !== 'string' || !body.to.trim()) throw badRequest('to node id is required');
  if (body.distanceKm !== undefined && (!Number.isFinite(Number(body.distanceKm)) || Number(body.distanceKm) < 0)) {
    throw badRequest('distanceKm must be a non-negative number');
  }
  if (body.trafficLevel && !VALID_TRAFFIC.has(String(body.trafficLevel))) {
    throw badRequest('trafficLevel must be low, moderate, heavy, or blocked');
  }
  return body;
}

function validateTrafficBody(body) {
  if (!body || typeof body !== 'object') throw badRequest('Request body must be a JSON object');
  if (typeof body.edgeId !== 'string' || !body.edgeId.trim()) throw badRequest('edgeId is required');
  if (body.trafficLevel !== undefined && !VALID_TRAFFIC.has(String(body.trafficLevel))) {
    throw badRequest('trafficLevel must be low, moderate, heavy, or blocked');
  }
  if (body.trafficFactor !== undefined && (!Number.isFinite(Number(body.trafficFactor)) || Number(body.trafficFactor) < 1)) {
    throw badRequest('trafficFactor must be >= 1.0');
  }
  return {
    edgeId: body.edgeId.trim(),
    trafficLevel: body.trafficLevel,
    trafficFactor: body.trafficFactor !== undefined ? Number(body.trafficFactor) : undefined,
    blocked: body.blocked,
  };
}

module.exports = {
  VALID_OBJECTIVES,
  VALID_TRAFFIC,
  badRequest,
  validateRouteBody,
  validateNodeBody,
  validateEdgeBody,
  validateTrafficBody,
};
