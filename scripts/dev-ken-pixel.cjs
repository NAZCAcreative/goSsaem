const path = require('node:path');
const { startLocalCampus } = require('./dev-campus-local.cjs');

// The opt-in local student owns a stable picnic instance across restarts.
process.env.CAMPUS_KEN_QA_SEED = '1';
const started = startLocalCampus({
  dataDir: path.resolve('.tmp/ken-pixel-local'),
  distDir: '.tmp/ken-pixel-next',
  equipSeedKen: true,
});
started.catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, async () => {
    await (await started).stop();
    process.exit(0);
  });
}
