const http = require('node:http');
const path = require('node:path');
const { startCampusFixture, student, password } = require('../tests/helpers/campus-fixture.cjs');

async function startLocalCampus({ appPort = 3005, fixturePort = 33855, dir = path.resolve(__dirname, '..'),
  dataDir = path.join(dir, '.tmp/campus-local'), distDir = '.next-launch', equipSeedKen = false } = {}) {
  const hostname = '127.0.0.1';
  const origin = 'http://' + hostname + ':' + appPort;
  Object.assign(process.env, {
    NODE_ENV: 'development', VERCEL_ENV: 'development', NEXT_PUBLIC_VERCEL_ENV: 'development',
    NEXT_PUBLIC_SCHOOL_V2: 'true', NEXT_PUBLIC_CAMPUS_PREVIEW: 'true', NEXT_PUBLIC_LOCAL_STUDENT_TEST: 'true',
    NEXT_PUBLIC_SUPABASE_URL: 'http://' + hostname + ':' + fixturePort, NEXT_PUBLIC_SUPABASE_ANON_KEY: 'local-fixture',
    NEXT_PUBLIC_LOCAL_STUDENT_EMAIL: student.email, NEXT_PUBLIC_LOCAL_STUDENT_PASSWORD: password,
    APP_ORIGIN: '', SUPABASE_SERVICE_ROLE_KEY: '', PAYMENTS_ENABLED: 'false', PAYMENTS_MODE: 'disabled',
    NEXT_PUBLIC_TOSS_CLIENT_KEY: '', TOSS_SECRET_KEY: '', CRON_SECRET: '', RESEND_API_KEY: '', PUSH_ENABLED: 'false',
    NEXT_TELEMETRY_DISABLED: '1', NEXT_DIST_DIR: distDir, CAMPUS_ROOM_DB_DIR: path.join(dataDir, 'plaza-db'),
  });
  let fixture, app, handle, stopping;
  const sockets = new Set();
  const web = http.createServer((req, res) => {
    if (![hostname + ':' + appPort, 'localhost:' + appPort].includes(req.headers.host)) {
      res.writeHead(403).end();
      return;
    }
    if (!handle) {
      res.writeHead(503, { 'Retry-After': '1' }).end('Starting local campus');
      return;
    }
    void handle(req, res).catch(() => {
      if (!res.headersSent) res.writeHead(500);
      res.end();
    });
  });
  web.on('connection', socket => {
    sockets.add(socket);
    socket.once('close', () => sockets.delete(socket));
  });
  function closeServer(server) {
    if (!server?.listening) return;
    const closed = new Promise(resolve => server.close(resolve));
    server.closeAllConnections();
    return closed;
  }
  function stop() {
    if (!stopping) {
      for (const socket of sockets) socket.destroy();
      stopping = Promise.allSettled([closeServer(web), closeServer(fixture), app?.close()]).then(() => fixture?.closeAvatarStore?.());
    }
    return stopping;
  }
  try {
    fixture = await startCampusFixture({ port: fixturePort, appPort, profileFile: path.join(dataDir, 'student-profiles.json'),
      avatarDirectory: process.env.CAMPUS_AVATAR_DB_DIR || path.join(dataDir, 'avatar-db'),
      legacyRoom: path.join(dataDir, 'plaza-db'), seedKen: process.env.CAMPUS_KEN_QA_SEED === '1', equipSeedKen });
    await new Promise((resolve, reject) => {
      web.once('error', reject);
      web.listen(appPort, hostname, resolve);
    });
    app = require('next')({ dev: true, dir, hostname, port: appPort, httpServer: web });
    await app.prepare();
    handle = app.getRequestHandler();
    // Cold-browser checks occasionally failed while Next compiled the login
    // bundle. Finish that first request before announcing the campus is ready.
    const loginPage = await fetch(origin + '/login?role=student');
    if (!loginPage.ok) throw new Error('Local login startup failed with HTTP ' + loginPage.status);
    await loginPage.arrayBuffer();
    console.log('Local student campus: ' + origin + '/student');
    console.log('Local test sign-in: ' + origin + '/login');
    return { stop };
  } catch (error) {
    await stop();
    throw error;
  }
}

if (require.main === module) {
  const started = startLocalCampus();
  started.catch(error => {
    console.error(error.code === 'EADDRINUSE' ? 'Local campus port is already in use: ' + error.port : 'Local campus startup failed: ' + error.message);
    process.exitCode = 1;
  });
  async function shutdown() {
    try { await (await started).stop(); } finally { process.exit(process.exitCode || 0); }
  }
  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);
}

module.exports = { startLocalCampus };
