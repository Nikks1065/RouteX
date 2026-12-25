const config = require('./config');
const createApp = require('./app');

const { app, db, engine } = createApp();

const server = app.listen(config.port, async () => {
  const status = await engine.ping();
  console.log(`\n  RouteX Backend running on http://localhost:${config.port}`);
  console.log(`  SQLite Database : ${db.dbPath}`);
  console.log(`  C++ Engine      : ${status.available ? 'ONLINE' : 'UNAVAILABLE'} (${engine.binaryPath})`);
  if (!status.available) {
    console.log(`  [!] ${status.error}`);
  }
  console.log('');
});

function shutdown() {
  server.close(() => {
    db.close();
    process.exit(0);
  });
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
