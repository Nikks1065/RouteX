const express = require('express');
const cors = require('cors');
const morgan = require('morgan');
const path = require('node:path');
const fs = require('node:fs');

const config = require('./config');
const RouteXDatabase = require('./db/database');
const EngineService = require('./services/engineService');
const GraphService = require('./services/graphService');
const RouteService = require('./services/routeService');
const createGraphController = require('./controllers/graphController');
const createRouteController = require('./controllers/routeController');
const createSystemController = require('./controllers/systemController');
const createApiRouter = require('./routes/api');
const errorHandler = require('./middleware/errorHandler');

function createApp(options = {}) {
  const db = options.db || new RouteXDatabase(options.dbPath || config.dbPath);
  const engine = options.engine || new EngineService(options.enginePath || config.enginePath, config.engineTimeoutMs);

  const graphService = new GraphService(db, engine);
  const routeService = new RouteService(db, engine);

  const graphController = createGraphController(graphService);
  const routeController = createRouteController(routeService, db);
  const systemController = createSystemController(db, engine);

  const app = express();

  const corsOrigins = config.corsOrigin === '*'
    ? true
    : config.corsOrigin.split(',').map((s) => s.trim());

  app.use(cors({ origin: corsOrigins, credentials: false }));
  app.use(express.json({ limit: '5mb' }));
  if (config.nodeEnv !== 'test') {
    app.use(morgan('dev'));
  }

  app.use('/api', createApiRouter({ graphController, routeController, systemController }));

  // Serve built frontend in production if present
  const distDir = path.resolve(__dirname, '../../frontend/dist');
  if (fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get(/^(?!\/api).*/, (req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    app.get('/', (req, res) => {
      res.json({
        name: 'RouteX API',
        status: 'running',
        docs: '/api/health',
      });
    });
  }

  app.use('/api/*', (req, res) => {
    res.status(404).json({ ok: false, error: `API endpoint not found: ${req.method} ${req.originalUrl}` });
  });

  app.use(errorHandler);

  return { app, db, engine };
}

module.exports = createApp;
