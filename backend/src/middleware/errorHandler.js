function errorHandler(err, req, res, _next) {
  if (err && err.type === 'entity.parse.failed') {
    return res.status(400).json({
      ok: false,
      error: 'Malformed JSON in request body',
      code: 'MALFORMED_JSON',
    });
  }
  const status = err.status || 500;
  const payload = {
    ok: false,
    error: err.message || 'Internal server error',
    code: err.code || (status === 400 ? 'BAD_REQUEST' : status === 404 ? 'NOT_FOUND' : 'INTERNAL_ERROR'),
  };
  if (process.env.NODE_ENV !== 'production' && status >= 500) {
    console.error('[RouteX API Error]', err);
  }
  return res.status(status).json(payload);
}

module.exports = errorHandler;
