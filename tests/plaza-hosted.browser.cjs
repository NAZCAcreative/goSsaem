// Two production Next workers and two Chromium processes share only a loopback
// Supabase fixture. Each authenticated RPC runs the shipped SQL in its own transaction.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { createHash } = require('node:crypto');
const { once } = require('node:events');
const { chromium } = require('playwright');
const { startCampusFixture, student, plazaStudents } = require('./helpers/campus-fixture.cjs');
const { signIn, enter, position, walkWithCamera } = require('./helpers/plaza-browser.cjs');
const { connection, countStudents, peer, until, send, newMessage, oneRow, wardrobe, choose, save, leave } = require('./helpers/plaza-social.cjs');

const port = Number(process.env.HOSTED_PLAZA_TEST_PORT || 34270);
const appPorts = [port, port + 1];
const origins = appPorts.map(value => 'http://localhost:' + value);
const api = 'http://127.0.0.1:' + (port + 2);
const cwd = path.resolve('.tmp/hosted-plaza-browser');
const next = require.resolve('next/dist/bin/next');
const env = {
  ...process.env, NODE_ENV: 'production', VERCEL_ENV: 'production', NEXT_PUBLIC_VERCEL_ENV: 'production',
  NEXT_PUBLIC_SCHOOL_V2: 'true', NEXT_PUBLIC_CAMPUS_PREVIEW: 'false', NEXT_PUBLIC_LOCAL_STUDENT_TEST: 'false',
  NEXT_PUBLIC_SUPABASE_URL: api, NEXT_PUBLIC_SUPABASE_ANON_KEY: 'local-fixture', SUPABASE_SERVICE_ROLE_KEY: '',
  NEXT_TELEMETRY_DISABLED: '1', NEXT_DIST_DIR: '.next', PAYMENTS_ENABLED: 'false', PAYMENTS_MODE: 'disabled',
};

function runNext(args, name) {
  const file = fs.openSync(path.join(cwd, name + '.log'), 'w');
  try {
    return spawn(process.execPath, [next, ...args], { cwd, env, windowsHide: true, stdio: ['ignore', file, file] });
  } finally { fs.closeSync(file); }
}

async function build() {
  fs.mkdirSync(cwd, { recursive: true });
  // Keep Next-generated TS paths out of the user's working tree. The application
  // copy deliberately has no .env files, account credentials or local room database.
  for (const file of ['src','public','scripts','package.json','next.config.js','tsconfig.json',
    'next-env.d.ts','postcss.config.js','tailwind.config.ts','.eslintrc.json']) {
    fs.cpSync(path.resolve(file), path.join(cwd,file), { recursive: true });
  }
  const [code] = await once(runNext(['build'], 'build'), 'exit');
  assert.equal(code, 0, 'Production build failed. See ' + path.join(cwd, 'build.log'));
}

function recordRpc(page, actor, actions) {
  page.on('request', request => {
    // Record only action names. Session cookies and RPC capabilities stay in the browser.
    if (request.url() === api + '/rest/v1/rpc/campus_plaza' && request.method() === 'POST') {
      const kind = request.postDataJSON()?.p_action?.kind;
      if (kind) (actions[actor][kind] ??= { count: 0 }).count++;
    }
    if (new URL(request.url()).pathname === '/api/campus/plaza' && request.method() === 'GET') {
      actions[actor].embeddedStream = true;
    }
  });
}

