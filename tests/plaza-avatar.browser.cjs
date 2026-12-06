// Exercise the same canvas renderer used by the wardrobe, roster and plaza, without a database.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const { chromium } = require('playwright');

const root = path.resolve(__dirname, '..'), studentDir = path.join(root, 'public/campus/plaza/students');
const sources = {
  '/avatar-data': 'src/lib/campus/plaza-avatar.ts',
  '/avatar-mesh': 'src/components/campus/avatar-mesh.ts',
  '/avatar-spring': 'src/components/campus/avatar-spring.ts',
  '/ken-picnic': 'src/components/campus/ken-picnic.ts',
  '/avatar-student': 'src/components/campus/avatar-student.ts',
  '/plaza-costume': 'src/components/campus/plaza-costume.ts',
};
const modules = Object.fromEntries(Object.entries(sources).map(([url, file]) => {
  const compiled = ts.transpileModule(fs.readFileSync(path.join(root, file), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  return [url, compiled.replaceAll('@/lib/campus/plaza-avatar', '/avatar-data')];
}));

async function main() {
  const chrome = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
  const browser = await chromium.launch({ executablePath: fs.existsSync(chrome) ? chrome : undefined });
  try {
    const page = await browser.newPage();
    await page.route('http://plaza.test/**', route => {
      const url = new URL(route.request().url()).pathname;
      if (url === '/') return route.fulfill({ contentType: 'text/html', body: '<!doctype html><meta charset="utf-8"><main></main>' });
      if (modules[url]) return route.fulfill({ contentType: 'text/javascript', body: modules[url] });
      const asset = url.match(/^\/public\/campus\/avatars\/ken-picnic\/(v[12])\/(model(?:\.r2)?\.json|materials\.json|greeting\.json|renderer(?:\.r2)?\.mjs)$/);
      if (asset) {
        const body = fs.readFileSync(path.join(root,'public/campus/avatars/ken-picnic',asset[1],asset[2]),'utf8');
        return route.fulfill({contentType:'text/javascript',body:asset[2].endsWith('.json') ? 'export default '+body : body});
      }
      const portrait = url.match(/^\/ken-picnic-(v[12])-3d\.webp$/);
      if (portrait) return route.fulfill({path:path.join(root,'public/campus/avatars/ken-picnic',portrait[1],'portrait.webp')});
      if (/^\/(hana|ken|miso|bomi)-3d\.webp$/.test(url)) return route.fulfill({ path: path.join(studentDir, url.slice(1)) });
      return route.fulfill({ status: 404 });
    });
    await page.goto('http://plaza.test/');
    const results = await page.evaluate(async () => {
      const { modelLook, avatarChoices, avatarTone } = await import('/avatar-data');
      const { renderModel, mix } = await import('/avatar-mesh');
      const { studentModel } = await import('/avatar-student');
      const { studentFrame, poseFrame, wrapAngle } = await import('/plaza-costume');
      const width = 160, height = 200;
      const pixels = (look, angle=0, motion='idle', frame=0) => {
        const { canvas } = studentFrame(look,wrapAngle(angle),motion,frame,width);
        return canvas.getContext('2d').getImageData(0,0,width,height).data;
      };
      function difference(a, b) {
        let changed=0;
        for (let i=0; i<a.length; i+=4) {
          if (Math.max(...[0,1,2,3].map(c => Math.abs(a[i+c]-b[i+c])))>12) changed++;
        }
        return changed;
      }
      function silhouette(data) {
        let left=width,right=0,top=height,bottom=0,count=0;
        for (let p=0; p<width*height; p++) if (data[4*p+3]>128) {
          const x=p%width,y=Math.floor(p/width);
          left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);count++;
        }
        return {left,right,top,bottom,count};
      }
      const changes=[], models=[];
      // Pixel Ken v3 uses its own atlas and canvas renderer.
      const models3d = avatarChoices.model.filter(name => name !== 'ken-picnic-v3');
      for (const name of models3d) {
        const look=modelLook(name), base={...look,hat:'none',accessory:'none'};
        const front=pixels(look), standing=silhouette(front), seated=silhouette(pixels(look,0,'sit'));
        const poster=new Image();poster.src='/'+name+'-3d.webp';await poster.decode();
        const copy=document.createElement('canvas');copy.width=width;copy.height=height;
        const ctx=copy.getContext('2d');ctx.drawImage(poster,0,0,width,height);
        const fallback=ctx.getImageData(0,0,width,height).data;
        let union=0,intersection=0;
        for(let i=3;i<front.length;i+=4) {
          const a=front[i]>128,b=fallback[i]>128;
          if(a || b) union++;
          if(a && b) intersection++;
        }
        const angles=[0,45,90,180,270].map(angle=>pixels(look,angle));
        const rotations=angles.slice(1).map((rgba,i)=>difference(angles[i],rgba));
        const actions=['walk','wave','bow','dance'].map(motion=>difference(pixels(look,0,motion,3),pixels(look,0,motion,7)));
        models.push({name,standing,seated,posterOverlap:intersection/union,rotations,actions,fullTurn:difference(front,pixels(look,360))});
        for (const motion of ['idle','sit']) {
          const start=pixels(base,0,motion);
          for (const [part,options] of Object.entries({ ...avatarChoices, model: models3d })) for (const value of options) {
            if (value===base[part]) continue;
            changes.push({name,motion,part,value,delta:difference(start,pixels({...base,[part]:value},0,motion))});
          }
        }
      }
      function renderParts(parts,yaw=0) {
        const rgba=new Uint8ClampedArray(width*height*4);renderModel({parts},yaw,width,height,rgba);return rgba;
      }
      const hero=modelLook('ken'),skin=avatarTone(hero,'skin'),hair=avatarTone(hero,'hairColor');
      const eyeMouthColours=new Set([0x88482f,0xffe4bf,0x5b3927,0x9d6639,0x563626,0xfff8df]);
      let obscuredPixels=0,handSize=Infinity,faceSize=Infinity;
      for(let f=0;f<12;f++) {
        const {parts}=studentModel(hero,'wave',f/12);
        for (const yaw of [-15, 0, 15]) {
          const hand=renderParts(parts.filter(p=>p.color===skin && p.frame[3]<-36 && p.frame[7]>100 && p.frame[11]>10),yaw);
          const expression=renderParts(parts.filter(p=>eyeMouthColours.has(p.color)),yaw);
          let visibleHand=0,visibleFace=0;
          for(let i=3;i<hand.length;i+=4){
            if(hand[i])visibleHand++;if(expression[i])visibleFace++;
            if(hand[i]&&expression[i])obscuredPixels++;
          }
          handSize=Math.min(handSize,visibleHand); faceSize=Math.min(faceSize,visibleFace);
        }
      }
      const {parts}=studentModel(hero,'idle',0);
      const colours=new Set([hair,mix(hair,0xbc854a,.06),mix(hair,0xbc8043,.16),mix(hair,0xffcd86,.10)]);
      const cap=parts.filter(p=>p.mesh.material==='felt'), locks=parts.filter(p=>colours.has(p.color));
      let crownLeaks=0;
      for(let angle=0;angle<360;angle+=45) {
        const shell=renderParts(cap,angle),dressed=renderParts([...cap,...locks],angle);
        const bounds=silhouette(shell),edge=bounds.top+(bounds.bottom-bounds.top)*.35;
        for(let y=bounds.top+2;y<edge;y++)for(let x=2;x<width-2;x++){
          const i=(y*width+x)*4;
          if(shell[i+3]&&shell[i-8+3]&&shell[i+8+3]&&Math.abs(dressed[i]-shell[i])>24)crownLeaks++;
        }
      }
      const key=modelLook('miso');
      return {models,changes,obscuredPixels,handSize,faceSize,crownLeaks,cache:studentFrame(key,45,'wave',3,112)===studentFrame({...key},45,'wave',3,112),
        reducedFrame:poseFrame('wave',220,true)===poseFrame('wave',810,true),
        regularFrames:[poseFrame('walk',0,false),poseFrame('walk',220,false)]};
    });
    for(const model of results.models) {
      const {standing,seated}=model;
      for(const bounds of [standing,seated]) {
        assert.ok(bounds.left>0 && bounds.right<159 && bounds.top>0 && bounds.bottom<200 && bounds.count>4000,JSON.stringify(model));
      }
      assert.ok(seated.top-standing.top>=25 && Math.abs(seated.bottom-standing.bottom)<=4,JSON.stringify(model));
      assert.ok(model.posterOverlap>.96 && model.fullTurn===0,JSON.stringify(model));
      assert.ok(model.rotations.every(delta=>delta>700) && model.actions.every(delta=>delta>60),JSON.stringify(model));
    }
    assert.deepEqual(results.changes.filter(change=>change.delta<12), [], 'Every option must change visible pixels');
    assert.ok(results.cache && results.reducedFrame);
    assert.ok(results.handSize>15 && results.faceSize>90,JSON.stringify([results.handSize,results.faceSize]));
    assert.equal(results.obscuredPixels,0,'The waving hand must stay outside the eyes and smile in all twelve frames');
    assert.equal(results.crownLeaks,0,'Hair protrudes through the upper felt crown');
    assert.notEqual(...results.regularFrames);
    console.log('Verified '+results.models.length+' models and '+results.changes.length+' individual wardrobe changes, poses, rotation and posters.');
  } finally { await browser.close(); }
}
main().catch(error => { console.error(error); process.exitCode=1; });
