// Run before and after against the same disposable campus fixture and Ken.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { execFileSync } = require('node:child_process');
const { chromium } = require('playwright');
const sharp = require('sharp');
const { student, plazaStudents } = require('./helpers/campus-fixture.cjs');
const { signIn, enter, walkWithCamera, position, settleCamera, origin } = require('./helpers/plaza-browser.cjs');
const { save, connection } = require('./helpers/plaza-social.cjs');
const phase = process.argv[2];
const root = path.resolve('docs/campus-evidence/ken-picnic-v2');
const destination = { x: 755, y: 814 };
const views = [
  ['front', /^(Front|앞)$/i, { x: 755, y: 767 }],
  ['left', /^(Side|옆)$/i, { x: 815, y: 814 }],
  ['back', /^(Back|뒤)$/i, { x: 755, y: 865 }],
];
const out = name => path.join(root, phase + '-' + name);
async function wardrobe(page) {
  await page.getByRole('button',{name:/My avatar|내 아바타/i}).first().click();
  const dialog = page.getByRole('dialog').filter({has:page.locator('[data-avatar-preview]')});
  await dialog.waitFor();
  return dialog;
}

async function frame(sprite) {
  return sprite.evaluate(el => {
    const c = el.querySelector('canvas');
    const ctx = c.getContext('2d');
    const pixels = ctx.getImageData(0, 0, c.width, c.height).data;
    let x0 = c.width, x1 = 0, y0 = c.height, y1 = 0;
    for (let i = 0; i < pixels.length; i += 4) {
      if (pixels[i + 3] <= 128) continue;
      const x = (i / 4) % c.width, y = Math.floor(i / 4 / c.width);
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
    }
    const b = c.getBoundingClientRect(), css = getComputedStyle(c);
    return {
      look:el.dataset.avatarLook, yaw:el.dataset.angle, frame:el.dataset.frame, motion:el.dataset.motion,
      buffer:[c.width, c.height], box:[b.x,b.y,b.width,b.height], alpha:[x0,y0,x1,y1],
      visibleHeight: (y1 - y0 + 1)*b.height/c.height,
      cssFilter:css.filter, imageRendering:css.imageRendering,
      smoothing:ctx.imageSmoothingEnabled, smoothingQuality:ctx.imageSmoothingQuality,
      density:window.devicePixelRatio, poster:el.querySelector('img')?.getAttribute('src'),
    };
  });
}

async function png(locator, name) {
  await sharp(await locator.screenshot()).png().toFile(out(name+'.png'));
}