async function run() {
  const fixture = await startCampusFixture({ port: port + 2, appPorts, testMode: true, seedKen: true });
  const workers = [], browsers = [];
  const [friend] = plazaStudents;
  const report = { browserErrors: [], rpc: { student: {}, friend: {} } };
  try {
    if (!process.argv.includes('--reuse-build')) await build();
    for (const appPort of appPorts) {
      const child = runNext(['start','-H','127.0.0.1','-p', String(appPort)], 'worker-' + appPort);
      workers.push(child);
      await until(async () => {
        if (child.exitCode !== null) throw new Error('Next worker exited. Read worker-' + appPort + '.log');
        return fetch('http://127.0.0.1:' + appPort + '/favicon.ico', { signal: AbortSignal.timeout(3000) })
          .then(response => response.status < 500).catch(() => false);
      }, 'production worker startup', 45000);
    }
    const assetRoot = origins[0] + '/campus/avatars/ken-picnic/v3/';
    const manifest = await (await fetch(assetRoot + 'integrity.json')).json();
    for (const [asset, expected] of Object.entries(manifest)) {
      const response = await fetch(assetRoot + asset, { redirect: 'manual' });
      assert.equal(response.status, 200, asset);
      assert.equal(response.headers.get('set-cookie'), null, asset);
      assert.equal(createHash('sha256').update(Buffer.from(await response.arrayBuffer())).digest('hex'), expected, asset);
    }
    const binary = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
    const launch = { executablePath: fs.existsSync(binary) ? binary : undefined };
    for (let i = 0; i < 2; i++) browsers.push(await chromium.launch(launch));
    const [a,b] = await Promise.all([
      signIn(browsers[0], student.name, student.email, false, report, origins[0]),
      signIn(browsers[1], friend.name, friend.email, false, report, origins[1]),
    ]);
    recordRpc(a, 'student', report.rpc);
    recordRpc(b, 'friend', report.rpc);
    await Promise.all([enter(a),enter(b)]);
    await Promise.all([countStudents(a,2),countStudents(b,2)]);
    const onFriend = peer(b, student);
    const target = {x:755,y:814};
    await walkWithCamera(a, target, false);
    await until(async () => {
      const point = await onFriend.evaluate(el => ({x:Number(el.dataset.x),y:Number(el.dataset.y)}));
      return Math.hypot(point.x-target.x,point.y-target.y)<3;
    }, 'second worker observes movement');
    const friendPoint = await position(b);
    const towardFriend = friendPoint.x < target.x ? 'left' : 'right';
    await a.locator('[data-motion-action=wave]').click();
    await until(async () => await onFriend.getAttribute('data-motion') === 'wave' &&
      await onFriend.getAttribute('data-facing') === towardFriend, 'turn and wave toward friend');
    const greeting = 'See you at the fountain!';
    await send(a,greeting);
    const messageId = await newMessage(b, greeting, []);
    assert.equal(await newMessage(a, greeting, []), messageId);
    await oneRow(a, messageId);

    // Briefly lose the friend's connection. The SQL session snapshot must restore
    // the peer and the same message ID without a second chat-history entry.
    await b.context().setOffline(true);
    await connection(b, 'reconnecting');
    await b.context().setOffline(false);
    await connection(b, 'online', 25000);
    await countStudents(b,2);
    assert.equal(await newMessage(b, greeting, []), messageId);
    await oneRow(b,messageId);
    const reconnectedPoint = await onFriend.evaluate(el => ({x:Number(el.dataset.x),y:Number(el.dataset.y)}));
    assert.ok(Math.hypot(reconnectedPoint.x-target.x,reconnectedPoint.y-target.y)<3,'peer pose survives a network interruption');

    const dialog = await wardrobe(a);
    const instance = dialog.locator('[data-wardrobe-instance] select');
    const owned = await instance.locator('option').nth(1).getAttribute('value');
    assert.match(owned,/^[0-9a-f-]{36}$/i);
    await instance.selectOption(owned);
    await choose(dialog, {accessory:'bookbag'});
    assert.equal(await onFriend.locator('[data-pixel-ken]').count(),0);
    await save(dialog);
    const dressed = onFriend.locator('[data-pixel-ken][data-avatar-look$=bookbag][data-composite=ready]');
    await dressed.waitFor({state:'attached',timeout:30000});
    await walkWithCamera(a,{x:694,y:767});
    await until(async()=>await dressed.getAttribute('data-direction')==='back-left','shared diagonal pixel heading');
    await walkWithCamera(b,{x:758,y:824});
    await until(async()=>Math.abs(Number(await peer(a,friend).getAttribute('data-x'))-758)<2,'greeting partner visible');
    await a.locator('[data-motion-action=wave]').click();
    await until(async()=>await dressed.getAttribute('data-motion')==='wave' &&
      await dressed.getAttribute('data-direction')==='front-right','shared pixel wave facing the other worker');

    await a.getByRole('button',{name:'내 국기',exact:true}).click();
    const flag = a.getByRole('dialog',{name:'내 국기 설정'});
    await flag.getByRole('combobox').selectOption('BR');
    await flag.getByRole('button',{name:'국기 저장'}).click();
    await flag.waitFor({state:'hidden'});
    await onFriend.locator('[data-profile-flag=BR]').waitFor({state:'attached',timeout:30000});
    const settings = await a.context().newPage();
    try {
      await settings.goto(origins[0] + '/student/profile/edit');
      const nickname = 'Spring Walker';
      await settings.locator('form input[type=text]').first().fill(nickname);
      await settings.locator('form button[type=submit]').click();
      await settings.waitForURL('**/student/profile');
      await until(async () => (await onFriend.locator('[data-plaza-name-tag]').innerText()).includes(nickname),
        'shared saved profile name', 30000);
    } finally { await settings.close(); }
    await a.reload();
    await connection(a,'online',25000);
    await countStudents(a,2);
    await a.locator('[data-plaza-player] [data-pixel-ken][data-avatar-look$=bookbag][data-composite=ready]').waitFor();
    await a.locator('[data-plaza-player] [data-profile-flag=BR]').waitFor({state:'attached'});
    assert.equal(await newMessage(a, greeting, []), messageId);
    await oneRow(a,messageId);
    await position(a);
    await leave(a);
    await countStudents(b,1);
    for (const actions of Object.values(report.rpc)) {
      assert.ok(actions.join?.count && actions.snapshot?.count, JSON.stringify(actions));
      assert.equal(actions.embeddedStream,undefined);
    }
    assert.ok(report.rpc.student.pose?.count && report.rpc.student.message?.count);
    assert.deepEqual(report.browserErrors,[]);
    const evidence = { environment:'Loopback production Next build with two workers, two Chromium processes, isolated PostgreSQL fixture',
      mode:'production', workers:workers.map(w=>w.pid), origins, publicAssetSha256:manifest, ...report,
      peerMoved:true, greeted:true, pixelHeadings:['back-left','front-right'], reconnect:true, messageId, owned, outfit:'bookbag', flag:'BR',
      profile:'Spring Walker', peerPositionAfterReconnect:reconnectedPoint, departed:true };
    const output = path.resolve('docs/campus-evidence/ken-pixel/hosted-plaza.json');
    fs.writeFileSync(output, JSON.stringify(evidence,null,2) + '\n');
    console.log(JSON.stringify(evidence));
  } finally {
    await Promise.allSettled(browsers.map(browser => browser.close()));
    await Promise.all(workers.map(child => {
      if (child.exitCode !== null || child.signalCode) return undefined;
      const stopped = once(child,'exit');
      child.kill();
      return stopped;
    }));
    fixture.closeAllConnections();
    await new Promise(resolve => fixture.close(resolve));
    await fixture.closeAvatarStore();
  }
}

run().catch(error => {console.error(error);process.exitCode=1;});
