const fs = require('node:fs');
const path = require('node:path');

function loadDotEnv() {
  const envPath = path.resolve(__dirname, '../.env');
  if (!fs.existsSync(envPath)) return;
  const raw = fs.readFileSync(envPath, 'utf8');
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    const val = trimmed.slice(eq + 1).trim();
    if (!(key in process.env)) {
      process.env[key] = val;
    }
  }
}

loadDotEnv();

function resolveEnginePath() {
  if (process.env.ENGINE_PATH) {
    return path.resolve(__dirname, '..', process.env.ENGINE_PATH);
  }
  const exe = process.platform === 'win32' ? 'routex_engine.exe' : 'routex_engine';
  const candidates = [
    path.resolve(__dirname, `../../engine/build/${exe}`),
    path.resolve(__dirname, `../../engine/build/Release/${exe}`),
    path.resolve(__dirname, `../../engine/build/Debug/${exe}`),
  ];
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  return candidates[0];
}

const config = {
  port: Number(process.env.PORT || 4000),
  nodeEnv: process.env.NODE_ENV || 'development',
  corsOrigin: process.env.CORS_ORIGIN || '*',
  dbPath: process.env.DB_PATH
    ? path.resolve(__dirname, '..', process.env.DB_PATH)
    : path.resolve(__dirname, '../data/routex.db'),
  seedPath: path.resolve(__dirname, '../data/indore_seed.json'),
  enginePath: resolveEnginePath(),
  engineTimeoutMs: Math.max(1000, Number(process.env.ENGINE_TIMEOUT_MS || 8000)),
  overpassUrl: process.env.OVERPASS_API_URL || 'https://overpass-api.de/api/interpreter',
  trafficFactors: {
    low: 1.0,
    moderate: 1.45,
    heavy: 2.15,
    blocked: 1.0,
  },
};

module.exports = config;