async function comparisonSheet() {
  // These are 1:1 screen pixel crops from real screenshots, with no reframing
  // between releases. The fountain remains visible in the panorama screenshots.
  const labels = [];
  const layers = [];
  const margin = 164, gap=8, cell=212, width = margin + 3*(cell+gap)+20;
  let y=98;
  const label=(x,baseline,words,size=16,weight=400)=>labels.push(
    '<text x="'+x+'" y="'+baseline+'" font-size="'+size+'" font-weight="'+weight+'">'+words+'</text>');
  label(18,33,'켄 · 봄날의 소풍',25,700);
  label(18,59,'분수 앞 광장과 옷장 · 같은 위치, 시야, 캐릭터 프레임 · 화면 픽셀 1:1',15);
  ['정면','옆면','뒷면'].forEach((name,i)=>label(margin+i*(cell+gap)+85,88,name,17,700));
  for (const [screen,section,h] of [['plaza','광장',144],['wardrobe','옷장',209]]) {
    for(const [version,caption] of [['before','수정 전 · v1'],['after','수정 후 · v2']]) {
      label(20,y+h/2-4,section,18,700);
      label(20,y+h/2+22,caption,15);
      const report=JSON.parse(fs.readFileSync(path.join(root,version+'.json')));
      for (const [index,[direction]] of views.entries()) {
        const record=report.plaza[direction];
        const crop=screen==='plaza'
          ? {left:Math.round(record.box[0]+record.box[2]/2-record.stage.x-cell/2),top:Math.round(record.box[1]+record.box[3]-record.stage.y-h+10),width:cell,height:h}
          : {left:50,top:32,width:cell,height:h};
        const file=path.join(root,version+'-'+screen+'-'+direction+'.png');
        layers.push({input:await sharp(file).extract(crop).png().toBuffer(),left:margin+index*(cell+gap),top:y});
      }
      y+=h+gap;
    }
    y+=8;
  }
  layers.push({input:Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="'+width+'" height="'+y+'"><g fill="#294539" font-family="Malgun Gothic, sans-serif">'+labels.join('')+'</g></svg>'),left:0,top:0});
  await sharp({create:{width,height:y,channels:3,background:'#faf8f0'}}).composite(layers).png().toFile(path.join(root,'comparison.png'));
}

async function fullBody(look, renderer) {
  assert.equal(renderer, '/campus/avatars/ken-picnic/v2/renderer.r2.mjs');
  const game=await import(pathToFileURL(path.resolve('public', renderer.slice(1))).href);
  const width=1024,height=1280,pixels=new Uint8ClampedArray(width*height*4);
  game.renderPicnic(look,0,'idle',0,width,height,pixels);
  const png=await sharp(Buffer.from(pixels.buffer),{raw:{width,height,channels:4}}).png().toBuffer();
  await sharp(png).trim({background:'#00000000',threshold:3})
    .extend({top:24,bottom:24,left:24,right:24,background:'#00000000'})
    .png().toFile(path.join(root,'ken-full-body.png'));
}

async function recordMotion(page, browser, stage, sprite, report) {
  const friend = plazaStudents[0];
  const second = await signIn(browser, friend.name, friend.email, false, report);
  try {
    await enter(second);
    await connection(second, 'online');
    await walkWithCamera(second, {x:668,y:921});
    await page.bringToFront();
    await page.waitForFunction(id=>{
      const peer = document.querySelector('[data-plaza-peer="'+id+'"]');
      return peer && Math.abs(Number(peer.dataset.x)-668)<2 && Math.abs(Number(peer.dataset.y)-921)<2;
    }, friend.id);
    await walkWithCamera(page,{x:883,y:814});
    const cdp = await page.context().newCDPSession(page);
    const frames = [], dir = fs.mkdtempSync(path.resolve('.tmp/ken-v2-motion-'));
    const bounds = await stage.boundingBox();
    const observed = await sprite.evaluateHandle(el=>{
      const poses = [];
      function sample() {
        const actor = el.closest('[data-plaza-player]');
        const pose = {t:performance.now(),x:Number(actor.dataset.x),y:Number(actor.dataset.y),a:Number(el.dataset.angle),motion:el.dataset.motion};
        const last = poses.at(-1);
        if (!last || last.a!==pose.a || last.motion!==pose.motion || last.x!==pose.x || last.y!==pose.y) poses.push(pose);
      }
      const observer = new MutationObserver(sample);
      observer.observe(el.closest('[data-plaza-player]'),{subtree:true,attributes:true,attributeFilter:['data-angle','data-motion','data-x','data-y']});
      sample();
      return {observer,poses};
    });
    cdp.on('Page.screencastFrame', ({sessionId,data,metadata})=>{
      void cdp.send('Page.screencastFrameAck',{sessionId}).catch(()=>{});
      const file = 'frame-'+String(frames.length).padStart(4,'0')+'.jpg';
      fs.writeFileSync(path.join(dir,file),Buffer.from(data,'base64'));
      frames.push({file,time:metadata.timestamp});
    });
    await cdp.send('Page.enable');
    await cdp.send('Page.startScreencast',{ format:'jpeg',quality:95,everyNthFrame:1 });
    let foot, beforeWave, afterWave, trace;
    try {
      await walkWithCamera(page,destination);
      foot=await position(page);
      await page.waitForTimeout(470);
      beforeWave=await frame(sprite);
      assert.deepEqual(await position(page),foot);
      await page.locator('[data-motion-action="wave"]:visible').click();
      await page.locator('[data-plaza-player] [data-motion="wave"]').waitFor();
      await page.locator('[data-plaza-player] [data-motion="idle"]').waitFor();
      await page.waitForTimeout(270);
      afterWave=await frame(sprite);
      assert.deepEqual(await position(page),foot);
    } finally {
      await cdp.send('Page.stopScreencast');
      await cdp.detach();
      trace=await observed.evaluate(state=>{state.observer.disconnect();return state.poses;});
      await observed.dispose();
    }
    assert.ok(frames.length>=12);
    const waves=trace.filter(s=>s.motion==='wave');
    assert.ok(trace.some(s=>s.motion==='walk'));
    assert.ok(waves.length>=2 && new Set(waves.map(s=>s.a)).size>=2,
      'Actual greeting must turn towards the waiting student: '+JSON.stringify({before:beforeWave.yaw,waves:waves.map(p=>p.a),after:afterWave.yaw}));
    assert.ok(waves.every(s=>Math.hypot(s.x-foot.x,s.y-foot.y)<.1),'Foot anchor moved during wave');
    const list=frames.map((f,i)=>"file '"+f.file+"'\noption framerate 1000\nduration "+Math.max(.001,(frames[i+1]?.time??f.time+.15)-f.time)).join('\n');
    const concat=path.join(dir,'frames.txt');
    fs.writeFileSync(concat,list+"\nfile '"+frames.at(-1).file+"'\noption framerate 1000\n");
    const even = n=>Math.floor(n/2)*2;
    execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-y','-f','concat','-safe','0','-i',concat,
      '-vf','crop='+[bounds.width,bounds.height,bounds.x,bounds.y].map(even).join(':')+',fps=30','-an',
      '-c:v','libx264','-pix_fmt','yuv420p','-crf','17','-movflags','+faststart',path.join(root,'walk-stop-turn-wave.mp4')]);
    return {capturedFrames:frames.length,elapsedSeconds:frames.at(-1).time-frames[0].time,
      foot,stoppedBeforeWaveMs:470,waveYaw:[...new Set(waves.map(s=>s.a))],
      beforeWave:{yaw:beforeWave.yaw,footRow:beforeWave.alpha[3]},afterWave:{yaw:afterWave.yaw,footRow:afterWave.alpha[3]},
      maxWorldFootDriftDuringWave:Math.max(...waves.map(s=>Math.hypot(s.x-foot.x,s.y-foot.y)))};
  } finally {await second.context().close();}
}

async function main() {
  assert.ok(['before','after'].includes(phase));
  assert.ok(/^https?:\/\/(localhost|127\.0\.0\.1):/.test(origin));
  assert.ok(!origin.endsWith(':3005'), 'Use an isolated fixture and its seeded instance');
  fs.mkdirSync(root, {recursive:true});
  const chrome = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
  const browser = await chromium.launch({executablePath:fs.existsSync(chrome) ? chrome : undefined});
  const report = { browserErrors:[], plaza:{}, wardrobe:{} };
  try {
    const page = await signIn(browser, student.name, student.email, false, report);
    await enter(page);
    await connection(page, 'online');
    const stage = page.locator('[data-plaza-stage]');
    const actor = page.locator('[data-plaza-player]');
    const sprite = actor.locator('[data-avatar-sprite]');
    let dialog;
    if (phase==='before') {
      dialog = await wardrobe(page);
      await dialog.locator('[data-wardrobe-instance] select').selectOption({index:1});
      await dialog.getByRole('button',{name:/^(봄날의 소풍|Spring Picnic)$/i}).click();
      if (await dialog.locator('[data-avatar-save]').isEnabled()) await save(dialog);
      else await dialog.locator('[data-avatar-cancel]').click();
    }
    const wardrobeState = await (await page.request.get(origin+'/api/campus/avatar?view=wardrobe')).json();
    report.instance = wardrobeState.equippedId;
    report.saved = wardrobeState.look;
    report.wallet = wardrobeState.balance;
    report.studentId = student.id;
    report.productVersion = wardrobeState.instances.find(item=>item.id===report.instance)?.productVersionId;
    report.assets = wardrobeState.versions[report.productVersion].assets;
    assert.ok(report.instance);
    const previous = phase === 'after' ? JSON.parse(fs.readFileSync(path.join(root, 'before.json'))) : null;
    if (previous) {
      assert.equal(report.instance, previous.instance);
      assert.equal(report.saved.model, 'ken-picnic-v2');
      assert.equal(report.productVersion, 'ken-picnic-v2');
      assert.deepEqual({...report.saved,model:previous.saved.model}, previous.saved);
    }
    await page.getByRole('button',{name:/^(이름표 숨기기|Hide name tags)$/i}).click();
    await page.emulateMedia({reducedMotion:'no-preference'});
    for (const [heading, ,start] of views) {
      await walkWithCamera(page,start);
      await walkWithCamera(page,destination);
      await page.getByRole('button',{name:/Center on me/i}).click();
      await settleCamera(page);
      await actor.locator('[data-motion="idle"][data-blink="open"]').waitFor();
      assert.equal(await actor.getAttribute('data-facing'),heading);
      const foot = await position(page);
      const camera = await page.locator('[data-plaza-world]').evaluate(el=>getComputedStyle(el).transform);
      const view = {foot,camera,stage:await stage.boundingBox(), ...await frame(sprite)};
      report.plaza[heading] = view;
      assert.ok(Math.hypot(foot.x-destination.x,foot.y-destination.y)<1);
      if(previous) {
        assert.equal(view.box[2],previous.plaza[heading].box[2]);
        assert.ok(Math.abs(view.visibleHeight-previous.plaza[heading].visibleHeight)<=1.6,
          heading+' silhouette heights '+previous.plaza[heading].visibleHeight+' vs '+view.visibleHeight);
        const elements = value => value.slice(7,-1).split(',').map(Number);
        elements(camera).forEach((n,i)=>assert.ok(Math.abs(n-elements(previous.plaza[heading].camera)[i]) < (i>=4?.35:.000001)));
      }
      await png(stage,'plaza-'+heading);
    }
    dialog = await wardrobe(page);
    const preview = dialog.locator('[data-avatar-preview]');
    const turntable = preview.locator('[data-avatar-sprite]');
    for (const [heading,label] of views) {
      await preview.getByRole('button',{name:label,exact:true}).click();
      await turntable.locator('canvas').waitFor();
      report.wardrobe[heading] = await frame(turntable);
      assert.equal(report.wardrobe[heading].look,report.plaza[heading].look);
      await png(preview,'wardrobe-'+heading);
    }
    await preview.getByRole('button',{name:views[0][1]}).click();
    await preview.getByRole('button',{name:/얼굴 확대|Zoom in on face/i}).click();
    report.face = await frame(turntable);
    await png(preview,'face');
    await preview.getByRole('button',{name:views[1][1]}).click();
    await preview.getByRole('button',{name:/의상 확대|Zoom in on outfit/i}).click();
    report.outfit = await frame(turntable);
    await png(preview,'bag');
    if (phase==='after') {
      await preview.getByRole('button',{name:/전신 보기|Full-body view/i}).click();
      await dialog.getByRole('button',{name:/^소품$|^Accessories$/i}).click();
      await dialog.locator('[data-avatar-part="hat"] [data-avatar-value="none"]').click();
      await preview.getByRole('button',{name:views[0][1]}).click();
      await png(preview,'hat-off-front');
      await preview.getByRole('button',{name:views[2][1]}).click();
      await png(preview,'hat-off-back');
      await dialog.locator('[data-avatar-cancel]').click();
      await dialog.waitFor({state:'hidden'});
      report.video=await recordMotion(page,browser,stage,sprite,report);
      const profile=await page.context().newPage();
      try {
        await profile.goto(origin+'/student/profile',{waitUntil:'domcontentloaded'});
        const portrait=profile.locator('[data-avatar-portrait] [data-avatar-sprite][data-composite="ready"]').first();
        await portrait.waitFor();
        report.profile=await frame(portrait);
        assert.equal(report.profile.look,report.plaza.front.look,'Profile portrait must restore the saved plaza appearance');
        await png(portrait.locator('..'),'profile');
      } finally { await profile.close(); }
    }
    assert.deepEqual(report.browserErrors,[]);
    fs.writeFileSync(path.join(root,phase+'.json'),JSON.stringify(report,null,2)+'\n');
    if (phase==='after') {
      await comparisonSheet();
      await fullBody(report.saved, report.assets.renderer);
    }
    console.log(phase, report.instance, report.plaza.front, report.wardrobe.front,report.video);
  } finally { await browser.close(); }
}
(phase==='sheet' ? comparisonSheet() : main()).catch(error=>{console.error(error);process.exitCode=1;});
